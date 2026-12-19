import { isJidGroup, proto, generateWAMessageFromContent, downloadMediaMessage, normalizeMessageContent, } from '@whiskeysockets/baileys';
import { disabledAiView } from './lib/ai/ai.service.js';
import { handleAiModeMessage } from './lib/ai/ai-mode.js';
import { renderSectionList } from './lib/commands/menu-text.js';
import { pendingDeposito, parseDepositInput, clearPending } from './lib/commands/deposit-pending.js';
import { getPending as getSaudioPending, setPending as setSaudioPending, clearPending as clearSaudioPending } from './lib/commands/saudio-pending.js';
import { sendAudioSticker, toOggOpus } from './lib/media/saudio.js';
import { isIgnoredJid } from './lib/whatsapp/jid.js';
import { formatError, formatResult } from './plugins/rpg/deposita.js';
import {
    SAUDIO_AUDIO_ERROR,
    SAUDIO_AUDIO_PROMPT,
    SAUDIO_CANCELLED,
    SAUDIO_STICKER_ERROR,
    SAUDIO_SUCCESS,
} from './plugins/fun/saudio.js';
const TEXT_PREVIEW_MAX_LENGTH = 100;
/**
 * Canali (@newsletter), status e broadcast list non sono chat: il bot non deve
 * leggerli, contarne i messaggi né rispondere. Controlliamo tutti i JID della
 * chiave perché a volte il canale arriva in un campo alternativo.
 */
function isIgnoredMessage(message) {
    const key = message?.key;
    return [key?.remoteJid, key?.remoteJidAlt, key?.participant, key?.participantAlt].some(isIgnoredJid);
}
/** Limite superiore per i byte delle immagini inviate a Gemini (il limite dati inline è ~20MB). */
const MAX_AI_IMAGE_BYTES = 20_000_000;
const AI_IMAGE_ERROR = '⚠️ Non è stato possibile scaricare l\'immagine. Riprova.';
/** Promemoria breve quando l'utente manda un messaggio mentre /saudio è in attesa. */
function saudioReminder(step) {
    return step === 'sticker'
        ? '🔊 Inviami uno *sticker* per continuare (o scrivi "annulla").'
        : '🔊 Inviami l\'*audio* da inserire nello sticker (o scrivi "annulla").';
}
function extractMentionedJids(message) {
    const mentionedJid = message?.extendedTextMessage?.contextInfo?.mentionedJid;
    return mentionedJid ?? [];
}
function resolveMentions(identityService, message) {
    return extractMentionedJids(message).map((jid) => ({
        jid,
        identity: identityService.fromJid(jid),
    }));
}
function resolveQuoted(identityService, message) {
    const content = normalizeMessageContent(message);
    const contextInfo = content?.extendedTextMessage?.contextInfo
        ?? content?.imageMessage?.contextInfo
        ?? content?.videoMessage?.contextInfo
        ?? content?.documentMessage?.contextInfo
        ?? content?.audioMessage?.contextInfo;
    if (!contextInfo)
        return null;
    const quotedJid = contextInfo.participant ?? contextInfo.remoteJid ?? null;
    if (!quotedJid)
        return null;
    return {
        jid: quotedJid,
        identity: identityService.fromJid(quotedJid),
        message: contextInfo.quotedMessage ?? null,
        stanzaId: contextInfo.stanzaId ?? null,
    };
}
function truncateText(text) {
    const normalized = text.replace(/\s+/g, ' ').trim();
    return normalized.length > TEXT_PREVIEW_MAX_LENGTH
        ? `${normalized.slice(0, TEXT_PREVIEW_MAX_LENGTH)}…`
        : normalized;
}
function captionPreview(caption) {
    return caption ? truncateText(caption) : undefined;
}
function summarizeMessage(message) {
    const content = normalizeMessageContent(message);
    if (!content)
        return { kind: 'empty' };
    if (content.conversation)
        return { kind: 'text', preview: truncateText(content.conversation) };
    if (content.extendedTextMessage?.text) {
        return { kind: 'text', preview: truncateText(content.extendedTextMessage.text) };
    }
    if (content.imageMessage) {
        return { kind: 'image', preview: captionPreview(content.imageMessage.caption) };
    }
    if (content.videoMessage) {
        return { kind: 'video', preview: captionPreview(content.videoMessage.caption) };
    }
    if (content.documentMessage) {
        return { kind: 'document', preview: captionPreview(content.documentMessage.caption) };
    }
    if (content.audioMessage)
        return { kind: 'audio' };
    if (content.stickerMessage)
        return { kind: 'sticker' };
    if (content.contactMessage)
        return { kind: 'contact' };
    if (content.locationMessage)
        return { kind: 'location' };
    if (content.liveLocationMessage)
        return { kind: 'live-location' };
    if (content.pollCreationMessage)
        return { kind: 'poll' };
    if (content.reactionMessage)
        return { kind: 'reaction' };
    if (content.listResponseMessage) {
        const rowId = content.listResponseMessage.singleSelectReply?.selectedRowId;
        return { kind: 'list-response', preview: rowId ? truncateText(rowId) : undefined };
    }
    if (content.interactiveResponseMessage) {
        const paramsJson = content.interactiveResponseMessage.nativeFlowResponseMessage?.paramsJson;
        if (paramsJson) {
            try {
                const params = JSON.parse(paramsJson);
                const id = params.selected_id ?? params.id;
                return { kind: 'interactive-response', preview: id ? truncateText(id) : truncateText(paramsJson) };
            }
            catch {
                return { kind: 'interactive-response', preview: truncateText(paramsJson) };
            }
        }
        return { kind: 'interactive-response' };
    }
    if (content.templateButtonReplyMessage?.selectedId) {
        return {
            kind: 'template-button-reply',
            preview: truncateText(content.templateButtonReplyMessage.selectedId),
        };
    }
    const firstSetKey = Object.keys(content).find((key) => content[key] != null);
    return { kind: firstSetKey ?? 'unknown' };
}
function extractText(message) {
    const content = normalizeMessageContent(message);
    if (content?.conversation)
        return content.conversation;
    if (content?.extendedTextMessage?.text)
        return content.extendedTextMessage.text;
    if (content?.listResponseMessage?.singleSelectReply?.selectedRowId) {
        return content.listResponseMessage.singleSelectReply.selectedRowId;
    }
    if (content?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson) {
        try {
            const params = JSON.parse(content.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson);
            return params.selected_id ?? params.id ?? null;
        }
        catch {
            return null;
        }
    }
    if (content?.templateButtonReplyMessage?.selectedId) {
        return content.templateButtonReplyMessage.selectedId;
    }
    return null;
}
function isImageMessage(message) {
    return message?.imageMessage != null;
}
function renderXpLevelUp(result) {
    const extraLevels = result.levelsGained > 1 ? ` (+${result.levelsGained} livelli)` : '';
    return [
        '🎉 *LEVEL UP!*',
        '',
        `⭐ Nuovo livello: *${result.level}*${extraLevels}`,
        `✨ XP: ${result.xp} / ${result.xpRequired}`,
        '',
        '💡 Usa /xp per vedere i tuoi progressi.',
    ].join('\n');
}
/**
 * Scarica in memoria i byte dell'immagine di un messaggio ricevuto (mai salvata su
 * disco). Ritorna null se il messaggio non ha immagini, è troppo grande o il
 * download fallisce. Non logga contenuto binario né credenziali.
 */
async function tryDownloadImage(message) {
    const imageMessage = message.message?.imageMessage;
    if (!imageMessage)
        return null;
    if (typeof imageMessage.fileLength === 'number' && imageMessage.fileLength > MAX_AI_IMAGE_BYTES) {
        return null;
    }
    try {
        const buffer = await downloadMediaMessage(message, 'buffer', {});
        if (!buffer || buffer.byteLength === 0)
            return null;
        if (buffer.byteLength > MAX_AI_IMAGE_BYTES)
            return null;
        return {
            mimeType: imageMessage.mimetype ?? 'image/jpeg',
            data: buffer,
        };
    }
    catch (error) {
        console.error('[ai] failed to download image:', error instanceof Error ? error.message : error);
        return null;
    }
}
export function registerMessageLogger(sock, identityService, dispatcher, ai = disabledAiView()) {
    sock.ev.on('messages.upsert', ({ messages, type }) => {
        // Scarta subito cronologia e canali/broadcast, prima di qualsiasi log o
        // elaborazione: non devono comparire nel terminale.
        if (type !== 'notify')
            return;
        for (const message of messages) {
            if (isIgnoredMessage(message))
                continue;
            void handleMessage(message, type);
        }
    });
    async function handleMessage(message, type) {
        try {
            if (message.key.fromMe)
                return;
            // Solo i messaggi in tempo reale vanno gestiti: la cronologia, i
            // messaggi arrivati mentre il bot era offline e le altre
            // sincronizzazioni arrivano come "append" e vanno ignorati.
            if (type !== 'notify')
                return;
            const rawChatJid = message.key.remoteJid;
            const altChatJid = message.key.remoteJidAlt;
            const chatJid = !isJidGroup(rawChatJid) && rawChatJid?.endsWith('@lid') && typeof altChatJid === 'string' && altChatJid.endsWith('@s.whatsapp.net')
                ? altChatJid
                : rawChatJid;
            // I canali (@newsletter) e gli status non sono chat: non vanno né
            // loggati né processati.
            if (!chatJid || isIgnoredMessage(message))
                return;
            const summary = summarizeMessage(message.message);
            const origin = 'incoming';
            const dashboard = dispatcher?.dashboard;
            dashboard?.recordMessage?.(summary.kind);
            const identity = identityService.fromMessage(message);
            const lines = [
                `${origin}:`,
                `  id             : ${message.key.id ?? '-'}`,
                `  remoteJid      : ${message.key.remoteJid ?? '-'}`,
                `  remoteJidAlt   : ${message.key.remoteJidAlt ?? '-'}`,
                `  replyTo        : ${chatJid}`,
                `  participant    : ${message.key.participant ?? '-'}`,
                `  participantAlt : ${message.key.participantAlt ?? '-'}`,
                `  messageType    : ${summary.kind}`,
                `  senderUserId   : ${identity?.userId ?? '-'}`,
                `  senderLid      : ${identity?.lid ?? '-'}`,
                `  senderPn       : ${identity?.pn ?? '-'}`,
            ];
            if (identity?.username) {
                lines.push(`  senderUsername : ${identity.username}`);
            }
            if (summary.preview !== undefined) {
                lines.push(`  content        : ${summary.preview}`);
            }
            console.log(lines.join('\n'));
            if (!identity)
                return;
            const text = extractText(message.message);
            const withTimeout = (promise, ms, label) => Promise.race([
                promise,
                new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms)),
            ]);
            const safeSend = (content, label = 'send') => withTimeout(sock.sendMessage(chatJid, content), 8000, label).then(() => undefined);
            const reply = (replyText) => {
                console.error('[send] replying to', chatJid);
                void safeSend({ text: replyText }, 'reply').catch((error) => {
                    console.error('[send] failed:', error instanceof Error ? error.message : error);
                });
                return Promise.resolve();
            };
            const saudioPending = getSaudioPending(identity.userId);
            if (saudioPending?.chat === chatJid) {
                const content = normalizeMessageContent(message.message);
                if (saudioPending.step === 'sticker' && content?.stickerMessage) {
                    try {
                        const stickerBuffer = await downloadMediaMessage(message, 'buffer', {});
                        if (!stickerBuffer || stickerBuffer.byteLength === 0) {
                            throw new Error('sticker vuoto');
                        }
                        setSaudioPending(identity.userId, {
                            chat: chatJid,
                            step: 'audio',
                            stickerBuffer,
                        });
                        await reply(SAUDIO_AUDIO_PROMPT);
                    }
                    catch (error) {
                        console.error('[saudio] sticker download failed:', error instanceof Error ? error.message : error);
                        await reply(SAUDIO_STICKER_ERROR);
                    }
                    return;
                }
                if (saudioPending.step === 'audio' && content?.audioMessage) {
                    try {
                        const audioBuffer = await downloadMediaMessage(message, 'buffer', {});
                        if (!audioBuffer || audioBuffer.byteLength === 0) {
                            throw new Error('audio vuoto');
                        }
                        const oggBuffer = await toOggOpus(audioBuffer);
                        await sendAudioSticker(sock, chatJid, saudioPending.stickerBuffer, oggBuffer);
                        clearSaudioPending(identity.userId);
                        await reply(SAUDIO_SUCCESS);
                    }
                    catch (error) {
                        console.error('[saudio] audio sticker failed:', error instanceof Error ? error.message : error);
                        await reply(SAUDIO_AUDIO_ERROR);
                    }
                    return;
                }
                if (content?.stickerMessage || content?.audioMessage) {
                    await reply(saudioReminder(saudioPending.step));
                    return;
                }
            }
            const xpView = dispatcher?.rpg;
            if (text && typeof xpView?.awardChatXp === 'function') {
                const xpResult = xpView.awardChatXp(identity.userId, text);
                if (xpResult.awarded) {
                    dashboard?.recordChatXp?.(xpResult.amount);
                }
                if (xpResult.awarded && xpResult.levelsGained > 0) {
                    void sock
                        .sendMessage(chatJid, { text: renderXpLevelUp(xpResult) })
                        .catch((error) => {
                            console.error('[xp] level-up message failed:', error instanceof Error ? error.message : error);
                        });
                }
            }
            if (ai.enabled && ai.activeChat(identity.userId) !== null) {
                let image = null;
                if (isImageMessage(message.message)) {
                    image = await tryDownloadImage(message);
                    if (image === null) {
                        await sock.sendMessage(chatJid, { text: AI_IMAGE_ERROR });
                        return;
                    }
                }
                const routed = await handleAiModeMessage({
                    ai,
                    userId: identity.userId,
                    text,
                    image,
                    reply: (replyText) => sock.sendMessage(chatJid, { text: replyText }).then(() => undefined),
                });
                if (routed === 'ai')
                    return;
            }
            if (!text) {
                return;
            }
            const handled = await dispatcher
                .handle(text, {
                identity,
                remoteJid: chatJid,
                remoteJidAlt: message.key.remoteJidAlt ?? chatJid,
                sock,
                reply,
                sendImage: (imageBuffer, caption, mimetype = 'image/jpeg') => sock
                    .sendMessage(chatJid, { image: imageBuffer, caption, mimetype })
                    .then(() => undefined),
                sendList: async (options) => {
                    console.error('[menu] sendList called:', {
                        plain: Boolean(options.plain),
                        rows: (options.rows ?? []).length,
                        sections: (options.sections ?? []).length,
                        title: options.title,
                    });
                    // Una sezione è una lista testuale: niente immagini.
                    if (options.plain) {
                        await sock.sendMessage(chatJid, { text: renderSectionList(options) });
                        return;
                    }
                    // Menu principale: lista interattiva senza immagine di testata.
                    const rows = options.rows ?? [];
                    const sections = options.sections ?? (() => {
                        const chunkSize = 10;
                        const chunks = [];
                        for (let i = 0; i < rows.length; i += chunkSize) {
                            const slice = rows.slice(i, i + chunkSize);
                            chunks.push({
                                title: chunks.length === 0 ? options.title : `${options.title} (${chunks.length + 1})`,
                                rows: slice.map((row) => ({
                                    title: row.title,
                                    description: row.description,
                                    id: row.rowId,
                                })),
                            });
                        }
                        return chunks.length > 0 ? chunks : [{ title: options.title, rows: [] }];
                    })();
                    const buttonParamsJson = JSON.stringify({
                        title: options.buttonText,
                        sections,
                    });
                    const nativeFlow = proto.Message.InteractiveMessage.NativeFlowMessage.create({
                        buttons: [proto.Message.InteractiveMessage.NativeFlowMessage.NativeFlowButton.create({
                            name: 'single_select',
                            buttonParamsJson,
                        })],
                        messageParamsJson: '{}',
                        messageVersion: 1,
                    });
                    const bizNode = {
                        tag: 'biz',
                        attrs: {},
                        content: [
                            {
                                tag: 'interactive',
                                attrs: { type: 'native_flow', v: '1' },
                                content: [
                                    { tag: 'native_flow', attrs: { v: '9', name: 'mixed' } },
                                ],
                            },
                        ],
                    };
                    const botNode = { tag: 'bot', attrs: { biz_bot: '1' } };
                    const additionalNodes = isJidGroup(chatJid)
                        ? [bizNode]
                        : [bizNode, botNode];
                    const withTimeout = (promise, ms, label) => Promise.race([
                        promise,
                        new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms)),
                    ]);
                    const relay = async (content) => {
                        const fullMsg = generateWAMessageFromContent(chatJid, content, { userJid: sock.user?.id ?? '' });
                        await withTimeout(sock.relayMessage(chatJid, fullMsg.message, {
                            messageId: fullMsg.key.id,
                            additionalNodes,
                        }), 1500, 'relay');
                    };
                    const body = proto.Message.InteractiveMessage.Body.create({ text: options.text });
                    const footer = proto.Message.InteractiveMessage.Footer.create({ text: options.footer });
                    const card = proto.Message.InteractiveMessage.create({
                        body,
                        footer,
                        nativeFlowMessage: nativeFlow,
                    });
                    card.header = proto.Message.InteractiveMessage.Header.create({ title: options.title });
                    try {
                        await relay({
                            interactiveMessage: {
                                carouselMessage: {
                                    cards: [card],
                                    messageVersion: 1,
                                    carouselCardType: proto.Message.InteractiveMessage.CarouselMessage.CarouselCardType.HSCROLL_CARDS,
                                },
                                body: { text: options.text },
                                footer: { text: options.footer },
                            },
                        });
                        return;
                    }
                    catch (error) {
                        console.error('[menu] carousel failed, trying the plain native flow:', error);
                    }
                    try {
                        await relay({
                            interactiveMessage: proto.Message.InteractiveMessage.create({
                                body,
                                footer,
                                nativeFlowMessage: nativeFlow,
                            }),
                        });
                        return;
                    }
                    catch (error) {
                        console.error('[menu] native flow failed, falling back to text:', error);
                    }
                    // Non lasciare mai l'utente senza risposta: fallback al testo semplice.
                    const fallbackRows = options.rows ?? (options.sections ?? []).flatMap((s) => s.rows ?? []);
                    const lines = fallbackRows.map((row) => `• ${row.title} — ${row.rowId ?? row.id ?? ''}`);
                    try {
                        await withTimeout(sock.sendMessage(chatJid, { text: [options.text, ...lines].join('\n') }), 5000, 'text-fallback');
                    }
                    catch (error) {
                        console.error('[menu] text fallback failed:', error);
                    }
                },
                sendButtons: async (options) => {
                    try {
                        const buttonParamsJson = options.buttons
                            .map((button) => ({
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: button.displayText,
                                id: button.id,
                            }),
                        }))
                            .map((button) => proto.Message.InteractiveMessage.NativeFlowMessage.NativeFlowButton.create(button));
                        const interactiveMessage = proto.Message.InteractiveMessage.create({
                            body: proto.Message.InteractiveMessage.Body.create({
                                text: options.text,
                            }),
                            footer: proto.Message.InteractiveMessage.Footer.create({
                                text: options.footer,
                            }),
                            nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                                buttons: buttonParamsJson,
                                messageParamsJson: '{}',
                                messageVersion: 1,
                            }),
                        });
                        const fullMsg = generateWAMessageFromContent(chatJid, { interactiveMessage }, { userJid: sock.user?.id ?? '' });
                        const bizNode = {
                            tag: 'biz',
                            attrs: {},
                            content: [
                                {
                                    tag: 'interactive',
                                    attrs: { type: 'native_flow', v: '1' },
                                    content: [
                                        { tag: 'native_flow', attrs: { v: '9', name: 'mixed' } },
                                    ],
                                },
                            ],
                        };
                        const botNode = { tag: 'bot', attrs: { biz_bot: '1' } };
                        const additionalNodes = isJidGroup(chatJid)
                            ? [bizNode]
                            : [bizNode, botNode];
                        await Promise.race([
                            sock.relayMessage(chatJid, fullMsg.message, {
                                messageId: fullMsg.key.id,
                                additionalNodes,
                            }),
                            new Promise((_, reject) => setTimeout(() => reject(new Error('buttons relay timeout')), 1500)),
                        ]);
                    }
                    catch (error) {
                        console.error('[buttons] interactive send failed, falling back to text:', error);
                        const lines = options.buttons.map((button) => `• ${button.displayText} — ${button.id}`);
                        try {
                            await withTimeout(sock.sendMessage(chatJid, { text: [options.text, '', ...lines].join('\n') }), 8000, 'buttons-fallback');
                        }
                        catch (sendError) {
                            console.error('[buttons] text fallback failed:', sendError);
                        }
                    }
                },
                mentions: resolveMentions(identityService, message.message),
                quoted: resolveQuoted(identityService, message.message),
                senderJid: isJidGroup(chatJid) === true
                    ? (message.key.participant ?? message.key.participantAlt ?? identity.pn ?? identity.lid ?? null)
                    : chatJid,
            });
            if (!handled) {
                const pendingSaudio = getSaudioPending(identity.userId);
                if (pendingSaudio?.chat === chatJid) {
                    const answer = text.trim().toLowerCase();
                    if (answer === 'annulla' || answer === 'cancel') {
                        clearSaudioPending(identity.userId);
                        await reply(SAUDIO_CANCELLED);
                        return;
                    }
                }
            }
            if (!handled && pendingDeposito.has(identity.userId)) {
                const player = dispatcher.rpg.getOrCreatePlayer(identity.userId);
                const money = player.walletCoins;
                const parsed = parseDepositInput(text, money);
                if (parsed.error) {
                    await reply(formatError(parsed.error));
                    return;
                }
                const deposito = parsed.amount;
                if (deposito > money) {
                    await reply(formatError('𝐍𝐨𝐧 𝐡𝐚𝐢 𝐚𝐛𝐛𝐚𝐬𝐭𝐚𝐧𝐳𝐚 *XP333* 𝐧𝐞𝐥 𝐩𝐨𝐫𝐭𝐚𝐟𝐨𝐠𝐥𝐢𝐨 👛'));
                    return;
                }
                const result = dispatcher.rpg.deposit(identity.userId, deposito);
                if (!result.ok) {
                    await reply(formatError('⚠️ Quantità non valida.'));
                    return;
                }
                clearPending(identity.userId);
                await reply(formatResult(deposito, result.walletCoins, result.bankCoins));
                return;
            }
            if (!handled) {
                const pendingSaudio = getSaudioPending(identity.userId);
                if (pendingSaudio?.chat === chatJid) {
                    await reply(saudioReminder(pendingSaudio.step));
                }
            }
        }
        catch (error) {
            console.error('Failed to process message:', error);
        }
    }
}

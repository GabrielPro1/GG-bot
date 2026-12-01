import { disabledAiView } from './lib/ai/ai.service.js';
import { handleAiModeMessage } from './lib/ai/ai-mode.js';
import { pendingDeposito, parseDepositInput, clearPending } from './lib/commands/deposit-pending.js';
import { loadMenuImage } from './lib/commands/menu-images.js';
import { renderSectionList } from './lib/commands/menu-text.js';
import { buildCommandRows } from './lib/discord/components.js';
import { textEmbed, errorEmbed } from './lib/discord/embed.js';
import { formatError, formatResult } from './plugins/rpg/deposita.js';
const TEXT_PREVIEW_MAX_LENGTH = 100;
const MAX_AI_IMAGE_BYTES = 20_000_000;
const AI_IMAGE_ERROR = '⚠️ Non è stato possibile scaricare l\'immagine. Riprova.';
function truncateText(text) {
    const normalized = text.replace(/\s+/g, ' ').trim();
    return normalized.length > TEXT_PREVIEW_MAX_LENGTH
        ? `${normalized.slice(0, TEXT_PREVIEW_MAX_LENGTH)}…`
        : normalized;
}
function captionPreview(caption) {
    return caption ? truncateText(caption) : undefined;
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
 * Registra i listener su un client Discord per gestire i messaggi in arrivo.
 * Equivalente di registerMessageLogger di WhatsApp, adattato a discord.js.
 *
 * @param {import('discord.js').Client} client - client Discord
 * @param {Object} identityService - servizio identità
 * @param {Object} dispatcher - dispatcher comandi
 * @param {Object} ai - servizio AI (opzionale)
 * @param {Object} dashboard - servizio dashboard (opzionale)
 */
export function registerMessageLogger(client, identityService, dispatcher, ai = disabledAiView(), dashboard = dispatcher?.dashboard) {
    client.on('messageCreate', async (message) => {
        if (message.author.bot)
            return;
        if (!message.guild && message.channel.type !== 1)
            return;
        const summary = {
            kind: 'text',
            preview: message.content ? message.content.slice(0, 100) : '',
        };
        dashboard?.recordMessage?.(summary.kind);
        const identity = identityService.fromDiscordId
            ? identityService.fromDiscordId(message.author.id)
            : { userId: message.author.id, username: message.author.username };
        const lines = [
            'incoming:',
            `  id             : ${message.id}`,
            `  channelId      : ${message.channelId}`,
            `  guildId        : ${message.guildId ?? '-'}`,
            `  authorId       : ${message.author.id}`,
            `  authorUsername : ${message.author.username}`,
            `  messageType    : ${summary.kind}`,
            `  senderUserId   : ${identity?.userId ?? '-'}`,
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
        const text = message.content;
        if (!text)
            return;
        const xpView = dispatcher?.rpg;
        if (text && typeof xpView?.awardChatXp === 'function') {
            const xpResult = xpView.awardChatXp(identity.userId, text);
            if (xpResult.awarded) {
                dashboard?.recordChatXp?.(xpResult.amount);
            }
            if (xpResult.awarded && xpResult.levelsGained > 0) {
                void message.channel
                    .send(renderXpLevelUp(xpResult))
                    .catch((error) => {
                    console.error('[xp] level-up message failed:', error instanceof Error ? error.message : error);
                });
            }
        }
        if (ai?.enabled && ai.activeChat?.(identity.userId) !== null) {
            let image = null;
            if (message.attachments.size > 0) {
                const attachment = message.attachments.first();
                if (attachment && attachment.contentType && attachment.contentType.startsWith('image/')) {
                    try {
                        const response = await fetch(attachment.url);
                        const buffer = Buffer.from(await response.arrayBuffer());
                        if (buffer.byteLength > MAX_AI_IMAGE_BYTES) {
                            await message.channel.send(AI_IMAGE_ERROR);
                            return;
                        }
                        image = { mimeType: attachment.contentType, data: buffer };
                    }
                    catch (error) {
                        console.error('[ai] failed to download image:', error instanceof Error ? error.message : error);
                        await message.channel.send(AI_IMAGE_ERROR);
                        return;
                    }
                }
            }
            const routed = await handleAiModeMessage({
                ai,
                userId: identity.userId,
                text,
                image,
                reply: async (replyText) => {
                    const embed = textEmbed(typeof replyText === 'string' ? replyText : replyText.join('\n'));
                    await message.channel.send({ embeds: [embed] });
                },
            });
            if (routed === 'ai')
                return;
        }
        const handled = await dispatcher.handle(text, {
            identity,
            remoteJid: message.channelId,
            sock: client,
            reply: async (replyText) => {
                const embed = textEmbed(typeof replyText === 'string' ? replyText : replyText.join('\n'));
                await message.channel.send({ embeds: [embed] });
            },
            sendImage: async (imageBuffer, caption, mimetype = 'image/png') => {
                const embed = textEmbed(caption || '');
                await message.channel.send({
                    embeds: [embed],
                    files: [{ attachment: imageBuffer, name: 'image.png' }],
                });
            },
            sendList: async (options) => {
                if (options.plain) {
                    const caption = renderSectionList(options);
                    const imageBuffer = await loadMenuImage(options.imageKey);
                    try {
                        await message.channel.send({
                            content: caption,
                            files: imageBuffer ? [{ attachment: imageBuffer, name: 'image.png' }] : undefined,
                        });
                    }
                    catch (error) {
                        console.error('[menu] section list with image failed, falling back to text:', error);
                        await message.channel.send(caption);
                    }
                    return;
                }
                const lines = options.rows.map((row) => `• ${row.title} — ${row.rowId}`);
                await message.channel.send([options.text, ...lines].join('\n'));
            },
            sendButtons: async (options) => {
                const embed = textEmbed(options.text, {
                    title: options.title,
                    footer: options.footer,
                });
                await message.channel.send({
                    embeds: [embed],
                    components: buildCommandRows(options.buttons),
                });
            },
            mentions: message.mentions.users.map((u) => ({
                jid: u.id,
                identity: { userId: u.id, username: u.username },
            })),
            quoted: message.reference
                ? { jid: message.reference.messageId, identity: null }
                : null,
        });
        if (!handled && pendingDeposito.has(identity.userId)) {
            const player = dispatcher.rpg.getOrCreatePlayer(identity.userId);
            const money = player.walletCoins;
            const parsed = parseDepositInput(text, money);
            if (parsed.error) {
                await message.channel.send({ embeds: [textEmbed(parsed.error)] });
                return;
            }
            const deposito = parsed.amount;
            if (deposito > money) {
                await message.channel.send({ embeds: [textEmbed(formatError('𝐍𝐨𝐧 𝐡𝐚𝐢 𝐚𝐛𝐛𝐚𝐬𝐭𝐚𝐧𝐳𝐚 𝐜𝐨𝐢𝐧𝐬 𝐧𝐞𝐥 𝐩𝐨𝐫𝐭𝐚𝐟𝐨𝐠𝐥𝐢𝐨.'))] });
                return;
            }
            const result = dispatcher.rpg.deposit(identity.userId, deposito);
            if (!result.ok) {
                await message.channel.send({ embeds: [textEmbed(formatError('⚠️ Quantità non valida.'))] });
                return;
            }
            clearPending(identity.userId);
            await message.channel.send({ embeds: [textEmbed(formatResult(deposito, result.walletCoins, result.bankCoins))] });
        }
    });
}

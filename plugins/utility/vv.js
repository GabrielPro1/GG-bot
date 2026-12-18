import {
    downloadMediaMessage,
    isJidGroup,
    normalizeMessageContent,
} from '@whiskeysockets/baileys';

const NOT_A_REPLY = '❌ Rispondi a una foto/video visualizzabile una volta con /vv.';
const NOT_VIEW_ONCE = '❌ Il messaggio citato non è una foto/video visualizzabile una volta.';
const DOWNLOAD_FAILED = '❌ Non sono riuscito a recuperare quel media. Potrebbe essere scaduto o non più scaricabile.';

function pickMedia(content) {
    const image = content?.imageMessage;
    if (image) {
        return { type: 'image', media: image, mimetype: image.mimetype ?? 'image/jpeg' };
    }
    const video = content?.videoMessage;
    if (video) {
        return { type: 'video', media: video, mimetype: video.mimetype ?? 'video/mp4' };
    }
    return null;
}

function isViewOnce(quotedMessage, content) {
    let current = quotedMessage;
    for (let depth = 0; depth < 5 && current; depth++) {
        if (current.viewOnceMessage
            || current.viewOnceMessageV2
            || current.viewOnceMessageV2Extension) {
            return true;
        }
        current = current.ephemeralMessage?.message
            ?? current.documentWithCaptionMessage?.message
            ?? current.editedMessage?.message
            ?? current.associatedChildMessage?.message;
    }
    const media = content?.imageMessage ?? content?.videoMessage;
    return media?.viewOnce === true;
}

function resolveTargetJid({ isGroup, chatJid, senderJid, identity }) {
    if (!isGroup) {
        return chatJid;
    }
    if (senderJid && senderJid !== chatJid) {
        return senderJid;
    }
    return identity?.pn ?? identity?.lid ?? null;
}

export default {
    name: 'vv',
    category: 'utility',
    emoji: '👁️',
    description: 'Invia in privato la foto/video visualizzabile una volta a cui rispondi',
    execute: async ({
        sock,
        identity,
        chatJid,
        remoteJid,
        isGroup: isGroupContext,
        quoted,
        senderJid,
        downloadMedia = downloadMediaMessage,
    }) => {
        // windows/termux passano remoteJid, personal passa chatJid.
        const currentChat = chatJid ?? remoteJid;
        const isGroup = isGroupContext ?? isJidGroup(currentChat) === true;
        const targetJid = resolveTargetJid({
            isGroup,
            chatJid: currentChat,
            senderJid,
            identity,
        });
        const sendPrivate = async (text) => {
            if (!targetJid) {
                console.error('[vv] chat privata non trovata per il messaggio di errore');
                return;
            }
            try {
                await sock.sendMessage(targetJid, { text });
            }
            catch (error) {
                console.error('[vv] invio messaggio privato fallito:', error instanceof Error ? error.message : error);
            }
        };

        const quotedMessage = quoted?.message;
        if (!quotedMessage) {
            await sendPrivate(NOT_A_REPLY);
            return;
        }

        const content = normalizeMessageContent(quotedMessage);
        const picked = pickMedia(content);
        if (!picked || !isViewOnce(quotedMessage, content)) {
            await sendPrivate(NOT_VIEW_ONCE);
            return;
        }

        try {
            const mediaMessage = {
                key: {
                    remoteJid: currentChat,
                    fromMe: false,
                    id: quoted.stanzaId ?? undefined,
                    participant: quoted.jid ?? undefined,
                },
                message: quotedMessage,
            };
            const buffer = await downloadMedia(mediaMessage, 'buffer', {});
            if (!buffer || buffer.byteLength === 0) {
                throw new Error('media vuoto');
            }

            const caption = picked.media.caption?.trim() || undefined;
            const payload = picked.type === 'image'
                ? { image: buffer, mimetype: picked.mimetype, caption }
                : { video: buffer, mimetype: picked.mimetype, caption };

            await sock.sendMessage(targetJid, payload);
        }
        catch (error) {
            console.error('[vv] failed:', error instanceof Error ? error.message : error);
            await sendPrivate(DOWNLOAD_FAILED);
        }
    },
};

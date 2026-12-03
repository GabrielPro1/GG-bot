// Adattato da wa-sound-sticker (alkhrzmy/wa-sound-sticker), solo la parte
// necessaria per inviare audio sticker (field 134 audioStickerMessage).

const INSTALLED_SYMBOL = Symbol.for('wa_sound_sticker.wire_installed');
const ATTACHMENT_SYMBOL = Symbol.for('wa_sound_sticker.attachment');

const MAX_PENDING_ENTRIES = 256;
const PENDING_TTL_MS = 10 * 60 * 1000;
const pendingWeak = new WeakMap();
const pendingByEncHash = new Map();

function prunePendingCache() {
    const now = Date.now();
    for (const [key, entry] of pendingByEncHash) {
        if (now - entry.createdAt > PENDING_TTL_MS) {
            pendingByEncHash.delete(key);
        }
    }
    while (pendingByEncHash.size > MAX_PENDING_ENTRIES) {
        const oldest = pendingByEncHash.keys().next().value;
        pendingByEncHash.delete(oldest);
    }
}

/**
 * Associa un audio allo stickerMessage che sta per essere inviato.
 * Il codec lo inserisce nel payload protobuf durante l'encode.
 */
export function registerPendingSoundSticker(stickerMessage, attachment) {
    if (!stickerMessage || typeof stickerMessage !== 'object') {
        throw new Error('stickerMessage object is required');
    }
    if (!attachment?.audioBytes || !attachment.audioBytes.length) {
        throw new Error('attachment.audioBytes is required');
    }

    const entry = {
        audioBytes: Buffer.isBuffer(attachment.audioBytes)
            ? attachment.audioBytes
            : Buffer.from(attachment.audioBytes),
        premium: attachment.premium ?? 0,
        emojis: attachment.emojis ? String(attachment.emojis) : '',
        createdAt: Date.now(),
    };

    pendingWeak.set(stickerMessage, entry);
    try {
        Object.defineProperty(stickerMessage, ATTACHMENT_SYMBOL, {
            value: entry,
            enumerable: false,
            configurable: true,
        });
    }
    catch {
        // Il WeakMap resta comunque valido anche se la proprietà non è definibile.
    }

    if (stickerMessage.fileEncSha256) {
        prunePendingCache();
        const hex = Buffer.from(stickerMessage.fileEncSha256).toString('hex');
        pendingByEncHash.set(hex, entry);
    }

    return entry;
}

function lookupPendingAttachment(stickerMessage) {
    if (!stickerMessage || typeof stickerMessage !== 'object') {
        return null;
    }
    if (stickerMessage[ATTACHMENT_SYMBOL]) {
        return stickerMessage[ATTACHMENT_SYMBOL];
    }
    if (pendingWeak.has(stickerMessage)) {
        return pendingWeak.get(stickerMessage);
    }
    if (stickerMessage.fileEncSha256) {
        const hex = Buffer.from(stickerMessage.fileEncSha256).toString('hex');
        const entry = pendingByEncHash.get(hex);
        if (entry) {
            if (Date.now() - entry.createdAt <= PENDING_TTL_MS) {
                return entry;
            }
            pendingByEncHash.delete(hex);
        }
    }
    return null;
}

function cloneMessageOmitting(message, omittedKeys) {
    const rest = Object.create(Object.getPrototypeOf(message) || Object.prototype);
    for (const key of Object.keys(message)) {
        if (!omittedKeys.has(key)) {
            rest[key] = message[key];
        }
    }
    return rest;
}

/**
 * Installa una sola volta il codec su proto.Message.encode.
 * Senza questa patch Baileys non conosce il field 134 e l'audio sticker
 * verrebbe inviato senza la traccia audio.
 */
export function installSoundStickerCodec(proto) {
    if (!proto?.Message) {
        throw new Error('Valid Baileys proto.Message is required');
    }
    if (proto.Message[INSTALLED_SYMBOL]) {
        return proto;
    }

    const originalEncode = proto.Message.encode;
    const hasNativeField134 = Object.prototype.hasOwnProperty.call(
        proto.Message.prototype || {},
        'audioStickerMessage',
    );
    const hasNativeStickerAudio = Object.prototype.hasOwnProperty.call(
        proto.Message.StickerMessage?.prototype || {},
        'audioMessage',
    );

    function writeStickerNodeWithAudio(writer, sticker, attachment) {
        writer.uint32((26 << 3) | 2).fork();
        if (hasNativeStickerAudio) {
            const cleanSticker = cloneMessageOmitting(sticker, new Set(['premium', 'emojis', 'audioMessage']));
            proto.Message.StickerMessage.encode(cleanSticker, writer);
        }
        else {
            proto.Message.StickerMessage.encode(sticker, writer);
        }

        const premium = attachment?.premium ?? sticker.premium ?? 0;
        const emojis = attachment?.emojis ?? sticker.emojis ?? '';
        const audioBytes = attachment?.audioBytes
            || (sticker.audioMessage
                ? proto.Message.AudioMessage.encode(sticker.audioMessage).finish()
                : null);

        writer.uint32((24 << 3) | 0).uint32(premium >>> 0);
        if (emojis) {
            writer.uint32((25 << 3) | 2).string(String(emojis));
        }
        if (audioBytes && audioBytes.length > 0) {
            writer.uint32((26 << 3) | 2).bytes(audioBytes);
        }
        writer.ldelim();
    }

    proto.Message.encode = function encodeWithSoundStickers(message, writer) {
        if (message && typeof message === 'object') {
            const attachment = message.stickerMessage
                ? lookupPendingAttachment(message.stickerMessage)
                : null;

            if (attachment) {
                const rest = cloneMessageOmitting(message, new Set(['stickerMessage', 'audioStickerMessage']));
                const output = originalEncode.call(this, rest, writer);
                output.uint32((134 << 3) | 2).fork();
                output.uint32((1 << 3) | 2).fork();
                writeStickerNodeWithAudio(output, message.stickerMessage, attachment);
                output.ldelim();
                output.ldelim();
                return output;
            }

            if (!hasNativeField134 && message.audioStickerMessage?.message?.stickerMessage) {
                const innerMessage = message.audioStickerMessage.message;
                const innerSticker = innerMessage.stickerMessage;
                const rest = cloneMessageOmitting(message, new Set(['audioStickerMessage']));
                const output = originalEncode.call(this, rest, writer);
                output.uint32((134 << 3) | 2).fork();
                output.uint32((1 << 3) | 2).fork();
                const innerRest = cloneMessageOmitting(innerMessage, new Set(['stickerMessage']));
                originalEncode.call(this, innerRest, output);
                writeStickerNodeWithAudio(output, innerSticker, null);
                output.ldelim();
                output.ldelim();
                return output;
            }
        }

        return originalEncode.call(this, message, writer);
    };

    Object.defineProperty(proto.Message, INSTALLED_SYMBOL, {
        value: true,
        enumerable: false,
    });
    return proto;
}

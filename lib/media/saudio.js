import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { generateWAMessage, prepareWAMessageMedia, proto } from '@whiskeysockets/baileys';
import { installSoundStickerCodec, registerPendingSoundSticker } from './sound-sticker-codec.js';

const execFileAsync = promisify(execFile);
const ffmpegCommand = process.env.FFMPEG_PATH || ffmpegPath;
let codecInstalled = false;

/**
 * Converte un buffer audio in Ogg/Opus, il formato richiesto dagli audio sticker
 * di WhatsApp. Usa il binario incluso in ffmpeg-static, così non serve ffmpeg
 * installato nel sistema.
 */
export async function toOggOpus(inputBuffer) {
    if (!ffmpegCommand) {
        throw new Error('ffmpeg non disponibile: reinstalla le dipendenze o imposta FFMPEG_PATH');
    }

    const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const tmpIn = path.join(os.tmpdir(), `saudio_in_${suffix}.bin`);
    const tmpOut = path.join(os.tmpdir(), `saudio_out_${suffix}.ogg`);

    try {
        await fs.writeFile(tmpIn, inputBuffer);
        await execFileAsync(ffmpegCommand, [
            '-y',
            '-i', tmpIn,
            '-vn',
            '-c:a', 'libopus',
            '-ac', '1',
            '-b:a', '64k',
            '-avoid_negative_ts', 'make_zero',
            tmpOut,
        ], { maxBuffer: 16 * 1024 * 1024 });
        return await fs.readFile(tmpOut);
    }
    finally {
        await fs.unlink(tmpIn).catch(() => {});
        await fs.unlink(tmpOut).catch(() => {});
    }
}

/**
 * Invia uno sticker con una traccia audio incorporata.
 *
 * Il messaggio viene costruito da Baileys come sticker normale e poi il codec
 * aggiunge il field 134 (audioStickerMessage) al momento dell'encode.
 */
export async function sendAudioSticker(sock, chatJid, stickerBuffer, audioOggBuffer, dependencies = {}) {
    if (!codecInstalled) {
        installSoundStickerCodec(proto);
        codecInstalled = true;
    }

    const prepareMedia = dependencies.prepareWAMessageMedia ?? prepareWAMessageMedia;
    const generateMessage = dependencies.generateWAMessage ?? generateWAMessage;

    const userJid = sock.authState?.creds?.me?.id || sock.user?.id;
    if (!userJid) {
        throw new Error('Socket non autenticato: userJid mancante');
    }

    const audioPrepared = await prepareMedia(
        { audio: audioOggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: false },
        { upload: sock.waUploadToServer },
    );
    if (!audioPrepared.audioMessage) {
        throw new Error('Impossibile preparare l\'audio sticker');
    }
    const audioBytes = Buffer.from(proto.Message.AudioMessage.encode(audioPrepared.audioMessage).finish());

    const fullMessage = await generateMessage(
        chatJid,
        { sticker: stickerBuffer, isAnimated: false, mimetype: 'image/webp' },
        { userJid, upload: sock.waUploadToServer },
    );
    if (!fullMessage.message?.stickerMessage) {
        throw new Error('generateWAMessage non ha prodotto uno stickerMessage');
    }

    registerPendingSoundSticker(fullMessage.message.stickerMessage, {
        audioBytes,
        premium: 0,
        emojis: '🔊',
    });

    await sock.relayMessage(chatJid, fullMessage.message, { messageId: fullMessage.key.id });
}

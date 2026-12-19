import { downloadYoutubeMp3 } from '../../lib/youtube/mp3.js';

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

function toYoutubeUrl(raw) {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value)
        return null;
    if (/^https?:\/\//i.test(value))
        return value;
    if (/^[A-Za-z0-9_-]{6,20}$/.test(value))
        return `https://www.youtube.com/watch?v=${value}`;
    return null;
}

export default {
    name: 'musicadl',
    hidden: true,
    category: 'fun',
    description: 'Scarica un brano selezionato da una playlist YouTube',
    execute: async ({ args, reply, sock, remoteJid, download = downloadYoutubeMp3 }) => {
        const url = toYoutubeUrl(args?.[0]);
        if (!url) {
            await reply('⚠️ Brano non valido.');
            return;
        }

        await reply('⏳ Scarico il brano selezionato...');

        let result;
        try {
            result = await download({ url });
        }
        catch {
            await reply('❌ Non sono riuscito a scaricare questo brano.');
            return;
        }

        try {
            if (result.buffer.length > MAX_AUDIO_BYTES) {
                await reply('❌ L’MP3 è troppo grande per WhatsApp (massimo 16 MB).');
                return;
            }

            await sock.sendMessage(remoteJid, {
                audio: result.buffer,
                mimetype: 'audio/mpeg',
                fileName: result.fileName,
            });
        }
        catch {
            await reply('❌ Ho scaricato l’MP3 ma non sono riuscito a inviarlo.');
        }
        finally {
            try {
                await result.cleanup?.();
            }
            catch {
                /* pulizia best-effort */
            }
        }
    },
};

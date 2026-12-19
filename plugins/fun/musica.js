import { downloadYoutubeMp3, parseYoutubeUrl } from '../../lib/youtube/mp3.js';

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

export const MUSICA_USAGE = [
    '🎵 *MUSICA*',
    '',
    'Uso: `/musica <link YouTube>`',
].join('\n');

export const MUSICA_DOWNLOADING = '⏳ Scarico e converto l’audio...';
export const MUSICA_TOO_LARGE = '❌ L’MP3 è troppo grande per WhatsApp (massimo 16 MB).';
export const MUSICA_DOWNLOAD_ERROR = '❌ Non sono riuscito a scaricare l’audio. Controlla il link e riprova.';
export const MUSICA_SEND_ERROR = '❌ Ho scaricato l’MP3 ma non sono riuscito a inviarlo.';

export default {
    name: 'musica',
    category: 'fun',
    emoji: '🎵',
    description: 'Scarica un video YouTube come MP3',
    execute: async ({ args, reply, sock, remoteJid, download = downloadYoutubeMp3 }) => {
        const url = parseYoutubeUrl((args ?? []).join(' '));
        if (!url) {
            await reply(MUSICA_USAGE);
            return;
        }

        await reply(MUSICA_DOWNLOADING);

        let result;
        try {
            result = await download({ url });
        }
        catch {
            await reply(MUSICA_DOWNLOAD_ERROR);
            return;
        }

        try {
            if (result.buffer.length > MAX_AUDIO_BYTES) {
                await reply(MUSICA_TOO_LARGE);
                return;
            }
            await sock.sendMessage(remoteJid, {
                audio: result.buffer,
                mimetype: 'audio/mpeg',
                fileName: result.fileName,
            });
        }
        catch {
            await reply(MUSICA_SEND_ERROR);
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

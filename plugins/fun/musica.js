import {
    downloadYoutubeMp3,
    getYoutubePlaylistItems,
    parseYoutubeTarget,
} from '../../lib/youtube/mp3.js';

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

export const MUSICA_USAGE = [
    '🎵 *MUSICA*',
    '',
    'Uso: `/musica <link YouTube>`',
    'Se il link è una playlist, ti mostro i brani da scaricare.',
].join('\n');

export const MUSICA_DOWNLOADING = '⏳ Scarico e converto l’audio...';
export const MUSICA_TOO_LARGE = '❌ L’MP3 è troppo grande per WhatsApp (massimo 16 MB).';
export const MUSICA_DOWNLOAD_ERROR = '❌ Non sono riuscito a scaricare l’audio. Controlla il link e riprova.';
export const MUSICA_SEND_ERROR = '❌ Ho scaricato l’MP3 ma non sono riuscito a inviarlo.';

// playlist mostrata come testo per evitare il relay interattivo bloccante

async function sendMp3({ sock, remoteJid, result }) {
    if (result.buffer.length > MAX_AUDIO_BYTES) {
        return { ok: false, reason: 'too_large' };
    }

    await sock.sendMessage(remoteJid, {
        audio: result.buffer,
        mimetype: 'audio/mpeg',
        fileName: result.fileName,
    });
    return { ok: true };
}

export default {
    name: 'musica',
    category: 'fun',
    emoji: '🎵',
    description: 'Scarica un video YouTube o un brano da una playlist',
    execute: async ({
        args,
        reply,
        sock,
        remoteJid,
        sendList,
        download = downloadYoutubeMp3,
        getPlaylistItems = getYoutubePlaylistItems,
    }) => {
        const target = parseYoutubeTarget(args?.[0]);
        if (!target) {
            await reply(MUSICA_USAGE);
            return;
        }

        if (target.kind === 'playlist') {
            let playlist;
            try {
                playlist = await getPlaylistItems({ url: target.url });
            }
            catch (error) {
                console.error('[musica] playlist error:', error);
                await reply(MUSICA_DOWNLOAD_ERROR);
                return;
            }

            if (!playlist.items.length) {
                await reply('❌ Playlist vuota o non leggibile.');
                return;
            }

            const lines = [
                `🎵 *${playlist.title}*`,
                '',
                `Brani trovati: ${playlist.items.length}`,
                '',
            ];
            for (const item of playlist.items) {
                lines.push(`${item.index}. ${item.title}`);
                lines.push(`   /musicadl ${item.id || item.url}`);
            }
            lines.push('', 'Per scaricare un brano scrivi il suo comando.');
            if (playlist.items[0]) {
                lines.push(`Esempio: /musicadl ${playlist.items[0].id || playlist.items[0].url}`);
            }
            await reply(lines.join('\n'));
            return;
        }

        await reply(MUSICA_DOWNLOADING);

        let result;
        try {
            result = await download({ url: target.url });
        }
        catch {
            await reply(MUSICA_DOWNLOAD_ERROR);
            return;
        }

        try {
            const outcome = await sendMp3({ sock, remoteJid, result });
            if (!outcome.ok) {
                await reply(MUSICA_TOO_LARGE);
                return;
            }
        }
        catch (error) {
            console.error('[musica] send error:', error);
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

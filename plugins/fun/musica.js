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

function buildPlaylistText(playlist) {
    const lines = [
        `🎵 *${playlist.title}*`,
        '',
        `Brani trovati: ${playlist.items.length}`,
        '',
    ];

    playlist.items.forEach((item) => {
        lines.push(`${item.index}. ${item.title}`);
    });

    lines.push('', 'Scegli un brano dal menu per scaricarlo.');
    return lines.join('\n');
}

function buildPlaylistRows(items) {
    return items.map((item) => ({
        title: `Scarica numero ${item.index}`,
        description: item.title.slice(0, 72),
        rowId: `/musicadl ${item.id || item.url}`,
    }));
}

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

            const text = buildPlaylistText(playlist);
            const rows = buildPlaylistRows(playlist.items);
            if (typeof sendList === 'function') {
                try {
                    await sendList({
                        title: 'Playlist YouTube',
                        text,
                        footer: 'GG-Bot • Musica',
                        buttonText: 'Scegli un brano',
                        rows,
                    });
                    return;
                }
                catch (error) {
                    console.error('[musica] sendList playlist failed:', error);
                }
            }

            await reply(text);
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

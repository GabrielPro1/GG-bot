import {
    downloadYoutubeMp3,
    getYoutubePlaylistItems,
    parseYoutubeTarget,
    PLAYLIST_MAX_ITEMS,
} from '../../lib/youtube/mp3.js';

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

export const MUSICA_USAGE = [
    '🎵 *MUSICA*',
    '',
    'Uso: `/musica <link YouTube>`',
    `Playlist: scarica i primi ${PLAYLIST_MAX_ITEMS} video.`,
    'Opzionale: `/musica <playlist> <numero>`',
].join('\n');

export const MUSICA_DOWNLOADING = '⏳ Scarico e converto l’audio...';
export const MUSICA_TOO_LARGE = '❌ L’MP3 è troppo grande per WhatsApp (massimo 16 MB).';
export const MUSICA_DOWNLOAD_ERROR = '❌ Non sono riuscito a scaricare l’audio. Controlla il link e riprova.';
export const MUSICA_SEND_ERROR = '❌ Ho scaricato l’MP3 ma non sono riuscito a inviarlo.';

function parseLimit(raw) {
    if (raw === undefined)
        return PLAYLIST_MAX_ITEMS;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1)
        return null;
    return Math.min(value, PLAYLIST_MAX_ITEMS);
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
    description: 'Scarica un video o una playlist YouTube come MP3',
    execute: async ({
        args,
        reply,
        sock,
        remoteJid,
        download = downloadYoutubeMp3,
        getPlaylistItems = getYoutubePlaylistItems,
    }) => {
        const target = parseYoutubeTarget(args?.[0]);
        if (!target) {
            await reply(MUSICA_USAGE);
            return;
        }

        if (target.kind === 'playlist') {
            const limit = parseLimit(args?.[1]);
            if (limit === null) {
                await reply(MUSICA_USAGE);
                return;
            }

            let playlist;
            try {
                playlist = await getPlaylistItems({ url: target.url, limit });
            }
            catch {
                await reply(MUSICA_DOWNLOAD_ERROR);
                return;
            }

            if (!playlist.items.length) {
                await reply('❌ Playlist vuota o non leggibile.');
                return;
            }

            await reply(`⏳ Playlist *${playlist.title}*: scarico ${playlist.items.length}/${playlist.total} brani...`);

            let sent = 0;
            let failed = 0;
            for (const item of playlist.items) {
                let result;
                try {
                    result = await download({ url: item.url });
                }
                catch {
                    failed += 1;
                    continue;
                }

                try {
                    const outcome = await sendMp3({ sock, remoteJid, result });
                    if (outcome.ok) {
                        sent += 1;
                    }
                    else {
                        failed += 1;
                        await reply(`❌ *${result.title}*: MP3 troppo grande (massimo 16 MB).`);
                    }
                }
                catch {
                    failed += 1;
                    await reply(`❌ Non sono riuscito a inviare *${result.title}*.`);
                }
                finally {
                    try {
                        await result.cleanup?.();
                    }
                    catch {
                        /* pulizia best-effort */
                    }
                }
            }

            await reply(`✅ Playlist completata: ${sent} inviati, ${failed} falliti.`);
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

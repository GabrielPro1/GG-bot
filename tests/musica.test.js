import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import musica, { MUSICA_DOWNLOAD_ERROR, MUSICA_SEND_ERROR, MUSICA_TOO_LARGE, MUSICA_USAGE } from '../plugins/fun/musica.js';
import { downloadYoutubeMp3, getYoutubePlaylistItems, parseYoutubeTarget, parseYoutubeUrl } from '../lib/youtube/mp3.js';

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

describe('/musica URL', () => {
    it('accetta link YouTube con e senza schema', () => {
        assert.equal(parseYoutubeUrl(YOUTUBE_URL), YOUTUBE_URL);
        assert.equal(parseYoutubeUrl('youtu.be/aqz-KE-bpKQ'), 'https://youtu.be/aqz-KE-bpKQ');
    });

    it('rifiuta altri siti', () => {
        assert.equal(parseYoutubeUrl('https://example.com/video'), null);
        assert.equal(parseYoutubeUrl('https://youtube.com.evil.test/watch?v=abc'), null);
        assert.equal(parseYoutubeUrl(''), null);
    });

    it('riconosce una playlist YouTube', () => {
        assert.deepEqual(parseYoutubeTarget('https://www.youtube.com/playlist?list=PL123'), {
            kind: 'playlist',
            url: 'https://www.youtube.com/playlist?list=PL123',
            listId: 'PL123',
        });
        assert.equal(parseYoutubeUrl('https://www.youtube.com/playlist?list=PL123'), null);
    });

    it('tratta un video con list come video singolo', () => {
        const target = parseYoutubeTarget('https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PL123');
        assert.equal(target.kind, 'video');
    });
});

describe('download MP3', () => {
    it(' converte e restituisce il buffer con cleanup', async () => {
        const events = [];
        const directory = path.join('tmp', 'gg-musica-1');
        const buffer = Buffer.from('fake-mp3');

        const result = await downloadYoutubeMp3({
            url: YOUTUBE_URL,
            ffmpegPath: '/usr/bin/ffmpeg',
            fetchAudio: async ({ url, inputPath }) => {
                events.push(['fetch', url, inputPath]);
                return { videoDetails: { title: 'Brano: prova? "test"' } };
            },
            runFfmpeg: async (binary, args) => {
                events.push(['ffmpeg', binary, args]);
            },
            fs: {
                mkdtemp: async (prefix) => {
                    events.push(['mkdtemp', prefix]);
                    return directory;
                },
                readFile: async (file) => {
                    events.push(['readFile', file]);
                    return buffer;
                },
                rm: async (target, options) => {
                    events.push(['rm', target, options]);
                },
            },
            tempRoot: 'tmp',
        });

        assert.deepEqual(result.buffer, buffer);
        assert.equal(result.title, 'Brano: prova? "test"');
        assert.equal(result.fileName, 'Brano prova test.mp3');
        assert.equal(events[0][0], 'mkdtemp');
        assert.equal(events[1][1], YOUTUBE_URL);
        assert.deepEqual(events[2][1], '/usr/bin/ffmpeg');
        assert.ok(events[2][2].includes(path.join(directory, 'audio.source')));
        assert.ok(events[2][2].includes(path.join(directory, 'audio.mp3')));
        assert.equal(events[3][1], path.join(directory, 'audio.mp3'));

        await result.cleanup();
        assert.equal(events[4][0], 'rm');
    });

    it('pulisce la cartella temporanea se la conversione fallisce', async () => {
        const events = [];
        await assert.rejects(() => downloadYoutubeMp3({
            url: YOUTUBE_URL,
            fetchAudio: async () => { throw new Error('video non disponibile'); },
            fs: {
                mkdtemp: async () => 'tmp/gg-musica-2',
                readFile: async () => Buffer.alloc(0),
                rm: async (target, options) => events.push([target, options]),
            },
        }), /video non disponibile/);

        assert.equal(events.length, 1);
        assert.equal(events[0][1].recursive, true);
    });

    it('legge i primi elementi di una playlist', async () => {
        const result = await getYoutubePlaylistItems({
            url: 'https://www.youtube.com/playlist?list=PL123',
            limit: 2,
            ytdl: {
                getPlaylist: async () => ({
                    title: 'Mix',
                    videos: [
                        { id: 'a', title: 'A', url: 'https://www.youtube.com/watch?v=a' },
                        { id: 'b', title: 'B', url: 'https://www.youtube.com/watch?v=b' },
                        { id: 'c', title: 'C', url: 'https://www.youtube.com/watch?v=c' },
                    ],
                }),
            },
        });

        assert.equal(result.title, 'Mix');
        assert.equal(result.total, 3);
        assert.deepEqual(result.items.map((item) => item.url), [
            'https://www.youtube.com/watch?v=a',
            'https://www.youtube.com/watch?v=b',
        ]);
    });
});

describe('/musica', () => {
    it('chiede il link se manca', async () => {
        const replies = [];
        let downloaded = false;
        await musica.execute({
            args: [],
            reply: async (text) => replies.push(text),
            download: async () => { downloaded = true; },
        });
        assert.deepEqual(replies, [MUSICA_USAGE]);
        assert.equal(downloaded, false);
    });

    it('invia l MP3 scaricato', async () => {
        const replies = [];
        const calls = [];
        const buffer = Buffer.from('mp3');
        let cleaned = false;

        await musica.execute({
            args: ['https://youtu.be/abc123'],
            reply: async (text) => replies.push(text),
            download: async (options) => {
                calls.push(['download', options]);
                return {
                    buffer,
                    fileName: 'brano.mp3',
                    cleanup: async () => { cleaned = true; },
                };
            },
            sock: {
                sendMessage: async (jid, payload) => calls.push(['send', jid, payload]),
            },
            remoteJid: '123@s.whatsapp.net',
        });

        assert.equal(calls[0][0], 'download');
        assert.equal(calls[0][1].url, 'https://youtu.be/abc123');
        assert.deepEqual(calls[1], [
            'send',
            '123@s.whatsapp.net',
            { audio: buffer, mimetype: 'audio/mpeg', fileName: 'brano.mp3' },
        ]);
        assert.equal(cleaned, true);
        assert.ok(replies.some((text) => text.includes('Scarico')));
    });

    it('non invia un audio troppo grande', async () => {
        const replies = [];
        let sent = false;
        let cleaned = false;
        await musica.execute({
            args: [YOUTUBE_URL],
            reply: async (text) => replies.push(text),
            download: async () => ({
                buffer: Buffer.alloc(16 * 1024 * 1024 + 1),
                fileName: 'grande.mp3',
                cleanup: async () => { cleaned = true; },
            }),
            sock: { sendMessage: async () => { sent = true; } },
            remoteJid: 'chat',
        });
        assert.equal(sent, false);
        assert.equal(cleaned, true);
        assert.ok(replies.includes(MUSICA_TOO_LARGE));
    });

    it('avvisa se il download fallisce', async () => {
        const replies = [];
        await musica.execute({
            args: [YOUTUBE_URL],
            reply: async (text) => replies.push(text),
            download: async () => { throw new Error('errore'); },
        });
        assert.ok(replies.includes(MUSICA_DOWNLOAD_ERROR));
    });

    it('avvisa se linvio fallisce', async () => {
        const replies = [];
        await musica.execute({
            args: [YOUTUBE_URL],
            reply: async (text) => replies.push(text),
            download: async () => ({
                buffer: Buffer.from('mp3'),
                fileName: 'brano.mp3',
                cleanup: async () => {},
            }),
            sock: { sendMessage: async () => { throw new Error('send failed'); } },
            remoteJid: 'chat',
        });
        assert.ok(replies.includes(MUSICA_SEND_ERROR));
    });

    it('scarica i primi brani di una playlist', async () => {
        const replies = [];
        const sent = [];
        await musica.execute({
            args: ['https://www.youtube.com/playlist?list=PL123', '2'],
            reply: async (text) => replies.push(text),
            getPlaylistItems: async () => ({
                title: 'Mix',
                total: 3,
                items: [
                    { url: 'https://www.youtube.com/watch?v=a', title: 'A' },
                    { url: 'https://www.youtube.com/watch?v=b', title: 'B' },
                ],
            }),
            download: async ({ url }) => ({
                buffer: Buffer.from('mp3-' + url),
                fileName: url.slice(-1) + '.mp3',
                title: url.slice(-1),
                cleanup: async () => {},
            }),
            sock: { sendMessage: async (_jid, payload) => sent.push(payload.fileName) },
            remoteJid: 'chat',
        });
        assert.deepEqual(sent, ['a.mp3', 'b.mp3']);
        assert.ok(replies.some((text) => text.includes('Playlist *Mix*')));
        assert.ok(replies.some((text) => text.includes('2 inviati, 0 falliti')));
    });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import musicadl from '../plugins/fun/musicadl.js';

describe('/musicadl', () => {
    it('scarica il brano selezionato', async () => {
        const replies = [];
        const calls = [];
        let cleaned = false;
        await musicadl.execute({
            args: ['abc123'],
            reply: async (text) => replies.push(text),
            download: async ({ url }) => {
                calls.push(url);
                return {
                    buffer: Buffer.from('mp3'),
                    fileName: 'brano.mp3',
                    cleanup: async () => { cleaned = true; },
                };
            },
            sock: { sendMessage: async (_jid, payload) => calls.push(payload.fileName) },
            remoteJid: 'chat',
        });

        assert.deepEqual(calls, ['https://www.youtube.com/watch?v=abc123', 'brano.mp3']);
        assert.equal(cleaned, true);
        assert.ok(replies.some((text) => text.includes('Scarico')));
    });
});

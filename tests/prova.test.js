import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import prova from '../plugins/fun/prova.js';

describe('/prova', () => {
    it('invia un numero a caso', async () => {
        const replies = [];
        const calls = [];
        await prova.execute({
            reply: async (text) => replies.push(text),
            rng: (min, max) => {
                calls.push([min, max]);
                return 42;
            },
        });
        assert.deepEqual(calls, [[1, 100]]);
        assert.deepEqual(replies, ['🔢 Numero a caso: *42*']);
    });
});

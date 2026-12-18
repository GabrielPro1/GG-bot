import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import voto from '../plugins/utility/voto.js';
import votopick from '../plugins/utility/votopick.js';

describe('/voto', () => {
    it('è riservato all owner per la creazione', () => {
        assert.equal(voto.ownerOnly, true);
    });

    it('mostra uso se manca il titolo', async () => {
        const replies = [];
        await voto.execute({ args: [], text: '/voto', reply: async (t) => replies.push(t), sendList: async () => {} , sock: {}, identity: {}, remoteJid: '' });
        assert.equal(replies.length, 1);
        assert.match(replies[0], /Uso: \/voto <titolo>/);
    });

    it('genera una lista con 25 opzioni e titolo senza-bisogno di parentesi', async () => {
        let captured;
        await voto.execute({
            args: ['Miglior', 'colore'],
            text: '/voto Miglior colore',
            reply: async () => {},
            sendList: async (opts) => { captured = opts; },
            sock: {},
            identity: {},
            remoteJid: '',
        });
        assert.ok(captured);
        assert.equal(captured.rows.length, 25);
        assert.match(captured.text, /Miglior colore/);
        assert.equal(captured.rows[0].rowId, '/votopick 0');
        assert.equal(captured.rows[24].rowId, '/votopick 24');
    });

    it('registra la scelta, conferma e notifica owner', async () => {
        const replies = [];
        const sent = [];
        const oldOwners = process.env.BOT_OWNERS;
        process.env.BOT_OWNERS = '393331234567';
        try {
            await votopick.execute({
                args: ['3'],
                reply: async (t) => replies.push(t),
                sock: { sendMessage: async (jid, msg) => sent.push({ jid, msg }) },
                identity: { pn: '393339999999@s.whatsapp.net' },
                remoteJid: '393339999999@s.whatsapp.net',
            });
        } finally {
            if (oldOwners === undefined) delete process.env.BOT_OWNERS;
            else process.env.BOT_OWNERS = oldOwners;
        }
        assert.equal(replies.length, 1);
        assert.match(replies[0], /Voto registrato/);
        assert.match(replies[0], /9\+/);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, '393331234567@s.whatsapp.net');
        assert.match(sent[0].msg.text, /\+393339999999/);
        assert.match(sent[0].msg.text, /9\+/);
    });

    it('notifica una sola volta se l owner e configurato come lid e numero', async () => {
        const sent = [];
        const oldOwners = process.env.BOT_OWNERS;
        process.env.BOT_OWNERS = '393331234567@lid,393331234567@s.whatsapp.net';
        try {
            await votopick.execute({
                args: ['0'],
                reply: async () => {},
                sock: { sendMessage: async (jid, msg) => sent.push({ jid, msg }) },
                identity: { pn: '393339999999@s.whatsapp.net' },
                remoteJid: '393339999999@s.whatsapp.net',
            });
        } finally {
            if (oldOwners === undefined) delete process.env.BOT_OWNERS;
            else process.env.BOT_OWNERS = oldOwners;
        }
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, '393331234567@s.whatsapp.net');
    });

    it('usa solo il numero se owner ha lid e pn diversi', async () => {
        const sent = [];
        const oldOwners = process.env.BOT_OWNERS;
        process.env.BOT_OWNERS = '999999999999999@lid,393331234567@s.whatsapp.net';
        try {
            await votopick.execute({
                args: ['0'],
                reply: async () => {},
                sock: { sendMessage: async (jid, msg) => sent.push({ jid, msg }) },
                identity: { pn: '393339999999@s.whatsapp.net' },
                remoteJid: '393339999999@s.whatsapp.net',
            });
        } finally {
            if (oldOwners === undefined) delete process.env.BOT_OWNERS;
            else process.env.BOT_OWNERS = oldOwners;
        }
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, '393331234567@s.whatsapp.net');
    });
});

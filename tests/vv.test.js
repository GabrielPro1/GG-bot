import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerMessageLogger } from '../handler.js';
import { IdentityService } from '../lib/identity/identity.service.js';
import vv from '../plugins/utility/vv.js';

const GROUP = '120363000000000000@g.us';
const USER = '393534215501@s.whatsapp.net';
const OTHER = '393000000000@s.whatsapp.net';

function viewOnceImage() {
    return {
        viewOnceMessageV2: {
            message: {
                imageMessage: {
                    url: 'https://example.invalid/view-once.jpg',
                    mimetype: 'image/jpeg',
                    caption: 'ciao',
                    viewOnce: true,
                },
            },
        },
    };
}

function makeHarness(message, overrides = {}) {
    const sent = [];
    const replies = [];
    const downloaded = [];
    const sock = {
        async sendMessage(jid, content) {
            sent.push({ jid, content });
            return {};
        },
    };
    const call = {
        sock,
        chatJid: GROUP,
        senderJid: USER,
        identity: { userId: 'u1', pn: USER, lid: null },
        reply: async (text) => replies.push(text),
        quoted: {
            jid: OTHER,
            stanzaId: 'quoted-id',
            message,
        },
        downloadMedia: async (mediaMessage, type, options) => {
            downloaded.push({ mediaMessage, type, options });
            return Buffer.from('media-bytes');
        },
        ...overrides,
    };
    return { call, sent, replies, downloaded };
}

describe('/vv', () => {
    it('exposes the command metadata', () => {
        assert.equal(vv.name, 'vv');
        assert.equal(vv.category, 'utility');
        assert.ok(vv.emoji);
        assert.ok(vv.description);
    });

    it('sends the missing-quote error in private', async () => {
        const { call, replies, sent } = makeHarness(null);
        call.quoted = null;
        await vv.execute(call);

        assert.equal(replies.length, 0);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
        assert.match(sent[0].content.text, /Rispondi a una foto\/video/);
    });

    it('sends the non-view-once error in private', async () => {
        const { call, replies, sent } = makeHarness({
            imageMessage: {
                url: 'https://example.invalid/normal.jpg',
                mimetype: 'image/jpeg',
            },
        });
        await vv.execute(call);

        assert.equal(replies.length, 0);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
        assert.match(sent[0].content.text, /non è una foto\/video visualizzabile una volta/);
    });

    it('downloads a view-once image and sends it to the command author in private', async () => {
        const { call, sent, replies, downloaded } = makeHarness(viewOnceImage());
        await vv.execute(call);

        assert.equal(downloaded.length, 1);
        assert.equal(downloaded[0].type, 'buffer');
        assert.equal(downloaded[0].mediaMessage.message.viewOnceMessageV2.message.imageMessage.caption, 'ciao');
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
        assert.equal(sent[0].content.image.toString(), 'media-bytes');
        assert.equal(sent[0].content.mimetype, 'image/jpeg');
        assert.equal(sent[0].content.caption, 'ciao');
        assert.equal(replies.length, 0);
    });

    it('recognizes a view-once wrapper nested in an ephemeral message', async () => {
        const { call, sent } = makeHarness({
            ephemeralMessage: {
                message: viewOnceImage(),
            },
        });
        await vv.execute(call);

        assert.equal(sent.length, 1);
        assert.equal(sent[0].content.image.toString(), 'media-bytes');
    });

    it('sends a view-once video as a normal video', async () => {
        const { call, sent } = makeHarness({
            viewOnceMessage: {
                message: {
                    videoMessage: {
                        url: 'https://example.invalid/view-once.mp4',
                        mimetype: 'video/mp4',
                        caption: 'video',
                        viewOnce: true,
                    },
                },
            },
        });
        await vv.execute(call);

        assert.equal(sent.length, 1);
        assert.equal(sent[0].content.video.toString(), 'media-bytes');
        assert.equal(sent[0].content.mimetype, 'video/mp4');
        assert.equal(sent[0].content.caption, 'video');
    });

    it('sends the media in the current chat when /vv is used in a private chat', async () => {
        const { call, sent, replies } = makeHarness(viewOnceImage(), {
            chatJid: USER,
            senderJid: USER,
        });
        await vv.execute(call);

        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
        assert.equal(replies.length, 0);
    });

    it('supports handlers that pass remoteJid instead of chatJid', async () => {
        const { call, sent } = makeHarness(viewOnceImage(), {
            chatJid: undefined,
            remoteJid: GROUP,
        });
        await vv.execute(call);

        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
    });

    it('falls back to the identity PN when the group participant is missing', async () => {
        const { call, sent } = makeHarness(viewOnceImage(), { senderJid: null });
        await vv.execute(call);

        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
    });

    it('sends a download failure in private', async () => {
        const { call, sent, replies } = makeHarness(viewOnceImage(), {
            downloadMedia: async () => {
                throw new Error('expired');
            },
        });
        await vv.execute(call);

        assert.equal(replies.length, 0);
        assert.equal(sent.length, 1);
        assert.equal(sent[0].jid, USER);
        assert.match(sent[0].content.text, /scaduto o non più scaricabile/);
    });

    it('receives the quoted media and group sender from the message handler', async () => {
        const identityService = new IdentityService({}, undefined);
        const captured = [];
        const socket = {
            ev: new EventEmitter(),
            user: { id: '999999@s.whatsapp.net' },
            async sendMessage() {
                return {};
            },
        };
        registerMessageLogger(socket, identityService, {
            async handle(text, context) {
                captured.push({ text, context });
                return true;
            },
        });
        const quotedMessage = viewOnceImage();

        socket.ev.emit('messages.upsert', {
            messages: [{
                key: {
                    remoteJid: GROUP,
                    participant: USER,
                    id: 'vv-message',
                    fromMe: false,
                },
                message: {
                    extendedTextMessage: {
                        text: '/vv',
                        contextInfo: {
                            stanzaId: 'quoted-id',
                            participant: OTHER,
                            quotedMessage,
                        },
                    },
                },
            }],
            type: 'notify',
        });
        await new Promise((resolve) => setImmediate(resolve));

        assert.equal(captured.length, 1);
        assert.equal(captured[0].text, '/vv');
        assert.equal(captured[0].context.senderJid, USER);
        assert.equal(captured[0].context.quoted.stanzaId, 'quoted-id');
        assert.deepEqual(captured[0].context.quoted.message, quotedMessage);
    });
});

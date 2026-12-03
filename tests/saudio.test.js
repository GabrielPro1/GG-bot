import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { proto } from '@whiskeysockets/baileys';
import { clearPending, getPending, setPending } from '../lib/commands/saudio-pending.js';
import { sendAudioSticker, toOggOpus } from '../lib/media/saudio.js';
import saudioCommand, { SAUDIO_STICKER_PROMPT } from '../plugins/fun/saudio.js';
import { registerMessageLogger } from '../handler.js';
import { IdentityService } from '../lib/identity/identity.service.js';

const execFileAsync = promisify(execFile);
const JID = '123456789@s.whatsapp.net';

describe('/saudio', () => {
    it('avvia il flusso e mette in attesa dello sticker', async () => {
        const identity = { userId: 'saudio-user' };
        let reply = null;
        try {
            await saudioCommand.execute({
                identity,
                remoteJid: JID,
                reply: async (text) => {
                    reply = text;
                },
            });

            const pending = getPending(identity.userId);
            assert.equal(pending?.step, 'sticker');
            assert.equal(pending?.chat, JID);
            assert.equal(reply, SAUDIO_STICKER_PROMPT);
            assert.match(reply, /sticker/);
        }
        finally {
            clearPending(identity.userId);
        }
    });

    it('ricorda cosa inviare mentre è in attesa e accetta annulla', async () => {
        const identityService = new IdentityService({}, undefined);
        const identity = identityService.fromJid(JID);
        const sent = [];
        const socket = {
            ev: new EventEmitter(),
            user: { id: '999999@s.whatsapp.net' },
            async sendMessage(jid, content) {
                sent.push({ jid, content });
                return {};
            },
        };
        registerMessageLogger(socket, identityService, { handle: async () => false });

        try {
            setPending(identity.userId, { chat: JID, step: 'sticker' });
            socket.ev.emit('messages.upsert', {
                messages: [{
                    key: { remoteJid: JID, id: 'm-saudio-reminder', fromMe: false },
                    message: { conversation: 'ciao' },
                }],
                type: 'notify',
            });
            await new Promise((resolve) => setImmediate(resolve));

            assert.equal(sent.length, 1);
            assert.match(sent[0].content.text, /Inviami uno \*sticker\*/);

            socket.ev.emit('messages.upsert', {
                messages: [{
                    key: { remoteJid: JID, id: 'm-saudio-cancel', fromMe: false },
                    message: { conversation: 'annulla' },
                }],
                type: 'notify',
            });
            await new Promise((resolve) => setImmediate(resolve));

            assert.equal(getPending(identity.userId), undefined);
            assert.equal(sent.length, 2);
            assert.match(sent[1].content.text, /annullata/i);
        }
        finally {
            clearPending(identity.userId);
        }
    });

    it('converte un audio in Ogg/Opus con il binario incluso', async () => {
        const source = join(tmpdir(), `saudio-test-${process.pid}.wav`);
        try {
            await execFileAsync(ffmpegPath, [
                '-y',
                '-f', 'lavfi',
                '-i', 'sine=frequency=440:duration=0.25',
                source,
            ]);
            const ogg = await toOggOpus(await readFile(source));
            assert.equal(ogg.subarray(0, 4).toString(), 'OggS');
        }
        finally {
            await unlink(source).catch(() => {});
        }
    });

    it('registra l\'audio nel payload dello sticker prima del relay', async () => {
        const relayed = [];
        const audioBytes = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
        const socket = {
            user: { id: '999999@s.whatsapp.net' },
            waUploadToServer: async () => ({}),
            async relayMessage(jid, message, options) {
                relayed.push({ jid, message, options });
            },
        };
        const dependencies = {
            prepareWAMessageMedia: async () => ({
                audioMessage: proto.Message.AudioMessage.create({
                    mimetype: 'audio/ogg; codecs=opus',
                }),
            }),
            generateWAMessage: async () => ({
                key: { id: 'saudio-message-id' },
                message: {
                    stickerMessage: proto.Message.StickerMessage.create({
                        mimetype: 'image/webp',
                        fileEncSha256: Buffer.from('sticker-hash'),
                    }),
                },
            }),
        };

        await sendAudioSticker(
            socket,
            JID,
            Buffer.from('sticker'),
            audioBytes,
            dependencies,
        );

        assert.equal(relayed.length, 1);
        assert.equal(relayed[0].jid, JID);
        assert.equal(relayed[0].options.messageId, 'saudio-message-id');
        assert.ok(relayed[0].message.stickerMessage, 'lo sticker deve restare nel messaggio');

        const encoded = proto.Message.encode(relayed[0].message).finish();
        assert.ok(encoded.includes(Buffer.from([0xb2, 0x08])), 'deve contenere il field 134');
        assert.ok(
            encoded.includes(Buffer.from('audio/ogg; codecs=opus')),
            'l\'AudioMessage deve essere incorporato nello sticker',
        );
    });
});

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerMessageLogger } from '../handler.js';
import { IdentityService } from '../lib/identity/identity.service.js';
import { CommandRegistry } from '../lib/commands/registry.js';
import { CommandDispatcher } from '../lib/commands/dispatcher.js';
import { OwnerService } from '../config.js';
import menuCommand from '../plugins/core/menu.js';
import sezioneCommand from '../plugins/core/sezione.js';

const CHAT_JID = '120363000000000000@g.us';

function makeCommand(name, category, emoji) {
    return { name, category, emoji, description: `${name} desc`, execute: async () => {} };
}

/**
 * Guida il vero handler dei messaggi con un socket fittizio, così possiamo ispezionare
 * l'esatta payload consegnata a relayMessage per /menu e /sezione.
 */
function createHarness() {
    const listeners = new Map();
    const relayed = [];
    const texts = [];
    const images = [];
    const harness = { relayFailTimes: 0, imageSendShouldThrow: false, uploadShouldThrow: false };

    const sock = {
        user: { id: '393516059068:1@s.whatsapp.net' },
        ev: { on: (event, cb) => listeners.set(event, cb) },
        waUploadToServer: async () => {
            if (harness.uploadShouldThrow) {
                throw new Error('simulated upload failure');
            }
            return {
                mediaKey: Buffer.alloc(32, 1).toString('base64'),
                directPath: '/v/t62.0-24/1_1234567890',
                fileEncSha256: Buffer.alloc(32, 7).toString('base64'),
                fileSha256: Buffer.alloc(32, 8).toString('base64'),
                fileLength: '2048',
                mimetype: 'image/png',
            };
        },
        relayMessage: async (jid, message, opts) => {
            if (harness.relayFailTimes > 0) {
                harness.relayFailTimes -= 1;
                throw new Error('simulated relay failure');
            }
            relayed.push({ jid, message, opts });
            return { key: { id: 'FAKE' } };
        },
        sendMessage: async (jid, content) => {
            if (content.image) {
                if (harness.imageSendShouldThrow) {
                    throw new Error('simulated image send failure');
                }
                images.push(content);
            }
            else {
                texts.push(content);
            }
            return { key: { id: 'FAKE' } };
        },
    };

    const registry = new CommandRegistry();
    registry.register(makeCommand('ping', 'core', '🏓'));
    registry.register(makeCommand('ruba', 'rpg', '💰'));
    registry.register(makeCommand('uso', 'rpg', '🎯'));
    registry.register(makeCommand('aggiungimonete', 'owner', '👑'));
    registry.register(sezioneCommand);
    registry.register(menuCommand);

    const dispatcher = new CommandDispatcher(registry, {}, new OwnerService({ owners: [] }));
    registerMessageLogger(sock, new IdentityService(), dispatcher);

    // L'handler è fire and forget, quindi attendiamo che il comando produca il suo
    // singolo messaggio invece di indovinare un ritardo fisso.
    const total = () => relayed.length + texts.length + images.length;
    const send = async (text) => {
        const base = total();
        await listeners.get('messages.upsert')({
            messages: [
                {
                    key: { id: `MSG-${text}`, remoteJid: CHAT_JID, participant: '393516059068@s.whatsapp.net' },
                    message: { conversation: text },
                    messageTimestamp: Date.now(),
                },
            ],
            type: 'notify',
        });
        const deadline = Date.now() + 10_000;
        while (total() === base) {
            if (Date.now() > deadline) {
                throw new Error('timed out waiting for the handler to answer');
            }
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
        // lascia che ogni output residuo abbia il tempo di arrivare
        await new Promise((resolve) => setTimeout(resolve, 50));
    };

    return Object.assign(harness, { send, relayed, texts, images });
}

/** Legge le righe single_select da una delle due forme interactive. */
function readRows(entry) {
    const im = entry.message.interactiveMessage;
    const card = im.carouselMessage ? im.carouselMessage.cards[0] : im;
    const flow = card.nativeFlowMessage;
    const params = JSON.parse(flow.buttons[0].buttonParamsJson);
    return {
        im,
        card,
        flow,
        buttonName: flow.buttons[0].name,
        sectionTitle: params.sections[0].title,
        rows: params.sections[0].rows,
    };
}

function hasBizNode(opts) {
    return (opts.additionalNodes ?? []).some((node) => node.tag === 'biz');
}

function isCarousel(entry) {
    return Boolean(entry.message.interactiveMessage.carouselMessage);
}

describe('Menu rides on one carousel with the biz node', () => {
    let harness;

    beforeEach(() => {
        harness = createHarness();
    });

    it('sends /menu as plain text', async () => {
        await harness.send('/menu');
        assert.equal(harness.relayed.length, 0);
        assert.equal(harness.texts.length, 1);
        assert.match(harness.texts[0].text, /GG BOT/);
        assert.match(harness.texts[0].text, /\/sezione core/);
        assert.match(harness.texts[0].text, /\/sezione rpg/);
    });

    it('sends a section as plain text, with no image and no relay', async () => {
        await harness.send('/sezione rpg');
        assert.equal(harness.relayed.length, 0, 'a section is a text list, not an interactive message');
        assert.equal(harness.images.length, 0);
        assert.equal(harness.texts.length, 1);
    });

    it('lists the commands of a section in the decorative font', async () => {
        await harness.send('/sezione rpg');
        const { text } = harness.texts[0];
        assert.match(text, /💰/);
        assert.match(text, /𝐄𝐂𝐎𝐍𝐎𝐌𝐈𝐀/, 'the section name goes in the decorative font');
        assert.ok(text.includes('/𝐫𝐮𝐛𝐚'), `ruba missing from:
${text}`);
        assert.ok(text.includes('/𝐮𝐬𝐨'), `uso missing from:
${text}`);
        assert.ok(text.includes('⮕'), 'the bullets come from the menu style');
        assert.ok(!/Scegli/.test(text), 'no selection button may be advertised');
    });
});

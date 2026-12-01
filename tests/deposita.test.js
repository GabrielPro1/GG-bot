import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clearPending } from '../lib/commands/deposit-pending.js';
import { CommandDispatcher } from '../lib/commands/dispatcher.js';
import { CommandRegistry } from '../lib/commands/registry.js';
import { IdentityService } from '../lib/identity/identity.service.js';
import { PlayerRepository } from '../lib/rpg/player.repository.js';
import { RpgService } from '../lib/rpg/rpg.service.js';
import depositaCommand from '../plugins/rpg/deposita.js';
import { createTestDb } from './helpers.js';

const JID = '1000@s.whatsapp.net';

describe('/deposita interactive buttons', () => {
    let db;
    let identity;
    let rpg;

    beforeEach(() => {
        db = createTestDb();
        identity = new IdentityService({}, db).fromJid(JID);
        rpg = new RpgService(new PlayerRepository(db));
        rpg.getOrCreatePlayer(identity.userId);
    });

    afterEach(() => {
        clearPending(identity.userId);
        db.close();
    });

    it('mostra i quattro bottoni con gli importi rapidi', async () => {
        let captured = null;
        const replies = [];
        await depositaCommand.execute({
            args: [],
            identity,
            rpg,
            remoteJid: JID,
            reply: async (text) => replies.push(text),
            sendButtons: async (options) => {
                captured = options;
            },
        });

        assert.ok(captured, 'sendButtons deve essere chiamato');
        assert.equal(captured.buttons.length, 4);
        assert.deepEqual(captured.buttons.map((button) => button.id), [
            '/deposita 25%',
            '/deposita 50%',
            '/deposita 75%',
            '/deposita tutto',
        ]);
        assert.equal(captured.buttons[0].displayText, '💸 25%');
        assert.equal(captured.buttons[3].displayText, '🏦 Tutto');
        assert.match(captured.text, /25%/);
        assert.match(captured.text, /Portafoglio/);
        assert.equal(replies.length, 0, 'con i bottoni non serve anche il testo separato');
    });

    it('gli id dei bottoni non contengono l\'utente o altri jid', async () => {
        let captured = null;
        await depositaCommand.execute({
            args: [],
            identity,
            rpg,
            remoteJid: JID,
            reply: async () => undefined,
            sendButtons: async (options) => {
                captured = options;
            },
        });

        for (const button of captured.buttons) {
            assert.equal(button.id.includes(identity.userId), false);
            assert.equal(button.id.includes('@'), false);
        }
    });

    it('usa un messaggio testuale se sendButtons non è disponibile', async () => {
        const replies = [];
        await depositaCommand.execute({
            args: [],
            identity,
            rpg,
            remoteJid: JID,
            reply: async (text) => replies.push(text),
        });

        assert.equal(replies.length, 1);
        assert.match(replies[0], /25%/);
        assert.match(replies[0], /Portafoglio/);
    });

    it('il click su 25% esegue il deposito vero tramite il dispatcher', async () => {
        const registry = new CommandRegistry();
        registry.register(depositaCommand);
        const dispatcher = new CommandDispatcher(registry, rpg, {});
        let output = '';
        await dispatcher.handle('/deposita 25%', {
            identity,
            remoteJid: JID,
            reply: async (text) => {
                output = text;
            },
        });

        assert.match(output, /Deposito riuscito/);
        assert.equal(rpg.getWalletBalance(identity.userId), 75);
        assert.equal(rpg.getBankBalance(identity.userId), 25);
    });
});

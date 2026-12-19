import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import aggiorna from '../plugins/owner/aggiorna.js';
import { buildGitPullArgs, runGitPull } from '../lib/deploy/git.js';
import { restartBot } from '../lib/deploy/restart.js';

describe('/aggiorna', () => {
    it('è riservato all owner', () => {
        assert.equal(aggiorna.ownerOnly, true);
    });

    it('non accetta argomenti', async () => {
        const replies = [];
        let pulled = false;
        let restarted = false;
        await aggiorna.execute({
            args: ['origin', 'personal'],
            reply: async (text) => replies.push(text),
            gitPull: async () => { pulled = true; return { ok: true }; },
            restart: async () => { restarted = true; return { ok: true }; },
        });
        assert.deepEqual(replies, ['Uso: /aggiorna']);
        assert.equal(pulled, false);
        assert.equal(restarted, false);
    });

    it('fa il pull e poi riavvia', async () => {
        const replies = [];
        const calls = [];
        await aggiorna.execute({
            args: [],
            reply: async (text) => replies.push(text),
            gitPull: async (options) => { calls.push({ step: 'pull', options }); return { ok: true, stdout: 'Already up to date.' }; },
            restart: async (options) => { calls.push({ step: 'restart', options }); return { ok: true }; },
            cwd: '/tmp/gg-bot',
        });
        assert.equal(calls[0].step, 'pull');
        assert.deepEqual(calls[0].options, { cwd: '/tmp/gg-bot' });
        assert.equal(calls[1].step, 'restart');
        assert.deepEqual(calls[1].options, { cwd: '/tmp/gg-bot' });
        assert.match(replies.join('\n'), /Pull completato/);
    });

    it('non riavvia se il pull fallisce', async () => {
        const replies = [];
        let restarted = false;
        await aggiorna.execute({
            args: [],
            reply: async (text) => replies.push(text),
            gitPull: async () => ({ ok: false, error: 'errore', stderr: 'conflitto' }),
            restart: async () => { restarted = true; return { ok: true }; },
        });
        assert.equal(restarted, false);
        assert.match(replies.join('\n'), /Aggiornamento interrotto/);
        assert.match(replies.join('\n'), /conflitto/);
    });
});

describe('git pull service', () => {
    it('usa solo argomenti fissi e --ff-only', () => {
        assert.deepEqual(buildGitPullArgs(), ['pull', '--ff-only', 'origin', 'personal']);
    });

    it('non accetta branch diverse da personal', async () => {
        const result = await runGitPull({ branch: 'windows', run: async () => { throw new Error('non doveva girare'); } });
        assert.equal(result.ok, false);
        assert.match(result.error, /branch non consentita/);
    });
});

describe('restart service', () => {
    it('chiude il processo senza comando aggiuntivo', async () => {
        const events = [];
        const result = await restartBot({
            env: {},
            run: async () => { events.push('run'); },
            wait: async () => { events.push('wait'); },
            exit: (code) => { events.push(`exit:${code}`); },
            beforeExitMs: 0,
        });
        assert.equal(result.ok, true);
        assert.deepEqual(events, ['wait', 'exit:0']);
    });

    it('esegue BOT_RESTART_COMMAND prima di chiudere', async () => {
        const events = [];
        const result = await restartBot({
            env: { BOT_RESTART_COMMAND: 'pm2 restart gg-bot' },
            run: async (command) => { events.push(`run:${command}`); },
            wait: async () => { events.push('wait'); },
            exit: (code) => { events.push(`exit:${code}`); },
            beforeExitMs: 0,
        });
        assert.equal(result.ok, true);
        assert.equal(result.usedCommand, true);
        assert.deepEqual(events, ['run:pm2 restart gg-bot', 'wait', 'exit:0']);
    });

    it('non chiude se BOT_RESTART_COMMAND fallisce', async () => {
        const events = [];
        const result = await restartBot({
            env: { BOT_RESTART_COMMAND: 'comando-inesistente' },
            run: async () => { throw new Error('comando non trovato'); },
            wait: async () => { events.push('wait'); },
            exit: (code) => { events.push(`exit:${code}`); },
            beforeExitMs: 0,
        });
        assert.equal(result.ok, false);
        assert.match(result.error, /comando non trovato/);
        assert.deepEqual(events, []);
    });
});

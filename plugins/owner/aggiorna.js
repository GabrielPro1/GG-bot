import { runGitPull } from '../../lib/deploy/git.js';
import { restartBot } from '../../lib/deploy/restart.js';

const MAX_OUTPUT = 900;

function shorten(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text)
        return '';
    return text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}…` : text;
}

function renderGitError(result) {
    const detail = shorten(result.stderr || result.stdout || result.error);
    return [
        '❌ Aggiornamento interrotto.',
        'Il bot continua a girare sulla versione attuale.',
        '',
        detail ? `\`\`\`${detail}\`\`\`` : 'Dettagli non disponibili.',
    ].join('\n');
}

export default {
    name: 'aggiorna',
    category: 'owner',
    emoji: '⬆️',
    aliases: ['update', 'aggiornabot', 'deploy'],
    ownerOnly: true,
    description: 'Aggiorna il bot da personal e lo riavvia senza toccare auth',
    execute: async ({ args, reply, gitPull = runGitPull, restart = restartBot, cwd = process.cwd() }) => {
        if ((args ?? []).length > 0) {
            await reply('Uso: /aggiorna');
            return;
        }

        await reply('⏳ Aggiorno il bot da `personal`...');

        const pull = await gitPull({ cwd });
        if (!pull.ok) {
            await reply(renderGitError(pull));
            return;
        }

        await reply('✅ Pull completato. Riavvio del bot in corso...');

        let restarted;
        try {
            restarted = await restart({ cwd });
        }
        catch (error) {
            restarted = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }

        if (!restarted.ok) {
            await reply([
                '⚠️ Pull completato, ma il riavvio non è partito.',
                'Il processo attuale resta attivo.',
                '',
                shorten(restarted.error),
            ].filter(Boolean).join('\n'));
        }
    },
};

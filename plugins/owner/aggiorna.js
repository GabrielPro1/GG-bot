import { resolveUpdateBranch, runGitPull } from '../../lib/deploy/git.js';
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
    description: 'Aggiorna il bot dalla branch attiva e lo riavvia senza toccare auth',
    execute: async ({
        args,
        reply,
        gitPull = runGitPull,
        restart = restartBot,
        resolveBranch = resolveUpdateBranch,
        cwd = process.cwd(),
        env = process.env,
    }) => {
        if ((args ?? []).length > 0) {
            await reply('Uso: /aggiorna');
            return;
        }

        let branch;
        try {
            branch = resolveBranch({ cwd, env });
        }
        catch (error) {
            await reply([
                '❌ Aggiornamento interrotto.',
                error instanceof Error ? error.message : String(error),
            ].join('\n'));
            return;
        }

        await reply(`⏳ Aggiorno il bot da \`${branch}\`...`);

        const pull = await gitPull({ cwd, branch });
        if (!pull.ok) {
            await reply(renderGitError(pull));
            return;
        }

        await reply(`✅ Pull da \`${branch}\` completato. Riavvio del bot in corso...`);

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

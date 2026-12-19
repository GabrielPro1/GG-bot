import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}

/**
 * Chiude il processo attuale lasciando che sia il manager di HomeDroid
 * (sezione Deployments) a riavviarlo. Se è impostato BOT_RESTART_COMMAND,
 * esegue prima quel comando: utile per manager con CLI dedicata (es. pm2).
 * Non tocca in alcun modo la cartella auth.
 */
export async function restartBot({
    cwd = process.cwd(),
    env = process.env,
    run = execAsync,
    wait = sleep,
    exit = () => process.exit(0),
    beforeExitMs = 500,
} = {}) {
    const command = typeof env.BOT_RESTART_COMMAND === 'string'
        ? env.BOT_RESTART_COMMAND.trim()
        : '';

    if (command) {
        try {
            await run(command, { cwd, env, windowsHide: true });
        }
        catch (error) {
            return { ok: false, error: errorMessage(error), usedCommand: true };
        }
    }

    await wait(beforeExitMs);
    exit(0);
    return { ok: true, usedCommand: command.length > 0 };
}

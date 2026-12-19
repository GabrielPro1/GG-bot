import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ALLOWED_BRANCH = 'personal';

export function buildGitPullArgs(branch = ALLOWED_BRANCH) {
    return ['pull', '--ff-only', 'origin', branch];
}

function clean(value) {
    return typeof value === 'string' ? value.trim() : '';
}

export async function runGitPull({ cwd = process.cwd(), branch = ALLOWED_BRANCH, run = execFileAsync } = {}) {
    if (branch !== ALLOWED_BRANCH) {
        return { ok: false, error: `branch non consentita: ${branch}` };
    }

    try {
        const { stdout, stderr } = await run('git', buildGitPullArgs(branch), {
            cwd,
            encoding: 'utf8',
            windowsHide: true,
        });
        return {
            ok: true,
            stdout: clean(stdout),
            stderr: clean(stderr),
        };
    }
    catch (error) {
        return {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
            stdout: clean(error?.stdout),
            stderr: clean(error?.stderr),
        };
    }
}

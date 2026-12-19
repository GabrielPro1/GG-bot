import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const DEFAULT_BRANCH = 'personal';
const ALLOWED_BRANCHES = new Set([DEFAULT_BRANCH, 'windows']);

function clean(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function assertBranch(branch) {
    if (!ALLOWED_BRANCHES.has(branch)) {
        throw new Error(`branch non consentita: ${branch}`);
    }
    return branch;
}

export function buildGitPullArgs(branch = DEFAULT_BRANCH) {
    return ['pull', '--ff-only', 'origin', assertBranch(branch)];
}

export function readCurrentBranch({ cwd = process.cwd(), read = execFileSync } = {}) {
    try {
        return clean(read('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
            cwd,
            encoding: 'utf8',
            windowsHide: true,
        }));
    }
    catch {
        return '';
    }
}

export function resolveUpdateBranch({ cwd = process.cwd(), env = process.env, readBranch = readCurrentBranch } = {}) {
    const configured = typeof env.BOT_UPDATE_BRANCH === 'string'
        ? env.BOT_UPDATE_BRANCH.trim()
        : '';

    if (configured) {
        return assertBranch(configured);
    }

    const current = readBranch({ cwd });
    return current ? assertBranch(current) : DEFAULT_BRANCH;
}

export async function runGitPull({
    cwd = process.cwd(),
    branch,
    env = process.env,
    run = execFileAsync,
    readBranch = readCurrentBranch,
} = {}) {
    let target;
    try {
        target = branch ? assertBranch(branch) : resolveUpdateBranch({ cwd, env, readBranch });
    }
    catch (error) {
        return {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }

    if (!ALLOWED_BRANCHES.has(target)) {
        return { ok: false, error: `branch non consentita: ${target}` };
    }

    try {
        const { stdout, stderr } = await run('git', buildGitPullArgs(target), {
            cwd,
            encoding: 'utf8',
            windowsHide: true,
        });
        return {
            ok: true,
            branch: target,
            stdout: clean(stdout),
            stderr: clean(stderr),
        };
    }
    catch (error) {
        return {
            ok: false,
            branch: target,
            error: error instanceof Error ? error.message : String(error),
            stdout: clean(error?.stdout),
            stderr: clean(error?.stderr),
        };
    }
}

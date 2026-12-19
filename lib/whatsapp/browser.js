import { fileURLToPath } from 'node:url';
import { Browsers } from '@whiskeysockets/baileys';
import { readCurrentBranch } from '../deploy/git.js';

const PROJECT_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Identità usata al primo pairing: Firefox sul branch windows, Chrome sul
 * branch personal. Dopo la registrazione si passa comunque ad Android Phone.
 */
const DESKTOP_BROWSERS = {
    windows: Browsers.windows('Firefox'),
    personal: Browsers.macOS('Chrome'),
};

const DEFAULT_DESKTOP_BROWSER = DESKTOP_BROWSERS.personal;
const ANDROID_BROWSER = typeof Browsers.androidPhone === 'function'
    ? Browsers.androidPhone('Chrome')
    : Browsers.android('Chrome');

function desktopBrowser(branch) {
    return DESKTOP_BROWSERS[branch] ?? DEFAULT_DESKTOP_BROWSER;
}

/**
 * Sceglie l'identità con cui il bot si presenta a WhatsApp.
 *
 * - prima del pairing: browser desktop in base alla branch attiva;
 * - dopo la registrazione: Android Phone, a meno di WHATSAPP_BROWSER=web.
 */
export function resolveBrowser(env = process.env, { registered = false, branch } = {}) {
    const mode = (env.WHATSAPP_BROWSER ?? '').trim().toLowerCase();
    const activeBranch = branch ?? readCurrentBranch({ cwd: PROJECT_ROOT }) ?? 'personal';

    if (registered && mode !== 'web') {
        return ANDROID_BROWSER;
    }

    return desktopBrowser(activeBranch);
}

/**
 * In alcune versioni di Baileys il pairing QR non imposta `creds.registered`:
 * `configureSuccessfulPairing` può salvare solo `creds.me`.
 * Consideriamo registrata anche una sessione con `me.id`.
 */
export function hasRegisteredIdentity(creds) {
    return creds?.registered === true || Boolean(creds?.me?.id);
}

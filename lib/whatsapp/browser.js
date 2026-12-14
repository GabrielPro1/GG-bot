import { Browsers } from '@whiskeysockets/baileys';

/**
 * Sceglie l'identità con cui il bot si presenta a WhatsApp.
 *
 * Per impostazione predefinita il primo pairing usa Web (Mac OS/Safari) e,
 * dopo la registrazione, l'identità passa ad Android Phone.
 *
 * WHATSAPP_BROWSER=web forza l'identità Web anche dopo la registrazione.
 */
export function resolveBrowser(env = process.env, { registered = false } = {}) {
    const mode = (env.WHATSAPP_BROWSER ?? '').trim().toLowerCase();
    if (registered && mode !== 'web') {
        return Browsers.androidPhone('Chrome');
    }
    return Browsers.macOS('Safari');
}

/**
 * In alcune versioni di Baileys il pairing QR non imposta `creds.registered`:
 * `configureSuccessfulPairing` può salvare solo `creds.me`.
 * Consideriamo registrata anche una sessione con `me.id`.
 */
export function hasRegisteredIdentity(creds) {
    return creds?.registered === true || Boolean(creds?.me?.id);
}

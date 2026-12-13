import { Browsers } from '@whiskeysockets/baileys';

/**
 * Sceglie l'identità con cui il bot si presenta a WhatsApp.
 *
 * Prima della registrazione serve un'identità Web: il pairing Android diretto
 * viene rifiutato da WhatsApp (Baileys #3010). Dopo la registrazione serve
 * un'identità Android Phone, l'unica a cui WhatsApp consegna i media visualizzabili
 * una volta.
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
 * In Baileys 7.x il pairing QR non imposta `creds.registered`:
 * `configureSuccessfulPairing` salva solo `creds.me`.
 */
export function hasRegisteredIdentity(creds) {
    return creds?.registered === true || Boolean(creds?.me?.id);
}

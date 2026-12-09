import { Browsers } from '@whiskeysockets/baileys';

const DEFAULT_BROWSER = 'GG Bot';

/**
 * Sceglie il tipo di dispositivo con cui il bot si collega a WhatsApp.
 *
 * WhatsApp non consegna i media visualizzabili una volta alle sessioni
 * registrate come web/desktop. Una sessione Android li riceve, ma richiede
 * un nuovo collegamento (QR) e non funziona con gli account Business.
 */
export function resolveBrowser(env = process.env) {
    const mode = (env.WHATSAPP_BROWSER ?? '').trim().toLowerCase();
    if (mode === 'android') {
        return Browsers.android('13');
    }
    return Browsers.appropriate(DEFAULT_BROWSER);
}

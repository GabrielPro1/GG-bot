const IGNORED_JID_SUFFIXES = ['@newsletter', '@broadcast'];

/**
 * Canali, status e broadcast non sono chat: vanno scartati già a livello di
 * socket, prima che Baileys provi a decifrarli o a chiederne il contenuto.
 */
export function isIgnoredJid(jid) {
    if (typeof jid !== 'string')
        return false;
    const normalized = jid.trim().toLowerCase();
    return IGNORED_JID_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

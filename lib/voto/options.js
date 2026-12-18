export const VOTO_OPTIONS = [
    '10',
    '10-',
    '9 1/2',
    '9+',
    '9',
    '9-',
    '8 1/2',
    '8+',
    '8',
    '8-',
    '7 1/2',
    '7+',
    '7',
    '7-',
    '6 1/2',
    '6+',
    '6',
    '6-',
    '5 1/2',
    '5+',
    '5',
    '5-',
    '4 1/2',
    '4+',
    '4',
];

export function getOwnerJids() {
    const raw = process.env.BOT_OWNERS ?? process.env.OWNERS ?? '';
    const parsed = raw
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length > 0)
        .map((value) => {
            const [user, domain] = value.includes('@')
                ? value.toLowerCase().split('@')
                : [value.toLowerCase(), /^\d+$/.test(value) ? 's.whatsapp.net' : 'lid'];
            return { user, domain };
        });

    // Uno stesso owner può essere configurato sia come @lid sia come
    // @s.whatsapp.net: notificarlo su entrambi farebbe arrivare il DM doppio.
    const byUser = new Map();
    for (const entry of parsed) {
        const current = byUser.get(entry.user);
        if (!current) {
            byUser.set(entry.user, entry);
            continue;
        }
        if (current.domain === 'lid' && entry.domain === 's.whatsapp.net') {
            byUser.set(entry.user, entry);
        }
    }

    return [...byUser.values()].map(({ user, domain }) => `${user}@${domain}`);
}

export function getChooserNumber(identity, remoteJid) {
    const pn = identity?.pn;
    if (pn) return String(pn).replace(/@.*/, '');
    const jid = remoteJid || identity?.lid || '';
    return String(jid).replace(/@.*/, '') || 'sconosciuto';
}

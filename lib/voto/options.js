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
    const jids = raw
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length > 0)
        .map((value) => {
            if (value.includes('@')) return value.toLowerCase();
            if (/^\d+$/.test(value)) return `${value}@s.whatsapp.net`;
            return `${value.toLowerCase()}@lid`;
        });

    const unique = [...new Set(jids)];
    const pnJids = unique.filter((jid) => jid.endsWith('@s.whatsapp.net'));
    // Se è configurato sia il LID sia il numero, il LID e il PN possono essere
    // identificativi diversi dello stesso owner: mando solo al numero.
    return pnJids.length > 0 ? pnJids : unique;
}

export function getChooserNumber(identity, remoteJid) {
    const pn = identity?.pn;
    if (pn) return String(pn).replace(/@.*/, '');
    const jid = remoteJid || identity?.lid || '';
    return String(jid).replace(/@.*/, '') || 'sconosciuto';
}

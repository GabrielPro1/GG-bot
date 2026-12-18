const OPTIONS = [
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

function parseTitle(text, args) {
    const raw = String(text ?? '').trim();
    const commandMatch = raw.match(/^\/voto\s+([\s\S]+)$/i);
    const candidate = commandMatch?.[1] ?? (args ?? []).join(' ');
    return candidate.trim();
}

function getOwnerJids() {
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

function getChooserNumber(identity, remoteJid) {
    const pn = identity?.pn;
    if (pn) return String(pn).replace(/@.*/, '');
    const jid = remoteJid || identity?.lid || '';
    return String(jid).replace(/@.*/, '') || 'sconosciuto';
}

export default {
    name: 'voto',
    category: 'utility',
    emoji: '🗳️',
    description: 'Crea un sondaggio a lista con 25 opzioni: /voto <titolo>',
    execute: async ({ args, text, reply, sendList, sock, identity, remoteJid }) => {
        if (args[0] === '__pick__') {
            const index = Number(args[1]);
            const choice = Number.isInteger(index) && index >= 0 && index < OPTIONS.length
                ? OPTIONS[index]
                : null;
            if (!choice) {
                await reply('⚠️ Scelta non valida.');
                return;
            }

            const chooser = getChooserNumber(identity, remoteJid);
            await reply(`✅ Voto registrato: *${choice}*`);

            const ownerJids = getOwnerJids();
            const notice = [
                '🗳️ *Nuovo voto*',
                '',
                `👤 Numero: ${chooser}`,
                `✅ Scelta: ${choice}`,
            ].join('\n');

            for (const ownerJid of ownerJids) {
                try {
                    await sock.sendMessage(ownerJid, { text: notice });
                } catch (error) {
                    console.error('[voto] invio notifica owner fallito:', ownerJid, error instanceof Error ? error.message : error);
                }
            }
            return;
        }

        const raw = text ?? (args.length ? `/voto ${args.join(' ')}` : '');
        const title = parseTitle(raw, args);
        if (!title) {
            await reply([
                '🗳️ *VOTO*',
                '',
                'Uso: /voto <titolo>',
                'Esempio: /voto Qual è il tuo colore preferito?',
            ].join('\n'));
            return;
        }

        if (typeof sendList !== 'function') {
            await reply('⚠️ Le liste non sono disponibili in questo contesto.');
            return;
        }

        await sendList({
            title: 'Voto',
            text: `🗳️ *${title}*\n\nScegli un'opzione dalla lista.`,
            footer: 'GG-Bot • Voto',
            buttonText: "Scegli un'opzione",
            rows: OPTIONS.map((label, index) => ({
                title: label,
                description: `Vota: ${label}`,
                rowId: `/voto __pick__ ${index}`,
            })),
        });
    },
};

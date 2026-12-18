const OPTIONS = [
    'Opzione 1',
    'Opzione 2',
    'Opzione 3',
    'Opzione 4',
    'Opzione 5',
    'Opzione 6',
    'Opzione 7',
    'Opzione 8',
    'Opzione 9',
    'Opzione 10',
    'Opzione 11',
    'Opzione 12',
    'Opzione 13',
    'Opzione 14',
    'Opzione 15',
    'Opzione 16',
    'Opzione 17',
    'Opzione 18',
    'Opzione 19',
    'Opzione 20',
    'Opzione 21',
    'Opzione 22',
    'Opzione 23',
    'Opzione 24',
    'Opzione 25',
];

function parseTitle(text) {
    const match = String(text ?? '').match(/>([^<]+)</);
    return match?.[1]?.trim() ?? '';
}

function getOwnerJids() {
    const raw = process.env.BOT_OWNERS ?? process.env.OWNERS ?? '';
    return raw
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length > 0)
        .map((value) => {
            if (value.includes('@')) return value;
            if (/^\d+$/.test(value)) return `${value}@s.whatsapp.net`;
            return `${value}@lid`;
        });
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
    description: 'Crea un sondaggio a lista con 25 opzioni: /voto >titolo<',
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

        const raw = text ?? (args.length ? args.join(' ') : '');
        const title = parseTitle(raw);
        if (!title) {
            await reply([
                '🗳️ *VOTO*',
                '',
                'Uso: /voto >titolo<',
                'Esempio: /voto >Qual è il tuo colore preferito?<',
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

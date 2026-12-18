import { VOTO_OPTIONS } from '../../lib/voto/options.js';

function parseTitle(text, args) {
    const raw = String(text ?? '').trim();
    const commandMatch = raw.match(/^\/voto\s+([\s\S]+)$/i);
    const candidate = commandMatch?.[1] ?? (args ?? []).join(' ');
    return candidate.trim();
}

export default {
    name: 'voto',
    category: 'utility',
    emoji: '🗳️',
    description: 'Crea un sondaggio a lista con 25 opzioni: /voto <titolo>',
    ownerOnly: true,
    execute: async ({ args, text, reply, sendList }) => {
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
            rows: VOTO_OPTIONS.map((label, index) => ({
                title: label,
                description: `Vota: ${label}`,
                rowId: `/votopick ${index}`,
            })),
        });
    },
};

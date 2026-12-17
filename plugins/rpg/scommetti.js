const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const MIN_BET = 10;
const MAX_BET = 5000;

function parseAmount(raw) {
    if (raw === undefined || raw.length === 0) return null;
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0) return null;
    return value;
}

export default {
    name: 'scommetti',
    category: 'rpg',
    emoji: '🎲',
    aliases: ['scommessa'],
    description: 'Scommetti monete e tenta il raddoppio',
    execute: async ({ identity, args, rpg, reply }) => {
        const amount = parseAmount(args[0]);
        if (amount === null) {
            await reply([
                '╭━━━━╮',
                '┃     🎲 SCOMMESSA     ┃',
                '╰━━━━╯',
                '',
                'Uso: /scommetti <importo>',
                `Minimo: 🪙 ${MIN_BET} • Massimo: 🪙 ${MAX_BET}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }
        if (amount < MIN_BET || amount > MAX_BET) {
            await reply([
                '╭━━━━╮',
                '┃     🎲 SCOMMESSA     ┃',
                '╰━━━━╯',
                '',
                `⚠️ L'importo deve essere tra 🪙 ${MIN_BET} e 🪙 ${MAX_BET}.`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const spent = rpg.spendWallet(identity.userId, amount);
        if (!spent.ok) {
            const wallet = rpg.getWalletBalance(identity.userId);
            await reply([
                '╭━━━━╮',
                '┃     🎲 SCOMMESSA     ┃',
                '╰━━━━╯',
                '',
                '❌ Non hai abbastanza monete nel portafoglio.',
                '',
                `👛 Portafoglio: 🪙 ${wallet}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const win = Math.random() < 0.48;
        if (win) {
            const payout = amount * 2;
            rpg.addCoins(identity.userId, payout);
            const wallet = rpg.getWalletBalance(identity.userId);
            await reply([
                '╭━━━━╮',
                '┃     🎲 SCOMMESSA     ┃',
                '╰━━━━╯',
                '',
                '✅ Hai vinto!',
                '',
                `🪙 Puntata: ${amount}`,
                `💰 Vincita: +${payout}`,
                `👛 Portafoglio: 🪙 ${wallet}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const wallet = rpg.getWalletBalance(identity.userId);
        await reply([
            '╭━━━━╮',
            '┃     🎲 SCOMMESSA     ┃',
            '╰━━━━╯',
            '',
            '❌ Hai perso la scommessa.',
            '',
            `🪙 Puntata: ${amount}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

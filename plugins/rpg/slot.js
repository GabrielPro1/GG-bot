const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const MIN_BET = 10;
const MAX_BET = 2000;
const SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '💎', '7️⃣'];

function parseAmount(raw) {
    if (raw === undefined || raw.length === 0) return null;
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0) return null;
    return value;
}

function pick() {
    return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

function payoutMultiplier(a, b, c) {
    if (a === '7️⃣' && b === '7️⃣' && c === '7️⃣') return 10;
    if (a === b && b === c) return 5;
    if (a === b || b === c || a === c) return 2;
    return 0;
}

export default {
    name: 'slot',
    category: 'rpg',
    emoji: '🎰',
    description: 'Gioca alla slot machine',
    execute: async ({ identity, args, rpg, reply }) => {
        const amount = parseAmount(args[0]);
        if (amount === null) {
            await reply([
                '╭━━━━╮',
                '┃       🎰 SLOT       ┃',
                '╰━━━━╯',
                '',
                'Uso: /slot <importo>',
                `Minimo: 🪙 ${MIN_BET} • Massimo: 🪙 ${MAX_BET}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }
        if (amount < MIN_BET || amount > MAX_BET) {
            await reply([
                '╭━━━━╮',
                '┃       🎰 SLOT       ┃',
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
                '┃       🎰 SLOT       ┃',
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

        const a = pick();
        const b = pick();
        const c = pick();
        const mult = payoutMultiplier(a, b, c);
        const winAmount = amount * mult;
        if (winAmount > 0) {
            rpg.addCoins(identity.userId, winAmount);
        }
        const wallet = rpg.getWalletBalance(identity.userId);

        const resultLine = mult > 0
            ? `✅ Hai vinto! x${mult} (+${winAmount})`
            : '❌ Nessuna combinazione. Ritenta!';

        await reply([
            '╭━━━━╮',
            '┃       🎰 SLOT       ┃',
            '╰━━━━╯',
            '',
            `│ ${a} │ ${b} │ ${c} │`,
            '',
            resultLine,
            `🪙 Puntata: ${amount}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

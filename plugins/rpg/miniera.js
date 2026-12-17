const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const COOLDOWN_MS = 5 * 60 * 1000;
const cooldowns = new Map();

function formatCooldown(ms) {
    const totalSeconds = Math.ceil(ms / 1000);
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

const FINDS = [
    { emoji: '🪨', name: 'pietra comune', value: [15, 35] },
    { emoji: '⛏️', name: 'ferro', value: [35, 70] },
    { emoji: '🥈', name: 'argento', value: [55, 100] },
    { emoji: '🥇', name: 'oro', value: [80, 140] },
    { emoji: '💎', name: 'un diamante', value: [120, 200] },
];

export default {
    name: 'miniera',
    category: 'rpg',
    emoji: '⛏️',
    description: 'Scava in miniera e trova risorse',
    execute: async ({ identity, rpg, reply }) => {
        const now = Date.now();
        const readyAt = cooldowns.get(identity.userId) ?? 0;
        if (now < readyAt) {
            await reply([
                '╭━━━━╮',
                '┃      ⛏️ MINIERA      ┃',
                '╰━━━━╯',
                '',
                '⏳ Il piccone è ancora caldo, riposa un attimo.',
                '',
                `Riprova tra: ${formatCooldown(readyAt - now)}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const found = FINDS[randomInt(0, FINDS.length - 1)];
        const reward = randomInt(found.value[0], found.value[1]);
        rpg.addCoins(identity.userId, reward);
        const wallet = rpg.getWalletBalance(identity.userId);
        cooldowns.set(identity.userId, now + COOLDOWN_MS);

        await reply([
            '╭━━━━╮',
            '┃      ⛏️ MINIERA      ┃',
            '╰━━━━╯',
            '',
            `${found.emoji} Hai trovato ${found.name}!`,
            '',
            `🪙 Guadagno: +${reward}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            `⏳ Prossimo scavo tra: ${formatCooldown(COOLDOWN_MS)}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

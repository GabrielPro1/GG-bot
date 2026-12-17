const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const COOLDOWN_MS = 4 * 60 * 1000;
const MIN_REWARD = 25;
const MAX_REWARD = 120;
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

const CATCHES = [
    { emoji: '🐟', name: 'un pesciolino', value: [20, 45] },
    { emoji: '🐠', name: 'un pesce tropicale', value: [35, 70] },
    { emoji: '🦀', name: 'un granchio', value: [30, 65] },
    { emoji: '🐡', name: 'un pesce palla', value: [45, 90] },
    { emoji: '🦐', name: 'dei gamberetti', value: [25, 55] },
    { emoji: '👞', name: 'una scarpa vecchia', value: [5, 15] },
    { emoji: '💎', name: 'una perla rara', value: [90, 140] },
];

export default {
    name: 'pesca',
    category: 'rpg',
    emoji: '🎣',
    description: 'Pesca qualcosa e guadagna monete',
    execute: async ({ identity, rpg, reply }) => {
        const now = Date.now();
        const readyAt = cooldowns.get(identity.userId) ?? 0;
        if (now < readyAt) {
            await reply([
                '╭━━━━╮',
                '┃       🎣 PESCA       ┃',
                '╰━━━━╯',
                '',
                '⏳ Stai ancora aspettando che i pesci abbocchino.',
                '',
                `Riprova tra: ${formatCooldown(readyAt - now)}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const caught = CATCHES[randomInt(0, CATCHES.length - 1)];
        const reward = randomInt(caught.value[0], caught.value[1]);
        rpg.addCoins(identity.userId, reward);
        const wallet = rpg.getWalletBalance(identity.userId);
        cooldowns.set(identity.userId, now + COOLDOWN_MS);

        await reply([
            '╭━━━━╮',
            '┃       🎣 PESCA       ┃',
            '╰━━━━╯',
            '',
            `${caught.emoji} Hai pescato ${caught.name}!`,
            '',
            `🪙 Guadagno: +${reward}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            `⏳ Prossima pesca tra: ${formatCooldown(COOLDOWN_MS)}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

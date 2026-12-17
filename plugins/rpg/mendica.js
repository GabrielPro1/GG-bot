const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const COOLDOWN_MS = 2 * 60 * 1000;
const MIN_REWARD = 5;
const MAX_REWARD = 60;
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

export default {
    name: 'mendica',
    category: 'rpg',
    emoji: '🙏',
    description: 'Chiedi qualche moneta in giro',
    execute: async ({ identity, rpg, reply }) => {
        const now = Date.now();
        const readyAt = cooldowns.get(identity.userId) ?? 0;
        if (now < readyAt) {
            await reply([
                '╭━━━━╮',
                '┃      🙏 MENDICA      ┃',
                '╰━━━━╯',
                '',
                '⏳ Hai già chiesto l\'elemosina poco fa.',
                '',
                `Riprova tra: ${formatCooldown(readyAt - now)}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const reward = randomInt(MIN_REWARD, MAX_REWARD);
        rpg.addCoins(identity.userId, reward);
        const wallet = rpg.getWalletBalance(identity.userId);
        cooldowns.set(identity.userId, now + COOLDOWN_MS);

        const lines = [
            'Ti hanno ignorato tutti... ma hai trovato qualche moneta per terra.',
            'Un passante gentile ti lascia qualcosa.',
            'Qualcuno ti offre una moneta con un sorriso.',
            'Hai trovato un portafoglio... vuoto. Ma c\'erano delle monete accanto.',
        ];
        const line = lines[randomInt(0, lines.length - 1)];

        await reply([
            '╭━━━━╮',
            '┃      🙏 MENDICA      ┃',
            '╰━━━━╯',
            '',
            line,
            '',
            `🪙 Guadagno: +${reward}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            `⏳ Prossima volta tra: ${formatCooldown(COOLDOWN_MS)}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

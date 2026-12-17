const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
const COOLDOWN_MS = 5 * 60 * 1000;
const MIN_REWARD = 40;
const MAX_REWARD = 140;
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

const JOBS = [
    { emoji: '🍕', text: 'Hai consegnato pizze per tutta la città.' },
    { emoji: '🧹', text: 'Hai pulito la piazza e il sindaco ti ha pagato.' },
    { emoji: '📦', text: 'Hai scaricato scatole al magazzino.' },
    { emoji: '🎸', text: 'Hai suonato in strada e qualcuno ha lasciato una mancia.' },
    { emoji: '🛠️', text: 'Hai riparato un vecchio scooter.' },
    { emoji: '🚕', text: 'Hai fatto qualche corsa come autista.' },
];

export default {
    name: 'lavora',
    category: 'rpg',
    emoji: '💼',
    aliases: ['lavoro'],
    description: 'Lavora e guadagna monete',
    execute: async ({ identity, rpg, reply }) => {
        const now = Date.now();
        const readyAt = cooldowns.get(identity.userId) ?? 0;
        if (now < readyAt) {
            await reply([
                '╭━━━━╮',
                '┃       💼 LAVORO       ┃',
                '╰━━━━╯',
                '',
                '⏳ Sei stanco, riposati un attimo.',
                '',
                `Puoi lavorare di nuovo tra: ${formatCooldown(readyAt - now)}`,
                '',
                SIGNATURE,
            ].join('\n'));
            return;
        }

        const job = JOBS[randomInt(0, JOBS.length - 1)];
        const reward = randomInt(MIN_REWARD, MAX_REWARD);
        rpg.addCoins(identity.userId, reward);
        const wallet = rpg.getWalletBalance(identity.userId);
        cooldowns.set(identity.userId, now + COOLDOWN_MS);

        await reply([
            '╭━━━━╮',
            '┃       💼 LAVORO       ┃',
            '╰━━━━╯',
            '',
            `${job.emoji} ${job.text}`,
            '',
            `🪙 Paga: +${reward}`,
            `👛 Portafoglio: 🪙 ${wallet}`,
            '',
            `⏳ Prossimo lavoro tra: ${formatCooldown(COOLDOWN_MS)}`,
            '',
            SIGNATURE,
        ].join('\n'));
    },
};

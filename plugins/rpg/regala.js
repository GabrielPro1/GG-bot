import { resolveTargetUser } from '../../lib/target.js';


function parseAmount(raw) {
    if (raw === undefined || raw.length === 0) return null;
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0) return null;
    return value;
}

function displayName(identity) {
    return `@${identity.username ?? identity.lid ?? identity.pn ?? 'giocatore'}`;
}

export default {
    name: 'regala',
    category: 'rpg',
    emoji: '🎁',
    aliases: ['dona', 'paga'],
    description: 'Regala monete a un altro giocatore',
    execute: async ({ identity, args, mentions, quoted, rpg, reply }) => {
        const amount = parseAmount(args[0]);
        const target = resolveTargetUser(mentions, quoted);

        if (amount === null || !target) {
            await reply([
                '🎁 REGALA',
                '',
                'Uso: /regala <importo> @utente',
                'Oppure rispondi a un messaggio: /regala <importo>',
                '',
            ].join('\n'));
            return;
        }

        const targetIdentity = target.identity;
        if (!targetIdentity) {
            await reply([
                '🎁 REGALA',
                '',
                '❌ Non riesco a identificare il destinatario.',
                '',
            ].join('\n'));
            return;
        }

        if (targetIdentity.userId === identity.userId) {
            await reply([
                '🎁 REGALA',
                '',
                '😅 Non puoi regalare monete a te stesso.',
                '',
            ].join('\n'));
            return;
        }

        if (!rpg.getPlayer(targetIdentity.userId)) {
            await reply([
                '🎁 REGALA',
                '',
                '❌ Questo giocatore non ha ancora un profilo RPG.',
                '',
            ].join('\n'));
            return;
        }

        const spent = rpg.spendWallet(identity.userId, amount);
        if (!spent.ok) {
            const wallet = rpg.getWalletBalance(identity.userId);
            await reply([
                '🎁 REGALA',
                '',
                '❌ Non hai abbastanza monete nel portafoglio.',
                '',
                `👛 Portafoglio: 🪙 ${wallet}`,
                '',
            ].join('\n'));
            return;
        }

        rpg.addCoins(targetIdentity.userId, amount);
        const senderWallet = rpg.getWalletBalance(identity.userId);

        await reply([
            '🎁 REGALA',
            '',
            `🎯 Destinatario: ${displayName(targetIdentity)}`,
            `🪙 Importo: ${amount}`,
            '',
            `👛 Il tuo portafoglio: 🪙 ${senderWallet}`,
            '',
        ].join('\n'));
    },
};

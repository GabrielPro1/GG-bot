import {
    pendingDeposito,
    parseDepositInput,
    setPending,
    clearPending,
} from '../../lib/commands/deposit-pending.js';

// Barre ASCII hardcodate, stessa lunghezza di plugins/owner/aggiungimonete.js:
// - Box errore: 13 travi
// - Box risultato: 19 travi
// - Box pending: 17 travi
const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';

function formatError(message) {
    return [
        '╭━━╮',
        '┃ 🏦 DEPOSITA ┃',
        '╰━━╯',
        '',
        '❌ Deposito non riuscito.',
        '',
        message,
        '',
        SIGNATURE,
    ].join('\n');
}

function formatResult(deposito, walletCoins, bankCoins) {
    return [
        '╭━━━━╮',
        '┃ 🏦 DEPOSITA   ┃',
        '╰━━━━╯',
        '',
        '✅ Deposito riuscito!',
        '',
        `💰 Importo: 🪙 ${deposito} coins`,
        `👛 Portafoglio: 🪙 ${walletCoins} coins`,
        `🏦 Banca: 🪙 ${bankCoins} coins`,
        '',
        '🛡️ Le monete in banca sono al sicuro.',
        '',
        SIGNATURE,
    ].join('\n');
}

function formatPending(money, bankCoins) {
    const totale = money + bankCoins;
    return [
        '╭━━━━╮',
        '┃ 🏦 DEPOSITA ┃',
        '╰━━━━╯',
        '',
        '𝐐𝐮𝐚𝐧𝐭𝐢 𝐜𝐨𝐢𝐧𝐬 𝐯𝐮𝐨𝐢 𝐝𝐞𝐩𝐨𝐬𝐢𝐭𝐚𝐫𝐞?',
        '',
        `👛 Portafoglio: 🪙 ${money} coins`,
        `🏦 Banca: 🪙 ${bankCoins} coins`,
        `💰 Totale: 🪙 ${totale} coins`,
        '',
        '𝟏. 25%   𝟐. 50%   𝟑. 75%   𝟒. Tutto',
        '𝐒𝐜𝐫𝐢𝐯𝐢 𝐥\'𝐢𝐦𝐩𝐨𝐫𝐭𝐨 𝐨 𝐢𝐥 𝐧𝐮𝐦𝐞𝐫𝐨.',
        '',
        SIGNATURE,
    ].join('\n');
}

export { formatError, formatResult, formatPending };

/** Bottoni: ogni id attiva il comando reale con l'importo scelto. */
export function buildDepositButtons() {
    return [
        { displayText: '💸 25%', id: '/deposita 25%' },
        { displayText: '💰 50%', id: '/deposita 50%' },
        { displayText: '🤑 75%', id: '/deposita 75%' },
        { displayText: '🏦 Tutto', id: '/deposita tutto' },
    ];
}

export default {
    name: 'deposita',
    category: 'rpg',
    emoji: '🏦',
    description: 'Deposita monete in banca',
    options: [
        {
            name: 'importo',
            description: 'Importo, percentuale (es. 50%) o "tutto"',
            type: 'string',
            required: false,
        },
    ],
    execute: async ({ args, identity, rpg, reply, sendButtons, remoteJid }) => {
        const userId = identity.userId;
        const player = rpg.getOrCreatePlayer(userId);
        const money = player.walletCoins;

        // Se c'è un argomento, processa direttamente (compatibile con /deposita 500)
        if (args.length > 0) {
            const raw = args[0];
            const parsed = parseDepositInput(raw, money);
            if (parsed.error) {
                await reply(formatError(parsed.error));
                return;
            }

            const deposito = parsed.amount;
            if (deposito > money) {
                await reply(formatError('𝐍𝐨𝐧 𝐡𝐚𝐢 𝐚𝐛𝐛𝐚𝐬𝐭𝐚𝐧𝐳𝐚 𝐜𝐨𝐢𝐧𝐬 𝐧𝐞𝐥 𝐩𝐨𝐫𝐭𝐚𝐟𝐨𝐠𝐥𝐢𝐨.'));
                return;
            }

            const result = rpg.deposit(userId, deposito);
            if (!result.ok) {
                await reply(formatError('⚠️ Quantità non valida.'));
                return;
            }

            clearPending(userId);
            await reply(formatResult(deposito, result.walletCoins, result.bankCoins));
            return;
        }

        // Nessun argomento: mostra le opzioni e salva lo stato pending.
        setPending(userId, { chat: remoteJid });

        const text = formatPending(money, player.bankCoins);
        if (typeof sendButtons === 'function') {
            try {
                await sendButtons({
                    text,
                    title: '🏦 DEPOSITA',
                    footer: 'Scegli un importo o scrivilo in chat',
                    buttons: buildDepositButtons(),
                });
                return;
            }
            catch (error) {
                console.error('[deposita] interactive buttons failed, falling back to text:', error);
            }
        }
        await reply(text);
    },
};

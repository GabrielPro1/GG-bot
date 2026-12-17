import { getAllItems } from '../../lib/rpg/items/catalog.js';
import { getRarityInfo } from '../../lib/rpg/items/rarity.js';
const SIGNATURE = '╰━━━━ ✨ GG BOT ✨ ━━━━╯';
/** Oggetti acquistabili. Prezzo mancante o zero significa "non acquistabile". */
function isPurchasable(item) {
    return item.price > 0;
}
/**
 * Costruisce un bottone quick-reply per un oggetto acquistabile. Il suo id attiva
 * il vero comando `/acquista <itemId>` attraverso il dispatcher esistente, così
 * qui non si duplica la logica di acquisto e non viene incapsulato alcun
 * identificativo utente.
 */
function itemToBuyButton(item) {
    return {
        displayText: `${item.emoji} Compra ${item.name}`,
        id: `/acquista ${item.id}`,
    };
}
export default {
    name: 'negozio',
    category: 'rpg',
    emoji: '🛒',
    description: 'Visualizza il negozio RPG',
    execute: async ({ reply, sendButtons }) => {
        const itemBlocks = getAllItems().map((item) => {
            const rarity = getRarityInfo(item.rarity);
            return [
                `${rarity.emoji} ${rarity.name}`,
                `${item.emoji} ${item.name.toUpperCase()}`,
                `   ${item.effectEmoji ?? '•'} ${item.effectDescription ?? item.description}`,
                `   🪙 ${item.price}`,
            ].join('\n');
        });
        const text = [
            '╭━━━━╮',
            '┃    🛒 NEGOZIO RPG    ┃',
            '╰━━━━╯',
            '',
            ...itemBlocks.flatMap((block, index) => (index === 0 ? [block] : ['', block])),
            '',
            '💡 Puoi anche usare: /acquista <oggetto>',
            '',
            SIGNATURE,
        ].join('\n');
        const buyButtons = getAllItems().filter(isPurchasable).map(itemToBuyButton);
        if (sendButtons) {
            await sendButtons({
                text,
                title: '🛒 NEGOZIO RPG',
                footer: 'Tocca un bottone per comprare',
                buttons: buyButtons,
            });
            return;
        }
        await reply(text);
    },
};

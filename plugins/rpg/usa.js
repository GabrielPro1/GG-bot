const BOX_TITLE = [
    '🧪 USA',
];
function renderFailure(result) {
    switch (result.error) {
        case 'unknown_item':
            return [
                ...BOX_TITLE,
                '',
                '❌ Questo oggetto non esiste.',
                '',
                '💡 Controlla il /negozio e riprova!',
                '',
            ].join('\n');
        case 'not_consumable': {
            const lines = [
                ...BOX_TITLE,
                '',
                `${result.item.emoji} ${result.item.name} non è utilizzabile direttamente.`,
                '',
            ];
            if (result.item.type === 'weapon' || result.item.type === 'armor' || result.item.type === 'accessory') {
                lines.push(`💡 Se lo possiedi puoi equipaggiarlo con:\n\n/equipaggia ${result.item.id}`);
                lines.push('');
            }
            return lines.join('\n');
        }
        case 'not_in_inventory':
            return [
                ...BOX_TITLE,
                '',
                `❌ Non possiedi: ${result.item.name}.`,
                '',
                '💡 Puoi acquistarlo con:',
                '',
                '/negozio',
                '',
            ].join('\n');
        case 'energy_full':
            return [
                ...BOX_TITLE,
                '',
                '❤️ La tua energia è già al massimo.',
                '',
                `${result.item.emoji} ${result.item.name} non è stata consumata.`,
                '',
            ].join('\n');
    }
}
export default {
    name: 'usa',
    category: 'rpg',
    emoji: '🧪',
    description: 'Usa un oggetto consumabile',
    execute: async ({ args, identity, rpg, reply }) => {
        const itemId = args[0];
        if (!itemId) {
            await reply([
                ...BOX_TITLE,
                '',
                '🧪 Usa:',
                '',
                '/usa <oggetto>',
                '',
                '💡 Consulta il /negozio per gli oggetti disponibili.',
                '',
            ].join('\n'));
            return;
        }
        const result = rpg.useItem(identity.userId, itemId);
        if (!result.ok) {
            await reply(renderFailure(result));
            return;
        }
        await reply([
            ...BOX_TITLE,
            '',
            `✅ Hai usato:`,
            `   ${result.item.emoji} ${result.item.name}`,
            '',
            `❤️ Energia: ${result.energy} / ${result.maxEnergy}`,
            `🎒 Rimasti: ×${result.remainingQuantity}`,
            '',
        ].join('\n'));
    },
};

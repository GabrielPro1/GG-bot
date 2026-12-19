import { buildMenuSections, describeSectionCount } from '../../lib/commands/menu-sections.js';

export default {
    name: 'menu',
    category: 'core',
    emoji: '📖',
    description: 'Mostra il menu di GG Bot',
    execute: async ({ registry, sendList, reply }) => {
        const sections = buildMenuSections(registry);
        console.error('[menu] execute:', sections.map((section) => section.key));
        if (!sections.length) {
            await reply('⚠️ Nessun comando disponibile nel menu.');
            return;
        }

        const payload = {
            text: 'Seleziona una categoria per vedere i comandi disponibili.',
            title: '✨ GG BOT — COMMAND CENTER ✨',
            footer: 'Usa /menu per aggiornare',
            buttonText: '📋 Scegli Categoria',
            rows: sections.map((section) => ({
                title: section.title,
                description: describeSectionCount(section.rows.length),
                rowId: `/sezione ${section.key}`,
            })),
        };

        try {
            await sendList(payload);
        }
        catch (error) {
            console.error('[menu] execute failed:', error);
            const lines = payload.rows.map((row) => `• ${row.title} — ${row.rowId}`);
            await reply([payload.text, '', ...lines].join('\n'));
        }
    },
};


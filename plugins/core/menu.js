import { buildMenuSections, describeSectionCount } from '../../lib/commands/menu-sections.js';

export default {
    name: 'menu',
    category: 'core',
    emoji: '📖',
    description: 'Mostra il menu di GG Bot',
    execute: async ({ registry, reply }) => {
        const sections = buildMenuSections(registry);
        console.error('[menu] execute:', sections.map((section) => section.key));
        if (!sections.length) {
            await reply('⚠️ Nessun comando disponibile nel menu.');
            return;
        }

        const lines = ['✨ GG BOT — COMMAND CENTER ✨', '', 'Seleziona una categoria:', ''];
        for (const section of sections) {
            lines.push(`• ${section.title} — /sezione ${section.key} (${describeSectionCount(section.rows.length)})`);
        }
        lines.push('', 'Usa /sezione <categoria> per vedere i comandi.');
        await reply(lines.join('\n'));
    },
};

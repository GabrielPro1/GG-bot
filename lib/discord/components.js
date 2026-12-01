import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const COMMAND_BUTTON_PREFIX = 'ggcmd:';

const MAX_BUTTONS = 25;
const BUTTONS_PER_ROW = 5;
const MAX_CUSTOM_ID_LENGTH = 100;
const MAX_LABEL_LENGTH = 80;

/**
 * Converte i bottoni "quick reply" dei plugin in componenti Discord.
 * Il customId contiene il comando da eseguire, così il click non dipende
 * da stato in memoria e continua a funzionare anche dopo un riavvio.
 */
export function buildCommandRows(buttons = []) {
    const components = [];
    const source = Array.isArray(buttons) ? buttons : [];
    for (const button of source) {
        if (!button || typeof button.id !== 'string' || !button.id.startsWith('/')) {
            continue;
        }
        const customId = `${COMMAND_BUTTON_PREFIX}${button.id}`;
        if (customId.length > MAX_CUSTOM_ID_LENGTH) {
            console.warn(`[discord] bottone ignorato, custom id troppo lungo: ${button.id}`);
            continue;
        }
        const label = String(button.displayText ?? button.id).slice(0, MAX_LABEL_LENGTH);
        components.push(new ButtonBuilder()
            .setCustomId(customId)
            .setLabel(label)
            .setStyle(ButtonStyle.Secondary));
        if (components.length >= MAX_BUTTONS) {
            break;
        }
    }

    const rows = [];
    for (let index = 0; index < components.length; index += BUTTONS_PER_ROW) {
        const row = new ActionRowBuilder().addComponents(...components.slice(index, index + BUTTONS_PER_ROW));
        rows.push(row);
    }
    return rows;
}

/**
 * Estrae il comando contenuto in un bottone creato da buildCommandRows.
 * Restituisce null per i bottoni che non appartengono a GG Bot.
 */
export function commandFromButton(customId) {
    if (typeof customId !== 'string' || !customId.startsWith(COMMAND_BUTTON_PREFIX)) {
        return null;
    }
    const command = customId.slice(COMMAND_BUTTON_PREFIX.length).trim();
    return command.length > 0 ? command : null;
}

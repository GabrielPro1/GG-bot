import { EmbedBuilder } from 'discord.js';

const DEFAULT_COLOR = 0x5865F2; // Discord blurple
const ERROR_COLOR = 0xED4245;
const SUCCESS_COLOR = 0x57F287;

export function makeEmbed(options = {}) {
    const embed = new EmbedBuilder()
        .setColor(options.color ?? DEFAULT_COLOR)
        .setTimestamp()
        .setFooter({ text: options.footer ?? 'GG Bot' });

    if (options.title) embed.setTitle(options.title);
    if (options.description) embed.setDescription(options.description);
    if (options.fields) embed.addFields(options.fields);
    if (options.image) embed.setImage(options.image);
    if (options.thumbnail) embed.setThumbnail(options.thumbnail);
    if (options.author) embed.setAuthor(options.author);

    return embed;
}

export function textEmbed(text, options = {}) {
    return makeEmbed({
        ...options,
        description: text,
    });
}

export function errorEmbed(text) {
    return textEmbed(text, { color: ERROR_COLOR });
}

export function successEmbed(text) {
    return textEmbed(text, { color: SUCCESS_COLOR });
}

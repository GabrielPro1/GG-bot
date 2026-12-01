import {
    ApplicationCommandOptionType,
    Client,
    GatewayIntentBits,
    Events,
    REST,
    Routes,
} from 'discord.js';
import { buildCommandRows, commandFromButton } from './components.js';
import { textEmbed, errorEmbed } from './embed.js';

/**
 * Avvia il bot Discord, registra i comandi slash (application commands)
 * e gestisce le interazioni.
 *
 * @param {Object} options
 * @param {string} options.token - token del bot Discord
 * @param {Object} options.registry - registro comandi
 * @param {Object} options.ownerService - servizio owner
 * @param {Object} options.rpg - servizio RPG
 * @param {Object} options.ai - servizio AI (opzionale)
 * @param {Object} options.dashboard - servizio dashboard (opzionale)
 * @param {string} [options.guildId] - se impostato, registra i comandi solo su questa guild (istantaneo). Altrimenti globali (fino a 1 ora).
 * @returns {Promise<import('discord.js').Client>} il client Discord
 */
export async function connectDiscord({
    token,
    registry,
    ownerService,
    rpg,
    ai,
    dashboard,
    guildId,
}) {
    if (!token || token.trim().length === 0) {
        throw new Error('DISCORD_BOT_TOKEN non configurato nel file .env');
    }

    const client = new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent,
            GatewayIntentBits.DirectMessages,
        ],
    });

    client.once(Events.ClientReady, async (c) => {
        console.log(`Discord connesso come ${c.user.tag}`);
        await registerSlashCommands(c, registry, guildId);
    });

    client.on(Events.Error, (error) => {
        console.error('[discord] errore client:', error);
    });

    client.on(Events.InteractionCreate, async (interaction) => {
        const deps = {
            registry,
            ownerService,
            rpg,
            ai,
            dashboard,
            client,
        };
        if (interaction.isChatInputCommand()) {
            await handleSlashInteraction(interaction, deps);
            return;
        }
        if (interaction.isButton()) {
            await handleButtonInteraction(interaction, deps);
        }
    });

    await client.login(token);
    return client;
}

function slashOptionType(type) {
    switch (type) {
        case 'integer':
            return ApplicationCommandOptionType.Integer;
        case 'number':
            return ApplicationCommandOptionType.Number;
        case 'boolean':
            return ApplicationCommandOptionType.Boolean;
        default:
            return ApplicationCommandOptionType.String;
    }
}

/**
 * Costruisce i payload degli application command Discord.
 */
export function buildSlashCommandData(registry) {
    return registry.getAll().map((cmd) => {
        const options = (cmd.options ?? []).map((option) => ({
            name: option.name,
            description: (option.description ?? 'Opzione').slice(0, 100),
            type: slashOptionType(option.type),
            required: Boolean(option.required),
        }));
        return {
            name: cmd.name,
            description: (cmd.description ?? 'Comando GG Bot').slice(0, 100),
            ...(options.length > 0 ? { options } : {}),
        };
    });
}

/**
 * Registra i comandi come application commands su Discord.
 */
async function registerSlashCommands(client, registry, guildId) {
    const commands = buildSlashCommandData(registry);

    if (commands.length === 0)
        return;

    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);

    try {
        if (guildId) {
            await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), {
                body: commands,
            });
            console.log(`[slash] ${commands.length} comandi registrati sulla guild ${guildId}`);
        } else {
            await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
            console.log(`[slash] ${commands.length} comandi globali registrati`);
        }
    } catch (error) {
        console.error('[slash] errore registrazione comandi:', error);
    }
}

async function sendInteractionResponse(interaction, payload) {
    if (interaction.replied || interaction.deferred) {
        return interaction.followUp(payload);
    }
    return interaction.reply(payload);
}

function buildInvocationContext(interaction, args, deps) {
    const { registry, rpg, ai, dashboard, client } = deps;
    return {
        args,
        identity: { userId: interaction.user.id, username: interaction.user.username },
        remoteJid: interaction.channelId,
        sock: client,
        registry,
        rpg,
        ai,
        dashboard,
        mentions: interaction.mentions?.users
            ? [...interaction.mentions.users.values()].map((u) => ({
                jid: u.id,
                identity: { userId: u.id, username: u.username },
            }))
            : [],
        quoted: null,
        reply: async (text) => {
            const embed = textEmbed(typeof text === 'string' ? text : text.join('\n'));
            await sendInteractionResponse(interaction, { embeds: [embed] });
        },
        sendImage: async (imageBuffer, caption, mimetype = 'image/png') => {
            await sendInteractionResponse(interaction, {
                content: caption,
                files: [{ attachment: imageBuffer, name: 'image.png' }],
            });
        },
        sendButtons: async (options) => {
            const embed = textEmbed(options.text, {
                title: options.title,
                footer: options.footer,
            });
            await sendInteractionResponse(interaction, {
                embeds: [embed],
                components: buildCommandRows(options.buttons),
            });
        },
    };
}

/**
 * Esegue un comando da slash command o da bottone, con gli stessi permessi.
 */
async function executeInteractionCommand(interaction, command, args, deps) {
    const identity = { userId: interaction.user.id, username: interaction.user.username };
    if (command.ownerOnly && !deps.ownerService.isOwner(identity)) {
        await sendInteractionResponse(interaction, {
            embeds: [errorEmbed('🔒 Comando riservato agli owner.')],
            ephemeral: true,
        });
        return;
    }

    const context = buildInvocationContext(interaction, args, deps);
    deps.dashboard?.recordCommand?.(command.name);
    try {
        await command.execute(context);
    } catch (error) {
        console.error(`[interaction] errore esecuzione ${command.name}:`, error);
        await sendInteractionResponse(interaction, {
            embeds: [errorEmbed('⚠️ Errore durante l\'esecuzione del comando.')],
            ephemeral: true,
        });
    }
}

function extractSlashArgs(interaction) {
    const args = [];
    for (const option of interaction.options?.data ?? []) {
        if (option.type === ApplicationCommandOptionType.Subcommand
            || option.type === ApplicationCommandOptionType.SubcommandGroup) {
            continue;
        }
        if (option.value !== undefined && option.value !== null) {
            args.push(String(option.value));
        }
    }
    return args;
}

/**
 * Gestisce un'interazione di comando slash.
 */
async function handleSlashInteraction(interaction, deps) {
    const command = deps.registry.get(interaction.commandName);
    if (!command) {
        await sendInteractionResponse(interaction, {
            embeds: [errorEmbed('Comando non trovato.')],
            ephemeral: true,
        });
        return;
    }
    await executeInteractionCommand(interaction, command, extractSlashArgs(interaction), deps);
}

/**
 * Gestisce i bottoni creati da buildCommandRows: il customId contiene il
 * comando da eseguire, quindi il click funziona anche dopo un riavvio.
 */
async function handleButtonInteraction(interaction, deps) {
    const commandText = commandFromButton(interaction.customId);
    if (!commandText || !commandText.startsWith('/')) {
        return;
    }

    const [rawName, ...args] = commandText
        .slice(1)
        .split(/\s+/)
        .filter((part) => part.length > 0);
    if (!rawName) {
        return;
    }

    const command = deps.registry.get(rawName);
    if (!command) {
        await sendInteractionResponse(interaction, {
            embeds: [errorEmbed('Comando non trovato.')],
            ephemeral: true,
        });
        return;
    }
    await executeInteractionCommand(interaction, command, args, deps);
}

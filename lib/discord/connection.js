import { Client, GatewayIntentBits, Events, REST, Routes } from 'discord.js';
import { makeEmbed, textEmbed, errorEmbed } from './embed.js';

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
        if (!interaction.isChatInputCommand())
            return;
        await handleSlashInteraction(interaction, {
            registry,
            ownerService,
            rpg,
            ai,
            dashboard,
            client,
        });
    });

    await client.login(token);
    return client;
}

/**
 * Registra i comandi come application commands su Discord.
 */
async function registerSlashCommands(client, registry, guildId) {
    const commands = registry.getAll().map((cmd) => ({
        name: cmd.name,
        description: (cmd.description ?? 'Comando GG Bot').slice(0, 100),
    }));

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

/**
 * Gestisce un'interazione di comando slash.
 */
async function handleSlashInteraction(interaction, deps) {
    const { registry, ownerService, rpg, ai, dashboard, client } = deps;

    const command = registry.get(interaction.commandName);
    if (!command) {
        await interaction.reply({
            embeds: [errorEmbed('Comando non trovato.')],
            ephemeral: true,
        });
        return;
    }

    if (command.ownerOnly && !ownerService.isOwner({ userId: interaction.user.id, username: interaction.user.username })) {
        await interaction.reply({
            embeds: [errorEmbed('🔒 Comando riservato agli owner.')],
            ephemeral: true,
        });
        return;
    }

    // Estrae gli argomenti dalle opzioni dello slash command
    const args = [];
    if (interaction.options) {
        for (const option of interaction.options.data) {
            if (option.type === 3) {
                // STRING
                args.push(String(option.value));
            }
        }
    }

    const context = {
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
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ embeds: [embed] });
            } else {
                await interaction.reply({ embeds: [embed] });
            }
        },
        sendImage: async (imageBuffer, caption, mimetype = 'image/png') => {
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({
                    content: caption,
                    files: [{ attachment: imageBuffer, name: 'image.png' }],
                });
            } else {
                await interaction.reply({
                    content: caption,
                    files: [{ attachment: imageBuffer, name: 'image.png' }],
                });
            }
        },
    };

    dashboard?.recordCommand?.(command.name);
    try {
        await command.execute(context);
    } catch (error) {
        console.error(`[slash] errore esecuzione ${command.name}:`, error);
        const embed = errorEmbed('⚠️ Errore durante l\'esecuzione del comando.');
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ embeds: [embed] });
        } else {
            await interaction.reply({ embeds: [embed], ephemeral: true });
        }
    }
}

import 'dotenv/config';
import { connectDiscord } from './lib/discord/connection.js';
import { registerMessageLogger } from './handler.js';
import { IdentityService } from './lib/identity/identity.service.js';
import { RpgService } from './lib/rpg/rpg.service.js';
import { PlayerRepository } from './lib/rpg/player.repository.js';
import { CommandRegistry } from './lib/commands/registry.js';
import { COMMAND_ALIASES } from './lib/commands/aliases.js';
import { CommandDispatcher } from './lib/commands/dispatcher.js';
import { CommandLoader } from './lib/commands/loader.js';
import { loadOwnerServiceFromEnv } from './config.js';
import { DB_PATH, openDatabase } from './lib/db/index.js';
import { AiRepository } from './lib/ai/ai.repository.js';
import { AIService } from './lib/ai/ai.service.js';
import { createGeminiProviderFromEnv } from './lib/ai/gemini.provider.js';
import { DashboardService } from './lib/dashboard/dashboard.service.js';
import { startDashboardServer } from './lib/dashboard/dashboard.server.js';
console.log('GG Bot starting...');
const db = openDatabase();
const playerRepo = new PlayerRepository(db);
const registry = new CommandRegistry(COMMAND_ALIASES);
const rpgService = new RpgService(playerRepo);
const ownerService = loadOwnerServiceFromEnv();
const aiService = new AIService(new AiRepository(db), createGeminiProviderFromEnv());
const identityService = new IdentityService({}, db);
const dashboardService = new DashboardService({
    db,
    rpg: rpgService,
    identityService,
    registry,
    dbPath: DB_PATH,
});
const dispatcher = new CommandDispatcher(registry, rpgService, ownerService, aiService, dashboardService);
const loader = new CommandLoader(registry);
try {
    await loader.start();
}
catch (error) {
    console.error('[commands] initial load failed:', error);
}
rpgService.setNameResolver((userId) => {
    const identity = identityService.getById(userId);
    return identity?.username ?? null;
});
try {
    await startDashboardServer({ service: dashboardService });
}
catch (error) {
    console.error('[dashboard] failed to start web dashboard:', error);
}
try {
    const client = await connectDiscord({
        token: process.env.DISCORD_BOT_TOKEN,
        registry,
        ownerService,
        rpg: rpgService,
        ai: aiService,
        dashboard: dashboardService,
        guildId: process.env.DISCORD_GUILD_ID,
    });
    registerMessageLogger(client, identityService, dispatcher, aiService, dashboardService);
    dashboardService.setDiscordState?.('open');
}
catch (error) {
    dashboardService.setDiscordState?.('close');
    console.error('Failed to start GG Bot:', error);
    process.exitCode = 1;
}

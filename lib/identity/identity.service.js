import { randomUUID } from 'node:crypto';

export class IdentityService {
    identities = new Map();
    indexByUserId = new Map();
    generateUserId;
    db;
    stmts;
    constructor(options = {}, db) {
        this.generateUserId = options.generateUserId ?? (() => randomUUID());
        this.db = db ?? null;
        if (this.db) {
            this.stmts = {
                selectAllIdentities: this.db.prepare(`SELECT user_id, username FROM identities`),
                upsertIdentity: this.db.prepare(`INSERT INTO identities (user_id, username) VALUES (@userId, @username) ON CONFLICT(user_id) DO UPDATE SET username = @username`),
            };
            this.loadIdentities();
        }
        else {
            this.stmts = null;
        }
    }
    fromDiscordId(discordId, username = null) {
        const existingUserId = this.indexByUserId.get(discordId);
        if (existingUserId) {
            const identity = this.identities.get(existingUserId);
            if (username && !identity.username) {
                identity.username = username;
                this.persistIdentity(identity);
            }
            return identity;
        }
        return this.upsert(discordId, discordId, username);
    }
    fromMessage(message) {
        return this.fromDiscordId(message.author.id, message.author.username);
    }
    fromJid(jid) {
        return this.fromDiscordId(jid, null);
    }
    getById(userId) {
        const identity = this.identities.get(userId);
        return identity ? { ...identity } : null;
    }
    resolveByJid(discordId) {
        const userId = this.indexByUserId.get(discordId);
        return userId ? this.getById(userId) : null;
    }
    getAllIdentities() {
        return [...this.identities.values()].map((i) => ({ ...i }));
    }
    setUsername(userId, username) {
        const identity = this.identities.get(userId);
        if (!identity)
            return false;
        identity.username = username;
        this.persistIdentity(identity);
        return true;
    }
    upsert(userId, discordId, username) {
        const id = userId ?? discordId ?? this.generateUserId();
        const existing = this.identities.get(id);
        const identity = {
            userId: id,
            username: username ?? existing?.username ?? null,
        };
        this.identities.set(id, identity);
        this.indexByUserId.set(id, id);
        if (discordId && discordId !== id)
            this.indexByUserId.set(discordId, id);
        this.persistIdentity(identity);
        return { ...identity };
    }
    loadIdentities() {
        if (!this.stmts)
            return;
        const rows = this.stmts.selectAllIdentities.all();
        for (const row of rows) {
            const identity = { userId: row.user_id, username: row.username };
            this.identities.set(identity.userId, identity);
            this.indexByUserId.set(identity.userId, identity.userId);
        }
    }
    persistIdentity(identity) {
        if (!this.stmts)
            return;
        this.stmts.upsertIdentity.run({
            userId: identity.userId,
            username: identity.username,
        });
    }
}

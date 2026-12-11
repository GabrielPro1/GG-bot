import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readdir, rm, stat } from 'node:fs/promises';
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState, } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import { hasRegisteredIdentity, resolveBrowser } from './browser.js';
import { isIgnoredJid } from './jid.js';
const GLOBAL_AUTH_FOLDER = fileURLToPath(new URL('../../auth', import.meta.url));
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_DELAY_MS = 2_000;
const RECONNECT_MAX_DELAY_MS = 30_000;
// 516 è il codice con cui WhatsApp Web fa logout (device_removed).
// In rc14 non viene mappato a loggedOut, quindi lo trattiamo qui.
const WHATSAPP_LOGOUT_STREAM_CODE = 516;
const NON_RECOVERABLE_REASONS = new Set([
    DisconnectReason.loggedOut,
    DisconnectReason.forbidden,
    DisconnectReason.connectionReplaced,
    DisconnectReason.multideviceMismatch,
    WHATSAPP_LOGOUT_STREAM_CODE,
]);
function getDisconnectStatusCode(error) {
    return error instanceof Boom ? error.output.statusCode : undefined;
}
export class SessionManager {
    sessions = new Map();
    authRoot;
    logLevel;
    onQr;
    onConnectionUpdate;
    onOpen;
    socketFactory;
    onSocketCreated;
    constructor(options = {}) {
        this.authRoot = path.resolve(options.authRoot ?? GLOBAL_AUTH_FOLDER);
        this.logLevel = options.logLevel ?? process.env.BAILEYS_LOG_LEVEL ?? 'silent';
        this.onQr = options.onQr;
        this.onConnectionUpdate = options.onConnectionUpdate;
        this.onOpen = options.onOpen;
        this.socketFactory = options.socketFactory ?? this.buildRealSocket.bind(this);
        this.onSocketCreated = options.onSocketCreated;
    }
    hasSession(userId) {
        return this.sessions.has(userId);
    }
    getSession(userId) {
        return this.sessions.get(userId)?.sock;
    }
    getManagedSession(userId) {
        return this.sessions.get(userId);
    }
    get size() {
        return this.sessions.size;
    }
    listSessions() {
        return [...this.sessions.values()];
    }
    authFolderFor(userId) {
        return path.join(this.authRoot, sanitizeUserKey(userId));
    }
    async createSession(userId, callbacks) {
        const existing = this.sessions.get(userId);
        if (existing)
            return existing;
        const authFolder = path.join(this.authRoot, sanitizeUserKey(userId));
        const session = {
            userId,
            sock: undefined,
            authFolder,
            state: 'connecting',
            reconnectAttempts: 0,
            onQr: callbacks?.onQr,
            onOpen: callbacks?.onOpen,
            onConnectionUpdate: callbacks?.onConnectionUpdate,
        };
        this.sessions.set(userId, session);
        session.sock = await this.buildSocket(session);
        return session;
    }
    async closeSession(userId) {
        const session = this.sessions.get(userId);
        if (!session)
            return;
        this.sessions.delete(userId);
        session.state = 'close';
        try {
            await session.sock.logout();
        }
        catch {
            /* ignora gli errori di logout durante la chiusura */
        }
        try {
            await session.sock.end(undefined);
        }
        catch {
            /* ignora gli errori di end durante la chiusura */
        }
    }
    /**
     * Elimina permanentemente una sessione: chiude il suo socket (impedendo qualsiasi
     * riconnessione) e cancella SOLO la cartella auth dell'utente (mai quella ./auth globale).
     * Restituisce true se c'era una sessione attiva o una cartella da rimuovere.
     */
    async deleteSession(userId) {
        const hadActive = this.sessions.has(userId);
        await this.closeSession(userId);
        const folder = this.authFolderFor(userId);
        if (!isUnderAuthRoot(this.authRoot, folder))
            return hadActive;
        let hadFiles = false;
        try {
            const info = await stat(folder);
            if (info.isDirectory())
                hadFiles = true;
        }
        catch {
            hadFiles = false;
        }
        if (hadFiles) {
            await rm(folder, { recursive: true, force: true });
        }
        return hadActive || hadFiles;
    }
    /**
     * Riconnette ogni sessione WhatsApp autenticata salvata in precedenza sotto la
     * auth root (le sottocartelle = id utente Telegram sanitizzati). La sessione
     * principale ./auth vive come file nella auth root stessa e non viene mai trattata
     * come sessione gestita. Una sessione che fallisce non blocca mai le altre.
     * @returns il numero di sessioni ripristinate.
     */
    async restoreSessions() {
        const restored = [];
        let entries = [];
        try {
            entries = await readdir(this.authRoot, { withFileTypes: true });
        }
        catch {
            return 0; // auth root mancante/non leggibile -> niente da ripristinare
        }
        for (const entry of entries) {
            if (!entry.isDirectory())
                continue;
            const folder = path.join(this.authRoot, entry.name);
            if (!isUnderAuthRoot(this.authRoot, folder))
                continue;
            if (!isValidSessionKey(entry.name))
                continue;
            if (this.sessions.has(entry.name))
                continue; // già presente -> niente duplicati
            let hasCreds = false;
            try {
                const info = await stat(path.join(folder, 'creds.json'));
                hasCreds = info.isFile();
            }
            catch {
                hasCreds = false;
            }
            if (!hasCreds)
                continue; // non ancora autenticata -> salta finché non viene collegata
            const session = {
                userId: entry.name,
                sock: undefined,
                authFolder: folder,
                state: 'connecting',
                reconnectAttempts: 0,
            };
            this.sessions.set(entry.name, session);
            try {
                session.sock = await this.buildSocket(session);
                restored.push(entry.name);
            }
            catch (error) {
                console.error(`[sessions] failed to restore session "${entry.name}":`, error);
                this.sessions.delete(entry.name); // permette un retry successivo; non blocca le altre
            }
        }
        if (restored.length > 0) {
            console.log(`[sessions] restored ${restored.length} saved session(s): ${restored.join(', ')}`);
        }
        return restored.length;
    }
    async closeAll() {
        const ids = [...this.sessions.keys()];
        await Promise.all(ids.map((id) => this.closeSession(id)));
    }
    async buildSocket(session) {
        const sock = await this.socketFactory(session.authFolder);
        sock.ev.on('connection.update', (update) => {
            this.handleConnectionUpdate(session, update);
        });
        this.onSocketCreated?.(sock, session);
        return sock;
    }
    async buildRealSocket(authFolder) {
        const logger = pino({ level: this.logLevel });
        const { state, saveCreds } = await useMultiFileAuthState(authFolder);
        const registered = hasRegisteredIdentity(state.creds);
        const browser = resolveBrowser(process.env, { registered });
        console.log(`[sessions] WhatsApp identity for ${authFolder}: ` +
            `${browser[1]} (${browser[0]}, registered=${registered})`);
        const { version } = await fetchLatestBaileysVersion();
        const sock = makeWASocket({
            version,
            auth: state,
            browser,
            logger,
            // Non scaricare tutta la cronologia iniziale: le mappe LID/PN
            // continuano ad arrivare, i vecchi messaggi no.
            syncFullHistory: false,
            // Canali e broadcast vanno scartati prima della decifratura: evita
            // le richieste di "placeholder resend" che generano molto traffico.
            shouldIgnoreJid: isIgnoredJid,
        });
        sock.ev.on('creds.update', saveCreds);
        return sock;
    }
    handleConnectionUpdate(session, update) {
        if (update.isNewLogin) {
            session.reconnectAttempts = 0;
            console.log(`[session:${session.userId}] pairing completed. ` +
                'Next connection will use the registered identity.');
        }
        if (update.connection === 'open') {
            session.state = 'open';
            session.reconnectAttempts = 0;
            (session.onOpen ?? this.onOpen)?.(session.userId);
        }
        else if (update.connection === 'connecting') {
            session.state = 'connecting';
        }
        else if (update.connection === 'close') {
            session.state = 'close';
            this.scheduleReconnect(session, getDisconnectStatusCode(update.lastDisconnect?.error));
        }
        if (update.qr) {
            (session.onQr ?? this.onQr)?.(session.userId, update.qr);
        }
        (session.onConnectionUpdate ?? this.onConnectionUpdate)?.(session.userId, update);
    }
    scheduleReconnect(session, statusCode) {
        const stillActive = this.sessions.get(session.userId) === session;
        if (!stillActive)
            return;
        if (statusCode !== undefined && NON_RECOVERABLE_REASONS.has(statusCode)) {
            console.error(`[session:${session.userId}] disconnected permanently (code ${statusCode}). Not reconnecting.`);
            if (statusCode === DisconnectReason.loggedOut || statusCode === WHATSAPP_LOGOUT_STREAM_CODE) {
                console.error(`[session:${session.userId}] logged out or identity rejected. ` +
                    'Remove its auth folder and relink once.');
            }
            return;
        }
        if (statusCode === DisconnectReason.restartRequired) {
            console.log(`[session:${session.userId}] WhatsApp asked to restart after pairing. ` +
                'Reconnecting with the registered identity...');
        }
        if (session.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
            console.error(`[session:${session.userId}] gave up reconnecting after ${MAX_RECONNECT_ATTEMPTS} attempts.`);
            return;
        }
        session.reconnectAttempts += 1;
        const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** (session.reconnectAttempts - 1), RECONNECT_MAX_DELAY_MS);
        console.log(`[session:${session.userId}] disconnected (code ${statusCode ?? 'unknown'}). ` +
            `Reconnecting in ${delay}ms (attempt ${session.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS}).`);
        setTimeout(() => {
            if (this.sessions.get(session.userId) === session) {
                void this.reconnect(session);
            }
        }, delay);
    }
    async reconnect(session) {
        const newSocket = await this.buildSocket(session);
        session.sock = newSocket;
    }
}
function sanitizeUserKey(userId) {
    const cleaned = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (cleaned.length === 0)
        throw new Error('invalid (empty) userId for session');
    return cleaned;
}
/** Verifica che una cartella candidata sia un figlio stretto della auth root (mai la root stessa). */
function isUnderAuthRoot(authRoot, folder) {
    const relative = path.relative(authRoot, folder);
    if (relative.length === 0)
        return false;
    const segments = relative.split(path.sep);
    return !segments.some((seg) => seg === '..' || seg.length === 0 || seg === '.');
}
/** Vero solo se il valore è già una chiave di sessione valida e self-stable (un id utente sanitizzato). */
function isValidSessionKey(key) {
    if (key.length === 0)
        return false;
    if (key === '.' || key === '..')
        return false;
    try {
        return sanitizeUserKey(key) === key;
    }
    catch {
        return false;
    }
}

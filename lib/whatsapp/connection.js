import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { createAuthState } from './auth.js';
import { hasRegisteredIdentity, resolveBrowser } from './browser.js';
import { isIgnoredJid } from './jid.js';
import { registerMessageLogger } from '../../handler.js';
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
let reconnectAttempts = 0;
let activeOptions;
function getDisconnectStatusCode(error) {
    return error instanceof Boom ? error.output.statusCode : undefined;
}
function scheduleReconnect(statusCode) {
    if (!activeOptions)
        return;
    if (statusCode !== undefined && NON_RECOVERABLE_REASONS.has(statusCode)) {
        console.error(`GG Bot disconnected permanently (code ${statusCode}). Not reconnecting.`);
        if (statusCode === DisconnectReason.loggedOut || statusCode === WHATSAPP_LOGOUT_STREAM_CODE) {
            console.error('Session logged out or identity rejected. Remove the ./auth folder and relink once; ' +
                'repeated attempts can trigger a temporary block.');
        }
        return;
    }
    if (statusCode === DisconnectReason.restartRequired) {
        console.log('GG Bot: WhatsApp asked to restart after pairing. Reconnecting with the registered identity...');
    }
    if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
        console.error(`GG Bot gave up reconnecting after ${MAX_RECONNECT_ATTEMPTS} attempts.`);
        return;
    }
    reconnectAttempts += 1;
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** (reconnectAttempts - 1), RECONNECT_MAX_DELAY_MS);
    console.log(`GG Bot disconnected (code ${statusCode ?? 'unknown'}). Reconnecting in ${delay}ms ` +
        `(attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
    setTimeout(() => {
        void connectWhatsApp(activeOptions);
    }, delay);
}
export async function connectWhatsApp(options) {
    activeOptions = options;
    const setDashboardState = (state) => options.dashboard?.setWhatsAppState?.(state);
    setDashboardState('connecting');
    const logger = pino({ level: options.logLevel ?? process.env.BAILEYS_LOG_LEVEL ?? 'silent' });
    const { state, saveCreds } = await createAuthState();
    const registered = hasRegisteredIdentity(state.creds);
    const browser = resolveBrowser(process.env, { registered });
    console.log(`GG Bot WhatsApp identity: ${browser[1]} (${browser[0]}, registered=${registered})`);
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({
        version,
        auth: state,
        browser,
        logger,
        // Non scaricare tutta la cronologia iniziale: le mappe LID/PN
        // continuano ad arrivare, i vecchi messaggi no.
        syncFullHistory: false,
        // Canali e broadcast vanno scartati prima della decifratura: evita le
        // richieste di "placeholder resend" che possono generare molto traffico.
        shouldIgnoreJid: isIgnoredJid,
    });
    options.identityService.setLidPnResolver(sock.signalRepository.lidMapping);
    sock.ev.on('lid-mapping.update', (mapping) => {
        options.identityService.recordLidPnMapping(mapping);
    });
    sock.ev.on('creds.update', saveCreds);
    registerMessageLogger(sock, options.identityService, options.dispatcher, options.ai);
    sock.ev.on('connection.update', (update) => {
        if (update.qr) {
            setDashboardState('qr');
            console.log('Scan this QR code with WhatsApp > Linked devices:');
            qrcode.generate(update.qr, { small: true });
        }
        if (update.isNewLogin) {
            reconnectAttempts = 0;
            console.log('GG Bot: pairing completed. Next connection will use the registered identity.');
        }
        if (update.connection === 'open') {
            reconnectAttempts = 0;
            setDashboardState('open');
            console.log('GG Bot connected.');
        }
        if (update.connection === 'close') {
            setDashboardState('close');
            scheduleReconnect(getDisconnectStatusCode(update.lastDisconnect?.error));
        }
    });
    return sock;
}

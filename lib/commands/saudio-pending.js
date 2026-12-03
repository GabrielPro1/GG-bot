/**
 * Gestione dello stato "saudio in attesa" per il comando /saudio.
 *
 * Flusso:
 * 1. /saudio -> pending step "sticker"
 * 2. utente invia sticker -> pending step "audio" con stickerBuffer
 * 3. utente invia audio/voce -> crea e invia audio sticker, poi clear
 */
export const pendingSaudio = new Map();

const DEFAULT_TIMEOUT_MS = 120_000;

export function setPending(userId, data = {}, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const existing = pendingSaudio.get(userId);
    if (existing?.timeout) {
        clearTimeout(existing.timeout);
    }
    const timeout = setTimeout(() => {
        pendingSaudio.delete(userId);
    }, timeoutMs);
    pendingSaudio.set(userId, { ...data, timeout });
}

export function clearPending(userId) {
    const existing = pendingSaudio.get(userId);
    if (existing?.timeout) {
        clearTimeout(existing.timeout);
    }
    pendingSaudio.delete(userId);
}

export function getPending(userId) {
    return pendingSaudio.get(userId);
}

export function hasPending(userId) {
    return pendingSaudio.has(userId);
}

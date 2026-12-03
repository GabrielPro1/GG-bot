import { setPending } from '../../lib/commands/saudio-pending.js';

export const SAUDIO_STICKER_PROMPT = [
    '🔊 *STICKER CON AUDIO*',
    '',
    'Inviami lo *sticker* che vuoi usare.',
    '',
    'Poi ti chiederò l\'audio da inserire dentro.',
].join('\n');

export const SAUDIO_AUDIO_PROMPT = [
    '✅ *Sticker ricevuto!*',
    '',
    'Ora inviami l\'*audio* (anche un vocale) da inserire dentro.',
].join('\n');

export const SAUDIO_SUCCESS = '✅ *Audio sticker inviato!*';
export const SAUDIO_STICKER_ERROR = '❌ Non sono riuscito a scaricare lo sticker. Riprova.';
export const SAUDIO_AUDIO_ERROR = '❌ Non sono riuscito a creare l\'audio sticker. Riprova con un altro audio.';
export const SAUDIO_CANCELLED = '❌ Creazione audio sticker annullata.';

export default {
    name: 'saudio',
    category: 'fun',
    emoji: '🔊',
    description: 'Crea uno sticker con un audio incorporato',
    execute: async ({ identity, remoteJid, reply }) => {
        setPending(identity.userId, { chat: remoteJid, step: 'sticker' });
        await reply(SAUDIO_STICKER_PROMPT);
    },
};

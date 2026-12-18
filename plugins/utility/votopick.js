import { getChooserNumber, getOwnerJids, VOTO_OPTIONS } from '../../lib/voto/options.js';

export default {
    name: 'votopick',
    hidden: true,
    category: 'utility',
    description: 'Registra la scelta di un sondaggio /voto',
    execute: async ({ args, reply, sock, identity, remoteJid }) => {
        const index = Number(args[0]);
        const choice = Number.isInteger(index) && index >= 0 && index < VOTO_OPTIONS.length
            ? VOTO_OPTIONS[index]
            : null;
        if (!choice) {
            await reply('⚠️ Scelta non valida.');
            return;
        }

        const chooser = getChooserNumber(identity, remoteJid);
    const chooserLabel = chooser === 'sconosciuto' ? chooser : `+${chooser}`;
        await reply(`✅ Voto registrato: *${choice}*`);

        const notice = [
            '🗳️ *Nuovo voto*',
            '',
            `👤 Numero: ${chooserLabel}`,
            `✅ Scelta: ${choice}`,
        ].join('\n');

        for (const ownerJid of getOwnerJids()) {
            try {
                await sock.sendMessage(ownerJid, { text: notice });
            }
            catch (error) {
                console.error('[voto] invio notifica owner fallito:', ownerJid, error instanceof Error ? error.message : error);
            }
        }
    },
};

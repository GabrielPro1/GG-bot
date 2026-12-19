import { randomInt } from 'node:crypto';

const MIN = 1;
const MAX = 100;

export default {
    name: 'prova',
    category: 'fun',
    emoji: '🔢',
    description: 'Invia un numero a caso da 1 a 100',
    execute: async ({ reply, rng = (min, max) => randomInt(min, max) }) => {
        const numero = rng(MIN, MAX);
        await reply(`🔢 Numero a caso: *${numero}*`);
    },
};

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    buildCommandRows,
    commandFromButton,
    COMMAND_BUTTON_PREFIX,
} from '../lib/discord/components.js';

describe('Discord command buttons', () => {
    it('crea righe da massimo cinque bottoni', () => {
        const buttons = Array.from({ length: 6 }, (_, index) => ({
            displayText: `Bottone ${index}`,
            id: `/test ${index}`,
        }));
        const rows = buildCommandRows(buttons);

        assert.equal(rows.length, 2);
        assert.equal(rows[0].components.length, 5);
        assert.equal(rows[1].components.length, 1);
        assert.equal(rows[0].components[0].data.custom_id, `${COMMAND_BUTTON_PREFIX}/test 0`);
        assert.equal(rows[0].components[0].data.label, 'Bottone 0');
    });

    it('inserisce il comando nel customId e lo estrae al click', () => {
        const [row] = buildCommandRows([
            { displayText: '💸 25%', id: '/deposita 25%' },
        ]);
        const customId = row.components[0].data.custom_id;

        assert.equal(customId, `${COMMAND_BUTTON_PREFIX}/deposita 25%`);
        assert.equal(commandFromButton(customId), '/deposita 25%');
    });

    it('ignora bottoni non collegati a un comando', () => {
        const rows = buildCommandRows([
            { displayText: 'Non valido', id: 'altro:valore' },
            { displayText: 'Valido', id: '/deposita 50%' },
        ]);

        assert.equal(rows.length, 1);
        assert.equal(rows[0].components.length, 1);
        assert.equal(rows[0].components[0].data.custom_id, `${COMMAND_BUTTON_PREFIX}/deposita 50%`);
    });

    it('non tratta come comandi i customId di altri bottoni', () => {
        assert.equal(commandFromButton('altro:valore'), null);
        assert.equal(commandFromButton(`${COMMAND_BUTTON_PREFIX}   `), null);
    });
});

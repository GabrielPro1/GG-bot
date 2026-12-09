import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBrowser } from '../lib/whatsapp/browser.js';

describe('WhatsApp browser selection', () => {
    it('uses an Android companion when requested', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: 'android' }), ['13', 'Android', '']);
    });

    it('accepts the Android value case-insensitively and with spaces', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: '  Android  ' }), ['13', 'Android', '']);
    });

    it('defaults to the appropriate browser', () => {
        const browser = resolveBrowser({});
        assert.equal(browser[1], 'GG Bot');
    });

    it('keeps the appropriate browser for explicit web mode', () => {
        const browser = resolveBrowser({ WHATSAPP_BROWSER: 'web' });
        assert.equal(browser[1], 'GG Bot');
    });
});

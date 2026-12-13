import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hasRegisteredIdentity, resolveBrowser } from '../lib/whatsapp/browser.js';

const WEB = ['Mac OS', 'Safari', '14.4.1'];
const ANDROID_PHONE = ['Chrome', 'Android', '15'];

describe('WhatsApp browser selection', () => {
    it('uses a Web identity before registration', () => {
        assert.deepEqual(resolveBrowser({}, { registered: false }), WEB);
    });

    it('pairs as Android Phone before registration with WHATSAPP_BROWSER=android', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: '  ANDROID  ' }, { registered: false }), ANDROID_PHONE);
    });

    it('honours an explicit web override before registration', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: 'web' }, { registered: false }), WEB);
    });

    it('uses an Android Phone identity after registration', () => {
        assert.deepEqual(resolveBrowser({}, { registered: true }), ANDROID_PHONE);
    });

    it('honours an explicit web override after registration', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: '  WEB  ' }, { registered: true }), WEB);
    });

    it('accepts an explicit android override after registration', () => {
        assert.deepEqual(resolveBrowser({ WHATSAPP_BROWSER: 'android' }, { registered: true }), ANDROID_PHONE);
    });
});

describe('WhatsApp registration detection', () => {
    it('treats creds.me as registered (QR pairing in Baileys 7.x)', () => {
        assert.equal(hasRegisteredIdentity({ registered: false, me: { id: '123@s.whatsapp.net' } }), true);
    });

    it('accepts creds.registered when present', () => {
        assert.equal(hasRegisteredIdentity({ registered: true }), true);
    });

    it('is false for a fresh auth state', () => {
        assert.equal(hasRegisteredIdentity({ registered: false }), false);
        assert.equal(hasRegisteredIdentity(undefined), false);
    });
});

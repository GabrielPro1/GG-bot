import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Browsers } from '@whiskeysockets/baileys';
import { hasRegisteredIdentity, resolveBrowser } from '../lib/whatsapp/browser.js';

const WINDOWS_WEB = ['Windows', 'Firefox', '10.0.22631'];
const PERSONAL_WEB = ['Mac OS', 'Chrome', '14.4.1'];
const ANDROID_PHONE = typeof Browsers.androidPhone === 'function'
    ? Browsers.androidPhone('Chrome')
    : Browsers.android('Chrome');

describe('WhatsApp browser selection', () => {
    it('usa Firefox prima del pairing sul branch windows', () => {
        assert.deepEqual(resolveBrowser({}, { registered: false, branch: 'windows' }), WINDOWS_WEB);
    });

    it('usa Chrome prima del pairing sul branch personal', () => {
        assert.deepEqual(resolveBrowser({}, { registered: false, branch: 'personal' }), PERSONAL_WEB);
    });

    it('non fa pairing Android nemmeno con WHATSAPP_BROWSER=android', () => {
        assert.deepEqual(
            resolveBrowser({ WHATSAPP_BROWSER: 'android' }, { registered: false, branch: 'windows' }),
            WINDOWS_WEB,
        );
    });

    it('usa Android Phone dopo la registrazione', () => {
        assert.deepEqual(resolveBrowser({}, { registered: true, branch: 'windows' }), ANDROID_PHONE);
        assert.deepEqual(resolveBrowser({}, { registered: true, branch: 'personal' }), ANDROID_PHONE);
    });

    it('forza il browser desktop con WHATSAPP_BROWSER=web dopo la registrazione', () => {
        assert.deepEqual(
            resolveBrowser({ WHATSAPP_BROWSER: '  WEB  ' }, { registered: true, branch: 'windows' }),
            WINDOWS_WEB,
        );
    });

    it('accetta l override android dopo la registrazione', () => {
        assert.deepEqual(
            resolveBrowser({ WHATSAPP_BROWSER: 'android' }, { registered: true, branch: 'personal' }),
            ANDROID_PHONE,
        );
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
        assert.equal(hasRegisteredIdentity({ registered: false, me: undefined }), false);
        assert.equal(hasRegisteredIdentity(undefined), false);
    });
});

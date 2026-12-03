import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIgnoredJid } from '../lib/whatsapp/jid.js';

test('riconosce canali, status e broadcast da ignorare a livello di socket', () => {
    assert.equal(isIgnoredJid('120363414102181505@newsletter'), true);
    assert.equal(isIgnoredJid('status@broadcast'), true);
    assert.equal(isIgnoredJid('120363414102181506@broadcast'), true);
    assert.equal(isIgnoredJid(' 120363414102181505@NEWSLETTER '), true);
});

test('non ignora le normali chat private e di gruppo', () => {
    assert.equal(isIgnoredJid('393534215501@s.whatsapp.net'), false);
    assert.equal(isIgnoredJid('120363399984489991@g.us'), false);
    assert.equal(isIgnoredJid('79272949588118@lid'), false);
});

test('gestisce valori non stringa senza errori', () => {
    assert.equal(isIgnoredJid(undefined), false);
    assert.equal(isIgnoredJid(null), false);
    assert.equal(isIgnoredJid(123), false);
});

/*
 * zapbot.lang.byCountry: each person answered in their language, by the country code of their phone
 */

const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { languageForPhone } = bot.src('i18n');

beforeEach(() => bot.restart());

test('the country code: Portuguese-speaking countries in Portuguese, any other in English, no phone: none (the setting)', () => {
    for (const phone of ['5521900000000', '351912345678', '244923456789', '258841234567', '2389912345', '245955123456', '2399912345', '67077123456', '85366123456']) {
        assert.equal(languageForPhone(phone), 'pt_BR', phone);
    }
    for (const phone of ['14155550100', '447700900123', '34612345678', '4915123456789', '5491123456789']) {
        assert.equal(languageForPhone(phone), 'en_US', phone);
    }
    assert.equal(languageForPhone(null), null);
    assert.equal(languageForPhone(''), null);
});

test('the help in the language of whoever asks, in the same group; off: the language of zapbot.lang for everyone', async () => {
    const US = '14155550100@c.us';
    const UNKNOWN = '987654321012345@lid';
    // the references: the help of /calc in each language, by the setting
    await bot.setSetting('zapbot.lang', 'pt_BR');
    const [pt] = await bot.reply('/help calc');
    await bot.setSetting('zapbot.lang', 'en_US');
    const [en] = await bot.reply('/help calc');
    assert.notEqual(pt, en);

    // on, with the setting in English: you (the owner, even +55) and a phone not known in the setting's, +1 in English,
    // +55 in Portuguese
    await bot.setSetting('zapbot.lang.byCountry', true);
    assert.equal((await bot.reply('/help calc'))[0], en);
    assert.equal((await bot.reply('/help calc', { de: '5521977770000@c.us' }))[0], pt);
    assert.equal((await bot.reply('/help calc', { de: US }))[0], en);
    assert.equal((await bot.reply('/help calc', { de: UNKNOWN }))[0], en);
    // the setting in Portuguese: +1 still in English, you and the phone not known in Portuguese
    await bot.setSetting('zapbot.lang', 'pt_BR');
    assert.equal((await bot.reply('/help calc'))[0], pt);
    assert.equal((await bot.reply('/help calc', { de: US }))[0], en);
    assert.equal((await bot.reply('/help calc', { de: UNKNOWN }))[0], pt);

    // off: everyone in the language of the setting
    await bot.setSetting('zapbot.lang.byCountry', false);
    await bot.setSetting('zapbot.lang', 'en_US');
    assert.equal((await bot.reply('/help calc'))[0], en);
    assert.equal((await bot.reply('/help calc', { de: UNKNOWN }))[0], en);
});

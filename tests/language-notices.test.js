/*
 * zapbot.lang.byCountry, the notices that go to another chat: written in the language of whoever receives them
 * (you, the owner: zapbot.lang; a contact: theirs, by the country code; a group or a @lid with no phone: zapbot.lang),
 * never in the language of whoever triggered them.
 */

const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { catalogs, inLanguage, language, languageOfChat, ownerLanguage } = bot.src('i18n');

const { OWNER, GROUP } = bot;
const US = { jid: '14155550100@c.us', user: '14155550100', name: 'John Smith' };
const BR = { jid: '5521977770000@c.us', user: '5521977770000', name: 'Carlos Souza' };
const LID = '165012345678901@lid';
const en = (key) => catalogs.en_US[key];
const pt = (key) => catalogs.pt_BR[key];
const toOwner = (sent) => sent.filter(s => s.chatId === OWNER.jid).map(s => s.text);

beforeEach(async () => {
    await bot.restart();
    // the bot in English, each person in theirs (the setup of the user: en_US + byCountry)
    await bot.setSetting('zapbot.lang', 'en_US');
    await bot.setSetting('zapbot.lang.byCountry', true);
    bot.createContact(US.jid, US.name);
    bot.createContact(BR.jid, BR.name);
    bot.createGroup(GROUP, 'Friends', [OWNER.jid, US.jid, BR.jid, LID]);
});

test('the language of a chat: a phone by its country code, you by your number, a group or a @lid: the setting', async () => {
    assert.equal(languageOfChat(US.jid), 'en_US');
    assert.equal(languageOfChat(BR.jid), 'pt_BR');
    assert.equal(languageOfChat(OWNER.jid), 'en_US', 'you: the setting, though +55');
    assert.equal(ownerLanguage(), 'en_US');
    assert.equal(languageOfChat(GROUP), 'en_US');
    assert.equal(languageOfChat(LID), 'en_US');
    await bot.setSetting('zapbot.lang', 'pt_BR');
    assert.equal(languageOfChat(US.jid), 'en_US');
    assert.equal(languageOfChat(LID), 'pt_BR');
    assert.equal(languageOfChat(OWNER.jid), 'pt_BR');
    // off: the setting for everyone
    await bot.setSetting('zapbot.lang.byCountry', false);
    assert.equal(languageOfChat(US.jid), 'pt_BR');
    assert.equal(languageOfChat(OWNER.jid), 'pt_BR');
});

test('out of a message (a schedule, an alert): yours, the setting; inLanguage changes it only inside', async () => {
    assert.equal(language(), 'en_US', 'you are +55, but zapbot.lang decides');
    assert.equal(inLanguage('pt_BR', () => language()), 'pt_BR');
    assert.equal(language(), 'en_US');
    await bot.setSetting('zapbot.lang', 'pt_BR');
    assert.equal(language(), 'pt_BR');
});

test('your own commands: zapbot.lang, never your country code', async () => {
    const [mine] = await bot.reply('/help calc', { chat: GROUP });
    const [us] = await bot.reply('/help calc', { de: US.jid, chat: GROUP });
    assert.equal(mine, us, 'the setting is English: you in English');
});

test('a sender with no phone known (a @lid): the setting, never Portuguese by default', async () => {
    const [enReply] = await bot.reply('/help calc', { de: LID, chat: GROUP });
    const [usReply] = await bot.reply('/help calc', { de: US.jid, chat: GROUP });
    assert.equal(enReply, usReply);
    await bot.setSetting('zapbot.lang', 'pt_BR');
    const [ptReply] = await bot.reply('/help calc', { de: LID, chat: GROUP });
    const [brReply] = await bot.reply('/help calc', { de: BR.jid, chat: GROUP });
    assert.equal(ptReply, brReply);
});

test('/watch: a +55 writes what a rule watches; the notice in your private chat is in yours (zapbot.lang)', async () => {
    await bot.reply('/watch boleto');
    const sent = await bot.execute('paga o boleto hoje', { de: BR.jid, chat: GROUP });
    const [notice] = toOwner(sent);
    assert.ok(notice?.startsWith(en('watch.detected').trim()), notice);
});

test('/watch -to a +1 contact: the notice in English, even when a +55 triggers it', async () => {
    await bot.reply(`/watch boleto -to +${US.user}`);
    const sent = await bot.execute('paga o boleto hoje', { de: BR.jid, chat: GROUP });
    const notice = sent.find(s => s.chatId === US.jid)?.text;
    assert.ok(notice?.startsWith(en('watch.detected').trim()), notice);
});

test('/bot +f: the prefix in the destination\'s language, not the sender\'s', async () => {
    await bot.setSetting('bot.forward', [US.jid, OWNER.jid]);
    await bot.setSetting('bot.forward.prefix', '{name} · {chat}');
    const sent = await bot.execute('oi', { de: BR.jid, chat: BR.jid });
    assert.match(sent.find(s => s.chatId === US.jid)?.text ?? '', new RegExp(` · ${en('adm.bot.forwardPrivate')}\\b`));
    await bot.setSetting('bot.forward', [BR.jid, OWNER.jid]);
    const fromUs = await bot.execute('hi', { de: US.jid, chat: US.jid });
    assert.match(fromUs.find(s => s.chatId === BR.jid)?.text ?? '', new RegExp(` · ${pt('adm.bot.forwardPrivate')}\\b`));
    assert.match(fromUs.find(s => s.chatId === OWNER.jid)?.text ?? '', new RegExp(` · ${en('adm.bot.forwardPrivate')}\\b`), 'you: the setting');
});

test('a +55 deletes a message: the notice in your private chat is in yours (zapbot.lang)', async () => {
    const original = bot.createMessage({ text: 'plano secreto', de: BR.jid, chat: GROUP });
    await bot.deliver(original);
    const [notice] = toOwner(await bot.erase(original, { byMe: false }));
    assert.ok(notice?.includes(en('deleted.title')), notice);
});

test('a +55 edits a message: the notice in your private chat is in yours (zapbot.lang)', async () => {
    const original = bot.createMessage({ text: 'às 5', de: BR.jid, chat: GROUP });
    await bot.deliver(original);
    const [notice] = toOwner(await bot.edit(original, 'às 6'));
    assert.ok(notice?.includes(en('edited.title')), notice);
});

test('/welcome and /goodbye with the default text: in the language of who came in or left', async () => {
    await bot.reply('/welcome -on');
    await bot.reply('/goodbye -on');
    const event = async (name, who) => {
        const before = bot.client.sent.length;
        for (const h of bot.client.listeners(name)) await h({ chatId: GROUP, recipientIds: [who] });
        return bot.client.sent.slice(before).map(s => bot.text(s.content, s.options)).join('\n');
    };
    const stem = (text) => text.split('{')[0].trim();
    assert.ok((await event('group_join', US.jid)).startsWith(stem(en('greetings.welcomeDefault'))));
    assert.ok((await event('group_join', BR.jid)).startsWith(stem(pt('greetings.welcomeDefault'))));
    assert.ok((await event('group_leave', US.jid)).startsWith(stem(en('greetings.goodbyeDefault'))));
    assert.ok((await event('group_leave', BR.jid)).startsWith(stem(pt('greetings.goodbyeDefault'))));
});

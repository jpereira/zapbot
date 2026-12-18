/*
 * bot.admins.notify: the bot's notices that also go to the admins (bot.admins), in their private chat and in their
 * language: startup, denied, models, crash, login, web. What is about the owner's own life never goes to them.
 */

const bot = require('./helpers/bot');

const fs = require('fs');
const path = require('path');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const BR = { jid: '5521977776666@c.us', user: '5521977776666' };
const US = { jid: '12025550123@c.us', user: '12025550123' };
const OWN = () => `${process.env.PHONE_NUMBER}@c.us`;

const emit = async (event, ...args) => {
    for (const h of bot.client.listeners(event)) await h(...args);
};
const settle = async () => {
    for (let i = 0; i < 50; i++) await new Promise(setImmediate);
};
const to = (jid) => bot.client.sent.filter(s => s.chatId === jid).map(s => bot.text(s.content));

beforeEach(async () => {
    await bot.restart();
    await bot.setSetting('zapbot.lang', 'pt_BR');
    await bot.setSetting('zapbot.lang.byCountry', true);
    bot.createContact(BR.jid, 'Admin BR');
    bot.createContact(US.jid, 'Admin US');
    await bot.setSetting('bot.admins', [BR.user, US.user]);
    bot.client.sent.length = 0;
});

test('bot.admins.notify: every category by default; all, off and an unknown one', async () => {
    assert.deepEqual(bot.getSetting('bot.admins.notify'), ['startup', 'denied', 'models', 'crash', 'login', 'web']);
    await bot.reply('/set bot.admins.notify startup crash');
    assert.deepEqual(bot.getSetting('bot.admins.notify'), ['startup', 'crash']);
    await bot.reply('/set bot.admins.notify off');
    assert.deepEqual(bot.getSetting('bot.admins.notify'), []);
    await bot.reply('/set bot.admins.notify all');
    assert.deepEqual(bot.getSetting('bot.admins.notify'), ['startup', 'denied', 'models', 'crash', 'login', 'web']);
    const [reply] = await bot.reply('/set bot.admins.notify away');
    assert.match(reply, /away/);
    assert.deepEqual(bot.getSetting('bot.admins.notify'), ['startup', 'denied', 'models', 'crash', 'login', 'web']);
});

test('messageToAdmins: each admin in their language, only the categories on, never the subject of the notice', async () => {
    const { messageToAdmins } = bot.src('client');
    const { t } = bot.src('i18n');
    await messageToAdmins('models', () => t('adm.bot.andAdmins'));
    assert.deepEqual(to(BR.jid), [' e os admins']);
    assert.deepEqual(to(US.jid), [' and admins']);

    await bot.setSetting('bot.admins.notify', ['startup']);
    bot.client.sent.length = 0;
    await messageToAdmins('models', 'x');
    assert.equal(bot.client.sent.length, 0, 'a category off goes to nobody');

    await bot.setSetting('bot.admins.notify', ['login']);
    await messageToAdmins('login', 'y', { skip: [BR.user] });
    assert.deepEqual(bot.client.sent.map(s => s.chatId), [US.jid]);
});

test('startup: the admins get the notice in their language; off, only you', async () => {
    bot.state.ready = false;
    await emit('ready');
    await settle();
    assert.match(to(OWN())[0], /inicializado/);
    assert.match(to(BR.jid)[0], /inicializado/);
    assert.match(to(US.jid)[0], /started/);

    await bot.setSetting('bot.admins.notify', ['denied']);
    bot.client.sent.length = 0;
    await emit('ready');
    await settle();
    assert.equal(to(OWN()).length, 1);
    assert.deepEqual(to(BR.jid), []);
});

test('crash: the crash right before the boot is told once; an old one is not', async () => {
    const file = path.join(process.env.ZAPBOT_CACHE_DIR, 'last-crash.json');
    const crash = () => fs.writeFileSync(file, JSON.stringify({ signature: 'uncaughtException: boom', at: Date.now(), last: Date.now(), skipped: 0 }));
    const { crashBeforeBoot } = bot.src('process');
    try {
        crash();
        const first = crashBeforeBoot();
        assert.equal(first.signature, 'uncaughtException: boom');
        assert.equal(crashBeforeBoot(), null, 'told once');

        crash();
        fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), at: Date.now() - 60 * 60_000, last: Date.now() - 60 * 60_000 }));
        assert.equal(crashBeforeBoot(), null, 'an old crash is not told');
    } finally {
        fs.rmSync(file, { force: true });
    }
});

test('denied (debug mode): whoever tried a command without permission, to you and to the admins', async () => {
    const OTHER = { jid: '5521911111111@c.us', user: '5521911111111' };
    bot.createContact(OTHER.jid, 'Fulano');
    await bot.setSetting('bot.users', [OTHER.user]);
    await bot.setSetting('debug.enabled', true);
    bot.client.sent.length = 0;
    await bot.reply('/bot', { de: OTHER.jid, chat: OTHER.jid });
    await settle();
    assert.ok(to(OWN()).some(s => /\/bot/.test(s)), 'you are told');
    assert.ok(to(BR.jid).some(s => /\/bot/.test(s)), 'the admin is told');

    await bot.setSetting('bot.admins.notify', ['startup']);
    bot.client.sent.length = 0;
    await bot.reply('/bot', { de: OTHER.jid, chat: OTHER.jid });
    await settle();
    assert.deepEqual(to(BR.jid), []);
});

test('login: a new admin by password is told to the other admins, not to the new one', async () => {
    const NEW = { jid: '5521933334444@c.us', user: '5521933334444' };
    bot.createContact(NEW.jid, 'Novo');
    await bot.reply('/bot -passwd segredo123');
    bot.client.sent.length = 0;
    await bot.reply('/bot -login segredo123', { chat: NEW.jid, de: NEW.jid });
    await settle();
    assert.ok(to(BR.jid).some(s => /Novo admin por senha/.test(s)));
    assert.ok(to(US.jid).some(s => /New admin by password/.test(s)), 'in English');
    assert.ok(!to(NEW.jid).some(s => /Novo admin por senha/.test(s)));
});

test('/bot -status in your private chat (the list with the admins) shows what they get', async () => {
    const reply = (await bot.reply('/bot -status', { chat: bot.OWNER.jid })).join('\n');
    assert.match(reply, /📣 Os admins também recebem: startup, denied, models, crash, login, web/);
    await bot.setSetting('bot.admins.notify', []);
    assert.match((await bot.reply('/bot -status', { chat: bot.OWNER.jid })).join('\n'), /📣 Os admins também recebem: nenhum aviso/);
});

test('/bot -notify: an admin turns off their own, never above the owner; the owner changes everyone and sees who', async () => {
    const admin = { de: BR.jid, chat: BR.jid };
    let [reply] = await bot.reply('/bot -notify', admin);
    assert.match(reply, /Avisos do bot que você recebe:\* startup, denied, models, crash, login, web/);

    [reply] = await bot.reply('/bot -notify startup crash', admin);
    assert.match(reply, /você recebe:\* startup, crash/);
    assert.match(reply, /Desligados por você: denied, models, login, web/);
    assert.deepEqual(bot.getSetting('bot.admins.mute'), [`${BR.user}=denied,models,login,web`]);

    const { messageToAdmins } = bot.src('client');
    bot.client.sent.length = 0;
    await messageToAdmins('models', 'm');
    assert.deepEqual(bot.client.sent.map(s => s.chatId), [US.jid], 'the one who turned it off does not get it');

    // the owner turns crash off for everyone: the admin sees the owner does not send it
    [reply] = await bot.reply('/bot -notify startup models login', { chat: bot.OWNER.jid });
    assert.deepEqual(bot.getSetting('bot.admins.notify'), ['startup', 'models', 'login']);
    assert.match(reply, /os admins recebem:\* startup, models, login/);
    assert.match(reply, /🔕 .*Admin BR.*: desligou denied, models, login, web/);
    [reply] = await bot.reply('/bot -notify', admin);
    assert.match(reply, /você recebe:\* startup\n/);
    assert.match(reply, /O dono não manda: denied, crash/);

    // the list of users shows what the admin turned off
    assert.match((await bot.reply('/bot -lu', { chat: bot.OWNER.jid })).join('\n'), /Admin BR.*\n 🔕 denied, models, login, web/);

    [reply] = await bot.reply('/bot -notify off', admin);
    assert.match(reply, /você recebe:\* nenhum/);
    await bot.reply('/bot -notify on', admin);
    assert.deepEqual(bot.getSetting('bot.admins.mute'), []);
    assert.match((await bot.reply('/bot -notify away', admin))[0], /Aviso desconhecido: away/);
});

test('startup with an admin who turned it off but kept crash: only the others get the startup', async () => {
    await bot.setSetting('bot.admins.mute', [`${US.user}=startup`]);
    bot.state.ready = false;
    await emit('ready');
    await settle();
    assert.match(to(BR.jid)[0], /inicializado/);
    assert.deepEqual(to(US.jid), []);
});

test('web: the notices of the web interface (a right login too) go to you and to each admin, in their language', async () => {
    const { notifyWeb, reset } = bot.src('web/alert');
    const vars = { address: '203.0.113.7', login: 'admin', agent: 'Firefox' };
    reset();
    await notifyWeb('access', vars);
    await notifyWeb('login', vars);
    assert.deepEqual([to(OWN()).length, to(BR.jid).length, to(US.jid).length], [2, 2, 2]);
    assert.match(to(BR.jid)[0], /alguém abriu a página de login a partir de 203\.0\.113\.7/);
    assert.match(to(BR.jid)[1], /login de \*admin\* a partir de 203\.0\.113\.7\.\n🖥️ Firefox$/);
    assert.match(to(US.jid)[1], /login of \*admin\* from 203\.0\.113\.7/);

    // turned off by one admin; then only in the log
    await bot.setSetting('bot.admins.mute', [`${BR.user}=web`]);
    bot.client.sent.length = 0;
    await notifyWeb('login', vars);
    assert.deepEqual([to(OWN()).length, to(BR.jid).length, to(US.jid).length], [1, 0, 1]);
    await bot.setSetting('zapbot.web.alertsLogOnly', true);
    bot.client.sent.length = 0;
    await notifyWeb('login', vars);
    assert.equal(bot.client.sent.length, 0);
});

test('web: a login on the page tells who, from where and the browser', async () => {
    const { createServer, resetWeb } = bot.src('web/server');
    resetWeb();
    await bot.setSetting('zapbot.web.login', 'jorge.admin');
    await bot.setSetting('zapbot.web.password', 'uma-senha-bem-longa');
    const server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try {
        const r = await fetch(`http://127.0.0.1:${server.address().port}/api/login`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'TestBrowser' },
            body: JSON.stringify({ login: 'jorge.admin', password: 'uma-senha-bem-longa' })
        });
        assert.equal(r.status, 200);
        await settle();
        for (const jid of [OWN(), BR.jid]) assert.ok(to(jid).some(s => /login de \*jorge\.admin\*.*\n🖥️ TestBrowser/.test(s)), jid);
    } finally {
        await new Promise(r => server.close(r));
    }
});

test('every category is saved as "all": a new one comes on by itself; the old full list becomes all once', async () => {
    const { loadSettings } = bot.src('settings');
    const ALL = ['startup', 'denied', 'models', 'crash', 'login', 'web'];
    const OLD = JSON.stringify(ALL.slice(0, 5));
    const saved = async () => (await bot.dbGet("SELECT value FROM settings WHERE key = 'bot.admins.notify'")).value;
    const boot = async (value) => {
        await bot.dbRun("UPDATE settings SET value = ? WHERE key = 'bot.admins.notify'", [value]);
        await loadSettings();
        return bot.getSetting('bot.admins.notify');
    };
    await bot.setSetting('bot.admins.notify', ALL);
    assert.equal(await saved(), '["all"]');
    assert.deepEqual(await boot('["all"]'), ALL);

    await bot.dbRun("DELETE FROM migrations_done WHERE name = 'admin-notices-all'");
    assert.deepEqual(await boot(OLD), ALL, 'the default of before');
    assert.deepEqual(await boot(OLD), ALL.slice(0, 5), 'after that, web turned off by hand stays off');
    await bot.dbRun("DELETE FROM migrations_done WHERE name = 'admin-notices-all'");
    assert.deepEqual(await boot('["startup"]'), ['startup'], 'a choice is not touched');
});

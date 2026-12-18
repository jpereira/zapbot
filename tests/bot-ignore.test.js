/*
 * /bot +i|-i (bot.ignore): a group, a chat or a person whose commands get no answer; in the chat, the owner's neither
 * (two bots in one chat: no ping-pong), but /bot +i and -i.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

beforeEach(() => bot.restart());

test('a group ignored: nobody gets an answer there (not even "unknown"), you neither; /bot -i undoes it', async () => {
    assert.match((await bot.reply('/bot +i'))[0], /não escuto os comandos de/);
    assert.deepEqual(bot.getSetting('bot.ignore'), [bot.GROUP]);
    assert.deepEqual(await bot.reply('/ping', { de: bot.OTHER.jid }), []);
    assert.deepEqual(await bot.reply('/naoexiste', { de: bot.OTHER.jid }), []);
    assert.deepEqual(await bot.reply('/ping'), [], 'the owner neither: the other bot answers');
    assert.deepEqual(await bot.reply('/help'), []);
    assert.match((await bot.reply('/bot +i list'))[0], /Ignorados/);
    assert.match((await bot.reply('/bot -i'))[0], /Volto a escutar/);
    assert.ok((await bot.reply('/ping', { de: bot.OTHER.jid })).length);
    assert.ok((await bot.reply('/ping')).length);
});

test('a person ignored in any chat; a bad value refused', async () => {
    assert.match((await bot.reply(`/bot +i +${bot.OTHER.user}`))[0], /não escuto/);
    assert.deepEqual(bot.getSetting('bot.ignore'), [bot.OTHER.user]);
    assert.deepEqual(await bot.reply('/ping', { de: bot.OTHER.jid }), []);
    assert.match((await bot.reply('/bot -i +123'))[0], /não é um grupo|não está ignorado/);
    await assert.rejects(bot.setSetting('bot.ignore', ['xyz']));
});

test('by name, from another chat: /bot +i /Group name/ and /Person/; -i by name too', async () => {
    bot.createGroup('120363000000000077@g.us', 'ZapBot Grupo Dev', [bot.OWNER.jid]);
    const [r] = await bot.reply('/bot +i /ZapBot Grupo Dev/', { chat: bot.OWNER.jid });
    assert.match(r, /não escuto os comandos de 👥 ZapBot Grupo Dev/);
    assert.deepEqual(bot.getSetting('bot.ignore'), ['120363000000000077@g.us']);
    assert.match((await bot.reply('/bot +i /Fulano/', { chat: bot.OWNER.jid }))[0], /não escuto os comandos de 👤 \+5521911111111/);
    assert.match((await bot.reply('/bot -i ZapBot Grupo Dev', { chat: bot.OWNER.jid }))[0], /Volto a escutar 👥 ZapBot Grupo Dev/);
    assert.deepEqual(bot.getSetting('bot.ignore'), [bot.OTHER.user]);
});

test('a private chat with another bot: +i there; your /help gets no answer from this instance, only -i passes', async () => {
    const chat = bot.OTHER.jid;
    assert.match((await bot.reply('/bot +i', { chat }))[0], /não escuto os comandos de/);
    assert.deepEqual(bot.getSetting('bot.ignore'), [chat]);
    assert.deepEqual(await bot.reply('/help', { chat }), []);
    assert.deepEqual(await bot.reply('/ping', { chat, de: bot.OTHER.jid }), []);
    // elsewhere, you are answered
    assert.ok((await bot.reply('/ping')).length);
    assert.match((await bot.reply('/bot -i', { chat }))[0], /Volto a escutar/);
    assert.ok((await bot.reply('/ping', { chat })).length);
});

test('a person ignored by number: their commands anywhere, and yours in the private chat with them', async () => {
    await bot.reply(`/bot +i +${bot.OTHER.user}`);
    assert.deepEqual(await bot.reply('/ping', { chat: bot.OTHER.jid }), []);
    assert.ok((await bot.reply('/ping')).length, 'yours in a group still pass');
});

test('!/command: yours always run, even in an ignored chat; from someone else it is not a command', async () => {
    await bot.reply('/bot +i');
    assert.deepEqual(await bot.reply('/ping'), []);
    assert.ok((await bot.reply('!/ping')).length, 'forced');
    assert.deepEqual(await bot.reply('!/ping', { de: bot.OTHER.jid }), []);
    await bot.reply('/bot -i');
    assert.deepEqual(await bot.reply('!/ping', { de: bot.OTHER.jid }), [], 'not a command for the others');
    assert.ok((await bot.reply('!/ping')).length, 'and yours anywhere');
});

test('!/command of an admin (bot.admins) in an ignored chat is ignored: only the owner forces', async () => {
    await bot.reply('/bot +i');
    await bot.setSetting('bot.admins', [bot.OTHER.user]);
    assert.deepEqual(await bot.reply('!/ping', { de: bot.OTHER.jid }), [], 'admin: ignored');
    assert.ok((await bot.reply('!/ping')).length, 'owner: runs');
    await bot.setSetting('bot.admins', []);
});

test('@bot /command: addressed to this bot it runs, even in an ignored chat; to another bot, not here', async () => {
    const me = { text: `@${bot.OWNER.user} /ping`, mentions: [bot.OWNER.jid] };
    const other = { text: `@${bot.OTHER.user} /ping`, mentions: [bot.OTHER.jid] };
    assert.ok((await bot.reply(me.text, { de: bot.OTHER.jid, mentions: me.mentions })).length);
    assert.deepEqual(await bot.reply(other.text, { mentions: other.mentions }), []);
    await bot.reply('/bot +i');
    assert.deepEqual(await bot.reply('/ping', { de: bot.OTHER.jid }), []);
    assert.ok((await bot.reply(me.text, { de: bot.OTHER.jid, mentions: me.mentions })).length, 'addressed');
    assert.ok((await bot.reply(me.text, { mentions: me.mentions })).length, 'yours too');
    // without the ids (only the @digits typed)
    assert.ok((await bot.reply(me.text, { de: bot.OTHER.jid })).length);
    await bot.reply('/bot -i');
    // a person ignored stays ignored, even mentioning
    await bot.reply(`/bot +i +${bot.OTHER.user}`);
    assert.deepEqual(await bot.reply(me.text, { de: bot.OTHER.jid, mentions: me.mentions }), []);
});

test('+i $me (yourself): your commands here, so this chat; in your own chat, refused', async () => {
    for (const me of ['$me', '@ME']) {
        assert.match((await bot.reply(`!/bot +i ${me}`))[0], /não escuto os comandos de/);
        assert.deepEqual(bot.getSetting('bot.ignore'), [bot.GROUP]);
        assert.deepEqual(await bot.reply('/sticker -h'), []);
        await bot.reply('!/bot -i');
    }
    assert.match((await bot.reply('/bot +i $me', { chat: bot.OWNER.jid }))[0], /seu próprio chat/);
    assert.deepEqual(bot.getSetting('bot.ignore'), []);
});

test('a bot.users admin undoes it in the chat ignored with them (no dead lock)', async () => {
    await bot.setSetting('bot.admins', [bot.OTHER.user]);
    const chat = bot.OTHER.jid, de = bot.OTHER.jid;
    assert.match((await bot.reply('/bot +i -y', { chat, de }))[0], /não escuto os comandos de/);
    assert.deepEqual(await bot.reply('/ping', { chat, de }), []);
    assert.match((await bot.reply('/bot -i', { chat, de }))[0], /Volto a escutar/);
    assert.ok((await bot.reply('/ping', { chat, de })).length);
});

test('an admin ignoring their private chat with the bot: asked first (sim confirms)', async () => {
    await bot.setSetting('bot.admins', [bot.OTHER.user]);
    const chat = bot.OTHER.jid, de = bot.OTHER.jid;
    const since = bot.client.sent.length;
    const asked = bot.execute('/bot +i', { chat, de });
    for (let i = 0; i < 1000 && !bot.client.sent.slice(since).some(e => /seu privado comigo/.test(e.content)); i++) await new Promise(setImmediate);
    assert.deepEqual(bot.getSetting('bot.ignore'), [], 'before the yes, nothing');
    await bot.execute('sim', { chat, de });
    await asked;
    assert.deepEqual(bot.getSetting('bot.ignore'), [chat]);
});

test('/bot +i 2h: for a while; the list shows until when; then it no longer counts', async () => {
    const r = (await bot.reply('/bot +i 2h'))[0];
    assert.match(r, /não escuto os comandos de.*Até /s);
    const [entry] = bot.getSetting('bot.ignore');
    assert.match(entry, new RegExp(`^${bot.GROUP}~\\d+$`));
    assert.deepEqual(await bot.reply('/ping', { de: bot.OTHER.jid }), []);
    assert.match((await bot.reply('!/bot +i list'))[0], /Até /);
    // expired
    await bot.setSetting('bot.ignore', [`${bot.GROUP}~${Date.now() - 1000}`]);
    assert.ok((await bot.reply('/ping', { de: bot.OTHER.jid })).length);
});

test('-i with nobody in the private chat of an ignored person: the number goes (before: "not ignored")', async () => {
    await bot.setSetting('bot.admins', [bot.OTHER.user]);
    await bot.setSetting('bot.ignore', [bot.OTHER.user]);
    assert.deepEqual(await bot.reply('/help', { chat: bot.OTHER.jid, de: bot.OTHER.jid }), [], 'ignored: nothing');
    assert.match((await bot.reply('/bot -i', { chat: bot.OTHER.jid, de: bot.OTHER.jid }))[0], /Volto a escutar/);
    assert.deepEqual(bot.getSetting('bot.ignore'), []);
    assert.ok((await bot.reply('/ping', { chat: bot.OTHER.jid, de: bot.OTHER.jid })).length);
});

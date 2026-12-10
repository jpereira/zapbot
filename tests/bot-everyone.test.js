/*
 * /bot +u all (or any): everyone uses the common commands; -u all: only the owner and the admins again. With users
 * on the list, a Yes/No first (all replaces them, with their +cmd and +limit).
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

// (the tests start with everyone allowed: here, nobody)
beforeEach(async () => {
    await bot.restart();
    await bot.setSetting('bot.users', []);
});

test('+u all / -u all: everyone, then nobody; again says so', async () => {
    assert.deepEqual(await bot.reply('/ping', { de: bot.OTHER.jid }), [], 'nobody yet');
    assert.match((await bot.reply('/bot +u all'))[0], /Pronto: \*todos\* usam os comandos comuns/);
    assert.deepEqual(bot.getSetting('bot.users'), ['all']);
    assert.ok((await bot.reply('/ping', { de: bot.OTHER.jid })).length, 'anyone now');
    assert.match((await bot.reply('/bot +u any'))[0], /Todos já usam os comandos comuns/);
    assert.match((await bot.reply('/bot -u any'))[0], /só você e os admins usam os comandos/);
    assert.deepEqual(bot.getSetting('bot.users'), []);
    assert.match((await bot.reply('/bot -u all'))[0], /não estão liberados para todos/);
});

test('+u all with users on the list: asked first (sim replaces them); -y skips the question', async () => {
    await bot.setSetting('bot.users', [bot.OTHER.user]);
    const since = bot.client.sent.length;
    const asked = bot.execute('/bot +u all');
    for (let i = 0; i < 1000 && !bot.client.sent.slice(since).some(e => /substitui a lista de 1 usuário/.test(e.content)); i++) await new Promise(setImmediate);
    assert.deepEqual(bot.getSetting('bot.users'), [bot.OTHER.user], 'before the yes, nothing');
    await bot.execute('sim');
    await asked;
    assert.deepEqual(bot.getSetting('bot.users'), ['all']);

    await bot.setSetting('bot.users', [bot.OTHER.user]);
    assert.match((await bot.reply('/bot +u all -y'))[0], /Pronto: \*todos\*/);
    assert.deepEqual(bot.getSetting('bot.users'), ['all']);
});

test('an extra admin opens it to everyone too', async () => {
    await bot.setSetting('bot.admins', [bot.OTHER.user]);
    assert.match((await bot.reply('/bot +u all', { de: bot.OTHER.jid }))[0], /Pronto: \*todos\*/);
    assert.deepEqual(bot.getSetting('bot.users'), ['all']);
});

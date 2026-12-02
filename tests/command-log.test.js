/*
 * The log of the commands (src/commandLog.js): each outcome of the router recorded (ran, failed, denied, ignored,
 * invalid, help), with who, where and the time, and the report of the web (Health → Commands) with its statistics.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');
const { OTHERAlt } = bot;

let server;
let base;
before(async () => {
    server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(r => server.close(r)));
beforeEach(async () => {
    await bot.restart();
    resetWeb();
});

const rows = () => bot.dbAll('SELECT cmd, text, status, reason, ms, is_group AS isGroup, from_me AS fromMe, sender_name AS senderName FROM command_log ORDER BY id');

test('each outcome is recorded: ran (with its time), failed, help, invalid option, denied, outside bot.users', async () => {
    await bot.replyAlt('/ping');
    await bot.replyAlt('/sound -show nada');
    await bot.replyAlt('/ping -h');
    await bot.setSetting('bot.users', [OTHERAlt.user]);
    await bot.replyAlt('/backup', { de: OTHERAlt.jid });
    await bot.setSetting('bot.users', []);
    await bot.replyAlt('/ping', { de: OTHERAlt.jid });

    const log = await rows();
    assert.deepEqual(log.map(r => [r.cmd, r.status]), [['/ping', 'ok'], ['/sound', 'error'], ['/ping', 'help'], ['/backup', 'denied'], ['/ping', 'ignored']]);
    assert.ok(log[0].ms >= 0, 'the time of a run');
    assert.equal(log[0].isGroup, 1);
    assert.equal(log[0].fromMe, 1);
    assert.match(log[1].reason, /Nenhum som "nada"/, 'the error reply is the reason');
    assert.equal(log[3].senderName, 'Fulano');
});

test('a secret never goes to the log', async () => {
    await bot.replyAlt('/bot -login segredo123', { de: OTHERAlt.jid, chat: OTHERAlt.jid });
    await bot.replyAlt('/set zapbot.web.password outra-senha-bem-longa');
    const texts = (await rows()).map(r => r.text).join('\n');
    assert.doesNotMatch(texts, /segredo123|outra-senha-bem-longa/);
});

test('the report of the web: the rows, the filters and the statistics', async () => {
    await bot.setSetting('zapbot.web.login', 'jorge.admin');
    await bot.setSetting('zapbot.web.password', 'uma-senha-bem-longa');
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'jorge.admin', password: 'uma-senha-bem-longa' }) });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
    await bot.replyAlt('/ping');
    await bot.replyAlt('/ping');
    await bot.replyAlt('/sound -show nada');
    const get = async (query = '') => (await fetch(`${base}/api/commands?from=0${query}`, { headers: { cookie } })).json();

    const all = await get();
    assert.equal(all.total, 3);
    assert.deepEqual(all.stats.byCmd.map(c => [c.cmd, c.n, c.ok, c.errors]), [['/ping', 2, 2, 0], ['/sound', 1, 0, 1]]);
    assert.deepEqual(Object.fromEntries(all.stats.byStatus.map(s => [s.status, s.n])), { ok: 2, error: 1 });
    assert.equal(all.stats.byHour.reduce((a, b) => a + b, 0), 3);
    assert.deepEqual(all.commands, ['/ping', '/sound']);
    assert.equal((await get('&status=error')).total, 1);
    assert.equal((await get('&cmd=%2Fping')).total, 2);
    assert.equal((await get('&q=nada')).total, 1);
    assert.equal((await fetch(`${base}/api/commands`)).status, 401);
});

test('clearing from the web (a preview counts; the filter, older than N days, everything) and the rotation (0: forever)', async () => {
    const { cleanCommandLog, clearCommandLog, logCommand } = bot.src('commandLog');
    const DAY = 86_400_000;
    for (const [days, cmd, status] of [[100, '/ping', 'ok'], [40, '/ping', 'error'], [10, '/gpt', 'ok'], [0, '/gpt', 'denied']]) {
        await logCommand({ at: Date.now() - days * DAY, cmd, text: cmd, status });
    }
    const count = async () => (await bot.dbGet('SELECT COUNT(*) AS n FROM command_log')).n;

    await bot.setSetting('commandLog.days', 0);
    await cleanCommandLog();
    assert.equal(await count(), 4, '0 keeps it forever');
    await bot.setSetting('commandLog.days', 90);
    await cleanCommandLog();
    assert.equal(await count(), 3, 'the daily cleanup takes what is older than commandLog.days');

    assert.deepEqual(await clearCommandLog({ filter: { from: 0, cmd: '/gpt', status: 'denied' }, preview: true }), { ok: true, removed: 1 });
    assert.equal(await count(), 3, 'a preview only counts');
    assert.equal((await clearCommandLog({ filter: { from: 0, cmd: '/gpt', status: 'denied' } })).removed, 1);
    assert.equal((await clearCommandLog({ olderThanDays: 30 })).removed, 1);
    assert.equal((await clearCommandLog({ all: true })).removed, 1);
    assert.equal(await count(), 0);
    assert.equal((await clearCommandLog({})).ok, false, 'nothing said: nothing deleted');
});

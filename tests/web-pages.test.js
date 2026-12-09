/*
 * Pieces of the web pages: the vocabulary of the syntax highlight (/api/syntax) and deleting many notes at once.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';

let server;
let base;
let cookie;
before(async () => {
    server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(r => server.close(r)));
beforeEach(async () => {
    await bot.restart();
    resetWeb();
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const json = async (route) => (await fetch(base + route, { headers: { cookie } })).json();
const manage = async (body) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};

test('the syntax vocabulary: every command with its options (and -help), the aliases and the /alias shortcuts', async () => {
    await bot.dbRun("INSERT INTO command_aliases (name, command) VALUES ('/dolar', '/stocks USD')");
    const v = await json('/api/syntax');
    assert.ok(v.commands['/notes'].opts.includes('list') && v.commands['/notes'].opts.includes('l') && v.commands['/notes'].opts.includes('help'));
    assert.ok(v.commands['/sticker'], 'the commands are all there');
    assert.ok(Object.values(v.aliases).every(cmd => v.commands[cmd]), 'every alias points to a command');
    assert.deepEqual(v.commands['/dolar'], { opts: [], shortcut: true, anyOption: true });
    assert.equal((await fetch(`${base}/api/syntax`)).status, 401);
});

test('notes: many deleted at once; one not found refuses the whole lot', async () => {
    for (const text of ['comprar leite', 'pagar conta', 'ligar pro João']) await bot.reply(`/notes #casa ${text}`);
    const ids = (await bot.dbAll('SELECT id FROM notes ORDER BY id')).map(n => n.id);
    assert.equal(ids.length, 3);

    let r = await manage({ section: 'note', op: 'deleteMany', ids: ids.slice(0, 2) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.deleted, 2);
    assert.deepEqual((await bot.dbAll('SELECT id FROM notes')).map(n => n.id), ids.slice(2));

    r = await manage({ section: 'note', op: 'deleteMany', ids: [ids[2], 99999] });
    assert.equal(r.status, 400, 'one not found: none deleted');
    assert.equal((await bot.dbAll('SELECT id FROM notes')).length, 1);
    assert.equal((await manage({ section: 'note', op: 'deleteMany', ids: [] })).status, 400);
});

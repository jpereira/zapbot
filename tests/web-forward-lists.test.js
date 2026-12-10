/*
 * Message Forwarding in the web (src/web/forwardLists.js): the /forward #lists (new, edit, rename, duplicate, delete,
 * with the rules of -add) and the Sent history that /forward writes (table forward_sends).
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const { OWNER, OTHER } = bot;
const CICLANO = { id: '5521922222222@c.us', name: 'Ciclano' };
const GROUP_X = { id: '120363000000000077@g.us', name: 'Família', group: true };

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
    bot.createContact(CICLANO.id, CICLANO.name);
    await bot.setSetting('forward.delayMs', 0);
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const get = async (path) => (await fetch(`${base}${path}`, { headers: { cookie } })).json();
const manage = async (op, body) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'forwardList', op, ...body }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};

test('a list made in the web: members by kind, the description; only logged in', async () => {
    assert.equal((await fetch(`${base}/api/forward-lists`)).status, 401);
    assert.deepEqual((await get('/api/forward-lists')).lists, []);
    const r = await manage('save', { name: '#Amigos', description: 'os de sempre', members: [GROUP_X, { email: 'A@B.com' }, CICLANO, CICLANO, { id: 'bad' }] });
    assert.deepEqual(r.body, { ok: true, name: 'amigos' });
    const [list] = (await get('/api/forward-lists')).lists;
    assert.equal(list.name, 'amigos');
    assert.equal(list.description, 'os de sempre');
    assert.deepEqual(list.members.map(m => m.email ?? m.id), [CICLANO.id, GROUP_X.id, 'a@b.com'], 'people, groups, emails; no repeats; the bad one out');
    assert.equal(list.members[1].group, true);
});

test('edit renames and changes the members; duplicate keeps the original; delete', async () => {
    await manage('save', { name: 'amigos', members: [CICLANO] });
    let r = await manage('save', { original: 'amigos', name: 'turma', description: 'nova', members: [CICLANO, GROUP_X] });
    assert.equal(r.body.ok, true);
    await manage('save', { name: 'turma-copia', members: [CICLANO, GROUP_X] });
    let names = (await get('/api/forward-lists')).lists.map(l => [l.name, l.members.length, l.description]);
    assert.deepEqual(names, [['turma', 2, 'nova'], ['turma-copia', 2, '']]);
    r = await manage('delete', { name: 'turma' });
    assert.equal(r.status, 200);
    names = (await get('/api/forward-lists')).lists.map(l => l.name);
    assert.deepEqual(names, ['turma-copia']);
});

test('refused as /forward -add would: the name, empty, repeated name, too many, gone', async () => {
    await manage('save', { name: 'a', members: [CICLANO] });
    await manage('save', { name: 'b', members: [CICLANO] });
    const error = async (op, body) => { const r = await manage(op, body); assert.equal(r.status, 400); return r.body.error; };
    assert.equal(await error('save', { name: 'com espaço', members: [CICLANO] }), 'name');
    assert.equal(await error('save', { name: 'c', members: [] }), 'empty');
    assert.equal(await error('save', { name: 'b', members: [CICLANO] }), 'exists');
    assert.equal(await error('save', { original: 'a', name: 'b', members: [CICLANO] }), 'exists');
    await bot.setSetting('forward.maxRecipients', 1);
    assert.equal(await error('save', { name: 'c', members: [CICLANO, GROUP_X] }), 'tooMany');
    assert.equal(await error('delete', { name: 'nada' }), 'notFound');
});

test('Sent: each destination of a /forward, with who, where from, the #list and the text; filters', async () => {
    await bot.execute('/forward -add #amigos /Fulano/ /Ciclano/');
    const quoted = bot.createMessage({ text: 'Reunião às 10h', de: CICLANO.id });
    await bot.execute('/forward #amigos', { quoted, chat: OWNER.jid });
    await bot.execute('/forward /Ciclano/ Bom dia', { chat: OWNER.jid });

    let sent = await get('/api/forward-lists/sent');
    assert.equal(sent.total, 3);
    const [last, ...rest] = sent.rows;
    assert.equal(last.destName, 'Ciclano');
    assert.equal(last.preview, 'Bom dia');
    assert.equal(last.lists, null);
    assert.deepEqual(rest.map(r => [r.destName, r.lists, r.error]).sort(), [['Ciclano', '#amigos', null], ['Fulano', '#amigos', null]]);
    assert.match(rest[0].preview, /Reunião às 10h/);
    assert.deepEqual(sent.lists, ['amigos']);

    sent = await get('/api/forward-lists/sent?list=amigos');
    assert.equal(sent.total, 2);
    sent = await get(`/api/forward-lists/sent?dest=${encodeURIComponent(OTHER.jid)}`);
    assert.equal(sent.total, 1);
    sent = await get('/api/forward-lists/sent?status=failed');
    assert.equal(sent.total, 0);
    sent = await get('/api/forward-lists/sent?q=Bom');
    assert.equal(sent.total, 1);
});

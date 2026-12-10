/*
 * The tools of the Settings tabs (src/web/settingsTools.js) and the page that draws them (settings.js).
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');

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

const tool = async (op, body = {}) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'tool', op, ...body }) });
    return { status: r.status, body: await r.json() };
};

test('the page: settings.js after crypto.js; the settings carry their options and ranges', async () => {
    const html = await (await fetch(`${base}/`)).text();
    assert.ok(html.indexOf('/crypto.js') < html.indexOf('/settings.js'));
    assert.match(await (await fetch(`${base}/settings.js`)).text(), /function settingsExtraTab\(tab, sections, bar, data, again\)/);
    const data = await (await fetch(`${base}/api/lists/settings`, { headers: { cookie } })).json();
    const section = data.sections[0];
    const meta = (key) => section.values[section.ids.indexOf(key)];
    assert.deepEqual(meta('tts.engine').options, ['local', 'gpt']);
    assert.equal(meta('tts.pitch').min, -12);
});

test('flows.direct is a list of people: the picker (no groups), and the address book names of the phones saved', async () => {
    const data = await (await fetch(`${base}/api/lists/settings`, { headers: { cookie } })).json();
    const section = data.sections[0];
    assert.equal(section.values[section.ids.indexOf('flows.direct')].people, true);
    assert.equal(section.values[section.ids.indexOf('tts.engine')].people, undefined);
    bot.createContact('5521977776666@c.us', 'Fornecedor');
    const r = await (await fetch(`${base}/api/contacts/names?phones=5521977776666,+55 21 90000-0000,12`, { headers: { cookie } })).json();
    assert.deepEqual(r.names, { 5521977776666: 'Fornecedor', 5521900000000: null });
    assert.match(await (await fetch(`${base}/app.js`)).text(), /else if \(meta\.people\) control = phonesPicker\(meta\.value, save\);/);
});

test('rpc: each RPC/API asked once, ok with what it answered or the error; a key not set is not asked', async (t) => {
    t.mock.method(axios, 'post', async (url, body) => {
        if (url.includes('base.org')) throw Object.assign(new Error('down'), { response: { status: 503 } });
        if (body.method === 'eth_blockNumber') return { data: { result: '0x10' } };
        if (body.method === 'getSlot') return { data: { result: 42 } };
        return { data: { data: { __typename: 'Query' } } };
    });
    t.mock.method(axios, 'get', async () => ({ data: { ledger_version: '7' } }));
    const { status, body } = await tool('rpc');
    assert.equal(status, 200);
    const by = Object.fromEntries(body.results.map(r => [r.name, r]));
    assert.equal(by.Ethereum.ok, true);
    assert.equal(by.Ethereum.detail, 'block 16');
    assert.equal(by.Base.ok, false);
    assert.equal(by.Base.error, 'HTTP 503');
    assert.equal(by.Solana.detail, 'slot 42');
    assert.equal(by.Aptos.detail, 'ledger 7');
    assert.equal(by['Morpho API'].ok, true);
    assert.equal(by.Etherscan.ok, null, 'no key: not asked');
});

test('data: the retentions counted with the days asked (nothing removed); the backups', async () => {
    const { status, body } = await tool('data', { days: { 'cache.editedRetentionDays': 0 } });
    assert.equal(status, 200);
    const edited = body.retention.find(r => r.key === 'cache.editedRetentionDays');
    assert.equal(edited.days, 0);
    assert.ok(edited.rows <= edited.total);
    assert.equal(body.retention.find(r => r.key === 'cache.messageRetentionDays').days, bot.getSetting('cache.messageRetentionDays'));
    assert.equal(typeof body.backups.count, 'number');
});

test('api: the curl and the MCP config with the key masked; a new key saved and shown once', async () => {
    let { body } = await tool('api');
    assert.equal(body.hasKey, false);
    assert.match(body.mcpConfig, /"url": "http:\/\/127\.0\.0\.1:\d+\/mcp"/);
    const made = await tool('apiKey');
    assert.equal(made.body.key, bot.getSetting('zapbot.api.key'));
    assert.ok(made.body.key.length >= 20);
    ({ body } = await tool('api'));
    assert.equal(body.hasKey, true);
    assert.ok(!body.curl.join(' ').includes(made.body.key), 'masked');
    assert.match(body.curl[0], new RegExp(`Bearer ${made.body.key.slice(0, 4)}…${made.body.key.slice(-4)}`));
});

test('debug: a /regex/ against the last messages; a wrong one refused', async () => {
    const ok = await tool('debug', { filter: '/x/' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.matched <= ok.body.total);
    assert.equal((await tool('debug', { filter: 'sem barras' })).status, 400);
});

test('ai, tts and stt: no key said; no text refused; no audio refused', async () => {
    const ai = await tool('ai');
    assert.equal(ai.body.key, false);
    assert.equal((await tool('tts', { text: '' })).status, 400);
    const r = await fetch(`${base}/api/settings/stt`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ audio: '' }) });
    assert.equal(r.status, 400);
    assert.equal((await fetch(`${base}/api/settings/stt`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
});

/*
 * 🏖️ Away in the web (src/web/away.js): the /away period from the form, the inbox with every message that arrived,
 * the end with the confirmation, a digest now, seen.
 */
const bot = require('./helpers/bot');
const away = require('../src/away');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const { GROUP, OTHER } = bot;
const CICLANO = { id: '5521922222222@c.us', name: 'Ciclano' };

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
    await bot.dbRun('DELETE FROM away_log');
    await bot.dbRun('DELETE FROM away_periods');
    away.reset();
    bot.createContact(CICLANO.id, CICLANO.name);
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const get = async (path) => (await fetch(`${base}${path}`, { headers: { cookie } })).json();
const manage = async (op, body = {}) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'away', op, ...body }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise(setImmediate); };
const FORM = { text: 'Fora, {name}. Volto {return}.', every: 60, forwardOnly: ['private', 'mentions'], digest: 'end', skip: [], groups: [], forward: [] };

test('the form makes the away; the inbox has every message, answered or not; end needs the Yes', async () => {
    assert.equal((await fetch(`${base}/api/away`)).status, 401);
    assert.equal((await get('/api/away')).current, null);

    const end = Date.now() + 3 * 86_400_000;
    assert.equal((await manage('save', { ...FORM, end, text: '' })).body.error, 'text');
    assert.equal((await manage('save', { ...FORM, end: Date.now() - 1000 })).body.error, 'endPast');
    const saved = await manage('save', { ...FORM, end, skip: [{ id: CICLANO.id, name: 'Ciclano' }] });
    assert.equal(saved.status, 200);

    const data = await get('/api/away');
    assert.equal(data.current.state, 'on');
    assert.match(data.current.preview, /^Fora, Ana\. Volto dia \d\d\/\d\d \(em 3 dias\)\.$/);
    assert.deepEqual(data.current.config.skip.map(s => s.id), [CICLANO.id]);
    assert.equal(data.current.config.every, 60);

    await bot.reply('oi', { chat: OTHER.jid, de: OTHER.jid });
    await bot.reply('oi 2', { chat: OTHER.jid, de: OTHER.jid });
    await bot.reply('oi do skip', { chat: CICLANO.id, de: CICLANO.id });
    await bot.reply('grupo', { chat: GROUP, de: OTHER.jid });
    await settle();

    const inbox = await get('/api/away/inbox');
    const byChat = Object.fromEntries(inbox.chats.map(c => [c.chat, c]));
    assert.deepEqual(byChat[OTHER.jid].messages.map(m => [m.text, m.action]), [['oi 2', 'silenced'], ['oi', 'replied']]);
    assert.equal(byChat[CICLANO.id].messages[0].reason, 'skip');
    assert.equal(byChat[GROUP].messages[0].reason, 'noMention');
    assert.equal((await get('/api/away/inbox?kind=private')).chats.length, 2);
    assert.equal((await get('/api/away/inbox?q=skip')).chats.length, 1);

    assert.equal((await manage('seen', { chat: OTHER.jid })).body.n, 2);
    assert.equal((await get('/api/away/inbox')).chats.find(c => c.chat === OTHER.jid).unseen, 0);

    // the current one edited by its id; a digest now goes by email (no SMTP here: the error says so)
    assert.equal((await manage('save', { ...FORM, id: data.current.id, end, text: 'Novo texto' })).status, 200);
    assert.equal((await get('/api/away')).current.text, 'Novo texto');
    assert.equal((await manage('digest')).body.error, 'smtp');

    assert.equal((await manage('stop')).body.error, 'confirm', 'without the Yes of the question');
    assert.equal((await manage('stop', { confirm: true })).status, 200);
    const after = await get('/api/away');
    assert.equal(after.current, null);
    assert.equal(after.history[0].total, 4);
    assert.equal((await get('/api/away/inbox')).chats.length, 3, 'the last period is still there to read');
});

test('a repetition from the form: weekdays 19:00 → 08:00', async () => {
    const r = await manage('save', { ...FORM, repeat: { days: [1, 2, 3, 4, 5], from: '19:00', to: '08:00' } });
    assert.equal(r.status, 200);
    const { current } = await get('/api/away');
    assert.deepEqual(current.config.repeat, { days: [1, 2, 3, 4, 5], from: '19:00', to: '08:00' });
    assert.equal((await manage('save', { ...FORM, repeat: { days: [1], from: '19:00', to: '' } })).body.error, 'repeat');
});

test('the header of the form: saved, and on top of the preview', async () => {
    assert.equal((await manage('save', { ...FORM, header: '🤖 *MENSAGEM AUTOMÁTICA*' })).status, 200);
    const { current, defaults } = await get('/api/away');
    assert.equal(current.config.header, '🤖 *MENSAGEM AUTOMÁTICA*');
    assert.match(current.preview, /^🤖 \*MENSAGEM AUTOMÁTICA\*\n\nFora, Ana\./);
    assert.equal(defaults.header, '🤖 *MENSAGEM AUTOMÁTICA*', 'the default for the checkbox');
    assert.equal((await manage('save', { ...FORM, header: '' })).status, 200);
    assert.match((await get('/api/away')).current.preview, /^Fora, Ana\./);
});

// The next `weekday` (0: sunday) after today, at hh:mm in Brasília (UTC-3)
const nextDay = (weekday, hh = 0, mm = 0) => {
    const d = new Date(Date.now() - 3 * 3600_000);
    const ahead = ((weekday - d.getUTCDay() + 7) % 7) || 7;
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ahead, hh + 3, mm);
};

test('a repetition of the whole day (00:00 → 00:00): weekends, all day long', async () => {
    assert.equal((await manage('save', { ...FORM, repeat: { days: [0, 6], from: '00:00', to: '00:00' } })).status, 200);
    const period = await away.current();
    const saturday = nextDay(6);
    assert.equal(away.stateAt(period, saturday - 60_000).state, 'off', 'friday 23:59: outside');
    assert.equal(away.stateAt(period, saturday).state, 'on', 'saturday 00:00');
    assert.equal(away.stateAt(period, saturday + 2 * 86_400_000 - 60_000).state, 'on', 'sunday 23:59');
    assert.equal(away.stateAt(period, saturday + 2 * 86_400_000).state, 'off', 'monday 00:00: over');
});

test('a repetition that never falls inside the period (5 minutes from now, on another day) is refused', async () => {
    const day = new Date(Date.now() - 3 * 3600_000 + 3 * 86_400_000).getUTCDay();
    const other = { days: [day], from: '10:00', to: '11:00' };
    const end = Date.now() + 5 * 60_000;
    assert.equal((await manage('save', { ...FORM, end, repeat: other })).body.error, 'repeatOutside');
    assert.equal((await manage('save', { ...FORM, end: Date.now() + 8 * 86_400_000, repeat: other })).status, 200, 'over a week: fits');
    assert.equal((await manage('save', { ...FORM, end: null, repeat: other })).status, 200, 'no end: fits');
});

test('every error code of the server has its text on the page, in both languages (never a raw "ai" in a box)', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.join(__dirname, '..');
    const codes = [...new Set([...fs.readFileSync(path.join(root, 'src/web/away.js'), 'utf8').matchAll(/AwayError\('(\w+)'\)/g)].map(m => m[1]))];
    const page = fs.readFileSync(path.join(root, 'src/web/public/away.js'), 'utf8');
    const blocks = [...page.matchAll(/errors: \{([\s\S]*?)\}/g)].map(m => m[1]);
    assert.equal(blocks.length, 2, 'en and pt');
    for (const block of blocks) for (const code of codes) assert.match(block, new RegExp(`\\b${code}: '`), code);
});

/*
 * Settings › 🔌 Integrations › 🍪 Cookies (src/cookies.js, src/web/settingsTools.js): the sites of cache/cookies.txt
 * without a value, a file sent (joined or replacing) and a site taken out. yt-dlp gets the same file.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

const { createServer, resetWeb } = bot.src('web/server');
const jar = bot.src('cookies');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const FUTURE = Math.floor(Date.now() / 1000) + 86_400 * 365;

const line = (domain, name, value = 'secret-value', expires = FUTURE) => [domain, 'TRUE', '/', 'TRUE', String(expires), name, value].join('\t');
const file = (...lines) => `# Netscape HTTP Cookie File\n\n${lines.join('\n')}\n`;
const X_LOGGED = file(line('.x.com', 'auth_token'), line('.x.com', 'ct0'), line('api.x.com', 'guest_id'));
const INSTAGRAM = file(line('.instagram.com', 'csrftoken'), `#HttpOnly_${line('.instagram.com', 'mid')}`, line('.instagram.com', 'old', 'v', 1000));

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
    jar.removeAll();
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const tool = async (op, body = {}) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'tool', op, ...body }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};
const send = async (text, merge = true, headers = { cookie }) => {
    const r = await fetch(`${base}/api/settings/cookies`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ text, merge }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};

test('nothing yet; a file sent: the sites, how many, the login, never a value; 600', async () => {
    assert.deepEqual((await tool('cookies')).body, { ok: true, exists: false, sites: [] });
    const r = await send(X_LOGGED);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.saved, { sites: ['x.com'], count: 3 });
    assert.deepEqual(r.body.sites, [{ site: 'x.com', count: 3, expired: 0, login: true }]);
    assert.doesNotMatch(JSON.stringify((await tool('cookies')).body), /secret-value/);
    assert.equal(fs.statSync(jar.FILE).mode & 0o777, 0o600);
    assert.match(fs.readFileSync(jar.FILE, 'utf8'), /^# Netscape HTTP Cookie File\n/);
});

test('join keeps the other sites and replaces the same one; replace keeps only the new file', async () => {
    await send(X_LOGGED);
    let r = await send(INSTAGRAM);
    assert.deepEqual(r.body.sites.map(s => [s.site, s.count, s.expired, s.login]), [['instagram.com', 3, 1, false], ['x.com', 3, 0, true]]);
    r = await send(file(line('.x.com', 'guest_id')));
    assert.deepEqual(r.body.sites.find(s => s.site === 'x.com'), { site: 'x.com', count: 1, expired: 0, login: false }, 'x.com replaced');
    assert.ok(r.body.sites.some(s => s.site === 'instagram.com'), 'instagram stays');
    r = await send(INSTAGRAM, false);
    assert.deepEqual(r.body.sites.map(s => s.site), ['instagram.com']);
});

test('a site out, then all; the last site out deletes the file', async () => {
    await send(X_LOGGED);
    await send(INSTAGRAM);
    let r = await tool('cookiesRemove', { sites: ['x.com'] });
    assert.deepEqual(r.body.sites.map(s => s.site), ['instagram.com']);
    r = await tool('cookiesRemove', { sites: ['instagram.com'] });
    assert.equal(r.body.exists, false);
    assert.equal(fs.existsSync(jar.FILE), false);
    await send(X_LOGGED);
    assert.equal((await tool('cookiesRemove', { all: true })).body.exists, false);
    assert.equal((await tool('cookiesRemove', {})).status, 400);
});

test('refused: not a cookies.txt (the line), empty, too big, not logged in; the file stays as it was', async () => {
    await send(X_LOGGED);
    const before = fs.readFileSync(jar.FILE, 'utf8');
    assert.deepEqual(await send('hello\nworld'), { status: 400, body: { ok: false, error: 'line 1' } });
    assert.equal((await send(`${file(line('.x.com', 'a'))}x.com\tTRUE\n`)).body.error, 'line 4');
    assert.deepEqual((await send('# only a comment\n')).body, { ok: false, error: 'empty' });
    // too big: 413, or the connection cut while the body still comes
    const big = await send('x'.repeat(3.5 * 1024 * 1024)).catch(err => ({ status: err.cause?.code }));
    assert.ok([413, 'ECONNRESET', 'EPIPE'].includes(big.status), String(big.status));
    assert.equal((await send(X_LOGGED, true, {})).status, 401);
    assert.equal(fs.readFileSync(jar.FILE, 'utf8'), before, 'the file stays as it was');
});

test('yt-dlp gets the file the web saved', async () => {
    assert.deepEqual(jar.ytDlpArgs(), []);
    await send(X_LOGGED);
    assert.deepEqual(jar.ytDlpArgs(), ['--cookies', jar.FILE]);
});

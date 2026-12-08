/*
 * Settings › Users and permissions in the web interface (src/web/access.js): what /bot manages, saved in the same
 * settings (bot.admins, bot.users, bot.users.cmds, bot.users.limits) with the same checks.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const PERSON = '5521988887777';
const GROUP = '120363000000000099@g.us';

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

const overview = async () => (await fetch(`${base}/api/access`, { headers: { cookie } })).json();
const manage = async (body) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'access', ...body }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};

test('the overview: everyone or the list, the commands by level; only logged in', async () => {
    assert.equal((await fetch(`${base}/api/access`)).status, 401);
    const o = await overview();
    assert.equal(o.everyone, true, 'the tests start with bot.users = all');
    assert.ok(o.levels.user.includes('/calc') && o.levels.delegable.includes('/gpt') && o.levels.owner.length > 0);
    assert.deepEqual(o.periods, ['total', 'day', 'week', 'month']);
    assert.equal((await manage({ op: 'everyone', on: false })).status, 200);
    assert.deepEqual([(await overview()).everyone, bot.getSetting('bot.users')], [false, []]);
});

test('a user: added with "only" a delegable command and a limit, edited to a group only, removed', async () => {
    await manage({ op: 'everyone', on: false });
    let r = await manage({ op: 'saveUser', target: `${PERSON}@c.us`, mode: 'only', commands: ['/gpt', '/calc'], limits: [{ cmd: '/gpt', max: 5, period: 'day' }] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([bot.getSetting('bot.users'), bot.getSetting('bot.users.cmds'), bot.getSetting('bot.users.limits')],
        [[PERSON], [`${PERSON}=/gpt,/calc`], [`${PERSON}=/gpt:5/day`]]);
    let [u] = (await overview()).users;
    assert.deepEqual([u.kind, u.rule, u.canUse, u.limits.map(l => [l.cmd, l.max, l.period, l.used])],
        ['person', { mode: 'only', commands: ['/gpt', '/calc'] }, ['/calc', '/gpt'], [['/gpt', 5, 'day', 0]]]);

    // edited: the same person only in a group, all the common ones except /calc, no limit; the old item goes away
    r = await manage({ op: 'saveUser', previous: PERSON, target: PERSON, onlyIn: GROUP, mode: 'except', commands: ['/calc'], limits: [] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const item = `${PERSON}:${GROUP}`;
    assert.deepEqual([bot.getSetting('bot.users'), bot.getSetting('bot.users.cmds'), bot.getSetting('bot.users.limits')], [[item], [`${item}=!/calc`], []]);
    [u] = (await overview()).users;
    assert.deepEqual([u.kind, u.group, u.canUse.includes('/calc'), u.canUse.includes('/gpt')], ['personInGroup', GROUP, false, false]);

    // a whole group, all the common ones
    assert.equal((await manage({ op: 'saveUser', target: GROUP, mode: 'all' })).status, 200);
    assert.deepEqual((await overview()).users.map(x => x.kind).sort(), ['group', 'personInGroup']);

    assert.equal((await manage({ op: 'removeUser', item })).status, 200);
    assert.deepEqual([bot.getSetting('bot.users'), bot.getSetting('bot.users.cmds')], [[GROUP], []]);
});

test('refused with the words of /bot: an admin command that is not delegable, a bad limit, "only" with nothing; nothing saved', async () => {
    await manage({ op: 'everyone', on: false });
    let r = await manage({ op: 'saveUser', target: PERSON, mode: 'only', commands: ['/bot'] });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /\/bot/);
    r = await manage({ op: 'saveUser', target: PERSON, mode: 'all', limits: [{ cmd: '/gpt', max: 5, period: 'year' }] });
    assert.equal(r.status, 400);
    r = await manage({ op: 'saveUser', target: PERSON, mode: 'only', commands: [] });
    assert.equal(r.status, 400);
    assert.deepEqual([bot.getSetting('bot.users'), bot.getSetting('bot.users.limits'), bot.getSetting('bot.users.cmds')], [[], [], []]);
});

test('admins added and removed; reset takes every user and their limits out, the admins stay', async () => {
    await manage({ op: 'everyone', on: false });
    assert.equal((await manage({ op: 'addAdmin', target: `${PERSON}@c.us` })).status, 200);
    assert.deepEqual((await overview()).admins.map(a => a.phone), [PERSON]);
    await manage({ op: 'saveUser', target: GROUP, mode: 'all', limits: [{ cmd: '/gpt', max: 3 }] });
    const r = await manage({ op: 'reset' });
    assert.deepEqual([r.body.removed, bot.getSetting('bot.users'), bot.getSetting('bot.users.limits'), bot.getSetting('bot.admins')], [1, [], [], [PERSON]]);
    await manage({ op: 'removeAdmin', phone: PERSON });
    assert.deepEqual(bot.getSetting('bot.admins'), []);
});

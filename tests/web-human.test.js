/*
 * "I'm not a robot" of the web login (zapbot.web.humanCheck): a challenge solved (a proof of work), once.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';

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
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    await bot.setSetting('zapbot.web.humanCheck', true);
});

const solve = ({ id, salt, bits }) => {
    for (let nonce = 0; ; nonce++) {
        const hash = crypto.createHash('sha256').update(`${salt}:${nonce}`).digest();
        const full = Math.floor(bits / 8);
        if (hash.subarray(0, full).every(b => b === 0) && (bits % 8 === 0 || hash[full] >> (8 - (bits % 8)) === 0)) return { id, nonce: String(nonce) };
    }
};
const login = (human) => fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: USER, password: PASSWORD, human }) });

test('without the proof, or with a wrong one, no login; solved, it logs in, and the same proof does not work again', async () => {
    assert.equal((await (await fetch(`${base}/api/session`)).json()).humanCheck, true);
    assert.equal((await login(null)).status, 400);
    const challenge = await (await fetch(`${base}/api/challenge`)).json();
    assert.ok(challenge.id && challenge.salt && challenge.bits >= 16);
    assert.equal((await login({ id: challenge.id, nonce: 'abc' })).status, 400);
    assert.equal((await login(solve(challenge))).status, 400, 'a challenge tried once is gone, even when the try was wrong');

    const fresh = await (await fetch(`${base}/api/challenge`)).json();
    const proof = solve(fresh);
    assert.equal((await login(proof)).status, 200);
    assert.equal((await login(proof)).status, 400, 'used');
});

test('off: no challenge, the login as before', async () => {
    await bot.setSetting('zapbot.web.humanCheck', false);
    assert.deepEqual(await (await fetch(`${base}/api/challenge`)).json(), { off: true });
    assert.equal((await login(null)).status, 200);
});

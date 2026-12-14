/*
 * The web login guarded by a challenge that works once: "I'm not a robot" (zapbot.web.humanCheck, on: a proof of
 * work) and the captcha (zapbot.web.captcha, off: an image with characters to type, made by the bot).
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const captcha = bot.src('web/captcha');
const { createServer, resetWeb } = bot.src('web/server');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';

let server;
let base;
const realImage = captcha.captchaImage;
let lastAnswer = null;
before(async () => {
    // the real image, with its answer kept here (the page never gets it)
    captcha.captchaImage = async () => {
        const made = await realImage();
        lastAnswer = made.answer;
        return made;
    };
    server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
    captcha.captchaImage = realImage;
    return new Promise(r => server.close(r));
});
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
const challenge = async () => {
    const c = await (await fetch(`${base}/api/challenge`)).json();
    return { ...c, answer: lastAnswer };
};
const login = (human) => fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: USER, password: PASSWORD, human }) });

test('by default: only the proof of work, no image (the captcha comes off)', async () => {
    assert.equal(bot.getSetting('zapbot.web.captcha'), false);
    const session = await (await fetch(`${base}/api/session`)).json();
    assert.deepEqual([session.humanCheck, session.captcha], [true, false]);
    assert.equal((await login(null)).status, 400);
    const c = await (await fetch(`${base}/api/challenge`)).json();
    assert.ok(c.id && c.salt && c.bits >= 16);
    assert.equal(c.image, undefined);
    assert.equal((await login({ id: c.id, nonce: 'abc' })).status, 400);
    assert.equal((await login(solve(c))).status, 400, 'a challenge tried once is gone, even when the try was wrong');
    const fresh = await (await fetch(`${base}/api/challenge`)).json();
    const proof = solve(fresh);
    assert.equal((await login(proof)).status, 200);
    assert.equal((await login(proof)).status, 400, 'used');
});

test('the captcha on: the challenge brings a PNG of the characters, never the answer', async () => {
    await bot.setSetting('zapbot.web.captcha', true);
    assert.equal((await (await fetch(`${base}/api/session`)).json()).captcha, true);
    const c = await (await fetch(`${base}/api/challenge`)).json();
    // (sharp is a stand-in in the tests: the PNG itself is checked by hand, not here)
    assert.match(c.image, /^data:image\/png;base64,/);
    assert.equal(c.length, captcha.LENGTH);
    assert.ok(!JSON.stringify(c).includes(lastAnswer), 'the answer stays in the server');
    assert.ok([...lastAnswer].every(ch => captcha.CHARS.includes(ch)));
});

test('the captcha and the proof: both right, it logs in; a wrong image, no proof or a used one: no login', async () => {
    await bot.setSetting('zapbot.web.captcha', true);
    const wrong = await challenge();
    const typo = wrong.answer.replace(/./, ch => (ch === 'A' ? 'C' : 'A'));
    assert.equal((await login({ ...solve(wrong), answer: typo })).status, 400, 'the characters of the image do not match');
    assert.equal((await login({ ...solve(wrong), answer: wrong.answer })).status, 400, 'a challenge tried once is gone, even when wrong');

    const noWork = await challenge();
    assert.equal((await login({ id: noWork.id, nonce: 'abc', answer: noWork.answer })).status, 400, 'the image right, the work not');

    const fresh = await challenge();
    const proof = { ...solve(fresh), answer: ` ${fresh.answer.toLowerCase()} ` };
    assert.equal((await login(proof)).status, 200, 'case and spaces do not matter');
    assert.equal((await login(proof)).status, 400, 'used');
});

test('only the captcha (humanCheck off): the image, no work to do', async () => {
    await bot.setSetting('zapbot.web.humanCheck', false);
    await bot.setSetting('zapbot.web.captcha', true);
    const c = await challenge();
    assert.ok(c.image && !c.bits && !c.salt);
    assert.equal((await login(null)).status, 400);
    assert.equal((await login({ id: c.id, answer: c.answer })).status, 200);
});

test('both off: no challenge, the login as before', async () => {
    await bot.setSetting('zapbot.web.humanCheck', false);
    assert.deepEqual(await (await fetch(`${base}/api/challenge`)).json(), { off: true });
    assert.equal((await login(null)).status, 200);
});

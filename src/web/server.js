/*
 * The web interface (off by default): the history of the database in the style of WhatsApp Web, behind a password.
 *
 *   zapbot.web.enabled + zapbot.web.login + zapbot.web.password   → src/web/server.js starts (app.js) on host:port
 *
 * Security (it shows every message of the account):
 * - only the login (zapbot.web.login) and its password (zapbot.web.password, stored as an scrypt hash) get in; the session is a random token in an
 *   HttpOnly + SameSite=Strict cookie, in memory (restarting the bot logs everybody out), for zapbot.web.sessionHours;
 * - 5 wrong passwords block the address for 15 minutes; every access and every failure is logged;
 * - the default listens only on 127.0.0.1: outside it, put an HTTPS proxy in front (and set zapbot.web.trustProxy);
 *   the Docker image has one: nginx on 3200 with TLS, Node on 127.0.0.1:3000 (docker/app/nginx/nginx.sh);
 * - every POST takes only JSON (with the SameSite=Strict cookie, that is what stops CSRF); what changes data goes
 *   through /api/manage (src/web/manage.js), with the same checks as the commands;
 * - the page has no inline script and the media is served with a sandbox CSP and nosniff.
 */

const crypto = require('crypto');
const fs = require('fs-extra');
const http = require('http');
const os = require('os');
const path = require('path');
const { isIP } = require('net');
const { pipeline } = require('stream/promises');
const zlib = require('zlib');
const captcha = require('./captcha'); // through the object: the tests stand in for the image

const { dbReady } = require('../db');
const { printError, printInfo } = require('../log');
const { attemptFor } = require('../util/attempts');
const { envOuSetting, getSetting, setSetting } = require('../settings');
const { t, withLanguageScope } = require('../i18n');
const { checkPassword } = require('../util/password');
// The login is compared in constant time: both sides as an HMAC of the same length (a key of this process, never stored)
const COMPARE_KEY = crypto.randomBytes(32);
const sha = (text) => crypto.createHmac('sha256', COMPARE_KEY).update(String(text)).digest();
const totp = require('../util/totp');
const { versionWithCommit } = require('../version');
const { searchPeople } = require('../destinations');
const { chatInfo, chatPhoto, chatReactions, contactProfile, listChats, listMessages, messageMedia, searchMessages } = require('./data');
const { exportChat } = require('./export');
const { statsData } = require('./stats');
const { notifyWeb } = require('./alert');
const lists = require('./lists');
const { ManageError, manage } = require('./manage');
const webNotes = require('./notes');
const { overview } = require('./overview');
const { showItems, showSummary } = require('./show');
const { monitorOverview } = require('./monitor');
const { health } = require('./health');
const { duplicates, gallery, mimeOf: mimeOfFile } = require('./gallery');
const { thumbnail } = require('./thumbs');
const webSetup = require('./setup');
const webPush = require('../webPush');
const qrcode = require('qrcode');
const { state } = require('../state');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 32 * 1024; // the login is tiny; what is saved (a shortcut, a setting, the ids to export) is not
const MAX_ERRORS = 5;
const BLOCK_MS = 15 * 60 * 1000;
/*
 * The session cookie: one name per instance. A browser keeps cookies by host, not by port, so two bots on the same
 * host (3200, 3201) with one name would log each other out. The default instance keeps zb_session; another Docker
 * instance adds its name (ZAPBOT_INSTANCE); out of Docker, the port when it is not 3200.
 */
function cookieName() {
    const instance = String(process.env.ZAPBOT_INSTANCE ?? '').trim();
    if (instance && instance !== 'zapbot') return `zb_session_${instance.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const port = String(process.env.ZAPBOT_WEB_TLS_PORT || envOuSetting('ZAPBOT_WEB_PORT', 'zapbot.web.port') || '3200');
    return !instance && port !== '3200' ? `zb_session_${port.replace(/\D/g, '')}` : 'zb_session';
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STATIC = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
    '/flows.js': ['flows.js', 'text/javascript; charset=utf-8'],
    '/forward.js': ['forward.js', 'text/javascript; charset=utf-8'],
    '/away.js': ['away.js', 'text/javascript; charset=utf-8'],
    '/groups.js': ['groups.js', 'text/javascript; charset=utf-8'],
    '/datepicker.js': ['datepicker.js', 'text/javascript; charset=utf-8'],
    '/crypto.js': ['crypto.js', 'text/javascript; charset=utf-8'],
    '/settings.js': ['settings.js', 'text/javascript; charset=utf-8'],
    '/style.css': ['style.css', 'text/css; charset=utf-8'],
    // the link of the first setup (/setup#token): the page itself, which reads the token
    '/setup': ['index.html', 'text/html; charset=utf-8'],
    // The installable app (PWA): the service worker (the push notices and the page offline), its manifest and icons
    '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
    '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
    '/logo.png': ['logo.png', 'image/png'],
    '/icon-192.png': ['icon-192.png', 'image/png'],
    '/icon-512.png': ['icon-512.png', 'image/png']
};

// token → expiry (ms); address → { errors, until }
const sessions = new Map();
let sessionEpoch = 0;
const attempts = new Map();
let lastTotpStep = -1;
let lastQrLogged = null; // the QR Code shown: logged once per code, not on every refresh

function trustsPeer(req) {
    if (!envOuSetting('ZAPBOT_WEB_TRUST_PROXY', 'zapbot.web.trustProxy')) return false;
    const peer = req.socket.remoteAddress?.replace(/^::ffff:/i, '');
    const allowed = (process.env.ZAPBOT_WEB_TRUSTED_PROXIES ?? '').split(',').map(ip => ip.trim());
    return isIP(peer ?? '') !== 0 && allowed.includes(peer);
}

const isSecure = (req) => Boolean(req.socket.encrypted)
    || (trustsPeer(req) && req.headers['x-forwarded-proto'] === 'https');

function clientAddress(req) {
    if (trustsPeer(req)) {
        const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim();
        if (isIP(forwarded)) return forwarded.replace(/^::ffff:/i, '');
    }
    return req.socket.remoteAddress ?? '?';
}

const cookies = (req) => Object.fromEntries(String(req.headers.cookie ?? '').split(';').map(c => c.trim().split(/=(.*)/s).slice(0, 2)).filter(([k]) => k));

function forgetSession(token) {
    sessions.delete(token);
    webNotes.forget(token);
}

function sessionDeadline(session, idleMinutes) {
    return idleMinutes ? Math.min(session.until, session.lastActivity + idleMinutes * 60_000)
        : session.until;
}

function activeSessions() {
    const now = Date.now();
    const idleMinutes = getSetting('zapbot.web.sessionTimeout');
    const active = [];
    for (const [token, session] of sessions) {
        const until = sessionDeadline(session, idleMinutes);
        if (until <= now) forgetSession(token);
        else active.push({ id: session.id, until });
    }
    return active;
}

function destroySessions(id) {
    if (!id) sessionEpoch++;
    activeSessions();
    let count = 0;
    for (const [token, session] of sessions) {
        if (!id || session.id === id) {
            forgetSession(token);
            count++;
        }
    }
    return count;
}

function sessionOf(req) {
    const token = cookies(req)[cookieName()];
    const session = sessions.get(token);
    if (!session) return null;
    if (sessionDeadline(session, getSetting('zapbot.web.sessionTimeout')) <= Date.now()) {
        forgetSession(token);
        return null;
    }
    return token;
}

function securityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy',
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; " +
        "connect-src 'self'; worker-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
}

// Past this, an answer goes gzipped (when the browser takes it): the lists of tens of KB, from a phone far away
const JSON_GZIP_FROM = 8 * 1024;

function sendJson(res, status, body) {
    const text = Buffer.from(JSON.stringify(body));
    // The version on every answer: a page opened before a deploy notices it and reloads (src/web/public/app.js)
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'X-ZapBot-Version': encodeURIComponent(versionWithCommit()) };
    const gzip = text.length >= JSON_GZIP_FROM && /\bgzip\b/.test(String(res.req?.headers?.['accept-encoding'] ?? ''));
    if (!gzip) {
        res.writeHead(status, { ...headers, 'Content-Length': text.length });
        return res.end(text);
    }
    zlib.gzip(text, { level: 6 }, (err, zipped) => {
        if (res.headersSent) return res.end();
        if (err) {
            res.writeHead(status, { ...headers, 'Content-Length': text.length });
            return res.end(text);
        }
        res.writeHead(status, { ...headers, 'Content-Length': zipped.length, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
        return res.end(zipped);
    });
}

function readJson(req, max = MAX_BODY) {
    return new Promise((resolve, reject) => {
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
            reject(Object.assign(new Error('JSON only'), { status: 415 }));
            return;
        }
        let size = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > max) {
                reject(Object.assign(new Error('too big'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
            } catch {
                reject(Object.assign(new Error('invalid JSON'), { status: 400 }));
            }
        });
        req.on('error', reject);
    });
}

// The login name that came in the request, for the log (one line, short: someone may type a password in this field)
const shown = (user) => String(typeof user === 'string' ? user : '').replace(/[^\P{C}]/gu, '').slice(0, 40);

/*
 * Before each login the browser asks for a challenge, which works once, for a few minutes:
 * - "I'm not a robot" (zapbot.web.humanCheck, on): a nonce to find, whose sha256(salt:nonce) starts with HUMAN_BITS
 *   zero bits (about a second in a browser);
 * - the captcha (zapbot.web.captcha, off): an image with characters to type (src/web/captcha.js, made here, nothing
 *   external); a wrong answer takes a new image.
 */
const HUMAN_BITS = 18;
const HUMAN_TTL_MS = 5 * 60 * 1000;
const challenges = new Map();
const humanCheckOn = () => Boolean(getSetting('zapbot.web.humanCheck'));
const captchaOn = () => Boolean(getSetting('zapbot.web.captcha'));

async function newChallenge() {
    const now = Date.now();
    for (const [id, c] of challenges) if (now - c.at > HUMAN_TTL_MS) challenges.delete(id);
    while (challenges.size >= 1000) challenges.delete(challenges.keys().next().value);
    const id = crypto.randomBytes(12).toString('hex');
    const salt = crypto.randomBytes(16).toString('hex');
    const work = humanCheckOn();
    const { answer, image } = captchaOn() ? await captcha.captchaImage() : {};
    challenges.set(id, { salt, work, answer, at: now });
    return { id, ...(work ? { salt, bits: HUMAN_BITS } : {}), ...(image ? { image, length: answer.length } : {}) };
}
function zeroBits(hash, bits) {
    for (let i = 0; i < Math.floor(bits / 8); i++) if (hash[i] !== 0) return false;
    return bits % 8 === 0 || (hash[Math.floor(bits / 8)] >> (8 - (bits % 8))) === 0;
}
function humanOk(proof) {
    const c = challenges.get(String(proof?.id ?? ''));
    if (!c) return false;
    challenges.delete(proof.id);
    if (Date.now() - c.at > HUMAN_TTL_MS) return false;
    if (c.answer && !captcha.sameAnswer(proof.answer, c.answer)) return false;
    if (!c.work) return true;
    const nonce = String(proof.nonce ?? '');
    if (!/^\d{1,12}$/.test(nonce)) return false;
    return zeroBits(crypto.createHash('sha256').update(`${c.salt}:${nonce}`).digest(), HUMAN_BITS);
}

async function login(req, res) {
    const address = clientAddress(req);
    const { login: user, password, code, human } = (await readJson(req)) ?? {};
    // without the proof the attempt is not even tried (it does not count as a wrong password)
    if ((humanCheckOn() || captchaOn()) && !humanOk(human)) return sendJson(res, 400, { error: 'human' });
    const entry = attemptFor(attempts, address, BLOCK_MS);
    if (!entry || entry.active) return sendJson(res, 429, { error: 'busy' });
    if (entry.until > Date.now()) {
        sendJson(res, 429, { error: 'blocked', minutes: Math.ceil((entry.until - Date.now()) / 60000) });
        return;
    }
    const epoch = sessionEpoch;
    const secret = getSetting('zapbot.web.totp');
    // Password and, when zapbot.web.totp is set, the 6-digit code of the app: a miss in either counts as a wrong password
    // The login name, the password and (when set) the code: all of them have to be right, and the answer never says which one was not
    const userOk = typeof user === 'string' && crypto.timingSafeEqual(sha(user), sha(getSetting('zapbot.web.login')));
    entry.active = true;
    let passwordOk;
    try {
        passwordOk = typeof password === 'string'
            && await checkPassword(password, getSetting('zapbot.web.password'));
    } finally {
        entry.active = false;
    }
    if (epoch !== sessionEpoch) return sendJson(res, 401, { error: 'retry login' });
    if (passwordOk === null) return sendJson(res, 429, { error: 'busy' });
    // A code works once: the same 6 digits (seen on the screen, or in a recorded request) do not log in again
    // within the 90 s they are valid. The step of the last login with a code is kept
    const step = secret ? totp.verifyStep(secret, code) : null;
    const valid = userOk && passwordOk && (!secret || (step !== null && step > lastTotpStep));
    if (!valid) {
        entry.errors += 1;
        const vars = { address, attempt: entry.errors, max: MAX_ERRORS, minutes: BLOCK_MS / 60000 };
        if (entry.errors >= MAX_ERRORS) {
            entry.errors = 0;
            entry.until = Date.now() + BLOCK_MS;
            printError(`Web: ${MAX_ERRORS} wrong passwords for '${shown(user)}' from ${address}: blocked for ${BLOCK_MS / 60000} minutes`);
            notifyWeb('blocked', vars).catch(() => {});
        } else {
            printError(`Web: wrong password for '${shown(user)}' from ${address}`);
            notifyWeb('wrong', vars).catch(() => {});
        }
        await new Promise(resolve => setTimeout(resolve, 500)); // wrong guesses are slow
        sendJson(res, 401, { error: 'wrong password', needsCode: Boolean(secret) });
        return;
    }
    attempts.delete(address);
    if (secret) lastTotpStep = step;
    openSession(req, res);
    printInfo(`Web: login of '${shown(user)}' from ${address}`);
    notifyWeb('login', { address, login: shown(user), agent: agentOf(req) }).catch(() => {});
    sendJson(res, 200, { ok: true });
}

// The browser, for the notices: without control characters and cut
const agentOf = (req) => String(req.headers['user-agent'] ?? '').replace(/[^\P{C}]/gu, '').slice(0, 100);

// A new session, in its cookie (the login, the first setup, and the password change, which drops the others)
function openSession(req, res) {
    const token = crypto.randomBytes(32).toString('hex');
    const hours = getSetting('zapbot.web.sessionHours');
    activeSessions();
    if (sessions.size >= 256) forgetSession(sessions.keys().next().value);
    const now = Date.now();
    sessions.set(token, { id: crypto.randomUUID(), until: now + hours * 3600_000, lastActivity: now });
    res.setHeader('Set-Cookie', `${cookieName()}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${hours * 3600}${isSecure(req) ? '; Secure' : ''}`);
    return token;
}

/*
 * The first setup (or a recovery, /web -setup): the link of the log brings a single-use token; with it, the login and
 * the password are chosen here and a session opens. A wrong token counts as a wrong password (the same block).
 */
async function setupAccess(req, res) {
    const address = clientAddress(req);
    const { token, login: user, password } = (await readJson(req)) ?? {};
    const entry = attemptFor(attempts, address, BLOCK_MS);
    if (!entry || entry.until > Date.now()) return sendJson(res, 429, { error: 'blocked' });
    const invalid = webSetup.setupError(user, password);
    if (invalid) return sendJson(res, 400, { error: invalid });
    if (!webSetup.consumeSetupToken(token)) {
        entry.errors += 1;
        if (entry.errors >= MAX_ERRORS) { entry.errors = 0; entry.until = Date.now() + BLOCK_MS; }
        printError(`Web: setup link wrong or expired, from ${address}`);
        return sendJson(res, 401, { error: 'link' });
    }
    await setSetting('zapbot.web.login', user);
    await setSetting('zapbot.web.password', password);
    destroySessions();
    openSession(req, res);
    printInfo(`Web: access configured ('${shown(user)}') from ${address}`);
    notifyAccessChange(() => t('web.alert.setupDone', { login: user, address }));
    return sendJson(res, 200, { ok: true });
}

/*
 * The current password, asked again before the access changes (the password, the 2FA): a wrong one counts in the
 * same block of the login, so a stolen session cannot guess it at will. false: the answer was already sent
 */
async function currentPasswordOk(req, res, current, what) {
    const address = clientAddress(req);
    const entry = attemptFor(attempts, address, BLOCK_MS);
    if (!entry || entry.active) { sendJson(res, 429, { error: 'busy' }); return false; }
    if (entry.until > Date.now()) {
        sendJson(res, 429, { error: 'blocked', minutes: Math.ceil((entry.until - Date.now()) / 60000) });
        return false;
    }
    entry.active = true;
    let ok;
    try {
        ok = typeof current === 'string' && await checkPassword(current, getSetting('zapbot.web.password'));
    } finally {
        entry.active = false;
    }
    if (ok) return true;
    entry.errors += 1;
    if (entry.errors >= MAX_ERRORS) {
        entry.errors = 0;
        entry.until = Date.now() + BLOCK_MS;
        printError(`Web: ${MAX_ERRORS} wrong current passwords (${what}) from ${address}: blocked for ${BLOCK_MS / 60000} minutes`);
        notifyWeb('blocked', { address, attempt: MAX_ERRORS, max: MAX_ERRORS, minutes: BLOCK_MS / 60000 }).catch(() => {});
    } else {
        printError(`Web: ${what} with a wrong current password, from ${address}`);
    }
    await new Promise(resolve => setTimeout(resolve, 500));
    sendJson(res, 401, { error: 'current password' });
    return false;
}

// The password (and the login) changed from the page: the current one is asked again; the other sessions drop
async function changePassword(req, res) {
    const address = clientAddress(req);
    const { current, password, login: user } = (await readJson(req)) ?? {};
    const name = typeof user === 'string' && user.trim() ? user.trim() : getSetting('zapbot.web.login');
    if (!await currentPasswordOk(req, res, current, 'password change')) return;
    const invalid = webSetup.setupError(name, password);
    if (invalid) return sendJson(res, 400, { error: invalid });
    if (await checkPassword(password, getSetting('zapbot.web.password'))) return sendJson(res, 400, { error: 'password: the same as now' });
    await setSetting('zapbot.web.login', name);
    await setSetting('zapbot.web.password', password);
    destroySessions();
    openSession(req, res);
    printInfo(`Web: password changed ('${shown(name)}') from ${address}`);
    notifyAccessChange(() => t('web.alert.passwordChanged', { login: name, address }));
    return sendJson(res, 200, { ok: true });
}

// The access changed: the log, your private chat (when connected; it waits otherwise), the admins (bot.admins.notify
// web) and the email; only the log with zapbot.web.alertsLogOnly
// text: a function (the log in English, the notice in your language, not the page's)
function notifyAccessChange(text) {
    require('./alert').toOwner(text, { email: true }).catch(() => {});
}

/*
 * 2FA from the page: a new secret and its QR Code (the authenticator app reads it); it only turns on when the code of
 * the app is typed back, with the current password (the chat: /web -2fa new). One pending secret per session, for 10 minutes.
 */
const pendingTotp = new Map(); // session token → { secret, until }
async function totpNew(req, res, token) {
    const secret = totp.newSecret();
    pendingTotp.set(token, { secret, until: Date.now() + 10 * 60_000 });
    const uri = require('../webTotp').otpauthUri(secret, getSetting('zapbot.web.login'));
    const png = await qrcode.toBuffer(uri, { type: 'png', width: 320, margin: 2 });
    return sendJson(res, 200, { secret: secret.replace(/(.{4})/g, '$1 ').trim(), qr: `data:image/png;base64,${png.toString('base64')}` });
}
async function totpConfirm(req, res, token) {
    const { code, current } = (await readJson(req)) ?? {};
    const wait = pendingTotp.get(token);
    if (!wait || wait.until < Date.now()) return sendJson(res, 400, { error: 'start again' });
    // The password too: a stolen session must not swap the 2FA for its own and lock the owner out
    if (!await currentPasswordOk(req, res, current, '2FA change')) return;
    const step = totp.verifyStep(wait.secret, code);
    if (step === null) return sendJson(res, 400, { error: 'code' });
    pendingTotp.delete(token);
    await setSetting('zapbot.web.totp', wait.secret);
    lastTotpStep = step;
    printInfo(`Web: 2FA turned on from ${clientAddress(req)}`);
    notifyAccessChange(() => t('web.alert.totpOn', { address: clientAddress(req) }));
    return sendJson(res, 200, { ok: true });
}

// "Range: bytes=0-1023" of a file of the given size → { start, end } (null: not a valid range)
function parseRange(header, size) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? ''));
    if (!m || (m[1] === '' && m[2] === '')) return null;
    let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    let end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (start > end || start >= size) return null;
    start = Math.max(0, start);
    end = Math.max(start, end);
    return { start, end };
}

async function sendMedia(req, res, url) {
    const media = await messageMedia(url.searchParams.get('id') ?? '', { sound: url.searchParams.get('sound') === '1' });
    if (!media) return sendJson(res, 404, { error: 'no media' });
    const asDownload = url.searchParams.has('download') || !media.inline;
    const headers = {
        'Content-Type': media.mime,
        'Accept-Ranges': 'bytes',
        'Content-Security-Policy': 'sandbox',
        'Content-Disposition': `${asDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(media.name)}`,
        'Cache-Control': 'private, max-age=3600'
    };
    let file;
    try {
        file = await fs.promises.open(media.file, 'r');
    } catch (err) {
        if (err.code === 'ENOENT') return sendJson(res, 404, { error: 'no media' });
        throw err;
    }
    try {
        const { size } = await file.stat();
        const range = parseRange(req.headers.range, size);
        if (req.headers.range && !range) {
            res.writeHead(416, { 'Content-Range': `bytes */${size}` });
            return res.end();
        }
        if (range) {
            headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
            headers['Content-Length'] = range.end - range.start + 1;
        } else {
            headers['Content-Length'] = size;
        }
        res.writeHead(range ? 206 : 200, headers);
        await pipeline(file.createReadStream(range ?? undefined), res);
    } finally {
        await file.close();
    }
}

const toSeconds = (value) => {
    if (value == null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.floor(n) : null;
};

async function api(req, res, url) {
    const route = url.pathname;
    if (route === '/api/session') {
        return sendJson(res, 200, { setup: webSetup.needsSetup(), authenticated: Boolean(sessionOf(req)), humanCheck: humanCheckOn(), captcha: captchaOn(), lang: getSetting('zapbot.lang'), pageSize: getSetting('zapbot.web.pageSize'), refreshSeconds: getSetting('zapbot.web.refreshSeconds'), needsCode: Boolean(getSetting('zapbot.web.totp')), version: versionWithCommit(), label: webLabel() });
    }
    if (route === '/api/challenge') return sendJson(res, 200, humanCheckOn() || captchaOn() ? await newChallenge() : { off: true });
    if (route === '/api/login' && req.method === 'POST') {
        if (webSetup.needsSetup()) return sendJson(res, 409, { error: 'setup' });
        return login(req, res);
    }
    if (route === '/api/setup' && req.method === 'POST') return setupAccess(req, res);
    if (route === '/api/logout' && req.method === 'POST') {
        const token = sessionOf(req);
        if (token) {
            sessions.delete(token);
            webNotes.forget(token);
        }
        res.setHeader('Set-Cookie', `${cookieName()}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
        return sendJson(res, 200, { ok: true });
    }

    const token = sessionOf(req);
    if (!token) return sendJson(res, 401, { error: 'login required' });

    if (route === '/api/activity') {
        if (req.method === 'POST' && req.headers['x-zapbot-activity'] === '1') {
            sessions.get(token).lastActivity = Date.now();
        } else if (req.method !== 'GET') {
            return sendJson(res, 400, { error: 'invalid activity request' });
        }
        return res.writeHead(204).end();
    }

    // The only things that change anything: the password of a protected tag (here, in memory, for this login)
    if (req.method === 'POST' && (route === '/api/notes/unlock' || route === '/api/notes/lock')) {
        const { tag, password } = await readJson(req);
        if (typeof tag !== 'string' || !tag) return sendJson(res, 400, { error: 'tag' });
        if (route === '/api/notes/lock') return sendJson(res, 200, { ok: webNotes.lockTag(token, tag.toLowerCase()) });
        const result = await webNotes.unlockTag(token, tag.toLowerCase(), password, clientAddress(req));
        if (!sessionOf(req)) {
            webNotes.forget(token);
            return sendJson(res, 401, { error: 'login required' });
        }
        return sendJson(res, result.ok ? 200 : (result.error === 'blocked' ? 429 : result.error === 'unknown' ? 404 : 401), result);
    }
    if (req.method === 'POST' && route === '/api/password') return changePassword(req, res);
    if (req.method === 'POST' && route === '/api/totp/new') return totpNew(req, res, token);
    if (req.method === 'POST' && route === '/api/totp/confirm') return totpConfirm(req, res, token);
    // Settings › 🎙️ Voice: a recording of the browser transcribed (bigger than what /api/manage takes)
    if (req.method === 'POST' && route === '/api/settings/stt') {
        const { tools, ToolError } = require('./settingsTools');
        try {
            return sendJson(res, 200, await tools.stt(await readJson(req, 12 * 1024 * 1024)));
        } catch (err) {
            if (err.status === 413) return sendJson(res, 413, { error: 'too big' });
            return sendJson(res, err instanceof ToolError ? 400 : 500, { ok: false, error: err.message });
        }
    }
    // Settings › 🔌 Integrations › 🍪 Cookies: a cookies.txt sent or pasted (bigger than what /api/manage takes)
    if (req.method === 'POST' && route === '/api/settings/cookies') {
        const { tools, ToolError } = require('./settingsTools');
        try {
            const result = tools.cookiesSave(await readJson(req, 3 * 1024 * 1024));
            printInfo(`Web: cookies.txt saved (${result.saved.sites.join(', ')}) from ${clientAddress(req)}`);
            return sendJson(res, 200, result);
        } catch (err) {
            if (err.status === 413) return sendJson(res, 413, { error: 'too big' });
            return sendJson(res, err instanceof ToolError ? 400 : 500, { ok: false, error: err.message });
        }
    }
    if (req.method === 'POST' && route === '/api/manage') {
        try {
            return sendJson(res, 200, await manage(await readJson(req), clientAddress(req), token, String(req.headers['user-agent'] ?? '').replace(/[^\P{C}]/gu, '').slice(0, 120)));
        } catch (err) {
            if (!(err instanceof ManageError)) throw err;
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }
    if (req.method === 'POST' && route === '/api/export') {
        const body = await readJson(req);
        const ids = Array.isArray(body.ids) ? body.ids.filter(id => typeof id === 'string').slice(0, 2000) : [];
        const result = ids.length ? await exportChat({ chat: String(body.chat ?? ''), ids }) : null;
        if (!result) return sendJson(res, 404, { error: 'nothing to export' });
        res.writeHead(200, {
            'Content-Type': 'application/pdf', 'Content-Length': result.pdf.length, 'Cache-Control': 'private, no-store',
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.name)}`, 'X-Messages': String(result.count), 'X-Truncated': String(result.truncated)
        });
        return res.end(result.pdf);
    }
    // Media → Sounds: a new sound from a file or a recording (the bytes as the body; the name and the cut in the URL).
    // The custom header makes a cross-site form unable to send it (a preflight), like the JSON of /api/manage
    if (route === '/api/sounds/upload' && req.method === 'POST') {
        if (req.headers['x-zapbot-upload'] !== '1') return sendJson(res, 400, { error: 'invalid upload' });
        const webSounds = require('./sounds');
        let data;
        try {
            data = await webSounds.readUpload(req);
        } catch (err) {
            return sendJson(res, err.status ?? 400, { error: err.status === 413 ? `file: at most ${webSounds.MAX_UPLOAD / 1024 / 1024} MB` : 'upload failed' });
        }
        const p = url.searchParams;
        const added = await webSounds.addFromUpload(data, { name: p.get('name'), desc: p.get('desc'), start: p.get('start'), end: p.get('end'), replace: p.get('replace') === '1' });
        printInfo(`Web: sound.upload ${added.name ?? '?'} from ${clientAddress(req)}`);
        return sendJson(res, added.ok ? 200 : 400, added);
    }
    // Flows: a file for a step (the bytes as the body; the name and the type in the URL), the same guard of the sounds
    if (route === '/api/flows/upload' && req.method === 'POST') {
        if (req.headers['x-zapbot-upload'] !== '1') return sendJson(res, 400, { error: 'invalid upload' });
        const webFlows = require('./flows');
        let data;
        try {
            data = await webFlows.readUpload(req);
        } catch (err) {
            return sendJson(res, err.status ?? 400, { error: err.status === 413 ? `file: at most ${webFlows.MAX_UPLOAD / 1024 / 1024} MB` : 'upload failed' });
        }
        const added = await webFlows.addMedia(data, { name: url.searchParams.get('name'), mime: url.searchParams.get('mime') || req.headers['content-type'] });
        printInfo(`Web: flow.upload ${added.name ?? '?'} from ${clientAddress(req)}`);
        return sendJson(res, added.ok ? 200 : 400, added);
    }
    if (route === '/api/reactions' && req.method === 'POST') {
        const { chat, ids } = (await readJson(req)) ?? {};
        if (typeof chat !== 'string' || !Array.isArray(ids) || ids.length > 200
            || ids.some(id => typeof id !== 'string' || !id || id.length > 128)) {
            return sendJson(res, 400, { error: 'invalid reaction request' });
        }
        return sendJson(res, 200, { messages: await chatReactions(chat, ids) });
    }
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'read-only' });

    const chat = url.searchParams.get('chat') ?? '';
    switch (route) {
        case '/api/chats':
            return sendJson(res, 200, { chats: await listChats(url.searchParams.get('q') ?? '') });
        case '/api/chat': {
            const info = await chatInfo(chat);
            return info ? sendJson(res, 200, info) : sendJson(res, 404, { error: 'no such chat' });
        }
        case '/api/messages':
            return sendJson(res, 200, await listMessages({
                chat,
                from: toSeconds(url.searchParams.get('from')),
                to: toSeconds(url.searchParams.get('to')),
                order: url.searchParams.get('order') === 'desc' ? 'desc' : 'asc',
                cursor: url.searchParams.get('cursor'),
                limit: toSeconds(url.searchParams.get('limit')),
                q: url.searchParams.get('q') ?? ''
            }));
        case '/api/search':
            return sendJson(res, 200, { results: await searchMessages(url.searchParams.get('q') ?? '') });
        case '/api/export': {
            const result = await exportChat({ chat, from: toSeconds(url.searchParams.get('from')), to: toSeconds(url.searchParams.get('to')), q: url.searchParams.get('q') ?? '' });
            if (!result) return sendJson(res, 404, { error: 'no such chat' });
            res.writeHead(200, {
                'Content-Type': 'application/pdf', 'Content-Length': result.pdf.length, 'Cache-Control': 'private, no-store',
                'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.name)}`, 'X-Messages': String(result.count), 'X-Truncated': String(result.truncated)
            });
            return res.end(result.pdf);
        }
        case '/api/contact': {
            const profile = await contactProfile(chat);
            return profile ? sendJson(res, 200, profile) : sendJson(res, 404, { error: 'no such contact' });
        }
        case '/api/photo': {
            const photo = await chatPhoto(chat);
            // no photo: 204, not 404 (the <img> fails the same, to the initials, without an error in the console)
            if (!photo) {
                res.writeHead(204, { 'Cache-Control': 'private, max-age=3600' });
                return res.end();
            }
            res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': photo.length, 'Cache-Control': 'private, max-age=3600' });
            return res.end(photo);
        }
        case '/api/media':
            return sendMedia(req, res, url);
        // A frame of a video or a small copy of a picture (the gallery); 404: the page shows the icon (or the file)
        case '/api/media/thumb': {
            const thumb = await thumbnail(url.searchParams.get('id'));
            if (!thumb) return sendJson(res, 404, { error: 'no thumbnail' });
            const body = await fs.promises.readFile(thumb.file);
            res.writeHead(200, {
                'Content-Type': thumb.mime ?? mimeOfFile(thumb.file), 'Content-Length': body.length,
                'Content-Security-Policy': 'sandbox', 'Cache-Control': 'private, max-age=86400'
            });
            return res.end(body);
        }
        case '/api/show':
            return sendJson(res, 200, await showSummary());
        case '/api/show/items': {
            const page = await showItems({ kind: url.searchParams.get('kind') ?? '', q: url.searchParams.get('q') ?? '',
                person: url.searchParams.get('person') ?? '', before: url.searchParams.has('before') ? Number(url.searchParams.get('before')) : null });
            return page ? sendJson(res, 200, page) : sendJson(res, 400, { error: 'kind: deleted, status, channels, edited or reactions' });
        }
        case '/api/overview':
            return sendJson(res, 200, await overview());
        case '/api/lists/alerts':
            return sendJson(res, 200, await lists.alerts());
        case '/api/lists/watch':
            return sendJson(res, 200, await lists.watch());
        case '/api/history/watch':
            return sendJson(res, 200, await lists.watchHits(url.searchParams.get('rule')));
        case '/api/health':
            return sendJson(res, 200, health());
        case '/api/onboarding':
            return sendJson(res, 200, { steps: webSetup.onboarding(), url: webUrl() });
        // The bar on top of every page: WhatsApp waiting for the QR Code to be read
        case '/api/whatsapp':
            return sendJson(res, 200, { pairing: Boolean(state.waitingQr && state.qr), qr: state.waitingQr && state.qr ? { count: state.qr.count, at: state.qr.at } : null });
        // The QR Code itself, as a picture: it links a device to the account, so only behind the login, never cached,
        // and each look is logged (who opened it, from where)
        case '/api/whatsapp/qr': {
            if (!state.waitingQr || !state.qr) return sendJson(res, 404, { error: 'WhatsApp is not waiting for a QR Code' });
            const png = await qrcode.toBuffer(state.qr.code, { type: 'png', width: 360, margin: 2, errorCorrectionLevel: 'M' });
            if (lastQrLogged !== state.qr.count) {
                lastQrLogged = state.qr.count;
                printInfo(`Web: the WhatsApp QR Code #${state.qr.count} was shown to ${clientAddress(req)}`);
            }
            res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length, 'Cache-Control': 'no-store' });
            return res.end(png);
        }
        case '/api/commands': {
            // Health → Commands: what ran, was refused or failed, with the statistics of the same filter
            const p = url.searchParams;
            return sendJson(res, 200, await require('../commandLog').commandReport(
                { from: p.get('from'), status: p.get('status') ?? '', chat: p.get('chat') ?? '', cmd: p.get('cmd') ?? '', q: (p.get('q') ?? '').slice(0, 100) },
                { offset: toSeconds(p.get('offset')) ?? 0 }));
        }
        case '/api/sounds':
            return sendJson(res, 200, { sounds: await require('./sounds').listForWeb() });
        case '/api/sounds/file': {
            const found = await require('./sounds').soundFile(url.searchParams.get('name') ?? '', url.searchParams.get('original') === '1');
            if (!found) return sendJson(res, 404, { error: 'no sound' });
            const audio = await fs.promises.readFile(found.file);
            const download = url.searchParams.has('download');
            const range = parseRange(req.headers.range, audio.length);
            const headers = {
                'Content-Type': download ? 'application/octet-stream' : 'audio/ogg', 'Accept-Ranges': 'bytes', 'Content-Security-Policy': 'sandbox',
                'Cache-Control': 'private, max-age=3600', 'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(found.name)}`
            };
            if (range) {
                res.writeHead(206, { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${audio.length}`, 'Content-Length': range.end - range.start + 1 });
                return res.end(audio.subarray(range.start, range.end + 1));
            }
            res.writeHead(200, { ...headers, 'Content-Length': audio.length });
            return res.end(audio);
        }
        // Crypto: DeFi and the wallets (src/web/crypto.js)
        case '/api/crypto/defi':
            return sendJson(res, 200, await require('./crypto').defiList());
        case '/api/syntax':
            return sendJson(res, 200, await require('./syntax').syntaxVocabulary());
        case '/api/access':
            return sendJson(res, 200, await require('./access').accessOverview());
        case '/api/crypto/wallets':
            return sendJson(res, 200, await require('./crypto').walletsList());
        case '/api/crypto/report':
            return sendJson(res, 200, await require('./crypto').cryptoReport(url.searchParams.get('days')));
        case '/api/crypto/portfolio':
            return sendJson(res, 200, await require('./crypto').walletsPortfolio(url.searchParams.get('days'), url.searchParams.get('ids')));
        // how far the re-read of the histories got (0 to 100%)
        case '/api/crypto/reread':
            return sendJson(res, 200, require('../crypto/portfolio').rereadStatus());
        // the icon of a coin, a chain or a token (a copy kept by the server: the page loads images only from here)
        case '/api/crypto/icon': {
            const q = url.searchParams;
            const png = await require('../crypto/icons').icon({ coin: q.get('coin'), chain: q.get('chain'), token: q.get('token'), protocol: q.get('protocol') });
            if (!png) return sendJson(res, 404, { error: 'no icon' });
            res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length, 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'private, max-age=604800' });
            return res.end(png);
        }
        // the approvals of a wallet's chains (ids: comma-separated)
        case '/api/crypto/approvals':
            return sendJson(res, 200, await require('./crypto').walletApprovals(url.searchParams.get('ids')));
        case '/api/crypto/movements': {
            const found = await require('./crypto').walletMovements(url.searchParams.get('wallet'), url.searchParams.get('days'), url.searchParams.get('direction'));
            return found ? sendJson(res, 200, found) : sendJson(res, 404, { error: 'no wallet' });
        }
        // Flows: the automatic service (src/web/flows.js)
        case '/api/flows':
            return sendJson(res, 200, await require('./flows').listFlows());
        case '/api/flows/item': {
            const item = await require('./flows').flowItem(Number(url.searchParams.get('id')));
            return item ? sendJson(res, 200, item) : sendJson(res, 404, { error: 'no flow' });
        }
        case '/api/flows/stats': {
            const store = require('../flows/store');
            const flow = await store.getFlow(Number(url.searchParams.get('id')));
            if (!flow) return sendJson(res, 404, { error: 'no flow' });
            const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 7));
            return sendJson(res, 200, await require('./flows').flowStats(flow, days));
        }
        case '/api/flows/sessions':
            return sendJson(res, 200, { sessions: await require('./flows').sessions(Number(url.searchParams.get('id')) || null, url.searchParams.get('status')) });
        case '/api/flows/session': {
            const found = await require('./flows').sessionEvents(Number(url.searchParams.get('id')));
            return found ? sendJson(res, 200, found) : sendJson(res, 404, { error: 'no session' });
        }
        case '/api/flows/leads.csv':
        case '/api/flows/export': {
            const webFlows = require('./flows');
            const id = Number(url.searchParams.get('id'));
            const csv = route.endsWith('.csv');
            const data = csv ? await webFlows.leadsCsv(id) : await webFlows.exportFlow(id);
            if (data == null) return sendJson(res, 404, { error: 'no flow' });
            const text = csv ? data : JSON.stringify(data, null, 2);
            res.writeHead(200, {
                'Content-Type': csv ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8', 'Content-Security-Policy': 'sandbox',
                'Content-Disposition': `attachment; filename="flow-${id}${csv ? '-leads.csv' : '.json'}"`, 'Content-Length': Buffer.byteLength(text)
            });
            return res.end(text);
        }
        case '/api/flows/media': {
            const media = await require('../flows/store').getMedia(url.searchParams.get('id') ?? '');
            if (!media) return sendJson(res, 404, { error: 'no media' });
            const data = await fs.promises.readFile(media.file);
            res.writeHead(200, {
                'Content-Type': media.mime, 'Content-Length': data.length, 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'private, max-age=86400',
                'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(media.name)}`
            });
            return res.end(data);
        }
        case '/api/gallery':
        case '/api/gallery/duplicates': {
            const filter = {
                chat, kind: url.searchParams.get('kind') ?? '', q: url.searchParams.get('q') ?? '',
                from: toSeconds(url.searchParams.get('from')), to: toSeconds(url.searchParams.get('to'))
            };
            if (route.endsWith('/duplicates')) return sendJson(res, 200, await duplicates(filter));
            return sendJson(res, 200, await gallery({
                ...filter, sound: url.searchParams.get('sound') ?? '', sort: url.searchParams.get('sort') ?? 'date', desc: url.searchParams.get('desc') !== '0',
                offset: toSeconds(url.searchParams.get('offset')) ?? 0, ids: url.searchParams.get('ids') === '1'
            }));
        }
        case '/api/push': {
            const endpoint = url.searchParams.get('endpoint');
            return sendJson(res, 200, { publicKey: (await webPush.vapidKeys()).publicKey, kinds: webPush.KINDS, devices: await webPush.devices(), subscription: endpoint ? await webPush.subscription(endpoint) : null });
        }
        case '/api/monitor':
            return sendJson(res, 200, await monitorOverview());
        case '/api/history/monitor': {
            const history = await lists.monitorHistory(url.searchParams.get('id'));
            return history ? sendJson(res, 200, history) : sendJson(res, 404, { error: 'not found' });
        }
        case '/api/contacts':
            return sendJson(res, 200, { people: await searchPeople(url.searchParams.get('q')).catch(() => []) });
        // The address book name of some phones (a list of phones in a setting shown as people): { phone: name|null }
        case '/api/contacts/names': {
            const { contactName } = require('../contacts');
            const phones = String(url.searchParams.get('phones') ?? '').split(',').map(p => p.replace(/\D/g, '')).filter(p => p.length >= 8).slice(0, 200);
            const names = await Promise.all(phones.map(async p => [p, contactName(await require('../client').client.getContactById(`${p}@c.us`).catch(() => null)) || null]));
            return sendJson(res, 200, { names: Object.fromEntries(names) });
        }
        case '/api/lists/aliases':
            return sendJson(res, 200, await lists.aliases());
        case '/api/lists/schedule':
            return sendJson(res, 200, await lists.schedule());
        // 🏖️ Away: the /away period, the history (src/web/away.js) and the inbox of what arrived
        case '/api/away':
            return sendJson(res, 200, await require('./away').overview());
        case '/api/away/inbox':
            return sendJson(res, 200, await require('./away').inbox(Object.fromEntries(['period', 'kind', 'q', 'chat']
                .map(k => [k, url.searchParams.get(k) ?? undefined]))));
        case '/api/forwards':
            return sendJson(res, 200, await require('./forwards').forwardsOverview(Math.min(365, Math.max(1, toSeconds(url.searchParams.get('days')) || 30))));
        case '/api/forwards/history':
            return sendJson(res, 200, await require('./forwards').forwardsHistory(Object.fromEntries(['kind', 'dest', 'origin', 'type', 'q', 'days', 'page']
                .map(k => [k, url.searchParams.get(k) ?? undefined]))));
        case '/api/groups':
            return sendJson(res, 200, await require('./groups').overview());
        case '/api/groups/detail':
            return sendJson(res, 200, await require('./groups').detail({ chatId: url.searchParams.get('id') }));
        case '/api/groups/photo':
            return sendJson(res, 200, await require('./groups').photo({ chatId: url.searchParams.get('id') }));
        case '/api/forward-lists':
            return sendJson(res, 200, await require('./forwardLists').overview());
        case '/api/forward-lists/sent':
            return sendJson(res, 200, await require('./forwardLists').sent(Object.fromEntries(['days', 'list', 'dest', 'status', 'q', 'page']
                .map(k => [k, url.searchParams.get(k) ?? undefined]))));
        case '/api/stats':
            return sendJson(res, 200, await statsData(toSeconds(url.searchParams.get('days'))));
        case '/api/lists/settings':
            return sendJson(res, 200, lists.settings());
        // X-Offline: 1 → the service worker may keep it for the page offline (never a note of a protected tag)
        case '/api/notes/tags':
            res.setHeader('X-Offline', '1');
            return sendJson(res, 200, { tags: await webNotes.listTags(token) });
        case '/api/notes': {
            const notes = await webNotes.listNotes(token, url.searchParams.get('tag') ?? '', url.searchParams.get('q') ?? '');
            if (!notes.some(n => n.protected && !n.locked)) res.setHeader('X-Offline', '1');
            return sendJson(res, 200, { notes });
        }
        case '/api/notes/media': {
            const media = await webNotes.noteMedia(token, toSeconds(url.searchParams.get('id')));
            if (!media) return sendJson(res, 404, { error: 'no media' });
            if (media.locked) return sendJson(res, 403, { error: 'locked' });
            // Pictures, videos and audio play on the page (Range, so the player can seek); the rest, and ?download, is a download
            const inline = /^(?:image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm|quicktime|3gpp)|audio\/(?:ogg|mpeg|mp4|aac|wav|webm))$/.test(media.mime) && !url.searchParams.has('download');
            const headers = {
                'Content-Type': inline ? media.mime : 'application/octet-stream', 'Accept-Ranges': 'bytes',
                'Content-Security-Policy': 'sandbox', 'Cache-Control': 'private, no-store',
                'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(media.name)}`,
                ...(media.open ? { 'X-Offline': '1' } : {})
            };
            const range = parseRange(req.headers.range, media.buffer.length);
            if (req.headers.range && !range) {
                res.writeHead(416, { 'Content-Range': `bytes */${media.buffer.length}` });
                return res.end();
            }
            if (range) {
                res.writeHead(206, { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${media.buffer.length}`, 'Content-Length': range.end - range.start + 1 });
                return res.end(media.buffer.subarray(range.start, range.end + 1));
            }
            res.writeHead(200, { ...headers, 'Content-Length': media.buffer.length });
            return res.end(media.buffer);
        }
        case '/api/notes/pdf': {
            const result = await webNotes.notesPdf(token, url.searchParams.get('tag') ?? '');
            if (!result) return sendJson(res, 404, { error: 'no notes to export' });
            res.writeHead(200, {
                'Content-Type': 'application/pdf', 'Content-Length': result.pdf.length, 'Cache-Control': 'private, no-store',
                'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.name)}`,
                'X-Skipped-Locked': result.skipped.join(',')
            });
            return res.end(result.pdf);
        }
        default:
            return sendJson(res, 404, { error: 'not found' });
    }
}

async function handle(req, res) {
    securityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    // the texts the server writes (setting descriptions, errors...) in the language picked on the page (PT/EN)
    const pageLang = { pt: 'pt_BR', en: 'en_US' }[String(req.headers['x-zapbot-lang'] ?? '')] ?? null;
    if (url.pathname.startsWith('/api/')) return withLanguageScope(() => api(req, res, url), pageLang);

    // <web>/qr: the direct address the terminal and the email give for the WhatsApp QR Code (Health, after the login)
    if (url.pathname === '/qr' && ['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(302, { Location: '/?view=health' });
        return res.end();
    }
    const file = STATIC[url.pathname];
    if (!file || !['GET', 'HEAD'].includes(req.method)) return sendJson(res, 404, { error: 'not found' });
    // Someone opened the page and is not logged in: a ⚠️ in your private chat (with the flood limits of notifyWeb)
    if (url.pathname === '/' && req.method === 'GET' && !sessionOf(req) && getSetting('zapbot.web.warnAccess')) {
        notifyWeb('access', { address: clientAddress(req), agent: agentOf(req) }).catch(() => {});
    }
    if (file[0] !== 'index.html') return sendAsset(req, res, file, url.searchParams.get('v'));
    const page = await fs.readFile(path.join(PUBLIC_DIR, file[0]), 'utf8');
    // The scripts and the style with their version (/app.js?v=<hash>): cached for good, a deploy changes the address
    const versioned = await Promise.all([...page.matchAll(/(?:src|href)="(\/[\w.-]+\.(?:js|css))"/g)]
        .filter(([, asset]) => STATIC[asset]).map(async ([, asset]) => [asset, (await loadAsset(STATIC[asset][0])).version]));
    let html = page;
    for (const [asset, version] of versioned) html = html.replace(`="${asset}"`, `="${asset}?v=${version}"`);
    // The title of the tab tells which version is running: "ZapBot 1.0.25 (devel) (git+454e038/HEAD)"
    const body = Buffer.from(html.replace('<title>ZapBot</title>', `<title>ZapBot ${escapeHtml(versionWithCommit())}</title>`));
    res.writeHead(200, { 'Content-Type': file[1], 'Content-Length': body.length });
    return res.end(req.method === 'HEAD' ? undefined : body);
}

/*
 * The scripts, the style and the icons: read once (they only change with a deploy, which restarts the process), kept
 * compressed (brotli, else gzip, as the browser takes it). Asked by the versioned address the page writes
 * (/app.js?v=<hash>): cached by the browser for a year, without asking again (a deploy changes the hash, so the
 * address). Without it, or with an old one: revalidated by ETag (a 304).
 */
const assets = new Map();
async function loadAsset(name) {
    if (!assets.has(name)) {
        const raw = await fs.readFile(path.join(PUBLIC_DIR, name));
        const text = /\.(js|css|webmanifest)$/.test(name);
        const version = crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 12);
        assets.set(name, {
            raw, version, etag: `"${version}"`,
            gzip: text ? zlib.gzipSync(raw, { level: 9 }) : null,
            br: text ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : null
        });
    }
    return assets.get(name);
}

async function sendAsset(req, res, [name, type], askedVersion = null) {
    const { raw, gzip, br, etag, version } = await loadAsset(name);
    res.setHeader('Cache-Control', askedVersion === version ? 'private, max-age=31536000, immutable' : 'no-cache');
    res.setHeader('ETag', etag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === etag) {
        res.writeHead(304);
        return res.end();
    }
    const accepts = String(req.headers['accept-encoding'] ?? '');
    const encoding = br && /\bbr\b/.test(accepts) ? 'br' : gzip && /\bgzip\b/.test(accepts) ? 'gzip' : null;
    const body = encoding === 'br' ? br : encoding === 'gzip' ? gzip : raw;
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, ...(encoding ? { 'Content-Encoding': encoding } : {}) });
    return res.end(req.method === 'HEAD' ? undefined : body);
}

function createServer() {
    return http.createServer((req, res) => {
        handle(req, res).catch((err) => {
            if (!err.status) printError('Web:', err.message);
            if (!res.headersSent) sendJson(res, err.status ?? 500, { error: err.status ? err.message : 'internal error' });
            else res.end();
        });
    });
}

let server = null;
let listening = false;

/*
 * The label of this instance (zapbot.web.label, else ZAPBOT_WEB_LABEL): on the login, the tab and the side menu. None:
 * the name of the Docker instance (ZAPBOT_INSTANCE, from docker-compose.yml), unless it is the default one (zapbot)
 */
function webLabel() {
    return require('../util/label').instanceLabel();
}

/**
 * The address to open the interface at: zapbot.web.url (or ZAPBOT_WEB_URL, from config/default.env), else the first
 * address of the machine with the port (inside Docker, set the url: the container does not know the server's IP).
 */
function webUrl() {
    const configured = String(getSetting('zapbot.web.url') || process.env.ZAPBOT_WEB_URL || '').trim().replace(/\/+$/, '');
    // behind the nginx of the image, its port only speaks HTTPS: an http:// there would be a dead link
    const tlsPort = process.env.ZAPBOT_WEB_TLS_PORT;
    if (configured && tlsPort) {
        try {
            const url = new URL(configured);
            if (url.protocol === 'http:' && url.port === String(tlsPort)) return configured.replace(/^http:/i, 'https:');
        } catch { /* not a URL: as it is */ }
    }
    if (configured) return configured;
    const lan = () => Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal)?.address ?? 'localhost';
    // behind the nginx of the image (ZAPBOT_WEB_TLS): the address is its HTTPS port, not the one of Node
    if (process.env.ZAPBOT_WEB_TLS_PORT) return `https://${lan()}:${process.env.ZAPBOT_WEB_TLS_PORT}`;
    const host = process.env.ZAPBOT_WEB_HOST || getSetting('zapbot.web.host');
    const port = envOuSetting('ZAPBOT_WEB_PORT', 'zapbot.web.port');
    if (host !== '0.0.0.0' && host !== '::') return `http://${host}:${port}`;
    return `http://${lan()}:${port}`;
}

const isWebRunning = () => listening;

// Called in app.js: turns on with zapbot.web.enabled and a zapbot.web.password
async function startWeb() {
    await dbReady;
    if (server) return server;
    // ZAPBOT_WEB_ENABLED (true/false) has priority over the setting; empty: the setting
    if (!envOuSetting('ZAPBOT_WEB_ENABLED', 'zapbot.web.enabled')) return null;
    // ZAPBOT_WEB_HOST (the Docker image sets 0.0.0.0, and the compose keeps the published port on the host's 127.0.0.1)
    const host = process.env.ZAPBOT_WEB_HOST || getSetting('zapbot.web.host');
    const port = envOuSetting('ZAPBOT_WEB_PORT', 'zapbot.web.port');
    server = createServer();
    const instance = server;
    const clear = () => {
        if (server !== instance) return;
        server = null;
        listening = false;
    };
    instance.on('error', err => { clear(); printError('Web:', err.message); });
    instance.on('close', clear);
    server.listen(port, host, () => {
        listening = true;
        const behind = process.env.ZAPBOT_WEB_TLS_PORT ? `, behind the HTTPS of nginx on ${process.env.ZAPBOT_WEB_TLS_PORT}` : '';
        const label = webLabel();
        printInfo(`Web${label ? ` [${label}]` : ''}: listening on http://${host}:${port}${behind} (open it at ${webUrl()})`);
        // The first boot (no login nor password yet): the single-use link to choose them, in the log and by email
        if (webSetup.needsSetup()) announceSetup('first boot');
        if (host !== '127.0.0.1' && host !== 'localhost') {
            printInfo('Web: listening outside localhost: put an HTTPS proxy in front and keep the password strong');
        }
    });
    return server;
}

// Forgets the sessions and the blocks (the tests)
// A new setup link: the log (with a banner) and, when the SMTP is set, the email (not with zapbot.web.alertsLogOnly)
function announceSetup(reason) {
    const link = webSetup.issueSetupLink(webUrl(), reason);
    webSetup.printSetupBanner(link.url);
    if (!require('./alert').logOnly()) require('../email').alertPerEmail('🔐 ZapBot web', t('web.alert.setupLink', { url: link.url }), { force: true }).catch(() => {});
    return link;
}

const resetWeb = () => { destroySessions(); attempts.clear(); lastTotpStep = -1; pendingTotp.clear(); webSetup.reset(); webNotes.reset(); require('./alert').reset(); require('./data').resetNames(); };

async function stopWeb() {
    destroySessions();
    const instance = server;
    if (!instance) return;
    await new Promise((resolve, reject) => {
        instance.close(err => {
            if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') reject(err);
            else resolve();
        });
        instance.closeAllConnections();
    });
}

module.exports = {
    activeSessions, announceSetup, createServer, destroySessions, isWebRunning, resetWeb, startWeb, stopWeb, webUrl
};

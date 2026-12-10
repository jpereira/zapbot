/*
 * cache/cookies.txt: the cookies of the sites that yt-dlp passes on (/get, /sticker, /stt), for what only opens with a
 * login (X's sensitive posts, Instagram, an age-restricted video). Made by scripts/get-cookie.sh + make cookies, or
 * sent in the web (Settings › 🔌 Integrations › 🍪 Cookies).
 *
 * The Netscape format: one cookie per line, 7 fields split by tabs (domain, subdomains, path, secure, expiry, name,
 * value); "#HttpOnly_" before the domain is still a cookie, the other "#" lines are comments. Nothing here shows a
 * value: only the sites, how many and whether the login cookie is there.
 */

const fs = require('fs');
const path = require('path');

const { CACHE_DIR } = require('./constants');

const FILE = path.join(CACHE_DIR, 'cookies.txt');
const HEADER = '# Netscape HTTP Cookie File\n# ZapBot: the cookies of the sites for yt-dlp (/get). Keep it private.\n';
const MAX_BYTES = 2 * 1024 * 1024;

// The cookie of a logged-in session, per site: without it the file has only the anonymous ones
const LOGIN_COOKIE = {
    'x.com': ['auth_token'], 'twitter.com': ['auth_token'], 'instagram.com': ['sessionid'], 'facebook.com': ['c_user'],
    'youtube.com': ['LOGIN_INFO', '__Secure-3PSID', 'SID'], 'tiktok.com': ['sessionid'], 'reddit.com': ['reddit_session', 'token_v2']
};

class CookieError extends Error {}

// api.x.com, .www.x.com → x.com (the last two labels: enough for the sites yt-dlp uses)
const siteOf = (domain) => String(domain).replace(/^#HttpOnly_/i, '').replace(/^\./, '').toLowerCase().split('.').slice(-2).join('.');

/**
 * The cookie lines of a text. A line that is not a comment nor a cookie makes it invalid (it is not this format).
 * @returns {{ site: string, name: string, expires: number, line: string }[]}
 */
function parse(text) {
    const cookies = [];
    const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
    lines.forEach((raw, i) => {
        const line = raw.replace(/\s+$/, '');
        if (!line.trim() || (line.startsWith('#') && !/^#HttpOnly_/i.test(line))) return;
        const fields = line.split('\t');
        if (fields.length < 7 || !/\./.test(fields[0]) || !/^\d+$/.test(fields[4] || '0') || !fields[5]) {
            throw new CookieError(`line ${i + 1}`);
        }
        cookies.push({ site: siteOf(fields[0]), name: fields[5], expires: Number(fields[4] || 0), line });
    });
    return cookies;
}

function read() {
    try {
        return parse(fs.readFileSync(FILE, 'utf8'));
    } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
    }
}

/** What the file has, per site (no value): { exists, size, mtime, sites: [{ site, count, expired, login }] } */
function summary() {
    let stat;
    try {
        stat = fs.statSync(FILE);
    } catch {
        return { exists: false, sites: [] };
    }
    let cookies;
    try {
        cookies = read() ?? [];
    } catch {
        return { exists: true, invalid: true, size: stat.size, mtime: stat.mtimeMs, sites: [] };
    }
    const now = Date.now() / 1000;
    const bySite = new Map();
    for (const c of cookies) {
        const s = bySite.get(c.site) ?? { site: c.site, count: 0, expired: 0, names: new Set() };
        s.count++;
        if (c.expires && c.expires < now) s.expired++;
        else s.names.add(c.name);
        bySite.set(c.site, s);
    }
    const sites = [...bySite.values()].sort((a, b) => a.site.localeCompare(b.site)).map(({ names, ...s }) => ({
        ...s, login: LOGIN_COOKIE[s.site] ? LOGIN_COOKIE[s.site].some(n => names.has(n)) : null
    }));
    return { exists: true, size: stat.size, mtime: stat.mtimeMs, sites };
}

// Written whole and only then renamed: yt-dlp never reads half a file; 600, it is the sessions of your accounts
function write(cookies) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const temp = `${FILE}.${process.pid}.tmp`;
    fs.writeFileSync(temp, HEADER + cookies.map(c => c.line).join('\n') + '\n', { mode: 0o600 });
    fs.renameSync(temp, FILE);
    fs.chmodSync(FILE, 0o600);
}

/**
 * Saves the cookies of a text. merge: the sites of the new text replace the same sites of the file, the others stay
 * (a file of one site does not erase the rest); otherwise the text is the whole file.
 * @returns {{ sites: string[], count: number }} the sites and cookies of the text
 */
function save(text, { merge = true } = {}) {
    if (Buffer.byteLength(String(text ?? '')) > MAX_BYTES) throw new CookieError('too big');
    const fresh = parse(text);
    if (!fresh.length) throw new CookieError('empty');
    const sites = [...new Set(fresh.map(c => c.site))];
    const kept = merge ? (read() ?? []).filter(c => !sites.includes(c.site)) : [];
    write([...kept, ...fresh]);
    return { sites: sites.sort(), count: fresh.length };
}

/** Takes the cookies of some sites out; the last one out deletes the file. */
function removeSites(sites) {
    const out = new Set(sites.map(s => String(s).toLowerCase()));
    const left = (read() ?? []).filter(c => !out.has(c.site));
    if (left.length) write(left);
    else removeAll();
    return { left: left.length };
}

function removeAll() {
    fs.rmSync(FILE, { force: true });
}

// yt-dlp's options: the file, when there is one
const ytDlpArgs = () => (fs.existsSync(FILE) ? ['--cookies', FILE] : []);

module.exports = { CookieError, FILE, MAX_BYTES, parse, removeAll, removeSites, save, siteOf, summary, ytDlpArgs };

/*
 * The tools of the Settings tabs (manage section "tool"): what each tab tries or shows besides its settings.
 *
 *   ai          the OpenAI key tried (the models it sees), the credit (gpt.credit.total minus the spend of the Costs
 *               API since gpt.credit.since, with the admin key)
 *   tts         a voice note with the voice of the tts.* settings (or of the sliders, not saved), local or ChatGPT's
 *   stt         a recording of the browser transcribed with the stt.* settings
 *   rpc         each DeFi RPC/API and the explorer keys asked once: ok, the time, the error
 *   data        how much each cache.* retention would remove with N days (counted, nothing removed); the backups
 *   backupNow   a backup now
 *   api         the API and the MCP: on, the address, a curl and the MCP config ready (the key masked)
 *   apiKey      a new API key (saved; shown once)
 *   debug       the debug.filter (or a /regex/ typed) against the last messages
 *   cookies     the sites of cache/cookies.txt (no value): how many, the login cookie, the expired ones
 *   cookiesRemove  takes sites out of it (or all: deletes the file); sending one is POST /api/settings/cookies
 */
const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');

const { getSetting, setSetting } = require('../settings');
const { dbAll, dbGet } = require('../db');

const DAY_MS = 86_400_000;
const TIMEOUT_MS = 8000;

class ToolError extends Error {}

const mask = (key) => (key ? `${key.slice(0, 4)}…${key.slice(-4)}` : '');
const ms = (start) => Date.now() - start;

/* 🧠 AI */
async function ai({ models = false } = {}) {
    const chat = require('../openaiChat');
    const out = { key: Boolean(chat.keyOpenAi()), admin: Boolean(chat.keyAdminOpenAi()), model: getSetting('gpt.api.model'),
        credit: { total: getSetting('gpt.credit.total') || null, since: getSetting('gpt.credit.since') || null, used: null } };
    if (models && out.key) {
        const start = Date.now();
        try {
            const list = await chat.listModels({ cmd: '/gpt' });
            out.test = { ok: true, ms: ms(start), count: list.length };
            out.models = list.filter(id => /^(gpt|o\d|chatgpt|dall-e|tts|whisper)/.test(id));
        } catch (err) {
            out.test = { ok: false, ms: ms(start), error: chat.errorOpenAi(err, '/gpt') };
        }
    }
    if (out.admin && out.credit.total) {
        const since = out.credit.since ? Math.floor(Date.parse(out.credit.since) / 1000) : Math.floor(Date.now() / 1000) - 180 * 86400;
        try {
            const read = await chat.queryCosts({ cmd: '/gpt', since });
            out.credit.used = read.reduce((t, b) => t + (b.results ?? []).reduce((s, r) => s + Number(r.amount?.value ?? 0), 0), 0);
        } catch (err) {
            out.credit.error = chat.errorOpenAi(err, '/gpt');
        }
    }
    return out;
}

/* 🎙️ the voice: a voice note (Ogg/Opus, in base64) */
async function tts({ text, engine, speed, pitch, volume, voice }) {
    const { readVoiceOptions } = require('../ttsVoice');
    const { speakTtsLine } = require('../commands/tts');
    const words = String(text ?? '').trim().slice(0, 300);
    if (!words) throw new ToolError('text: type something to hear');
    const kind = ['local', 'gpt'].includes(engine) ? engine : getSetting('tts.engine');
    const given = new Set();
    const opt = {};
    for (const [name, value] of Object.entries({ speed, pitch, volume, voice })) {
        if (value == null || value === '') continue;
        given.add(name);
        opt[name] = value;
    }
    let options;
    try { options = readVoiceOptions({ given, opt }, kind); } catch (err) { throw new ToolError(err.message); }
    const start = Date.now();
    const audio = await speakTtsLine({ text: words, engine: kind, voice: options });
    return { ok: true, engine: kind, ms: ms(start), audio: audio.toString('base64'), mime: 'audio/ogg' };
}

async function stt({ audio, mime }) {
    const data = String(audio ?? '');
    if (!data || data.length > 8 * 1024 * 1024) throw new ToolError('audio: a recording of up to a few minutes');
    const type = String(mime ?? 'audio/webm').split(';')[0];
    const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm';
    const start = Date.now();
    if (getSetting('stt.engine') === 'gpt') {
        const { transcribeAudio } = require('../openaiChat');
        const text = await transcribeAudio({ cmd: '/stt', audio: { data, mimetype: type, file: `voice.${ext}` }, language: getSetting('stt.language') });
        return { ok: true, engine: 'gpt', ms: ms(start), text };
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zapbot-sttweb-'));
    try {
        const file = path.join(dir, `voice.${ext}`);
        await fs.writeFile(file, Buffer.from(data, 'base64'));
        const r = await require('../transcription').transcribeFile(file);
        return { ok: true, engine: 'local', ms: ms(start), text: r.text, language: r.language, duration: r.duration };
    } finally {
        await fs.remove(dir);
    }
}

/* 💰 the RPCs and the APIs of DeFi and of the wallets */
async function probe(name, url, run) {
    if (!url) return { name, url: '', ok: null };
    const start = Date.now();
    try {
        const detail = await run(url);
        return { name, url, ok: true, ms: ms(start), detail };
    } catch (err) {
        return { name, url, ok: false, ms: ms(start), error: err.response ? `HTTP ${err.response.status}` : (err.code ?? err.message) };
    }
}
const evm = async (url) => {
    const { data } = await axios.post(url, { jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }, { timeout: TIMEOUT_MS });
    if (!data?.result) throw new Error(data?.error?.message ?? 'no block');
    return `block ${parseInt(data.result, 16).toLocaleString('en-US')}`;
};
const graphql = async (url) => {
    const { data } = await axios.post(url, { query: '{ __typename }' }, { timeout: TIMEOUT_MS });
    if (data?.errors?.length && !data.data) throw new Error(data.errors[0].message);
    return 'GraphQL';
};
async function rpc() {
    const g = (key) => String(getSetting(key) ?? '').trim();
    const checks = [
        probe('Ethereum', g('defi.ethereum.rpc'), evm),
        probe('Base', g('defi.base.rpc'), evm),
        probe('HyperEVM', g('defi.hyperevm.rpc'), evm),
        probe('Solana', g('defi.solana.rpc'), async (url) => {
            const { data } = await axios.post(url, { jsonrpc: '2.0', id: 1, method: 'getSlot' }, { timeout: TIMEOUT_MS });
            if (data?.result == null) throw new Error(data?.error?.message ?? 'no slot');
            return `slot ${Number(data.result).toLocaleString('en-US')}`;
        }),
        probe('Aptos', g('defi.aptos.rpc'), async (url) => {
            const { data } = await axios.get(url.replace(/\/+$/, ''), { timeout: TIMEOUT_MS });
            return `ledger ${Number(data?.ledger_version ?? 0).toLocaleString('en-US')}`;
        }),
        probe('Aptos indexer', g('defi.aptos.indexer'), graphql),
        probe('Morpho API', g('defi.morpho.api'), graphql),
        probe('Etherscan', g('wallets.etherscan.key') && 'https://api.etherscan.io/v2/api', async (url) => {
            const { data } = await axios.get(url, { params: { chainid: 1, module: 'stats', action: 'ethsupply', apikey: g('wallets.etherscan.key') }, timeout: TIMEOUT_MS });
            if (String(data?.status) !== '1') throw new Error(String(data?.result ?? data?.message ?? 'refused'));
            return `key ${mask(g('wallets.etherscan.key'))}`;
        }),
        probe('Blockscout', g('wallets.blockscout.key') && 'https://eth.blockscout.com/api/v2/stats', async (url) => {
            await axios.get(url, { params: { apikey: g('wallets.blockscout.key') }, timeout: TIMEOUT_MS });
            return `key ${mask(g('wallets.blockscout.key'))}`;
        })
    ];
    return { ok: true, results: await Promise.all(checks) };
}

/* 🗄️ the data: what each retention would remove (counted, nothing removed), and the backups */
async function data({ days = {} } = {}) {
    const now = Date.now();
    const pick = (key) => {
        const n = Number(days[key]);
        return Number.isFinite(n) && n >= 0 ? n : getSetting(key);
    };
    const count = async (sql, params) => (await dbGet(sql, params))?.n ?? 0;
    const media = await dbAll('SELECT media_path FROM messages WHERE revoked = 0 AND media_path IS NOT NULL AND timestamp < ? LIMIT 20000',
        [now - pick('cache.messageMediaRetentionDays') * DAY_MS]);
    let mediaBytes = 0;
    for (const row of media) mediaBytes += await fs.stat(row.media_path).then(s => s.size).catch(() => 0);
    const retention = [
        { key: 'cache.messageRetentionDays', days: pick('cache.messageRetentionDays'),
            rows: await count('SELECT COUNT(*) AS n FROM messages WHERE revoked = 0 AND timestamp < ?', [now - pick('cache.messageRetentionDays') * DAY_MS]),
            total: await count('SELECT COUNT(*) AS n FROM messages WHERE revoked = 0') },
        { key: 'cache.messageMediaRetentionDays', days: pick('cache.messageMediaRetentionDays'), rows: media.length, bytes: mediaBytes,
            total: await count('SELECT COUNT(*) AS n FROM messages WHERE media_path IS NOT NULL') },
        { key: 'cache.revokedRetentionDays', days: pick('cache.revokedRetentionDays'),
            rows: await count('SELECT COUNT(*) AS n FROM messages WHERE revoked = 1 AND COALESCE(revoked_at, timestamp) < ?', [now - pick('cache.revokedRetentionDays') * DAY_MS]),
            total: await count('SELECT COUNT(*) AS n FROM messages WHERE revoked = 1') },
        { key: 'cache.editedRetentionDays', days: pick('cache.editedRetentionDays'),
            rows: await count('SELECT COUNT(*) AS n FROM message_edits WHERE edited_at < ?', [now - pick('cache.editedRetentionDays') * DAY_MS]),
            total: await count('SELECT COUNT(*) AS n FROM message_edits') },
        { key: 'cache.reactionRetentionDays', days: pick('cache.reactionRetentionDays'),
            rows: await count('SELECT COUNT(*) AS n FROM reactions WHERE reacted_at < ?', [now - pick('cache.reactionRetentionDays') * DAY_MS]),
            total: await count('SELECT COUNT(*) AS n FROM reactions') }
    ];
    const backup = require('../backup');
    const list = await backup.listBackups();
    const backups = {
        enabled: Boolean(getSetting('backup.enabled')), count: list.length, keep: getSetting('backup.keep'),
        bytes: list.reduce((n, b) => n + b.bytes + (b.notesBytes ?? 0) + (b.contactsBytes ?? 0) + (b.flowsBytes ?? 0), 0),
        last: list[0] ? { name: list[0].name, at: list[0].createdAt, bytes: list[0].bytes, reason: list[0].reason } : null,
        next: getSetting('backup.enabled') ? backup.nextBackupDaily(now, Boolean(list[0] && new Date(list[0].createdAt).toDateString() === new Date(now).toDateString())) : null
    };
    return { ok: true, retention, backups };
}

async function backupNow() {
    const backup = require('../backup');
    const start = Date.now();
    const made = await backup.createBackup(backup.REASONS.manual);
    return { ok: true, ms: ms(start), name: made?.name ?? null };
}

/* 🔌 the API and the MCP */
function api({ host = '' } = {}) {
    const key = String(getSetting('zapbot.api.key') ?? '');
    const port = getSetting('zapbot.api.port');
    const where = String(host || getSetting('zapbot.api.host') || '127.0.0.1').replace(/:\d+$/, '').replace(/^0\.0\.0\.0$/, '127.0.0.1');
    const base = `http://${where}:${port}`;
    const shown = key ? mask(key) : '<zapbot.api.key>';
    return {
        ok: true, enabled: Boolean(getSetting('zapbot.api.enabled')), mcp: Boolean(getSetting('zapbot.mcp.enabled')), hasKey: Boolean(key), base, keyShown: shown,
        curl: [`curl -s ${base}/status -H 'Authorization: Bearer ${shown}'`,
            `curl -s ${base}/send -H 'Authorization: Bearer ${shown}' -H 'Content-Type: application/json' -d '{"to":"me","text":"oi do curl"}'`],
        mcpConfig: JSON.stringify({ mcpServers: { zapbot: { type: 'http', url: `${base}/mcp`, headers: { Authorization: `Bearer ${shown}` } } } }, null, 2)
    };
}

async function apiKey() {
    const key = crypto.randomBytes(24).toString('base64url');
    await setSetting('zapbot.api.key', key);
    return { ok: true, key };
}

/* 🐞 the debug filter against the last messages */
async function debug({ filter } = {}) {
    const { compileFilterDebug } = require('../debugOptions');
    const text = String(filter ?? getSetting('debug.filter') ?? '');
    let re;
    try { re = compileFilterDebug(text); } catch (err) { throw new ToolError(err.message); }
    const rows = await dbAll('SELECT chat_name, body, timestamp FROM messages WHERE body IS NOT NULL AND body <> \'\' ORDER BY timestamp DESC LIMIT 200');
    const lines = rows.map(r => ({ chat: r.chat_name ?? '', text: String(r.body).slice(0, 160), at: r.timestamp, match: re ? re.test(String(r.body)) : true }));
    return { ok: true, filter: text, lines: lines.slice(0, 60), matched: lines.filter(l => l.match).length, total: lines.length };
}

/* 🍪 the cookies of the sites for yt-dlp (src/cookies.js): what the file has, never a value */
function cookies() {
    return { ok: true, ...require('../cookies').summary() };
}

function cookiesRemove({ sites, all } = {}) {
    const jar = require('../cookies');
    if (all === true) jar.removeAll();
    else if (Array.isArray(sites) && sites.length) jar.removeSites(sites.filter(s => typeof s === 'string').slice(0, 200));
    else throw new ToolError('sites: at least one');
    return { ok: true, ...jar.summary() };
}

/** POST /api/settings/cookies: { text, merge } (a cookies.txt sent or pasted) */
function cookiesSave({ text, merge } = {}) {
    const jar = require('../cookies');
    try {
        const saved = jar.save(String(text ?? ''), { merge: merge !== false });
        return { ok: true, saved, ...jar.summary() };
    } catch (err) {
        if (err instanceof jar.CookieError) throw new ToolError(err.message);
        throw err;
    }
}

module.exports = { ToolError, tools: { ai, tts, stt, rpc, data, backupNow, api, apiKey, debug, cookies, cookiesRemove, cookiesSave } };

/*
 * /away: the automatic reply while you are away, like the vacation reply of an email client. One period at a time
 * (table away_periods); every message that arrives in it is logged (table away_log), answered or not, for the inbox
 * of the web, /away -inbox and the digests.
 *
 *   window      the time the reply is on: start → end (no start: now; no end: until /away -off), or, with a
 *               repetition (-r weekdays 19h 8h), each day's window inside it ("out of office hours")
 *   reply       private: any message; group: only a mention of you (@ or a reply to your message), in the groups of
 *               -groups (none: all). At most one reply per person (per chat) every `every` (1h: 100 messages from
 *               01:00 to 01:59 get one reply; one at 02:00 gets another). 0: once in the whole period
 *   never       the -skip people and groups, the commands (/...), the status, channels, broadcasts, yours
 *   urgent      the urgent word (URGENTE, URGENT...) in a private message or a mention: you are told on WhatsApp,
 *               by email and on the phone (web push), it is forwarded, and the person gets "I told them now"
 *   forward     to people, groups or emails (the /bot +f delivery: an email gathers them), what -forward-only says
 *               (private, mentions, groups); a reply of the substitute on a forwarded message goes back to the
 *               person (forward_log, src/botForward.js), unless forwardReply is off
 *   digests     an email: every day at digestHour and/or when the window ends ("welcome back"); the end also
 *               comes to your private chat as a short summary
 *   about       your WhatsApp "about" changes while the window is on, and comes back after
 */
const { getSetting } = require('./settings');
const { printError, printInfo } = require('./log');
const { t, inOwnerLanguage } = require('./i18n');
const { withoutAccents } = require('./util/format');
const { fmtWhen, instantInBrasilia, partsInBrasilia, readHour } = require('./util/when');
const { maskPhones } = require('./util/phone');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const PREVIEW = 300;
const KINDS = ['private', 'mentions', 'groups'];
// The urgent word in every language: any of them counts (the setting's, or the bot language's, is the one suggested)
const URGENT_WORDS = ['urgente', 'urgent', 'urgencia', 'urgency', 'emergencia', 'emergency'];
// The days of a repetition: daily, weekdays, weekend, or a list (mon,wed,fri / seg,qua,sex)
const REPEAT_DAYS = {
    daily: [0, 1, 2, 3, 4, 5, 6], weekdays: [1, 2, 3, 4, 5], weekend: [0, 6],
    diario: [0, 1, 2, 3, 4, 5, 6], todos: [0, 1, 2, 3, 4, 5, 6], uteis: [1, 2, 3, 4, 5], util: [1, 2, 3, 4, 5], fds: [0, 6]
};
const DAY_NAMES = {
    sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
    dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6
};

const db = () => require('./db');

/** The config of a new period: the settings' defaults */
function defaultConfig() {
    return {
        every: getSetting('away.everyMinutes') * MINUTE,
        skip: [], groups: [], contactsOnly: false,
        forward: [], forwardOnly: ['private', 'mentions'], forwardReply: true,
        digest: getSetting('away.digest'), digestTo: '',
        urgent: '', about: '', repeat: null, header: ''
    };
}

const parse = (row) => (row ? { ...row, config: { ...defaultConfig(), ...JSON.parse(row.config || '{}') } } : null);

/** The period not ended yet (scheduled, on, or waiting for its window), or null */
async function current() {
    await db().dbReady;
    return parse(await db().dbGet('SELECT * FROM away_periods WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1'));
}

const periodById = async (id) => parse(await db().dbGet('SELECT * FROM away_periods WHERE id = ?', [id]));

async function history(limit = 20) {
    await db().dbReady;
    const rows = await db().dbAll(`SELECT p.*, (SELECT COUNT(*) FROM away_log l WHERE l.period_id = p.id) AS total,
        (SELECT COUNT(*) FROM away_log l WHERE l.period_id = p.id AND l.action IN ('replied', 'urgent')) AS replied,
        (SELECT COUNT(*) FROM away_log l WHERE l.period_id = p.id AND l.forwarded = 1) AS forwarded,
        (SELECT COUNT(*) FROM away_log l WHERE l.period_id = p.id AND l.urgent = 1) AS urgent
        FROM away_periods p ORDER BY p.id DESC LIMIT ?`, [limit]);
    return rows.map(parse);
}

/* ---------- the window ---------- */

// "19h", "19:30", "8h" → minutes of the day
function minutesOf(text) {
    const h = readHour(String(text ?? '').trim());
    return h ? h.h * 60 + h.m : null;
}
const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** "weekdays 19h 8h" → { days, from, to } (minutes), or null */
function readRepeat(words) {
    const [which, from, to] = words;
    const key = withoutAccents(which ?? '');
    let days = REPEAT_DAYS[key];
    if (!days) {
        const list = key.split(',').map(d => DAY_NAMES[d.slice(0, 3)]);
        days = list.length && list.every(d => d !== undefined) ? [...new Set(list)].sort() : null;
    }
    const start = minutesOf(from);
    const end = minutesOf(to);
    // from = to (0h 0h): the whole day
    if (!days || start === null || end === null) return null;
    return { days, from: start, to: end };
}

/*
 * The window of a repetition around `now`: the one that contains it, or null. It starts on a listed day at `from`
 * and ends at `to` (the next day when `to` comes before `from`: 19h → 8h)
 */
function repeatWindow(repeat, now) {
    const today = partsInBrasilia(now);
    for (const back of [0, 1]) {
        const day = new Date(Date.UTC(today.year, today.mes - 1, today.day - back));
        if (!repeat.days.includes(day.getUTCDay())) continue;
        const [y, m, d] = [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()];
        const start = instantInBrasilia(y, m, d, Math.floor(repeat.from / 60), repeat.from % 60);
        const crosses = repeat.to <= repeat.from;
        const end = instantInBrasilia(y, m, d + (crosses ? 1 : 0), Math.floor(repeat.to / 60), repeat.to % 60);
        if (now >= start && now < end) return { start, end };
    }
    return null;
}

// The next window of a repetition after `now` (its start and end), within 8 days
function nextRepeatWindow(repeat, now) {
    for (let step = 0; step < 8 * 24 * 4; step++) {
        const at = now + step * 15 * MINUTE;
        const w = repeatWindow(repeat, at);
        if (w && w.start >= now) return w;
        if (w && step === 0) return w;
    }
    return null;
}

// A repetition fits a period when one of its windows falls inside [start, end): 19h → 8h in a period from 8:35 to
// 8:40 never replies. With no end it always fits
function repeatFits(repeat, start, end) {
    if (!repeat || !end) return true;
    const w = nextRepeatWindow(repeat, start);
    return Boolean(w && w.start < end);
}

/**
 * The state of a period at `now`: scheduled (before its start), on (replying), off (a repetition outside its window),
 * over (past its end). `until`: when the reply stops (the window's end), null when it has none
 */
function stateAt(period, now = Date.now()) {
    if (!period || period.ended_at) return { state: 'over', until: null };
    if (now < period.start_at) return { state: 'scheduled', until: period.end_at };
    if (period.end_at && now >= period.end_at) return { state: 'over', until: period.end_at };
    const repeat = period.config.repeat;
    if (!repeat) return { state: 'on', until: period.end_at, since: period.start_at };
    const w = repeatWindow(repeat, now);
    if (!w) {
        const next = nextRepeatWindow(repeat, now);
        return { state: 'off', until: null, next: next?.start ?? null };
    }
    const until = period.end_at ? Math.min(w.end, period.end_at) : w.end;
    return { state: 'on', until, since: Math.max(w.start, period.start_at) };
}

/* ---------- the text ---------- */

// "in 3 days", "in 5 hours", "in 20 min"
function inTime(ms) {
    const minutes = Math.max(1, Math.round(ms / MINUTE));
    if (minutes < 60) return t('away.inMinutes', { n: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 48) return t('away.inHours', { n: hours });
    return t('away.inDays', { n: Math.round(hours / 24) });
}

const ddmm = (ms) => {
    const p = partsInBrasilia(ms);
    return `${String(p.day).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}`;
};

/**
 * The reply with its variables: {name} (the first name of who wrote), {return} ("on 05/01 (in 3 days)"),
 * {until} (the date and time it ends)
 */
function render(text, { name = '', until = null, now = Date.now() } = {}) {
    const first = String(name ?? '').trim().replace(/^[+~]/, '').split(/\s+/)[0] || '';
    const back = until ? t('away.returnOn', { date: ddmm(until), in: inTime(until - now) }) : t('away.returnSoon');
    const end = until ? fmtWhen(until, now) : t('away.returnSoon');
    return String(text ?? '').replace(/\{(name|nome|return|volta|until|ate)\}/gi, (_, key) => {
        const k = withoutAccents(key);
        if (k === 'name' || k === 'nome') return first;
        if (k === 'return' || k === 'volta') return back;
        return end;
    });
}

// The reply with the line on top that tells it is automatic ("🤖 *AUTOMATIC MESSAGE*"), when the period has one
function withHeader(config, text) {
    const header = String(config?.header ?? '').trim();
    return header ? `${header}\n\n${text}` : text;
}

/* ---------- the decision ---------- */

const phoneOf = (id) => String(id ?? '').split('@')[0].replace(/\D/g, '');
const sameTarget = (entry, chatId, senderJid, senderNumber) => {
    const id = entry.id ?? '';
    if (!id) return false;
    if (id === chatId || id === senderJid) return true;
    const phone = phoneOf(id);
    return !id.endsWith('@g.us') && Boolean(phone) && (phone === phoneOf(senderNumber) || phone === phoneOf(chatId));
};

// The word of the period, else the setting's; "auto": the bot language's (URGENTE, URGENT)
const ownUrgent = (config) => {
    const own = String(config.urgent || getSetting('away.urgentWord') || '').trim();
    return /^auto$/i.test(own) ? '' : own;
};

/** The urgent words: the period's own (or the setting's) and the ones of every language */
function urgentWords(config) {
    const own = ownUrgent(config);
    if (/^(off|none|no|nao)$/i.test(withoutAccents(own))) return [];
    return [...new Set([withoutAccents(own), ...URGENT_WORDS].filter(Boolean))];
}
const urgentWord = (config) => {
    const own = ownUrgent(config);
    if (/^(off|none|no|nao)$/i.test(withoutAccents(own))) return '';
    return (own || t('away.urgentWord')).toUpperCase();
};
function isUrgent(config, body) {
    const words = urgentWords(config);
    if (!words.length) return false;
    const text = withoutAccents(body);
    return words.some(w => new RegExp(`(^|[^\\p{L}\\d])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\d])`, 'u').test(text));
}

// The last reply to a person in a chat, in this period: the memory first (two messages at once do not both pass)
// (urgent: the last urgent alone, the key with a "u|" in front)
const lastReplies = new Map();
async function lastReplyAt(periodId, chatId, sender, { urgentOnly = false } = {}) {
    const key = `${urgentOnly ? 'u|' : ''}${periodId}|${chatId}|${sender}`;
    if (lastReplies.has(key)) return lastReplies.get(key);
    const row = await db().dbGet(`SELECT MAX(at) AS at FROM away_log WHERE period_id = ? AND chat_id = ? AND sender = ? AND action IN (${urgentOnly ? "'urgent'" : "'replied', 'urgent'"})`,
        [periodId, chatId, sender]);
    if (!lastReplies.has(key)) lastReplies.set(key, row?.at ?? 0);
    return lastReplies.get(key);
}

// The flood guard: at most away.maxPerMinute sends (replies and forwards) a minute
let minute = { start: 0, n: 0 };
function allowed() {
    const now = Date.now();
    if (now - minute.start >= MINUTE) minute = { start: now, n: 0 };
    if (minute.n >= getSetting('away.maxPerMinute')) return false;
    minute.n++;
    return true;
}

const reasonOf = (row) => row.reason;

/**
 * What to do with a message (no sending): { action, reason, kind, urgent }
 *   action: replied | urgent | silenced (the every, the flood guard) | skipped (never answered here)
 */
async function decide(period, m, now = Date.now()) {
    const { config } = period;
    const kind = m.isGroup ? (m.mentioned ? 'mentions' : 'groups') : 'private';
    const base = { kind, urgent: false };
    if (/^[!]?\//.test(String(m.body ?? '').trim())) return { ...base, action: 'skipped', reason: 'command' };
    if ([...config.skip].some(e => sameTarget(e, m.chatId, m.senderJid, m.senderNumber))) return { ...base, action: 'skipped', reason: 'skip' };
    if (m.isGroup && !m.mentioned) return { ...base, action: 'skipped', reason: 'noMention' };
    if (m.isGroup && config.groups.length && !config.groups.some(g => g.id === m.chatId)) return { ...base, action: 'skipped', reason: 'notListed' };
    if (!m.isGroup && config.contactsOnly && !m.isContact) return { ...base, action: 'skipped', reason: 'notContact' };
    const every = Number(config.every) || 0;
    // the urgent word goes through the hour, once: again within the hour (or every hour, with -every once) it is a
    // message like any other (a stranger typing URGENT 100 times does not send you 100 emails)
    const lastUrgent = isUrgent(config, m.body) ? await lastReplyAt(period.id, m.chatId, m.sender, { urgentOnly: true }) : 0;
    const urgent = isUrgent(config, m.body) && !(lastUrgent && now - lastUrgent < Math.max(every, HOUR));
    const last = await lastReplyAt(period.id, m.chatId, m.sender);
    if (!urgent && last && (every <= 0 || now - last < every)) {
        return { ...base, action: 'silenced', reason: every <= 0 ? 'once' : 'recent', since: last };
    }
    return { ...base, action: urgent ? 'urgent' : 'replied', urgent };
}

/* ---------- forwarding ---------- */

const forwardsKind = (config, kind, urgent) => {
    const only = config.forwardOnly ?? [];
    if (urgent) return true;
    if (only.includes('all')) return true;
    if (only.includes('urgent') && !only.some(k => KINDS.includes(k))) return false;
    return only.includes(kind);
};

async function forward(period, m, info) {
    const { config } = period;
    if (!config.forward.length) return false;
    const botForward = require('./botForward');
    const body = await require('./commands/forward').content(m.msg).catch(() => ({ error: true }));
    if (body.error) return false;
    const time = new Date(m.messageAt ?? Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    const prefix = inOwnerLanguage(() => t(info.urgent ? 'away.forwardUrgent' : m.isGroup ? 'away.forwardGroup' : 'away.forwardPrivate',
        { name: m.senderName || `+${phoneOf(m.sender)}`, chat: m.chatName || phoneOf(m.chatId), time }));
    let sent = false;
    for (const dest of config.forward) {
        const target = dest.email ?? dest.id;
        if (!target || target === m.chatId || phoneOf(target) === phoneOf(m.sender)) continue;
        if (!botForward.isEmail(target) && !allowed()) continue;
        const event = { origin: m.chatId, originName: m.isGroup ? m.chatName : (m.senderName || null), sender: phoneOf(m.sender) || m.sender,
            senderName: m.senderName, type: m.msg?.type, preview: body.text, messageId: m.msg?.id?.id, messageAt: m.messageAt, noReply: config.forwardReply === false };
        await botForward.deliver(target, prefix, body, event)
            .then(() => { sent = true; })
            .catch(err => printError(`/away: did not forward to ${maskPhones(target)}:`, err.message));
    }
    return sent;
}

/* ---------- the urgent ---------- */

async function tellOwner(period, m, body) {
    const name = m.senderName || `+${phoneOf(m.sender)}`;
    const where = m.isGroup ? `👥 ${m.chatName}` : t('away.private');
    const text = inOwnerLanguage(() => t('away.urgentSelf', { name, where, text: String(body ?? '').slice(0, 600) }));
    const client = require('./client');
    await client.messageToSelf(text).catch(() => null);
    require('./email').alertPerEmail({ key: 'away.urgentTitle', vars: { name } }, `${where}\n\n${String(body ?? '').slice(0, 2000)}`, { force: true }).catch(() => null);
    require('./webPush').pushNotice('away', { title: inOwnerLanguage(() => t('away.urgentTitle', { name })), body: String(body ?? '').slice(0, 300),
        url: '/?view=away', tag: `away-${m.chatId}`, urgent: true }).catch(() => null);
}

/* ---------- a message ---------- */

async function logRow(period, m, d, extra = {}) {
    const r = await db().dbRun(`INSERT INTO away_log (period_id, at, chat_id, chat_name, is_group, kind, sender, sender_name, message_id, type, preview,
        action, reason, forwarded, urgent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [period.id, extra.at ?? Date.now(), m.chatId, m.chatName ?? null, m.isGroup ? 1 : 0, d.kind, m.sender ?? null, m.senderName ?? null,
        m.msg?.id?.id ?? null, m.msg?.type ?? null, String(m.body ?? '').slice(0, PREVIEW), d.action, d.reason ?? null, extra.forwarded ? 1 : 0, d.urgent ? 1 : 0]);
    if (Math.random() < 0.02) await cleanOld();
    return r?.lastID ?? null;
}

async function cleanOld() {
    const before = Date.now() - getSetting('away.keepDays') * DAY;
    await db().dbRun('DELETE FROM away_log WHERE at < ?', [before]);
}

// A cache of the period for each message (most chats have none): read again every 30 s or when it changes
let cached = { at: 0, period: null };
async function periodNow() {
    if (Date.now() - cached.at > 30_000) cached = { at: Date.now(), period: await current() };
    return cached.period;
}
const forget = () => { cached = { at: 0, period: null }; };

/** Is a reply on now (a cheap check for the message handler: whether to work out the mention) */
async function isOn() {
    const period = await periodNow();
    return Boolean(period) && stateAt(period).state === 'on';
}

/**
 * A message received. Never throws (the failures go to the log).
 * @param {object} m msg, chatId, isGroup, chatName, senderJid, senderNumber, senderName, messageAt, mentioned, body
 */
async function onMessage(m) {
    try {
        if (!m?.msg || m.msg.fromMe || !m.chatId || /@(?:broadcast|newsletter)$/.test(m.chatId) || m.msg.isStatus) return null;
        const period = await periodNow();
        if (!period) return null;
        const now = Date.now();
        const state = stateAt(period, now);
        if (state.state !== 'on') return null;
        const sender = phoneOf(m.senderNumber) || m.senderJid || m.chatId;
        const info = { ...m, sender, body: m.body ?? m.msg.body ?? '' };
        if (!info.isGroup && period.config.contactsOnly) {
            const contact = await require('./client').client.getContactById(m.senderJid || m.chatId).catch(() => null);
            info.isContact = Boolean(contact?.isMyContact);
        }
        const d = await decide(period, info, now);
        if (d.action === 'replied' || d.action === 'urgent') {
            lastReplies.set(`${period.id}|${info.chatId}|${sender}`, now);
            if (!allowed()) {
                d.action = 'silenced';
                d.reason = 'limit';
            }
            if (d.action === 'urgent') lastReplies.set(`u|${period.id}|${info.chatId}|${sender}`, now);
        }
        let forwarded = false;
        if (d.reason !== 'skip' && d.reason !== 'command' && forwardsKind(period.config, d.kind, d.urgent)) {
            forwarded = await forward(period, info, d);
        }
        if (d.action === 'replied') {
            const text = withHeader(period.config, render(period.text, { name: info.senderName, until: state.until, now }));
            await send(info, text);
            printInfo(maskPhones(`🏖️ /away: replied to ${info.senderName || sender}${info.isGroup ? ` in ${info.chatName}` : ''}`));
        } else if (d.action === 'urgent') {
            await tellOwner(period, info, info.body);
            await send(info, withHeader(period.config, inOwnerLanguage(() => t('away.urgentAck'))));
            printInfo(maskPhones(`🚨 /away: urgent from ${info.senderName || sender}${info.isGroup ? ` in ${info.chatName}` : ''}`));
        }
        await logRow(period, info, d, { forwarded, at: now });
        return { ...d, forwarded };
    } catch (err) {
        printError('/away:', err.message);
        return null;
    }
}

// The reply: in a group, on the message that mentioned you; in private, a plain message
async function send(m, text) {
    if (m.isGroup) return m.msg.reply(text);
    return require('./client').client.sendMessage(m.chatId, text);
}

/* ---------- the digests ---------- */

/** The conversations of a period since `since`: counts, the last message, sorted by importance */
async function conversations(periodId, since = 0) {
    const rows = await db().dbAll(`SELECT chat_id, MAX(chat_name) AS chat_name, MAX(is_group) AS is_group, COUNT(*) AS total,
        SUM(kind = 'mentions') AS mentions, SUM(urgent) AS urgent, SUM(action IN ('replied', 'urgent')) AS replied, SUM(forwarded) AS forwarded,
        SUM(seen) AS seen, MAX(at) AS last_at,
        (SELECT preview FROM away_log l2 WHERE l2.period_id = l.period_id AND l2.chat_id = l.chat_id AND l2.at >= ? ORDER BY l2.at DESC, l2.id DESC LIMIT 1) AS last_preview,
        (SELECT sender_name FROM away_log l2 WHERE l2.period_id = l.period_id AND l2.chat_id = l.chat_id AND l2.at >= ? ORDER BY l2.at DESC, l2.id DESC LIMIT 1) AS last_sender
        FROM away_log l WHERE period_id = ? AND at >= ? GROUP BY chat_id`, [since, since, periodId, since]);
    const weight = (c) => (c.urgent ? 0 : !c.is_group ? 1 : c.mentions ? 2 : 3);
    return rows.sort((a, b) => weight(a) - weight(b) || b.last_at - a.last_at);
}

async function totals(periodId, since = 0) {
    return db().dbGet(`SELECT COUNT(*) AS total, COUNT(DISTINCT chat_id) AS chats, SUM(kind = 'mentions') AS mentions, SUM(urgent) AS urgent,
        SUM(action IN ('replied', 'urgent')) AS replied, SUM(forwarded) AS forwarded FROM away_log WHERE period_id = ? AND at >= ?`, [periodId, since]);
}

// One line of summary for a conversation (AI, when on and with a key), or null
async function aiLine(periodId, chatId, since) {
    const { keyOpenAi, askOnChat } = require('./openaiChat');
    if (!getSetting('away.digestAi') || !keyOpenAi()) return null;
    const rows = await db().dbAll('SELECT sender_name, preview FROM away_log WHERE period_id = ? AND chat_id = ? AND at >= ? ORDER BY at LIMIT 80',
        [periodId, chatId, since]);
    const lines = rows.filter(r => r.preview).map(r => `${r.sender_name ?? '?'}: ${r.preview}`);
    if (!lines.length) return null;
    const answer = await askOnChat({ cmd: '/away', system: t('away.aiInstructions'), text: lines.join('\n') }).catch(() => null);
    return answer ? String(answer).replace(/\s+/g, ' ').trim().slice(0, 220) : null;
}

// "1 msg", "5 msgs" (and the mentions): the singular has its own key
const msgs = (n) => t(Number(n) === 1 ? 'away.msg1' : 'away.msgs', { n });
const mentionsN = (n) => t(Number(n) === 1 ? 'away.mention1' : 'away.mentionsN', { n });
const noMentionN = (n) => t(Number(n) === 1 ? 'away.noMention1' : 'away.noMentionN', { n });

const escape = (s) => require('./email').escapeHtml(String(s ?? ''));

/**
 * The digest: { subject, text, html, total }. since: from when (the last daily one, or the start); final: the
 * "welcome back" one
 */
async function digest(period, { since = period.start_at, final = false, now = Date.now(), webUrl = null } = {}) {
    const sum = await totals(period.id, since) ?? {};
    const list = await conversations(period.id, since);
    const top = list.slice(0, 12);
    const ai = new Map();
    for (const c of top.filter(c => !c.is_group || c.mentions).slice(0, 8)) {
        const line = await aiLine(period.id, c.chat_id, since).catch(() => null);
        if (line) ai.set(c.chat_id, line);
    }
    const start = period.start_at;
    const day = Math.max(1, Math.ceil((now - start) / DAY));
    const state = stateAt(period, now);
    const head = final ? t('away.digestFinal', { from: ddmm(start), to: ddmm(now) })
        : t('away.digestDaily', { day, back: state.until ? ddmm(state.until) : t('away.returnSoon') });
    const counts = t('away.digestCounts', { total: sum.total ?? 0, chats: sum.chats ?? 0, mentions: sum.mentions ?? 0, urgent: sum.urgent ?? 0 });
    const urgentRows = await db().dbAll('SELECT sender_name, chat_name, is_group, preview, at FROM away_log WHERE period_id = ? AND at >= ? AND urgent = 1 ORDER BY at DESC LIMIT 5',
        [period.id, since]);
    const icon = (c) => (c.urgent ? '🚨' : !c.is_group ? '💬' : c.mentions ? '📣' : '👥');
    const label = (c) => (!c.is_group ? msgs(c.total) : c.mentions ? mentionsN(c.mentions) : noMentionN(c.total));
    const lineOf = (c) => ai.get(c.chat_id) ?? (c.is_group && !c.mentions ? null : `${c.last_sender ? `${c.last_sender}: ` : ''}${String(c.last_preview ?? '').slice(0, 120)}`);
    const time = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

    const text = [
        `🏖️ ${head}`, counts, '',
        ...(urgentRows.length ? [`🚨 ${t('away.urgentHeader')}`, ...urgentRows.map(u => `• ${u.sender_name ?? '?'} · ${time(u.at)} — "${String(u.preview ?? '').slice(0, 140)}"`), ''] : []),
        ...top.map(c => [`${icon(c)} ${c.chat_name ?? c.chat_id.split('@')[0]} · ${label(c)}`, lineOf(c) ? `   ${lineOf(c)}` : null].filter(Boolean).join('\n')),
        ...(list.length > top.length ? [t('away.moreChats', { n: list.length - top.length })] : []),
        '', t('away.digestFooter', { replied: sum.replied ?? 0, forwarded: sum.forwarded ?? 0 }),
        ...(webUrl ? [`🌐 ${webUrl}`] : [])
    ].join('\n');

    // The email: one column, the system font, readable on the phone and in the dark mode
    const row = (c) => `<tr><td style="padding:10px 16px;border-top:1px solid #8883">
        <div style="font-weight:600">${icon(c)} ${escape(c.chat_name ?? c.chat_id.split('@')[0])} <span style="font-weight:400;opacity:.65">· ${escape(label(c))}</span></div>
        ${lineOf(c) ? `<div style="margin-top:3px;opacity:.85">${escape(lineOf(c))}</div>` : ''}</td></tr>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.45">
<table role="presentation" style="max-width:560px;width:100%;margin:0 auto;border:1px solid #8884;border-radius:14px;border-collapse:separate;overflow:hidden">
<tr><td style="padding:16px;background:#00a88422">
  <div style="font-size:18px;font-weight:700">🏖️ ${escape(head)}</div>
  <div style="margin-top:4px;opacity:.8">${escape(counts)}</div></td></tr>
${urgentRows.length ? `<tr><td style="padding:12px 16px;background:#e5484d22;border-top:1px solid #8883">
  <div style="font-weight:700;color:#e5484d">🚨 ${escape(t('away.urgentHeader'))}</div>
  ${urgentRows.map(u => `<div style="margin-top:4px"><b>${escape(u.sender_name ?? '?')}</b> · ${time(u.at)} — “${escape(String(u.preview ?? '').slice(0, 140))}”</div>`).join('')}</td></tr>` : ''}
${top.map(row).join('\n')}
${list.length > top.length ? `<tr><td style="padding:10px 16px;border-top:1px solid #8883;opacity:.7">${escape(t('away.moreChats', { n: list.length - top.length }))}</td></tr>` : ''}
<tr><td style="padding:12px 16px;border-top:1px solid #8883;opacity:.75">
  ${webUrl ? `<a href="${escape(webUrl)}" style="display:inline-block;padding:6px 12px;border-radius:8px;background:#00a884;color:#fff;text-decoration:none;margin-right:10px">🌐 ${escape(t('away.openWeb'))}</a>` : ''}
  ${escape(t('away.digestFooter', { replied: sum.replied ?? 0, forwarded: sum.forwarded ?? 0 }))}</td></tr>
</table></body></html>`;
    return { subject: `🏖️ ${head}`, text, html, total: sum.total ?? 0, chats: list.length };
}

function awayUrl() {
    try {
        const web = require('./web/server');
        return web.isWebRunning() ? `${web.webUrl()}/?view=away` : null;
    } catch {
        return null;
    }
}

/** Where the digest goes: the period's, else the alert's address (QRCODE_EMAIL_SMTP_TO) */
const digestTo = (config) => String(config.digestTo || process.env.QRCODE_EMAIL_SMTP_TO || '').trim();

async function sendDigest(period, { since, final = false, force = false } = {}) {
    const email = require('./email');
    const to = digestTo(period.config);
    if (!to || !email.smtpForSend()) return { ok: false, error: 'smtp' };
    const d = await inOwnerLanguage(() => digest(period, { since, final, webUrl: awayUrl() }));
    if (!d.total && !force) return { ok: true, empty: true };
    await email.sendEmail({ to: [to], subject: d.subject, text: d.text, html: d.html });
    printInfo(maskPhones(`🏖️ /away: digest sent to ${to} (${d.total} messages)`));
    return { ok: true, total: d.total };
}

/* ---------- the clock: windows that open and close, the daily digest, the end ---------- */

async function myAbout() {
    const { client } = require('./client');
    const me = client.info?.wid?._serialized;
    const contact = me ? await client.getContactById(me).catch(() => null) : null;
    return (await contact?.getAbout?.().catch(() => null)) ?? null;
}

async function windowOpened(period, state) {
    const set = { window_at: state.since ?? Date.now() };
    if (period.config.about) {
        set.about_before = await myAbout();
        await require('./client').client.setStatus(render(period.config.about, { until: state.until })).catch(err => printError('/away: about:', err.message));
    }
    await update(period.id, set);
    printInfo(`🏖️ /away: on${state.until ? ` until ${new Date(state.until).toISOString()}` : ''}`);
}

async function windowClosed(period, { final }) {
    const since = period.window_at ?? period.start_at;
    if (period.config.about && period.about_before !== undefined) {
        await require('./client').client.setStatus(period.about_before ?? '').catch(err => printError('/away: about:', err.message));
    }
    // your private chat: the short summary of the window
    const sum = await totals(period.id, since);
    if (sum?.total) {
        const list = await conversations(period.id, since);
        const text = inOwnerLanguage(() => [
            t('away.backSelf', { from: ddmm(since), to: ddmm(Date.now()) }),
            t('away.digestCounts', { total: sum.total, chats: sum.chats, mentions: sum.mentions ?? 0, urgent: sum.urgent ?? 0 }),
            ...list.slice(0, 8).map((c, i) => `${i + 1}. ${c.urgent ? '🚨' : !c.is_group ? '💬' : c.mentions ? '📣' : '👥'} ${c.chat_name ?? c.chat_id.split('@')[0]} · ${c.total}`),
            t('away.backTip')
        ].join('\n'));
        await require('./client').messageToSelf(text).catch(() => null);
    }
    if (period.config.digest === 'end' || (final && period.config.digest === 'daily')) {
        await sendDigest(period, { since, final: true }).catch(err => printError('/away: digest:', err.message));
    }
    const set = { window_at: null, about_before: null };
    if (final) set.ended_at = Date.now();
    await update(period.id, set);
    printInfo(`🏖️ /away: ${final ? 'over' : 'window closed'}`);
}

async function update(id, fields) {
    const keys = Object.keys(fields);
    if (!keys.length) return;
    await db().dbRun(`UPDATE away_periods SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map(k => fields[k]), id]);
    forget();
}

let ticking = false;
/** One turn of the clock (every minute; the tests call it) */
async function tick(now = Date.now()) {
    if (ticking) return;
    ticking = true;
    try {
        const period = await current();
        if (!period) return;
        const state = stateAt(period, now);
        if (state.state === 'on' && !period.window_at) await windowOpened(period, state);
        else if (state.state !== 'on' && period.window_at) await windowClosed(await periodById(period.id), { final: state.state === 'over' });
        else if (state.state === 'over') await update(period.id, { ended_at: now });

        // the daily digest, at digestHour (once a day; the first one covers since the start)
        const fresh = await periodById(period.id);
        if (fresh && !fresh.ended_at && fresh.config.digest === 'daily' && now >= fresh.start_at) {
            const p = partsInBrasilia(now);
            const hour = getSetting('away.digestHour');
            const due = instantInBrasilia(p.year, p.mes, p.day, hour, 0);
            if (now >= due && (fresh.digest_at ?? 0) < due && fresh.start_at < due) {
                await update(fresh.id, { digest_at: now });
                await sendDigest(fresh, { since: Math.max(fresh.start_at, fresh.digest_at ?? 0) })
                    .catch(err => printError('/away: digest:', err.message));
            }
        }
    } catch (err) {
        printError('/away: clock:', err.message);
    } finally {
        ticking = false;
    }
}

function startAway() {
    setTimeout(() => tick(), 20_000).unref?.();
    setInterval(() => tick(), MINUTE).unref?.();
}

/* ---------- create, change, end ---------- */

/**
 * A new period (the one not ended is ended first). start: null → now. Gives the period
 */
async function create({ start = null, end = null, text, config = {}, by = null }) {
    const old = await current();
    if (old) await stop(old);
    const at = Date.now();
    const full = { ...defaultConfig(), ...config };
    const r = await db().dbRun('INSERT INTO away_periods (created_at, start_at, end_at, text, config, created_by) VALUES (?, ?, ?, ?, ?, ?)',
        [at, start ?? at, end ?? null, String(text ?? ''), JSON.stringify(full), by]);
    forget();
    lastReplies.clear();
    const period = await periodById(r.lastID);
    await tick();
    return period;
}

async function change(period, { start, end, text, config } = {}) {
    const fields = {};
    if (start !== undefined) fields.start_at = start ?? Date.now();
    if (end !== undefined) fields.end_at = end;
    if (text !== undefined) fields.text = String(text);
    if (config) fields.config = JSON.stringify({ ...period.config, ...config });
    await update(period.id, fields);
    await tick();
    return periodById(period.id);
}

/** Ends now: the window closes (the about back, the summary, the end digest) */
async function stop(period) {
    const fresh = await periodById(period.id);
    if (!fresh || fresh.ended_at) return false;
    if (fresh.window_at) await windowClosed(fresh, { final: true });
    else await update(fresh.id, { ended_at: Date.now() });
    lastReplies.clear();
    return true;
}

/* ---------- the inbox ---------- */

/** The messages of a period, grouped by chat: the filters kind (private, mentions, urgent), chat, q */
async function inbox(periodId, { kind = '', chat = '', q = '', limit = 400 } = {}) {
    const where = ['period_id = ?'];
    const args = [periodId];
    if (kind === 'urgent') where.push('urgent = 1');
    else if (KINDS.includes(kind)) {
        where.push('kind = ?');
        args.push(kind);
    }
    if (chat) {
        where.push('chat_id = ?');
        args.push(chat);
    }
    if (q) {
        where.push("(preview LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\' OR chat_name LIKE ? ESCAPE '\\')");
        args.push(...Array(3).fill(`%${String(q).replace(/[%_]/g, m => `\\${m}`)}%`));
    }
    const rows = await db().dbAll(`SELECT * FROM away_log WHERE ${where.join(' AND ')} ORDER BY at DESC, id DESC LIMIT ?`, [...args, limit]);
    const chats = new Map();
    for (const r of rows) {
        if (!chats.has(r.chat_id)) chats.set(r.chat_id, { chat: r.chat_id, name: r.chat_name, group: Boolean(r.is_group), messages: [] });
        chats.get(r.chat_id).messages.push({
            id: r.id, at: r.at, sender: r.sender_name ?? r.sender, text: r.preview, type: r.type, kind: r.kind, action: r.action,
            reason: reasonOf(r), forwarded: Boolean(r.forwarded), urgent: Boolean(r.urgent), seen: Boolean(r.seen), messageId: r.message_id
        });
    }
    // the chats the history has (the 💬 of the page opens them; one never saved has no 💬)
    const ids = [...chats.keys()];
    const known = new Set(ids.length ? (await db().dbAll(`SELECT DISTINCT chat_id FROM messages WHERE chat_id IN (${ids.map(() => '?').join(',')})`, ids))
        .map(r => r.chat_id) : []);
    const weight = (c) => (c.urgent ? 0 : !c.group ? 1 : c.mentions ? 2 : 3);
    return [...chats.values()].map(c => ({ ...c, inHistory: known.has(c.chat), total: c.messages.length, unseen: c.messages.filter(m => !m.seen).length,
        urgent: c.messages.some(m => m.urgent), mentions: c.messages.filter(m => m.kind === 'mentions').length }))
        .sort((a, b) => weight(a) - weight(b) || b.messages[0].at - a.messages[0].at);
}

async function markSeen(periodId, chat = null) {
    const r = await db().dbRun(`UPDATE away_log SET seen = 1 WHERE period_id = ?${chat ? ' AND chat_id = ?' : ''}`, chat ? [periodId, chat] : [periodId]);
    return r?.changes ?? 0;
}

/** The AI summary of one conversation of the inbox (the /tldr instructions), or null without a key */
async function summarize(periodId, chat) {
    const { keyOpenAi, askOnChat } = require('./openaiChat');
    if (!keyOpenAi()) return null;
    const rows = await db().dbAll('SELECT sender_name, preview, at FROM away_log WHERE period_id = ? AND chat_id = ? ORDER BY at LIMIT 300', [periodId, chat]);
    if (!rows.length) return null;
    const lines = rows.map(r => `[${ddmm(r.at)}] ${r.sender_name ?? '?'}: ${r.preview ?? ''}`);
    return askOnChat({ cmd: '/away', system: t('tldr.instructions', { tag: t('tldr.audioTag') }), text: lines.join('\n') });
}

/*
 * /calendar: an event of vacation, travel or time off gets the /away ready with its dates (a tip under the event).
 * null for any other event, or one already over
 */
const VACATION = /\b(ferias|vacation|holidays?|viagem|trip|travel|ausencia|away|folga|recesso|licenca|leave)\b/;
function calendarTip(event, now = Date.now()) {
    if (!event || !VACATION.test(withoutAccents(event.summary))) return null;
    const fromIso = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : null);
    const [start, end] = event.allDay ? [fromIso(event.startDate), fromIso(event.endDate)] : [event.start && ddmm(event.start), event.end && ddmm(event.end)];
    const endMs = event.allDay ? Date.parse(`${event.endDate}T00:00:00-03:00`) : event.end;
    if (!start || !end || !(endMs > now)) return null;
    return t('away.calendarTip', { cmd: `/away ${start} ${end} ${t('away.calendarText')}` });
}

// The tests: the memory of the replies, the flood guard and the cached period
const reset = () => {
    lastReplies.clear();
    minute = { start: 0, n: 0 };
    forget();
};

module.exports = {
    KINDS, calendarTip, mentionsN, msgs, noMentionN, change, conversations, create, current, decide, defaultConfig, digest, digestTo, forget, history, hhmm, inbox, isOn, isUrgent,
    markSeen, minutesOf, nextRepeatWindow, onMessage, periodById, readRepeat, render, repeatFits, repeatWindow, withHeader, reset, sendDigest, startAway, stateAt,
    stop, summarize, tick, totals, urgentWord
};

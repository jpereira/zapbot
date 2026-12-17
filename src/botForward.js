/*
 * /bot +f (setting bot.forward): every message the bot receives also goes to a destination, with a prefix that says
 * who sent it and where (setting bot.forward.prefix: {name}, {number}, {chat}, {time}; off: none).
 *
 *   <dest>              the private chats
 *   <dest>|<id>@g.us    that group too (/bot +f /Maria/ -in /Família/)
 *
 * dest: a contact, a group (a WhatsApp id) or an email. Never forwarded: yours and the bot's own messages, what comes
 * from the destination itself (no loop), the status, the channels, the HD copy of a photo or video, and the chats
 * the bot ignores (/bot +i). More than bot.forward.maxPerMinute a minute from one chat to one destination: the rest
 * becomes one "+N messages" line at the end of the minute. An email destination is never sent one by one (the SMTP
 * server would block it): the messages queue and go together in one email every bot.forward.emailMinutes.
 * A reply (in the destination) to a forwarded message goes back to the chat it came from, only its content: no
 * prefix, no header (table forward_log, below).
 */
const { getSetting, setSetting } = require('./settings');

const WA_ID = /^[\w.+-]+@(?:g\.us|c\.us|lid)$/;
const EMAIL = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/;
const GROUP = /^[\w.+-]+@g\.us$/;

const parse = (raw) => {
    const [dest, group] = String(raw).split('|');
    return { dest, group: group || null };
};
const entries = () => (getSetting('bot.forward') ?? []).map(String).map(parse);
const join = ({ dest, group }) => (group ? `${dest}|${group}` : dest);

/** The stored form of an entry ("dest" or "dest|group"), or null when it is not one */
function entryOf(value) {
    const { dest, group } = parse(String(value ?? '').trim());
    if (!dest || (!WA_ID.test(dest) && !EMAIL.test(dest))) return null;
    if (group && !GROUP.test(group)) return null;
    return join({ dest, group });
}

async function add(dest, group = null) {
    const entry = entryOf(join({ dest, group }));
    if (!entry) return { ok: false, error: 'bad' };
    const list = (getSetting('bot.forward') ?? []).map(String);
    if (list.includes(entry)) return { ok: true, already: true };
    await setSetting('bot.forward', [...list, entry]);
    return { ok: true };
}

/** group: that scope only; undefined: every scope of the destination */
async function remove(dest, group) {
    const list = entries();
    const keep = list.filter(e => !(e.dest === dest && (group === undefined || e.group === group)));
    if (keep.length === list.length) return { ok: false };
    await setSetting('bot.forward', keep.map(join));
    return { ok: true, n: list.length - keep.length };
}

const clear = () => setSetting('bot.forward', []);

// The prefix with its {name}, {number}, {chat}, {time}; off (or empty): none
function prefixOf({ name, number, chat, at }) {
    const template = String(getSetting('bot.forward.prefix') ?? '').trim();
    if (!template || /^off$/i.test(template)) return '';
    const time = new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    return template.replace(/\{(name|number|chat|time)\}/g, (_, key) => ({ name, number, chat, time })[key] ?? '');
}

// The flood guard: per destination and chat, a window of one minute
const windows = new Map();
function allowed(key, onSummary) {
    const now = Date.now();
    let w = windows.get(key);
    if (!w || now - w.start >= 60_000) {
        w = { start: now, sent: 0, dropped: 0 };
        windows.set(key, w);
    }
    if (w.sent < getSetting('bot.forward.maxPerMinute')) {
        w.sent++;
        return true;
    }
    if (!w.dropped++) {
        const timer = setTimeout(() => {
            const n = w.dropped;
            if (windows.get(key) === w) windows.delete(key);
            onSummary(n);
        }, Math.max(0, 60_000 - (now - w.start)));
        timer.unref?.();
    }
    return false;
}

const isEmail = (dest) => EMAIL.test(dest) && !WA_ID.test(dest);

// The email queue: per address, what arrived since the last email; at most EMAIL_MAX in one (the rest: counted)
const EMAIL_MAX = 200;
const emailQueues = new Map();

/*
 * The history (table forward_log, kept bot.forward.keepDays): each forward (out), each reply sent back (back), each
 * one over the limit (dropped), each failure (failed) and the email ones (queued, then emailed). sent_ids: the ids of
 * what went to the destination (" id1 id2 "): a reply to any of them goes back to origin.
 */
const PREVIEW = 160;
async function logEvent(e) {
    const { dbRun } = require('./db');
    const r = await dbRun(`INSERT INTO forward_log (at, kind, origin, origin_name, sender, sender_name, dest, type, preview, message_id, message_at, sent_ids, error)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [Date.now(), e.kind, e.origin ?? null, e.originName ?? null, e.sender ?? null, e.senderName ?? null,
        e.dest ?? null, e.type ?? null, e.preview ? String(e.preview).slice(0, PREVIEW) : null, e.messageId ?? null, e.messageAt ?? null,
        e.sentIds?.length ? ` ${e.sentIds.join(' ')} ` : null, e.error ? String(e.error).slice(0, 300) : null]);
    if (Math.random() < 0.02) {
        await dbRun('DELETE FROM forward_log WHERE at < ?', [Date.now() - getSetting('bot.forward.keepDays') * 86_400_000]);
    }
    return r?.lastID ?? null;
}

// The log line of the container (the phones masked)
function logLine(text) {
    const { maskPhones } = require('./util/phone');
    require('./log').printInfo(maskPhones(`/bot +f: ${text}`));
}

async function flushEmail(dest) {
    const q = emailQueues.get(dest);
    emailQueues.delete(dest);
    if (!q?.items.length) return;
    const { t, inLanguage, languageOfChat } = require('./i18n');
    const { dbRun } = require('./db');
    const ids = q.rows.filter(Boolean);
    const marks = ids.map(() => '?').join(',');
    // an email is yours: in your language
    const header = inLanguage(languageOfChat(require('./client').client.info?.wid?._serialized), () =>
        t('adm.bot.forwardEmailHeader', { n: q.items.length }) + (q.dropped ? `\n${t('adm.bot.forwardDropped', { n: q.dropped })}` : ''));
    try {
        await require('./commands/forward').sendPerEmail(dest, q.items, header);
        if (ids.length) await dbRun(`UPDATE forward_log SET kind = 'emailed' WHERE id IN (${marks})`, ids);
        logLine(`📧 ${q.items.length} → ${dest}`);
    } catch (err) {
        if (ids.length) await dbRun(`UPDATE forward_log SET kind = 'failed', error = ? WHERE id IN (${marks})`, [String(err.message).slice(0, 300), ...ids]);
        require('./log').printError(`/bot +f: the email to ${dest} did not go:`, err.message);
    }
}

function queueEmail(dest, prefix, body) {
    let q = emailQueues.get(dest);
    if (!q) {
        const minutes = getSetting('bot.forward.emailMinutes');
        q = { items: [], rows: [], dropped: 0, at: Date.now() + minutes * 60_000 };
        q.timer = setTimeout(() => flushEmail(dest), minutes * 60_000);
        q.timer.unref?.();
        emailQueues.set(dest, q);
    }
    if (q.items.length >= EMAIL_MAX) {
        q.dropped++;
        return false;
    }
    q.items.push({ ...body, text: [prefix, body.text].filter(Boolean).join('\n') });
    return q;
}

/** What is waiting for the next email: [{ dest, n, at }] */
const emailQueue = () => [...emailQueues.entries()].map(([dest, q]) => ({ dest, n: q.items.length, dropped: q.dropped, at: q.at }));

// To one destination: an email waits in the queue; a WhatsApp one goes now. The event in the history
async function deliver(dest, prefix, body, event) {
    if (isEmail(dest)) {
        const q = queueEmail(dest, prefix, body);
        if (event) {
            const id = await logEvent({ ...event, dest, kind: q ? 'queued' : 'dropped' });
            if (q) q.rows.push(id);
        }
        return;
    }
    const text = [prefix, body.text].filter(Boolean).join('\n');
    try {
        const sent = await require('./commands/forward').sendOnChat(dest, { ...body, text });
        if (event) {
            // noReply (/away with forwardReply off): no ids, so a reply to it does not go back to origin
            await logEvent({ ...event, dest, kind: 'out', sentIds: event.noReply ? [] : sent.map(m => m?.id?.id).filter(Boolean) });
            logLine(`↪️ ${event.senderName || event.sender || '?'} (${event.originName || event.origin}) → ${dest}`);
        }
    } catch (err) {
        if (event) await logEvent({ ...event, dest, kind: 'failed', error: err.message });
        throw err;
    }
}

/**
 * A reply to a forwarded message: its content goes to the chat the forwarded one came from, as a plain message.
 * A command (/...) is not sent (it runs as always). true when it went.
 */
async function onReply(msg, { chatId, senderNumber, senderName, messageAt } = {}) {
    if (!msg?.hasQuotedMsg) return false;
    const quotedId = msg._data?.quotedStanzaID || (await msg.getQuotedMessage().catch(() => null))?.id?.id;
    if (!quotedId || !/^[\w-]+$/.test(quotedId)) return false;
    const row = await require('./db').dbGet("SELECT origin, origin_name FROM forward_log WHERE kind = 'out' AND sent_ids LIKE ? ORDER BY id DESC LIMIT 1", [`% ${quotedId} %`]);
    if (!row) return false;
    if (/^[/!]/.test(String(msg.body ?? '').trim())) return false;
    const forward = require('./commands/forward');
    const body = await forward.content(msg);
    if (body.error) return false;
    const event = { kind: 'back', origin: chatId, originName: senderName, sender: senderNumber || null, senderName, dest: row.origin,
        type: msg.type, preview: body.text, messageId: msg.id?.id, messageAt };
    try {
        await forward.sendOnChat(row.origin, body);
    } catch (err) {
        await logEvent({ ...event, kind: 'failed', error: err.message });
        throw err;
    }
    await logEvent(event);
    logLine(`↩️ ${senderName || senderNumber || '?'} → ${row.origin_name || row.origin}`);
    return true;
}

/**
 * A message the bot received: to each destination of this chat. Never throws (the failures go to the log).
 * @param {object} m msg, chatId, isGroup, chatName, senderJid, senderNumber, senderName, messageAt
 */
async function onMessage({ msg, chatId, isGroup, chatName, senderJid, senderNumber, senderName, messageAt }) {
    const list = entries();
    if (!list.length || msg.fromMe || !chatId || /@(?:broadcast|newsletter)$/.test(chatId)) return;
    if (require('./botIgnore').isIgnored({ chatId, number: senderNumber })) return;
    const phone = String(senderNumber ?? '').replace(/\D/g, '');
    const targets = list.filter(e => (isGroup ? e.group === chatId : !e.group))
        .filter(e => e.dest !== chatId && e.dest !== senderJid && e.dest.split('@')[0] !== phone);
    if (!targets.length) return;

    const body = await require('./commands/forward').content(msg);
    if (body.error) return;
    const { t, inLanguage, languageOfChat } = require('./i18n');
    const name = senderName || (phone ? `+${phone}` : '?');
    // the prefix in each destination's language (an email: yours), never in the one of whoever wrote
    const langOf = (dest) => languageOfChat(isEmail(dest) ? require('./client').client.info?.wid?._serialized : dest);
    const prefixFor = (dest) => inLanguage(langOf(dest), () => prefixOf({ name, number: phone,
        chat: isGroup ? `👥 ${chatName || chatId.split('@')[0]}` : t('adm.bot.forwardPrivate'), at: (msg.timestamp ?? Date.now() / 1000) * 1000 }));
    const event = { origin: chatId, originName: isGroup ? (chatName || null) : name, sender: phone || senderJid || null, senderName: name,
        type: msg.type, preview: body.text, messageId: msg.id?.id, messageAt: messageAt ?? Date.now() };
    const { printError } = require('./log');
    for (const { dest } of targets) {
        const key = `${dest}|${chatId}`;
        const prefix = prefixFor(dest);
        const summary = (n) => deliver(dest, prefix, { text: inLanguage(langOf(dest), () => t('adm.bot.forwardDropped', { n })) })
            .catch(err => printError('/bot +f: the summary did not go:', err.message));
        if (!isEmail(dest) && !allowed(key, summary)) {
            await logEvent({ ...event, dest, kind: 'dropped' }).catch(() => {});
            continue;
        }
        await deliver(dest, prefix, body, event).catch(err => printError(`/bot +f: did not forward to ${dest}:`, err.message));
    }
}

// The windows of the flood guard and the email queues (the tests); flush: sends what is queued now
const reset = () => {
    windows.clear();
    for (const q of emailQueues.values()) clearTimeout(q.timer);
    emailQueues.clear();
};
const flushEmails = () => Promise.all([...emailQueues.keys()].map(dest => {
    clearTimeout(emailQueues.get(dest).timer);
    return flushEmail(dest);
}));

module.exports = { add, clear, deliver, emailQueue, entries, entryOf, flushEmails, isEmail, onMessage, onReply, remove, reset };

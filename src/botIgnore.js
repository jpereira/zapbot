/*
 * Where the bot does not listen (setting bot.ignore): a group where other bots already answer, a private chat with
 * another bot (or another instance of this one), or that bot's number. The commands there are ignored in silence (no
 * reply, no "unknown command", no notice of no permission), yours too: you type /help there and only the other bot
 * answers, no ping-pong. Only /bot +i and -i pass (to see and undo it; yours and the ones of the admins), and !/command (src/events/messages.js:
 * yours, always run; the other bots do not take it as a command).
 *
 *   <id>@g.us    a group: every command typed in it, yours too
 *   <id>@c.us    a private chat (or @lid): every command of that chat, yours too
 *   <digits>     a person (by phone): their commands in any chat, and yours in the private chat with them
 */
const { getSetting, setSetting } = require('./settings');

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const ENTRY = /^(?:[\w.+-]+@(?:g\.us|c\.us|lid)|\d{8,15})$/;

// "id" or "id~until" (/bot +i 2h: until that instant, in ms); an expired one no longer counts
const parse = (raw) => {
    const [id, until] = String(raw).split('~');
    return { id, until: until ? Number(until) : null };
};
const active = (now = Date.now()) => (getSetting('bot.ignore') ?? []).map(parse).filter(e => !e.until || e.until > now);
const entries = () => active().map(e => e.id);

// /bot +i, /bot -i, /bot +i list always pass, even in an ignored chat (the bot.users admins too, or one ignores
// the chat with you and you cannot undo it there); the permissions still decide who runs them
const UNDO = /^\/bot\b.*(?:^|\s)[+-]i(?:\s|$)/i;

/**
 * @param {object} m chatId, chatPhone (the phone of a private chat, when known), number (who typed), fromMe, body
 */
function isIgnored({ chatId, chatPhone = null, number, fromMe = false, body = '', addressed = false } = {}) {
    const list = entries();
    if (!list.length) return false;
    if (UNDO.test(String(body).trim())) return false;
    const privatePhone = digits(chatPhone ?? (String(chatId ?? '').endsWith('@c.us') ? chatId.split('@')[0] : ''));
    const phone = digits(number);
    return list.some(e => {
        // @bot /command: addressed to this bot; only a person ignored is still not heard
        if (addressed) return !fromMe && !e.includes('@') && Boolean(phone) && e === phone;
        if (e.includes('@')) return e === chatId || (privatePhone && e === `${privatePhone}@c.us`);
        // a person: their commands anywhere; yours, in the private chat with them
        return fromMe ? Boolean(privatePhone) && e === privatePhone : Boolean(phone) && e === phone;
    });
}

// the entry of a chat or of a person: a group or chat id as it is, a phone by its digits
function entryOf(value) {
    const v = String(value ?? '').trim().split('~')[0];
    if (v.includes('@')) return ENTRY.test(v) ? v : null;
    const d = digits(v);
    return ENTRY.test(d) ? d : null;
}

const store = (list) => setSetting('bot.ignore', list.map(e => (e.until ? `${e.id}~${e.until}` : e.id)));

/** @param {number|null} [until] the instant it ends (/bot +i 2h); none: for good. The expired ones go away here */
async function ignore(value, { until = null } = {}) {
    const entry = entryOf(value);
    if (!entry) return { ok: false, error: 'bad' };
    const list = active();
    const old = list.find(e => e.id === entry);
    if (old && old.until === until) return { ok: true, entry, until, already: true };
    await store([...list.filter(e => e.id !== entry), { id: entry, until }]);
    return { ok: true, entry, until };
}

async function unignore(value) {
    const entry = entryOf(value);
    const list = active();
    if (!entry || !list.some(e => e.id === entry)) return { ok: false, error: 'missing' };
    await store(list.filter(e => e.id !== entry));
    return { ok: true, entry };
}

module.exports = { ENTRY, active, entries, entryOf, ignore, isIgnored, unignore };

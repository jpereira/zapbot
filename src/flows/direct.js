/*
 * The direct contacts (setting flows.direct): people the flows never answer (a supplier, family, a friend who
 * writes to the business number). Their messages go on as if there were no flow; the log says which flow was
 * skipped, once in a while per chat.
 */

const { getSetting, setSetting } = require('../settings');

const digits = (v) => String(v ?? '').replace(/\D/g, '');
const entries = () => getSetting('flows.direct') ?? [];

/** Is this person (their phone, or the private chat with them) on the list? */
function isDirect({ number, chatId } = {}) {
    const list = entries();
    if (!list.length) return false;
    const phones = [number, String(chatId ?? '').endsWith('@c.us') ? chatId.split('@')[0] : null].map(digits).filter(Boolean);
    return phones.some(p => list.includes(p));
}

async function add(value) {
    const d = digits(value);
    if (!/^\d{8,15}$/.test(d)) return { ok: false, error: 'bad' };
    if (entries().includes(d)) return { ok: true, entry: d, already: true };
    await setSetting('flows.direct', [...entries(), d]);
    return { ok: true, entry: d };
}

async function remove(value) {
    const d = digits(value);
    if (!entries().includes(d)) return { ok: false, error: 'missing', entry: d };
    await setSetting('flows.direct', entries().filter(x => x !== d));
    return { ok: true, entry: d };
}

module.exports = { add, entries, isDirect, remove };

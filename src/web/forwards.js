/*
 * Messages › Message Routing (/bot +f, src/botForward.js): the totals, the destinations, the forwards per day and the list
 * with its filters, from the table forward_log.
 */
const { dbAll, dbGet } = require('../db');
const forward = require('../botForward');

const DAY_MS = 86_400_000;
const KINDS = ['out', 'back', 'dropped', 'failed', 'queued', 'emailed'];
const PAGE = 50;

// A destination or a chat by its name (contacts, groups, the stored name); an email stays itself
async function nameOf(id) {
    if (!id) return '—';
    if (forward.isEmail(id)) return `📧 ${id}`;
    const { contactName, resolveGroupName } = require('../contacts');
    if (id.endsWith('@g.us')) return `👥 ${await resolveGroupName(id).catch(() => null) || id.split('@')[0]}`;
    const contact = await require('../client').client.getContactById?.(id).catch(() => null);
    return `👤 ${contactName(contact) || `+${id.split('@')[0]}`}`;
}

const count = async (where, params) => (await dbGet(`SELECT COUNT(*) AS n FROM forward_log WHERE ${where}`, params)).n;

/** The cards, the destinations (with 7 days and the last one), the email queue and the forwards per day */
async function forwardsOverview(days = 30) {
    const now = Date.now();
    const since = (d) => now - d * DAY_MS;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const out = "kind IN ('out', 'emailed', 'queued')";
    const cards = {
        today: await count(`${out} AND at >= ?`, [today.getTime()]),
        week: await count(`${out} AND at >= ?`, [since(7)]),
        month: await count(`${out} AND at >= ?`, [since(30)]),
        back: await count("kind = 'back' AND at >= ?", [since(30)]),
        dropped: await count("kind = 'dropped' AND at >= ?", [since(30)]),
        failed: await count("kind = 'failed' AND at >= ?", [since(30)])
    };
    const perDest = new Map((await dbAll(`SELECT dest, COUNT(*) AS n, MAX(at) AS last FROM forward_log WHERE ${out} AND at >= ? GROUP BY dest`, [since(7)]))
        .map(r => [r.dest, r]));
    const lastEver = new Map((await dbAll(`SELECT dest, MAX(at) AS last FROM forward_log WHERE ${out} GROUP BY dest`)).map(r => [r.dest, r.last]));
    const queue = forward.emailQueue();
    const destinations = await Promise.all(forward.entries().map(async e => ({
        dest: e.dest, group: e.group, name: await nameOf(e.dest), scope: e.group ? await nameOf(e.group) : null,
        week: perDest.get(e.dest)?.n ?? 0, last: lastEver.get(e.dest) ?? null,
        queue: queue.find(q => q.dest === e.dest) ?? null
    })));

    // per day: out (with the email ones), back, dropped, failed
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const first = start.getTime() - (days - 1) * DAY_MS;
    const perDay = Array.from({ length: days }, (_, i) => ({ day: new Date(first + i * DAY_MS).toISOString().slice(0, 10), out: 0, back: 0, dropped: 0, failed: 0 }));
    for (const r of await dbAll('SELECT at, kind FROM forward_log WHERE at >= ?', [first])) {
        const i = Math.floor((r.at - first) / DAY_MS);
        const slot = perDay[i];
        if (!slot) continue;
        const k = ['emailed', 'queued'].includes(r.kind) ? 'out' : r.kind;
        if (k in slot) slot[k]++;
    }
    const top = async (column, nameColumn) => (await dbAll(`SELECT ${column} AS id, MAX(${nameColumn}) AS name, COUNT(*) AS n FROM forward_log
        WHERE ${out} AND at >= ? AND ${column} IS NOT NULL GROUP BY ${column} ORDER BY n DESC LIMIT 10`, [first])).map(r => ({ id: r.id, name: r.name || r.id, n: r.n }));
    return { cards, destinations, queue, perDay, days, topSenders: await top('sender', 'sender_name'), topOrigins: await top('origin', 'origin_name') };
}

/** The list, the most recent first: filters kind, dest, origin, type, q (the text), days; pages of 50 */
async function forwardsHistory({ kind, dest, origin, type, q, days, page } = {}) {
    const where = [];
    const params = [];
    if (KINDS.includes(kind)) { where.push('kind = ?'); params.push(kind); }
    if (dest) { where.push('dest = ?'); params.push(String(dest)); }
    if (origin) { where.push('origin = ?'); params.push(String(origin)); }
    if (type) { where.push('type = ?'); params.push(String(type)); }
    if (q) { where.push("(preview LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\' OR origin_name LIKE ? ESCAPE '\\')"); const like = `%${String(q).replace(/[\\%_]/g, '\\$&')}%`; params.push(like, like, like); }
    if (Number(days) > 0) { where.push('at >= ?'); params.push(Date.now() - Number(days) * DAY_MS); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const n = Math.max(0, Number(page) || 0);
    const total = (await dbGet(`SELECT COUNT(*) AS n FROM forward_log ${clause}`, params)).n;
    const rows = await dbAll(`SELECT id, at, kind, origin, origin_name, sender, sender_name, dest, type, preview, message_id, message_at, error
        FROM forward_log ${clause} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`, [...params, PAGE, n * PAGE]);
    // a destination by its contact name; a chat the contacts do not know (the origin of a reply sent back) by the
    // name the history already has for it
    const known = new Map((await dbAll('SELECT origin, MAX(origin_name) AS name FROM forward_log WHERE origin IN (SELECT DISTINCT dest FROM forward_log) GROUP BY origin'))
        .filter(r => r.name).map(r => [r.origin, r.name]));
    const names = new Map();
    for (const id of new Set(rows.map(r => r.dest))) {
        const name = await nameOf(id);
        names.set(id, /^👤 \+\d+$/.test(name) && known.has(id) ? `👤 ${known.get(id)}` : name);
    }
    return {
        total, page: n, pages: Math.max(1, Math.ceil(total / PAGE)),
        rows: rows.map(r => ({
            id: r.id, at: r.at, kind: r.kind, origin: r.origin, originName: r.origin_name, sender: r.sender, senderName: r.sender_name,
            dest: r.dest, destName: names.get(r.dest), type: r.type, preview: r.preview, error: r.error,
            // the message in the History: the original (out) or the reply (back), in the chat it was written
            link: r.message_id && r.origin ? { chat: r.origin, id: r.message_id, at: r.message_at } : null
        })),
        types: (await dbAll('SELECT DISTINCT type FROM forward_log WHERE type IS NOT NULL ORDER BY type')).map(r => r.type)
    };
}

/** Messages › Message Routing: + and - a destination (the same as /bot +f and -f); dest: an id, +phone or an email */
async function manageForward(op, body) {
    const raw = String(body.dest ?? '').trim();
    const dest = /^\+?\d{8,15}$/.test(raw) ? `${raw.replace(/\D/g, '')}@c.us` : raw;
    const group = body.group ? String(body.group) : null;
    if (op === 'add') {
        const r = await forward.add(dest, group);
        return r.ok ? { ok: true, already: Boolean(r.already) } : { error: 'dest: a contact, a group or an email' };
    }
    if (op === 'delete') {
        const r = await forward.remove(dest, group ?? (body.everywhere ? undefined : null));
        return r.ok ? { ok: true } : { error: 'dest: not found' };
    }
    return { error: 'not allowed' };
}

module.exports = { forwardsHistory, forwardsOverview, manageForward };

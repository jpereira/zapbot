/*
 * Message Forwarding (/forward): the #lists (src/forwardLists.js, the same rules as -add/-rm/-move/-desc) and the
 * history of the sends (table forward_sends, src/commands/forward.js).
 *
 *   overview     the lists with their members (people, groups, emails) and forward.maxRecipients
 *   save         creates or edits a list: name (renames when `original` differs), description, members
 *   delete       a list
 *   sent         the sends, newest first, pages of 50, filtered by period, list, destination, status and a text
 *
 * The errors are codes the page translates: name, exists, empty, tooMany, notFound.
 */
const { dbAll, dbGet, dbReady, dbRun } = require('../db');
const lists = require('../forwardLists');
const { getSetting } = require('../settings');

const DAY_MS = 86_400_000;
const PAGE = 50;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

async function overview() {
    await dbReady;
    const rows = await lists.listAll();
    return {
        max: getSetting('forward.maxRecipients'),
        lists: rows.map(r => ({ name: r.list, description: r.description ?? '', members: lists.sorted(lists.membersOf(r)) }))
    };
}

// A member as the page sends it ({ id, name, group } of /api/contacts, or { email }): only what a list keeps
function member(m) {
    if (m?.email) return EMAIL.test(String(m.email)) ? { email: String(m.email).toLowerCase() } : null;
    const id = String(m?.id ?? '');
    if (!/^[\w.-]+@(c\.us|g\.us|lid)$/.test(id)) return null;
    return { id, name: String(m.name ?? id.split('@')[0]).slice(0, 120), group: id.endsWith('@g.us') };
}

async function save({ original, name, description, members } = {}) {
    await dbReady;
    const fresh = lists.readName(name ?? '');
    if (!lists.NAME.test(fresh)) return { error: 'name' };
    const chosen = [];
    for (const m of Array.isArray(members) ? members : []) {
        const d = member(m);
        if (d && !chosen.some(x => (x.email ?? x.id) === (d.email ?? d.id))) chosen.push(d);
    }
    if (!chosen.length) return { error: 'empty' };
    if (chosen.length > getSetting('forward.maxRecipients')) return { error: 'tooMany' };

    const old = original ? lists.readName(original) : null;
    const exists = Boolean(await dbGet('SELECT 1 FROM forward_lists WHERE list = ?', [fresh]));
    if (exists && fresh !== old) return { error: 'exists' };
    if (old && old !== fresh && !(await dbGet('SELECT 1 FROM forward_lists WHERE list = ?', [old]))) return { error: 'notFound' };

    if (old && old !== fresh) await dbRun('DELETE FROM forward_lists WHERE list = ?', [old]);
    await lists.save(fresh, chosen);
    // save() keeps the description of a list that exists: here the page's is the one
    await dbRun('UPDATE forward_lists SET description = ? WHERE list = ?', [String(description ?? '').trim().slice(0, 300) || null, fresh]);
    return { ok: true, name: fresh };
}

async function remove({ name } = {}) {
    await dbReady;
    const r = await dbRun('DELETE FROM forward_lists WHERE list = ?', [lists.readName(name ?? '')]);
    return r?.changes === 0 ? { error: 'notFound' } : { ok: true };
}

/** The sends: { rows, total, page, pages, lists, dests } */
async function sent({ days = 30, list = '', dest = '', status = '', q = '', page = 0 } = {}) {
    await dbReady;
    const where = ['at >= ?'];
    const params = [Date.now() - Math.min(3650, Math.max(1, Number(days) || 30)) * DAY_MS];
    if (list) { where.push("(' ' || lists || ' ') LIKE ?"); params.push(`% #${lists.readName(list)} %`); }
    if (dest) { where.push('dest = ?'); params.push(String(dest)); }
    if (status === 'ok') where.push('error IS NULL');
    if (status === 'failed') where.push('error IS NOT NULL');
    if (q) {
        where.push('(preview LIKE ? OR dest_name LIKE ? OR sender_name LIKE ? OR origin_name LIKE ?)');
        params.push(...Array(4).fill(`%${String(q).slice(0, 100)}%`));
    }
    const clause = `WHERE ${where.join(' AND ')}`;
    const total = (await dbGet(`SELECT COUNT(*) AS n FROM forward_sends ${clause}`, params)).n;
    const pages = Math.max(1, Math.ceil(total / PAGE));
    const n = Math.min(Math.max(0, Number(page) || 0), pages - 1);
    const rows = await dbAll(`SELECT at, sender_name AS senderName, origin_name AS originName, lists, dest, dest_name AS destName, type, preview,
        count, error FROM forward_sends ${clause} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`, [...params, PAGE, n * PAGE]);
    const dests = await dbAll('SELECT dest, MAX(dest_name) AS name FROM forward_sends GROUP BY dest ORDER BY name');
    const used = new Set((await dbAll('SELECT DISTINCT lists FROM forward_sends WHERE lists IS NOT NULL')).flatMap(r => r.lists.split(' ')));
    return { rows, total, page: n, pages, lists: [...used].map(l => l.replace(/^#/, '')).sort(), dests };
}

module.exports = { overview, remove, save, sent };

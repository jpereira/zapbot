/*
 * /forward recipient lists (like the /notes tags), stored in the forward_lists table:
 * -add | -a #list <recipients>... [-to ...]  → creates the list (or appends); resolves and saves the ids
 * -list | -l [#list...]                         → the lists (or the members of the requested ones; partial works)
 * -rm | -r #list...|all                         → deletes the list(s) (the whole thing, all or nothing)
 * -rm | -r #list <member>...                    → removes members (all or nothing); the last one deletes the list
 * -move | -m #list #new                        → renames (if #new exists, merges)
 * -copy | -c #list #new                        → the same, keeping #list (a faithful copy, or merged into #new)
 * -desc #list [<text>|-rm]                     → description (without text, shows it)
 * /forward #list ...                            → sends to the members (whole name; see expandLists)
 */

const { textPeople, withoutDelimiters } = require('./commands/block');
const { textItems } = require('./commands/set');
const { dbAll, dbGet, dbReady, dbRun } = require('./db');
const { describeDestination, destinationsForSave, destinationsSaved, extractDestinations, resolveDestinations } = require('./destinations');
const { t } = require('./i18n');
const { getSetting } = require('./settings');
const { withoutAccents } = require('./util/format');

const NAME = /^[a-z0-9_-]+$/;
const readName = (s) => String(s).replace(/^#/, '').toLowerCase();
const key = (d) => d.email ?? d.id;
const WITHOUT_PREVIEW = { linkPreview: false };

const listAll = () => dbAll('SELECT * FROM forward_lists ORDER BY list');
const membersOf = (line) => destinationsSaved(line.recipients);
const list = (destinations) => destinations.map(describeDestination).join('\n');

// The order the members appear in (and are numbered): people, groups and emails
const sorted = (members) => [
    ...members.filter(d => !d.email && !d.group), ...members.filter(d => d.group), ...members.filter(d => d.email)
];

// Numbered from 1 on, in sections by type (the number works in -rm #list <no.>)
function sections(members) {
    const everyValue = sorted(members);
    const groups = [
        ['forward.list.people', everyValue.filter(d => !d.email && !d.group)],
        ['forward.list.groups', everyValue.filter(d => d.group)],
        ['forward.list.emails', everyValue.filter(d => d.email)]
    ].filter(([, items]) => items.length);

    let n = 0;
    return groups.map(([key, items]) => `${t(key, { n: items.length })}\n${items.map(d => `${++n}. ${d.email ?? d.name}`).join('\n')}`)
        .join('\n\n');
}

// Without repeating whoever is already in (by id or email)
function join(current, freshAlt3) {
    const everyValue = [...current];
    for (const d of freshAlt3) if (!everyValue.some(x => key(x) === key(d))) everyValue.push(d);
    return everyValue;
}

// Partial only to read: the exact one wins; otherwise starts with; otherwise contains
function find(name, existing) {
    if (existing.includes(name)) return [name];
    const starts = existing.filter(e => e.startsWith(name));
    return starts.length ? starts : existing.filter(e => e.includes(name));
}

async function save(name, destinations, description) {
    await dbRun(
        'INSERT INTO forward_lists (list, description, recipients) VALUES (?, ?, ?) ' +
        'ON CONFLICT(list) DO UPDATE SET recipients = excluded.recipients',
        [name, description ?? null, destinationsForSave(destinations)]
    );
}

// "#list" at the start: { name, rest } (name null: missing or invalid)
function firstList(text) {
    const m = text.trim().match(/^#(\S+)(?:\s+([\s\S]*))?$/);
    return m ? { name: readName(m[1]), rest: (m[2] ?? '').trim() } : { name: null, rest: text.trim() };
}

async function add(msg, text) {
    const { name, rest } = firstList(text);
    if (!name) return msg.reply(t('forward.list.addUsage'));
    if (!NAME.test(name)) return msg.reply(t('forward.list.badName', { name }));

    const { destinations: byTo, rest: withoutTo } = extractDestinations(rest);
    const texts = [...textPeople(withoutTo).map(withoutDelimiters), ...byTo];
    if (!texts.length) return msg.reply(t('forward.list.addUsage'));

    const destinations = await resolveDestinations(msg, texts, { acceptsEmail: true });
    if (!destinations) return;

    const existing = await dbGet('SELECT * FROM forward_lists WHERE list = ?', [name]);
    const current = existing ? membersOf(existing) : [];
    const everyValue = join(current, destinations);
    const max = getSetting('forward.maxRecipients');
    if (everyValue.length > max) return msg.reply(t('forward.list.tooMany', { name, n: everyValue.length, max }));

    const freshAlt3 = everyValue.length - current.length;
    if (existing && !freshAlt3) return msg.reply(t('forward.list.nothingNew', { name }));

    await save(name, everyValue, existing?.description);
    await msg.reply(existing
        ? t('forward.list.updated', { name, added: freshAlt3, n: everyValue.length, list: list(everyValue) })
        : t('forward.list.created', { name, n: everyValue.length, list: list(everyValue) }), undefined, WITHOUT_PREVIEW);
}

async function listLists(msg, text) {
    const all = await listAll();
    const requested = text.split(/[\s,]+/).filter(Boolean).map(readName);

    if (!requested.length) {
        if (!all.length) return msg.reply(t('forward.list.none'));
        const lines = all.map(l => t('forward.list.item', {
            name: l.list, n: membersOf(l).length, desc: l.description ? ` — ${l.description}` : ''
        }));
        return msg.reply(`${t('forward.list.header')}\n\n${lines.join('\n')}`, undefined, WITHOUT_PREVIEW);
    }

    const names = all.map(l => l.list);
    const missing = requested.filter(p => !find(p, names).length);
    if (missing.length) return msg.reply(t('forward.list.notFound', { name: missing[0] }));

    const chosen = [...new Set(requested.flatMap(p => find(p, names)))];
    const blocks = chosen.map(n => {
        const l = all.find(x => x.list === n);
        const members = membersOf(l);
        return t('forward.list.show', {
            name: n, n: members.length, max: getSetting('forward.maxRecipients'),
            desc: l.description ? `\n_${l.description}_` : '', list: sections(members)
        });
    });
    // The tip only when it is a single list
    const tip = blocks.length === 1 ? `\n\n${t('forward.list.hint', { name: chosen[0] })}` : '';
    await msg.reply(blocks.join('\n\n') + tip, undefined, WITHOUT_PREVIEW);
}

// The member that matches the text: name (whole, then partial), email or number
function findMembers(members, text) {
    const q = withoutAccents(text).toLowerCase().trim();
    const digits = q.replace(/\D/g, '');
    const fields = (d) => [d.name, d.email].filter(Boolean).map(s => withoutAccents(s).toLowerCase());
    const exact = members.filter(d => fields(d).includes(q) || (digits.length >= 8 && d.id?.split('@')[0] === digits));
    return exact.length ? exact : members.filter(d => fields(d).some(c => c.includes(q)));
}

async function removeFromList(msg, text) {
    const all = await listAll();
    const names = all.map(l => l.list);
    const parts = text.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return msg.reply(t('forward.list.rmUsage'));

    // The whole list: "-rm #a #b" or "-rm all" (all or nothing)
    if (parts.length && (parts[0].toLowerCase() === 'all' || parts.every(p => p.startsWith('#')))) {
        const target = parts[0].toLowerCase() === 'all' ? names : [...new Set(parts.map(readName))];
        const missing = target.filter(n => !names.includes(n));
        if (missing.length || !target.length) {
            return msg.reply(t('forward.list.notFoundMany', { names: (missing.length ? missing : ['all']).map(n => `#${n}`).join(', ') }));
        }
        for (const n of target) await dbRun('DELETE FROM forward_lists WHERE list = ?', [n]);
        return msg.reply(target.length === 1 ? t('forward.list.removed', { name: target[0] }) : t('forward.list.removedMany', { n: target.length }));
    }

    // Members: "-rm #list /Jorge/ fulano@x.com"
    const { name, rest } = firstList(text);
    if (!name) return msg.reply(t('forward.list.rmUsage'));
    const line = all.find(l => l.list === name);
    if (!line) return msg.reply(t('forward.list.notFound', { name }));

    const members = membersOf(line);
    const texts = textItems(rest);
    const remove = [];
    const absent = [];
    const order = sorted(members);
    for (const q of texts) {
        // A short number is the -l position (a phone has 8 digits or more)
        const foundAlt4 = /^\d{1,3}$/.test(q) ? [order[Number(q) - 1]].filter(Boolean) : findMembers(members, q);
        if (!foundAlt4.length) absent.push(q);
        else if (foundAlt4.length > 1) {
            return msg.reply(t('forward.list.memberAmbiguous', { name, text: q, names: foundAlt4.map(d => d.email ?? d.name).join(', ') }));
        } else remove.push(foundAlt4[0]);
    }
    if (absent.length) return msg.reply(t('forward.list.memberMissing', { name, names: absent.join(', ') }));

    const remaining = members.filter(d => !remove.some(x => key(x) === key(d)));
    const who = [...new Set(remove.map(describeDestination))].join(', ');
    if (!remaining.length) {
        await dbRun('DELETE FROM forward_lists WHERE list = ?', [name]);
        return msg.reply(`${t('forward.list.memberRemoved', { name, who })}\n${t('forward.list.emptied', { name })}`);
    }
    await save(name, remaining, line.description);
    await msg.reply(t('forward.list.memberRemoved', { name, who }));
}

// -move renames #list to #new (merges if #new exists); -copy does the same and keeps #list
async function transfer(msg, text, { copy = false } = {}) {
    const m = text.trim().match(/^#(\S+)\s+#(\S+)$/);
    if (!m) return msg.reply(t(copy ? 'forward.list.copyUsage' : 'forward.list.moveUsage'));
    const [fromName, toName] = [readName(m[1]), readName(m[2])];
    if (!NAME.test(toName)) return msg.reply(t('forward.list.badName', { name: toName }));
    if (fromName === toName) return msg.reply(t('forward.list.moveSame'));

    const origin = await dbGet('SELECT * FROM forward_lists WHERE list = ?', [fromName]);
    if (!origin) return msg.reply(t('forward.list.notFound', { name: fromName }));

    const destination = await dbGet('SELECT * FROM forward_lists WHERE list = ?', [toName]);
    const everyValue = join(destination ? membersOf(destination) : [], membersOf(origin));
    const max = getSetting('forward.maxRecipients');
    if (everyValue.length > max) return msg.reply(t('forward.list.tooMany', { name: toName, n: everyValue.length, max }));

    // The description of the existing one stays; otherwise the origin's goes
    await save(toName, everyValue, destination?.description ?? origin.description);
    if (copy) {
        return msg.reply(destination
            ? t('forward.list.copyMerged', { from: fromName, to: toName, added: everyValue.length - membersOf(destination).length, n: everyValue.length })
            : t('forward.list.copied', { from: fromName, to: toName, n: everyValue.length }));
    }
    await dbRun('DELETE FROM forward_lists WHERE list = ?', [fromName]);
    await msg.reply(destination ? t('forward.list.merged', { from: fromName, to: toName, n: everyValue.length }) : t('forward.list.moved', { from: fromName, to: toName }));
}

async function describe(msg, text) {
    const { name: request, rest } = firstList(text);
    if (!request) return msg.reply(t('forward.list.descUsage'));

    const all = await listAll();
    const foundAlt3 = find(request, all.map(l => l.list));
    if (foundAlt3.length !== 1) return msg.reply(t('forward.list.notFound', { name: request }));
    const line = all.find(l => l.list === foundAlt3[0]);
    const name = line.list;

    if (!rest) {
        return msg.reply(line.description ? t('forward.list.descShown', { name, desc: line.description })
            : t('forward.list.descNone', { name }), undefined, WITHOUT_PREVIEW);
    }
    if (/^-rm$/i.test(rest)) {
        if (!line.description) return msg.reply(t('forward.list.descNone', { name }));
        await dbRun('UPDATE forward_lists SET description = NULL WHERE list = ?', [name]);
        return msg.reply(t('forward.list.descRemoved', { name }));
    }
    await dbRun('UPDATE forward_lists SET description = ? WHERE list = ?', [rest, name]);
    await msg.reply(t(line.description ? 'forward.list.descReplaced' : 'forward.list.descSaved', { name }), undefined, WITHOUT_PREVIEW);
}

/*
 * The #lists in a send's text (outside /.../ and "..."): removes them from the text and returns the members.
 * Whole name (no partial search). error: the message to reply with (a list that does not exist).
 * @returns {Promise<{ rest: string, destinations: object[] } | { error: string }>}
 */
async function expandLists(text) {
    await dbReady;
    const mask = text.replace(/\/[^/]*\/|"[^"]*"/g, (m) => ' '.repeat(m.length));
    const foundAlt4 = [...mask.matchAll(/(^|\s)#([^\s#]+)(?=\s|$)/g)];
    if (!foundAlt4.length) return { rest: text, destinations: [] };

    let rest = text;
    for (const m of [...foundAlt4].reverse()) {
        const marker = m.index + m[1].length;
        rest = rest.slice(0, marker) + ' '.repeat(m[0].length - m[1].length) + rest.slice(marker + m[0].length - m[1].length);
    }

    const names = [...new Set(foundAlt4.map(m => readName(m[2])))];
    const all = await listAll();
    const missing = names.filter(n => !all.some(l => l.list === n));
    if (missing.length) return { error: t('forward.list.notFound', { name: missing.join(', #') }) };

    const destinations = names.reduce((acc, n) => join(acc, membersOf(all.find(l => l.list === n))), []);
    return { rest: rest.replace(/[ \t]{2,}/g, ' ').trim(), destinations, names };
}

// The list-management options: true if the text was one of them (already handled), false if not
async function manage(msg, text) {
    await dbReady;
    const [option = '', ...words] = text.trim().split(/\s+/);
    const rest = text.trim().slice(option.length).trim();
    const name = option.toLowerCase();

    const handlers = {
        '-add': () => add(msg, rest), '-a': () => add(msg, rest),
        '-list': () => listLists(msg, rest), '-l': () => listLists(msg, rest),
        '-rm': () => removeFromList(msg, words.join(' ')), '-r': () => removeFromList(msg, words.join(' ')),
        '-move': () => transfer(msg, rest), '-m': () => transfer(msg, rest),
        '-copy': () => transfer(msg, rest, { copy: true }), '-c': () => transfer(msg, rest, { copy: true }),
        '-desc': () => describe(msg, rest)
    };
    if (!Object.hasOwn(handlers, name)) return false;
    await handlers[name]();
    return true;
}

// (the web's Forward page, src/web/forwardLists.js, saves with the same rules)
module.exports = { NAME, expandLists, listAll, manage, membersOf, readName, save, sorted };

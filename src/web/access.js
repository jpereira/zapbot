/*
 * Settings › Users and permissions: what /bot manages (+a/-a, +u/-u, +cmd/-cmd, +limit, -lc, -reset), in the web.
 * Everything is saved in the same settings the command uses (bot.admins, bot.users, bot.users.cmds,
 * bot.users.limits), so their checks are the same: a command an admin cannot delegate, a bad limit, a phone without
 * the country code... are refused with the same words.
 *
 *   accessOverview()           the admins, the users (rule, limits and how much of each is used), the commands by level
 *   manageAccess(op, body)     addAdmin, removeAdmin, saveUser, removeUser, everyone, reset
 */

const { client } = require('../client');
const { activeCommands } = require('../commands/base');
const { contactName, resolveGroupName, resolveLidToPhone } = require('../contacts');
const { printInfo } = require('../log');
const { isDelegable, recordRule } = require('../permissions');
const { ROLES } = require('../roles');
const { SETTINGS_SCHEMA, getSetting, setSetting, validateSetting } = require('../settings');
const { limitsWithUsage, limitsOf, recordLimit, readLimit, PERIODS } = require('../usageLimit');

// "5521...", "5521...:123-456@g.us" (only in that group) or "123-456@g.us" (the whole group)
function readItem(item) {
    const [number, onlyIn = null] = item.split(':');
    const group = !onlyIn && item.endsWith('@g.us');
    return { item, kind: group ? 'group' : onlyIn ? 'personInGroup' : 'person', phone: group ? null : number, group: group ? item : onlyIn };
}

const names = new Map();
async function nameOf(id) {
    if (!id) return null;
    if (names.has(id)) return names.get(id);
    const name = await (async () => {
        if (id.endsWith('@g.us')) return resolveGroupName(id);
        // a phone, a …@c.us or a …@lid (a chat of /bot +i): WhatsApp's contact, or the last name seen in that chat
        const contact = await client.getContactById(id.includes('@') ? id : `${id}@c.us`).catch(() => null);
        const seen = id.includes('@') ? await require('../db').dbGet(`SELECT sender_name FROM messages WHERE chat_id = ? AND from_me = 0
            AND sender_name IS NOT NULL ORDER BY timestamp DESC LIMIT 1`, [id]).catch(() => null) : null;
        return contactName(contact) || seen?.sender_name || (id === client.info?.wid?.user ? client.info?.pushname : null);
    })().catch(() => null);
    names.set(id, name);
    setTimeout(() => names.delete(id), 10 * 60 * 1000).unref?.();
    return name;
}

// The rule of an item (bot.users.cmds): all the common ones (none), only these, or all except these
function ruleOf(item) {
    const line = getSetting('bot.users.cmds').find(l => l.slice(0, l.lastIndexOf('=')) === item);
    if (!line) return { mode: 'all', commands: [] };
    const value = line.slice(line.lastIndexOf('=') + 1);
    const except = value.startsWith('!');
    return { mode: except ? 'except' : 'only', commands: (except ? value.slice(1) : value).split(',').filter(Boolean) };
}

function commandsByLevel() {
    const all = activeCommands();
    const list = (filter) => all.filter(filter).map(c => c.cmd).sort();
    return {
        user: list(c => c.role === ROLES.USER),
        delegable: list(c => c.role === ROLES.ADMIN && isDelegable(c.cmd)),
        admin: list(c => c.role === ROLES.ADMIN && !isDelegable(c.cmd)),
        owner: list(c => c.role === ROLES.OWNER)
    };
}

// What an item can use: the common ones (by its rule) and the delegable ones its "only" rule gives
function canUse(rule, levels) {
    if (rule.mode === 'only') return rule.commands.filter(c => levels.user.includes(c) || levels.delegable.includes(c)).sort();
    if (rule.mode === 'except') return levels.user.filter(c => !rule.commands.includes(c));
    return [...levels.user];
}

async function accessOverview() {
    const levels = commandsByLevel();
    const users = getSetting('bot.users');
    const everyone = users.includes('all');
    const admins = await Promise.all(getSetting('bot.admins').map(async phone => ({ phone, name: await nameOf(phone) })));
    const list = await Promise.all(users.filter(u => u !== 'all').map(async (item) => {
        const who = readItem(item);
        const rule = ruleOf(item);
        // the limits of this item and how much of each is used now (the window of its period)
        const usage = who.kind === 'group'
            ? await limitsWithUsage({ chatId: item, isGroup: true })
            : await limitsWithUsage({ number: who.phone, chatId: who.group, isGroup: who.kind === 'personInGroup' });
        const own = limitsOf(item);
        const limits = usage.filter(l => l.item === item && own.has(l.cmd)).map(l => ({ cmd: l.cmd, max: l.max, period: l.period, used: l.used, renews: l.renews }));
        return {
            ...who, name: await nameOf(who.phone ?? who.group), groupName: who.kind === 'personInGroup' ? await nameOf(who.group) : null,
            rule, limits, canUse: canUse(rule, levels)
        };
    }));
    // bot.ignore: the chats and the people whose commands get no answer (src/botIgnore.js)
    // (a private chat by its LID: the phone when WhatsApp knows it; the page never shows the raw id as a number)
    const ignored = await Promise.all(require('../botIgnore').active().map(async ({ id: entry, until }) => {
        const kind = entry.endsWith('@g.us') ? 'group' : entry.includes('@') ? 'chat' : 'person';
        const phoneId = entry.endsWith('@lid') ? await resolveLidToPhone(entry).catch(() => null) : entry;
        const phone = kind === 'group' || !phoneId || phoneId.endsWith('@lid') ? null : digits(phoneId);
        return { entry, until, kind, phone, name: (phone && await nameOf(phone)) || await nameOf(entry) };
    }));
    return { paused: Boolean(getSetting('bot.paused')), everyone, admins, users: list, ignored, levels, periods: PERIODS };
}

/* the changes */

const digits = (id) => String(id ?? '').replace(/@.*$/, '').replace(/\D/g, '');
const fail = (error) => ({ ok: false, error: String(error?.message ?? error) });

// A person's phone from what the picker gives: the number, or its WhatsApp id (a LID becomes the phone)
async function phoneOf(target) {
    const id = String(target ?? '').trim();
    if (!id) throw new Error('target: required');
    const resolved = id.endsWith('@lid') ? await resolveLidToPhone(id) : id;
    if (!resolved || resolved.endsWith('@lid')) throw new Error(`${id}: phone number not found`);
    return digits(resolved);
}

// An item from what the web sends: a person (its phone or id), a group (…@g.us), and a group to limit a person to
async function itemFrom(body) {
    const target = String(body.target ?? '').trim();
    if (!target) throw new Error('target: required');
    if (target.endsWith('@g.us')) return target.toLowerCase();
    const phone = await phoneOf(target);
    const onlyIn = String(body.onlyIn ?? '').trim().toLowerCase();
    return onlyIn ? `${phone}:${onlyIn}` : phone;
}

async function removeItem(item) {
    await setSetting('bot.users', getSetting('bot.users').filter(u => u !== item));
    await recordRule(item, null);
    await setSetting('bot.users.limits', getSetting('bot.users.limits').filter(l => l.slice(0, l.lastIndexOf('=')) !== item));
}

const OPS = {
    // a group or a chat (its id) or a person (the phone, a LID by its phone) the bot does not listen to
    async ignore(body) {
        const target = String(body.target?.id ?? body.target ?? '');
        const value = body.target?.group || target.endsWith('@g.us') ? target : body.person ? await phoneOf(body.target) : target;
        const r = await require('../botIgnore').ignore(value);
        if (!r.ok) return fail(`not a group, a chat or a phone: ${value}`);
        printInfo(`Web: access.ignore (${getSetting('bot.ignore').length} ignored)`);
        return { ok: true };
    },
    async unignore(body) {
        const r = await require('../botIgnore').unignore(String(body.entry ?? ''));
        return r.ok ? { ok: true } : fail('not ignored');
    },
    async addAdmin(body) {
        const phone = await phoneOf(body.target);
        validateSetting('bot.admins', [phone]);
        const admins = getSetting('bot.admins');
        if (!admins.includes(phone)) await setSetting('bot.admins', [...admins, phone]);
        printInfo(`Web: access.addAdmin (${getSetting('bot.admins').length} admin(s))`);
        return { ok: true };
    },
    async removeAdmin(body) {
        const phone = digits(body.phone);
        await setSetting('bot.admins', getSetting('bot.admins').filter(a => a !== phone));
        printInfo(`Web: access.removeAdmin (${getSetting('bot.admins').length} admin(s))`);
        return { ok: true };
    },
    // Adds or edits a user: who (and, a person, the group it is limited to), the rule of commands and the limits
    async saveUser(body) {
        const item = await itemFrom(body);
        const previous = body.previous ? String(body.previous) : null;
        const mode = ['all', 'only', 'except'].includes(body.mode) ? body.mode : 'all';
        const commands = [...new Set((Array.isArray(body.commands) ? body.commands : []).map(String))];
        if (mode !== 'all' && !commands.length) throw new Error(mode === 'only' ? 'only: pick at least one command' : 'except: pick at least one command');
        const limits = (Array.isArray(body.limits) ? body.limits : []).filter(l => l?.cmd && l?.max);
        // checked before anything is saved: a bad limit leaves the user as it was
        const limitText = limits.map(l => `${l.cmd}:${recordLimit(readLimit(`${l.max}${l.period && l.period !== 'total' ? `/${l.period}` : ''}`))}`).join(',');

        // everything checked by the settings before anything is saved: a refusal leaves the user as it was
        validateSetting('bot.users', [item]);
        if (mode !== 'all') validateSetting('bot.users.cmds', [`${item}=${mode === 'only' ? '' : '!'}${commands.join(',')}`]);
        if (limitText) validateSetting('bot.users.limits', [`${item}=${limitText}`]);

        const users = getSetting('bot.users').filter(u => u !== previous);
        await setSetting('bot.users', users.includes(item) ? users : [...users, item]);
        if (previous && previous !== item) await removeItem(previous);
        await recordRule(item, mode === 'all' ? null : { only: mode === 'only', commands });
        const other = getSetting('bot.users.limits').filter(l => l.slice(0, l.lastIndexOf('=')) !== item);
        await setSetting('bot.users.limits', limitText ? [...other, `${item}=${limitText}`] : other);
        printInfo(`Web: access.saveUser (${mode}, ${commands.length} command(s), ${limits.length} limit(s))`);
        return { ok: true, item };
    },
    async removeUser(body) {
        await removeItem(String(body.item ?? ''));
        printInfo('Web: access.removeUser');
        return { ok: true };
    },
    // Everyone uses the common commands (bot.users = all), or back to the list
    async everyone(body) {
        await setSetting('bot.users', body.on ? ['all'] : []);
        printInfo(`Web: access.everyone ${body.on ? 'on' : 'off'}`);
        return { ok: true };
    },
    // /bot -reset: every user and their limits out (the admins and on/off stay)
    async reset() {
        const n = getSetting('bot.users').length;
        for (const key of ['bot.users', 'bot.users.cmds', 'bot.users.limits']) await setSetting(key, SETTINGS_SCHEMA[key].default);
        printInfo(`Web: access.reset: ${n} user(s) and their limits removed`);
        return { ok: true, removed: n };
    }
};

async function manageAccess(op, body = {}) {
    const run = Object.hasOwn(OPS, String(op)) ? OPS[op] : null; // not an inherited name ("constructor")
    if (!run) return fail(`unknown operation: ${op}`);
    try {
        return await run(body);
    } catch (err) {
        return fail(err);
    }
}

module.exports = { ACCESS_OPS: Object.keys(OPS), accessOverview, manageAccess };

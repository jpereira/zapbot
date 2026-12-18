/*
 * Comando /bot.
 */

const { activeCommands, findCommand, getCommandSyntax } = require('./base');
const { ROLES: LEVEL } = require('../roles');
const { isOOwner, peopleItems } = require('./set');
const { client, completeNotice } = require('../client');
const { chatCurrentIds, contactName, resolveLidToPhone, resolveGroupName } = require('../contacts');
const {
    describeDestination, describeDestinations, languageOfDestinations, sendToDestinations, extractDestinations, resolveDestinations
} = require('../destinations');
const { waitConfirmation, authorOf: author } = require('../choices');
const { GetOptFromCommand } = require('../options');
const { boxes } = require('../imap');
const { printInfo } = require('../log');
const { isDelegable, describeRule, permissionHere, recordRule, ruleOf } = require('../permissions');
const { commandLimitable, describeLimit, storeLimit: recordLimit, readLimit, limitsOf } = require('../usageLimit');
const {
    ADMIN_NOTICES, SETTINGS_SCHEMA, adminMuted, adminNotices, setAdminMuted, userCommand, getSetting, setSetting, validateSetting
} = require('../settings');
const { definePassword } = require('../login');
const { noticeModel } = require('../noPermission');
const { testText } = require('../diagnostics');
const { infoText } = require('../system');
const {
    schedulingDaily, scheduleStatusDaily, turnOffStatusDaily, statusDestinations, whereGoes,
    statusText
} = require('../status');
const { fmtWhen, readHour } = require('../util/when');
const { maskPhones, removeOptionMask } = require('../util/phone');
const { contextDebug } = require('../debugContext');
const { inLanguage, t } = require('../i18n');

/*
 * /bot: the bot and who uses it (settings 'bot.paused', 'bot.admins' and 'bot.users')
 * /bot           → the status (the same as -status): the state, the 24 h report and who uses it
 * /bot -on|-off  → turns on and off: when off, ALL commands are ignored, except /bot
 * (the admin and user lists stay as they are)
 * /bot -list-users → the users of this chat (in a group, those from there; in your private chat, all)
 * /bot -list-users all → all users, in any chat (in a group, with the outside phones
 *                     escondidos)
 * /bot -passwd <password|off> → (owner) sets the login password (only the hash stays in the database)
 * /bot -login <password>      → whoever is an outsider, in private, becomes admin; the owner is notified (WhatsApp and email)
 * /bot -reset    → removes all users and their limits (the admins and the on/off stay)
 * /bot -reset force → puts everything back to default: also removes the extra admins and turns the bot on
 * Deleted-message recovery, /watch and the alerts keep working with it off.
 *
 * The IRC shortcuts (o: operator, commands; v: voice, only speaks), owner only, one at a time:
 *   /bot +a|-a <person...>        → adiciona e tira admins (bot.admins)
 * /bot +u|-u <person|group...>  → adds and removes users (bot.users)
 * The person is /Name/, "Name", @mention or +number, as in -to. With nobody, the
 * the current chat: in a group, the group (which does not become admin); in someone's private chat, the person.
 * A person's +u typed in a group applies only in that group.
 *
 * The report (src/status.js) accepts -to and -mask; the versions (src/system.js), -mask:
 * /bot -status (-s)         → the report now (the same as /bot with no option)
 * /bot -s 06h [-to <dest>]  → every day at 06:00 (Brasília), in your private chat or in the -to
 * /bot -s -to <dest>        → the report now, to the -to (people, groups, emails)
 * /bot -s off               → turns off the daily send
 * /bot -info (-i)           → versions (Node.js, whatsapp-web.js, Chromium...) and the system
 */
// Who uses the commands, by bot.users
function whoUses() {
    const users = getSetting('bot.users');
    const admins = getSetting('bot.admins').length ? t('adm.bot.andAdmins') : '';
    if (users.includes('all')) return t('adm.bot.everyone');
    if (!users.length) return t('adm.bot.ownerOnly', { admins });
    return t('adm.bot.ownerAndList');
}

// The marks of each role
const ROLES = { owner: '🤖', admin: '👑', user: '🗣️', none: '🚫' };

// The phones of whoever is in the group (the LID becomes the phone)
async function groupMembers(chatId) {
    const chat = await client.getChatById(chatId).catch(() => null);
    const members = new Set();
    for (const p of chat?.participants ?? []) {
        const id = p.id?._serialized ?? '';
        const phone = id.endsWith('@lid') ? await resolveLidToPhone(id) : id;
        if (phone) members.add(phone.split('@')[0]);
    }
    return members;
}

/*
 * A list item: the person (the phone), the group (the @g.us id) or the person
 * only in a group ("phone:group", /bot +u typed in the group).
 */
function readItem(item) {
    const [number, soIn = null] = item.split(':');
    return { number, soEm: soIn, isGroup: !soIn && item.endsWith('@g.us') };
}

/*
 * Who the list shows, by the chat where the command was typed:
 * - in your private chat (or with -list-users all): everyone;
 * - in a group: who participates in it, the group itself and whoever only has permission in it;
 * - in someone's private chat: only that person.
 * members: in a group, the phones of whoever is in it; that of whoever is not leaves
 * hidden (with -list-users all, everyone shows up, but without giving away the number
 * from nobody to the group). Outside a group, null: nothing is hidden.
 */
async function chatScope({ chatId, isGroup, all: everyValue = false } = {}) {
    if (isGroup) {
        const members = await groupMembers(chatId);
        const group = (item) => {
            const { number, soEm: soIn, isGroup } = readItem(item);
            if (isGroup) return item === chatId;
            return soIn ? soIn === chatId : members.has(number);
        };
        const show = everyValue ? null : group;
        return { chatId, members, show, where: t('adm.bot.whereGroup'), here: t('adm.bot.hereGroup') };
    }

    const ids = chatId ? await chatCurrentIds(chatId) : [];
    if (everyValue || !chatId || ids.includes(client.info.wid._serialized)) {
        return { chatId, members: null, show: null };
    }

    const phone = ids.find(i => i.endsWith('@c.us'))?.split('@')[0];
    const person = (item) => readItem(item).number === phone;
    return { chatId, members: null, show: person, where: t('adm.bot.whereChat'), here: t('adm.bot.hereChat') };
}

// 5521999982222 → 5521•••••2222 (the country code and area code stay, and the last 4)
const mask = (n) => `${n.slice(0, 4)}${'•'.repeat(Math.max(1, n.length - 8))}${n.slice(-4)}`;
const numberVisible = (n, members) => contextDebug().maskPhones ? maskPhones(n)
    : members && !members.has(n) ? mask(n) : n;

// A phone's or group's name: the group's, the contact's or, for you, your profile's
async function itemName(item) {
    if (item.endsWith('@g.us')) return resolveGroupName(item).catch(() => null);

    // You are rarely in your own address book: your profile name counts
    const contact = await client.getContactById(`${item}@c.us`).catch(() => null);
    return contactName(contact) || (isOOwner(item) ? client.info.pushname : null);
}

// " · only in this group" or " · only in 👥 Amigos Faculdade" (the person is in a single group)
async function soInText(soIn, scope) {
    if (!soIn) return '';
    if (soIn === scope?.chatId) return t('adm.bot.onlyInGroup');
    return t('adm.bot.onlyInNamed', { name: await itemName(soIn) || soIn });
}

/*
 * An item as the rest of the bot shows a destination: "👤 Maria Lucia · +5521988887777",
 * "👤 +5521977777777" (no name) or "👥 Grupo Familia"; the person in a single group,
 * with the group at the end.
 */
async function describeItem(item, scope) {
    const { number, soEm: soIn, isGroup } = readItem(item);
    const name = await itemName(number);
    if (isGroup) return describeDestination({ id: item, name: name || item, group: true });

    const phone = `+${numberVisible(number, scope?.members)}`;
    const person = name ? `${describeDestination({ name, group: false })} · ${phone}` : `👤 ${phone}`;
    return person + await soInText(soIn, scope);
}

/*
 * Each one's role, by the highest: 🤖 the owner (the bot account, which already uses
 * everything), 👑 admin or 🗣️ user.
 */
function marks(item, admins, users) {
    const { number, soEm: soIn } = readItem(item);
    if (soIn) return [`${ROLES.user} +u`];
    return [
        isOOwner(number) && `${ROLES.owner} ${t('adm.bot.markOwner')}`,
        admins.includes(item) && `${ROLES.admin} +a`,
        users.includes(item) && `${ROLES.user} +u`
    ].filter(Boolean);
}

/*
 * Admins (+a) and users (+u) in a single list: whoever is in both appears once
 * time, with both marks. First the admins, in each setting's order.
 * new ones: those who just joined (with ✅). tip: 'all' (the -list-users all, with
 * the care not to expose outsiders) or 'users' (the -list-users, in the reply
 * do +a/+u).
 */
async function usersList(scope, { added: freshAlt3 = [], hint: tip = 'todos' } = {}) {
    const admins = getSetting('bot.admins');
    const users = getSetting('bot.users').filter(i => i !== 'all');
    const everyValue = [...new Set([...admins, ...users])];
    if (!everyValue.length) return '';

    // Only this chat's: how many were left out, and how to see everyone
    const { show, where, here } = scope;
    const items = show ? everyValue.filter(show) : everyValue;
    const outside = everyValue.length - items.length;
    const asSee = tip === 'todos' ? t('adm.bot.seeAllHint', { where }) : t('adm.bot.listUsersHint');
    const footer = outside ? `\n\n${t('adm.bot.footerOutside', { where, out: outside, howToSee: asSee })}` : '';
    const title = show ? t('adm.bot.usersTitleScoped', { n: items.length, here }) : t('adm.bot.usersTitle', { n: items.length });
    if (!items.length) return `${title}\n${t('adm.bot.nobody', { where })}${footer}`;

    const lines = await Promise.all(items.map(async (item) => {
        const fresh = freshAlt3.includes(item) ? ' ✅' : '';
        // The +cmd|-cmd rule below (admin uses everything: without it)
        const rule = !admins.includes(item) && ruleOf(item);
        const limits = admins.includes(item) ? [] : [...limitsOf(item)].map(([c, l]) => `${c} ${describeLimit(l)}`);
        // an admin who turned off some of the bot's notices (/bot -notify)
        const muted = admins.includes(item) ? adminMuted(item) : [];
        return `• ${marks(item, admins, users).join(' ')} · ${await describeItem(item, scope)}${fresh}` +
            (muted.length ? `\n 🔕 ${muted.join(', ')}` : '') +
            (rule ? `\n → ${describeRule(rule)}` : '') +
            (limits.length ? `\n ⏱️ ${limits.join(', ')}` : '');
    }));

    const owner = items.some(i => !readItem(i).soEm && isOOwner(i));
    return `${title}\n${lines.join('\n')}\n\n${permissions({ owner })}${footer}`;
}

// The bot's notices the admins get too (bot.admins.notify): in the status, in your private chat, when there is one
function adminNoticesLine(scope) {
    if (scope.show || !getSetting('bot.admins').length) return '';
    const notify = getSetting('bot.admins.notify');
    return `\n\n${t('adm.bot.adminNotices', { list: notify.length ? notify.join(', ') : t('adm.bot.adminNoticesNone') })}`;
}

// What each mark means (the owner's, with only you in the list; the no-permission one, in /whois)
function permissions({ owner = false, noPermission: withoutPermission = false } = {}) {
    return `${t('adm.bot.permTitle')}\n` +
        (owner ? `${t('adm.bot.permOwner', { e: ROLES.owner })}\n` : '') +
        `${t('adm.bot.permAdmin', { e: ROLES.admin })}\n` +
        t('adm.bot.permUser', { e: ROLES.user }) +
        (withoutPermission ? `\n${t('adm.bot.permNone', { e: ROLES.none })}` : '');
}

// On or off, and who uses the commands
const botState = () => (getSetting('bot.paused') ? t('adm.bot.paused') : t('adm.bot.active')) + '\n' + whoUses();

// The -list-users [all] list (with nobody in it, the line of who uses the commands)
async function usersText(chat) {
    return await usersList(await chatScope(chat)) || whoUses();
}

// /bot without an option and -status: the state at the top, the report, the users and the daily send
async function report(chat) {
    const scope = await chatScope(chat);
    const users = await usersList(scope);
    const text = await statusText(Date.now(), { botState: botState(), users: users && `${users}${adminNoticesLine(scope)}` });
    return `${text}\n\n${t('adm.bot.moreInfo')}`;
}

// +a/-a (bot.admins), +u/-u (bot.users) and +cmd/-cmd (each user's commands), in any
// order
const SHORTCUT = /(^|\s)[+-](a|u|cmd|limit)(?=\s|$)/;
const IGNORE_OP = /(^|\s)([+-])i(?=\s|$)/;
const FORWARD_OP = /(^|\s)([+-])f(?=\s|$)/;
const OPTION_RESET = /(^|\s)-(?:reset|r)(?=\s|$)/;
const OPTION_LIMIT = /(^|\s)([+-])limit(?:\s+([^\s+-]\S*))?(?=\s|$)/;
const OPERATION = /(^|\s)([+-])([au])(?=\s|$)/;
const OPTION_CMD = /(^|\s)([+-])cmd(?:\s+((?:[^\s+,-][^\s,]*,\s*)*[^\s+,-][^\s,]*))?(?=\s|$)/;
const SHORTCUT_LIST = { a: 'bot.admins', u: 'bot.users' };

/*
 * The shortcut text: the operation (+a/-a/+u/-u), +cmd/-cmd and its commands,
 * -list-users all (the reply with everyone; without all is the normal one) and the rest (who).
 */
function readShortcut(text) {
    let rest = ` ${text} `;
    const remove = (re) => {
        const m = rest.match(re);
        if (m) rest = rest.slice(0, m.index) + m[1] + rest.slice(m.index + m[0].length);
        return m;
    };
    const everyValue = Boolean(remove(/(^|\s)-(?:list-users|lu)\s+all(?=\s|$)/));
    remove(/(^|\s)-(?:list-users|lu)(?=\s|$)/);
    const limit = remove(OPTION_LIMIT);
    const cmd = remove(OPTION_CMD);
    const op = remove(OPERATION);
    const reset = Boolean(remove(OPTION_RESET));
    return {
        reset,
        limit: limit ? { sign: limit[2], text: limit[3] ?? '' } : null,
        op: op ? { sign: op[2], letter: op[3] } : null,
        cmd: cmd ? { sign: cmd[2], text: cmd[3] ?? '' } : null,
        all: everyValue,
        who: rest.trim()
    };
}

// "/stocks,/crypto meme" → ['/stocks', '/crypto', '/meme']; "all" → ['all']; invalid: throws
function readCommands(text) {
    const names = text.split(/[\s,]+/).filter(Boolean);
    if (!names.length) throw new Error(t('adm.bot.needCommands'));
    if (names.length === 1 && /^all$/i.test(names[0])) return ['all'];
    return [...new Set(names.map(userCommand))];
}

/*
 * Nobody, the chat where the command was typed: in a group, the group; in the
 * someone's private chat, the person (by phone). In your private chat, there is no one.
 * @returns {Promise<string[]|null>} null: already replied the error
 */
async function chatItems(msg, key, { chatId, isGroup }) {
    if (isGroup) {
        if (key === 'bot.users') return [chatId];
        await msg.reply(t('adm.bot.groupNotAdmin'));
        return null;
    }

    const ids = await chatCurrentIds(chatId);
    if (ids.includes(client.info.wid._serialized)) {
        await msg.reply(t('adm.bot.ownPrivate'));
        return null;
    }

    const phone = ids.find(i => i.endsWith('@c.us'));
    if (!phone) {
        await msg.reply(t('adm.bot.noPhone'));
        return null;
    }
    return [phone.split('@')[0]];
}

/*
 * The text's items (names, mentions, numbers, groups), already validated. In a
 * group, a person's +u applies only in that group ("phone:group").
 * @returns {Promise<string[]|null>} null: already replied the error
 */
async function textItems(msg, key, text, { chatId, isGroup }) {
    const raw = await peopleItems(msg, key, text);
    if (raw === null) return null;

    let items;
    try {
        items = validateSetting(key, raw);
    } catch (e) {
        await msg.reply(`❌ ${e.message}`);
        return null;
    }
    if (items.includes('all')) {
        await msg.reply(t('adm.bot.needWho'));
        return null;
    }

    const soInGroup = key === 'bot.users' && isGroup;
    return items.map(i => (soInGroup && !i.endsWith('@g.us') ? `${i}:${chatId}` : i));
}

/*
 * What comes out with -u: in a group, their permission (or, without it, the general one); in the
 * private, all of the person's (the general one and each group's).
 */
function aRemove(item, current, { isGroup }) {
    const { number, soEm: soIn } = readItem(item);
    if (soIn && isGroup) return current.includes(item) ? [item] : current.filter(i => i === number);
    if (readItem(item).isGroup) return current.filter(i => i === item);
    return current.filter(i => readItem(i).number === number);
}

/*
 * +a|-a|+u|-u: changes the list and replies with this chat's list (those who joined,
 * with ✅; those that left, in a 🗑️ line on top). Those that entered and do not appear
 * on the list here get a ✅ line on top.
 */
async function changeList(msg, key, items, append, chat) {
    const current = getSetting(key);
    const admin = key === 'bot.admins';
    const scope = await chatScope(chat);
    const short = (list) => Promise.all(list.map(i => describeItem(i, scope)));

    if (append && current.includes('all')) {
        await msg.reply(t('adm.bot.everyoneAlready'));
        return;
    }

    let freshAlt3;
    let removed = [];
    if (append) {
        // Already has it: the item itself or, for whoever would only gain a group, the general permission
        freshAlt3 = items.filter(i => !current.includes(i) && !current.includes(readItem(i).number));
        if (!freshAlt3.length) {
            await msg.reply(t(admin ? 'adm.bot.alreadyAdmin' : 'adm.bot.alreadyUser', { list: (await short(items)).join(', ') }));
            return;
        }
        await setSetting(key, [...current, ...freshAlt3]);
        // Whoever joins starts with no rule (an old one, from before leaving through /set, does not come back)
        if (key === 'bot.users') for (const i of freshAlt3) await recordRule(i, null);
    } else {
        removed = [...new Set(items.flatMap(i => aRemove(i, current, chat)))];
        if (!removed.length) {
            await msg.reply(t(admin ? 'adm.bot.notAdmin' : 'adm.bot.notUser', { list: (await short(items)).join(', ') }));
            return;
        }
        await setSetting(key, current.filter(i => !removed.includes(i)));
        if (key === 'bot.users') {
            for (const i of removed) {
                await recordRule(i, null);
                for (const c of limitsOf(i).keys()) await recordLimit(i, c, null);
            }
        }
    }
    printInfo(`/bot: ${key} ${append ? '+' : '-'} ${JSON.stringify(append ? freshAlt3 : removed)}`);

    const list = await usersList(scope, { added: freshAlt3 ?? [], hint: 'usuarios' });
    const listOutside = (freshAlt3 ?? []).filter(i => scope.show && !scope.show(i));
    const inTop = [
        ...(await Promise.all(removed.map(async i => `🗑️ ${await describeItem(i, scope)}`))),
        ...(await Promise.all(listOutside.map(async i => `✅ ${await describeItem(i, scope)}`)))
    ];
    await msg.reply((inTop.length ? `${inTop.join('\n')}\n\n` : '') + (list || whoUses()));
}

/*
 * -list-commands: the commands by level. The user's are the common ones (the ones +u can use); "delegable" are the admin's
 * that the owner can give to a user with +cmd /name; the admin's and the owner's use the rest.
 */
function commandsByLevel() {
    const all = activeCommands();
    const names = (filter) => all.filter(filter).map(c => c.cmd).sort();
    const user = names(c => c.role === LEVEL.USER);
    const delegable = names(c => c.role === LEVEL.ADMIN && isDelegable(c.cmd));
    const admin = names(c => c.role === LEVEL.ADMIN && !isDelegable(c.cmd));
    const owner = names(c => c.role === LEVEL.OWNER);
    const line = (key, list) => t(key, { n: list.length, list: list.join(', ') });
    return [line('adm.bot.levelUser', user), line('adm.bot.levelDelegable', delegable),
        line('adm.bot.levelAdmin', admin), line('adm.bot.levelOwner', owner), t('adm.bot.levelFooter')].join('\n\n');
}

/*
 * -list-commands /person/: everything the person can use and their limits: the level (owner, admin or user), what
 * the +cmd rule leaves them and, for whoever has something only in a group, what they use there.
 */
async function commandsOfPerson(msg, whoText, chat) {
    const items = await textItems(msg, 'bot.users', whoText, chat);
    if (!items) return;

    const numbers = [...new Set(items.map(i => readItem(i).number))].filter(n => !n.endsWith('@g.us'));
    if (!numbers.length) {
        await msg.reply(t('adm.bot.lcPersonOnly'));
        return;
    }

    const scope = await chatScope({ ...chat, all: true });
    const users = getSetting('bot.users');
    const admins = getSetting('bot.admins');
    const names = activeCommands().filter(c => c.role !== LEVEL.OWNER).map(c => c.cmd).sort();
    const limitsText = (item) => [...limitsOf(item)].map(([c, l]) => `${c} ${describeLimit(l)}`).join(', ');
    const parts = [];

    for (const number of numbers) {
        const who = await describeItem(number, scope);
        if (isOOwner(number)) {
            parts.push(`${ROLES.owner} ${who}\n${t('adm.bot.lcOwner')}`);
            continue;
        }

        const lines = [who];
        const isAdmin = admins.includes(number);
        const general = users.includes('all') || users.includes(number);
        const inGroups = users.filter(u => readItem(u).soEm && readItem(u).number === number);

        if (isAdmin) {
            lines.push(`${ROLES.admin} +a\n${t('adm.bot.lcCan', { n: names.length, list: names.join(', ') })}`);
            parts.push(lines.join('\n'));
            continue;
        }
        if (!general && !inGroups.length) {
            parts.push(`${who}\n${t('adm.bot.lcNobody')}`);
            continue;
        }

        if (general) {
            const allowed = names.filter(c => permissionHere({ number, chatId: null, isGroup: false }).can(c));
            const rule = ruleOf(number);
            lines.push(`${ROLES.user} +u${rule ? ` · ${describeRule(rule)}` : ''}`);
            lines.push(t('adm.bot.lcCan', { n: allowed.length, list: allowed.join(', ') }));
            const limits = limitsText(number);
            if (limits) lines.push(t('adm.bot.lcLimits', { list: limits }));
        }
        for (const item of inGroups) {
            const allowed = names.filter(c => permissionHere({ number, chatId: item.slice(item.indexOf(':') + 1), isGroup: true }).can(c));
            const rule = ruleOf(item);
            lines.push(`${await describeItem(item, scope)}${rule ? ` · ${describeRule(rule)}` : ''}`);
            lines.push(t('adm.bot.lcCan', { n: allowed.length, list: allowed.join(', ') }));
            const limits = limitsText(item);
            if (limits) lines.push(t('adm.bot.lcLimits', { list: limits }));
        }
        parts.push(lines.join('\n'));
    }
    await msg.reply(parts.join('\n\n'));
}

/*
 * +cmd|-cmd: each user's rule. Together with +u, defines the rule:
 * +u +cmd /a,/b = only those; +u -cmd /a = all, except that one. Alone:
 * +cmd: (an admin command only enters "Only") whoever is not a user enters only with these; "Only" gains these; "All,
 * except" lets those in again; whoever uses all stays as is; all deletes the rule;
 * -cmd: "Only" loses these (the last one, no: that is -u); whoever uses all stays
 *         "Todos, menos" esses; "Todos, menos" ganha esses.
 * In a group, the person is the one there ("phone:group") or, without it, the one from any chat.
 */
async function changeCommands(msg, items, { sign: signal, commands, withV }, chat, afterRecord = null) {
    const users = getSetting('bot.users');
    if (users.includes('all')) {
        await msg.reply(t('adm.bot.everyoneAlready'));
        return;
    }

    const scope = await chatScope(chat);
    const all = commands.includes('all');
    const admins = commands.filter(isDelegable);
    const changed = [];
    const newUsers = [];
    const dropped = new Set();
    const notices = [];
    const targets = [];

    for (const item of items) {
        const { number, soEm: soIn } = readItem(item);
        const target = !users.includes(item) && soIn && users.includes(number) ? number : item;
        targets.push(target);
        const isUser = users.includes(target);
        const rule = ruleOf(target);
        const who = await describeItem(target, scope);
        // The rule list with these (union) and without these (leftover)
        const union = rule ? [...new Set([...rule.commands, ...commands])] : commands;
        const leftOver = rule ? rule.commands.filter(c => !commands.includes(c)) : [];
        let fresh;

        if (withV) {
            fresh = all ? null : { only: signal === '+', commands };
        } else if (signal === '+') {
            if (!isUser || all) fresh = all ? null : { only: true, commands };
            else if (!rule?.only && admins.length) {
                notices.push(t('adm.bot.adminNeedsOnly', { who, admins: admins.join(', '), ex: admins[0] }));
                continue;
            } else if (!rule) {
                notices.push(t('adm.bot.alreadyAll', { who }));
                continue;
            } else if (rule.only) fresh = { only: true, commands: union };
            else fresh = leftOver.length ? { only: false, commands: leftOver } : null;
        } else {
            if (!isUser) {
                notices.push(t('adm.bot.notUserWho', { who }));
                continue;
            }
            if (all || (rule?.only && !leftOver.length)) {
                notices.push(t('adm.bot.nothingLeft', { who }));
                continue;
            }
            if (!rule) fresh = { only: false, commands };
            else fresh = rule.only ? { only: true, commands: leftOver } : { only: false, commands: union };
        }

        // +cmd all on the person (not on a group or on "phone:group"): back to all the common ones everywhere, so
        // what they had only in a group (the entry, its rule and its limits) goes too
        const stray = all && signal === '+' && !readItem(target).soEm && !readItem(target).isGroup
            ? users.filter(u => readItem(u).soEm && readItem(u).number === number) : [];

        const same = JSON.stringify(fresh) === JSON.stringify(rule);
        if (isUser && same && !stray.length) {
            notices.push(t('adm.bot.nothingChanged', { who, rule: rule ? ` (${describeRule(rule)})` : '' }));
            continue;
        }
        if (!isUser) newUsers.push(target);
        await recordRule(target, fresh);
        for (const u of stray) {
            await recordRule(u, null);
            for (const c of limitsOf(u).keys()) await recordLimit(u, c, null);
            dropped.add(u);
        }
        changed.push(target);
    }

    if (newUsers.length || dropped.size) await setSetting('bot.users', [...users.filter(u => !dropped.has(u)), ...newUsers]);
    // The +limit on the same line: saves now (the users already exist) and the list below already shows the ⏱️
    if (afterRecord) notices.push(...await afterRecord(targets));
    if (!changed.length) {
        await msg.reply(notices.join('\n'));
        return;
    }
    printInfo(`/bot: bot.users.cmds ${signal}cmd ${commands.join(',')} → ${JSON.stringify(changed)}`);

    const list = await usersList(scope, { added: changed, hint: 'usuarios' });
    const listOutside = changed.filter(i => scope.show && !scope.show(i));
    const inTop = [
        ...notices,
        ...(await Promise.all(listOutside.map(async i => {
            const rule = ruleOf(i);
            const limits = [...limitsOf(i)].map(([c, l]) => `${c} ${describeLimit(l)}`);
            return `✅ ${await describeItem(i, scope)}${rule ? `\n → ${describeRule(rule)}` : ''}` +
                (limits.length ? `\n ⏱️ ${limits.join(', ')}` : '');
        })))
    ];
    await msg.reply((inTop.length ? `${inTop.join('\n')}\n\n` : '') + (list || whoUses()));
}

/*
 * +limit N[/period] (with the +cmd on the same line) records the limit of those commands for the items;
 * -limit /cmd,/cmd (or all) removes it. It only applies to whoever is a user (bot.users).
 */
async function applyLimits(targets, limit, commands, chat) {
    const users = getSetting('bot.users');
    const scope = await chatScope(chat);
    const parsedLimit = readLimit(limit.text);
    const notices = [];
    for (const target of targets) {
        if (!users.includes(target)) {
            notices.push(t('usage.notUser', { who: await describeItem(target, scope) }));
            continue;
        }
        for (const cmd of commands) await recordLimit(target, cmd, parsedLimit);
    }
    printInfo(`/bot: bot.users.limits +limit ${limit.text} ${commands.join(',')} → ${JSON.stringify(targets)}`);
    return notices;
}

async function changeLimits(msg, items, limit, commands, chat) {
    const users = getSetting('bot.users');
    const scope = await chatScope(chat);
    const lines = [];

    if (limit.sign === '+') {
        const parsedLimit = readLimit(limit.text);
        for (const cmd of commands) {
            if (!commandLimitable(cmd)) throw new Error(t('usage.notLimitable', { cmd }));
        }
        for (const item of items) {
            const { number, soEm: soIn } = readItem(item);
            const target = !users.includes(item) && soIn && users.includes(number) ? number : item;
            if (!users.includes(target)) {
                lines.push(t('usage.notUser', { who: await describeItem(target, scope) }));
                continue;
            }
            for (const cmd of commands) await recordLimit(target, cmd, parsedLimit);
            lines.push(`⏱️ ${await describeItem(target, scope)}\n → ${commands.join(', ')}: ${describeLimit(parsedLimit)}`);
        }
    } else {
        for (const item of items) {
            const { number, soEm: soIn } = readItem(item);
            const target = limitsOf(item).size || !soIn ? item : number;
            const own = [...limitsOf(target).keys()];
            const remove = commands.includes('all') ? own : commands.filter(c => own.includes(c));
            for (const cmd of remove) await recordLimit(target, cmd, null);
            lines.push(remove.length
                ? `✅ ${await describeItem(target, scope)}\n → ${t('usage.removed', { cmds: remove.join(', ') })}`
                : t('usage.nothingToRemove', { who: await describeItem(target, scope) }));
        }
    }
    printInfo(`/bot: bot.users.limits ${limit.sign}limit → ${JSON.stringify(items)}`);
    await msg.reply(lines.join('\n'));
}

/*
 * +u all / -u all (any too): the whole bot.users at once. "Everyone" cannot live with names in the list (true is
 * alone), so the users there (and their +cmd and +limit) go: with someone there, a Yes/No first (-y skips it).
 */
async function everyone(msg, on, { chatId, yes }) {
    const current = getSetting('bot.users');
    if (on && current.includes('all')) return msg.reply(t('adm.bot.everyoneAlready'));
    if (!on && !current.includes('all')) return msg.reply(t('adm.bot.everyoneNot'));
    if (on && current.length && !yes) {
        const seconds = CONFIRM_IGNORE_MS / 1000;
        const scope = await chatScope({ chatId, isGroup: chatId.endsWith('@g.us') });
        const list = (await Promise.all(current.slice(0, 8).map(i => describeItem(i, scope)))).join(', ') + (current.length > 8 ? '…' : '');
        const question = await msg.reply(t('adm.bot.everyoneAsk', { n: current.length, list, seconds }));
        const confirmed = await waitConfirmation(chatId, {
            ms: CONFIRM_IGNORE_MS,
            author: author(msg),
            onExpire: () => completeNotice(msg, question, t('adm.bot.ignoreExpired', { seconds }))
        });
        if (confirmed === false) await msg.reply(t('adm.bot.nothingChangedShort'));
        if (!confirmed) return null;
    }
    if (on) {
        for (const i of current) {
            await recordRule(i, null);
            for (const c of limitsOf(i).keys()) await recordLimit(i, c, null);
        }
    }
    await setSetting('bot.users', on ? ['all'] : []);
    printInfo(`/bot: bot.users ${on ? 'all' : 'nobody'}`);
    return msg.reply(t(on ? 'adm.bot.everyoneOn' : 'adm.bot.everyoneOff'));
}

async function runShortcut(msg, text, chatCurrent, info = {}) {
    const { op, cmd, limit, reset, all: everyValue, who } = readShortcut(text);
    info.op = op;
    const key = SHORTCUT_LIST[op?.letter ?? 'u'];
    const chat = { ...chatCurrent, all: everyValue };


    // +u all|any: everyone uses the common commands (bot.users true); -u all|any: only you and the admins again
    if (op?.letter === 'u' && !cmd && !limit && !reset && /^(?:all|any)(?:\s+-y(?:es)?)?$/i.test(who)) {
        await everyone(msg, op.sign === '+', { chatId: chatCurrent.chatId, yes: /-y/i.test(who) });
        return;
    }

    // -r|-reset +u <person>: the person back to the common commands only (see resetUser)
    if (reset && (op?.letter !== 'u' || op.sign !== '+' || cmd || limit)) {
        await msg.reply(t('adm.bot.resetUserUse'));
        return;
    }

    // +cmd|-cmd belongs to users: with +a/-a or -u, no
    if (cmd && op && (op.letter === 'a' || op.sign === '-')) {
        await msg.reply(t('adm.bot.cmdOnlyUsers'));
        return;
    }

    // +limit needs the commands (the +cmd on the same line); -limit, the commands to release (or all)
    let limitCommands = null;
    if (limit) {
        try {
            if (limit.sign === '+') {
                if (!cmd || cmd.sign !== '+') throw new Error(t('usage.needsCmd'));
                readLimit(limit.text);
            } else {
                limitCommands = readCommands(limit.text);
            }
        } catch (e) {
            await msg.reply(`❌ ${e.message}`);
            return;
        }
    }

    let commands = null;
    if (cmd) {
        try {
            commands = readCommands(cmd.text);
        } catch (e) {
            await msg.reply(`❌ ${e.message}`);
            return;
        }
        if (cmd.sign === '-' && commands.includes('all')) {
            await msg.reply(t('adm.bot.cmdRemoveAll'));
            return;
        }
    }

    const items = who
        ? await textItems(msg, key, who, chat)
        : await chatItems(msg, key, chat);
    if (!items) return;
    info.items = items;

    // The owner and the admins manage both lists; an admin never takes themselves out of bot.admins (the owner is
    // the bot's account: in no list, nobody removes it)
    if (key === 'bot.admins' && op?.sign === '-' && !msg.fromMe && chatCurrent.senderNumber && items.includes(chatCurrent.senderNumber)) {
        await msg.reply(t('adm.bot.notYourself'));
        return;
    }

    if (reset) {
        await resetUser(msg, items, chat);
        return;
    }

    // +cmd and +limit together: a single reply (the list, already with each user's ⏱️)
    const together = limit?.sign === '+' && cmd;
    if (together) {
        for (const c of commands) {
            if (!commandLimitable(c)) {
                await msg.reply(`❌ ${t('usage.notLimitable', { cmd: c })}`);
                return;
            }
        }
    }
    if (cmd) {
        await changeCommands(msg, items, { sign: cmd.sign, commands, withV: Boolean(op) }, chat,
            together ? (targets) => applyLimits(targets, limit, commands, chat) : null);
    } else if (op) {
        await changeList(msg, key, items, op.sign === '+', chat);
    }

    if (limit && !together) {
        try {
            await changeLimits(msg, items, limit, limit.sign === '+' ? commands : limitCommands, chat);
        } catch (e) {
            await msg.reply(`❌ ${e.message}`);
        }
    }
}

// Your own private chat (with yourself): where the lists of /bot are for you; in any other chat the people there read
async function isOwnPrivate({ chatId, isGroup }) {
    return !isGroup && (await chatCurrentIds(chatId)).includes(client.info.wid._serialized);
}

// What the notice says about the rule (+cmd) and the limits (+limit) of whoever it is about
function ruleNotice(item) {
    const rule = ruleOf(item);
    let text = '';
    if (rule?.only) text = rule.commands.length <= 10 ? t('adm.bot.noticeOnly', { list: rule.commands.join(', ') }) : '';
    else if (rule) text = t('adm.bot.noticeAllBut', { list: rule.commands.join(', ') });
    const limits = [...limitsOf(item)].map(([c, l]) => `${c} ${describeLimit(l)}`).join(', ');
    return { text, limites: limits ? `\n${t('adm.bot.noticeLimits', { list: limits })}` : '' };
}

/*
 * /bot +u|-u|+cmd|-cmd|+limit typed in another chat (the person's private or a group): instead of the list of users, a
 * notice for whoever is there: they are now a user and how to see what they can use. In your own private, the list.
 */
async function handleShortcut(msg, text, chatCurrent) {
    // With -lu (-list-users) or -mask you asked for the list: it comes
    if (!msg.fromMe || contextDebug().maskPhones || /(^|\s)-(?:list-users|lu)(?=\s|$)/.test(text) || await isOwnPrivate(chatCurrent)) {
        return runShortcut(msg, text, chatCurrent);
    }

    const snapshot = () => ({ users: getSetting('bot.users'), cmds: getSetting('bot.users.cmds'), limits: getSetting('bot.users.limits') });
    const before = snapshot();
    const replies = [];
    const original = msg.reply.bind(msg);
    const info = {};
    msg.reply = async (content) => { replies.push(content); };
    try {
        await runShortcut(msg, text, chatCurrent, info);
    } finally {
        msg.reply = original;
    }

    const after = snapshot();
    const notices = [];
    if (info.op?.letter !== 'a') {
        for (const item of info.items ?? []) {
            const { number } = readItem(item);
            const has = (users) => users.includes(item) || users.includes(number);
            const mine = (list) => list.filter(l => l.startsWith(`${number}`) || l.startsWith(item)).join('|');
            const was = has(before.users);
            const is = has(after.users);
            const name = await itemName(number) || `+${number}`;
            const target = after.users.includes(item) ? item : number;
            const { text: rule, limites: limits } = ruleNotice(target);

            if (readItem(item).isGroup) {
                if (!was && is) notices.push(t('adm.bot.noticeGroup', { rule }) + limits);
                else if (was && !is) notices.push(t('adm.bot.noticeGroupRemoved'));
            } else if (!was && is) {
                notices.push(chatCurrent.isGroup
                    ? `${t('adm.bot.noticeUserGroup', { name, rule })}${limits}\n${t('adm.bot.noticeWhoisGroup')}`
                    : `${t('adm.bot.noticeUser', { rule })}${limits}\n${t('adm.bot.noticeWhois')}`);
            } else if (was && !is) {
                notices.push(t('adm.bot.noticeRemoved', { name }));
            } else if (was && is && (mine(before.cmds) !== mine(after.cmds) || mine(before.limits) !== mine(after.limits))) {
                notices.push(chatCurrent.isGroup
                    ? `${t('adm.bot.noticeUpdatedGroup', { name, rule })}${limits}`
                    : `${t('adm.bot.noticeUpdated', { rule })}${limits}\n${t('adm.bot.noticeWhois')}`);
            }
        }
    }
    if (notices.length) await original(notices.join('\n\n'));
    else for (const r of replies) await original(r);
}

/*
 * -r|-reset +u <person>: the person goes back to the default of +u: all the common commands, with no rule (+cmd), no
 * limit (+limit) and nothing left only in a group. It is +u +cmd all plus the removal of the limits.
 */
async function resetUser(msg, items, chat) {
    const gone = async (targets) => {
        const notices = [];
        for (const target of targets) {
            const limits = [...limitsOf(target).keys()];
            if (!limits.length) continue;
            for (const c of limits) await recordLimit(target, c, null);
            notices.push(t('adm.bot.resetLimitsGone', { who: await describeItem(target, await chatScope(chat)), list: limits.join(', ') }));
        }
        return notices;
    };
    await changeCommands(msg, items, { sign: '+', commands: ['all'], withV: true }, chat, gone);
}

/*
 * -status: the report now (in the chat or, with -to, in the destinations), the send
 * daily at a time (in your private chat or in the -to; without -to, the previous ones stay) or off.
 */
async function handleStatus(msg, values, { destinationsText, withDestination, chat }) {
    const destinations = withDestination
        ? await resolveDestinations(msg, destinationsText, { acceptsEmail: true })
        : undefined;
    if (destinations === null) return;

    if (!values.length) {
        if (!destinations) {
            await msg.reply(await report(chat));
            return;
        }
        // Outward, the report goes without the list of who uses it
        // the report in the language of whoever receives it; the reply in yours
        const sent = await inLanguage(languageOfDestinations(destinations), async () => {
            const text = await statusText(Date.now(), { botState: botState() });
            return sendToDestinations(destinations, text, { subject: t('adm.bot.statusSubject') }).then(() => null, err => err);
        });
        await msg.reply(sent ? t('adm.bot.statusFail', { error: sent.message }) : t('adm.bot.statusSent', { where: describeDestinations(destinations) }));
        return;
    }

    if (values.length === 1 && values[0].toLowerCase() === 'off') {
        if (destinations) {
            await msg.reply(t('adm.bot.toNotWithOff'));
            return;
        }
        await msg.reply(await turnOffStatusDaily()
            ? t('adm.bot.dailyOff')
            : t('adm.bot.dailyWasOff'));
        return;
    }

    // "at 6h" or "6h": the time of the daily send
    const hour = readHour(values.filter(e => !/^[àa]s$/i.test(e)).join(''));
    if (!hour || values.length > 2) {
        await msg.reply(t('adm.bot.badHour', { syntax: getCommandSyntax('/bot') }));
        return;
    }

    const next = await scheduleStatusDaily(hour, Date.now(), destinations);
    const two = (n) => String(n).padStart(2, '0');
    const where = whereGoes(statusDestinations(await schedulingDaily()));
    await msg.reply(t('adm.bot.dailySet', { hour: `${two(hour.h)}:${two(hour.m)}`, where, next: fmtWhen(next) }));
}

// What each -reset puts back to default (the daily send of -status always stays)
const DO_RESET = ['bot.users', 'bot.users.cmds', 'bot.users.limits'];
const RESET_COMPLETE = [...DO_RESET, 'bot.admins', 'bot.paused'];

// Quanto time o -reset wait o "sim"
const CONFIRM_RESET_MS = 10_000;
// And the /bot +i of an admin in their private chat with the bot
const CONFIRM_IGNORE_MS = 30_000;

/*
 * -reset: removes all users and their limits; the extra admins and the on/off stay.
 * -reset force: puts everything back to default (also removes the extra admins and turns the bot on).
 * Both ask first (reply "sim" within 10 s), unless -yes (-y) comes along.
 */
async function reset(msg, { chatId, full: complete, sim: yes = false }) {
    if (!msg.fromMe) {
        await msg.reply(t(complete ? 'adm.bot.resetOwnerFull' : 'adm.bot.resetOwner'));
        return;
    }

    // -yes (-y) already confirms: no question
    if (!yes) {
        const seconds = CONFIRM_RESET_MS / 1000;
        const question = await msg.reply(t(complete ? 'adm.bot.askFull' : 'adm.bot.ask', { seconds }));
        const confirmed = await waitConfirmation(chatId, {
            ms: CONFIRM_RESET_MS,
            author: author(msg),
            onExpire: () => completeNotice(msg, question, t('adm.bot.resetExpired', { seconds }))
        });
        if (confirmed === false) await msg.reply(t('adm.bot.nothingChangedShort'));
        if (!confirmed) return;
    }

    const users = getSetting('bot.users').length;
    for (const key of complete ? RESET_COMPLETE : DO_RESET) await setSetting(key, SETTINGS_SCHEMA[key].default);

    if (complete) {
        printInfo('/bot -reset force: users, admins and bot.paused back to the default');
        await msg.reply(t('adm.bot.resetFullDone', { state: botState() }));
        return;
    }
    printInfo(`/bot -reset: ${users} user(s) and their limits removed`);
    await msg.reply(t('adm.bot.resetDone', { n: users, state: botState() }));
}

// -flush-email: counts the bot's messages ([ZapBot]) in the Inbox, Sent, Drafts and Trash; with -yes (-y), deletes
// only them (owner only)
async function cleanEmail(msg, { erase: remove }) {
    if (remove && !msg.fromMe) {
        await msg.reply(t('adm.bot.flushOwner'));
        return;
    }

    const notice = remove ? await msg.reply(t('adm.bot.flushing')) : null;
    try {
        const found = await boxes({ erase: remove });
        const list = found.map(f => `${f.folder} ${f.count}`).join(' · ');
        const total = found.reduce((sum, f) => sum + f.count, 0);
        printInfo(`/bot -flush-email${remove ? ' -yes' : ''}: ${list}`);
        const text = t(remove ? 'adm.bot.flushed' : 'adm.bot.flushCount', { list, total });
        await (remove ? completeNotice(msg, notice, text) : msg.reply(text));
    } catch (err) {
        const text = t('adm.bot.flushFail', { error: err.message });
        await (remove ? completeNotice(msg, notice, text) : msg.reply(text));
    }
}

/*
 * /bot -denied: with nothing, shows the notice; on|off turns it on and off; reset goes back to the default text; any other
 * text becomes the message ($cmd and $admin are swapped at notice time).
 */
async function handleNoticeDenied(value) {
    const v = value.toLowerCase();
    if (v === 'on' || v === 'off') await setSetting('bot.denied.enabled', v === 'on');
    else if (v === 'reset') await setSetting('bot.denied.message', '');
    else if (value) await setSetting('bot.denied.message', value);
    return t('adm.bot.denied', {
        state: t(getSetting('bot.denied.enabled') ? 'adm.bot.denied.on' : 'adm.bot.denied.off'),
        text: noticeModel()
    });
}

/*
 * /bot +i|-i: +i ignores, -i listens again; with nobody, this chat (a group or a private chat); with someone (/group/,
 * /name/, @mention, +number, several at once), them. +i list (or -i list) shows what is ignored. The owner's commands
 * always pass.
 */
async function handleIgnore(msg, value, { chatId, isGroup, off }) {
    const I = require('../botIgnore');
    const { fmtWhen, readDuration } = require('../util/when');
    // -yes|-y: no question; 30m, 2h, 1d: only for that long (+i)
    const yes = /(^|\s)-y(?:es)?(?=\s|$)/i.test(value);
    const ms = off ? null : value.split(/\s+/).map(readDuration).find(Boolean) ?? null;
    value = value.split(/\s+/).filter(w => !/^-y(?:es)?$/i.test(w) && !(ms && readDuration(w))).join(' ');
    const words = value.split(/\s+/).filter(Boolean);
    const until = (e) => (e.until ? t('adm.bot.ignoreUntil', { when: fmtWhen(e.until) }) : '');
    const name = async (entry) => {
        if (!entry.includes('@')) return `👤 +${entry}`;
        const chat = await client.getChatById(entry).catch(() => null);
        return `${entry.endsWith('@g.us') ? '👥' : '💬'} ${chat?.name || entry.split('@')[0]}`;
    };
    if (/^list$/i.test(words[0] ?? '')) {
        const list = I.active();
        return list.length ? t('adm.bot.ignoreList', { list: (await Promise.all(list.map(async e => `${await name(e.id)}${until(e)}`))).join('\n') }) : t('adm.bot.ignoreNone');
    }
    // who: /Group/, /Person/, "name", @mention or +number (several at once); nobody, this chat
    const rest = value.trim();
    let targets = [chatId];
    if (rest) {
        // a name with spaces and no / or quotes (/bot +i ZapBot Grupo Dev): one name, not one per word
        const one = /\s/.test(rest) && !/[/"'@+]|^[\d\s().-]+$/.test(rest) ? `/${rest}/` : rest;
        const items = await peopleItems(msg, 'bot.ignore', one);
        if (items === null) return null;
        // yourself ($me, your number): your commands here, so this chat (an entry of your number, -i removes it)
        const me = client.info?.wid?.user;
        targets = items.split(',').filter(Boolean).map(x => x === me && !(off && I.entries().includes(me)) ? chatId : x);
    }
    // -i with nobody in a private chat: the chat, or the person of that chat (their number, ignored anywhere), whichever
    // is ignored; before, only the chat was tried and "not ignored" came with the number still ignored
    if (off && !rest && !isGroup) {
        const phone = chatId.endsWith('@lid') ? (await resolveLidToPhone(chatId).catch(() => null))?.split('@')[0] : chatId.split('@')[0];
        const ignored = I.entries();
        const found = [chatId, phone].filter(x => x && ignored.includes(I.entryOf(x)));
        if (found.length) targets = found;
    }
    if (targets.includes(client.info?.wid?._serialized) && !isGroup) return t('adm.bot.ignoreSelf');
    // an admin ignoring their own private chat with the bot: only /bot -i passes there after. Asks first
    if (!off && !rest && !isGroup && !msg.fromMe && !yes) {
        const seconds = CONFIRM_IGNORE_MS / 1000;
        const question = await msg.reply(t('adm.bot.ignoreAskPrivate', { seconds }));
        const confirmed = await waitConfirmation(chatId, {
            ms: CONFIRM_IGNORE_MS,
            author: author(msg),
            onExpire: () => completeNotice(msg, question, t('adm.bot.ignoreExpired', { seconds }))
        });
        if (confirmed === false) await msg.reply(t('adm.bot.nothingChangedShort'));
        if (!confirmed) return null;
    }
    const lines = [];
    for (const target of targets) {
        const r = off ? await I.unignore(target) : await I.ignore(target, { until: ms ? Date.now() + ms : null });
        lines.push(!r.ok
            ? (r.error === 'bad' ? t('adm.bot.ignoreBad', { v: target }) : t('adm.bot.ignoreMissing', { who: await name(I.entryOf(target) ?? target) }))
            : t(off ? 'adm.bot.ignoreOff' : r.already ? 'adm.bot.ignoreAlready' : 'adm.bot.ignoreOn', { who: await name(r.entry) }) + (off ? '' : until(r)));
    }
    return lines.join('\n');
}

/*
 * /bot +f <who...> [-in <group>]: every message the bot receives (the private chats; with -in, that group) also goes to
 * them, with the prefix of bot.forward.prefix. -f <who...> stops (every scope of each one; with -in, only that group),
 * -f all stops everything, +f list shows. who: /contact/, /group/, @mention, +number, an email or $me.
 */
async function handleForward(msg, value, { off }) {
    const F = require('../botForward');
    const { resolveOrChoose, describeDestination } = require('../destinations');
    const { textPeople, withoutDelimiters } = require('./block');
    const name = async (id) => {
        if (id.includes('@') && !/@(?:c\.us|g\.us|lid)$/.test(id)) return `📧 ${id}`;
        if (id.endsWith('@g.us')) return `👥 ${await resolveGroupName(id).catch(() => null) || id.split('@')[0]}`;
        const contact = await client.getContactById(id).catch(() => null);
        return `👤 ${contactName(contact) || `+${id.split('@')[0]}`}`;
    };
    const words = value.split(/\s+/).filter(Boolean);
    if (/^list$/i.test(words[0] ?? '')) {
        const list = F.entries();
        if (!list.length) return t('adm.bot.forwardNone');
        const { forwardsOverview } = require('../web/forwards');
        const { destinations } = await forwardsOverview(7);
        const lines = await Promise.all(list.map(async e => {
            const d = destinations.find(x => x.dest === e.dest && x.group === e.group);
            const extra = [t('adm.bot.forwardWeek', { n: d?.week ?? 0 }), d?.last ? t('adm.bot.forwardLast', { when: fmtWhen(d.last) }) : null,
                d?.queue ? t('adm.bot.forwardQueue', { n: d.queue.n }) : null].filter(Boolean).join(' · ');
            return `${await name(e.dest)} (${e.group ? await name(e.group) : t('adm.bot.forwardPrivates')}) · ${extra}`;
        }));
        return t('adm.bot.forwardList', { list: lines.join('\n') });
    }
    // +f stats [7d|30d|N]: the totals, who and where from the most, the failures
    if (/^stats$/i.test(words[0] ?? '')) {
        const days = Math.min(365, Math.max(1, Number(String(words[1] ?? '7').replace(/d$/i, '')) || 7));
        const { forwardsOverview } = require('../web/forwards');
        const data = await forwardsOverview(days);
        const sum = (k) => data.perDay.reduce((a, d) => a + d[k], 0);
        const top = (items) => items.slice(0, 5).map((x, i) => `${i + 1}. ${maskPhones(String(x.name))} · ${x.n}`).join('\n') || '—';
        return t('adm.bot.forwardStats', { days, out: sum('out'), back: sum('back'), dropped: sum('dropped'), failed: sum('failed'),
            senders: top(data.topSenders), origins: top(data.topOrigins) });
    }
    if (off && /^all$/i.test(words[0] ?? '')) {
        await F.clear();
        return t('adm.bot.forwardAllOff');
    }
    // -in <group>: /Group/, "Group", #N of /g.list or its id
    let group = null;
    let rest = value;
    const inMatch = value.match(/(?:^|\s)-in\s+(\/[^/]+\/|"[^"]+"|'[^']+'|\S+)/);
    if (inMatch) {
        rest = value.replace(inMatch[0], ' ').trim();
        const token = inMatch[1];
        const n = token.match(/^#(\d{1,4})$/);
        const g = n ? await require('./groups').groupByNumber(msg, n[1])
            : /@g\.us$/.test(token) ? { id: token } : await resolveOrChoose(msg, withoutDelimiters(token), { type: 'group' });
        if (!g) return n ? t('grp.leave.outOfList', { n: n[1] }) : null;
        group = g.id;
    }
    if (!rest) return t('adm.bot.forwardWho');
    const lines = [];
    for (const item of textPeople(rest)) {
        const d = await resolveOrChoose(msg, withoutDelimiters(item), { acceptsEmail: true });
        if (!d) return lines.join('\n') || null;
        const dest = d.email ?? (d.id.endsWith('@lid') ? (await resolveLidToPhone(d.id).catch(() => null)) || d.id : d.id);
        const where = group ? await name(group) : t('adm.bot.forwardPrivates');
        if (off) {
            const r = await F.remove(dest, inMatch ? group : undefined);
            lines.push(t(r.ok ? 'adm.bot.forwardOff' : 'adm.bot.forwardMissing', { who: describeDestination(d) }));
        } else {
            const r = await F.add(dest, group);
            lines.push(!r.ok ? t('adm.bot.forwardBad', { v: dest }) : t(r.already ? 'adm.bot.forwardAlready' : 'adm.bot.forwardOn', { who: describeDestination(d), where }));
        }
    }
    return lines.join('\n');
}

/*
 * /bot -flood: the flood protection (settings bot.flood.maxCommandRepeated and bot.flood.intervalCommand). With nothing,
 * shows; off turns off (0 repetitions); on goes back to the defaults; N[/seconds] changes the max (and the window).
 */
async function handleFlood(value) {
    const v = value.toLowerCase().trim();
    const max = 'bot.flood.maxCommandRepeated';
    const window = 'bot.flood.intervalCommand';
    try {
        if (v === 'off') await setSetting(max, 0);
        else if (v === 'on') {
            await setSetting(max, SETTINGS_SCHEMA[max].default);
            await setSetting(window, SETTINGS_SCHEMA[window].default);
        } else if (v) {
            const m = v.match(/^(\d+)(?:\/(\d+)s?)?$/);
            if (!m || Number(m[1]) < 1) return t('adm.bot.floodUsage');
            // Both values checked before saving the first (5/0 must not leave the 5 half done)
            validateSetting(max, m[1]);
            if (m[2]) validateSetting(window, m[2]);
            await setSetting(max, Number(m[1]));
            if (m[2]) await setSetting(window, Number(m[2]));
        }
    } catch (e) {
        return t('adm.set.invalid', { key: max, error: e.message });
    }
    const n = getSetting(max);
    return t('adm.bot.flood', {
        state: t(n ? 'adm.bot.flood.on' : 'adm.bot.flood.off'),
        detail: n ? t('adm.bot.flood.detail', { max: n, seconds: getSetting(window) }) : t('adm.bot.flood.none')
    });
}

/*
 * /bot -notify [on|off|<categories>]: the bot's notices the admins get too (startup, denied, models, crash, login, web).
 * An admin picks their own (bot.admins.mute: what they turned off), never above the owner's list; the owner changes
 * the list of every admin (bot.admins.notify) and sees who turned what off.
 */
async function handleNotify(msg, value, { senderNumber, chat }) {
    const words = value.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const bad = words.find(w => !['on', 'off', 'all', ...ADMIN_NOTICES].includes(w));
    if (bad) return t('adm.bot.notify.bad', { v: bad, list: ADMIN_NOTICES.join(', ') });
    const list = (items) => (items.length ? items.join(', ') : t('adm.bot.notify.none'));
    const picked = () => (words.includes('off') ? [] : words.some(w => ['on', 'all'].includes(w)) ? [...ADMIN_NOTICES] : words);

    if (msg.fromMe) {
        if (words.length) await setSetting('bot.admins.notify', picked());
        const scope = await chatScope({ ...chat, all: true });
        const people = [];
        for (const phone of getSetting('bot.admins')) {
            const muted = adminMuted(phone);
            if (muted.length) people.push(t('adm.bot.notify.personLine', { who: await describeItem(phone, scope), list: muted.join(', ') }));
        }
        return t('adm.bot.notify.owner', { list: list(getSetting('bot.admins.notify')), people: people.join('') });
    }

    const phone = senderNumber;
    if (words.length) {
        const wanted = picked();
        await setAdminMuted(phone, ADMIN_NOTICES.filter(c => !wanted.includes(c)));
    }
    const offered = getSetting('bot.admins.notify');
    const blocked = ADMIN_NOTICES.filter(c => !offered.includes(c));
    const muted = adminMuted(phone).filter(c => offered.includes(c));
    return t('adm.bot.notify.admin', {
        list: list(adminNotices(phone)),
        off: muted.length ? t('adm.bot.notify.offLine', { list: muted.join(', ') }) : '',
        blocked: blocked.length ? t('adm.bot.notify.blockedLine', { list: blocked.join(', ') }) : ''
    });
}

async function cmdBot({ msg, opts: commandOpts, args, chatId, isGroup, senderNumber }) {
    args = removeOptionMask(args);
    // +i|-i [who...]: ignores or listens again (setting bot.ignore, src/botIgnore.js); before the parser, which
    // splits /ZapBot Grupo Dev/ in words
    const ignoreOp = String(args ?? '').match(IGNORE_OP);
    if (ignoreOp) {
        const rest = String(args).replace(IGNORE_OP, ' ').trim();
        const text = await handleIgnore(msg, rest, { chatId, isGroup, off: ignoreOp[2] === '-' });
        if (text) await msg.reply(text);
        return;
    }
    // +f|-f [who...] [-in <group>]: forwards every message the bot receives (setting bot.forward, src/botForward.js)
    const forwardOp = String(args ?? '').match(FORWARD_OP);
    if (forwardOp) {
        const rest = String(args).replace(FORWARD_OP, ' ').trim();
        const text = await handleForward(msg, rest, { off: forwardOp[2] === '-' });
        if (text) await msg.reply(text);
        return;
    }
    if (SHORTCUT.test(String(args ?? ''))) {
        await handleShortcut(msg, String(args).trim(), { chatId, isGroup, senderNumber });
        return;
    }

    // Repeated and grouped destinations (/Grupo L200/) are resolved together.
    const { destinations: destinationsText, given: withDestination, rest } = extractDestinations(args);
    const opts = withDestination ? GetOptFromCommand(rest, findCommand('/bot')) : commandOpts;
    const { on, off } = opts.opt;
    // -list-users [all]: without all, those of this chat; with it, everyone
    const list = opts.given.has('list-users');
    const everyValue = list && /^all$/i.test(opts.opt['list-users'] ?? '');
    if (list && opts.opt['list-users'] && !everyValue) {
        await msg.reply(t('adm.bot.listUsersUse'));
        return;
    }
    const chat = { chatId, isGroup, all: everyValue };

    // -list-commands [/person/]: the commands by level or everything one person uses (and their limits)
    if (opts.given.has('list-commands')) {
        if (opts.argv.length) await commandsOfPerson(msg, opts.argv.join(' '), chat);
        else await msg.reply(commandsByLevel());
        return;
    }

    if (withDestination && !opts.given.has('status')) {
        await msg.reply(t('adm.bot.toIsStatus'));
        return;
    }

    // -info, -test, -reset and -flush-email: alone (-reset accepts force; -reset and -flush-email accept -yes)
    // -passwd <password|off>: the /bot -login password (owner only)
    if (opts.given.has('passwd')) {
        if (!msg.fromMe) {
            await msg.reply(t('adm.bot.passwdOwner'));
            return;
        }
        const password = [opts.opt.passwd, ...opts.argv].filter(Boolean).join(' ').trim();
        await msg.reply(password ? await definePassword(password) : t('adm.bot.passwdUsage'));
        return;
    }


    // -notify [on|off|<categories>]: the bot's notices the admins get too (each admin their own; the owner, everyone's)
    if (opts.given.has('notify')) {
        const value = [opts.opt.notify, ...opts.argv].filter(Boolean).join(' ').trim();
        await msg.reply(await handleNotify(msg, value, { senderNumber, chat }));
        return;
    }

    // -flood [on|off|N[/seconds]]: the flood protection (settings flood.*)
    if (opts.given.has('flood')) {
        await msg.reply(await handleFlood([opts.opt.flood, ...opts.argv].filter(Boolean).join(' ')));
        return;
    }

    // -denied [on|off|reset|<text>]: the no-permission command notice (settings bot.denied.enabled and .message)
    if (opts.given.has('denied')) {
        await msg.reply(await handleNoticeDenied([opts.opt.denied, ...opts.argv].filter(Boolean).join(' ').trim()));
        return;
    }

    // -yes|-y confirms the -reset (no question) and makes the -flush-email delete; alone it means nothing
    const yes = opts.given.has('yes');
    if (yes && !opts.given.has('reset') && !opts.given.has('flush-email')) {
        await msg.reply(t('adm.bot.yesOnlyReset'));
        return;
    }

    const ALONE = ['info', 'test', 'reset', 'flush-email'];
    for (const alone of ALONE) {
        if (!opts.given.has(alone)) continue;
        const other = ALONE.filter(o => o !== alone);
        // The value of -reset: nothing or force (-flush-email has no value: -yes deletes)
        const value = alone === 'reset' ? opts.opt[alone] : null;
        const force = alone === 'reset' && /^force$/i.test(value ?? '');
        const combined = on || off || list || opts.given.has('status') || other.some(o => opts.given.has(o)) || (yes && alone !== 'reset' && alone !== 'flush-email');
        if (combined || opts.argv.length || (value && !force)) {
            await msg.reply(t('adm.bot.noCombine', { option: alone }));
            return;
        }
        if (alone === 'info') await msg.reply(await infoText());
        else if (alone === 'test') {
            const notice = await msg.reply(t('adm.bot.testing'));
            await completeNotice(msg, notice, await testText());
        } else if (alone === 'flush-email') await cleanEmail(msg, { erase: yes });
        else await reset(msg, { chatId, full: force, sim: yes });
        return;
    }

    // -status [<time>|off] [-to ...]: the parser takes one value; "às 18h" leaves the rest in argv
    if (opts.given.has('status')) {
        if (on || off || list) {
            await msg.reply(t('adm.bot.statusNoCombine'));
            return;
        }
        const values = [opts.opt.status, ...opts.argv].filter(Boolean);
        await handleStatus(msg, values, { destinationsText, withDestination, chat });
        return;
    }

    if (opts.argv.length || (on && off)) {
        await msg.reply(t('adm.bot.usage'));
        return;
    }

    // -on|-off: only turns on and off (the lists stay); -list-users [all]: the users
    if (on || off) await setSetting('bot.paused', off);
    if (on || off || list) {
        const parts = [(on || off) && botState(), list && await usersText(chat)]
            .filter(Boolean);
        await msg.reply(parts.join('\n\n'));
        return;
    }

    // Without an option: the status
    await msg.reply(await report(chat));
}

module.exports = {
    ROLES,
    cmdBot,
    describeItem,
    chatScope,
    permissions
};

/*
 * Groups (the web): the groups the bot is in, with what each one has on, and the actions of the /g.* commands.
 *
 * overview()          → each group: members, whether the bot is an admin, the activity, the badges of what is on
 *                       (/welcome, /goodbye, /antilink, /antitag, /antibadword, /warn, closed with a reopening, /bot +i,
 *                       /bot +u)
 * detail({ chatId })  → one group: the info, its settings (who sends, edits, adds), the members with their warnings,
 *                       the greetings, the moderation rules
 * run({ chatId, line }) → runs one of the group commands as if you had typed it in the group: the same checks and code
 *                       of the command, its replies kept for the page (nothing of them goes to the group)
 * leave({ chatId })   → the bot leaves the group (/leave)
 */

const { client } = require('../client');
const { contactName } = require('../contacts');
const { dbAll, dbReady } = require('../db');
const { assembleContext, optionsError, readOptions } = require('../execute');
const { getSetting } = require('../settings');
const { ROLES } = require('../roles');

const DAY_MS = 24 * 60 * 60 * 1000;
const RUN_TIMEOUT_MS = 60_000;

// The commands the page runs in a group (a /bot only to ignore the group or to let it use the bot)
const RUNNABLE = new Set(['/group', '/welcome', '/goodbye', '/antilink', '/antitag', '/antibadword', '/warn', '/promote', '/demote',
    '/invite', '/members', '/everybody', '/bot']);
const BOT_ARGS = /^[+-][iu](\s+\S+)?$/;

const byChat = (rows, key = 'chat_id') => new Map(rows.map(r => [r[key], r]));

// The people of bot.users that are this group ("id@g.us") or someone only in it ("phone:id@g.us")
function usersOf(chatId, users) {
    if (users.includes('all')) return { all: true, group: false, people: 0 };
    return { all: false, group: users.includes(chatId), people: users.filter(u => u.endsWith(`:${chatId}`)).length };
}

async function overview() {
    await dbReady;
    const { currentGroups } = require('../commands/groups');
    const groups = await currentGroups();
    const since = Date.now() - 7 * DAY_MS;
    const [greetings, antilink, rules, warns, reopen, week, last, commands] = await Promise.all([
        dbAll('SELECT chat_id, kind FROM group_greetings'),
        dbAll("SELECT chat_id, mode FROM antilink WHERE mode != 'off'"),
        dbAll("SELECT chat_id, kind, mode FROM group_rules WHERE mode != 'off'"),
        dbAll('SELECT chat_id, COUNT(*) AS n FROM warns GROUP BY chat_id'),
        dbAll('SELECT chat_id, reopen_at FROM group_reopen'),
        dbAll('SELECT chat_id, COUNT(*) AS n FROM messages WHERE is_group = 1 AND timestamp >= ? GROUP BY chat_id', [since]),
        dbAll('SELECT chat_id, MAX(timestamp) AS at FROM messages WHERE is_group = 1 GROUP BY chat_id'),
        dbAll('SELECT chat_id, COUNT(*) AS n FROM command_log WHERE is_group = 1 AND at >= ? GROUP BY chat_id', [since]).catch(() => [])
    ]);
    const ignored = new Set(require('../botIgnore').entries());
    const users = getSetting('bot.users');
    const warnsBy = byChat(warns);
    const reopenBy = byChat(reopen);
    const weekBy = byChat(week);
    const lastBy = byChat(last);
    const commandsBy = byChat(commands);
    return {
        allUsers: users.includes('all'),
        groups: groups.map(g => ({
            id: g.id, name: g.name, admin: g.admin, members: g.participants,
            welcome: greetings.some(r => r.chat_id === g.id && r.kind === 'welcome'),
            goodbye: greetings.some(r => r.chat_id === g.id && r.kind === 'goodbye'),
            antilink: antilink.find(r => r.chat_id === g.id)?.mode ?? null,
            antitag: rules.find(r => r.chat_id === g.id && r.kind === 'antitag')?.mode ?? null,
            antibadword: rules.find(r => r.chat_id === g.id && r.kind === 'antibadword')?.mode ?? null,
            warns: warnsBy.get(g.id)?.n ?? 0,
            reopenAt: reopenBy.get(g.id)?.reopen_at ?? null,
            ignored: ignored.has(g.id),
            users: usersOf(g.id, users),
            week: weekBy.get(g.id)?.n ?? 0,
            lastAt: lastBy.get(g.id)?.at ?? null,
            commands: commandsBy.get(g.id)?.n ?? 0
        }))
    };
}

const LOOKUP_TIMEOUT_MS = 15_000;

// A promise with a time limit: past it, the fallback (WhatsApp Web busy does not hold the page)
function limited(promise, fallback, ms = LOOKUP_TIMEOUT_MS) {
    let timer;
    return Promise.race([
        Promise.resolve(promise).catch(() => fallback),
        new Promise(resolve => { timer = setTimeout(() => resolve(fallback), ms); })
    ]).finally(() => clearTimeout(timer));
}

/*
 * A group read straight from the memory of WhatsApp Web, in one evaluate and with no query to WhatsApp's servers:
 * the name, description, settings, creator, creation and the members (the name from the address book, else the
 * profile's; the phone of an @lid member when WhatsApp knows it; which one is the bot, its @lid too). Never
 * client.getChatById() (for a group it asks the servers for the metadata) nor client.getContacts() (it builds the
 * model of every contact and holds WhatsApp Web for minutes, see searchInWhatsApp in src/destinations.js).
 * Without the page (the tests) or when it does not answer in time: whatsapp-web.js' chat.
 * @returns {Promise<null | { id, name, description, createdAt, owner, announce, restrict, memberAddMode,
 *   members: { id, user, phone, name, admin, creator, me }[] }>}
 */
async function readGroup(chatId) {
    if (client.pupPage) {
        const read = await limited(client.pupPage.evaluate((id) => {
            const attempt = (fn, defaults = null) => {
                try {
                    return fn() ?? defaults;
                } catch {
                    return defaults;
                }
            };
            const { Chat, Contact } = window.require('WAWebCollections');
            const chat = Chat.get(id);
            const metadata = chat?.groupMetadata;
            if (!metadata) return { missing: true };
            const getters = attempt(() => window.require('WAWebContactGetters'), {});
            const { getAlternateUserWid } = attempt(() => window.require('WAWebApiContact'), {});
            const meUser = window.require('WAWebUserPrefsMeUser');
            const mine = [meUser.getMaybeMePnUser?.(), meUser.getMaybeMeLidUser?.()].filter(Boolean).map(w => w.user);
            const people = metadata.participants?.getModelsArray?.() ?? [];
            return {
                id, name: chat.formattedTitle || chat.name || metadata.subject || '',
                description: metadata.desc ?? '',
                createdAt: metadata.creation ? metadata.creation * 1000 : null,
                owner: metadata.owner?._serialized ?? null,
                announce: Boolean(metadata.announce), restrict: Boolean(metadata.restrict),
                memberAddMode: metadata.memberAddMode ?? null,
                members: people.map(p => {
                    const pid = p.id?._serialized;
                    const contact = attempt(() => Contact.get(pid));
                    const phone = pid?.endsWith('@lid')
                        ? contact?.phoneNumber?._serialized ?? attempt(() => getAlternateUserWid(p.id)?._serialized)
                        : pid;
                    return {
                        id: pid, user: p.id?.user,
                        phone: phone?.endsWith('@c.us') ? phone.split('@')[0] : null,
                        name: contact ? attempt(() => getters.getName(contact), contact.name) || contact.pushname || null : null,
                        admin: Boolean(p.isAdmin || p.isSuperAdmin), creator: Boolean(p.isSuperAdmin), me: mine.includes(p.id?.user)
                    };
                })
            };
        }, chatId), null);
        if (read?.missing) return null;
        if (read?.members?.length) return read;
    }

    const chat = await limited(client.getChatById(chatId), null);
    if (!chat?.isGroup) return null;
    const metadata = chat.groupMetadata ?? {};
    const me = client.info?.wid;
    return {
        id: chat.id._serialized, name: chat.name, description: metadata.desc ?? chat.description ?? '',
        createdAt: chat.createdAt ? new Date(chat.createdAt).getTime() : null,
        owner: metadata.owner?._serialized ?? chat.owner?._serialized ?? null,
        announce: Boolean(metadata.announce), restrict: Boolean(metadata.restrict), memberAddMode: metadata.memberAddMode ?? null,
        members: await Promise.all((chat.participants ?? []).map(async p => {
            const pid = p.id._serialized;
            const contact = client.pupPage ? null : await client.getContactById(pid).catch(() => null);
            return {
                id: pid, user: p.id.user,
                phone: pid.endsWith('@c.us') ? p.id.user : null,
                name: contactName(contact) || null,
                admin: Boolean(p.isAdmin || p.isSuperAdmin), creator: Boolean(p.isSuperAdmin),
                me: p.id.user === me?.user || pid === me?._serialized
            };
        }))
    };
}

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/*
 * The group's current photo as a data: URL (the page's CSP only takes its own images): its URL on WhatsApp's
 * servers, downloaded here. No photo, or it did not come in time: null.
 */
async function photoData(chatId) {
    if (!/@g\.us$/.test(chatId) || typeof client.getProfilePicUrl !== 'function') return null;
    const url = await limited(client.getProfilePicUrl(chatId), null);
    if (typeof url !== 'string' || !/^https:\/\//.test(url)) return null;
    const { httpGetSafe } = require('../util/url');
    const got = await limited(httpGetSafe(url, { responseType: 'arraybuffer', timeout: 10_000, maxContentLength: PHOTO_MAX_BYTES }), null);
    const type = String(got?.headers?.['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (!got?.data || !/^image\/(?:jpeg|png|webp|gif)$/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(got.data).toString('base64')}`;
}

async function detail({ chatId } = {}) {
    await dbReady;
    const id = String(chatId ?? '');
    if (!id.endsWith('@g.us')) return { ok: false, error: 'notFound' };
    const group = await readGroup(id);
    if (!group) return { ok: false, error: 'notFound' };
    const chat = { id: { _serialized: group.id } };
    const members = group.members;
    const mine = members.find(m => m.me);
    const warns = await dbAll('SELECT id, person, person_name, reason, created_at FROM warns WHERE chat_id = ? ORDER BY created_at DESC', [chat.id._serialized]);
    const count = new Map();
    for (const w of warns) count.set(w.person, (count.get(w.person) ?? 0) + 1);
    const { readGreeting } = require('../greetings');
    const { groupConfig } = require('../antilink');
    const { groupRule } = require('../moderation');
    const [welcome, goodbye, antilink, antitag, antibadword] = await Promise.all([
        readGreeting(chat.id._serialized, 'welcome'), readGreeting(chat.id._serialized, 'goodbye'),
        groupConfig(chat.id._serialized), groupRule(chat.id._serialized, 'antitag'), groupRule(chat.id._serialized, 'antibadword')
    ]);
    const reopen = (await dbAll('SELECT reopen_at FROM group_reopen WHERE chat_id = ?', [chat.id._serialized]))[0]?.reopen_at ?? null;
    const { t } = require('../i18n');
    const owner = group.owner;
    return {
        ok: true,
        id: chat.id._serialized,
        name: group.name,
        description: group.description,
        createdAt: group.createdAt,
        owner,
        admin: Boolean(mine?.admin),
        // who sends (announce: only the admins), who edits the info (restrict), who adds people
        settings: {
            send: group.announce ? 'admins' : 'all',
            edit: group.restrict ? 'admins' : 'all',
            add: group.memberAddMode === 'all_member_add' ? 'all' : (group.memberAddMode ? 'admins' : null)
        },
        reopenAt: reopen,
        members: members.map(m => ({
            id: m.id, number: m.phone, name: m.name,
            admin: m.admin, creator: m.creator || m.id === owner, me: m.me,
            warns: count.get(m.user) ?? count.get(m.phone) ?? 0
        })).sort((a, b) => Number(b.creator) - Number(a.creator) || Number(b.admin) - Number(a.admin) ||
            String(a.name ?? a.number ?? '').localeCompare(String(b.name ?? b.number ?? ''), 'pt-BR', { sensitivity: 'base' })),
        warns: warns.map(w => ({ id: w.id, person: w.person, name: w.person_name, reason: w.reason, at: w.created_at })),
        warnMax: getSetting('warn.max'),
        greetings: {
            welcome: { on: Boolean(welcome), text: welcome?.text ?? null, default: t('greetings.welcomeDefault') },
            goodbye: { on: Boolean(goodbye), text: goodbye?.text ?? null, default: t('greetings.goodbyeDefault') }
        },
        antilink: { mode: antilink.mode, allowed: antilink.allowed },
        antitag: { mode: antitag.mode, min: antitag.data.min ?? null },
        antibadword: { mode: antibadword.mode, words: antibadword.data.words ?? [] },
        ignored: require('../botIgnore').entries().includes(chat.id._serialized),
        users: usersOf(chat.id._serialized, getSetting('bot.users'))
    };
}

// What the command answered: texts (a media reply, only its caption)
const replyTexts = (replies) => replies.filter(r => !r.deleted)
    .map(r => (typeof r.content === 'string' ? r.content : (r.options?.caption ?? ''))).filter(Boolean);

/**
 * Runs a group command in the group, as you: { ok, replies: [text] } or { ok: false, error }
 */
async function run({ chatId, line } = {}) {
    const text = String(line ?? '').trim();
    const cmd = text.split(/\s+/, 1)[0].toLowerCase();
    if (!RUNNABLE.has(cmd)) return { ok: false, error: 'command' };
    const args = text.slice(cmd.length).trim();
    if (cmd === '/bot' && !BOT_ARGS.test(args)) return { ok: false, error: 'command' };
    const chat = await limited(client.getChatById(String(chatId ?? '')), null);
    if (!chat?.isGroup) return { ok: false, error: 'notFound' };
    const self = client.info?.wid?._serialized;
    if (!self) return { ok: false, error: 'offline' };

    const { botConfig } = require('../botConfig');
    const command = botConfig.commands.find(c => c.cmd === cmd);
    if (!command) return { ok: false, error: 'command' };
    const opts = readOptions(command, args);
    const invalid = optionsError(command, opts);
    if (invalid) return { ok: false, error: invalid };

    const { handlerFor } = require('../commands/index');
    const { captureMessage } = require('../pipeline');
    const id = chat.id._serialized;
    // the message "you typed" in the group: the base the captured one copies
    const base = {
        id: { remote: id, id: 'WEBGROUP', fromMe: true, _serialized: `true_${id}_WEBGROUP` },
        from: id, to: id, author: self, fromMe: true, mentionedIds: [], timestamp: Math.floor(Date.now() / 1000),
        getChat: () => client.getChatById(id),
        getContact: () => client.getContactById(self)
    };
    const replies = [];
    const name = client.info?.pushname ?? 'you';
    const context = assembleContext({
        msg: captureMessage(base, text, null, replies), args, opts,
        chat: { chatId: id, chatName: chat.name, isGroup: true },
        who: { level: ROLES.OWNER, admin: true, canUse: () => true, senderName: name, senderNumber: self.split('@')[0] }
    });
    let timer;
    const result = await Promise.race([
        Promise.resolve(handlerFor(command)(context)).then(() => null),
        new Promise(resolve => { timer = setTimeout(() => resolve('timeout'), RUN_TIMEOUT_MS); })
    ]).catch(err => String(err.message ?? err)).finally(() => clearTimeout(timer));
    if (result) return { ok: false, error: result, replies: replyTexts(replies) };
    return { ok: true, replies: replyTexts(replies) };
}

// The bot leaves the group (as /leave does)
async function leave({ chatId } = {}) {
    const chat = await limited(client.getChatById(String(chatId ?? '')), null);
    if (!chat?.isGroup) return { ok: false, error: 'notFound' };
    const error = await require('../commands/groups').leave({ id: chat.id._serialized, name: chat.name });
    return error ? { ok: false, error } : { ok: true };
}

// The group's photo, apart (the page shows the group first, the photo when it comes)
const photo = async ({ chatId } = {}) => ({ photo: await photoData(String(chatId ?? '')) });

module.exports = { RUNNABLE, detail, leave, overview, photo, run };

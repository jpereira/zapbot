/*
 * /join and /leave commands: joining a group through an invite link and leaving a group.
 */

const { client } = require('../client');
const { t } = require('../i18n');
const { commandUsage } = require('./base');
const { resolveOrChoose } = require('../destinations');
const { printError, printInfo } = require('../log');
const { textItems } = require('./set');

/*
 * /join <link|code>    → joins the invite's group (chat.whatsapp.com/<code>)
 * /join -info <link>     → shows the invite's group (name, participants, description) without joining
 * /join -l               → the groups you are in (the same as /leave -l)
 * /leave <group|no.>...  → leaves the groups: the name as in -to (several that match: you choose
 * on the list) or the -l list no.; can be more than one (/leave 3 1 /Família/)
 * /leave -l              → the numbered groups
 * /leave -d              → the groups you already left (still in the chat list, read-only)
 * /leave -d -yes         → deletes those chats
 */

/*
 * The last list each one saw ({ id, name }): the "no. 2" of /leave 2 and of /g.info #2 (in private) is the one from
 * the list you saw, even if you joined another group in the meantime. Per person: one admin's list does not move
 * the numbers of another's
 */
const lastLists = new Map();
const { authorOf, waitChoice } = require('../choices');

// "/Grupo L200/" or "'Grupo L200'" → "Grupo L200" (as in /mute)
const withoutDelimiters = (text) => text.trim()
    .replace(/^\/(.*)\/$/s, '$1')
    .replace(/^(["'])(.*)\1$/s, '$2')
    .trim();

// "https://chat.whatsapp.com/AbC...", "chat.whatsapp.com/invite/AbC..." or just the code → the code
function inviteCode(text) {
    const t = text.trim();
    return t.match(/^(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([\w-]{16,32})(?:[/?#]\S*)?$/i)?.[1]
        ?? t.match(/^([\w-]{20,24})$/)?.[1] ?? null;
}

/*
 * Whether you are still in each group, read in WhatsApp Web itself: the isReadOnly of whatsapp-web.js is only
 * the "only admins send" of a group (announce), not "you left". A group you left, were removed from or that was
 * ended stays in the chat list: WhatsApp marks it read-only, you are no longer among its participants, or it has
 * none at all (WhatsApp no longer sends the participants of a group you are not in). A community (the parent
 * group) is never taken as left.
 * @returns {Promise<Map<string, { left: boolean, readOnly: boolean, member: boolean|null, participants: number, ended: boolean }>>}
 */
async function groupStates() {
    if (!client.pupPage) return new Map();
    const states = await client.pupPage.evaluate(() => {
        const { Chat } = window.require('WAWebCollections');
        const meUser = window.require('WAWebUserPrefsMeUser');
        const mine = [meUser.getMaybeMePnUser?.(), meUser.getMaybeMeLidUser?.()].filter(Boolean).map(w => w.user);
        return Chat.getModelsArray().filter(c => c.groupMetadata).map(c => {
            const metadata = c.groupMetadata;
            const people = metadata.participants?.getModelsArray?.() ?? [];
            const ended = Boolean(metadata.terminated || metadata.isTerminated || metadata.suspended);
            return {
                id: c.id._serialized,
                readOnly: Boolean(c.isReadOnly),
                // null: participants not loaded (it says nothing)
                member: people.length ? people.some(p => mine.includes(p.id?.user)) : null,
                // the bot is an admin there (what most of the /g.* actions need)
                admin: people.some(p => mine.includes(p.id?.user) && (p.isAdmin || p.isSuperAdmin)),
                participants: people.length,
                ended,
                parent: Boolean(metadata.isParentGroup)
            };
        });
    }).catch(() => []);
    return new Map(states.map(s => [s.id, { ...s, left: !s.parent && (s.readOnly || s.ended || s.member !== true) }]));
}

const isLeft = (states, chat) => states.get(chat.id._serialized)?.left ?? false;

// The bot is an admin of the group: read in WhatsApp Web (its @lid too) or, without it, in the participants
function botIsAdmin(states, chat) {
    const known = states.get(chat.id._serialized)?.admin;
    if (known !== undefined) return known;
    const me = chat.participants?.find(p => p.id?.user === client.info?.wid?.user);
    return Boolean(me?.isAdmin || me?.isSuperAdmin);
}

// The groups you are in, by name, with whether the bot is an admin there ({ id, name, admin, participants })
async function currentGroups({ onlyAdmin = false } = {}) {
    const states = await groupStates();
    const chats = (await client.getChats()).filter(c => c.isGroup && c.name && !isLeft(states, c));
    chats.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
    return chats.map(c => ({ id: c.id._serialized, name: c.name, admin: botIsAdmin(states, c), participants: c.participants?.length ?? 0 }))
        .filter(g => !onlyAdmin || g.admin);
}

async function listGroups(msg, { onlyAdmin = false } = {}) {
    const groups = await currentGroups({ onlyAdmin });
    lastLists.set(authorOf(msg), groups.map(({ id, name }) => ({ id, name })));

    if (!groups.length) {
        await msg.reply(t(onlyAdmin ? 'grp.join.noAdminGroups' : 'grp.join.noGroups'));
        return;
    }
    const lines = groups.map((g, i) => {
        const n = g.participants;
        return `${i + 1}. ${g.admin ? '👑 ' : ''}${g.name}${n ? ` · ${t('grp.join.participants', { n: n === 1 ? 1 : 2, count: n })}` : ''}`;
    });
    await msg.reply(t('grp.join.list', { n: groups.length, list: lines.join('\n') }));
}

/**
 * The group no. N of the last list you saw (/g.list); never saw one: the list as it is now.
 * @returns {Promise<{ id: string, name: string } | null>}
 */
async function groupByNumber(msg, n) {
    const list = lastLists.get(authorOf(msg)) ?? (await currentGroups()).map(({ id, name }) => ({ id, name }));
    return list[Number(n) - 1] ?? null;
}

// Every invite code in a text (each chat.whatsapp.com/<code>), in order and without repeats
function inviteCodesIn(text) {
    const codes = [...String(text ?? '').matchAll(/(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([\w-]{16,32})/gi)].map(m => m[1]);
    return [...new Set(codes)];
}

const MAX_LINKS = 10;
const linkOf = (code) => `https://chat.whatsapp.com/${code}`;

// The invite's group: { code, name, size, desc } or { code, invalid: true }
async function inviteInfo(code) {
    try {
        const info = await client.getInviteInfo(code);
        return { code, name: info?.subject || t('grp.join.unnamed'), size: info?.size ?? info?.participants?.length, desc: info?.desc };
    } catch (e) {
        printInfo(`[JOIN] invite ${code} not resolved:`, e.message);
        return { code, invalid: true };
    }
}

const participants = (n) => (n ? t('grp.join.participants', { n: n === 1 ? 1 : 2, count: n }) : null);

// -info: the group of the invite, without joining
function infoText(info) {
    if (info.invalid) return t('grp.join.invalidItem', { link: linkOf(info.code) });
    return [
        `👥 *${info.name}*`,
        info.size && `👤 ${participants(info.size)}`,
        info.desc && `📝 ${info.desc}`,
        t('grp.join.enterHint', { arg: linkOf(info.code) })
    ].filter(Boolean).join('\n');
}

/*
 * Joins by the invite: whatsapp-web.js' acceptInvite, else the same function looked for in WhatsApp Web (its
 * WAWebGroupInviteJob is gone in some versions: "reading 'joinGroupViaInvite'")
 */
async function acceptInvite(code) {
    try {
        return await client.acceptInvite(code);
    } catch (err) {
        printInfo('[JOIN] acceptInvite failed, trying the fallback:', err.message);
        const { INVITE_BUNDLE, callWaFunction } = require('../waFallback');
        const r = await callWaFunction({
            modules: ['WAWebGroupInviteJob', 'WAWebGroupQueryJob'], bundles: [INVITE_BUNDLE],
            fn: 'joinGroupViaInvite', args: [code], filter: '(group|invite)'
        });
        if (r.ok) return r.value?.gid ?? r.value;
        throw err;
    }
}

async function joinInvite(msg, info) {
    try {
        await acceptInvite(info.code);
    } catch (e) {
        printError(`[JOIN] did not join "${info.name}":`, e.message);
        return msg.reply(t('grp.join.failed', { name: info.name, reason: e.message || t('grp.refused') }));
    }
    printInfo(`[JOIN] joined "${info.name}"`);
    await msg.reply(t('grp.join.joined', { name: info.name }));
}

/*
 * The links come from the text (one or several, among other text) or, with no text and replying, from the replied
 * message (its text or caption: a message passed on, an image read by /ocr). One valid group: joins it. Several:
 * the numbered list (the invalid ones marked) and you reply with the no.
 */
async function cmdJoin({ msg, opts, quotedMsg }) {
    if (opts.opt.list) return listGroups(msg);

    const text = opts.argv.join(' ').trim();
    let codes = inviteCodesIn(text);
    if (!codes.length && text && inviteCode(text)) codes = [inviteCode(text)];
    if (!codes.length && !text && quotedMsg) codes = inviteCodesIn([quotedMsg.body, quotedMsg.caption].filter(Boolean).join('\n'));
    if (!codes.length) {
        if (text) return msg.reply(t('grp.join.badLink'));
        return msg.reply(quotedMsg ? t('grp.join.noLinks') : commandUsage('/join'));
    }

    const infos = await Promise.all(codes.slice(0, MAX_LINKS).map(inviteInfo));
    if (opts.opt.info) return msg.reply(infos.map(infoText).join('\n\n'), undefined, { linkPreview: false });

    const valid = infos.filter(i => !i.invalid);
    if (!valid.length) return msg.reply(t('grp.join.badInvite'));
    if (valid.length === 1) return joinInvite(msg, valid[0]);

    const lines = infos.map(i => (i.invalid ? t('grp.join.invalidItem', { link: linkOf(i.code) })
        : `${valid.indexOf(i) + 1}. 👥 *${i.name}*${i.size ? ` · ${participants(i.size)}` : ''}`));
    await msg.reply(t('grp.join.pick', { n: valid.length, list: lines.join('\n') }), undefined, { linkPreview: false });
    const chosen = await waitChoice(msg.id?.remote ?? msg.from, valid, {
        author: authorOf(msg),
        onExpire: () => msg.reply(t('grp.join.pickExpired'))
    });
    if (chosen) await joinInvite(msg, chosen);
}

// Leaves a group; returns the error (text) or null
async function leave(target) {
    const chat = await client.getChatById(target.id).catch(() => null);
    if (!chat?.isGroup || typeof chat.leave !== 'function') return t('grp.leave.notMember');
    try {
        await chat.leave();
    } catch (e) {
        printError(`[LEAVE] did not leave "${target.name}":`, e.message);
        return e.message || t('grp.refused');
    }
    printInfo(`[LEAVE] left "${target.name}"`);
    return null;
}

/*
 * The text's groups: list no., /name with space/, "quotes" or one word each. Only words
 * loose (no no., slashes or quotes) are a single name: /leave Grupo Família is one group, not two.
 */
function leaveItems(text) {
    // #3 (as in the other /g.* in private) is the no. 3 of the list
    text = text.replace(/(^|\s)#(\d{1,4})(?=\s|$)/g, '$1$2');
    const loose = text.split(/\s+/);
    if (!/[/"',]/.test(text) && !loose.every(p => /^\d{1,4}$/.test(p))) return [withoutDelimiters(text)];
    return textItems(text);
}

/*
 * /leave -d: the groups you already left, still in the chat list; with -yes, deletes those chats (the
 * history goes away from the phone too, with no way back)
 */
async function deleteLeft(msg, yes, verbose) {
    const states = await groupStates();
    if (verbose) {
        // Every group with what WhatsApp says of it: to check why a group is (or is not) taken as left
        const all = (await client.getChats()).filter(c => c.isGroup);
        const flag = (s) => s ? `ro=${+s.readOnly} member=${s.member ?? '?'} n=${s.participants} ended=${+s.ended}${s.parent ? ' community' : ''}` : '?';
        const lines = all.map(c => `${isLeft(states, c) ? '🚪' : '👥'} ${c.name || c.id.user} · ${flag(states.get(c.id._serialized))}`);
        await msg.reply(lines.join('\n') || '-');
        return;
    }
    const chats = (await client.getChats()).filter(c => c.isGroup && isLeft(states, c));
    chats.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR', { sensitivity: 'base' }));
    const name = (c) => c.name || c.id.user;
    if (!chats.length) {
        await msg.reply(t('grp.leave.noLeft'));
        return;
    }
    if (!yes) {
        await msg.reply(t('grp.leave.leftList', { n: chats.length, list: chats.map((c, i) => `${i + 1}. ${name(c)}`).join('\n') }));
        return;
    }
    const deleted = [];
    const errors = [];
    for (const chat of chats) {
        try {
            await chat.delete();
            deleted.push(name(chat));
            printInfo(`[LEAVE] deleted the chat of "${name(chat)}"`);
        } catch (e) {
            printError(`[LEAVE] did not delete "${name(chat)}":`, e.message);
            errors.push(t('grp.leave.deleteFailed', { name: name(chat), reason: e.message || t('grp.refused') }));
        }
    }
    const lines = [
        deleted.length && t('grp.leave.deleted', { n: deleted.length === 1 ? 1 : 2, count: deleted.length, list: deleted.map(g => `👥 ${g}`).join('\n') }),
        ...errors
    ].filter(Boolean);
    await msg.reply(lines.join('\n\n'));
}

async function cmdLeave({ msg, opts }) {
    const text = opts.argv.join(' ').trim();
    if (opts.opt.delete) return deleteLeft(msg, Boolean(opts.opt.yes), Boolean(opts.opt.verbose));
    // /g.list admin: only the groups where the bot is an admin
    if (opts.opt.list || !text) return listGroups(msg, { onlyAdmin: /^admins?$/i.test(text) });

    // The nos. apply to the list you saw, even if it changes in the middle of the command
    const list = lastLists.get(authorOf(msg)) ?? [];
    const targets = [];
    const errors = [];
    for (const item of leaveItems(text)) {
        let target;
        if (/^\d{1,4}$/.test(item)) {
            target = list[Number(item) - 1];
            if (!target) {
                errors.push(t('grp.leave.outOfList', { n: item }));
                continue;
            }
        } else {
            target = await resolveOrChoose(msg, item, { type: 'grupo' });
            if (!target) continue;  // the error was already replied
        }
        if (!targets.some(a => a.id === target.id)) targets.push(target);
    }

    const left = [];
    for (const target of targets) {
        const error = await leave(target);
        if (error) errors.push(t('grp.leave.failed', { name: target.name, reason: error }));
        else left.push(target);
    }

    const lines = [
        left.length === 1 && targets.length === 1 ? t('grp.leave.left', { name: left[0].name })
            : left.length && t('grp.leave.leftMany', { n: left.length === 1 ? 1 : 2, count: left.length, list: left.map(g => `👥 ${g.name}`).join('\n') }),
        ...errors
    ].filter(Boolean);
    // When leaving the group where the command was given, the reply may have nowhere left to go
    if (lines.length) await msg.reply(lines.join('\n\n')).catch(e => printInfo(`[LEAVE] no response: ${e.message}`));
}

module.exports = { cmdJoin, cmdLeave, currentGroups, groupByNumber, inviteCode, inviteCodesIn, leave };

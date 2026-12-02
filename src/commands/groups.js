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
 * The last list shown ({ id, name }): the "no. 2" of /leave 2 is the one from the list you saw,
 * even if you joined another group in the meantime.
 */
let lastList = [];

// "/Grupo L200/" or "'Grupo L200'" → "Grupo L200" (as in /mute)
const withoutDelimiters = (textAlt) => textAlt.trim()
    .replace(/^\/(.*)\/$/s, '$1')
    .replace(/^(["'])(.*)\1$/s, '$2')
    .trim();

// "https://chat.whatsapp.com/AbC...", "chat.whatsapp.com/invite/AbC..." or just the code → the code
function inviteCode(textAlt) {
    const t = textAlt.trim();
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
                participants: people.length,
                ended,
                parent: Boolean(metadata.isParentGroup)
            };
        });
    }).catch(() => []);
    return new Map(states.map(s => [s.id, { ...s, left: !s.parent && (s.readOnly || s.ended || s.member !== true) }]));
}

const isLeft = (states, chat) => states.get(chat.id._serialized)?.left ?? false;

async function listAlt(msg) {
    const states = await groupStates();
    const chats = (await client.getChats()).filter(c => c.isGroup && c.name && !isLeft(states, c));
    chats.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
    lastList = chats.map(c => ({ id: c.id._serialized, name: c.name }));

    if (!chats.length) {
        await msg.reply(t('grp.join.noGroups'));
        return;
    }
    const linesAlt = chats.map((c, i) => {
        const n = c.participants?.length;
        return `${i + 1}. ${c.name}${n ? ` · ${t('grp.join.participants', { n: n === 1 ? 1 : 2, count: n })}` : ''}`;
    });
    await msg.reply(t('grp.join.list', { n: chats.length, list: linesAlt.join('\n') }));
}

async function cmdJoin({ msg, opts }) {
    if (opts.opt.list) return listAlt(msg);

    const textAlt = opts.argv.join(' ').trim();
    if (!textAlt) return msg.reply(commandUsage('/join'));

    const codeAlt = inviteCode(textAlt);
    if (!codeAlt) return msg.reply(t('grp.join.badLink'));

    let info;
    try {
        info = await client.getInviteInfo(codeAlt);
    } catch (e) {
        printInfo(`[JOIN] invite ${codeAlt} not resolved:`, e.message);
        return msg.reply(t('grp.join.badInvite'));
    }
    const nameAlt = info?.subject || t('grp.join.unnamed');

    if (opts.opt.info) {
        const n = info?.size ?? info?.participants?.length;
        return msg.reply([
            `👥 *${nameAlt}*`,
            n && `👤 ${t('grp.join.participants', { n: n === 1 ? 1 : 2, count: n })}`,
            info?.desc && `📝 ${info.desc}`,
            t('grp.join.enterHint', { arg: textAlt.replace(/^-\w+\s+/, '') })
        ].filter(Boolean).join('\n'), undefined, { linkPreview: false });
    }

    try {
        await client.acceptInvite(codeAlt);
    } catch (e) {
        printError(`[JOIN] did not join "${nameAlt}":`, e.message);
        return msg.reply(t('grp.join.failed', { name: nameAlt, reason: e.message || t('grp.refused') }));
    }
    printInfo(`[JOIN] joined "${nameAlt}"`);
    await msg.reply(t('grp.join.joined', { name: nameAlt }));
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
function leaveItems(textAlt) {
    const loose = textAlt.split(/\s+/);
    if (!/[/"',]/.test(textAlt) && !loose.every(p => /^\d{1,4}$/.test(p))) return [withoutDelimiters(textAlt)];
    return textItems(textAlt);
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
    const linesAlt = [
        deleted.length && t('grp.leave.deleted', { n: deleted.length === 1 ? 1 : 2, count: deleted.length, list: deleted.map(g => `👥 ${g}`).join('\n') }),
        ...errors
    ].filter(Boolean);
    await msg.reply(linesAlt.join('\n\n'));
}

async function cmdLeave({ msg, opts }) {
    const textAlt = opts.argv.join(' ').trim();
    if (opts.opt.delete) return deleteLeft(msg, Boolean(opts.opt.yes), Boolean(opts.opt.verbose));
    if (opts.opt.list || !textAlt) return listAlt(msg);

    // The nos. apply to the list you saw, even if it changes in the middle of the command
    const list = lastList;
    const targets = [];
    const errors = [];
    for (const item of leaveItems(textAlt)) {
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
        const errorAlt = await leave(target);
        if (errorAlt) errors.push(t('grp.leave.failed', { name: target.name, reason: errorAlt }));
        else left.push(target);
    }

    const linesAlt = [
        left.length === 1 && targets.length === 1 ? t('grp.leave.left', { name: left[0].name })
            : left.length && t('grp.leave.leftMany', { n: left.length === 1 ? 1 : 2, count: left.length, list: left.map(g => `👥 ${g.name}`).join('\n') }),
        ...errors
    ].filter(Boolean);
    // When leaving the group where the command was given, the reply may have nowhere left to go
    if (linesAlt.length) await msg.reply(linesAlt.join('\n\n')).catch(e => printInfo(`[LEAVE] no response: ${e.message}`));
}

module.exports = { cmdJoin, cmdLeave, inviteCode };

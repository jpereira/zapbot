/*
 * /group command: view and change the group where it was typed.
 * /group                 → the group information (the same as -info)
 * /group -admins         → the admins
 * /group -name <text>   → changes the name            /group -desc [text] → changes the description (without text: deletes)
 * /group -pic            → the group photo, from the replied image or from the message itself
 *   /group -rmpic          → tira a photo
 * /group -send admins|all [-for 30m]  → who can send messages (with -for, reopens by itself)
 * /group -edit admins|all             → who can change name, description and photo
 * /group -add admins|all              → who can add people
 * /group -add <people...>             → adds them (who does not allow it gets the invite)
 * /group -kick <people...>            → removes them (replying: whoever wrote it)
 * /group -pic <url>                   → the photo from an image URL
 * Changing the group requires the bot account to be an admin of it. The invite link stays in /invite.
 */

const { MessageMedia } = require('whatsapp-web.js');

const { client } = require('../client');
const { scheduleReopening, cancelReopening } = require('../groupReopen');
const { contactName, removeDeviceSuffix, resolveLidToPhone } = require('../contacts');
const { t } = require('../i18n');
const { printError } = require('../log');
const { fmtWhen, readDuration } = require('../util/when');
const { httpGetSafe } = require('../util/url');

// The photo by URL: an image, small and quick
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TIMEOUT_MS = 15_000;
const PHOTO_TYPES = /^image\/(?:jpeg|png|webp)$/;

const isAdmin = (p) => Boolean(p?.isAdmin || p?.isSuperAdmin);
const TEXT_NAMES = ['name', 'desc'];

// "admins" | "all" (also accepts "all" and "admin", as people say) → true = admins only; another value: null
function readWho(value) {
    const v = String(value ?? '').trim().toLowerCase();
    if (['admins', 'admin'].includes(v)) return true;
    if (['all', 'todos', 'everyone'].includes(v)) return false;
    return null;
}

// The name and the description may have spaces: the 1st piece is the option value, the rest falls into argv
const text = (opts, name) => [opts.opt[name], ...opts.argv].filter((p) => p != null && p !== '').join(' ').trim();

async function participantName(p) {
    const jid = removeDeviceSuffix(p.id._serialized);
    const phone = jid.endsWith('@lid') ? await resolveLidToPhone(jid) : jid;
    const contact = await client.getContactById(phone || jid).catch(() => null);
    const name = contactName(contact) || t('grp.unknown');
    const number = phone?.endsWith('@c.us') ? `+${phone.split('@')[0]}` : t('grp.hiddenNumber');
    return `${number} - ${name}`;
}

// "1 member" / "2 members"
const plural = (key, count) => t(key, { n: count === 1 ? 1 : 2, count });

const who = (soAdmins) => t(soAdmins ? 'grp.group.admins' : 'grp.group.all');

async function showInfo(msg, group) {
    const meta = group.groupMetadata ?? {};
    const eu = group.participants.find((p) => p.id._serialized === client.info.wid._serialized || p.id.user === client.info.wid.user);
    const owner = group.participants.find((p) => p.isSuperAdmin);
    await msg.reply(t('grp.group.info', {
        name: group.name,
        members: plural('grp.group.membersN', group.participants.length),
        admins: plural('grp.group.adminsN', group.participants.filter(isAdmin).length),
        owner: owner ? await participantName(owner) : t('grp.unknown'),
        created: group.createdAt ? fmtWhen(group.createdAt.getTime()) : t('grp.unknown'),
        desc: group.description || t('grp.group.noDesc'),
        send: who(Boolean(meta.announce)),
        edit: who(Boolean(meta.restrict)),
        add: who(meta.memberAddMode === 'admin_add'),
        bot: t(isAdmin(eu) ? 'grp.group.botAdmin' : 'grp.group.botNotAdmin')
    }), null, { linkPreview: false });
}

async function showAdmins(msg, group) {
    const admins = group.participants.filter(isAdmin);
    const lines = [];
    for (const p of admins) lines.push(`${p.isSuperAdmin ? '👑' : '⭐'} ${await participantName(p)}`);
    await msg.reply(t('grp.group.adminList', { name: group.name, n: admins.length, list: lines.join('\n') }));
}

// A GitHub file page (github.com/<user>/<repo>/blob/<branch>/<path>) → the file itself (raw.githubusercontent.com)
const rawGithub = (url) => String(url).replace(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/blob\/(.+?)(?:[?#].*)?$/i,
    'https://raw.githubusercontent.com/$1/$2/$3');

// The photo from a URL: { mimetype, data } or { error }
async function photoFromUrl(url) {
    url = rawGithub(url);
    try {
        const { data, headers } = await httpGetSafe(url, { responseType: 'arraybuffer', timeout: PHOTO_TIMEOUT_MS, maxContentLength: PHOTO_MAX_BYTES });
        const mimetype = String(headers?.['content-type'] ?? '').split(';')[0].trim().toLowerCase();
        if (!PHOTO_TYPES.test(mimetype)) return { error: t('grp.group.urlNotImage', { type: mimetype || '?' }) };
        return { mimetype, data: Buffer.from(data).toString('base64') };
    } catch (err) {
        return { error: t('grp.group.urlFailed', { error: err.message }) };
    }
}

// The people of -add and -kick: each one resolved (several that match: you choose); replying, whoever wrote it
async function readPeople(msg, peopleText, quotedMsg, cmd) {
    const { readPerson, textPeople, withoutDelimiters } = require('./block');
    const items = peopleText ? textPeople(peopleText) : quotedMsg ? [''] : [];
    const people = [];
    for (const item of items) {
        const person = await readPerson(msg, withoutDelimiters(item), item ? null : quotedMsg, cmd);
        if (person && !people.some(p => p.id === person.id)) people.push(person);
    }
    return people;
}

// -add <people>: 200 added; 403 does not allow it (WhatsApp's invite, or the link in their private chat)
async function addPeople(group, people) {
    const lines = [];
    for (const person of people) {
        const phone = person.id.endsWith('@lid') ? await resolveLidToPhone(person.id).catch(() => person.id) : person.id;
        const r = await group.addParticipants([phone], { autoSendInviteV4: true }).catch(err => err.message);
        const result = typeof r === 'string' ? { code: 0, message: r } : r?.[phone] ?? Object.values(r ?? {})[0] ?? { code: 0, message: '?' };
        const name = person.name;
        if (result.code === 200) lines.push(t('grp.add.added', { name }));
        else if (result.code === 409) lines.push(t('grp.add.already', { name }));
        else if (result.code === 403 && result.isInviteV4Sent) lines.push(t('grp.add.invited', { name }));
        else if (result.code === 403) {
            const sent = await group.getInviteCode()
                .then(code => client.sendMessage(phone, t('grp.add.inviteText', { group: group.name, link: `https://chat.whatsapp.com/${code}` })))
                .then(() => true, () => false);
            lines.push(t(sent ? 'grp.add.linkSent' : 'grp.add.privacy', { name }));
        } else if (result.code === 408) lines.push(t('grp.add.recentlyLeft', { name }));
        else if (result.code === 404) lines.push(t('grp.add.notOnWhatsApp', { name }));
        else if (result.code === 419) lines.push(t('grp.add.full', { name }));
        else lines.push(t('grp.add.failed', { name, error: result.message }));
    }
    return lines;
}

// -kick <people>: the creator and the bot itself stay
async function kickPeople(group, people) {
    const { participant } = require('./admins');
    const lines = [];
    for (const person of people) {
        const name = person.name;
        const target = await participant(group, person.id);
        if (!target) lines.push(t('grp.admin.notMember', { name }));
        else if (target.id.user === client.info.wid.user) lines.push(t('grp.kick.notMe'));
        else if (target.isSuperAdmin) lines.push(t('grp.kick.creator', { name }));
        else {
            try {
                const r = await group.removeParticipants([target.id._serialized]);
                if (r?.status && r.status !== 200) throw new Error(`status ${r.status}`);
                lines.push(t('grp.kick.done', { name }));
            } catch (err) {
                printError('/group -kick:', err.message);
                lines.push(t('grp.kick.failed', { name, error: err.message }));
            }
        }
    }
    return lines;
}

// The photo image: the replied one or the message's own (command in the caption)
async function photoImage(msg, quotedMsg) {
    const origin = quotedMsg?.hasMedia ? quotedMsg : msg.hasMedia ? msg : null;
    const media = await origin?.downloadMedia().catch(() => null);
    return media?.data && String(media.mimetype).startsWith('image/') ? media : null;
}

async function cmdGroup({ msg, opts, quotedMsg, isGroup }) {
    const group = isGroup ? await msg.getChat().catch(() => null) : null;
    if (!group?.isGroup) {
        await msg.reply(t('grp.onlyGroups'));
        return;
    }

    // The name and the description take the rest of the text: only one of them at a time
    const texts = TEXT_NAMES.filter((n) => opts.given.has(n));
    if (texts.length > 1) {
        await msg.reply(t('grp.group.oneText'));
        return;
    }

    // The values of -send, -edit and -add (admins|all) and of -for
    const actions = [];
    // -add with people (not admins|all): adds them
    const adding = opts.given.has('add') && readWho(opts.opt.add) === null ? text(opts, 'add') : null;
    if (opts.given.has('add') && adding === '') {
        await msg.reply(t('grp.group.badWho', { name: 'add', value: '' }));
        return;
    }
    for (const name of ['send', 'edit', 'add']) {
        if (!opts.given.has(name) || (name === 'add' && adding !== null)) continue;
        const soAdmins = readWho(opts.opt[name]);
        if (soAdmins === null) {
            await msg.reply(t('grp.group.badWho', { name, value: opts.opt[name] ?? '' }));
            return;
        }
        actions.push({ name, soAdmins });
    }
    let ms = null;
    if (opts.given.has('for')) {
        ms = readDuration(opts.opt.for ?? '');
        if (!ms) {
            await msg.reply(t('grp.group.badTime', { value: opts.opt.for ?? '' }));
            return;
        }
        if (!actions.some((a) => a.name === 'send' && a.soAdmins)) {
            await msg.reply(t('grp.group.forNeedsSend'));
            return;
        }
    }

    const kicking = opts.given.has('kick');
    const changes = actions.length > 0 || opts.given.has('pic') || opts.given.has('rmpic') || texts.length > 0 || adding !== null || kicking;
    if (!changes && !opts.given.has('admins')) {
        await showInfo(msg, group);
        return;
    }
    if (!changes) {
        await showAdmins(msg, group);
        return;
    }

    const eu = group.participants.find((p) => p.id._serialized === client.info.wid._serialized || p.id.user === client.info.wid.user);
    if (!isAdmin(eu)) {
        await msg.reply(t('grp.group.needAdmin'));
        return;
    }

    const replies = [];
    const attempt = async (label, fn) => {
        try {
            const ok = await fn();
            replies.push(ok === false ? t('grp.group.refused', { what: label }) : null);
            return ok !== false;
        } catch (err) {
            printError(`/group ${label}:`, err.message);
            replies.push(t('grp.group.failed', { what: label, error: err.message }));
            return false;
        }
    };

    if (opts.given.has('name')) {
        const name = text(opts, 'name');
        if (!name) {
            await msg.reply(t('grp.group.needText', { name: 'name' }));
            return;
        }
        if (await attempt('name', () => group.setSubject(name))) replies.push(t('grp.group.nameDone', { name }));
    }
    if (opts.given.has('desc')) {
        // Without text, deletes the description
        const desc = text(opts, 'desc');
        if (await attempt('desc', () => group.setDescription(desc))) replies.push(t(desc ? 'grp.group.descDone' : 'grp.group.descCleared'));
    }
    if (opts.given.has('pic')) {
        const url = [typeof opts.opt.pic === 'string' ? opts.opt.pic : null, ...opts.argv].find(v => /^https?:\/\//i.test(v ?? ''));
        const fromUrl = url ? await photoFromUrl(url) : null;
        const image = fromUrl ?? await photoImage(msg, quotedMsg);
        if (image?.error) {
            replies.push(image.error);
        } else if (!image) {
            replies.push(t('grp.group.needImage'));
        } else {
            if (await attempt('pic', () => group.setPicture(new MessageMedia(image.mimetype, image.data)))) replies.push(t('grp.group.picDone'));
        }
    }
    if (opts.given.has('rmpic') && await attempt('rmpic', () => group.deletePicture())) replies.push(t('grp.group.picRemoved'));

    for (const { name, soAdmins } of actions) {
        const fn = { send: 'setMessagesAdminsOnly', edit: 'setInfoAdminsOnly', add: 'setAddMembersAdminsOnly' }[name];
        if (!(await attempt(name, () => group[fn](soAdmins)))) continue;

        if (name === 'send' && soAdmins && ms) {
            await scheduleReopening(group.id._serialized, ms);
            replies.push(t('grp.group.sendLockedFor', { until: fmtWhen(Date.now() + ms) }));
        } else {
            if (name === 'send') await cancelReopening(group.id._serialized);
            replies.push(t(`grp.group.${name}Done`, { who: who(soAdmins) }));
        }
    }

    if (adding !== null) {
        const people = await readPeople(msg, adding, null, '/g.add');
        replies.push(...await addPeople(group, people));
    }
    if (kicking) {
        const people = await readPeople(msg, text(opts, 'kick'), quotedMsg, '/g.kick');
        if (!people.length && !text(opts, 'kick') && !quotedMsg) replies.push(t('grp.kick.needPeople'));
        replies.push(...await kickPeople(group, people));
    }

    // (a name that did not resolve was already answered)
    const answer = replies.filter(Boolean).join('\n');
    if (answer) await msg.reply(answer);
}

module.exports = { cmdGroup, photoFromUrl, rawGithub };

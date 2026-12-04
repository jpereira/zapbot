/*
 * Comandos /mute e /unmute.
 */

const { client } = require('../client');
const { commandUsage } = require('./base');
const { contactName, resolveLidToPhone, resolveGroupName } = require('../contacts');
const { dbAll, dbGet, dbReady, dbRun } = require('../db');
const { t } = require('../i18n');
const { describeDestination, resolveOrChoose } = require('../destinations');
const { TYPES, idKey, cleanExpired, noticeOrigin } = require('../mute');
const { fmtWhen, readDuration } = require('../util/when');

/*
 * /mute <option> </contact or group/|@mention|+number>
 * -d (-deleted)  mutes the deleted message notices
 * -e (-edited)   mutes the edit notices
 * -s (-status)   mutes the deleted status notices
 * -r (-reaction) mutes the notices of removed or changed reactions
 * -a (-all)      all of that
 * The options combine (-d -e); only the target, without an option, is -a. The target is looked up
 * as in -to, with priority for exact names (several: you choose from the
 * list), or a number. Replying to a notice (deleted, edited, status, reaction), the target
 * is where it came from: the person (private and status), the group or the community.
 * Muting the same target again adds to what was there. Without anything, lists;
 * -rm <no.|all> undoes it (the same as /unmute).
 *
 * /unmute <target|no.>  → undoes the mute (the target as in /mute, or the list no.)
 * /unmute -all (-a)  → desfaz all
 */
const OPTIONS = {
    d: 'deleted', deleted: 'deleted',
    e: 'edited', edited: 'edited',
    s: 'status', status: 'status',
    r: 'reaction', reaction: 'reaction',
    a: 'all', all: 'all'
};
const COLUMNS = ['deleted', 'edited', 'status', 'reaction'];
const labels = () => Object.fromEntries(Object.values(TYPES).map(type => [type.column, type.label]));
const examples = () => t('grp.mute.examples');

const describe = (m) => {
    const label = labels();
    const o = COLUMNS.filter(c => m[c]).map(c => label[c]).join(', ');
    return m.expires_at ? o + t('grp.mute.until', { when: fmtWhen(m.expires_at) }) : o;
};

// "🏘️ Comunidade", "👥 Grupo" or "👤 Pessoa"
function describeTarget(target) {
    const name = target.name ?? target.target_name;
    if (target.community || target.is_community) return `🏘️ ${name}`;
    return describeDestination({ name, group: target.group ?? target.is_group });
}

/**
 * "-d -e /Grupo L200/" → { columns, target }. The options come before the target.
 * @returns {{ columns: Set<string>, target: string, rm?: string, list?: boolean } | { error: string }}
 */
function readMuted(args) {
    const r = { columns: new Set(), target: '' };
    let rest = String(args ?? '').trim();

    for (;;) {
        const m = rest.match(/^-(\w+)(?:\s+|$)/);
        if (!m) break;

        const name = m[1].toLowerCase();
        rest = rest.slice(m[0].length);

        if (name === 'rm') {
            const v = rest.match(/^(\S+)/);
            r.rm = v ? v[1] : '';
            rest = rest.slice(v ? v[0].length : 0).trim();
        } else if (name === 'for') {
            // -for 2h: the silence ends by itself
            const v = rest.match(/^(\S+)/);
            const ms = v ? readDuration(v[1]) : null;
            if (!ms) return { error: t('grp.mute.badTime', { value: v?.[1] ?? '' }) };
            r.ms = ms;
            rest = rest.slice(v[0].length).trim();
        } else if (name === 'l' || name === 'list') {
            r.list = true;
        } else if (OPTIONS[name] === 'all') {
            COLUMNS.forEach(c => r.columns.add(c));
        } else if (OPTIONS[name]) {
            r.columns.add(OPTIONS[name]);
        } else {
            return { error: t('grp.mute.unknownOption', { name }) };
        }
    }

    // The target: /name with space/, "in quotes" or the rest as it came
    r.target = withoutDelimiters(rest);
    return r;
}

// "/Grupo L200/" or "'Grupo L200'" → "Grupo L200"
const withoutDelimiters = (text) => text.trim()
    .replace(/^\/(.*)\/$/s, '$1')
    .replace(/^(["'])(.*)\1$/s, '$2')
    .trim();

// A person by phone (or the id, without it): the saved name, the profile one or the number
async function person(sender) {
    const id = /^\d+$/.test(sender) ? `${sender}@c.us` : sender;
    const contact = await client.getContactById(id).catch(() => null);
    const name = contactName(contact) || `+${id.split('@')[0]}`;
    return { id, name, group: false };
}

// A group; a community's announcements group becomes the community
async function group(chatId) {
    const chat = await client.getChatById(chatId).catch(() => null);
    const meta = chat?.groupMetadata ?? {};
    const name = await resolveGroupName(chatId).catch(() => null) || chat?.name || chatId;
    const community = Boolean(meta.isParentGroup || meta.defaultSubgroup);
    return { id: chatId, name, group: true, community };
}

/**
 * Replying to a message: where it came from. A bot notice (deleted,
 * edited, status, /show): the person (private and status), the group or the
 * community. Without the stored origin, reads the group before the person's number or name.
 * Someone's message: that person.
 * @returns {Promise<object|{ error: string }|null>} null: replied nothing
 */
async function replyTarget(msg, quotedMsg) {
    if (!quotedMsg) return null;

    const origin = await noticeOrigin(quotedMsg.id?.id);
    if (origin) {
        return origin.chat_id.endsWith('@g.us') ? group(origin.chat_id) : person(origin.sender || origin.chat_id);
    }

    if (quotedMsg.fromMe) {
        // Only the header: the quoted text may have its own "Grupo:" down below.
        const header = String(quotedMsg.body ?? '').split(
            /\n(?:📅|✏️|📝|💬|❌|🗑️|😶)/
        )[0];
        const nameGroup = header.match(/^👥\s+\*?(?:Grupo|Group):\*?\s*(.+)$/m)?.[1]?.trim();
        if (nameGroup) {
            const target = await resolveOrChoose(msg, nameGroup, { type: 'grupo' });
            return target ? group(target.id) : null;
        }
        const number = header.match(/^📱\s+\*?(?:Número|Number):\*?\s*\+(\d{10,15})\s*$/m)?.[1];
        if (number) return person(number);
        const name = header.match(/^👤\s+\*?(?:Nome|Name):\*?\s*(.+)$/m)?.[1]?.trim();
        if (name) return resolveOrChoose(msg, name, { type: 'contato' });
    }

    if (!quotedMsg.fromMe) {
        const author = quotedMsg.author || quotedMsg.from;
        const phone = author?.endsWith('@lid') ? await resolveLidToPhone(author) : author;
        if (phone) return person(phone.split('@')[0]);
    }
    return { error: t('grp.mute.unknownMessage', { examples: examples() }) };
}

/**
 * The target: the one from the text (looked up as in -to) or, without it, the replied message's.
 * @returns {Promise<object|null|undefined>} null: already replied the error; undefined: no target
 */
async function readTarget(msg, text, quotedMsg, command) {
    if (text) {
        return resolveOrChoose(msg, text, {
            noEmail: t(command === '/mute' ? 'grp.mute.noEmailMute' : 'grp.mute.noEmailUnmute', { cmd: command })
        });
    }

    const target = await replyTarget(msg, quotedMsg);
    if (quotedMsg && !target) return null;
    if (target?.error) {
        await msg.reply(target.error);
        return null;
    }
    return target ?? undefined;
}

async function list(msg) {
    await cleanExpired();
    const mutes = await dbAll(
        `SELECT m.*, (SELECT COUNT(*) FROM mute_hits h WHERE h.target_id = m.target_id) AS ignored
           FROM mutes m ORDER BY m.id`
    );

    if (!mutes.length) {
        await msg.reply(t('grp.mute.none', { examples: examples() }));
        return;
    }

    const lines = mutes.map((m, i) => `${i + 1}. ${describeTarget(m)} — ${describe(m)}` +
        (m.ignored ? ` _(${t('grp.mute.ignored', { n: m.ignored === 1 ? 1 : 2, count: m.ignored })})_` : ''));

    await msg.reply(t('grp.mute.list', { n: mutes.length, list: lines.join('\n') }));
}

// Desfaz all (o /unmute -all e o /mute -rm all)
async function undoAll(msg) {
    const { n } = await dbGet('SELECT COUNT(*) AS n FROM mutes');
    await dbRun('DELETE FROM mutes');
    await msg.reply(t('grp.mute.removedAll', { n: n === 1 ? 1 : 2, count: n }));
}

// Undoes no. N of the list
async function undoNumber(msg, value) {
    const mutes = await dbAll('SELECT * FROM mutes ORDER BY id');
    const m = /^\d+$/.test(value) ? mutes[Number(value) - 1] : null;
    if (!m) {
        await msg.reply(t('grp.mute.noNumber', { value: value || '?' }));
        return;
    }

    await dbRun('DELETE FROM mutes WHERE id = ?', [m.id]);
    await msg.reply(t('grp.mute.back', { target: describeTarget(m) }));
}

async function cmdMute({ msg, args, quotedMsg }) {
    await dbReady;
    await cleanExpired();
    const r = readMuted(args);

    if (r.error) {
        await msg.reply(`${r.error}\n\n${commandUsage('/mute')}`);
        return;
    }

    // -rm <nº|all>
    if (r.rm !== undefined) {
        if (r.rm.toLowerCase() === 'all') await undoAll(msg);
        else await undoNumber(msg, r.rm);
        return;
    }

    // Without a target and without replying to anything: the list
    if (r.list || (!r.target && !quotedMsg && !r.columns.size)) {
        await list(msg);
        return;
    }

    const destination = await readTarget(msg, r.target, quotedMsg, '/mute');
    if (destination === null) return;
    if (!destination) {
        await msg.reply(t('grp.mute.needTarget', { examples: examples() }));
        return;
    }

    // Only the target (/mute /Grupo L200/, or replying): mutes everything, like -a
    if (!r.columns.size) COLUMNS.forEach(c => r.columns.add(c));

    // Muting again adds to what was there
    const before = await dbGet('SELECT * FROM mutes WHERE target_id = ?', [destination.id]);
    const flags = Object.fromEntries(COLUMNS.map(c => [c, r.columns.has(c) || before?.[c] ? 1 : 0]));
    // -for: the new deadline; without it, the silence has no deadline (even if it was temporary)
    flags.expires_at = r.ms ? Date.now() + r.ms : null;

    await dbRun(
        `INSERT INTO mutes
            (target_id, target_name, is_group, is_community, deleted, edited, status, reaction, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(target_id) DO UPDATE SET
            target_name = excluded.target_name, is_community = excluded.is_community,
            deleted = excluded.deleted, edited = excluded.edited, status = excluded.status,
            reaction = excluded.reaction, expires_at = excluded.expires_at`,
        [destination.id, destination.name, destination.group ? 1 : 0, destination.community ? 1 : 0,
            flags.deleted, flags.edited, flags.status, flags.reaction, Date.now(), flags.expires_at]
    );

    await msg.reply(t(before ? 'grp.mute.updated' : 'grp.mute.muted', { target: describeTarget(destination), what: describe(flags) }));
}

async function cmdUnmute({ msg, args, opts, quotedMsg }) {
    await dbReady;
    await cleanExpired();

    // -all (-a): all
    if (opts.opt.all) {
        await undoAll(msg);
        return;
    }

    // The list no. (short: a phone has 10 digits or more)
    const text = withoutDelimiters(String(args ?? ''));
    if (/^\d{1,3}$/.test(text)) {
        await undoNumber(msg, text);
        return;
    }

    // Without a target and without replying to anything: the list
    if (!text && !quotedMsg) {
        await list(msg);
        return;
    }

    const destination = await readTarget(msg, text, quotedMsg, '/unmute');
    if (!destination) return;

    const mutes = await dbAll('SELECT * FROM mutes');
    const m = mutes.find(x => idKey(x.target_id) === idKey(destination.id));
    if (!m) {
        await msg.reply(t('grp.mute.notMuted', { target: describeTarget(destination) }));
        return;
    }

    await dbRun('DELETE FROM mutes WHERE id = ?', [m.id]);
    await msg.reply(t('grp.mute.back', { target: describeTarget(m) }));
}

module.exports = {
    cmdMute,
    cmdUnmute,
    readMuted
};

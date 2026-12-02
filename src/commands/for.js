/*
 * /for: one command for each person of a list, one after the other, with a summary (the /batch runner).
 *
 *   /for /profile $u                                    (no list: $u is everyone in the group, $a only the admins)
 *   /for @ana /beto/ +5521922222222 do /whois $u -a     (a list: $u is the person)
 *   /for $p in $USERS; do /profile $p; done             (like bash: the variable is named)
 *
 * The list: $USERS/$U/$MEMBERS and $ADMINS/$A (the group's, without the bot and you), $MENTIONED (the @ of
 * the message), $REPLY (the people of the replied message: its author, its @ and its +numbers), @mention, /name/ and
 * +number. In the command, $u (or $a) becomes the @mention of the person, $u.name the name and $u.num the +number.
 * It just runs: each command answers as if typed. -status (-s) shows what will run and, at the end, ✅/❌ per person.
 */

const { client } = require('../client');
const { resolveLidToPhone } = require('../contacts');
const { t } = require('../i18n');
const { printInfo } = require('../log');
const { getSetting } = require('../settings');
const { summarizeText } = require('../util/format');
const { commandUsage } = require('./base');
const { checkLine, runBlock, separateBlocks } = require('./batch');
const { readPerson, textPeople, withoutDelimiters } = require('./block');

const LISTS = ['MEMBERS', 'ADMINS', 'MENTIONED', 'REPLY'];
// the other names of each list, plural like them: $USERS, $U and $M are $MEMBERS, $A is $ADMINS ($USER and $ADMIN
// also work)
const NAMES = { MEMBERS: ['USERS', 'USER', 'U', 'M'], ADMINS: ['ADMIN', 'A'], MENTIONED: ['MEN'], REPLY: ['R'] };
// In the command, the person: $u or $user (everyone in the group, with no list) and $a or $admin (only the admins)
const PERSON = 'u|user|a|admin';
const WITHOUT_PREVIEW = { linkPreview: false };

/**
 * "$p in <list>; do <command>; done", "<list> do <command>" or "<command>", with -dry/-status/-stop before it.
 * Like bash, a line break works as ";": "do" and "done" on lines of their own, with or without the ";".
 * @returns {{ options, variable, list, command } | null}
 */
function readFor(args) {
    const options = { stop: false, dry: false, status: false };
    let rest = String(args ?? '').trim();
    for (let m; (m = rest.match(/^-(stop|status|s|dry|d)(?=\s|$)\s*/i));) {
        const name = { s: 'status', d: 'dry' }[m[1].toLowerCase()] ?? m[1].toLowerCase();
        options[name] = true;
        rest = rest.slice(m[0].length);
    }
    const bash = rest.match(/^\$(\w+)\s+in\s+([\s\S]+?)(?:\s*;\s*|\s+)do\s+([\s\S]+?)\s*(?:(?:;|\n)\s*done)?\s*$/i);
    if (bash) return { options, variable: bash[1], list: bash[2], command: bash[3] };
    const short = rest.match(/^([\s\S]+?)\s+do\s+([\s\S]+?)\s*(?:(?:;|\n)\s*done)?\s*$/i);
    if (short) return { options, variable: PERSON, list: short[1], command: short[2] };
    // Straight a command, no "do": the variable says who, $u (everyone in the group) or $a (only the admins)
    if (/^\/\S/.test(rest)) {
        const command = rest.replace(/\s*(?:;|\n)\s*done\s*$/i, '');
        const admins = new RegExp(`\\$(?:\\{(?:a|admin)\\}|(?:a|admin)(?!\\w))`, 'i').test(command);
        return { options, variable: PERSON, list: admins ? '$ADMINS' : '$MEMBERS', command, implicit: true };
    }
    return null;
}

// A WhatsApp id (a @lid too) as a person: { id, number: '+5521...', name }
// mention: the id to mention, the one the group knows the person by (a @lid too): WhatsApp links "@<its user>" to it
async function person(id, name = null) {
    const phone = await resolveLidToPhone(id).catch(() => id);
    const digits = String(phone ?? id).split('@')[0].split(':')[0];
    const contact = name ? null : await client.getContactById(phone).catch(() => null);
    const mention = String(id).split(':')[0].replace(/:\d+@/, '@');
    return { id: phone, mention, number: /^\d+$/.test(digits) ? `+${digits}` : digits, name: name ?? contact?.name ?? contact?.pushname ?? `+${digits}` };
}

/**
 * The people of the list, once each, in order. @returns {{ people } | { error }}
 */
async function readList(context, text) {
    const { msg, quotedMsg, senderNumber } = context;
    const self = client.info?.wid?.user;
    const notUs = (p) => p.number !== `+${self}` && p.number !== `+${senderNumber}`;
    const people = [];
    let rest = String(text);

    for (const name of LISTS) {
        // $MEMBERS or another name of it ($USERS, $U, $M; $A...), with or without [*]
        const re = new RegExp(`\\$(?:${[name, ...NAMES[name]].join('|')})(\\[\\*\\])?(?![\\w.])`, 'gi');
        if (!re.test(rest)) continue;
        rest = rest.replace(re, ' ');
        if (name === 'MEMBERS' || name === 'ADMINS') {
            const chat = await msg.getChat().catch(() => null);
            if (!chat?.isGroup) return { error: t('adm.for.onlyGroups', { list: `$${name}` }) };
            const members = (chat.participants ?? []).filter(p => name === 'MEMBERS' || p.isAdmin || p.isSuperAdmin);
            for (const p of members) people.push(...[await person(p.id._serialized)].filter(notUs));
        } else if (name === 'MENTIONED') {
            for (const id of msg.mentionedIds ?? []) people.push(await person(String(id?._serialized ?? id)));
        } else if (quotedMsg) {
            // $REPLY: who wrote the replied message, its @ and the +numbers in its text
            if (quotedMsg.author || quotedMsg.from) people.push(await person(quotedMsg.author || quotedMsg.from));
            for (const id of quotedMsg.mentionedIds ?? []) people.push(await person(String(id?._serialized ?? id)));
            for (const [digits] of String(quotedMsg.body ?? '').matchAll(/\+?\d{10,15}/g)) people.push(await person(`${digits.replace('+', '')}@c.us`));
        }
    }

    // @mention (the ones WhatsApp marked in the message), /name/ and +number
    const mentioned = new Map((msg.mentionedIds ?? []).map(id => String(id?._serialized ?? id)).map(id => [id.split('@')[0], id]));
    for (const item of textPeople(rest.trim())) {
        const at = item.match(/^@(\d+)$/);
        if (at && mentioned.has(at[1])) {
            people.push(await person(mentioned.get(at[1])));
            continue;
        }
        const found = await readPerson(msg, withoutDelimiters(item), null, '/for');
        if (!found) return { error: null }; // readPerson already answered (not found, or a choice)
        people.push(await person(found.id, found.name));
    }

    // In a group, a person typed (+number, /name/) is mentioned by the id the group knows them by (it may be a @lid)
    const chat = await msg.getChat().catch(() => null);
    if (chat?.isGroup) {
        const byNumber = new Map();
        for (const p of chat.participants ?? []) byNumber.set((await person(p.id._serialized, '-')).number, p.id._serialized);
        for (const p of people) if (byNumber.has(p.number)) p.mention = byNumber.get(p.number);
    }
    const seen = new Set();
    return { people: people.filter(p => !seen.has(p.number) && seen.add(p.number)) };
}

// $u → @mention (a link to the person in WhatsApp), $u.name → the name, $u.num → +5521... (also ${u}, $user, $a...)
function forPerson(command, variable, p) {
    const v = `\\$(?:\\{(?:${variable})\\}|(?:${variable})(?!\\w))`;
    const mention = `@${String(p.mention ?? p.number).split('@')[0].replace('+', '')}`;
    return command
        .replace(new RegExp(`${v}\\.name\\b`, 'g'), () => p.name)
        .replace(new RegExp(`${v}\\.num\\b`, 'g'), () => p.number)
        .replace(new RegExp(v, 'g'), () => mention);
}

const top = (line) => summarizeText(line.replace(/\s+/g, ' '), 60);

/**
 * The commands of the body, like bash: each line that starts with a command is one (what comes after, on the next
 * lines, is its text, as in /batch), and on the same line a ";" before another command separates them too
 * ("/profile $t; /me Olá $t"). A ";" inside a text ("/me Olá; tudo bem?") is text. The ";" at the end goes away.
 */
async function bodyCommands(body) {
    const { blocks } = await separateBlocks(String(body).trim());
    const list = blocks.length ? blocks : [String(body).trim()];
    return list.flatMap(block => block.split(/\s*;\s*(?=\/\S)/)).map(c => c.replace(/\s*;\s*$/, '').trim()).filter(Boolean);
}

async function cmdFor(context) {
    const { msg, args } = context;
    const parsed = readFor(args);
    if (!parsed) {
        await msg.reply(commandUsage('/for'));
        return;
    }
    const { options, variable, command, implicit } = parsed;
    if (implicit && !context.isGroup) {
        await msg.reply(t('adm.for.implicitOnlyGroups'));
        return;
    }
    if (!new RegExp(`\\$(\\{(?:${variable})\\}|(?:${variable})(?!\\w))`).test(command)) {
        await msg.reply(t('adm.for.noVariable', { v: `$${variable.split('|')[0]}` }));
        return;
    }

    const read = await readList(context, parsed.list);
    if (read.error !== undefined) {
        if (read.error) await msg.reply(read.error);
        return;
    }
    const { people } = read;
    const max = getSetting('for.maxPeople');
    if (!people.length) {
        await msg.reply(t('adm.for.nobody'));
        return;
    }
    if (people.length > max) {
        await msg.reply(t('adm.for.tooMany', { n: people.length, max }));
        return;
    }
    // Each person runs every command of the body, in order
    const commands = await bodyCommands(command);
    const lines = people.map(p => commands.map(c => forPerson(c, variable, p)));
    const listed = people.map((p, i) => `${i + 1}. ${lines[i].map(top).join(' · ')}   _(${p.name})_`).join('\n');

    // The rounds run the same commands: checked once, before any of them (a missing permission is told once, and
    // nothing runs, instead of the same refusal for each person)
    for (const line of lines[0]) {
        const checked = await checkLine(line, context);
        if (checked.error) {
            await msg.reply(t('adm.for.cannotRun', { error: checked.error }));
            return;
        }
    }
    if (options.dry) {
        await msg.reply(t('adm.for.dry', { n: lines.length * commands.length, lines: listed }), undefined, WITHOUT_PREVIEW);
        return;
    }
    const cmd = commands.map(c => c.split(/\s+/, 1)[0].toLowerCase()).join(' + ');
    // -status: what will run, before, and the ✅/❌ of each person, after; without it, only the commands' own replies
    if (options.status) await msg.reply(t('adm.for.plan', { cmd, n: people.length, lines: listed }), undefined, WITHOUT_PREVIEW);

    printInfo(`/for: ${cmd} for ${people.length} people`);
    const pause = getSetting('for.pauseSeconds') * 1000;
    const results = [];
    let failures = 0;
    for (const [i, personLines] of lines.entries()) {
        if (i && pause) await new Promise(r => setTimeout(r, pause));
        const mentions = [people[i].mention ?? `${people[i].number.slice(1)}@c.us`];
        // every command of the person; one that fails marks the person ❌ (and -stop stops at it)
        const r = { ok: true, answers: [] };
        for (const line of personLines) {
            const one = await runBlock(line, context, { passThrough: !options.status, mentions }).catch(err => ({ ok: false, answers: [err?.message || String(err)] }));
            r.answers.push(...one.answers);
            if (!one.ok) {
                r.ok = false;
                if (options.stop) break;
            }
        }
        if (!r.ok) failures++;
        const reply = r.answers.filter(x => !x.includes('```')).join(' · ').trim();
        results.push(`${r.ok ? '✅' : '❌'} ${people[i].name}${reply ? `\n   ↳ ${summarizeText(reply.replace(/\n+/g, ' · '), 200)}` : ''}`);
        if (!r.ok && options.stop) {
            if (i + 1 < lines.length) results.push(t('adm.for.stopped', { rest: lines.length - i - 1 }));
            break;
        }
    }
    if (options.status) {
        await msg.reply(t('adm.for.summary', { cmd, ok: lines.length - failures, n: lines.length, lines: results.join('\n') }), undefined, WITHOUT_PREVIEW);
    }
}

module.exports = { cmdFor, forPerson, readFor };

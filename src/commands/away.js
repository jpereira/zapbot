/*
 * /away: the automatic reply while you are away (the rules and the clock are in src/away.js).
 *
 *   /away [start] [end] [text]      a new period (the one not ended is ended first)
 *   /away                           the status
 *   /away -<option> <value> ...     changes the current period (after a new one, applies to it); see the definition
 *
 * The options are read by hand (freeArguments): a multi-word value (-skip /Family/ /Mom/) runs until the next
 * option, and the text of the reply never turns into options except a known " -option".
 */
const { t } = require('../i18n');
const away = require('../away');
const { commandUsage } = require('./base');
const { fmtWhen, partsInBrasilia, readDuration, readWhen, instantInBrasilia } = require('../util/when');
const { withoutAccents } = require('../util/format');
const { resolveDestinations } = require('../destinations');

const OPTIONS = ['forward-only', 'forward-reply', 'digest-to', 'off', 'edit', 'every', 'skip', 'groups', 'contacts', 'forward', 'digest',
    'urgent', 'about', 'header', 'repeat', 'r', 'inbox', 'test', 'history'];
const OPTION = new RegExp(`(^|\\s)-(${OPTIONS.map(o => o.replace(/-/g, '\\-')).join('|')})(?=\\s|$)`, 'gi');
const ON = /^(on|yes|sim|1|true)$/i;
const OFF = /^(off|no|nao|não|none|0|false)$/i;

/** "text -every 1h -skip /A/" → { lead: 'text', options: [{ name: 'every', value: '1h' }, ...] } */
function splitOptions(args) {
    const text = String(args ?? '');
    const marks = [...text.matchAll(OPTION)].map(m => ({ name: m[2].toLowerCase(), start: m.index + m[1].length, end: m.index + m[0].length }));
    const lead = (marks.length ? text.slice(0, marks[0].start) : text).trim();
    const options = marks.map((m, i) => ({ name: m.name === 'r' ? 'repeat' : m.name, value: text.slice(m.end, marks[i + 1]?.start ?? text.length).trim() }));
    return { lead, options };
}

// The midnight of the day of `ms` (Brasília)
const midnight = (ms) => {
    const p = partsInBrasilia(ms);
    return instantInBrasilia(p.year, p.mes, p.day, 0, 0);
};
const HAS_TIME = /^(\d{1,2}(?::\d{2}|h\d{0,2})|\+.*|\d+(?:d|h|m|min)(?:\d+(?:h|m|min))*)$/i;
const RELATIVE = new Set(['em', 'daqui', 'in']);

/*
 * A "when" at word i: the instant and how many words. A date without a time (25/12, amanhã, sexta) is the midnight
 * of that day; today's date written as a date is today (readWhen would take next year's after 9h)
 */
function whenAt(words, i, now) {
    const w = readWhen(words.slice(i), now);
    if (!w) return null;
    const used = words.slice(i, i + w.used);
    const timed = used.some(x => HAS_TIME.test(x)) || RELATIVE.has(withoutAccents(used[0]));
    if (timed) return w;
    let ms = midnight(w.ms);
    const date = used[0].match(/^(\d{1,2})\/(\d{1,2})$/);
    if (date) {
        const today = partsInBrasilia(now);
        if (Number(date[1]) === today.day && Number(date[2]) === today.mes) ms = midnight(now);
    }
    return { ms, used: w.used };
}

/** "20/12 05/01 text" → { start, end, text } | { error } */
function readPeriod(lead, now = Date.now()) {
    const tokens = [...String(lead).matchAll(/\S+/g)];
    const words = tokens.map(m => m[0]);
    const restFrom = (n) => (n >= tokens.length ? '' : String(lead).slice(tokens[n].index).trim());
    const first = whenAt(words, 0, now);
    if (!first) return { start: null, end: null, text: String(lead).trim() };
    const second = whenAt(words, first.used, now);
    if (second) {
        if (second.ms <= first.ms) return { error: t('away.badOrder') };
        if (second.ms <= now) return { error: t('away.endPast', { when: fmtWhen(second.ms, now) }) };
        return { start: first.ms, end: second.ms, text: restFrom(first.used + second.used) };
    }
    // one "when": the end; in the past (a text that starts with "hoje", "sexta"...): it was the text
    if (first.ms <= now) return { start: null, end: null, text: String(lead).trim() };
    return { start: null, end: first.ms, text: restFrom(first.used) };
}

// "/Família/ @Ana +5521..." → the texts of each target, without the delimiters
const targetTexts = (value) => [...String(value).matchAll(/\/[^/]+\/|"[^"]+"|'[^']+'|\S+/g)]
    .map(m => m[0].replace(/^\/(.*)\/$/s, '$1').replace(/^(["'])(.*)\1$/s, '$2').trim()).filter(Boolean);

const compact = (d) => (d.email ? { email: d.email, name: d.name ?? d.email } : { id: d.id, name: d.name ?? d.id, group: Boolean(d.group) });
const label = (d) => `${d.email ? '📧' : d.group ? '👥' : '👤'} ${d.name ?? d.email ?? d.id}`;
const sameEntry = (a, b) => (a.email && a.email === b.email) || (a.id && a.id === b.id);

/** A list option: add (the default), -rm, off */
async function listOption(msg, list, value, { acceptsEmail = false, type } = {}) {
    if (OFF.test(value.trim()) || /^all$/i.test(value.trim())) return [];
    const remove = /^-rm(\s|$)/i.test(value);
    const texts = targetTexts(remove ? value.replace(/^-rm/i, '') : value);
    if (!texts.length) return { error: t('away.needTargets') };
    const found = await resolveDestinations(msg, texts, { acceptsEmail, type });
    if (!found) return null; // the error (or the choice) was already replied
    const items = found.map(compact);
    return remove ? list.filter(e => !items.some(i => sameEntry(i, e))) : [...list, ...items.filter(i => !list.some(e => sameEntry(i, e)))];
}

const everyText = (every) => (Number(every) > 0 ? t('away.everyN', { time: durationText(Number(every)) }) : t('away.everyOnce'));
function durationText(ms) {
    const minutes = Math.round(ms / 60_000);
    if (minutes % 1440 === 0) return `${minutes / 1440}d`;
    if (minutes % 60 === 0) return `${minutes / 60}h`;
    return minutes > 60 ? `${Math.floor(minutes / 60)}h${minutes % 60}m` : `${minutes}min`;
}
const dayNames = (days) => days.map(d => t(`when.day${d}`)).join(', ');
const repeatText = (r) => (r.from === r.to ? t('away.repeatAllDay', { days: dayNames(r.days) })
    : t('away.repeatText', { days: dayNames(r.days), from: away.hhmm(r.from), to: away.hhmm(r.to) }));

/** The status of the current period (or "none") */
async function status(period, now = Date.now()) {
    if (!period) return t('away.none');
    const { config } = period;
    const s = away.stateAt(period, now);
    const head = s.state === 'scheduled' ? t('away.statusScheduled', { from: fmtWhen(period.start_at, now), to: period.end_at ? fmtWhen(period.end_at, now) : t('away.noEnd') })
        : s.state === 'off' ? t('away.statusWaiting', { next: s.next ? fmtWhen(s.next, now) : '?' })
            : t('away.statusOn', { until: s.until ? `${fmtWhen(s.until, now)} (${away.render('{return}', { until: s.until, now })})` : t('away.noEnd') });
    const sum = await away.totals(period.id, 0) ?? {};
    const lines = [
        head,
        `💬 "${period.text}"`,
        config.repeat ? `🔁 ${repeatText(config.repeat)}` : null,
        `⏱️ ${everyText(config.every)}`,
        config.skip.length ? `🚫 ${t('away.skipList', { list: config.skip.map(label).join(', ') })}` : null,
        `👥 ${config.groups.length ? t('away.groupsList', { list: config.groups.map(label).join(', ') }) : t('away.groupsAll')}`,
        config.contactsOnly ? `📇 ${t('away.contactsOnly')}` : null,
        config.forward.length ? `↪️ ${t('away.forwardList', { list: config.forward.map(label).join(', '), only: config.forwardOnly.join(', ') })}${config.forwardReply === false ? ` · ${t('away.noForwardReply')}` : ''}` : null,
        `📬 ${config.digest === 'off' ? t('away.digestOff') : t(config.digest === 'end' ? 'away.digestEnd' : 'away.digestDailyAt', { hour: require('../settings').getSetting('away.digestHour'), to: away.digestTo(config) || '—' })}`,
        away.urgentWord(config) ? `🚨 ${t('away.urgentIs', { word: away.urgentWord(config) })}` : null,
        config.about ? `📝 ${t('away.aboutIs', { text: config.about })}` : null,
        config.header ? t('away.headerIs', { header: config.header }) : null,
        sum.total ? `📊 ${t('away.soFar', { total: sum.total, chats: sum.chats, replied: sum.replied ?? 0, forwarded: sum.forwarded ?? 0, urgent: sum.urgent ?? 0 })}` : null,
        t('away.statusTip')
    ];
    return lines.filter(Boolean).join('\n');
}

const MARK = { replied: '🤖', urgent: '🚨', silenced: '⏭️', skipped: '·' };

async function inboxText(period, value) {
    if (!period) return t('away.noPeriod');
    const chats = await away.inbox(period.id);
    if (!chats.length) return t('away.inboxEmpty');
    const n = Number(String(value ?? '').trim());
    if (n) {
        const c = chats[n - 1];
        if (!c) return t('away.inboxBadNo', { n: chats.length });
        const time = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
        return [`${c.group ? '👥' : '💬'} *${c.name ?? c.chat.split('@')[0]}* · ${away.msgs(c.total)}`,
            ...c.messages.slice(0, 20).reverse().map(m => `${MARK[m.action] ?? '·'}${m.forwarded ? '↪️' : ''} ${time(m.at)} ${c.group ? `${m.sender ?? '?'}: ` : ''}${String(m.text || `[${m.type}]`).slice(0, 160)}`),
            ...(c.total > 20 ? [t('away.inboxOlder', { n: c.total - 20 })] : [])].join('\n');
    }
    return [t('away.inboxTitle', { n: chats.length }),
        ...chats.slice(0, 30).map((c, i) => `${i + 1}. ${c.urgent ? '🚨' : c.group ? (c.mentions ? '📣' : '👥') : '💬'} ${c.name ?? c.chat.split('@')[0]} · ${c.group && !c.mentions ? away.noMentionN(c.total) : c.group ? away.mentionsN(c.mentions) : away.msgs(c.total)}${c.messages[0]?.text ? ` — "${String(c.messages[0].text).slice(0, 60)}"` : ''}`),
        t('away.inboxTip')].join('\n');
}

async function historyText() {
    const rows = (await away.history(15)).filter(p => p.ended_at);
    if (!rows.length) return t('away.historyEmpty');
    const day = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Sao_Paulo' });
    return [t('away.historyTitle'), ...rows.map((p, i) => `${i + 1}. ${day(p.start_at)} → ${day(p.ended_at)} · ${t('away.historyLine', { total: p.total, replied: p.replied, forwarded: p.forwarded, urgent: p.urgent })}`)].join('\n');
}

async function testText(msg, period, value) {
    if (!period) return t('away.noPeriod');
    const [text] = targetTexts(value);
    if (!text) return t('away.needTargets');
    const [d] = await resolveDestinations(msg, [text], {}) ?? [];
    if (!d) return null;
    const phone = String(d.id ?? '').split('@')[0];
    const m = { chatId: d.id, chatName: d.name, isGroup: Boolean(d.group), mentioned: true, senderJid: d.id, senderNumber: d.group ? '' : phone,
        sender: d.group ? d.id : phone, body: '', isContact: true };
    const now = Date.now();
    const s = away.stateAt(period, now);
    const decision = await away.decide(period, m, now);
    const name = d.name ?? phone;
    const lines = [];
    if (s.state !== 'on') lines.push(t(s.state === 'scheduled' ? 'away.testScheduled' : 'away.testOff', { when: fmtWhen(s.state === 'scheduled' ? period.start_at : s.next ?? now, now) }));
    if (decision.action === 'replied' || decision.action === 'urgent') {
        lines.push(t('away.testWould', { name }), '', away.withHeader(period.config, away.render(period.text, { name, until: s.until ?? period.end_at, now })));
    } else if (decision.action === 'silenced') {
        lines.push(t('away.testSilenced', { name, next: decision.reason === 'once' ? t('away.never') : fmtWhen(decision.since + Number(period.config.every), now) }));
    } else {
        lines.push(t('away.testSkipped', { name, why: t(`away.reason.${decision.reason}`) }));
    }
    return lines.join('\n');
}

/** Applies the options to a period; gives the reply lines, or null when one already replied (an error, a choice) */
async function applyOptions(msg, period, options) {
    const done = [];
    let p = period;
    const config = () => p.config;
    const save = async (patch) => { p = await away.change(p, { config: patch }); };
    for (const { name, value } of options) {
        if (['inbox', 'test', 'history', 'off'].includes(name)) continue;
        if (!p) return { error: t('away.noPeriod') };
        if (name === 'edit') {
            if (!value) return { error: t('away.needText') };
            p = await away.change(p, { text: value });
            done.push(t('away.edited'));
        } else if (name === 'every') {
            const ms = /^(once|1x|uma|um)$/i.test(value) ? 0 : readDuration(value);
            if (ms === null) return { error: t('away.badEvery', { value }) };
            await save({ every: ms });
            done.push(`⏱️ ${everyText(ms)}`);
        } else if (name === 'skip' || name === 'groups' || name === 'forward') {
            const key = name;
            const list = await listOption(msg, config()[key], value, { acceptsEmail: name === 'forward', type: name === 'groups' ? 'group' : undefined });
            if (list === null) return null;
            if (list.error) return list;
            await save({ [key]: list });
            done.push(t(`away.saved.${name}`, { list: list.length ? list.map(label).join(', ') : t('away.nobody') }));
        } else if (name === 'contacts' || name === 'forward-reply') {
            if (!ON.test(value) && !OFF.test(value)) return { error: t('away.onOff', { option: `-${name}` }) };
            const on = ON.test(value);
            await save(name === 'contacts' ? { contactsOnly: on } : { forwardReply: on });
            done.push(t(`away.saved.${name}`, { state: t(on ? 'away.on' : 'away.off') }));
        } else if (name === 'forward-only') {
            const list = value.toLowerCase().split(/[\s,]+/).filter(Boolean);
            if (!list.length || list.some(k => !['all', 'urgent', ...away.KINDS].includes(k))) return { error: t('away.badForwardOnly', { value }) };
            await save({ forwardOnly: list });
            done.push(t('away.saved.forwardOnly', { list: list.join(', ') }));
        } else if (name === 'digest') {
            const mode = value.toLowerCase().split(/\s+/)[0];
            if (mode === 'now') {
                const r = await away.sendDigest(p, { since: p.start_at, force: true });
                done.push(r.ok ? t('away.digestSent', { to: away.digestTo(p.config) }) : t('away.noSmtp'));
            } else if (['daily', 'end', 'off'].includes(mode)) {
                await save({ digest: mode });
                done.push(`📬 ${mode === 'off' ? t('away.digestOff') : t(mode === 'end' ? 'away.digestEnd' : 'away.digestDailyAt', { hour: require('../settings').getSetting('away.digestHour'), to: away.digestTo(p.config) || '—' })}`);
            } else {
                return { error: t('away.badDigest', { value }) };
            }
        } else if (name === 'digest-to') {
            const to = OFF.test(value) ? '' : value.trim();
            if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { error: t('away.badEmail', { value }) };
            await save({ digestTo: to });
            done.push(t('away.saved.digestTo', { to: to || away.digestTo({}) || '—' }));
        } else if (name === 'urgent') {
            const word = OFF.test(value) ? 'off' : value.trim().split(/\s+/)[0];
            if (!word) return { error: t('away.needText') };
            await save({ urgent: word });
            done.push(word === 'off' ? t('away.urgentNone') : `🚨 ${t('away.urgentIs', { word: word.toUpperCase() })}`);
        } else if (name === 'about') {
            const text = OFF.test(value) ? '' : value;
            await save({ about: text });
            done.push(text ? `📝 ${t('away.aboutIs', { text })}` : t('away.aboutNone'));
        } else if (name === 'header') {
            const header = OFF.test(value) ? '' : ON.test(value) || !value ? t('away.headerDefault') : value.slice(0, 200);
            await save({ header });
            done.push(header ? t('away.headerIs', { header }) : t('away.headerNone'));
        } else if (name === 'repeat') {
            if (OFF.test(value)) {
                await save({ repeat: null });
                done.push(t('away.repeatNone'));
                continue;
            }
            const words = value.split(/\s+/);
            const repeat = away.readRepeat(words);
            if (!repeat) return { error: t('away.badRepeat', { value }) };
            if (!away.repeatFits(repeat, Math.max(p.start_at, Date.now()), p.end_at)) return { error: t('away.repeatOutside') };
            await save({ repeat });
            done.push(`🔁 ${repeatText(repeat)}`);
        }
    }
    return { done, period: p };
}

async function cmdAway({ msg, args, senderNumber }) {
    await require('../db').dbReady;
    const { lead, options } = splitOptions(args);
    const names = options.map(o => o.name);
    let period = await away.current();
    const reply = (text) => msg.reply(text);

    if (names.includes('off')) {
        if (!period) return reply(t('away.none'));
        await away.stop(period);
        return reply(t('away.stopped'));
    }
    if (names.includes('history')) return reply(await historyText());
    if (names.includes('inbox')) return reply(await inboxText(period ?? (await away.history(1))[0] ?? null, options.find(o => o.name === 'inbox').value));
    if (names.includes('test')) {
        const text = await testText(msg, period, options.find(o => o.name === 'test').value);
        return text ? reply(text) : null;
    }

    // -repeat with a text: a new period that starts now with the repetition
    const repeatOption = options.find(o => o.name === 'repeat' && !OFF.test(o.value));
    let created = null;
    if (repeatOption && !lead) {
        const words = repeatOption.value.split(/\s+/);
        const repeat = away.readRepeat(words);
        if (!repeat) return reply(`${t('away.badRepeat', { value: repeatOption.value })}\n\n${commandUsage('/away')}`);
        const text = repeatOption.value.split(/\s+/).slice(3).join(' ').trim();
        if (text || !period) {
            created = await away.create({ text: text || t('away.defaultText'), config: { repeat }, by: senderNumber ?? null });
            period = created;
            options.splice(options.indexOf(repeatOption), 1);
        }
    }
    if (lead) {
        const r = readPeriod(lead);
        if (r.error) return reply(`${r.error}\n\n${commandUsage('/away')}`);
        created = await away.create({ start: r.start, end: r.end, text: r.text || t('away.defaultText'), by: senderNumber ?? null });
        period = created;
    }

    if (!options.length) return reply(created ? `${t('away.created')}\n\n${await status(created)}` : await status(period));
    const result = await applyOptions(msg, period, options);
    if (result === null) return null;
    if (result.error) return reply(result.error);
    return reply([created ? t('away.created') : null, ...result.done, '', await status(result.period)].filter(x => x !== null).join('\n'));
}

module.exports = { cmdAway, readPeriod, splitOptions };

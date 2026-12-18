/*
 * The web's 🏖️ Away (the page is src/web/public/away.js): the /away period (status, the form), the inbox with every
 * message that arrived in it, the history, and the actions (save, end, a test digest, mark as seen, summarize).
 */
const away = require('../away');
const { getSetting } = require('../settings');

class AwayError extends Error {}

const MINUTE = 60_000;

function serialize(period, now = Date.now()) {
    if (!period) return null;
    const s = away.stateAt(period, now);
    const { config } = period;
    return {
        id: period.id, start: period.start_at, end: period.end_at, text: period.text, endedAt: period.ended_at ?? null,
        state: period.ended_at ? 'over' : s.state, until: s.until ?? null, next: s.next ?? null,
        preview: away.withHeader(config, away.render(period.text, { name: 'Ana', until: s.until ?? period.end_at, now })),
        config: {
            ...config, every: Math.round((Number(config.every) || 0) / MINUTE),
            repeat: config.repeat ? { days: config.repeat.days, from: away.hhmm(config.repeat.from), to: away.hhmm(config.repeat.to) } : null,
            digestToShown: away.digestTo(config), urgentShown: away.urgentWord(config)
        }
    };
}

async function overview() {
    const now = Date.now();
    const current = await away.current();
    const history = (await away.history(30)).filter(p => p.ended_at || p.id !== current?.id);
    const totals = current ? await away.totals(current.id, 0) : null;
    return {
        current: serialize(current, now),
        totals: totals ? { total: totals.total ?? 0, chats: totals.chats ?? 0, mentions: totals.mentions ?? 0, urgent: totals.urgent ?? 0,
            replied: totals.replied ?? 0, forwarded: totals.forwarded ?? 0 } : null,
        history: history.map(p => ({ id: p.id, start: p.start_at, end: p.end_at, endedAt: p.ended_at, text: p.text,
            total: p.total, replied: p.replied, forwarded: p.forwarded, urgent: p.urgent })),
        defaults: { every: getSetting('away.everyMinutes'), digest: getSetting('away.digest'), digestHour: getSetting('away.digestHour'),
            urgent: away.urgentWord({}), text: require('../i18n').t('away.defaultText'),
            header: require('../i18n').t('away.headerDefault') },
        smtp: require('../email').smtpForSend() && Boolean(away.digestTo(current?.config ?? {})),
        ai: Boolean(require('../openaiChat').keyOpenAi())
    };
}

/** The inbox of a period (the current one, else the last): grouped by conversation */
async function inbox({ period, kind = '', q = '', chat = '' } = {}) {
    const id = Number(period) || (await away.current())?.id || (await away.history(1))[0]?.id;
    if (!id) return { period: null, chats: [] };
    return { period: id, chats: await away.inbox(id, { kind, q: String(q).slice(0, 100), chat }) };
}

const asList = (value) => (Array.isArray(value) ? value : []).slice(0, 200).map(v => (v?.email
    ? { email: String(v.email), name: String(v.name ?? v.email) }
    : { id: String(v?.id ?? ''), name: String(v?.name ?? v?.id ?? ''), group: Boolean(v?.group) })).filter(v => v.email || /@(c\.us|g\.us|lid)$/.test(v.id));

/** The form → { start, end, text, config }; throws AwayError with what is wrong */
function readForm(body, now = Date.now()) {
    const text = String(body.text ?? '').trim();
    if (!text) throw new AwayError('text');
    const start = Number(body.start) || null;
    const end = Number(body.end) || null;
    if (end && end <= now) throw new AwayError('endPast');
    if (start && end && end <= start) throw new AwayError('order');
    const every = Number(body.every);
    if (!Number.isFinite(every) || every < 0 || every > 43200) throw new AwayError('every');
    const forwardOnly = (Array.isArray(body.forwardOnly) ? body.forwardOnly : String(body.forwardOnly ?? '').split(','))
        .map(s => String(s).trim()).filter(Boolean);
    if (!forwardOnly.length || forwardOnly.some(k => !['all', 'urgent', ...away.KINDS].includes(k))) throw new AwayError('forwardOnly');
    const digest = String(body.digest ?? 'daily');
    if (!['daily', 'end', 'off'].includes(digest)) throw new AwayError('digest');
    const digestTo = String(body.digestTo ?? '').trim();
    if (digestTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(digestTo)) throw new AwayError('email');
    let repeat = null;
    if (body.repeat && Array.isArray(body.repeat.days) && body.repeat.days.length) {
        const days = [...new Set(body.repeat.days.map(Number).filter(d => d >= 0 && d <= 6))].sort();
        const from = away.minutesOf(body.repeat.from);
        const to = away.minutesOf(body.repeat.to);
        // from = to: the whole day (00:00 → 00:00 of the next one)
        if (!days.length || from === null || to === null) throw new AwayError('repeat');
        repeat = { days, from, to };
        if (!away.repeatFits(repeat, Math.max(start ?? now, now), end)) throw new AwayError('repeatOutside');
    }
    return {
        start, end, text,
        config: {
            every: every * MINUTE, skip: asList(body.skip), groups: asList(body.groups).filter(g => g.group), contactsOnly: Boolean(body.contactsOnly),
            forward: asList(body.forward), forwardOnly, forwardReply: body.forwardReply !== false, digest, digestTo,
            urgent: String(body.urgent ?? '').trim().split(/\s+/)[0] ?? '', about: String(body.about ?? '').trim(), repeat,
            header: String(body.header ?? '').trim().slice(0, 200)
        }
    };
}

async function manageAway(op, body) {
    if (op === 'save') {
        const form = readForm(body);
        const current = await away.current();
        if (current && body.id && Number(body.id) === current.id) {
            await away.change(current, { start: form.start, end: form.end, text: form.text, config: form.config });
            return { ok: true, id: current.id };
        }
        const period = await away.create({ ...form, by: 'web' });
        return { ok: true, id: period.id };
    }
    const current = await away.current();
    if (op === 'stop') {
        if (body.confirm !== true) throw new AwayError('confirm');
        if (!current) throw new AwayError('none');
        await away.stop(current);
        return { ok: true };
    }
    if (op === 'digest') {
        const period = current ?? (Number(body.period) ? await away.periodById(Number(body.period)) : null);
        if (!period) throw new AwayError('none');
        const r = await away.sendDigest(period, { since: period.start_at, force: true });
        if (!r.ok) throw new AwayError('smtp');
        return { ok: true, to: away.digestTo(period.config) };
    }
    if (op === 'seen') {
        const id = Number(body.period) || current?.id;
        if (!id) throw new AwayError('none');
        return { ok: true, n: await away.markSeen(id, body.chat ? String(body.chat) : null) };
    }
    if (op === 'summarize') {
        const id = Number(body.period) || current?.id;
        if (!id || !body.chat) throw new AwayError('none');
        const summary = await away.summarize(id, String(body.chat));
        if (!summary) throw new AwayError('ai');
        return { ok: true, summary };
    }
    throw new AwayError('op');
}

module.exports = { AwayError, inbox, manageAway, overview, readForm };

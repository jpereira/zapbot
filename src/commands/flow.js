/*
 * /flow: the automatic service from WhatsApp (src/flows): the list, on/off, a test in your private chat, the numbers,
 * the queue of a human, closing and resetting a contact, the direct contacts. Making the flows is in the web (Flows).
 */

const { client } = require('../client');
const { t } = require('../i18n');
const store = require('../flows/store');
const { dbAll } = require('../db');

const fmtMs = (ms) => (ms == null ? '—' : ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3600_000 ? `${Math.round(ms / 60_000)} min` : `${(ms / 3600_000).toFixed(1)} h`);
const since = (at) => fmtMs(Date.now() - at);

function triggerText(def) {
    const tr = def.trigger;
    const parts = [];
    if (tr.any) parts.push(t('flows.cmd.trigger.any'));
    if (tr.first) parts.push(t('flows.cmd.trigger.first'));
    if (tr.keywords.length) parts.push(tr.keywords.slice(0, 4).map(k => `"${k}"`).join(', '));
    if (tr.regex) parts.push(tr.regex);
    if (tr.media.length) parts.push(tr.media.join('/'));
    return parts.join(' · ') || t('flows.cmd.trigger.none');
}

async function list(msg) {
    const { normalize } = require('../flows/engine');
    const { flowCounters } = require('../flows/stats');
    const flows = await store.listFlows();
    if (!flows.length) return msg.reply(t('flows.cmd.empty'));
    const lines = [];
    for (const f of flows) {
        const def = normalize(f.definition);
        const c = await flowCounters(f.id);
        lines.push(t('flows.cmd.line', {
            on: f.enabled ? '🟢' : '⚪', id: f.id, name: f.name, mode: def.mode === 'rule' ? t('flows.cmd.rule') : '',
            trigger: triggerText(def), today: c.today, active: c.active, human: c.human
        }));
    }
    return msg.reply(`${t('flows.cmd.title')}\n\n${lines.join('\n\n')}\n\n${t('flows.cmd.webHint')}`);
}

async function target(msg, text) {
    const flow = await store.findFlow(text);
    if (!flow) await msg.reply(text ? t('flows.cmd.notFound', { name: text }) : t('flows.cmd.which'));
    return flow;
}

// The chat of a contact: a mention, +number, or the name of an open conversation
async function contactChat(msg, text) {
    if (msg.mentionedIds?.length) return String(msg.mentionedIds[0]?._serialized ?? msg.mentionedIds[0]);
    const digits = text.replace(/\D/g, '');
    if (digits.length >= 10) {
        const open = await dbAll('SELECT chat_id FROM flow_sessions WHERE chat_id LIKE ? ORDER BY id DESC LIMIT 1', [`${digits}@%`]);
        return open[0]?.chat_id ?? `${digits}@c.us`;
    }
    const name = text.replace(/^\/|\/$/g, '').trim();
    if (!name) return null;
    const byName = await dbAll("SELECT chat_id FROM flow_sessions WHERE lower(sender_name) LIKE lower(?) ORDER BY id DESC LIMIT 1", [`%${name}%`]);
    return byName[0]?.chat_id ?? null;
}

async function close(msg, text, { reset = false } = {}) {
    const chatId = await contactChat(msg, text);
    if (!chatId) return msg.reply(t('flows.cmd.whichContact'));
    let closed = 0;
    const session = await store.sessionOf(chatId);
    if (session) {
        session.status = 'ended';
        await store.saveSession(session);
        await store.logEvent({ flowId: session.flow_id, sessionId: session.id, chatId, kind: 'closed', value: 'you' });
        closed++;
    }
    for (const b of await store.bridgesOf(chatId)) {
        await store.updateBridge(b.id, { closed_at: Date.now() });
        closed++;
    }
    if (reset) await store.optOut(chatId, false);
    return msg.reply(t(reset ? 'flows.cmd.reset' : (closed ? 'flows.cmd.closed' : 'flows.cmd.nothingOpen'), { chat: chatId.split('@')[0] }));
}

async function queue(msg) {
    const humans = await dbAll("SELECT s.*, f.name AS flow FROM flow_sessions s LEFT JOIN flows f ON f.id = s.flow_id WHERE s.status = 'human' AND s.test = 0 ORDER BY s.updated_at");
    const bridges = await store.openBridges();
    if (!humans.length && !bridges.length) return msg.reply(t('flows.cmd.queueEmpty'));
    const lines = humans.map(s => {
        const b = bridges.find(x => x.session_id === s.id);
        return t('flows.cmd.queueLine', {
            name: s.sender_name || s.chat_id.split('@')[0], number: s.chat_id.split('@')[0], flow: s.flow ?? '?', since: since(s.updated_at),
            who: b?.assigned_name ? t('flows.cmd.takenBy', { agent: b.assigned_name }) : (b ? t('flows.cmd.waitingAgent') : '')
        });
    });
    for (const b of bridges.filter(x => !humans.some(s => s.id === x.session_id))) {
        lines.push(t('flows.cmd.bridgeLine', { name: b.customer_name || b.chat_id.split('@')[0], mode: b.mode === 'bridge' ? '🔁' : '👁️', since: since(b.opened_at) }));
    }
    return msg.reply(`${t('flows.cmd.queueTitle')}\n\n${lines.join('\n')}`);
}

async function stats(msg, flow, days) {
    const { flowStats } = require('../flows/stats');
    const s = await flowStats(flow, days);
    const tt = s.totals;
    const pct = (n) => (tt.started ? `${Math.round(n / tt.started * 100)}%` : '—');
    const lines = [
        t('flows.cmd.stats.title', { name: flow.name, days }),
        '',
        t('flows.cmd.stats.totals', { started: tt.started, ended: tt.ended, endedPct: pct(tt.ended), expired: tt.expired, exited: tt.exited, human: tt.human, active: tt.active }),
        t('flows.cmd.stats.duration', { avg: fmtMs(tt.avgDurationMs), leads: tt.leads })
    ];
    if (s.ratings.total) lines.push(t('flows.cmd.stats.rating', { avg: s.ratings.avg, n: s.ratings.total }));
    for (const o of s.options) lines.push('', `📋 *${o.name}*`, ...o.options.slice(0, 6).map(x => `• ${x.label}: ${x.n}`));
    const drops = s.funnel.filter(n => n.reached).map(n => `• ${n.name}: ${n.reached}${n.invalid ? ` (⚠️ ${n.invalid})` : ''}`);
    if (drops.length) lines.push('', t('flows.cmd.stats.funnel'), ...drops);
    for (const a of s.agents.filter(x => x.name !== '—')) lines.push(t('flows.cmd.stats.agent', { name: a.name, n: a.count, first: fmtMs(a.firstReplyMs) }));
    return msg.reply(lines.join('\n'));
}

const DIRECT_OP = /(^|\s)([+-])d(?:irect)?(?=\s|$)/i;

// "+5521999990000 (Maria)": the contact's name, if known
async function directName(number) {
    const { contactName } = require('../contacts');
    const contact = await client.getContactById(`${number}@c.us`).catch(() => null);
    const name = contactName(contact);
    return name ? `+${number} (${name})` : `+${number}`;
}

/*
 * +direct <who...>: the flows never answer them (setting flows.direct); -direct <who...> undoes it; alone or
 * "list", the list. who: /Name/, @mention or +number, several at once.
 */
async function direct(msg, rest, off) {
    const D = require('../flows/direct');
    if (!rest || /^list$/i.test(rest)) {
        const list = D.entries();
        return msg.reply(list.length ? t('flows.direct.list', { list: (await Promise.all(list.map(directName))).map(x => `• ${x}`).join('\n') }) : t('flows.direct.none'));
    }
    const items = await require('./set').peopleItems(msg, 'flows.direct', rest);
    if (items === null) return;
    const lines = [];
    for (const item of items.split(',').filter(Boolean)) {
        const r = off ? await D.remove(item) : await D.add(item);
        const who = r.entry ? await directName(r.entry) : item;
        lines.push(!r.ok ? t(r.error === 'bad' ? 'flows.direct.bad' : 'flows.direct.missing', { v: item, who })
            : t(off ? 'flows.direct.removed' : r.already ? 'flows.direct.already' : 'flows.direct.added', { who }));
    }
    return msg.reply(lines.join('\n'));
}

async function cmdFlow({ msg, opts, args }) {
    // before the parser, which would split /Maria Silva/ in words
    const directOp = String(args ?? '').match(DIRECT_OP);
    if (directOp) return direct(msg, String(args).replace(DIRECT_OP, ' ').trim(), directOp[2] === '-');
    const o = opts.opt;
    const text = opts.argv.join(' ').trim();
    if (o.queue) return queue(msg);
    if (o.close) return close(msg, text);
    if (o.reset) return close(msg, text, { reset: true });
    if (o.on || o.off) {
        const flow = await target(msg, text);
        if (!flow) return;
        const r = await store.updateFlow(flow.id, { enabled: Boolean(o.on) });
        const others = r.turnedOff.length ? `\n${t('flows.cmd.othersOff', { names: r.turnedOff.map(x => `"${x}"`).join(', ') })}` : '';
        return msg.reply(t(o.on ? 'flows.cmd.turnedOn' : 'flows.cmd.turnedOff', { name: flow.name }) + others);
    }
    if (o.test) {
        const flow = await target(msg, text);
        if (!flow) return;
        // the owner tests in their own private chat; an admin in theirs with the bot (never in the owner's, nor in a group)
        const chatId = msg.fromMe ? client.info.wid._serialized : msg.from;
        if (!msg.fromMe && chatId.endsWith('@g.us')) return msg.reply(t('flows.cmd.testPrivate'));
        await msg.reply(t('flows.cmd.testing', { name: flow.name }));
        return require('../flows/engine').startTest(flow, chatId, msg.fromMe ? null : (msg._data?.notifyName || null));
    }
    if (o.stats) {
        const m = text.match(/^(.*?)(?:\s+(\d{1,3}))?$/);
        const flow = await target(msg, m[1].trim());
        if (!flow) return;
        return stats(msg, flow, Math.min(365, Math.max(1, Number(m[2]) || 7)));
    }
    return list(msg);
}

module.exports = { cmdFlow };

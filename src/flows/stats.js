/*
 * The statistics of a flow (the tests of /flow -test and the simulator never count): the conversations, by day and by
 * hour, the funnel by node (where people give up), the options chosen, the invalid answers by node, the ratings, the A/B
 * variants, the agents of the bridges (who took, how fast, how long) and the leads.
 */

const { dbAll, dbGet } = require('../db');
const { partsInBrasilia } = require('../util/when');
const { normalize } = require('./engine');

const DAY = 86_400_000;
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

async function flowStats(flow, days = 7, now = Date.now()) {
    const since = now - days * DAY;
    const def = normalize(flow.definition);
    const nodeName = Object.fromEntries(def.nodes.map(n => [n.id, n.name || n.id]));
    const sessions = await dbAll('SELECT id, status, started_at, ended_at FROM flow_sessions WHERE flow_id = ? AND test = 0 AND started_at >= ?', [flow.id, since]);
    const events = await dbAll('SELECT session_id, node_id, kind, value FROM flow_events WHERE flow_id = ? AND test = 0 AND at >= ?', [flow.id, since]);

    const count = (status) => sessions.filter(s => s.status === status).length;
    const humanSessions = new Set(events.filter(e => e.kind === 'human').map(e => e.session_id));
    const ended = sessions.filter(s => s.status === 'ended' && s.ended_at);

    const byDay = new Map();
    const byHour = Array(24).fill(0);
    for (const s of sessions) {
        const p = partsInBrasilia(s.started_at);
        const key = `${p.year}-${String(p.mes).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
        byDay.set(key, (byDay.get(key) ?? 0) + 1);
        byHour[p.h]++;
    }

    // the funnel: how many conversations reached each node (each one counted once)
    const reached = new Map();
    const options = new Map();
    const invalid = new Map();
    const ratings = [0, 0, 0, 0, 0];
    const variants = new Map();
    for (const e of events) {
        if (e.kind === 'enter' && e.session_id) {
            if (!reached.has(e.node_id)) reached.set(e.node_id, new Set());
            reached.get(e.node_id).add(e.session_id);
        } else if (e.kind === 'choose') {
            if (!options.has(e.node_id)) options.set(e.node_id, new Map());
            const m = options.get(e.node_id);
            m.set(e.value, (m.get(e.value) ?? 0) + 1);
        } else if (e.kind === 'invalid') {
            invalid.set(e.node_id, (invalid.get(e.node_id) ?? 0) + 1);
        } else if (e.kind === 'rating') {
            const n = Number(e.value);
            if (n >= 1 && n <= 5) ratings[n - 1]++;
        } else if (e.kind === 'variant' && e.session_id) {
            if (!variants.has(e.node_id)) variants.set(e.node_id, new Map());
            const m = variants.get(e.node_id);
            if (!m.has(e.value)) m.set(e.value, new Set());
            m.get(e.value).add(e.session_id);
        }
    }
    const endedIds = new Set(ended.map(s => s.id));
    const totalRatings = ratings.reduce((a, b) => a + b, 0);

    const bridges = await dbAll('SELECT assigned_name, opened_at, first_reply_at, closed_at FROM flow_bridges WHERE flow_id = ? AND opened_at >= ?', [flow.id, since]);
    const agents = new Map();
    for (const b of bridges) {
        const who = b.assigned_name || '—';
        if (!agents.has(who)) agents.set(who, { name: who, count: 0, firstReply: [], resolution: [] });
        const a = agents.get(who);
        a.count++;
        if (b.first_reply_at) a.firstReply.push(b.first_reply_at - b.opened_at);
        if (b.closed_at) a.resolution.push(b.closed_at - b.opened_at);
    }

    return {
        days,
        totals: {
            started: sessions.length,
            ended: count('ended'),
            expired: count('expired'),
            exited: count('exited'),
            active: count('active'),
            human: humanSessions.size,
            withHuman: count('human'),
            avgDurationMs: avg(ended.map(s => s.ended_at - s.started_at)),
            leads: (await dbGet('SELECT COUNT(*) AS n FROM flow_leads WHERE flow_id = ? AND at >= ?', [flow.id, since])).n,
            rules: events.filter(e => e.kind === 'rule').length
        },
        byDay: [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, n]) => ({ day, n })),
        byHour,
        funnel: def.nodes.map(n => ({ id: n.id, name: nodeName[n.id], kind: n.kind, reached: reached.get(n.id)?.size ?? 0, invalid: invalid.get(n.id) ?? 0 })),
        options: [...options].map(([id, m]) => ({ id, name: nodeName[id] ?? id, options: [...m].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n) })),
        ratings: { counts: ratings, total: totalRatings, avg: totalRatings ? Math.round(ratings.reduce((s, n, i) => s + n * (i + 1), 0) / totalRatings * 10) / 10 : null },
        variants: [...variants].map(([id, m]) => ({
            id, name: nodeName[id] ?? id,
            variants: [...m].map(([v, set]) => ({ variant: Number(v), shown: set.size, ended: [...set].filter(x => endedIds.has(x)).length })).sort((a, b) => a.variant - b.variant)
        })),
        agents: [...agents.values()].map(a => ({ name: a.name, count: a.count, firstReplyMs: avg(a.firstReply), resolutionMs: avg(a.resolution) }))
    };
}

// The quick numbers of the list: today and open now
async function flowCounters(flowId, now = Date.now()) {
    const p = partsInBrasilia(now);
    const today = now - ((p.h * 60 + p.m) * 60 + p.s) * 1000;
    const r = await dbGet(`SELECT
        SUM(CASE WHEN started_at >= ? THEN 1 ELSE 0 END) AS today,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'human' THEN 1 ELSE 0 END) AS human,
        COUNT(*) AS total
        FROM flow_sessions WHERE flow_id = ? AND test = 0`, [today, flowId]);
    return { today: r.today ?? 0, active: r.active ?? 0, human: r.human ?? 0, total: r.total ?? 0 };
}

module.exports = { flowCounters, flowStats };

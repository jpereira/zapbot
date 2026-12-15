/*
 * Flows of the web: the list (with today's numbers and the queue of a human), a flow to edit, the statistics, the
 * conversations (with their steps), the leads (CSV), export and import (JSON), the media of the nodes, the
 * simulator, and what /api/manage does with them (section 'flow').
 */

const store = require('../flows/store');
const engine = require('../flows/engine');
const { flowCounters, flowStats } = require('../flows/stats');
const { templates } = require('../flows/templates');
const { dbAll } = require('../db');
const direct = require('../flows/direct');

const MAX_UPLOAD = 16 * 1024 * 1024; // what WhatsApp takes for a picture or a document in a message, roughly
const MIME_OK = /^(image\/(jpeg|png|webp|gif)|video\/mp4|audio\/(ogg|mpeg|mp4|aac)|application\/pdf|text\/plain|application\/(zip|vnd\.[\w.-]+|msword))$/;

class FlowError extends Error {}

function readUpload(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_UPLOAD) {
                reject(Object.assign(new Error('too big'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

async function addMedia(data, { name, mime }) {
    const type = String(mime ?? '').toLowerCase().split(';')[0].trim();
    if (!data?.length) return { ok: false, error: 'file: empty' };
    if (!MIME_OK.test(type)) return { ok: false, error: `file: this type is not sent by the flows (${type || '?'})` };
    return { ok: true, ...(await store.saveMedia({ name, mime: type, data })) };
}

async function listFlows() {
    const flows = [];
    for (const f of await store.listFlows()) {
        const def = engine.normalize(f.definition);
        flows.push({
            id: f.id, name: f.name, enabled: f.enabled, priority: f.priority, mode: def.mode, trigger: def.trigger,
            nodes: def.nodes.length, problems: engine.problems(f.definition), counters: await flowCounters(f.id), updatedAt: f.updatedAt
        });
    }
    const queue = await dbAll(`SELECT s.id, s.flow_id, f.name AS flow, s.chat_id, s.sender_name, s.updated_at, s.human_until,
        b.id AS bridge, b.mode, b.assigned_name FROM flow_sessions s LEFT JOIN flows f ON f.id = s.flow_id
        LEFT JOIN flow_bridges b ON b.session_id = s.id AND b.closed_at IS NULL
        WHERE s.status = 'human' AND s.test = 0 ORDER BY s.updated_at`);
    const bridges = (await store.openBridges()).filter(b => !queue.some(q => q.bridge === b.id))
        .map(b => ({ id: b.id, chat: b.chat_id, name: b.customer_name, mode: b.mode, since: b.opened_at, agents: b.agents.map(a => a.name || a.email || a.id) }));
    return {
        flows,
        queue: queue.map(q => ({ session: q.id, flowId: q.flow_id, flow: q.flow, chat: q.chat_id, name: q.sender_name, since: q.updated_at, until: q.human_until, bridge: q.bridge, mode: q.mode, agent: q.assigned_name })),
        bridges,
        templates: templates().map(t => ({ key: t.key, name: t.name, description: t.description })),
        media: await store.listMedia(),
        direct: await directList()
    };
}

// The direct contacts (flows.direct), with the name of each one in the address book
async function directList() {
    const { client } = require('../client');
    const { contactName } = require('../contacts');
    return Promise.all(direct.entries().map(async number => ({
        number, name: contactName(await client.getContactById(`${number}@c.us`).catch(() => null)) || null
    })));
}

async function flowItem(id) {
    const f = await store.getFlow(id);
    if (!f) return null;
    return { id: f.id, name: f.name, enabled: f.enabled, priority: f.priority, definition: engine.normalize(f.definition), problems: engine.problems(f.definition) };
}

async function sessions(flowId, status = null) {
    const rows = await store.sessionsOf(flowId, { status: status || null, limit: 100 });
    return rows.map(s => ({ id: s.id, chat: s.chat_id, name: s.sender_name, status: s.status, node: s.node_id, vars: Object.fromEntries(Object.entries(s.vars).filter(([k]) => !k.startsWith('_'))), started: s.started_at, updated: s.updated_at, ended: s.ended_at }));
}

async function sessionEvents(id) {
    const s = await store.getSession(Number(id));
    if (!s) return null;
    return { id: s.id, chat: s.chat_id, name: s.sender_name, status: s.status, vars: s.vars, events: await store.eventsOf(s.id) };
}

const csvCell = (v) => {
    const text = String(v ?? '');
    // a formula in a spreadsheet (=, +, -, @) goes as text
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

async function leadsCsv(flowId) {
    const leads = await store.leadsOf(flowId);
    const keys = [...new Set(leads.flatMap(l => Object.keys(l.data)))].sort();
    const head = ['date', 'name', 'number', 'chat', ...keys];
    const rows = leads.map(l => [new Date(l.at).toISOString(), l.name, l.number, l.chat_id, ...keys.map(k => l.data[k])]);
    return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

async function exportFlow(id) {
    const f = await store.getFlow(id);
    if (!f) return null;
    return { zapbotFlow: 1, name: f.name, priority: f.priority, definition: engine.normalize(f.definition) };
}

const nameOf = (v) => {
    const name = String(v ?? '').trim().slice(0, 60);
    if (!name) throw new FlowError('name: required');
    return name;
};

const idOf = async (body) => {
    const f = await store.getFlow(Number(body.id));
    if (!f) throw new FlowError('id: no such flow');
    return f;
};

// The definition that came from the page: only what the engine knows, at most 300 nodes
function cleanDefinition(def) {
    if (!def || typeof def !== 'object') throw new FlowError('definition: missing');
    const text = JSON.stringify(def);
    if (text.length > 1_000_000) throw new FlowError('definition: too big');
    const d = engine.normalize(def);
    if (d.nodes.length > 300) throw new FlowError('definition: at most 300 steps');
    const ids = new Set();
    for (const n of d.nodes) {
        if (!/^[\w-]{1,40}$/.test(String(n.id)) || ids.has(n.id)) throw new FlowError(`step: invalid or repeated id "${String(n.id).slice(0, 40)}"`);
        ids.add(n.id);
    }
    return { ...d, settings: { ...d.settings, exitText: String(def.settings?.exitText ?? '') } };
}

const OPS = {
    async add(body) {
        const model = body.template ? templates().find(t => t.key === body.template) : null;
        const definition = model ? model.definition : { mode: 'conversation', start: 'welcome', trigger: { keywords: [], where: 'private' }, nodes: [{ id: 'welcome', kind: 'message', name: 'Welcome', text: '👋', next: '', pos: { x: 40, y: 40 } }] };
        const f = await store.insertFlow({ name: nameOf(body.name || model?.name), enabled: false, priority: 100, definition });
        return { ok: true, id: f.id };
    },
    async save(body) {
        const f = await idOf(body);
        const definition = cleanDefinition(body.definition);
        const priority = Number.isInteger(Number(body.priority)) ? Math.max(0, Math.min(9999, Number(body.priority))) : f.priority;
        const r = await store.updateFlow(f.id, { name: body.name !== undefined ? nameOf(body.name) : f.name, priority, definition, enabled: body.enabled ?? f.enabled });
        return { ok: true, problems: engine.problems(definition), turnedOff: r.turnedOff };
    },
    async toggle(body) {
        const f = await idOf(body);
        const r = await store.updateFlow(f.id, { enabled: !f.enabled });
        return { ok: true, enabled: !f.enabled, turnedOff: r.turnedOff };
    },
    // the direct contacts: people (from the picker) or +numbers; a group is refused
    async directAdd(body) {
        const { resolveLidToPhone } = require('../contacts');
        const people = (Array.isArray(body.people) ? body.people : [body.people]).filter(Boolean);
        if (!people.length) throw new FlowError('pick someone');
        const added = [];
        for (const p of people) {
            const id = String(p?.id ?? p ?? '');
            if (id.endsWith('@g.us')) throw new FlowError('a group cannot be a direct contact');
            const phone = id.endsWith('@lid') ? await resolveLidToPhone(id).catch(() => null) : id;
            const r = await direct.add(String(phone ?? '').split('@')[0]);
            if (!r.ok) throw new FlowError(`not a phone: ${id}`);
            added.push(r.entry);
        }
        return { ok: true, added };
    },
    async directRemove(body) {
        await direct.remove(body.number);
        return { ok: true };
    },
    async delete(body) {
        const f = await idOf(body);
        await store.deleteFlow(f.id);
        return { ok: true };
    },
    async duplicate(body) {
        const f = await idOf(body);
        const copy = await store.insertFlow({ name: nameOf(body.name || `${f.name} (2)`), enabled: false, priority: f.priority, definition: f.definition });
        return { ok: true, id: copy.id };
    },
    async import(body) {
        let data = body.json;
        if (typeof data === 'string') {
            try {
                data = JSON.parse(data);
            } catch {
                throw new FlowError('file: not a JSON');
            }
        }
        if (!data || data.zapbotFlow !== 1) throw new FlowError('file: not a ZapBot flow (exported from Flows)');
        const f = await store.insertFlow({ name: nameOf(data.name), enabled: false, priority: Number(data.priority) || 100, definition: cleanDefinition(data.definition) });
        return { ok: true, id: f.id };
    },
    async simulate(body) {
        const definition = body.definition ? cleanDefinition(body.definition) : null;
        const key = `${String(body.key ?? 'web').slice(0, 40)}:${body.id ?? 'draft'}`;
        return { ok: true, ...(await engine.simulate({ flowId: body.id ? Number(body.id) : null, definition, key, text: String(body.text ?? '').slice(0, 2000), reset: body.reset === true })) };
    },
    async check(body) {
        return { ok: true, problems: engine.problems(cleanDefinition(body.definition)) };
    },
    // the queue: end a conversation with a human, or give it back to the bot
    async close(body) {
        const s = await store.getSession(Number(body.session));
        if (!s) throw new FlowError('session: not found');
        s.status = 'ended';
        await store.saveSession(s);
        for (const b of await store.bridgesOf(s.chat_id)) if (b.session_id === s.id) await store.updateBridge(b.id, { closed_at: Date.now() });
        await store.logEvent({ flowId: s.flow_id, sessionId: s.id, chatId: s.chat_id, kind: 'closed', value: 'web' });
        return { ok: true };
    },
    async closeBridge(body) {
        const b = await store.getBridge(Number(body.bridge));
        if (!b) throw new FlowError('bridge: not found');
        await store.updateBridge(b.id, { closed_at: Date.now() });
        return { ok: true };
    },
    async deleteMedia(body) {
        return { ok: await store.deleteMedia(String(body.media ?? '')) };
    }
};

async function manageFlow(op, body) {
    if (!Object.hasOwn(OPS, String(op))) return { ok: false, error: `unknown operation: ${op}` };
    try {
        return await OPS[op](body);
    } catch (err) {
        if (err instanceof FlowError) return { ok: false, error: err.message };
        throw err;
    }
}

module.exports = { MAX_UPLOAD, OPS, addMedia, exportFlow, flowItem, flowStats, leadsCsv, listFlows, manageFlow, readUpload, sessionEvents, sessions };

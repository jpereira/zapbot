/*
 * The automatic service (flows): what is kept in the database.
 *
 * flows            a flow: name, on/off, priority and its definition (JSON: trigger, nodes, settings; docs/flows.md)
 * flow_sessions    one conversation going through a flow: the node it waits at, the variables, the status
 *                  (active, human, ended, expired, exited), test (the /flow -test and the simulator never count)
 * flow_events      every step (start, enter, choose, invalid, answer, rating, human, forward, end...): the statistics
 * flow_leads       what a flow collected (the lead action), exported as CSV
 * flow_tags        the tags of a contact (the tag action; the conditions read them)
 * flow_bridges     a conversation mirrored to agents (bridge: their replies go back; readonly: only a copy)
 * flow_relays      each message the bridge sent to an agent → its bridge (a reply to it goes to the customer)
 * flow_polls       a menu sent as a WhatsApp poll → its session and node (the vote is the answer)
 * flow_optout      who asked to stop (flows.optOutWords): no flow starts for them again
 * flow_media       the files of the nodes (images, documents, audios), in cache/flows
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { CACHE_DIR } = require('../constants');
const { dbAll, dbGet, dbRun } = require('../db');

const FLOWS_DIR = path.join(CACHE_DIR, 'flows');

async function createTables() {
    await dbRun(`CREATE TABLE IF NOT EXISTS flows (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0,
        priority INTEGER NOT NULL DEFAULT 100,
        definition TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flow_id INTEGER NOT NULL,
        chat_id TEXT NOT NULL,
        sender_id TEXT,
        sender_name TEXT,
        node_id TEXT,
        vars TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'active',
        invalid INTEGER NOT NULL DEFAULT 0,
        test INTEGER NOT NULL DEFAULT 0,
        human_until INTEGER,
        started_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        ended_at INTEGER
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_flow_sessions_chat ON flow_sessions (chat_id, status)');
    await dbRun('CREATE INDEX IF NOT EXISTS idx_flow_sessions_flow ON flow_sessions (flow_id, started_at)');
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flow_id INTEGER NOT NULL,
        session_id INTEGER,
        chat_id TEXT,
        node_id TEXT,
        kind TEXT NOT NULL,
        value TEXT,
        test INTEGER NOT NULL DEFAULT 0,
        at INTEGER NOT NULL
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_flow_events_flow ON flow_events (flow_id, at)');
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flow_id INTEGER NOT NULL,
        session_id INTEGER,
        chat_id TEXT,
        name TEXT,
        number TEXT,
        data TEXT NOT NULL DEFAULT '{}',
        at INTEGER NOT NULL
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_tags (
        chat_id TEXT NOT NULL,
        tag TEXT NOT NULL,
        at INTEGER NOT NULL,
        PRIMARY KEY (chat_id, tag)
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_bridges (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER,
        flow_id INTEGER,
        chat_id TEXT NOT NULL,
        customer_name TEXT,
        agents TEXT NOT NULL DEFAULT '[]',
        mode TEXT NOT NULL DEFAULT 'bridge',
        assigned_to TEXT,
        assigned_name TEXT,
        opened_at INTEGER NOT NULL,
        assigned_at INTEGER,
        first_reply_at INTEGER,
        closed_at INTEGER
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_flow_bridges_chat ON flow_bridges (chat_id, closed_at)');
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_relays (
        sent_id TEXT PRIMARY KEY,
        bridge_id INTEGER NOT NULL,
        at INTEGER NOT NULL
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_polls (
        poll_id TEXT PRIMARY KEY,
        session_id INTEGER NOT NULL,
        node_id TEXT NOT NULL,
        at INTEGER NOT NULL
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_optout (
        chat_id TEXT PRIMARY KEY,
        at INTEGER NOT NULL
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS flow_media (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        at INTEGER NOT NULL
    )`);
}

/* the flows */

const parse = (text, fallback) => {
    try {
        return JSON.parse(text);
    } catch {
        return fallback;
    }
};

const rowFlow = (r) => (r ? { id: r.id, name: r.name, enabled: Boolean(r.enabled), priority: r.priority, definition: parse(r.definition, {}), createdAt: r.created_at, updatedAt: r.updated_at } : null);

async function listFlows() {
    return (await dbAll('SELECT * FROM flows ORDER BY priority, id')).map(rowFlow);
}

async function getFlow(id) {
    return rowFlow(await dbGet('SELECT * FROM flows WHERE id = ?', [Number(id)]));
}

async function findFlow(nameOrId) {
    const text = String(nameOrId ?? '').trim();
    if (/^#?\d+$/.test(text)) return getFlow(text.replace('#', ''));
    return rowFlow(await dbGet('SELECT * FROM flows WHERE lower(name) = lower(?) ORDER BY id LIMIT 1', [text]));
}

async function insertFlow({ name, enabled = false, priority = 100, definition }) {
    const now = Date.now();
    const r = await dbRun('INSERT INTO flows (name, enabled, priority, definition, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [name, enabled ? 1 : 0, priority, JSON.stringify(definition), now, now]);
    return getFlow(r.lastID);
}

/**
 * Only one flow is on at a time: turning one on turns the others off.
 * @returns {Promise<object|null>} the flow, with turnedOff: the names of the ones turned off by it
 */
async function updateFlow(id, { name, enabled, priority, definition }) {
    const current = await getFlow(id);
    if (!current) return null;
    const turnedOff = enabled === true
        ? (await dbAll('SELECT name FROM flows WHERE enabled = 1 AND id != ?', [current.id])).map(r => r.name)
        : [];
    if (turnedOff.length) await dbRun('UPDATE flows SET enabled = 0, updated_at = ? WHERE id != ?', [Date.now(), current.id]);
    await dbRun('UPDATE flows SET name = ?, enabled = ?, priority = ?, definition = ?, updated_at = ? WHERE id = ?', [
        name ?? current.name, (enabled ?? current.enabled) ? 1 : 0, priority ?? current.priority,
        JSON.stringify(definition ?? current.definition), Date.now(), current.id
    ]);
    return { ...(await getFlow(id)), turnedOff };
}

async function deleteFlow(id) {
    await dbRun('DELETE FROM flows WHERE id = ?', [Number(id)]);
    await dbRun("UPDATE flow_sessions SET status = 'ended', ended_at = ? WHERE flow_id = ? AND status IN ('active', 'human')", [Date.now(), Number(id)]);
}

/* the sessions */

const rowSession = (r) => (r ? { ...r, vars: parse(r.vars, {}), test: Boolean(r.test) } : null);

async function openSession({ flowId, chatId, senderId, senderName, test = false }) {
    const now = Date.now();
    const r = await dbRun(`INSERT INTO flow_sessions (flow_id, chat_id, sender_id, sender_name, vars, status, test, started_at, updated_at)
        VALUES (?, ?, ?, ?, '{}', 'active', ?, ?, ?)`, [flowId, chatId, senderId ?? null, senderName ?? null, test ? 1 : 0, now, now]);
    return getSession(r.lastID);
}

async function getSession(id) {
    return rowSession(await dbGet('SELECT * FROM flow_sessions WHERE id = ?', [id]));
}

// The open session of a chat (waiting for an answer, or with a human)
async function sessionOf(chatId) {
    return rowSession(await dbGet("SELECT * FROM flow_sessions WHERE chat_id = ? AND status IN ('active', 'human') ORDER BY id DESC LIMIT 1", [chatId]));
}

async function saveSession(s) {
    await dbRun('UPDATE flow_sessions SET node_id = ?, vars = ?, status = ?, invalid = ?, human_until = ?, updated_at = ?, ended_at = ? WHERE id = ?', [
        s.node_id ?? null, JSON.stringify(s.vars ?? {}), s.status, s.invalid ?? 0, s.human_until ?? null, Date.now(),
        ['ended', 'expired', 'exited'].includes(s.status) ? (s.ended_at ?? Date.now()) : null, s.id
    ]);
}

async function sessionsOf(flowId, { limit = 50, status = null } = {}) {
    const where = ['test = 0'];
    const params = [];
    if (flowId) { where.push('flow_id = ?'); params.push(Number(flowId)); }
    if (status) { where.push('status = ?'); params.push(status); }
    return (await dbAll(`SELECT * FROM flow_sessions WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`, [...params, limit])).map(rowSession);
}

// Did this chat already go through the flow (a real session, not this one)?
async function seenFlow(flowId, chatId, exceptId = 0) {
    return Boolean(await dbGet('SELECT 1 FROM flow_sessions WHERE flow_id = ? AND chat_id = ? AND test = 0 AND id <> ? LIMIT 1', [flowId, chatId, exceptId]));
}

/* the events, the leads, the tags */

async function logEvent({ flowId, sessionId = null, chatId = null, nodeId = null, kind, value = null, test = false }) {
    await dbRun('INSERT INTO flow_events (flow_id, session_id, chat_id, node_id, kind, value, test, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [flowId, sessionId, chatId, nodeId, kind, value == null ? null : String(value).slice(0, 500), test ? 1 : 0, Date.now()]);
}

async function eventsOf(sessionId) {
    return dbAll('SELECT node_id, kind, value, at FROM flow_events WHERE session_id = ? ORDER BY id', [sessionId]);
}

async function saveLead({ flowId, sessionId, chatId, name, number, data }) {
    await dbRun('INSERT INTO flow_leads (flow_id, session_id, chat_id, name, number, data, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [flowId, sessionId, chatId, name ?? null, number ?? null, JSON.stringify(data ?? {}), Date.now()]);
}

async function leadsOf(flowId) {
    return (await dbAll('SELECT * FROM flow_leads WHERE flow_id = ? ORDER BY id DESC', [Number(flowId)])).map(r => ({ ...r, data: parse(r.data, {}) }));
}

async function addTags(chatId, tags) {
    for (const tag of tags) await dbRun('INSERT OR REPLACE INTO flow_tags (chat_id, tag, at) VALUES (?, ?, ?)', [chatId, tag, Date.now()]);
}

async function removeTags(chatId, tags) {
    for (const tag of tags) await dbRun('DELETE FROM flow_tags WHERE chat_id = ? AND tag = ?', [chatId, tag]);
}

async function tagsOf(chatId) {
    return (await dbAll('SELECT tag FROM flow_tags WHERE chat_id = ? ORDER BY tag', [chatId])).map(r => r.tag);
}

/* the bridges (mirror) */

const rowBridge = (r) => (r ? { ...r, agents: parse(r.agents, []) } : null);

async function openBridge({ sessionId, flowId, chatId, customerName, agents, mode }) {
    const r = await dbRun('INSERT INTO flow_bridges (session_id, flow_id, chat_id, customer_name, agents, mode, opened_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [sessionId ?? null, flowId ?? null, chatId, customerName ?? null, JSON.stringify(agents ?? []), mode, Date.now()]);
    return getBridge(r.lastID);
}

async function getBridge(id) {
    return rowBridge(await dbGet('SELECT * FROM flow_bridges WHERE id = ?', [id]));
}

async function bridgesOf(chatId) {
    return (await dbAll('SELECT * FROM flow_bridges WHERE chat_id = ? AND closed_at IS NULL ORDER BY id', [chatId])).map(rowBridge);
}

async function openBridges() {
    return (await dbAll('SELECT * FROM flow_bridges WHERE closed_at IS NULL ORDER BY id')).map(rowBridge);
}

async function updateBridge(id, fields) {
    const keys = Object.keys(fields).filter(k => ['assigned_to', 'assigned_name', 'assigned_at', 'first_reply_at', 'closed_at'].includes(k));
    if (!keys.length) return;
    await dbRun(`UPDATE flow_bridges SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map(k => fields[k]), id]);
}

async function addRelay(sentId, bridgeId) {
    if (sentId) await dbRun('INSERT OR REPLACE INTO flow_relays (sent_id, bridge_id, at) VALUES (?, ?, ?)', [sentId, bridgeId, Date.now()]);
}

async function bridgeOfRelay(sentId) {
    const r = await dbGet('SELECT bridge_id FROM flow_relays WHERE sent_id = ?', [sentId]);
    return r ? getBridge(r.bridge_id) : null;
}

/* the polls of the menus, the opt-out */

async function addPoll(pollId, sessionId, nodeId) {
    if (pollId) await dbRun('INSERT OR REPLACE INTO flow_polls (poll_id, session_id, node_id, at) VALUES (?, ?, ?, ?)', [pollId, sessionId, nodeId, Date.now()]);
}

async function pollOf(pollId) {
    return dbGet('SELECT * FROM flow_polls WHERE poll_id = ?', [pollId]);
}

async function optOut(chatId, on = true) {
    if (on) await dbRun('INSERT OR REPLACE INTO flow_optout (chat_id, at) VALUES (?, ?)', [chatId, Date.now()]);
    else await dbRun('DELETE FROM flow_optout WHERE chat_id = ?', [chatId]);
}

async function isOptedOut(chatId) {
    return Boolean(await dbGet('SELECT 1 FROM flow_optout WHERE chat_id = ?', [chatId]));
}

/* the media of the nodes */

const MEDIA_ID = /^[a-f0-9]{24}$/;
const mediaPath = (id) => path.join(FLOWS_DIR, id);

async function saveMedia({ name, mime, data }) {
    fs.mkdirSync(FLOWS_DIR, { recursive: true });
    const id = crypto.randomBytes(12).toString('hex');
    fs.writeFileSync(mediaPath(id), data);
    const clean = String(name || 'file').replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 80) || 'file';
    await dbRun('INSERT INTO flow_media (id, name, mime, size, at) VALUES (?, ?, ?, ?, ?)', [id, clean, mime || 'application/octet-stream', data.length, Date.now()]);
    return { id, name: clean, mime, size: data.length };
}

async function getMedia(id) {
    if (!MEDIA_ID.test(String(id))) return null;
    const row = await dbGet('SELECT * FROM flow_media WHERE id = ?', [id]);
    if (!row || !fs.existsSync(mediaPath(id))) return null;
    return { ...row, file: mediaPath(id) };
}

async function listMedia() {
    return dbAll('SELECT * FROM flow_media ORDER BY at DESC');
}

async function deleteMedia(id) {
    if (!MEDIA_ID.test(String(id))) return false;
    await dbRun('DELETE FROM flow_media WHERE id = ?', [id]);
    fs.rmSync(mediaPath(id), { force: true });
    return true;
}

module.exports = {
    FLOWS_DIR,
    addPoll,
    addRelay,
    addTags,
    bridgeOfRelay,
    bridgesOf,
    createTables,
    deleteFlow,
    deleteMedia,
    eventsOf,
    findFlow,
    getBridge,
    getFlow,
    getMedia,
    getSession,
    insertFlow,
    isOptedOut,
    leadsOf,
    listFlows,
    listMedia,
    logEvent,
    openBridge,
    openBridges,
    openSession,
    optOut,
    pollOf,
    removeTags,
    saveLead,
    saveMedia,
    saveSession,
    seenFlow,
    sessionOf,
    sessionsOf,
    tagsOf,
    updateBridge,
    updateFlow
};

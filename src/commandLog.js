/*
 * The log of the commands: one row for each command that reached the bot, with what happened to it, for the web
 * (Health → Commands). The messages table has the text of each one, but not whether it ran, was refused or how long it
 * took: that is decided in src/events/messages.js, which calls logCommand() at each outcome.
 *
 * status  ok       ran (ms: how long, typing to the end of the replies)
 *         error    ran and threw (reason: the error)
 *         denied   above the level of who typed, or out of their commands (/bot +cmd), or an option they cannot use
 *         ignored  someone outside bot.users (the bot stays quiet)
 *         invalid  an unknown option, a broken pipe, a command not implemented
 *         flood    the same command repeated too fast (bot.flood)
 *         limit    the usage limit is over (/bot +limit)
 *         help     -h
 * The text is the one the log shows (secrets masked). Kept for commandLog.days days (the daily cleanup; 0: forever);
 * the web clears it (everything, a filter, or older than some days) and changes the days.
 */

const { dbAll, dbGet, dbRun } = require('./db');
const { getSetting } = require('./settings');
const { printError } = require('./log');

const STATUSES = ['ok', 'error', 'denied', 'ignored', 'invalid', 'flood', 'limit', 'help'];
const DAY = 86_400_000;

async function createTable() {
    await dbRun(`CREATE TABLE IF NOT EXISTS command_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        cmd TEXT NOT NULL,
        text TEXT,
        chat_id TEXT,
        chat_name TEXT,
        is_group INTEGER DEFAULT 0,
        sender TEXT,
        sender_name TEXT,
        from_me INTEGER DEFAULT 0,
        level TEXT,
        status TEXT NOT NULL,
        reason TEXT,
        ms INTEGER
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_command_log_at ON command_log (at)');
}

/**
 * Records one command (never throws: the log is not worth a failed command).
 * @param {{ cmd: string, text?: string, chatId?: string, chatName?: string, isGroup?: boolean, sender?: string,
 *   senderName?: string, fromMe?: boolean, level?: string|null, status: string, reason?: string|null, ms?: number|null, at?: number }} e
 */
function logCommand(e) {
    return dbRun(`INSERT INTO command_log (at, cmd, text, chat_id, chat_name, is_group, sender, sender_name, from_me, level, status, reason, ms)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [e.at ?? Date.now(), e.cmd, String(e.text ?? '').slice(0, 1000), e.chatId ?? null, e.chatName ?? null, e.isGroup ? 1 : 0, e.sender ?? null,
        e.senderName ?? null, e.fromMe ? 1 : 0, e.level ?? null, e.status, e.reason ? String(e.reason).slice(0, 300) : null, e.ms ?? null])
        .catch(err => printError('command log:', err.message));
}

// The filters of the web: since (ms), status, chat, cmd and a search in the text, the chat and the person
function where({ from = 0, status = '', chat = '', cmd = '', q = '' }) {
    const parts = ['at >= ?'];
    const args = [Number(from) || 0];
    if (STATUSES.includes(status)) { parts.push('status = ?'); args.push(status); }
    if (chat) { parts.push('chat_id = ?'); args.push(chat); }
    if (cmd) { parts.push('cmd = ?'); args.push(cmd); }
    if (q) {
        parts.push("(text LIKE ? ESCAPE '\\' OR chat_name LIKE ? ESCAPE '\\' OR sender_name LIKE ? ESCAPE '\\' OR sender LIKE ? ESCAPE '\\')");
        const like = `%${String(q).replace(/[\\%_]/g, '\\$&')}%`;
        args.push(like, like, like, like);
    }
    return { sql: parts.join(' AND '), args };
}

/**
 * The rows (newest first, a page) and the statistics of the same filter: by command (count, ok, refused, average
 * and slowest time), by status, by person, by chat, by hour of the day and by day, and the slowest runs.
 */
async function commandReport(filter = {}, { limit = 100, offset = 0 } = {}) {
    const { sql, args } = where(filter);
    const rows = await dbAll(`SELECT id, at, cmd, text, chat_id AS chatId, chat_name AS chatName, is_group AS isGroup, sender, sender_name AS senderName,
                                     from_me AS fromMe, level, status, reason, ms
                              FROM command_log WHERE ${sql} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`, [...args, Math.min(500, Number(limit) || 100), Number(offset) || 0]);
    const total = (await dbGet(`SELECT COUNT(*) AS n FROM command_log WHERE ${sql}`, args)).n;
    const byCmd = await dbAll(`SELECT cmd, COUNT(*) AS n, SUM(status = 'ok') AS ok, SUM(status IN ('denied', 'ignored', 'flood', 'limit')) AS refused,
                                      SUM(status = 'error') AS errors, CAST(AVG(CASE WHEN status = 'ok' THEN ms END) AS INTEGER) AS avgMs,
                                      MAX(CASE WHEN status = 'ok' THEN ms END) AS maxMs, MAX(at) AS last
                               FROM command_log WHERE ${sql} GROUP BY cmd ORDER BY n DESC LIMIT 40`, args);
    const byStatus = await dbAll(`SELECT status, COUNT(*) AS n FROM command_log WHERE ${sql} GROUP BY status ORDER BY n DESC`, args);
    const byPerson = await dbAll(`SELECT COALESCE(sender_name, sender, '?') AS name, sender, MAX(from_me) AS fromMe, COUNT(*) AS n, SUM(status = 'ok') AS ok
                                  FROM command_log WHERE ${sql} GROUP BY sender ORDER BY n DESC LIMIT 15`, args);
    const byChat = await dbAll(`SELECT chat_id AS id, COALESCE(chat_name, chat_id) AS name, MAX(is_group) AS isGroup, COUNT(*) AS n
                                FROM command_log WHERE ${sql} GROUP BY chat_id ORDER BY n DESC LIMIT 15`, args);
    const hours = await dbAll(`SELECT at FROM command_log WHERE ${sql} ORDER BY at DESC LIMIT 20000`, args);
    const byHour = Array(24).fill(0);
    const days = new Map();
    for (const { at } of hours) {
        const d = new Date(at);
        byHour[d.getHours()]++;
        const key = d.toISOString().slice(0, 10);
        days.set(key, (days.get(key) ?? 0) + 1);
    }
    const slowest = await dbAll(`SELECT id, at, cmd, text, chat_name AS chatName, sender_name AS senderName, ms FROM command_log
                                 WHERE ${sql} AND status = 'ok' AND ms IS NOT NULL ORDER BY ms DESC LIMIT 10`, args);
    const where_ = { ...filter, status: '', cmd: '', chat: '' };
    const all = where(where_);
    const commands = (await dbAll(`SELECT DISTINCT cmd FROM command_log WHERE ${all.sql} ORDER BY cmd`, all.args)).map(r => r.cmd);
    return {
        rows, total, commands, keepDays: getSetting('commandLog.days'), stored: (await dbGet('SELECT COUNT(*) AS n FROM command_log')).n,
        stats: { byCmd, byStatus, byPerson, byChat, byHour, byDay: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, n]) => ({ day, n })), slowest }
    };
}

// Deletes what is older than commandLog.days (the daily cleanup); 0 keeps it forever
const cleanCommandLog = (now = Date.now()) => (getSetting('commandLog.days') > 0
    ? dbRun('DELETE FROM command_log WHERE at < ?', [now - getSetting('commandLog.days') * DAY])
    : Promise.resolve({ changes: 0 }));

/**
 * Clears the log, from the web: everything, what the filter shows (the same filters of the report), or what is older
 * than some days. With preview, only counts.
 * @returns {Promise<{ ok: true, removed: number }>}
 */
async function clearCommandLog({ all = false, olderThanDays = null, filter = null, preview = false } = {}) {
    let clause;
    if (all) clause = { sql: '1 = 1', args: [] };
    else if (Number(olderThanDays) > 0) clause = { sql: 'at < ?', args: [Date.now() - Number(olderThanDays) * DAY] };
    else if (filter) clause = where(filter);
    else return { ok: false, error: 'what: all, olderThanDays or the filter' };
    if (preview) return { ok: true, removed: (await dbGet(`SELECT COUNT(*) AS n FROM command_log WHERE ${clause.sql}`, clause.args)).n };
    return { ok: true, removed: (await dbRun(`DELETE FROM command_log WHERE ${clause.sql}`, clause.args)).changes };
}

module.exports = { STATUSES, cleanCommandLog, clearCommandLog, commandReport, createTable, logCommand };

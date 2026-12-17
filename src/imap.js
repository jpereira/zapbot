/*
 * Email inbox: /bot -flush-email counts and deletes the bot's messages ([ZapBot] in the subject) in the Inbox,
 * Sent, Drafts and Trash; the replies to the QR Code emails are read from the Inbox (src/qrReplies.js).
 * Minimal IMAP client over TLS (POP3 only sees the Inbox, without Sent or Trash).
 * Only works with QRCODE_EMAIL_IMAP_HOST (port 993); the login is the same as SMTP's.
 */

const tls = require('tls');

const { t } = require('./i18n');

const TIMEOUT_MS = 20 * 1000;

const boxConfigured = () => ['QRCODE_EMAIL_IMAP_HOST', 'QRCODE_EMAIL_SMTP_USER', 'QRCODE_EMAIL_SMTP_PASS']
    .every(v => process.env[v]?.trim());

const quotes = (s) => `"${String(s).replace(/(["\\])/g, '\\$1')}"`;

// Opens the connection and returns cmd(): sends a command and resolves with the lines up to its "OK"
function open(host, port) {
    return new Promise((resolve, reject) => {
        const socket = tls.connect({ host, port, servername: host });
        let buffer = '';
        let pending = null; // { tag, lines, ok, error }
        let tag = 0;

        const fail = (err) => {
            socket.destroy();
            if (pending) pending.error(err);
            else reject(err);
        };
        socket.setTimeout(TIMEOUT_MS, () => fail(new Error(t('imap.noReply', { s: TIMEOUT_MS / 1000 }))));
        socket.on('error', fail);

        const cmd = (text) => new Promise((ok, error) => {
            const id = `A${++tag}`;
            pending = { tag: id, lines: [], ok, error };
            socket.write(`${id} ${text}\r\n`);
        });

        let greeting = false;
        socket.on('data', (data) => {
            buffer += data.toString('utf8');
            let i;
            while ((i = buffer.indexOf('\r\n')) >= 0) {
                const line = buffer.slice(0, i);
                buffer = buffer.slice(i + 2);

                if (!greeting) {
                    greeting = true;
                    if (!/^\* (OK|PREAUTH)/i.test(line)) return fail(new Error(line));
                    resolve({ cmd, close: () => socket.end() });
                } else if (pending && line.startsWith(`${pending.tag} `)) {
                    const p = pending;
                    pending = null;
                    if (/^\S+ OK/i.test(line)) p.ok(p.lines);
                    else p.error(new Error(line.replace(/^\S+ /, '')));
                } else pending?.lines.push(line);
            }
        });
    });
}

// Sent, Drafts and Trash: by the \Sent/\Drafts/\Trash attribute (RFC 6154) or, without it, by the common name
const NAMES = {
    sent: /^(\[Gmail\]\/)?(Sent( Mail| Items| Messages)?|Enviados?|Itens Enviados)$/i,
    drafts: /^(\[Gmail\]\/)?(Drafts?|Rascunhos?)$/i,
    trash: /^(\[Gmail\]\/)?(Trash|Bin|Deleted( Items| Messages)?|Lixeira|Itens Excluídos)$/i
};

function findFolders(linesList) {
    const foundAlt3 = {};
    for (const line of linesList) {
        const m = line.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (?:"((?:[^"\\]|\\.)*)"|(\S+))$/i);
        if (!m) continue;
        const name = (m[2] ?? m[3]).replace(/\\(.)/g, '$1');
        const attrs = m[1].toLowerCase();
        for (const [key, re] of Object.entries(NAMES)) {
            if (attrs.includes(`\\${key}`)) foundAlt3[key] = name;
            else if (!foundAlt3[key] && re.test(name)) foundAlt3[key] = name;
        }
    }
    return foundAlt3;
}

// The bot's messages: every email it sends has "[ZapBot]" in the subject (and the replies to them too)
const MARK = '[ZapBot]';

// The UIDs of the bot's messages in the folder already selected
async function botMessages(cmd) {
    const found = (await cmd(`UID SEARCH SUBJECT ${quotes(MARK)}`)).join(' ').match(/^\* SEARCH ?([\d ]*)/m)?.[1] ?? '';
    return found.trim().split(/\s+/).filter(Boolean).map(Number).filter(Number.isSafeInteger);
}

// Deletes only those UIDs: UID EXPUNGE (UIDPLUS) does not touch other messages already marked \Deleted
async function erase(cmd, uids, uidplus) {
    for (let i = 0; i < uids.length; i += 500) {
        const set = uids.slice(i, i + 500).join(',');
        await cmd(`UID STORE ${set} +FLAGS.SILENT (\\Deleted)`);
        if (uidplus) await cmd(`UID EXPUNGE ${set}`);
    }
    if (!uidplus) await cmd('EXPUNGE');
}

/** Only connects and logs in (the IMAP item of /bot -test), touching nothing. */
async function check() {
    if (!boxConfigured()) throw new Error(t('imap.notConfigured'));

    const { cmd, close } = await open(process.env.QRCODE_EMAIL_IMAP_HOST.trim(), 993);
    try {
        await cmd(`LOGIN ${quotes(process.env.QRCODE_EMAIL_SMTP_USER)} ${quotes(process.env.QRCODE_EMAIL_SMTP_PASS)}`);
        await cmd('LOGOUT').catch(() => {});
    } finally {
        close();
    }
}

/**
 * Connects and counts the bot's messages ([ZapBot] in the subject) in the Inbox, Sent, Drafts and Trash (those that
 * exist); with `erase`, deletes only them. Nothing else in the mailbox is touched.
 * @returns {Promise<Array<{folder: string, count: number}>>} how many there were in each folder
 */
async function boxes({ erase: remove = false } = {}) {
    if (!boxConfigured()) {
        throw new Error(t('imap.notConfiguredVars'));
    }

    const { cmd, close } = await module.exports.open(process.env.QRCODE_EMAIL_IMAP_HOST.trim(), 993);
    try {
        await cmd(`LOGIN ${quotes(process.env.QRCODE_EMAIL_SMTP_USER)} ${quotes(process.env.QRCODE_EMAIL_SMTP_PASS)}`);
        const uidplus = /\bUIDPLUS\b/i.test((await cmd('CAPABILITY')).join(' '));
        const folders = findFolders(await cmd('LIST "" "*"'));
        const result = [];
        for (const folder of ['INBOX', folders.sent, folders.drafts, folders.trash].filter(Boolean)) {
            await cmd(`${remove ? 'SELECT' : 'EXAMINE'} ${quotes(folder)}`);
            const uids = await botMessages(cmd);
            if (remove && uids.length) await erase(cmd, uids, uidplus);
            await cmd('CLOSE');
            result.push({ folder: folder === 'INBOX' ? 'Inbox' : folder, count: uids.length });
        }
        await cmd('LOGOUT').catch(() => {});
        return result;
    } finally {
        close();
    }
}

// The content of the 1st literal ({n} then n bytes) of a FETCH answer
function literalOf(lines) {
    const raw = lines.join('\r\n');
    const m = raw.match(/\{(\d+)\}\r\n/);
    if (!m) return '';
    return Buffer.from(raw.slice(m.index + m[0].length), 'utf8').subarray(0, Number(m[1])).toString('utf8');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const imapDate = (ms) => { const d = new Date(ms); return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`; };

/**
 * The Inbox messages since a time whose subject has every word of `subjectWords` (read-only: EXAMINE, BODY.PEEK).
 * The newest `max` ones, each with its headers and the start of its body (up to 16 KB: the reply is at the top).
 * @returns {Promise<Array<{ at: number, headers: string, body: string }>>}
 */
async function inboxMessages({ since, subjectWords, max = 10 }) {
    if (!boxConfigured()) throw new Error(t('imap.notConfiguredVars'));

    const { cmd, close } = await open(process.env.QRCODE_EMAIL_IMAP_HOST.trim(), 993);
    try {
        await cmd(`LOGIN ${quotes(process.env.QRCODE_EMAIL_SMTP_USER)} ${quotes(process.env.QRCODE_EMAIL_SMTP_PASS)}`);
        await cmd('EXAMINE INBOX');
        // SINCE is a day (the server's): the exact time is checked below, by the INTERNALDATE
        const criteria = [`SINCE ${imapDate(since - 86_400_000)}`, ...subjectWords.map(w => `SUBJECT ${quotes(w)}`)].join(' ');
        const found = (await cmd(`UID SEARCH ${criteria}`)).join(' ').match(/^\* SEARCH ?([\d ]*)/m)?.[1] ?? '';
        const uids = found.trim().split(/\s+/).filter(Boolean).map(Number).filter(Number.isSafeInteger).slice(-max);
        const messages = [];
        for (const uid of uids) {
            const head = await cmd(`UID FETCH ${uid} (INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT MESSAGE-ID IN-REPLY-TO REFERENCES CONTENT-TYPE CONTENT-TRANSFER-ENCODING)])`);
            const at = Date.parse(head.join(' ').match(/INTERNALDATE "([^"]+)"/)?.[1]?.replace(/^(\d+)-(\w+)-(\d+) /, '$2 $1 $3 ') ?? '');
            if (!(at >= since)) continue;
            const body = literalOf(await cmd(`UID FETCH ${uid} (BODY.PEEK[TEXT]<0.16384>)`));
            messages.push({ at, headers: literalOf(head), body });
        }
        await cmd('LOGOUT').catch(() => {});
        return messages;
    } finally {
        close();
    }
}

module.exports = {
    open,
    findFolders,
    boxConfigured,
    boxes,
    check,
    inboxMessages,
    literalOf
};

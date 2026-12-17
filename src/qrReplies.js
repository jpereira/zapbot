/*
 * Replies to the QR Code emails: "stop" pauses them, "continue" brings them back (zapbot.email.qrReplyControl).
 * Read by IMAP (the same login as the SMTP, QRCODE_EMAIL_IMAP_HOST) from the address that receives the QR
 * (QRCODE_EMAIL_SMTP_TO), only replies ("Re:"), only the new text (not the quoted email). The words of every
 * language count; the email suggests the ones of the bot's language.
 */

const { LANGUAGES, t } = require('./i18n');

// "Name <a@b.com>, c@d.com" → ['a@b.com', 'c@d.com']
const addresses = (text) => [...String(text ?? '').matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map(m => m[0].toLowerCase());

const fold = (text) => String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// The words of a kind ('stop' or 'resume'): of every language (to read) or of one (to suggest)
const wordsOf = (kind, lang) => t(kind === 'stop' ? 'connection.qrStopWords' : 'connection.qrResumeWords', {}, lang)
    .split(',').map(w => fold(w.trim())).filter(Boolean);
const allWords = (kind) => new Set(LANGUAGES.flatMap(lang => wordsOf(kind, lang)));

// "=?UTF-8?Q?Re:_Autentica=C3=A7=C3=A3o?=" → "Re: Autenticação" (RFC 2047)
function decodeWords(text) {
    return String(text).replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([QB])\?([^?]*)\?=/gi, (whole, charset, kind, data) => {
        try {
            const bytes = kind.toUpperCase() === 'B'
                ? Buffer.from(data, 'base64')
                : Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
            return bytes.toString(/^utf-?8$/i.test(charset) ? 'utf8' : 'latin1');
        } catch {
            return whole;
        }
    });
}

// A header of a block of headers (unfolded), or ''
function header(headers, name) {
    const unfolded = String(headers).replace(/\r?\n[ \t]+/g, ' ');
    return unfolded.match(new RegExp(`^${name}:[ \\t]*(.*)$`, 'im'))?.[1]?.trim() ?? '';
}

function decodeBody(body, encoding) {
    const enc = String(encoding).toLowerCase();
    if (enc === 'base64') return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
    if (enc === 'quoted-printable') {
        const bytes = body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16)));
        return Buffer.from(bytes, 'latin1').toString('utf8');
    }
    return body;
}

const htmlToText = (html) => html.replace(/<(br|\/p|\/div)[^>]*>/gi, '\n').replace(/<blockquote[\s\S]*$/i, '')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The text of a message: its first text/plain part (or the text/html one, without the tags) */
function plainText(contentType, encoding, body, depth = 0) {
    const type = String(contentType || 'text/plain').toLowerCase();
    // Yahoo's HEADER.FIELDS gives "multipart/related" without the boundary: then it is the body's 1st "--" line
    const boundary = String(contentType).match(/boundary="?([^";\s]+)"?/i)?.[1]
        ?? (type.startsWith('multipart/') ? String(body).match(/^--([^\s-][^\r\n]*?)\s*$/m)?.[1] : undefined);
    if (type.startsWith('multipart/') && boundary && depth < 4) {
        const parts = body.split(`--${boundary}`).slice(1).filter(p => !p.startsWith('--'));
        let html = null;
        for (const part of parts) {
            const split = part.search(/\r?\n\r?\n/);
            if (split < 0) continue;
            const head = part.slice(0, split);
            const content = part.slice(split).replace(/^\r?\n\r?\n/, '');
            const text = plainText(header(head, 'content-type'), header(head, 'content-transfer-encoding'), content, depth + 1);
            if (text == null) continue;
            if (!/^text\/html/i.test(header(head, 'content-type'))) return text;
            html ??= text;
        }
        return html;
    }
    if (type.startsWith('text/plain')) return decodeBody(body, encoding);
    if (type.startsWith('text/html')) return htmlToText(decodeBody(body, encoding));
    return null;
}

// Where the quoted email starts: "> ...", "On ... wrote:", "Em ... escreveu:", "-----Original Message-----", "From:"
const QUOTE_START = /^\s*(>|-{2,}\s*(original|mensagem)|_{5,}|(on|em|el|le|am)\s.+(wrote|escreveu|escribio|a ecrit|schrieb)\s*:?\s*$|(from|de|von)\s*:)/i;

/** The new text of a reply: its lines before the quoted email */
function newText(text) {
    const lines = [];
    for (const line of String(text ?? '').split(/\r?\n/)) {
        if (QUOTE_START.test(fold(line))) break;
        lines.push(line);
    }
    return lines.join('\n').trim();
}

/** 'stop', 'resume' or null (neither, or both): by the words of the first 3 lines of the new text */
function decide(text) {
    const words = new Set(fold(newText(text)).split(/\n/).filter(l => l.trim()).slice(0, 3).join(' ').split(/[^\p{L}\p{N}]+/u));
    const stop = [...allWords('stop')].some(w => words.has(w));
    const resume = [...allWords('resume')].some(w => words.has(w));
    return stop === resume ? null : stop ? 'stop' : 'resume';
}

const REPLY = /^\s*(re|res|aw|sv|antw|r)\s*:/i;

/**
 * The latest decision among the replies received after `since`, from the address that receives the QR.
 * @returns {Promise<{ kind: 'stop'|'resume', at: number } | null>}
 */
// The Message-IDs a reply points to (In-Reply-To and References)
const repliedIds = (headers) => `${header(headers, 'in-reply-to')} ${header(headers, 'references')}`.match(/<[^<>\s]+>/g) ?? [];

// The replies already reported in the log (each one once, not on every check)
const reported = new Set();
// Only the replies that arrive while this process runs get the "old email" notice (one before it: already answered)
const STARTED = Date.now();

/*
 * The last decision since a time. `ids`: the Message-IDs of the emails of this wait; a reply to another (an old QR
 * email) does not count. Empty (the bot restarted while paused): any reply to a QR email. The replies it ignores go
 * to the log once, with the reason (it reads a day before `since` only to say so).
 * `stale`: the replies with a word to an old QR email (of a wait that ended): they get a notice, so nobody waits
 * for a pause that never comes.
 * @returns {Promise<{ decision: object|null, stale: object[] }>}
 */
async function latestDecision(since, ids = []) {
    const { inboxMessages } = require('./imap');
    const { printInfo } = require('./log');
    const from = new Set(addresses(process.env.QRCODE_EMAIL_SMTP_TO));
    const messages = await inboxMessages({ since: since - 86_400_000, subjectWords: ['ZapBot', 'QR Code'] });
    let latest = null;
    const stale = [];
    for (const m of messages.sort((a, b) => a.at - b.at)) {
        if (!REPLY.test(decodeWords(header(m.headers, 'subject')))) continue;
        const messageId = header(m.headers, 'message-id').match(/<[^<>\s]+>/)?.[0] ?? `${m.at}`;
        const kind = decide(plainText(header(m.headers, 'content-type'), header(m.headers, 'content-transfer-encoding'), m.body));
        const why = !addresses(header(m.headers, 'from')).some(a => from.has(a)) ? 'not from QRCODE_EMAIL_SMTP_TO'
            : m.at < since ? 'older than this wait'
                : ids.length && !repliedIds(m.headers).some(id => ids.includes(id)) ? 'to an email of another wait'
                    : !kind ? 'no stop/continue word (or both)' : null;
        const reply = { kind, at: m.at, messageId, references: repliedIds(m.headers), subject: decodeWords(header(m.headers, 'subject')) };
        if (why) {
            if (!reported.has(messageId)) {
                printInfo(`QR Code reply of ${new Date(m.at).toISOString()} ignored: ${why}`);
                if (kind && m.at >= STARTED && /older|another wait/.test(why)) stale.push(reply);
            }
            reported.add(messageId);
            continue;
        }
        latest = reply;
    }
    if (latest && !reported.has(latest.messageId)) printInfo(`QR Code reply of ${new Date(latest.at).toISOString()}: ${latest.kind}`);
    if (latest) reported.add(latest.messageId);
    return { decision: latest, stale };
}

// The words the email suggests: the first ones of the bot's language
const suggestion = (kind) => t(kind === 'stop' ? 'connection.qrStopWords' : 'connection.qrResumeWords')
    .split(',').map(w => w.trim()).filter(Boolean).slice(0, 3);

module.exports = { addresses, decide, decodeWords, latestDecision, newText, plainText, repliedIds, suggestion };

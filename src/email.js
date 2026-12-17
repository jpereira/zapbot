/*
 * Email: the SMTP transport (QR Code and alerts) and the crash, outage, reconnection alerts...
 */

const os = require('os');
const nodemailer = require('nodemailer');

const { BOT_START_TIME } = require('./constants');
const { getBotUptime, printError, printInfo } = require('./log');
const { getSetting } = require('./settings');
const { versionWithCommit } = require('./version');
const { language, t } = require('./i18n');

// SMTP transport: used by the QR Code email and by the alerts below. Made again when an email setting changes (the
// web, /set zapbot.email.*: src/mailConfig.js); everyone holds `transporter`, which always sends through the current one
// 587 (and 25) are STARTTLS: plain at first, then TLS, required (requireTLS: never the password in clear text); any other
// port is implicit SSL (465)
const startTls = (port) => ['587', '25'].includes(String(port ?? '').trim());
const buildTransport = () => nodemailer.createTransport({
    host: process.env.QRCODE_EMAIL_SMTP_HOST,
    port: process.env.QRCODE_EMAIL_SMTP_PORT,
    secure: !startTls(process.env.QRCODE_EMAIL_SMTP_PORT),
    requireTLS: startTls(process.env.QRCODE_EMAIL_SMTP_PORT),
    auth: {
        user: process.env.QRCODE_EMAIL_SMTP_USER,
        pass: process.env.QRCODE_EMAIL_SMTP_PASS
    }
    // No "tls.rejectUnauthorized: false": the SMTP certificate must be valid,
    // otherwise a MITM captures the password and the QR Code (= the WhatsApp session).
});
let current = buildTransport();
// The sender: QRCODE_EMAIL_SMTP_FROM (zapbot.email.from), or the SMTP login when it is empty (optional in the first setup);
// an empty From is refused by the servers ("550 Mailbox unavailable" on Yahoo)
const mailFrom = () => process.env.QRCODE_EMAIL_SMTP_FROM || process.env.QRCODE_EMAIL_SMTP_USER;
/*
 * Where the replies go: the mailbox the bot reads by IMAP (the SMTP login, when it is an address). Without it,
 * Gmail with the bot's address as an alias ("send mail as") sends the reply back to the owner, not to the bot.
 */
const replyBox = () => {
    const user = String(process.env.QRCODE_EMAIL_SMTP_USER ?? '').trim();
    return process.env.QRCODE_EMAIL_IMAP_HOST?.trim() && /^[^\s@]+@[^\s@]+$/.test(user) ? user : undefined;
};
const transporter = {
    sendMail: (...args) => current.sendMail(...args),
    verify: () => current.verify()
};
function rebuildTransport() {
    current = buildTransport();
    eauthUntil = 0; // new credentials: the pause of the old ones does not hold them
}

/*
 * Login failure (EAUTH): stops trying for a while. Each wrong attempt counts toward the
 * "Too many bad auth attempts" from Gmail, so insisting (new QR, alerts, reconnections)
 * only prolongs the block.
 */
const EAUTH_PAUSE_MS = 30 * 60 * 1000;
let eauthUntil = 0; // until when SMTP stays paused
const sendMailOriginal = (options, ...rest) => current.sendMail({ ...options, from: options?.from || mailFrom() }, ...rest);

// Paused by a previous EAUTH? Throws the error without opening an SMTP connection
function requireSmtpWithoutPause() {
    if (Date.now() >= eauthUntil) return;

    const minutes = Math.ceil((eauthUntil - Date.now()) / 60000);
    const err = new Error(t('email.pause', { min: minutes }));
    err.code = 'EAUTH_PAUSA';
    throw err;
}

const pauseIfEauth = (err) => {
    if (err.code === 'EAUTH') eauthUntil = Date.now() + EAUTH_PAUSE_MS;
};

transporter.sendMail = async (...args) => {
    requireSmtpWithoutPause();

    try {
        return await sendMailOriginal(...args);
    } catch (err) {
        pauseIfEauth(err);
        throw err;
    }
};

// Connects and authenticates on SMTP without sending anything (/bot -test). Respects the EAUTH pause
async function checkSmtp() {
    requireSmtpWithoutPause();

    try {
        await transporter.verify();
    } catch (err) {
        pauseIfEauth(err);
        throw err;
    }
}

/*
 * Email alerts (setting 'zapbot.email.alerts', default on)
 * Crash, disconnection, reconnection, authentication failure, lost session,
 * shutdown... go by email through the same SMTP as the QR Code (QRCODE_EMAIL_SMTP_*),
 * for when WhatsApp itself is not working. The same event does not
 * repeats before 5 minutes (avoids a flood in a reconnection loop).
 */
const ALERT_EMAIL_INTERVAL_MS = 5 * 60 * 1000;
const lastAlertEmail = new Map(); // event -> when it was sent

// Forgets the alerts already sent (the tests start from zero)
const cleanAlertsSent = () => lastAlertEmail.clear();

const smtpConfigured = () => ['QRCODE_EMAIL_SMTP_HOST', 'QRCODE_EMAIL_SMTP_USER', 'QRCODE_EMAIL_SMTP_TO']
    .every(v => process.env[v]?.trim());

const escapeHtml = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * @param {string|{key: string, vars?: object}} event    title (goes in the subject), e.g.: { key: 'connection.disconnectedTitle' }
 * @param {string} details  free text (reason, stack...)
 * @param {object} [o]
 * @param {boolean} [o.force] ignores the minimum interval (crash, shutdown)
 */
/*
 * `event`: the title, or { key, vars } (then the log is in English, whatever the bot's language).
 * `inReplyTo`: { messageId, references, subject } of a message to answer in the same conversation (Re: its subject).
 * `replies`: the replies go to the mailbox the bot reads (Reply-To), as with `inReplyTo`.
 */
async function alertPerEmail(event, details = '', { force = false, required = false, inReplyTo = null, replies = false } = {}) {
    const title = typeof event === 'string' ? event : t(event.key, event.vars);
    const logTitle = typeof event === 'string' ? event : t(event.key, event.vars, 'en_US');
    try {
        // Before the database loads, getSetting returns the default (on)
        if ((!required && !getSetting('zapbot.email.alerts')) || !smtpConfigured()) return;

        const now = Date.now();
        if (!force && now - (lastAlertEmail.get(logTitle) ?? 0) < ALERT_EMAIL_INTERVAL_MS) {
            printInfo(`E-mail alert '${logTitle}' not sent: repeated in less than 5 minutes.`);
            return;
        }
        lastAlertEmail.set(logTitle, now);

        const when = new Date().toLocaleString(language() === 'pt_BR' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo' });
        const phone = String(process.env.PHONE_NUMBER ?? '').split('@')[0].replace(/(\d{4})\d+(\d{4})$/, '$1XXXX$2');
        const lines = [
            [t('email.when'), when],
            [t('email.number'), phone || '-'],
            [t('email.version'), versionWithCommit()],
            ['🖥️ Host', os.hostname()],
            [t('email.noAr'), getBotUptime(BOT_START_TIME)],
            [`🛡️ ${t('email.antiPhishing')}`, process.env.QRCODE_EMAIL_SMTP_ANTIPHISHING || '-']
        ];

        const thread = inReplyTo?.messageId ? {
            inReplyTo: inReplyTo.messageId,
            references: [...(inReplyTo.references ?? []), inReplyTo.messageId],
            subject: /^\s*re\s*:/i.test(inReplyTo.subject ?? '') ? inReplyTo.subject : `Re: ${inReplyTo.subject || `[ZapBot] ${title}`}`
        } : { subject: `[ZapBot] ${title}` };
        const info = await transporter.sendMail({
            from: process.env.QRCODE_EMAIL_SMTP_FROM,
            to: process.env.QRCODE_EMAIL_SMTP_TO,
            replyTo: inReplyTo || replies ? replyBox() : undefined,
            ...thread,
            text: `${title}\n\n${details}\n\n${lines.map(([k, v]) => `${k}: ${v}`).join('\n')}`,
            html: `
                <h3>${escapeHtml(title)}</h3>
                ${details ? `<pre style="background:#f8f8f8;border:1px solid #ddd;padding:12px;white-space:pre-wrap;">${escapeHtml(details)}</pre>` : ''}
                <table style="border-collapse:collapse;">
                    ${lines.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;"><strong>${escapeHtml(k)}</strong></td><td>${escapeHtml(v)}</td></tr>`).join('')}
                </table>
            `
        });

        printInfo(`E-mail alert sent: ${logTitle}`);
        return info;
    } catch (err) {
        printError(`E-mail alert '${logTitle}' failed:`, err.message);
    }
}

// Can any email be sent (the destination comes from whoever calls)?
const smtpForSend = () => ['QRCODE_EMAIL_SMTP_HOST', 'QRCODE_EMAIL_SMTP_USER'].every(v => process.env[v]?.trim());

/**
 * Sends an email through the bot's SMTP (e.g.: the /defi alert), optionally with
 * attachments. Throws the SMTP error for whoever called to reply in the chat.
 * @param {object} o
 * @param {string[]} o.to
 * @param {Array<{filename: string, path: string}>} [o.attachments]
 */
async function sendEmail({ to: recipients, subject, text, html = null, attachments = [] }) {
    if (!smtpForSend()) throw new Error(t('email.notConfigured'));

    const antiPhishing = process.env.QRCODE_EMAIL_SMTP_ANTIPHISHING || '-';
    await transporter.sendMail({
        from: mailFrom(),
        to: recipients.join(', '),
        subject: `[ZapBot] ${subject}`,
        text: `${text}\n\n🛡️ ${t('email.antiPhishing')}: ${antiPhishing}`,
        // an HTML version (the /away digest): the anti-phishing phrase at its end too
        ...(html ? { html: html.replace(/<\/body>/i, `<p style="text-align:center;opacity:.6;font-size:12px">🛡️ ${escapeHtml(t('email.antiPhishing'))}: ${escapeHtml(antiPhishing)}</p></body>`) } : {}),
        ...(attachments.length ? { attachments } : {})
    });

    printInfo(`E-mail '${subject}' sent to ${recipients.join(', ')}`);
}

// A file as an attachment (e.g.: /backup -send)
const sendFilePerEmail = ({ to, subject, text, file, fileName: nameFile }) =>
    sendEmail({ to, subject, text, attachments: [{ filename: nameFile, path: file }] });

// Waits for the email to go out, but does not block shutdown if SMTP does not respond
async function leaveAlertBefore(event, details, ms) {
    let limit;

    try {
        await Promise.race([
            alertPerEmail(event, details, { force: true }),
            new Promise(r => { limit = setTimeout(r, ms); })
        ]);
    } finally {
        clearTimeout(limit);
    }
}

module.exports = {
    replyBox,
    smtpConfigured,
    rebuildTransport,
    mailFrom,
    startTls,
    escapeHtml,
    leaveAlertBefore,
    alertPerEmail,
    sendFilePerEmail,
    sendEmail,
    cleanAlertsSent,
    smtpForSend,
    transporter,
    checkSmtp
};

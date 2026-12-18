/*
 * WhatsApp connection: initialization, QR Code, connection events, restart and watchdog.
 */

const qrcode = require('qrcode');
const qrcodeTerminal = require('qrcode-terminal');

const { state } = require('./state');
const { client, messageToAdmins, messageToSelf, sendWaitingToSelf } = require('./client');
const { dbReady } = require('./db');
const { fillMentionsOld } = require('./mentions');
const { t } = require('./i18n');
const { alertPerEmail, transporter, escapeHtml, replyBox } = require('./email');
const { printDebug, printError, printInfo, printSuccess } = require('./log');
const { adminNotices, getSetting, isDebugMode, setSetting } = require('./settings');
const { versionWithCommit } = require('./version');
const { maskPhones } = require('./util/phone');
const { readDuration } = require('./util/when');
const { withContextDebug, bootCompleteLogs } = require('./debugContext');

// Reasons where restarting does not help: they need manual action.
// Another instance opened the session: restarting would take it back and forth. A logout (on the phone, or from the
// web) is different: the session is gone, and a restart brings a new QR Code to pair again
const NOT_RESTART = new Set(['CONFLICT']);
const LOGGED_OUT = new Set(['LOGOUT', 'UNPAIRED', 'UNPAIRED_IDLE']);

/*
 * Reconnection: if initialize fails (internet down: ERR_NAME_NOT_RESOLVED,
 * ERR_INTERNET_DISCONNECTED...), tries again by itself, with growing waits,
 * until it works. Before, a failure left the bot stopped forever: without
 * 'ready', the heartbeat thought it was just the boot and the watchdog did not look.
 * And if initialize goes through but 'ready' does not come within CONNECTION_MAX_MS (the page
 * opened and the network dropped in the middle), it restarts too, unless waiting for the QR Code.
 */
const WAITS_MS = [15, 30, 60, 120, 300].map(s => s * 1000);   // then, every 5 min
const CONNECTION_MAX_MS = 3 * 60 * 1000;

let newAttempt = null;     // the setTimeout of the next attempt
let reasonOriginal = null;    // what led to the 1st restart that failed (that of the following attempts)
let readyWatchdog = null;      // the setTimeout that waits for 'ready' after initialize

// Both timers do not hold the process (unref) and leave together (ready, tests)
function stopReconnection() {
    reasonOriginal = null;
    clearTimeout(newAttempt);
    clearTimeout(readyWatchdog);
    newAttempt = null;
    readyWatchdog = null;
}

function scheduleNewAttempt(reason, error) {
    const wait = WAITS_MS[Math.min(state.attempts, WAITS_MS.length - 1)];
    state.attempts++;
    state.outSince ??= Date.now();

    // A single email, on the 1st failure (with the internet down, it does not even go out: the "Reconectado" counts the rest)
    if (state.attempts === 1) {
        reasonOriginal = reason;
        alertPerEmail({ key: 'connection.failureRestartTitle' }, t('connection.failureRestartBody', { reason, error }));
    }

    printInfo(`♻️ Retrying to connect in ${wait / 1000}s (consecutive failures: ${state.attempts}).`);
    clearTimeout(newAttempt);
    newAttempt = setTimeout(() => {
        newAttempt = null;
        restartClient(t('connection.reasonNewAttempt', { n: state.attempts + 1, reason: reasonOriginal }));
    }, wait);
    newAttempt.unref?.();
}

// After an initialize that went through: if 'ready' does not come, restarts (except while waiting for the QR Code)
function watchReady() {
    clearTimeout(readyWatchdog);
    readyWatchdog = setTimeout(() => {
        readyWatchdog = null;
        if (state.ready || state.restarting || state.waitingQr) return;
        printError(`No connection ${CONNECTION_MAX_MS / 60000} min after starting: restarting the client.`);
        restartClient(t('connection.reasonNoReady', { min: CONNECTION_MAX_MS / 60000 }));
    }, CONNECTION_MAX_MS);
    readyWatchdog.unref?.();
}

/*
 * whatsapp-web.js' destroy() only closes a connected browser. A Chromium that
 * lost the connection (the watchdog case) but stays alive holds the userDataDir, and
 * every following initialize fails with "The browser is already running for...".
 */
function killBrowserOrphan() {
    const proc = client.pupBrowser?.process?.();
    if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
    printInfo(`Killing the orphan Chromium (PID ${proc.pid}).`);
    proc.kill('SIGKILL');
}

async function restartClient(reason) {
    if (state.restarting) {
        printInfo(`Restart ignored (already in progress). Reason: ${reason}`);
        return;
    }

    state.restarting = true;
    state.ready = false;
    printInfo(`♻️ Restarting client. Reason: ${reason}`);

    try {
        await client.destroy();
    } catch (e) {
        printError('destroy failed:', e.message);
    }
    killBrowserOrphan();

    await new Promise(r => setTimeout(r, 5000));

    let error = null;
    try {
        await client.initialize();
    } catch (e) {
        error = e;
        printError('initialize failed:', e.message, initializeWhere(e));
    } finally {
        state.restarting = false;
    }

    if (error) scheduleNewAttempt(reason, error.message);
    else watchReady();
}

// Watchdog (the check that WhatsApp responds lives in heartbeat.js): only watches a client that was already ready and is not restarting
async function watchBrowser() {
    if (!state.ready || state.restarting) return;

    if (!client.pupBrowser?.isConnected()) {
        alertPerEmail({ key: 'connection.browserCrashedTitle' }, t('connection.browserCrashedBody'));
        await restartClient(t('connection.reasonBrowser'));
    }
}

// Called in app.js
function startWatchdog() {
    setInterval(watchBrowser, 30000);
}

// Where an initialize stopped: the page it was on and the lines of whatsapp-web.js in the stack (a timeout alone
// does not say which wait it was)
function initializeWhere(err) {
    let page = '?';
    try { page = client.pupPage?.url?.() ?? '?'; } catch { /* the browser is gone */ }
    const stack = String(err?.stack ?? '').split('\n').filter(l => /whatsapp-web\.js[\\/]src/.test(l)).slice(0, 3).map(l => l.trim()).join(' | ');
    return `(page: ${page}${stack ? `; at: ${stack}` : ''})`;
}

/*
 * QR Code: where it shows up
 *   web:      always while the web interface is on, in Health (behind its login); the terminal and the email say
 *             so, with the direct address (<web>/qr)
 *   terminal: when the email is off (the default), or when the email fails (QRCODE_EMAIL_FALLBACK_TERMINAL)
 *   email:    QRCODE_EMAIL_ENABLE="true"
 *   QRCODE_WEB_ONLY="true": only the web; the terminal only says where it is. With the web off, it is ignored (the QR
 *   goes where it would without it): a QR that reaches nowhere would leave the bot waiting for a pairing nobody can do
 */
const envTrue = (name) => String(process.env[name] ?? '').trim().toLowerCase() === 'true';
// (loaded here: the web server loads a lot, and the QR only comes when there is no session)
const webShowsQr = () => require('./web/server').isWebRunning();
const webQrUrl = () => `${require('./web/server').webUrl()}/qr`;

let lastQrSent = null;
let qrEmailSending = false;
let qrEmailCounter = 0;

/*
 * WhatsApp renews the QR about every 20 s (the 1st lasts ~60 s): one email per code is ~180 an hour while nobody
 * pairs (a trip, a lost session at night). The wait gets the 1st email at once and then one per gap of
 * zapbot.email.qrReminders (the last gap repeats; empty: only the 1st). Kept across the restarts of the client,
 * reset on pairing.
 */
// pause*: the notice of the pause (or of a wait that starts paused), its conversation and the reminders after it
const qrEmails = { sent: 0, lastAt: 0, firstAt: 0, resumed: false, ids: [], pauseNoticed: false, pauseAt: 0, pauseThread: null, pauseReminders: 0 };
const PAUSE_RESET = { pauseNoticed: false, pauseAt: 0, pauseThread: null, pauseReminders: 0 };
const qrReminderGaps = () => (getSetting('zapbot.email.qrReminders') ?? [])
    .map(text => ({ text, ms: readDuration(text) })).filter(gap => gap.ms);
// The gap after the email number n (1 = the 1st), or null: no more emails in this wait
// For the logs: 20s, 12m 40s, 1h 5m
const shortDuration = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}`;
    return `${Math.floor(s / 3600)}h${Math.floor(s / 60) % 60 ? ` ${Math.floor(s / 60) % 60}m` : ''}`;
};
const qrGapAfter = (n) => { const gaps = qrReminderGaps(); return gaps.length ? gaps[Math.min(n, gaps.length) - 1] : null; };
/*
 * The replies to the QR emails (src/qrReplies.js): "stop" pauses them, "continue" brings them back. Checked by IMAP
 * on the codes of the wait, at most once a minute (every 2 while paused); only the replies after the last one
 * handled (a /set in between is not undone by an old reply). An IMAP failure never holds the QR.
 */
const qrReplies = { checkedAt: 0, handledUntil: 0, checking: false };
async function checkQrReplies(now = Date.now()) {
    const paused = getSetting('zapbot.email.qrPaused');
    if (!getSetting('zapbot.email.qrReplyControl') || !require('./imap').boxConfigured()) return;
    // Restarted while paused: no email of this wait yet, so it reads the replies from now on (to any QR email)
    if (!qrEmails.firstAt && paused) qrEmails.firstAt = now;
    if (!qrEmails.firstAt) return;
    if (qrReplies.checking || now - qrReplies.checkedAt < (paused ? 120_000 : 60_000)) return;
    Object.assign(qrReplies, { checking: true, checkedAt: now });
    try {
        const { decision, stale } = await require('./qrReplies').latestDecision(Math.max(qrReplies.handledUntil, qrEmails.firstAt) + 1, qrEmails.ids);
        // A word to an old QR email: says, in its conversation, that it was ignored and where to answer instead
        const old = stale.at(-1);
        if (old) {
            const lines = [t('connection.qrStaleBody', { word: require('./qrReplies').suggestion(old.kind)[0] }),
                webShowsQr() && t('connection.qrPausedWeb', { url: webQrUrl() })];
            await alertPerEmail({ key: 'connection.qrStaleTitle' }, lines.filter(Boolean).join('\n\n'), { force: true, required: true, inReplyTo: old });
        }
        if (!decision) return;
        qrReplies.handledUntil = decision.at;
        if (decision.kind === 'stop' && !paused) {
            await setSetting('zapbot.email.qrPaused', true);
            printInfo('QR Code emails paused: a reply asked to stop (zapbot.email.qrPaused)');
            const { suggestion } = require('./qrReplies');
            const lines = [t('connection.qrPausedBody'), webShowsQr() && t('connection.qrPausedWeb', { url: webQrUrl() }),
                t('connection.qrPausedResume', { words: suggestion('resume').join(', ') })];
            // in the same conversation as the reply that asked for it
            const info = await alertPerEmail({ key: 'connection.qrPausedTitle' }, lines.filter(Boolean).join('\n\n'), { force: true, required: true, inReplyTo: decision });
            if (info?.messageId) qrEmails.ids.push(info.messageId);
            pausedNoticeSent(info, { references: [...decision.references, decision.messageId], subject: decision.subject });
        } else if (decision.kind === 'resume' && paused) {
            await setSetting('zapbot.email.qrPaused', false);
            printInfo('QR Code emails resumed: a reply asked for them');
            Object.assign(qrEmails, { sent: 0, lastAt: 0, resumed: true }, PAUSE_RESET);
        }
    } catch (err) {
        printError('QR Code replies (IMAP):', err.message);
    } finally {
        qrReplies.checking = false;
    }
}

const qrEmailDue = (now = Date.now()) => {
    if (!qrEmails.sent) return true;
    const gap = qrGapAfter(qrEmails.sent);
    return Boolean(gap) && now - qrEmails.lastAt >= gap.ms;
};

let qrWaitStartedAt = 0;

// The pause notice went: the reminders count from it and answer in its conversation
function pausedNoticeSent(info, { references, subject }) {
    Object.assign(qrEmails, { pauseNoticed: true, pauseAt: Date.now(), pauseReminders: 0,
        pauseThread: info?.messageId ? { messageId: info.messageId, references, subject } : null });
}

// While paused and waiting: one reminder per zapbot.email.qrPausedReminder (12h; off: none), numbered, in the
// conversation of the pause notice, so nobody forgets a bot that waits for days
async function pausedReminder(now = Date.now()) {
    const every = getSetting('zapbot.email.qrPausedReminder');
    const gap = every === 'off' ? 0 : readDuration(String(every)) ?? 0;
    if (!gap || now - qrEmails.pauseAt < gap) return;
    const n = qrEmails.pauseReminders + 1;
    Object.assign(qrEmails, { pauseAt: now, pauseReminders: n });
    const { suggestion } = require('./qrReplies');
    const lines = [t('connection.qrPausedReminderBody', { since: require('./log').getBotUptime(qrWaitStartedAt) }),
        webShowsQr() && t('connection.qrPausedWeb', { url: webQrUrl() }),
        t('connection.qrPausedResume', { words: suggestion('resume').join(', ') })];
    printInfo(`QR Code emails paused: reminder #${n} (zapbot.email.qrPausedReminder ${every})`);
    const info = await alertPerEmail({ key: 'connection.qrPausedReminderTitle', vars: { n } }, lines.filter(Boolean).join('\n\n'),
        { force: true, required: true, replies: true, inReplyTo: qrEmails.pauseThread });
    // a "continue" to the reminder counts (an empty list already takes a reply to any QR email: kept empty)
    if (info?.messageId && qrEmails.ids.length) qrEmails.ids.push(info.messageId);
}
function qrEmailStatus(emailEnabled) {
    if (!emailEnabled) return 'off (QRCODE_EMAIL_ENABLE)';
    if (getSetting('zapbot.email.qrPaused')) return 'paused (zapbot.email.qrPaused)';
    if (qrEmailDue()) return `going now (number ${qrEmails.sent + 1} of this wait)`;
    const gap = qrGapAfter(qrEmails.sent);
    if (!gap) return `${qrEmails.sent} sent, no more reminders (zapbot.email.qrReminders)`;
    return `${qrEmails.sent} sent, next in ${shortDuration(qrEmails.lastAt + gap.ms - Date.now())}`;
}

client.on('qr', async (qr) => {
    // Waiting for someone to read the QR: the 'ready' watcher does not restart (the QR would change on every restart)
    const firstOfTheWait = !state.waitingQr;
    state.waitingQr = true;
    if (firstOfTheWait) qrWaitStartedAt = Date.now();
    // The web shows the current one (Health): WhatsApp renews it about every 20 s, each one with its number
    const previous = state.qr;
    state.qr = { code: qr, at: Date.now(), count: previous?.code === qr ? previous.count : (previous?.count ?? 0) + 1 };
    const web = webShowsQr();
    const renewed = previous?.code !== qr;
    if (web && firstOfTheWait) {
        // The phones with the notices of the connection on: a click opens Health, where the QR is
        require('./webPush').pushNotice('connection', { title: t('connection.qrPushTitle'), body: t('connection.qrPushBody'), url: '/?view=health', tag: 'qr', urgent: true });
    }

    // Only the web: the terminal says where it is (one line per code), and nothing else is drawn nor sent
    if (envTrue('QRCODE_WEB_ONLY')) {
        if (web) {
            if (renewed) printInfo(`QR Code #${state.qr.count}: sent only to the web (QRCODE_WEB_ONLY): ${webQrUrl()}`);
            return;
        }
        if (firstOfTheWait) printError('QR Code: QRCODE_WEB_ONLY is true, but the web interface is off: it goes to the terminal (or the email) instead');
    }

    const currentdatetimeday =
        new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo', hour12: false }) + ' BRT';

    const emailEnabled = String(process.env.QRCODE_EMAIL_ENABLE).trim().toLowerCase() === 'true';

    // One line per code: how long the wait is and what happens to the email
    if (renewed) printInfo(`QR Code #${state.qr.count}: waiting for ${shortDuration(Date.now() - qrWaitStartedAt)}; email ${qrEmailStatus(emailEnabled)}`);

    // Diagnostic: a QR after already authenticating indicates a lost session.
    if (state.authenticatedAt > 0 || state.lastOutage) {
        printError(
            '⚠️ QR received AFTER authentication.',
            `lastDisconnect=${state.lastOutage} restarting=${state.restarting} ready=${state.ready}`
        );
        const lines = [
            t('connection.sessionLostBody', { reason: state.lastOutage ?? '-' }),
            t(emailEnabled ? 'connection.sessionLostEmail' : 'connection.sessionLostTerminal'),
            web ? t('connection.qrPausedWeb', { url: webQrUrl() }) : null
        ];
        alertPerEmail({ key: 'connection.sessionLostTitle' }, lines.filter(Boolean).join('\n'));
    }

    if (!emailEnabled) {
        printInfo(`QR Code received at (${currentdatetimeday}), scan it please`);
        qrcodeTerminal.generate(qr, { small: true });
        if (web) printInfo(`QR Code #${state.qr.count}: also on the web: ${webQrUrl()}`);
        return;
    }

    // Ignores the same QR already sent and simultaneous sends
    if (qr === lastQrSent || qrEmailSending) return;
    await checkQrReplies();
    if (getSetting('zapbot.email.qrPaused')) {
        // A wait that starts paused (a restart, a lost session): says so once, in the log and by email
        if (!qrEmails.pauseNoticed) {
            printInfo('⚠️ QR Code emails are paused (zapbot.email.qrPaused): the bot waits for the QR without emailing it. Reply "continue" to a QR email, pair on the web, or /set zapbot.email.qrPaused off');
            const { suggestion } = require('./qrReplies');
            const lines = [t('connection.qrStillPausedBody'), webShowsQr() && t('connection.qrPausedWeb', { url: webQrUrl() }),
                t('connection.qrPausedResume', { words: suggestion('resume').join(', ') })];
            // not in qrEmails.ids: while paused after a restart, a reply to any QR email counts (yesterday's notice too)
            const title = t('connection.qrStillPausedTitle');
            const info = await alertPerEmail({ key: 'connection.qrStillPausedTitle' }, lines.filter(Boolean).join('\n\n'), { force: true, required: true, replies: true });
            pausedNoticeSent(info, { references: [], subject: `[ZapBot] ${title}` });
        } else await pausedReminder();
        printDebug(`QR Code #${state.qr.count}: no email (zapbot.email.qrPaused)`);
        return;
    }
    // Not yet the time of the next reminder: the web (and the link of the last email) has the current code
    if (!qrEmailDue()) {
        printDebug(`QR Code #${state.qr.count}: no email (${qrEmails.sent} sent in this wait; zapbot.email.qrReminders)`);
        return;
    }

    qrEmailSending = true;

    try {
        const myantiphishing = process.env.QRCODE_EMAIL_SMTP_ANTIPHISHING;
        const pngBuffer = await qrcode.toBuffer(qr, { type: 'png', width: 300 });
        const phoneNumber = process.env.PHONE_NUMBER.split('@')[0];
        const maskPhone = phoneNumber.replace(/(\d{4})\d+(\d{4})$/, '$1XXXX$2');

        // The real counter is only updated after SMTP succeeds
        const nextQrEmailCounter = qrEmailCounter + 1;
        const nextGap = qrGapAfter(qrEmails.sent + 1);
        // Replying pauses them (zapbot.email.qrReplyControl): the words of the bot's language
        const canPause = getSetting('zapbot.email.qrReplyControl') && require('./imap').boxConfigured();
        const pauseHint = canPause ? t('connection.qrPauseHint', { words: require('./qrReplies').suggestion('stop').join(', ') }) : '';

        const info = await transporter.sendMail({
            from: process.env.QRCODE_EMAIL_SMTP_FROM,
            to: process.env.QRCODE_EMAIL_SMTP_TO,
            replyTo: canPause ? replyBox() : undefined,
            subject: `[ZapBot] ${t('connection.qrSubject')}`,
            html: `
                <table width="50%" style="background:#f8f8f8;border:1px solid #dddddd;border-radius:5px;">
                    <tr>
                        <td style="padding:12px;">
                            <strong>${t('connection.qrCode')}</strong>
                            <span style="color:#d9534f;font-weight:bold;">#${nextQrEmailCounter}</span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:12px;">
                            <strong>${t('connection.qrPhone')}</strong>
                            <span style="color:#d9534f;font-weight:bold;">${maskPhone}</span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:12px;">
                            <strong>${t('email.antiPhishing')}:</strong>
                            <span style="color:#d9534f;font-weight:bold;">${myantiphishing}</span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:12px;">
                            <strong>${t('connection.qrGeneratedAt')}</strong>
                            <span style="color:#000000;font-weight:bold;">${currentdatetimeday}</span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:12px;background:#fff3cd;border:1px solid #ffeeba;">
                            ${qrEmails.resumed ? `<strong>${t('connection.qrResumed')}</strong><br><br>` : ''}
                            <strong>${t('connection.qrAttention')}</strong>
                            ${t('connection.qrReplaces')} ${t(web ? 'connection.qrExpiresWeb' : 'connection.qrExpires')}
                            ${nextGap ? t('connection.qrNext', { when: nextGap.text }) : t('connection.qrNoMore')}
                            ${pauseHint ? `<br><br>${escapeHtml(pauseHint)}` : ''}
                        </td>
                    </tr>
                    ${web ? `<tr>
                        <td style="padding:12px;">
                            <strong>${t('connection.qrAlsoWeb')}</strong>
                            <a href="${escapeHtml(webQrUrl())}">${escapeHtml(webQrUrl())}</a>
                        </td>
                    </tr>` : ''}
                    <tr>
                        <td style="padding:12px;">
                            <strong>${t('connection.qrScan')}</strong>
                            <br><br>
                            <img src="cid:qrcode">
                        </td>
                    </tr>
                </table>
            `,
            attachments: [
                {
                    filename: `qrcode-${nextQrEmailCounter}.png`,
                    content: pngBuffer,
                    cid: 'qrcode'
                }
            ]
        });

        lastQrSent = qr;
        qrEmailCounter = nextQrEmailCounter;
        Object.assign(qrEmails, { sent: qrEmails.sent + 1, lastAt: Date.now(), firstAt: qrEmails.firstAt || Date.now(), resumed: false });
        if (info.messageId) qrEmails.ids.push(info.messageId);

        printInfo(
            `QR Code #${state.qr.count} received at (${currentdatetimeday}) and sent to '${process.env.QRCODE_EMAIL_SMTP_TO}' (email #${qrEmailCounter}, messageId=${info.messageId})`
        );
        if (web) printInfo(`QR Code #${state.qr.count}: also on the web: ${webQrUrl()}`);
    } catch (err) {
        printError('Error sending QR by e-mail:', err);

        // Without the email the QR would reach nowhere: shows it in the terminal (default on)
        if (String(process.env.QRCODE_EMAIL_FALLBACK_TERMINAL ?? 'true').trim().toLowerCase() !== 'false') {
            printInfo(`QR Code received at (${currentdatetimeday}), e-mail failed, scan it please`);
            qrcodeTerminal.generate(qr, { small: true });
        }
    } finally {
        qrEmailSending = false;
    }
});

/*
 * Connection events
 */
client.on('authenticated', () => {
    printSuccess('🔐 Whatsapp authentication success!');
    state.authenticatedAt = Date.now();
    state.waitingQr = false;
    state.qr = null;
    Object.assign(qrEmails, { sent: 0, lastAt: 0, firstAt: 0, resumed: false, ids: [] }, PAUSE_RESET);
    Object.assign(qrReplies, { handledUntil: 0, checkedAt: 0 });
    lastQrSent = null;
    if (getSetting('zapbot.email.qrPaused')) setSetting('zapbot.email.qrPaused', false).catch(() => {});

    if (!isDebugMode()) return;

    const page = client.pupPage;

    if (!page) {
        printDebug('[WA] pupPage not available yet');
        return;
    }

    page.on('console', msg => printDebug('[BROWSER]', msg.type(), msg.text()));
    page.on('pageerror', err => printDebug('[BROWSER PAGE ERROR]', err));
    page.on('error', err => printDebug('[BROWSER ERROR]', err));
    page.on('requestfailed', request => {
        printDebug('[BROWSER REQUEST FAILED]', request.url(), request.failure()?.errorText);
    });

    setTimeout(async () => {
        try {
            const debug = await client.pupPage.evaluate(() => ({
                href: location.href,
                title: document.title,
                readyState: document.readyState,
                WWebJS: typeof window.WWebJS,
                Store: typeof window.Store,
                AuthStore: typeof window.AuthStore,
                requireExists: typeof window.require,
                webpackChunk: typeof window.webpackChunkwhatsapp_web_client
            }));

            printDebug('[WA DEBUG]', debug);
        } catch (err) {
            printDebug('[WA DEBUG ERROR]', err);
        }
    }, 5000);
});

client.on('disconnected', async (reason) => {
    state.ready = false;
    state.authenticatedAt = 0;
    state.lastOutage = reason;
    printInfo(`💥 WhatsApp disconnected: ${reason}`);

    if (NOT_RESTART.has(String(reason))) {
        printError(`Reason '${reason}' needs manual action (another instance or revoked session). Not restarting in a loop.`);
        alertPerEmail({ key: 'connection.disconnectedManualTitle' }, t('connection.disconnectedManualBody', { reason }));
        return;
    }

    if (LOGGED_OUT.has(String(reason))) {
        printInfo(`WhatsApp logged out (${reason}): restarting for a new QR Code`);
        alertPerEmail({ key: 'connection.logoutTitle' }, t('connection.logoutBody', { reason }));
    } else {
        alertPerEmail({ key: 'connection.disconnectedTitle' }, t('connection.disconnectedBody', { reason }));
    }

    await restartClient(`disconnected: ${reason}`);
});

/**
 * Logs WhatsApp out (the bot leaves the linked devices of the account) and restarts, for a new QR Code: the
 * "Disconnect" of the web (Health). The session is gone for good: pairing again needs the phone.
 */
async function logoutWhatsApp(who = 'web') {
    printInfo(`WhatsApp: logout asked by ${who}`);
    alertPerEmail({ key: 'connection.logoutTitle' }, t('connection.logoutBody', { reason: `logout (${who})` }));
    state.ready = false;
    state.authenticatedAt = 0;
    state.lastOutage = 'LOGOUT';
    try {
        await client.logout();
    } catch (err) {
        printError('WhatsApp: logout failed (the restart clears the session anyway):', err.message);
    }
    await restartClient(`logout (${who})`);
}

/*
 * After a logout, whatsapp-web.js reloads the page by itself and waits 30 s for it; when it does not come, that wait
 * rejects in nobody's hands and used to end the process ("💥 Crash"). The bot is restarting the client already: it is
 * only logged (src/process.js asks here first).
 */
function isWhatsAppReloadTimeout(err) {
    return !state.ready && err?.name === 'TimeoutError' && /whatsapp-web\.js[\\/]src[\\/]Client\.js/.test(String(err?.stack ?? ''));
}

// The sync after a (re)connect: while it runs, WhatsApp holds the sends (src/client.js says when one waits)
client.on('loading_screen', (percent, message) => {
    printInfo(`[WA] loading_screen: ${percent}% - ${message}`);
    if (percent < 100) {
        state.syncing = { since: state.syncing?.since ?? Date.now(), percent };
        return;
    }
    endSync();
});

function endSync() {
    if (!state.syncing) return;
    printInfo(`[WA] synced in ${Math.round((Date.now() - state.syncing.since) / 1000)}s`);
    state.syncing = null;
}

client.on('auth_failure', msg => {
    printError('[WA] auth_failure:', msg);
    alertPerEmail({ key: 'connection.authFailureTitle' }, `auth_failure: ${msg}`);
});

// States in which WhatsApp Web stopped working for this session
const STATES_PROBLEM = new Set(['CONFLICT', 'UNPAIRED', 'UNPAIRED_IDLE', 'DEPRECATED_VERSION', 'PROXYBLOCK', 'SMB_TOS_BLOCK', 'TOS_BLOCK', 'UNLAUNCHED']);

client.on('change_state', state => {
    printInfo(`[WA STATE]=${state}`);
    if (STATES_PROBLEM.has(state)) alertPerEmail({ key: 'connection.stateTitle', vars: { state } }, t('connection.stateBody', { state }));
});

let jaStayedReady = false;

client.on('ready', () => withContextDebug({ noFilter: true }, async () => {
    state.ready = true;
    endSync();
    state.waitingQr = false;
    state.qr = null;
    const dropReason = state.lastOutage;
    state.lastOutage = null;

    // Connected: the attempts stop, and the email says how long it was out
    const { attempts, outSince: outsideSince } = state;
    state.attempts = 0;
    state.outSince = null;
    stopReconnection();
    const minutesOutside = outsideSince ? Math.max(1, Math.round((Date.now() - outsideSince) / 60000)) : 0;
    const outsidePer = outsideSince
        ? t('connection.outFor', { min: minutesOutside, n: attempts })
        : null;

    // The settings come from the database: warns right at boot if the bot is off or only you use it
    await dbReady;
    // a function: each one who gets the notice reads it in their language
    const listNotices = () => [
        getSetting('bot.paused') && t('connection.noticeOff'),
        !getSetting('bot.users').length &&
            t('connection.noticeOnlyYou')
    ].filter(Boolean);

    printSuccess(`🤖 ZapBot ${versionWithCommit()} ready! Reporting to ${process.env.PHONE_NUMBER}`);
    const { isWebRunning, webUrl } = require('./web/server'); // here: it loads the client and the database, like this file
    // the first ready after a crash (the process came back up): the startup notice tells why it went down
    const crash = jaStayedReady ? null : require('./process').crashBeforeBoot();
    if (crash) crash.signature = maskPhones(crash.signature);
    const crashLine = () => (crash ? `\n${t('connection.afterCrash', { reason: crash.signature })}` : '');
    const web = () => (isWebRunning() ? `\n${t('connection.web', { url: webUrl() })}${require('./web/alert').logOnlyNotice()}` : '');
    const notices = () => listNotices().map(a => ` ${a}`).join('');
    const initialized = (withCrash = true) => `${t('connection.initialized', { version: versionWithCommit(), notices: notices() })}${withCrash ? crashLine() : ''}${web()}`;
    messageToSelf(initialized())
        // then the notices that came while it was not ready (an access to the web page during the boot)
        .then(() => sendWaitingToSelf())
        // and to the admins (bot.admins.notify), each in their language: startup, the crash, or both
        .then(async () => {
            // (each admin by their own choice too, /bot -notify): the crash rides on the startup notice, or goes alone
            await messageToAdmins('startup', (phone) => initialized(adminNotices(phone).includes('crash')));
            if (crash) {
                const gotStartup = getSetting('bot.admins').filter(p => adminNotices(p).includes('startup'));
                await messageToAdmins('crash', () => t('connection.afterCrash', { reason: crash.signature }), { skip: gotStartup });
            }
        });

    alertPerEmail({ key: jaStayedReady ? 'connection.reconnectedTitle' : 'connection.startedTitle' },
        [jaStayedReady ? (dropReason ? t('connection.connectedAgainOutage', { reason: dropReason }) : t('connection.connectedAgain')) : t('connection.connected'),
         outsidePer, ...listNotices()].filter(Boolean).join('\n'));
    if (!jaStayedReady) {
        // In the background: the mention ids of messages stored before they existed
        fillMentionsOld().catch(err => printError('[Mentions] Error filling in the old ones:', err.message));
        // and the audio of the sound stickers of the last days still without it (WhatsApp Web loads the chats first)
        setTimeout(() => require('./soundSticker').recoverStickerSounds()
            .catch(err => printError('[Sound stickers] Error recovering the audio:', err.message)), 60_000).unref?.();
    }
    jaStayedReady = true;
    // SMTP may finish later: the context keeps this notice visible without delaying the filter.
    bootCompleteLogs();
}));

/*
 * Initialization
 */
async function startBot() {
    try {
        printInfo('Starting WhatsApp authentication...');
        await client.initialize();
        watchReady();
    } catch (error) {
        printError('Error caught during initialization:', error.message, initializeWhere(error));

        // Closes the old browser if it was partially opened
        try {
            printInfo('Closing pending browser instances...');
            await client.destroy();
        } catch {
            printInfo('No active browser to destroy.');
        }
        killBrowserOrphan();

        if (error.message.includes('Execution context was destroyed') || error.message.includes('browser is already running')) {
            printInfo('Restarting the initialization process in 5 seconds...');
            setTimeout(startBot, 5000);
            return;
        }

        // Any other error (e.g.: no internet at boot): tries again, with growing waits
        scheduleNewAttempt(t('connection.reasonInitialization'), error.message);
    }
}

module.exports = {
    CONNECTION_MAX_MS,
    WAITS_MS,
    startBot,
    startWatchdog,
    stopReconnection,
    restartClient,
    logoutWhatsApp,
    isWhatsAppReloadTimeout
};

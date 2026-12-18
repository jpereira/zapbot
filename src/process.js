/*
 * Process shutdown: crash (unhandled exception/promise) and signals (docker stop, Ctrl+C), with an email alert.
 */

const fs = require('fs');
const path = require('path');

const { CACHE_DIR } = require('./constants');
const { leaveAlertBefore } = require('./email');
const { printError, printInfo } = require('./log');

/*
 * The same crash over and over (a loop: Docker brings the bot up, it crashes again) sends one email per hour, not one
 * per restart: the last crash is kept in a file (memory does not survive the exit). The next email after the hour
 * says how many it skipped.
 */
const CRASH_FILE = path.join(CACHE_DIR, 'last-crash.json');
const CRASH_EMAIL_EVERY_MS = 60 * 60_000;

function crashEmailDue(signature, now = Date.now()) {
    let last = null;
    try { last = JSON.parse(fs.readFileSync(CRASH_FILE, 'utf8')); } catch { /* none yet, or unreadable: email */ }
    const same = last?.signature === signature;
    const due = !same || now - last.at >= CRASH_EMAIL_EVERY_MS;
    const skipped = same ? last.skipped ?? 0 : 0;
    // last: this crash (at: the last one emailed); told: the next startup notice tells it
    const next = due ? { signature, at: now, last: now, skipped: 0 } : { ...last, last: now, skipped: skipped + 1, told: false };
    try { fs.writeFileSync(CRASH_FILE, JSON.stringify(next)); } catch { /* read-only cache: email as before */ }
    return { due, skipped, since: last?.at };
}

/*
 * The crash that took the bot down right before this boot (in the last 15 minutes, not told yet): the startup notice
 * tells it in WhatsApp, to you and to the admins (bot.admins.notify crash), who get no email. Told once: marked in the
 * file.
 * @returns {{ signature: string, at: number }|null}
 */
const CRASH_TOLD_WITHIN_MS = 15 * 60_000;
function crashBeforeBoot(now = Date.now()) {
    let last;
    try { last = JSON.parse(fs.readFileSync(CRASH_FILE, 'utf8')); } catch { return null; }
    if (!last?.signature || last.told || now - (last.last ?? last.at ?? 0) > CRASH_TOLD_WITHIN_MS) return null;
    try { fs.writeFileSync(CRASH_FILE, JSON.stringify({ ...last, told: true })); } catch { /* read-only: told again */ }
    return { signature: last.signature, at: last.last ?? last.at };
}

/*
 * Crash: Node would already end the process on an exception or rejected promise without
 * handling; here we only warn beforehand. Docker (restart: unless-stopped) brings it up again.
 */
let closing = false;

async function closePerCrash(type, err) {
    // whatsapp-web.js reloading its page after a logout, past its 30 s: the restart of the client takes over
    if (type === 'unhandledRejection' && require('./connection').isWhatsAppReloadTimeout(err)) {
        printError('WhatsApp: the page did not reload in 30 s after the logout; the restart of the client takes over:', err.message);
        return;
    }
    printError(`💥 ${type}:`, err);
    if (closing) return;
    closing = true;

    const signature = `${type}: ${String(err?.message ?? err).split('\n')[0]}`.slice(0, 300);
    const { due, skipped, since } = crashEmailDue(signature);
    if (due) {
        const repeated = skipped ? `Repeated ${skipped} more time(s) since ${new Date(since).toISOString()}, without email.\n\n` : '';
        await leaveAlertBefore('💥 Crash', `${repeated}${type}\n\n${err?.stack || err}`, 10000);
    } else {
        printInfo(`💥 Crash email not sent: the same crash as ${Math.round((Date.now() - since) / 60_000)} min ago (one email per hour; ${skipped + 1} skipped)`);
    }
    process.exit(1);
}

// Called in app.js, before anything
function installClosing() {
    process.on('uncaughtException', err => closePerCrash('uncaughtException', err));
    process.on('unhandledRejection', err => closePerCrash('unhandledRejection', err));

    // docker stop / restart / Ctrl+C
    for (const signal of ['SIGTERM', 'SIGINT']) {
        process.on(signal, async () => {
            if (closing) return;
            closing = true;

            printInfo(`🛑 ${signal} received, shutting down.`);
            await leaveAlertBefore('🛑 Bot stopped', `Signal ${signal} (docker stop/restart or Ctrl+C).`, 5000);
            process.exit(0);
        });
    }
}

module.exports = {
    crashBeforeBoot,
    crashEmailDue,
    installClosing
};

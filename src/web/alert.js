/*
 * The web interface warns the owner in WhatsApp (the chat with yourself) when someone gets a password wrong: the
 * login or the password of a protected tag. A burst from the same address is joined into one notice (the first one
 * goes at once; the next ones inside the window are counted and told in the following notice).
 *
 * It also warns when someone opens the login page at all ('access'): one notice per address every 10 minutes, and no
 * more than 5 notices in 10 minutes in total (the rest is only counted and told in the next one), so a scan or a
 * flood of requests does not flood your WhatsApp.
 *
 * A right login is told too ('login'), each one. And all of them go to the admins as well (bot.admins.notify web), each
 * in their language; the setup link never does (it gives the access: only the log and your email).
 *
 * zapbot.web.alertsLogOnly on (or ZAPBOT_WEB_ALERTS_LOG_ONLY=true): every notice of the web stays in the log only: no
 * private chat, no email, no push.
 */

const webPush = require('../webPush');
const { messageToAdmins, messageToSelf } = require('../client');
const { printInfo } = require('../log');
const { envOuSetting } = require('../settings');
const { inLanguage, inOwnerLanguage, t } = require('../i18n');

const logOnly = () => envOuSetting('ZAPBOT_WEB_ALERTS_LOG_ONLY', 'zapbot.web.alertsLogOnly');

/**
 * A notice of the web: always in the log (in English); unless zapbot.web.alertsLogOnly, also in your private chat (in
 * your language), in the one of each admin (bot.admins.notify web), and in the push and the email when asked.
 * @param {string|function(): string} write  a function writes it in each language (t inside it); a string goes as is
 * @param {{ push?: boolean, email?: boolean }} where
 */
async function toOwner(write, { push = false, email = false } = {}) {
    const render = typeof write === 'function' ? write : () => write;
    printInfo(`Web: ${inLanguage('en_US', render).replace(/\n/g, ' ')}`);
    if (logOnly()) return;
    const text = inOwnerLanguage(render);
    if (push) webPush.pushNotice('web', { title: '🌐 ZapBot web', body: text.replace(/[*_~`]/g, ''), url: '/', urgent: true });
    if (email) require('../email').alertPerEmail('🔐 ZapBot web', text, { force: true }).catch(() => {});
    await messageToSelf(text);
    await messageToAdmins('web', render);
}

// zapbot.web.alertsLogOnly on: a line for the startup message saying the notices stay in the log, and how to get them
// back (by the env when it is the one deciding, else by the setting); '' when they go out as usual
function logOnlyNotice() {
    if (!logOnly()) return '';
    const how = process.env.ZAPBOT_WEB_ALERTS_LOG_ONLY?.trim() ? 'ZAPBOT_WEB_ALERTS_LOG_ONLY=false (config/default.env)' : '/set zapbot.web.alertsLogOnly off';
    return `\n${t('connection.webLogOnly', { how })}`;
}

const WINDOW_MS = 15_000;
const last = new Map(); // "kind:address" → { at, skipped }

const ACCESS_ADDRESS_MS = 10 * 60_000; // the same address is told once in this time
const ACCESS_TOTAL_MS = 10 * 60_000;
const ACCESS_TOTAL_MAX = 5;            // notices of access in the window, from any address
const MAX_TRACKED = 500;               // addresses kept (a scan from many addresses does not grow the memory)
let total = { since: 0, sent: 0 };
let hidden = 0;                        // accesses not told because of the limit above

const agentLine = ({ agent }) => (agent ? `\n🖥️ ${agent}` : '');

/**
 * @param {'wrong'|'blocked'|'wrongTag'|'blockedTag'|'access'|'login'} kind
 * @param {object} vars  address, attempt, max, minutes, tag, login, agent
 * @returns {Promise<boolean>} true if a message went out
 */
async function notifyWeb(kind, vars) {
    const key = `${kind}:${vars.address}`;
    const now = Date.now();
    const entry = last.get(key);
    if (kind === 'access') return notifyAccess(key, entry, now, vars);
    // A block always tells; the wrong ones of a burst are only counted
    if (kind.startsWith('wrong') && entry && now - entry.at < WINDOW_MS) {
        entry.skipped += 1;
        return false;
    }
    const skipped = entry?.skipped;
    remember(key, now);
    const shown = { ...vars, agent: agentLine(vars) };
    await toOwner(() => t(`web.alert.${kind}`, shown) + (skipped ? t('web.alert.more', { n: skipped }) : ''), { push: true });
    return true;
}

function remember(key, now) {
    last.delete(key);
    last.set(key, { at: now, skipped: 0 });
    if (last.size > MAX_TRACKED) last.delete(last.keys().next().value);
}

async function notifyAccess(key, entry, now, vars) {
    // The same address: counted, told in its next notice
    if (entry && now - entry.at < ACCESS_ADDRESS_MS) {
        entry.skipped += 1;
        return false;
    }
    if (now - total.since >= ACCESS_TOTAL_MS) total = { since: now, sent: 0 };
    if (total.sent >= ACCESS_TOTAL_MAX) {
        hidden += 1;
        return false;
    }
    total.sent += 1;
    const [skipped, notTold] = [entry?.skipped, hidden];
    hidden = 0;
    remember(key, now);
    await toOwner(() => t('web.alert.access', { address: vars.address, agent: agentLine(vars) })
        + (skipped ? t('web.alert.accessMore', { n: skipped }) : '') + (notTold ? t('web.alert.accessHidden', { n: notTold }) : ''), { push: true });
    return true;
}

const reset = () => {
    last.clear();
    total = { since: 0, sent: 0 };
    hidden = 0;
};

module.exports = { logOnly, logOnlyNotice, notifyWeb, reset, toOwner };

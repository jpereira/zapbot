/*
 * /bot -login <password>: whoever is an outsider becomes admin (bot.admins) with the owner's password.
 * The password is never in the clear: the 'bot.login' setting stores "scrypt$salt$hash" (scrypt with salt
 * random). The owner sets it with /bot -passwd <password> (or off) and is notified of each access
 * (WhatsApp and email). Get it wrong too often and the number is blocked for a while.
 */

const { messageToAdmins, messageToSelf } = require('./client');
const { dbRun } = require('./db');
const { checkPassword, createHash } = require('./util/password');
const { alertPerEmail } = require('./email');
const { printInfo } = require('./log');
const { attemptFor } = require('./util/attempts');
const { getSetting, setSetting } = require('./settings');
const { inOwnerLanguage, t } = require('./i18n');

const MAX_ERRORS = 5;
const BLOCK_MS = 15 * 60 * 1000;
const PASSWORD_MIN = 8;

// number → { errors, until }
const attempts = new Map();

// What comes after "-login": the password (the rest of the line, may have spaces)
function loginPassword(args) {
    const m = /^\s*-login(?:\s+([\s\S]*?))?\s*$/i.exec(String(args ?? ''));
    return m ? (m[1] ?? '') : null;
}

// The owner sets (or, with "off", deletes) the password
async function definePassword(password) {
    if (/^off$/i.test(password)) {
        await setSetting('bot.login', '');
        return t('login.off');
    }
    if (password.length < PASSWORD_MIN) return t('login.passwordShort', { min: PASSWORD_MIN });
    await setSetting('bot.login', createHash(password));
    return t('login.passwordSaved');
}

// Deletes the password from the messages database (the bot stores every body before handling the command)
const hideInDb = (id) =>
    dbRun("UPDATE messages SET body = '/bot -login ***' WHERE id = ?", [id]).catch(() => {});

/**
 * Tries the login of an outsider. Returns the reply text.
 * @param {{ number: string, name: string, password: string, isGroup: boolean }} o
 */
async function tryLogin({ number, name, password, isGroup }) {
    if (isGroup) return t('login.onlyPrivate');
    const saved = getSetting('bot.login');
    if (!saved) return t('login.disabled');
    if (!number) return t('login.noNumber');
    if (!password) return t('login.usage');

    const tent = attemptFor(attempts, number, BLOCK_MS);
    if (!tent || tent.active) return t('login.manyAttempts', { min: 1 });
    if (tent.until > Date.now()) return t('login.manyAttempts', { min: Math.ceil((tent.until - Date.now()) / 60000) });

    tent.active = true;
    let valid;
    try {
        valid = await checkPassword(password, saved);
    } finally {
        tent.active = false;
    }
    if (valid === null) return t('login.manyAttempts', { min: 1 });
    if (!valid) {
        tent.errors += 1;
        if (tent.errors >= MAX_ERRORS) {
            tent.errors = 0;
            tent.until = Date.now() + BLOCK_MS;
            // to you: in your language, not the one of whoever tried
            await inOwnerLanguage(() => notifyOwner('login.blockedTitle', 'login.blockedBody',
                { name, number, errors: MAX_ERRORS, min: BLOCK_MS / 60000 }));
        }
        printInfo(`/bot -login: wrong password from ${name} (+${number})`);
        return t('login.passwordWrong');
    }

    attempts.delete(number);
    const admins = getSetting('bot.admins');
    if (admins.includes(number)) return t('login.alreadyAdmin');
    await setSetting('bot.admins', [...admins, number]);
    await inOwnerLanguage(() => notifyOwner('login.newAdminTitle', 'login.newAdminBody', { name, number }));
    return t('login.pronto');
}

// To the owner (WhatsApp and email) in their language; the log in English
async function notifyOwner(titleKey, bodyKey, vars) {
    const [title, details] = [t(titleKey), t(bodyKey, vars)];
    printInfo(`${t(titleKey, {}, 'en_US')}: ${t(bodyKey, vars, 'en_US').split('\n')[0]}`);
    await messageToSelf(`${title}\n${details}`);
    await alertPerEmail({ key: titleKey }, details, { force: true });
    // and to the admins (bot.admins.notify login), each in their language; the new admin is one of them now: not to them
    await messageToAdmins('login', () => `${t(titleKey)}\n${t(bodyKey, vars)}`, { skip: [vars.number] });
}

module.exports = { checkPassword, createHash, definePassword, hideInDb, loginPassword, tryLogin };

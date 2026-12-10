/*
 * i18n: the bot language is the 'zapbot.lang' setting (en_US, the default, or pt_BR; /set zapbot.lang pt_BR).
 *
 * t('help.notFound', { cmd: '/x' })   → the current language catalog text, with {cmd} swapped
 * t('x.items', { n: 3 })               → plural: the catalog has { one: '...', other: '...' }
 *
 * The language of a message (zapbot.lang.byCountry, on by default): the one of whoever sent it, by the country code of
 * the phone (Portuguese-speaking countries: pt_BR; any other: en_US; no phone known, only the WhatsApp id: zapbot.lang).
 * events/messages.js opens a scope per message (withLanguageScope) and sets it (setSenderLanguage) once the sender is
 * known; t() inside it uses it. You (the owner) are zapbot.lang: your commands, your private chat, your email, and
 * what has no one behind it (schedules, alerts, the monitor, the log); the web: the page's. A notice to another chat
 * (a /bot +f or /watch destination, an agent of a flow) goes in the language of that chat (languageOfChat,
 * inLanguage), never in the one of whoever triggered it. A group, or a sender WhatsApp gives no phone of:
 * zapbot.lang. Off: zapbot.lang for everything.
 *
 * The catalogs are simple modules (src/locales/en_US.js and pt_BR.js, key → text). A missing key in the
 * language: en_US applies and, failing that, the key itself. The command text (-h, /help) lives in
 * src/commands/definitions/ (English) and src/locales/pt_BR/definitions/ (the translations): see
 * src/commands/localize.js. A test checks that both catalogs have the same keys and placeholders.
 */

const LANGUAGES = ['en_US', 'pt_BR'];
const DEFAULT = 'en_US';

// src/locales/<language>.js (help) + src/locales/<language>/*.js (one file per subject: command replies...)
const fs = require('fs');
const path = require('path');

function load(lang) {
    const catalog = { ...require(`./locales/${lang}`) };
    const dir = path.join(__dirname, 'locales', lang);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort() : [];
    for (const f of files) {
        for (const [key, text] of Object.entries(require(path.join(dir, f)))) {
            if (key in catalog) throw new Error(`i18n: repeated key in ${lang}/${f}: ${key}`);
            catalog[key] = text;
        }
    }
    return catalog;
}

const catalogs = { en_US: load('en_US'), pt_BR: load('pt_BR') };

// Brazil, Portugal, Angola, Mozambique, Cape Verde, Guinea-Bissau, São Tomé and Príncipe, East Timor, Macau
const PORTUGUESE_CODES = ['55', '351', '244', '258', '238', '245', '239', '670', '853'];
// null: no phone (a @lid WhatsApp does not give the number of): the scope keeps the setting's language
const languageForPhone = (phone) => {
    const digits = String(phone ?? '').replace(/\D/g, '');
    if (!digits) return null;
    return PORTUGUESE_CODES.some(code => digits.startsWith(code)) ? 'pt_BR' : 'en_US';
};

const { AsyncLocalStorage } = require('async_hooks');
const scope = new AsyncLocalStorage();
// lang: the scope's language from the start (the web: the one picked on the page), else the bot's
const withLanguageScope = (run, lang = null) => scope.run({ lang: LANGUAGES.includes(lang) ? lang : null }, run);
// The sender of the message in this scope (the phone, digits; null: not known): its language, when the rule is on
function setSenderLanguage(phone) {
    const store = scope.getStore();
    if (!store) return;
    store.lang = byCountryOn() ? languageForPhone(phone) : null;
}

const byCountryOn = () => {
    try {
        return require('./settings').getSetting('zapbot.lang.byCountry') !== false;
    } catch {
        return true;
    }
};
const settingLanguage = () => {
    try {
        return require('./settings').getSetting('zapbot.lang') ?? DEFAULT;
    } catch {
        return DEFAULT;
    }
};

// Your own id (the account of the bot): you are zapbot.lang, whatever your number
function isOwnChat(id) {
    try {
        const own = require('./client').client?.info?.wid;
        return Boolean(own && (id === own._serialized || id === own.user));
    } catch {
        return false; // no client (a script, the tests of i18n)
    }
}

/*
 * The language of a chat the bot writes to (not the one being answered): a private chat with a phone (@c.us) by its
 * country code; yours, a group, a channel or a @lid WhatsApp gives no phone of: the setting.
 * A notice that goes to someone else (a /bot +f destination, an agent) is written in theirs.
 */
function languageOfChat(chatId) {
    const id = String(chatId ?? '');
    if (!byCountryOn() || isOwnChat(id)) return settingLanguage();
    return languageForPhone(id.endsWith('@c.us') ? id.split('@')[0] : null) ?? settingLanguage();
}

// Runs fn in a language (the texts of a notice to another chat), the scope of the message around it untouched
const inLanguage = (lang, fn) => scope.run({ ...(scope.getStore() ?? {}), lang: LANGUAGES.includes(lang) ? lang : null }, fn);

// Your language (zapbot.lang): the notices that go to your private chat, your email, the push
const ownerLanguage = () => settingLanguage();
const inOwnerLanguage = (fn) => inLanguage(ownerLanguage(), fn);

// The language of the message being answered, else the setting (only read at the time of use: settings.js does not
// depend on i18n)
function language() {
    const store = scope.getStore();
    // a message (or a page of the web): its language; you or a sender with no phone known: the setting's. Nobody behind
    // it (a schedule, an alert, the monitor, the startup): it goes to you, the setting's too
    return store?.lang || settingLanguage();
}

/**
 * @param {string} key
 * @param {Record<string, string|number>} [vars]  values of the {placeholders}; `n` picks the plural form
 * @param {string} [lang]  forces the language (default: the setting's)
 */
function t(key, vars = {}, lang = language()) {
    let text = catalogs[lang]?.[key] ?? catalogs[DEFAULT][key] ?? key;
    if (text && typeof text === 'object') {
        const n = Number(vars.n);
        // pt: Intl treats 0 as singular ("0 voto"); here 0 is plural ("0 votos"), as in English
        const form = n === 1 ? 'one' : n === 0 ? 'other' : new Intl.PluralRules(lang.replace('_', '-')).select(n);
        text = text[form] ?? text.other;
    }
    return String(text).replace(/\{(\w+)\}/g, (integer, name) => (name in vars ? String(vars[name]) : integer));
}

module.exports = {
    LANGUAGES,
    DEFAULT,
    catalogs,
    inLanguage,
    inOwnerLanguage,
    language,
    languageForPhone,
    languageOfChat,
    ownerLanguage,
    setSenderLanguage,
    t,
    withLanguageScope
};

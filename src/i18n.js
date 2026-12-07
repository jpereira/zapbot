/*
 * i18n: the bot language is the 'zapbot.lang' setting (en_US, the default, or pt_BR; /set zapbot.lang pt_BR).
 *
 * t('help.notFound', { cmd: '/x' })   → the current language catalog text, with {cmd} swapped
 * t('x.items', { n: 3 })               → plural: the catalog has { one: '...', other: '...' }
 *
 * The language of a message (zapbot.lang.byCountry, on by default): the one of whoever sent it, by the country code of
 * the phone (Portuguese-speaking countries: pt_BR; any other: en_US; no phone known, only the WhatsApp id: pt_BR).
 * events/messages.js opens a scope per message (withLanguageScope) and sets it (setSenderLanguage) once the sender is
 * known; t() inside it uses it. Out of a message (schedules, alerts, the monitor, the web, the log): zapbot.lang.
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
const languageForPhone = (phone) => {
    const digits = String(phone ?? '').replace(/\D/g, '');
    if (!digits) return 'pt_BR';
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
    const on = (() => {
        try {
            return require('./settings').getSetting('zapbot.lang.byCountry') !== false;
        } catch {
            return true;
        }
    })();
    store.lang = on ? languageForPhone(phone) : null;
}

// The language of the message being answered, else the setting (only read at the time of use: settings.js does not
// depend on i18n)
function language() {
    const own = scope.getStore()?.lang;
    if (own) return own;
    try {
        return require('./settings').getSetting('zapbot.lang') ?? DEFAULT;
    } catch {
        return DEFAULT;
    }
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
    language,
    languageForPhone,
    setSenderLanguage,
    t,
    withLanguageScope
};

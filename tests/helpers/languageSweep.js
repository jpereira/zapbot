/*
 * zapbot.lang.byCountry, every command (tests/language-commands*.test.js): each example of each command (and its -h)
 * typed by people of different countries; every reply has to be in the language of whoever typed it, never with a
 * sentence that only exists in the other language's catalog. The notices to another chat: tests/language-notices.test.js.
 */

const bot = require('./bot');

const fs = require('fs');
const path = require('path');

const { catalogs } = bot.src('i18n');
const { botConfig } = bot.src('botConfig');

const US = { jid: '14155550100@c.us', user: '14155550100', name: 'John Smith' };
const BR = { jid: '5521977770000@c.us', user: '5521977770000', name: 'Carlos Souza' };
const PT = { jid: '351912345678@c.us', user: '351912345678', name: 'Rui Costa' };
const DE = { jid: '4915123456789@c.us', user: '4915123456789', name: 'Hans Müller' };
// a @lid whose phone WhatsApp gives (resolved) and one it does not give
const LID_US = { jid: '187654321098765@lid', phone: '447700900123@c.us', name: 'Jane Doe' };
const LID_UNKNOWN = { jid: '165012345678901@lid', name: 'هاجر' };
const GROUP = '120363000000000042@g.us';

/*
 * The sentences only one language has: the catalog texts and the command texts (-h, /help) split at the
 * placeholders and the punctuation; a piece with at least 3 words that the other language does not have anywhere.
 */
function texts(value, out = []) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach(v => texts(v, out));
    else if (value && typeof value === 'object') Object.values(value).forEach(v => texts(v, out));
    return out;
}
const TEXT_FIELDS = ['summary', 'help', 'desc', 'usage'];
function definitionTexts(definition, out = []) {
    for (const field of TEXT_FIELDS) texts(definition?.[field], out);
    for (const o of definition?.cmd_opts ?? []) for (const field of TEXT_FIELDS) texts(o?.[field], out);
    return out;
}
const DEFINITIONS = path.join(bot.ROOT, 'src/commands/definitions');
const PT_DEFINITIONS = path.join(bot.ROOT, 'src/locales/pt_BR/definitions');
const all = {
    en_US: [...texts(catalogs.en_US), ...fs.readdirSync(DEFINITIONS).filter(f => f.endsWith('.js') && !f.startsWith('_'))
        .flatMap(f => definitionTexts(require(path.join(DEFINITIONS, f))))],
    pt_BR: [...texts(catalogs.pt_BR), ...fs.readdirSync(PT_DEFINITIONS).filter(f => f.endsWith('.json'))
        .flatMap(f => definitionTexts(JSON.parse(fs.readFileSync(path.join(PT_DEFINITIONS, f), 'utf8'))))]
};
// the settings' defaults are data (a persona, a prefix), the same in both languages
const { SETTINGS_SCHEMA } = bot.src('settings');
const DEFAULTS = texts(Object.values(SETTINGS_SCHEMA).map(m => m.default));
all.en_US.push(...DEFAULTS);
all.pt_BR.push(...DEFAULTS);
const fold = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
function onlyIn(lang, other) {
    const haystack = fold(all[other].join('\n'));
    const pieces = new Set();
    for (const text of all[lang]) {
        for (const piece of text.split(/\{\w+\}|https?:\/\/\S+|`[^`]*`|[\n*_•·:;.!?()[\]"“”|=<>→←✅❌💡]|⚠️/u)) {
            const p = fold(piece);
            // an example inside the text (a command, an option, a /name/): the same in both languages
            if (/\/|(^|\s)[-+]\w|#\w|@\w/.test(p)) continue;
            // at least 3 words with letters, not a command, a setting or a code
            if ((p.match(/\p{L}{2,}/gu) ?? []).length < 3 || p.length < 14) continue;
            if (!haystack.includes(p)) pieces.add(p);
        }
    }
    return [...pieces];
}
const ONLY = { en_US: onlyIn('en_US', 'pt_BR'), pt_BR: onlyIn('pt_BR', 'en_US') };
const other = (lang) => (lang === 'en_US' ? 'pt_BR' : 'en_US');

// The sentences of the wrong language in a text (none: [])
// What never goes in a reply: a value that did not exist, or a catalog key not translated (the keys with a dot)
const JUNK = /\b(?:undefined|NaN)\b|\[object \w+\]|Invalid Date/;
const KEYS = new Set(Object.keys(catalogs.en_US).filter(k => /^[a-z]\w*\.[\w.]+$/i.test(k) && k.split('.').length > 2));
function wrong(text, lang) {
    const t = fold(text);
    const junk = String(text).match(JUNK)?.[0];
    const key = String(text).match(/\b[a-z]\w*(?:\.\w+){2,}\b/gi)?.find(k => KEYS.has(k));
    return [...(junk ? [`junk: ${junk}`] : []), ...(key ? [`raw key: ${key}`] : []), ...ONLY[other(lang)].filter(p => t.includes(p))];
}

// The reply without the text the person typed, when it echoes it back (the away text in the status of /away): that
// one is in the language they wrote, not the bot's
function withoutEcho(text, line) {
    const words = line.split(/\s+/);
    for (let i = 1; i < words.length; i++) {
        const typed = words.slice(i).join(' ');
        if (typed.length >= 12 && text.includes(typed)) return text.split(typed).join('');
    }
    return text;
}

// Every example of a command (the command's and the options'), its -h and the bare command
function examples(command) {
    const lines = new Set([command.cmd, `${command.cmd} -h`]);
    for (const ex of [command.ex ?? [], ...(command.cmd_opts ?? []).map(o => o.ex ?? [])].flat()) {
        if (typeof ex === 'string' && ex.startsWith('/')) lines.add(ex.split('\n')[0]);
    }
    return [...lines];
}

async function setup({ lang, byCountry = true }) {
    await bot.setSetting('zapbot.lang', lang);
    await bot.setSetting('zapbot.lang.byCountry', byCountry);
    for (const p of [US, BR, PT, DE]) bot.createContact(p.jid, p.name);
    bot.createContact(LID_US.phone, LID_US.name);
    bot.client.lids.set(LID_US.jid, LID_US.phone);
    bot.createGroup(GROUP, 'Friends', [bot.OWNER.jid, US.jid, BR.jid, PT.jid, DE.jid, LID_US.jid, LID_UNKNOWN.jid]);
    // the admins: whoever types reaches every command (except the owner's)
    await bot.setSetting('bot.admins', [US.user, BR.user, PT.user, DE.user, LID_US.phone.split('@')[0]]);
}

// Runs a line with a time limit (a command that waits for an answer, a poll, does not hold the sweep)
async function runLine(line, options) {
    const before = bot.client.sent.length;
    let timer;
    await Promise.race([
        bot.execute(line, { ...options, expectedError: true }).catch(() => null),
        new Promise(resolve => { timer = setTimeout(resolve, 4000); })
    ]);
    clearTimeout(timer);
    return bot.client.sent.slice(before).map(e => ({ chatId: e.chatId, text: bot.text(e.content, e.options) }));
}

// Each command, by whom (de) and in which chat; the replies in that chat must be in `lang`
async function sweep({ de, chat, lang, only = null }) {
    const problems = [];
    for (const command of botConfig.commands) {
        if (only && !only.includes(command.cmd)) continue;
        for (const line of examples(command)) {
            await bot.restart();
            await setup(sweep.settings);
            const sent = await runLine(line, { de, chat });
            for (const s of sent.filter(x => x.chatId === chat)) {
                const bad = wrong(withoutEcho(s.text, line), lang);
                if (bad.length) problems.push(`${line}  →  "${bad[0]}"  in: ${s.text.slice(0, 160).replace(/\n/g, ' | ')}`);
            }
        }
    }
    return problems;
}

const SCENARIOS = [
    { name: 'a +1 admin, the bot in Portuguese: English', settings: { lang: 'pt_BR' }, de: US.jid, lang: 'en_US' },
    { name: 'a +49 admin, the bot in Portuguese: English', settings: { lang: 'pt_BR' }, de: DE.jid, lang: 'en_US', sample: true },
    { name: 'a +55 admin, the bot in English: Portuguese', settings: { lang: 'en_US' }, de: BR.jid, lang: 'pt_BR' },
    { name: 'a +351 admin, the bot in English: Portuguese', settings: { lang: 'en_US' }, de: PT.jid, lang: 'pt_BR', sample: true },
    { name: 'the owner (+55), the bot in English: English (the setting)', settings: { lang: 'en_US' }, de: bot.OWNER.jid, lang: 'en_US' },
    { name: 'the owner (+55), the bot in Portuguese: Portuguese (the setting)', settings: { lang: 'pt_BR' }, de: bot.OWNER.jid, lang: 'pt_BR', sample: true },
    { name: 'a @lid of a +44 phone, the bot in Portuguese: English', settings: { lang: 'pt_BR' }, de: LID_US.jid, lang: 'en_US', sample: true },
    { name: 'a @lid with no phone known, the bot in English: English (the setting)', settings: { lang: 'en_US' }, de: LID_UNKNOWN.jid, lang: 'en_US', sample: true },
    { name: 'the rule off, the bot in English: a +55 in English', settings: { lang: 'en_US', byCountry: false }, de: BR.jid, lang: 'en_US', sample: true }
];

// The sample scenarios run the commands that answer most (the full sweep runs in the main ones)
const SAMPLE = ['/help', '/ping', '/sticker', '/calc', '/set', '/bot', '/alias', '/forward', '/flow', '/show', '/remind', '/poll', '/version', '/whois'];

// One scenario, in a group or in the private chat of whoever types: the problems found ([] when all is right)
function runScenario(s, where) {
    sweep.settings = s.settings;
    const chat = where === 'group' ? GROUP : s.de;
    return sweep({ de: s.de, chat, lang: s.lang, only: s.sample && !process.env.FULL_SWEEP ? SAMPLE : null });
}

module.exports = { BR, GROUP, ONLY, SAMPLE, SCENARIOS, US, runScenario, sweep, wrong };

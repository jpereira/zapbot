/*
 * Comando /set.
 */

const { client } = require('../client');
const { totpConfirm, totpSetup } = require('../webTotp');
const { chatCurrentIds, contactName, resolveLidToPhone, resolveGroupName } = require('../contacts');
const { dbReady } = require('../db');
const { resolveOrChoose } = require('../destinations');
const { printInfo } = require('../log');
const { SETTINGS_SCHEMA, getSetting, setSetting, settingDesc, validateSetting } = require('../settings');
const { matchingRows, regexTest } = require('../util/regexRunner');
const { regexDangerous } = require('../util/safeRegex');
const { t } = require('../i18n');

/*
 * /set
 * /set                  → lists all the settings and their values
 * /set <key>          → shows value, default and description
 * /set <snippet|/regex/> → lists the keys that match (e.g.: /set alert)
 * /set <key> <value>  → changes (list: items separated by comma or space)
 *   /set -append <key> <value> → numa list, acrescenta items (-a)
 *   /set -rm <key> <value>    → numa list, tira items
 * /set -reset <key>   → back to default
 * bot.admins (who else uses the admin commands) and bot.users (who uses the
 * common commands) is changed only by the owner. In them, besides the number, the name of the
 * contact (/Jorge Pereira/) or the mention, looked up as in -to; what is left
 * stored is the phone, and the display shows the name beside it. bot.users accepts
 * also groups (stores the id) and true/false (everyone/nobody).
 *
 * The config/default.env variables the bot reads show up too, read-only
 * (they change in the file, with the container recreated), and only in your private chat: in the
 * other chats, a notice in their place. The secret ones go masked.
 */
const ENV_VARIABLES = [
    { name: 'BASE_RPC_URL', secret: true },
    { name: 'ETHEREUM_RPC_URL', secret: true },
    { name: 'GIPHY_API_KEY', secret: true },
    { name: 'OPENAI_ADMIN_KEY', secret: true },
    { name: 'OPENAI_API_KEY', secret: true },
    { name: 'OPENAI_MODEL' },
    { name: 'OPENAI_TIMEOUT_MS' },
    { name: 'PHONE_NUMBER' },
    { name: 'QRCODE_EMAIL_ENABLE' },
    { name: 'QRCODE_EMAIL_SMTP_ANTIPHISHING', secret: true },
    { name: 'QRCODE_EMAIL_SMTP_FROM' },
    { name: 'QRCODE_EMAIL_SMTP_HOST' },
    { name: 'QRCODE_EMAIL_SMTP_PASS', secret: true },
    { name: 'QRCODE_EMAIL_SMTP_PORT' },
    { name: 'QRCODE_EMAIL_SMTP_TO' },
    { name: 'QRCODE_EMAIL_SMTP_USER' },
    { name: 'ZAPBOT_CACHE_DIR' },
    { name: 'ZAPBOT_HEARTBEAT_FILE' },
    { name: 'ZAPBOT_HEARTBEAT_MAX_AGE_S' }
];

const soInPrivate = () => t('adm.set.envOnlyPrivate');

const inMyPrivate = async (chatId) => (await chatCurrentIds(chatId)).includes(client.info.wid._serialized);

// Block of the .env variables (only in your private chat)
function envText() {
    const width = Math.max(...ENV_VARIABLES.map(v => v.name.length));
    const lines = ENV_VARIABLES
        .map(v => `${v.name.padEnd(width)}  ${formatValueSetting(process.env[v.name] ?? '', ', ', v.secret)}`)
        .join('\n');
    return t('adm.set.envTitle') + '\n\n```\n' + lines + '\n```';
}
// "key  value" aligned, in alphabetical order, with a blank line between the keys
function settingsList(keys) {
    const width = Math.max(...keys.map(k => k.length));
    return [...keys]
        .sort((a, b) => a.localeCompare(b))
        .map(k => {
            const s = SETTINGS_SCHEMA[k];
            return `${k.padEnd(width)}  ${formatValueSetting(getSetting(k), s.separator ? ' | ' : ', ', s.secret)}`;
        })
        .join('\n\n');
}

/**
 * Keys that match the filter: /regex/flags or a snippet (case-insensitive).
 * @returns {string[]|null} null if the regex is invalid
 */
async function filterKeys(filter) {
    const regex = filter.match(/^\/(.+)\/([a-z]*)$/);
    let test;

    if (regex) {
        if (regexDangerous(regex[1])) return null; // ReDoS: ver util/regexSeguro
        try {
            const re = new RegExp(regex[1], regex[2].replace(/[gy]/g, '') || 'i');
            test = regexTest(re);
        } catch {
            return null;
        }
    } else {
        test = (k) => k.toLowerCase().includes(filter.toLowerCase());
    }

    return matchingRows(test, Object.keys(SETTINGS_SCHEMA), k => [k]);
}

function formatValueSetting(value, sep = ', ', secret = false) {
    if (Array.isArray(value)) return value.length ? value.join(sep) : t('adm.set.empty');
    if (typeof value === 'boolean') return value ? 'on' : 'off';
    if (value === '') return t('adm.set.empty');
    // Secret: shows only the last 4 characters
    if (secret) return `••••${String(value).slice(-4)}`;
    return String(value);
}

// The value after the key, as typed (with the line breaks and without the outer quotes)
const valueRaw = (args, key) => args.slice(args.indexOf(key) + key.length).trim().replace(/^(["'])([\s\S]*)\1$/, '$2');

/*
 * bot.admins: an admin changes it like the owner, but never takes themselves out of it (the owner is the bot's
 * account, in no list). keeps: the next value still has whoever typed, when they are in it now.
 */
const keepsSelf = (msg, key, senderNumber, next) => msg.fromMe || key !== 'bot.admins' || !senderNumber ||
    !getSetting('bot.admins').includes(senderNumber) || (Array.isArray(next) && next.includes(senderNumber));

// People lists: accept the contact name besides the number, and show the name
const PEOPLE = ['bot.admins', 'bot.users', 'flows.direct'];

// Lists that accept groups (the @g.us id) and the words true/false (these go straight to validation)
const WITH_GROUPS = ['bot.users', 'bot.ignore'];
const WORDS = /^(all|todos|true|on|sim|yes|false|off|n[aã]o|no|ningu[eé]m)$/i;

// The text after the key, without removing anything (quotes and slashes separate the names)
const keyTextAfter = (args, key) => args.slice(args.indexOf(key) + key.length).trim();

// "/Jorge Pereira/ +5521999999999 Fulano" → ['Jorge Pereira', '+5521999999999', 'Fulano']
const textItems = (text) => [...text.matchAll(/\/([^/]+)\/|"([^"]*)"|'([^']*)'|([^\s,]+)/g)]
    .map(m => (m[1] ?? m[2] ?? m[3] ?? m[4]).trim())
    .filter(Boolean);

/**
 * The items of a people list become phones: the number goes as it came
 * (the setting validation checks), the name is looked up in the contacts (several: the
 * list to choose from). Email and a contact with no known phone are refused;
 * group, only in the WITH_GROUPS lists (becomes the id).
 * @returns {Promise<string|null>} the comma-separated items; null: already replied the error
 */
async function peopleItems(msg, key, text) {
    const items = [];
    const withGroups = WITH_GROUPS.includes(key);

    for (const item of textItems(text)) {
        if (/^\+?[\d().-]+$/.test(item) || (withGroups && WORDS.test(item))) {
            items.push(item);
            continue;
        }

        const person = await resolveOrChoose(msg, item, {
            noEmail: t(withGroups ? 'adm.set.noEmailPeopleGroups' : 'adm.set.noEmailPeople', { key })
        });
        if (!person) return null;

        if (person.group && withGroups) {
            items.push(person.id);
            continue;
        }

        // Admin group: everyone there would command the bot (/set, /backup -send...). Better not
        if (person.group) {
            await msg.reply(t('adm.set.isGroup', { name: person.name, key }) +
                (key === 'bot.admins' ? t('adm.set.groupNotAdmin', { name: person.name }) : ''));
            return null;
        }

        const phone = person.id.endsWith('@c.us') ? person.id : await resolveLidToPhone(person.id);
        if (!phone?.endsWith('@c.us')) {
            await msg.reply(t('adm.set.noPhone', { name: person.name }));
            return null;
        }
        items.push(phone.split('@')[0]);
    }

    return items.join(',');
}

// Is the number yours (the bot account)?
const isOOwner = (number) => number === client.info?.wid?.user;

// "5521999999999 (Jorge Pereira)": the saved contact name, if any; a group, "👥 Família";
// o all, "true (all)"
async function withName(number) {
    if (number === 'all') return t('adm.set.allTrue');
    // The person in a single group: "5521999999999 (Maria) only in 👥 Amigos"
    const soInGroup = number.match(/^(\d+):(.+@g\.us)$/);
    if (soInGroup) return `${await withName(soInGroup[1])}${t('adm.set.onlyIn')}${await withName(soInGroup[2])}`;
    if (number.endsWith('@g.us')) {
        return `👥 ${await resolveGroupName(number).catch(() => null) || number}`;
    }

    // You are rarely in your own address book: your profile name counts
    const contact = await client.getContactById(`${number}@c.us`).catch(() => null);
    const name = contactName(contact) ||
        (isOOwner(number) ? client.info.pushname : null);
    return name ? `${number} (${name})` : number;
}

const showItems = async (key, items) => (PEOPLE.includes(key) ? Promise.all(items.map(withName)) : items);

/*
 * see: where to see the items (in the "does not have"). /bot swaps the reply (reply:
 * (change, value) → text) and the way of showing the items in the "already has"/"does not have"
 * (show: items → texts), to hide the phone of whoever is not in the group.
 */
async function changeList(msg, options) {
    const { key, raw, append, see = `/set ${key}`, answer: reply = null, senderNumber = null } = options;
    const show = options.show ?? ((items) => showItems(key, items));
    const schema = SETTINGS_SCHEMA[key];
    const option = append ? '-append' : '-rm';

    if (!schema) {
        await msg.reply(t('adm.set.unknown', { key: key ?? '' }));
        return;
    }
    if (schema.type !== 'list') {
        await msg.reply(t('adm.set.notList', { key, option }));
        return;
    }
    if (!raw) {
        await msg.reply(t(append ? 'adm.set.needValueAdd' : 'adm.set.needValueRm', { key, option }));
        return;
    }

    let items;
    try {
        items = validateSetting(key, raw);
    } catch (e) {
        await msg.reply(t('adm.set.invalid', { key, error: e.message }));
        return;
    }

    const current = getSetting(key);
    const change = append ? items.filter(i => !current.includes(i)) : items.filter(i => current.includes(i));

    if (!change.length) {
        const which = (await show(items)).join(', ');
        await msg.reply(append
            ? t('adm.set.alreadyHas', { key, which })
            : t('adm.set.doesNotHave', { key, which, see }));
        return;
    }

    let value;
    try {
        const fresh = append ? [...current, ...change] : current.filter(i => !change.includes(i));
        if (!keepsSelf(msg, key, senderNumber, fresh)) {
            await msg.reply(t('adm.bot.notYourself'));
            return;
        }
        value = await setSetting(key, fresh);
    } catch (e) {
        await msg.reply(t('adm.set.invalid', { key, error: e.message }));
        return;
    }
    const sep = schema.separator ? ' | ' : ', ';
    printInfo(`Setting '${key}' ${append ? '+' : '-'} ${schema.secret ? '(secret)' : JSON.stringify(change)}`);
    if (reply) {
        await msg.reply(await reply(change, value));
        return;
    }
    await msg.reply(t('adm.set.listChanged', {
        key,
        sign: append ? '+' : '−',
        didChange: formatValueSetting(await showItems(key, change), sep, schema.secret),
        value: formatValueSetting(await showItems(key, value), sep, schema.secret)
    }));
}

async function cmdSet({ msg, opts, args, chatId, senderNumber }) {
    await dbReady;
    // /set key=value (zapbot.lang=pt_BR) counts as /set key value
    const equal = String(args ?? '').match(/^([\w.]+)\s*=\s*(.*)$/s);
    if (equal && SETTINGS_SCHEMA[equal[1]]) {
        args = `${equal[1]} ${equal[2]}`;
        opts = { ...opts, argv: [equal[1], equal[2]] };
    }


    if (opts.given.has('append') || opts.given.has('rm')) {
        const append = opts.given.has('append');
        const key = append ? opts.opt.append : opts.opt.rm;
        let raw = key ? valueRaw(args, key) : '';

        // People list: the names become phones before validation
        if (PEOPLE.includes(key) && raw) {
            raw = await peopleItems(msg, key, keyTextAfter(args, key));
            if (raw === null) return;
        }

        await changeList(msg, { key, raw, append, senderNumber });
        return;
    }

    if (opts.opt.reset !== null) {
        const key = opts.opt.reset;
        const schema = SETTINGS_SCHEMA[key];

        if (!schema) {
            await msg.reply(t('adm.set.unknown', { key }));
            return;
        }

        if (!keepsSelf(msg, key, senderNumber, schema.default)) {
            await msg.reply(t('adm.bot.notYourself'));
            return;
        }
        await setSetting(key, schema.default);
        const value = key === 'zapbot.client.userAgent'
            ? `\`${schema.default}\` → \`${getSetting(key)}\``
            : formatValueSetting(getSetting(key), ', ', schema.secret);
        await msg.reply(t('adm.set.resetDone', { key, value }));
        return;
    }

    const [key, ...rest] = opts.argv;
    // The 2FA of the web interface: "new" makes the secret and sends the QR code; "qr" sends it again (only in your private chat)
    if (key === 'zapbot.web.totp' && rest.length === 1 && /^(?:new|qr)$/i.test(rest[0])) {
        await totpSetup({ msg, chatId, mode: rest[0].toLowerCase() });
        return;
    }
    // ... and a code of 6 digits (the one the app shows) confirms it: the 2FA is only turned on when it is right
    if (key === 'zapbot.web.totp' && rest.length === 1 && /^\d{6}$/.test(rest[0])) {
        await totpConfirm({ msg, chatId, code: rest[0] });
        return;
    }

    if (!key) {
        const env = await inMyPrivate(chatId) ? envText() : soInPrivate();
        await msg.reply(`${t('adm.set.title')}\n\n\`\`\`\n${settingsList(Object.keys(SETTINGS_SCHEMA))}\n\`\`\`\n${t('adm.set.detailsHint')}\n\n${env}`);
        return;
    }

    // A .env variable: read-only, and only in your private chat
    const variable = ENV_VARIABLES.find(v => v.name === key);

    if (variable) {
        if (rest.length) {
            await msg.reply(t('adm.set.envReadOnly', { key }));
        } else if (!(await inMyPrivate(chatId))) {
            await msg.reply(soInPrivate());
        } else {
            await msg.reply(t('adm.set.envValue', { key, value: formatValueSetting(process.env[key] ?? '', ', ', variable.secret) }));
        }
        return;
    }

    const schema = SETTINGS_SCHEMA[key];

    // It is not a key: without a value, filters the keys by the snippet (or /regex/)
    if (!schema && !rest.length) {
        const keys = await filterKeys(key);

        if (keys === null) {
            await msg.reply(t('adm.set.badRegex', { key }));
        } else if (!keys.length) {
            await msg.reply(t('adm.set.noMatch', { key }));
        } else {
            await msg.reply(`${t('adm.set.titleFiltered', { key, n: keys.length })}\n\n\`\`\`\n${settingsList(keys)}\n\`\`\`\n${t('adm.set.detailsHint')}`);
        }
        return;
    }

    if (!schema) {
        await msg.reply(t('adm.set.unknown', { key }));
        return;
    }

    if (!rest.length) {
        const limits = schema.type === 'number' ? ` (${schema.min}..${schema.max})` : '';
        const value = getSetting(key);
        // "One per line" list (and the people one, with the name): one item per line in the display too
        const valueText = (schema.separator || PEOPLE.includes(key)) && value.length
            ? '\n' + (await showItems(key, value)).map((v, i) => `${i + 1}. ${v}`).join('\n')
            : formatValueSetting(value, ', ', schema.secret);

        await msg.reply(t('adm.set.detail', {
            key, desc: settingDesc(key), value: valueText, fallback: formatValueSetting(schema.default), type: `${schema.type}${limits}`
        }));
        return;
    }

    // With separator (e.g.: watch.rules, one per line) uses the raw text: the tokenizer
    // would lose the line breaks and the quotes inside the rules
    let raw = schema.separator ? valueRaw(args, key) : rest.join(' ');

    // People list: the names become phones ("" still empties it)
    if (PEOPLE.includes(key) && !/^(["'])\1$/.test(keyTextAfter(args, key))) {
        raw = await peopleItems(msg, key, keyTextAfter(args, key));
        if (raw === null) return;
    }

    // A secret setting: the message with the value was deleted, so the answer is a new message, not a reply (a reply
    // would still show the quoted /set <key> <value>)
    const say = (text) => schema.secret ? client.sendMessage(chatId, text, { linkPreview: false }) : msg.reply(text);
    try {
        if (key === 'bot.admins' && !keepsSelf(msg, key, senderNumber, validateSetting(key, raw))) {
            await msg.reply(t('adm.bot.notYourself'));
            return;
        }
        const value = await setSetting(key, raw);
        printInfo(`Setting '${key}' changed to ${schema.secret ? formatValueSetting(value, ', ', true) : JSON.stringify(value)}`);
        const notice = ['monitor.pool', 'monitor.max'].includes(key)
            ? `\n${t('adm.set.pollWarning')}` : '';
        await say(`✅ *${key}* = ${formatValueSetting(await showItems(key, value), schema.separator ? ' | ' : ', ', schema.secret)}${notice}`);
    } catch (e) {
        await say(t('adm.set.invalid', { key, error: e.message }));
    }
}

/**
 * The -append/-rm of a people list (bot.admins, bot.users) from the
 * text with the names, mentions and numbers: the /bot +a|-a|+u|-u shortcut.
 * With itemsReady, the text is already the items (the phone or the group id of the
 * current chat): does not go through the search.
 */
async function peopleChangeList(msg, key, text, append, options = {}) {
    const { readyItems: itemsReady = false, answer: reply, show, see = '/bot' } = options;
    const raw = itemsReady ? text : await peopleItems(msg, key, text);
    if (raw === null) return;
    await changeList(msg, { key, raw, append, see, answer: reply, show });
}

module.exports = {
    cmdSet,
    isOOwner,
    peopleItems,
    textItems,
    peopleChangeList
};

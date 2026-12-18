/*
 * Settings: general configuration in the `settings` table, changeable at runtime through /set.
 */

const { OPENAI_MODELS, OPENAI_VOICES } = require('./openai');
const { compileFilterDebug } = require('./debugOptions');
const { groupCommands } = require('./commands/groupNamespace');
const { botConfig } = require('./botConfig');
const { ROLES } = require('./roles');
const { t } = require('./i18n');
const { createHash } = require('./util/password');
const { parseQuality, parseSize } = require('./imageOptions');
const { dbAll, dbGet, dbRun } = require('./db');
const { limitHistoryMonitor } = require('./monitorHistory');
const { printError, printInfo, printSuccess } = require('./log');
const { normalizeTicker } = require('./actions');
const { CRYPTO_SUPPORTED } = require('./currencies');
const { isValidHttpUrl } = require('./util/url');
const { compileRuleWatch } = require('./watch/rules');
const axios = require('axios');
const { zapbotUserAgentTemplate, expandUserAgent } = require('./version');

/*
 * Settings: general configuration persisted in the `settings` table.
 * Loaded at boot into `settings` (memory); getSetting() reads from there and
 * setSetting() validates, saves to the database and to memory. Changeable through /set.
 *
 * Each key declares: default (stored on the first boot, without overwriting the
 * existing), type (boolean | number | string | list), desc e, opcionalmente,
 * min/max (number), item() to normalize/validate each item of a list,
 * separator (list whose items may have spaces/commas: e.g. '\n', one per line),
 * list() (list: checks the whole list, after the items; item() may
 * return null to make a word disappear, like bot.users' "false"),
 * allowEmpty (string that may be empty), validate() (string: throws Error if
 * invalid) and secret (value masked in /set and in the logs).
 */
// A phone with country code (bot.admins and bot.users): "+55 (21) 99999-9999" → "5521999999999"
function itemPhone(v) {
    const digits = v.replace(/[\s()+-]/g, '');
    if (!/^\d{10,15}$/.test(digits)) throw new Error(t('adm.settings.badNumber', { v }));
    return digits;
}

// A zapbot.api.sendTo destination: all, a group id (…@g.us) or a phone with country code
function apiDestination(v) {
    const s = v.trim().toLowerCase();
    if (s === 'all') return s;
    if (/^[\d-]+@g\.us$/.test(s)) return s;
    return itemPhone(v);
}

// A bot.users item: 'all', null (false), a group, a person or a person only in a group
function userItem(v) {
    const s = v.trim().toLowerCase();
    if (['all', 'true', 'on', 'yes'].includes(s)) return 'all';
    if (['false', 'off', 'no', 'none'].includes(s)) return null;
    if (/^[\d-]+@g\.us$/.test(s)) return s;
    const soInGroup = s.match(/^(.+):([\d-]+@g\.us)$/);
    if (soInGroup) return `${itemPhone(soInGroup[1])}:${soInGroup[2]}`;
    return itemPhone(v);
}

// "crypto" or "/crypto" → "/crypto"; command that does not exist or that the owner does not delegate: error
function userCommand(v) {
    const name = v.startsWith('/') ? v.toLowerCase() : `/${v.toLowerCase()}`;
    const command = [...botConfig.commands, ...groupCommands(botConfig.commands)]
        .find(c => c.cmd === name || c.aliases?.includes(name));
    if (!command) throw new Error(t('adm.settings.unknownCommand', { name }));
    if (command.role !== ROLES.USER && !command.isDelegable) {
        throw new Error(t(command.role === ROLES.OWNER ? 'adm.settings.ownerOnlyCmd' : 'adm.settings.adminOnlyCmd', { cmd: command.cmd }));
    }
    return command.cmd;
}

// item() of the /news feed lists and validate() of the /defi RPCs
function validateUrlFeed(v) {
    if (!isValidHttpUrl(v)) throw new Error(t('adm.settings.badUrl', { v }));
    return v;
}

// STT_MODEL, TTS_VOICE_PT and TTS_VOICE_EN (config/default.env): the default of stt.model and tts.voice.* (the best ones when
// empty); a /set still changes it. A name that is not a model is ignored, with the reason in the log
function modelDefault(env, fallback, valid) {
    const value = String(process.env[env] ?? '').trim();
    if (!value) return fallback;
    if (valid(value)) return value;
    console.error(`[settings] ${env}="${value}" is not a model: using ${fallback}`);
    return fallback;
}
const isSttModel = (v) => require('./constants').STT_MODEL_NAMES.includes(v) || /^[\w.-]+\/[\w.-]+$/.test(v);
const isPiperVoice = (v) => /^[a-z]{2,3}_[A-Z]{2}-[^-\s]+-(x_low|low|medium|high)$/.test(v);

// What each setting does: in the catalog of the language of the bot (src/locales/*/settings.js)
const settingDesc = (key) => t(`setting.desc.${key}`);

// The bot's notices that also go to the admins (bot.admins.notify; the sending: messageToAdmins in src/client.js)
const ADMIN_NOTICES = ['startup', 'denied', 'models', 'crash', 'login', 'web'];

// No prototype: a typed key like "constructor" or "__proto__" is not a setting (SETTINGS_SCHEMA[key] is undefined)
const SETTINGS_SCHEMA = Object.assign(Object.create(null), {
    'alias.examples': {
        default: [],
        type: 'list',
        item: (v) => v.toLowerCase()
    },
    'ascii.defaultChar': {
        default: '#',
        type: 'string',
        validate: (v) => {
            if ([...v].length !== 1) throw new Error(t('adm.settings.oneChar'));
            return v;
        }
    },
    // /away (src/away.js): the defaults of a new period and the limits of the automatic reply
    'away.digest': {
        default: 'daily',
        type: 'string',
        options: ['daily', 'end', 'off'],
        normalize: (v) => v.toLowerCase(),
    },
    'away.digestAi': {
        default: true,
        type: 'boolean',
    },
    'away.digestHour': {
        default: 19,
        type: 'number', min: 0, max: 23,
    },
    'away.everyMinutes': {
        default: 60,
        type: 'number', min: 0, max: 43200,
    },
    'away.keepDays': {
        default: 365,
        type: 'number', min: 1, max: 3650,
    },
    'away.maxPerMinute': {
        default: 20,
        type: 'number', min: 1, max: 600,
    },
    'away.urgentWord': {
        default: 'auto',
        type: 'string',
    },
    'backup.enabled': {
        default: true,
        type: 'boolean',
    },
    'backup.hour': {
        default: 3,
        type: 'number', min: 0, max: 23,
    },
    'backup.keep': {
        default: 7,
        type: 'number', min: 1, max: 90,
    },
    'backup.to': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'bot.admins': {
        default: [],
        type: 'list',
        item: itemPhone
    },
    // Each admin's own choice (/bot -notify): "<phone>=<categories>" the categories that admin turned off
    'bot.admins.mute': {
        default: [],
        type: 'list',
        separator: /\s+/,
        item: (v) => {
            const m = String(v).match(/^\+?([\d\s()-]+)=(.+)$/);
            if (!m) throw new Error(t('adm.settings.adminMuteFormat', { v }));
            const categories = [...new Set(m[2].toLowerCase().split(',').filter(Boolean))];
            for (const c of categories) {
                if (!ADMIN_NOTICES.includes(c)) throw new Error(t('adm.settings.unsupported', { s: c, list: ADMIN_NOTICES.join(', ') }));
            }
            return `${itemPhone(m[1])}=${categories.join(',')}`;
        },
        // one entry per admin: the last one wins
        list: (items) => [...new Map(items.map(i => [i.split('=')[0], i])).values()]
    },
    'bot.admins.notify': {
        default: [...ADMIN_NOTICES],
        type: 'list',
        item: (v) => {
            const k = String(v).trim().toLowerCase();
            if (['off', 'none'].includes(k)) return null; // "off": the admins get none
            if (k === 'all') return ADMIN_NOTICES;
            if (!ADMIN_NOTICES.includes(k)) throw new Error(t('adm.settings.unsupported', { s: v, list: ADMIN_NOTICES.join(', ') }));
            return k;
        },
        list: (items) => [...new Set(items.flat())],
        // every one is saved as "all": a category added in a later version comes on by itself
        stored: (list) => (ADMIN_NOTICES.every(c => list.includes(c)) ? ['all'] : list)
    },
    'bot.denied.enabled': {
        default: true,
        type: 'boolean',
    },
    'bot.denied.interval': {
        default: 10,
        type: 'number', min: 0, max: 1440,
    },
    'bot.denied.message': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'bot.flood.intervalCommand': {
        default: 2,
        type: 'number', min: 1, max: 3600,
    },
    'bot.flood.maxCommandRepeated': {
        default: 3,
        type: 'number', min: 0, max: 100,
    },
    // /bot +f: every message the bot receives goes to these destinations (src/botForward.js)
    'bot.forward': {
        default: [],
        type: 'list',
        // "<dest>" (the private chats) or "<dest>|<group id>" (that group): dest is a WhatsApp id or an email
        item: (v) => {
            const entry = require('./botForward').entryOf(v);
            if (!entry) throw new Error(t('adm.bot.forwardBad', { v }));
            return entry;
        }
    },
    // An email destination of /bot +f: the messages queue and go together in one email every this many minutes
    'bot.forward.emailMinutes': {
        default: 15,
        type: 'number', min: 1, max: 1440,
    },
    // More than this a minute from one chat to one destination: the rest becomes one "+N messages" line
    // How many days the history of /bot +f (the web, /bot +f stats) keeps
    'bot.forward.keepDays': {
        default: 90,
        type: 'number', min: 1, max: 3650,
    },
    'bot.forward.maxPerMinute': {
        default: 10,
        type: 'number', min: 1, max: 600,
    },
    // What goes before each forwarded message: {name}, {number}, {chat}, {time}; off: nothing
    'bot.forward.prefix': {
        default: '↪️ *{name}* (+{number}) · {chat}',
        type: 'string',
    },
    'bot.ignore': {
        default: [],
        type: 'list',
        // a group or chat id (@g.us, @c.us, @lid) or a phone (a person anywhere), ~until for a while: src/botIgnore.js
        item: (v) => {
            const entry = require('./botIgnore').entryOf(v);
            if (!entry) throw new Error(t('adm.bot.ignoreBad', { v }));
            // "~until" (/bot +i 2h) stays
            const until = String(v).split('~')[1];
            return /^\d+$/.test(until ?? '') ? `${entry}~${until}` : entry;
        }
    },
    'bot.login': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'bot.paused': {
        default: false,
        type: 'boolean',
    },
    /*
     * Who uses the common (non-admin) commands, besides the owner and bot.admins:
     * [] (false, the default) nobody; ['all'] (true) everyone; or people (the
     * phone), groups (the @g.us id: anyone, but only inside the group) and
     * people only in a group ("phone:id@g.us", /bot +u typed in the group).
     */
    'bot.users': {
        default: [],
        type: 'list',
        item: userItem,
        list: (items) => {
            if (items.includes('all') && items.length > 1) {
                throw new Error(t('adm.settings.trueMixed'));
            }
            return items;
        }
    },
    /*
     * Each user's commands (/bot +cmd|-cmd): "item=/a,/b" (only those) or
     * "item=!/a,/b" (all the common ones, except these), where the item is the same as in the
     * bot.users. Without a row: all the common ones. One per line (or separated by spaces).
     */
    'bot.users.cmds': {
        default: [],
        type: 'list',
        separator: /\s+/,
        item: (v) => {
            const m = v.match(/^(.+)=(!?)(.+)$/);
            if (!m) throw new Error(t('adm.settings.cmdsFormat', { v }));
            const target = userItem(m[1]);
            if (!target || target === 'all') throw new Error(t('adm.settings.badItem', { item: m[1] }));
            const commands = [...new Set(m[3].split(',').filter(Boolean).map(userCommand))];
            return `${target}=${m[2]}${commands.join(',')}`;
        }
    },
    /*
     * Each user's usage limit per command (/bot +u ... +cmd /gpt +limit 5/day): "item=/gpt:5/day,/tldr:3",
     * where the item is the same as bot.users and the period is day, week, month (without it: total, does not renew).
     */
    'bot.users.limits': {
        default: [],
        type: 'list',
        separator: /\s+/,
        item: (v) => {
            const m = v.match(/^(.+)=(.+)$/);
            if (!m) throw new Error(t('usage.settingFormat', { v }));
            const target = userItem(m[1]);
            if (!target || target === 'all') throw new Error(t('adm.settings.badItem', { item: m[1] }));
            const { readLimit, recordLimit } = require('./usageLimit');
            const pairs = m[2].split(',').filter(Boolean).map((pair) => {
                const i = pair.indexOf(':');
                if (i < 1) throw new Error(t('usage.settingFormat', { v }));
                return `${userCommand(pair.slice(0, i))}:${recordLimit(readLimit(pair.slice(i + 1)))}`;
            });
            return `${target}=${pairs.join(',')}`;
        }
    },
    'cache.editedRetentionDays': {
        default: 30,
        type: 'number', min: 1, max: 365,
    },
    'cache.messageMediaRetentionDays': {
        default: 3,
        type: 'number', min: 3, max: 90,
    },
    'cache.messageRetentionDays': {
        default: 3,
        type: 'number', min: 3, max: 90,
    },
    'cache.reactionRetentionDays': {
        default: 30,
        type: 'number', min: 1, max: 365,
    },
    'cache.revokedRetentionDays': {
        default: 30,
        type: 'number', min: 1, max: 365,
    },
    'calendar.addEmoji': {
        default: true,
        type: 'boolean',
    },
    'calendar.duration': {
        default: 60,
        type: 'number', min: 5, max: 1440,
    },
    'calendar.engine': {
        default: 'local',
        type: 'string',
        options: ['local', 'gpt'],
        normalize: (v) => v.toLowerCase(),
    },
    'calendar.footer': {
        default: true,
        type: 'boolean',
    },
    'calendar.googleLink': {
        default: true,
        type: 'boolean',
    },
    'calendar.outputToPrivate': {
        default: true,
        type: 'boolean',
    },
    'calendar.timezone': {
        default: 'America/Sao_Paulo',
        type: 'string',
        validate: (v) => {
            try {
                new Intl.DateTimeFormat('en-US', { timeZone: v });
            } catch {
                throw new Error(t('calendar.badTimezone', { value: v }));
            }
            return v;
        },
    },
    'call.allow': {
        default: [],
        type: 'list',
        item: itemPhone
    },
    'call.message': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'call.reject': {
        default: false,
        type: 'boolean',
    },
    'commandLog.days': {
        default: 90,
        type: 'number', min: 0, max: 3650,
    },
    'commands.disabled': {
        // /set -rm commands.disabled kernel cve news walissu (or /set commands.disabled "") turns them on
        default: ['/cve', '/kernel', '/news', '/walissu'],
        type: 'list',
        item: (v) => {
            const typed = v.startsWith('/') ? v.toLowerCase() : `/${v.toLowerCase()}`;
            const command = [...botConfig.commands, ...groupCommands(botConfig.commands)]
                .find(c => c.cmd === typed || c.aliases?.includes(typed));
            if (!command) throw new Error(t('adm.settings.unknownCommand', { name: typed }));
            if (command.cmd === '/set') throw new Error(t('adm.settings.setNotDisabled'));
            return command.cmd;
        }
    },
    'commands.seen': {
        default: true,
        type: 'boolean',
    },
    'contacts.cache': {
        default: true,
        type: 'boolean',
    },
    'contacts.cacheDays': {
        default: 30,
        type: 'number', min: 1, max: 365,
    },
    'contacts.delayMs': {
        default: 300,
        type: 'number', min: 0, max: 5000,
    },
    'cron.max': {
        default: 50,
        type: 'number', min: 1, max: 500,
    },
    'cron.msgPrepend': {
        default: '⏰ ',
        type: 'string',
        preserveWhitespace: true,
        allowEmpty: true,
    },
    'crypto.alert.intervalMin': {
        default: 5,
        type: 'number', min: 1, max: 60,
    },
    'crypto.alert.max': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'crypto.alert.msgPrepend': {
        default: '🔔 ',
        type: 'string',
        preserveWhitespace: true,
        allowEmpty: true,
    },
    'crypto.brl': {
        default: true,
        type: 'boolean',
    },
    'crypto.coins': {
        default: ['BTC', 'ETH', 'SOL', 'HYPE'],
        type: 'list',
        item: (v) => {
            const sym = v.toUpperCase().replace(/USDT$/, '');
            if (!CRYPTO_SUPPORTED[sym]) throw new Error(t('adm.settings.unsupportedCoin', { sym }));
            return sym;
        }
    },
    'cve.max': {
        default: 10,
        type: 'number', min: 1, max: 20,
    },
    'cve.maxDays': {
        default: 7,
        type: 'number', min: 1, max: 120, // 120: maximum window accepted by the NVD
    },
    'debug.copyTo': {
        default: '',
        type: 'string', allowEmpty: true,
        validate: (v) => {
            if (!/^[\d-]+@(c\.us|g\.us|lid)$/.test(v)) {
                throw new Error(t('adm.settings.copyToHint'));
            }
            return v;
        }
    },
    'debug.enabled': {
        default: false,
        type: 'boolean',
    },
    'debug.filter': {
        default: '',
        type: 'string', allowEmpty: true,
        validate: (v) => { compileFilterDebug(v); return v; }
    },
    'debug.level': {
        default: 0,
        type: 'number', min: 0, max: 3,
    },
    'defi.aave.chains': {
        default: ['1', '8453'],
        type: 'list',
        item: (v) => {
            if (!['1', '8453'].includes(v)) throw new Error(t('adm.settings.aaveNetwork', { v }));
            return v;
        }
    },
    'defi.alert.intervalMin': {
        default: 10,
        type: 'number', min: 1, max: 1440,
    },
    'defi.aptos.apikey': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'defi.aptos.indexer': {
        default: 'https://api.mainnet.aptoslabs.com/v1/graphql',
        type: 'string',
        validate: validateUrlFeed,
    },
    'defi.aptos.rpc': {
        default: 'https://api.mainnet.aptoslabs.com/v1',
        type: 'string',
        secret: true,
        validate: validateUrlFeed,
    },
    'defi.base.rpc': {
        default: 'https://mainnet.base.org',
        type: 'string',
        secret: true,
        validate: validateUrlFeed,
    },
    'defi.ethereum.rpc': {
        default: 'https://ethereum-rpc.publicnode.com',
        type: 'string',
        secret: true,
        validate: validateUrlFeed,
    },
    'defi.hyperevm.rpc': {
        default: 'https://rpc.hyperliquid.xyz/evm',
        type: 'string',
        secret: true,
        validate: validateUrlFeed,
    },
    'defi.morpho.api': {
        default: 'https://api.morpho.org/graphql',
        type: 'string',
        validate: validateUrlFeed,
    },
    'defi.morpho.chains': {
        default: ['8453'],
        type: 'list',
        item: (v) => {
            if (!/^\d+$/.test(v)) throw new Error(t('adm.settings.badChainId', { v }));
            return v;
        }
    },
    'defi.solana.rpc': {
        default: 'https://api.mainnet-beta.solana.com',
        type: 'string',
        secret: true,
        validate: validateUrlFeed,
    },
    'draw.footer': {
        default: true,
        type: 'boolean',
    },
    // The direct contacts: phones the flows never answer (src/flows/direct.js)
    'flows.direct': {
        default: [],
        type: 'list',
        people: true, // the web edits it with the contact picker (a name of the address book or a phone typed)
        item: (v) => {
            const d = String(v).replace(/\D/g, '');
            if (!/^\d{8,15}$/.test(d)) throw new Error(t('flows.direct.bad', { v }));
            return d;
        }
    },
    'flows.enabled': {
        default: true,
        type: 'boolean',
    },
    // The examples of src/flows/examples.js already put in the Flows (off, "🧪 Example"): one you removed does not come back
    'flows.examples': {
        default: [],
        type: 'list',
        item: (v) => v.toLowerCase()
    },
    'flows.expireMinutes': {
        default: 30,
        type: 'number', min: 1, max: 1440,
    },
    'flows.humanHours': {
        default: 4,
        type: 'number', min: 1, max: 168,
    },
    'flows.maxPerMinute': {
        default: 12,
        type: 'number', min: 1, max: 60,
    },
    'flows.optOutWords': {
        default: ['parar', 'stop', 'descadastrar', 'unsubscribe'],
        type: 'list',
        item: (v) => v.toLowerCase()
    },
    'flows.typingMs': {
        default: 800,
        type: 'number', min: 0, max: 5000,
    },
    'flows.webhookSecret': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'for.maxPeople': {
        default: 50,
        type: 'number', min: 1, max: 500,
    },
    'for.pauseSeconds': {
        default: 2,
        type: 'number', min: 0, max: 60,
    },
    'forward.delayMs': {
        default: 1000,
        type: 'number', min: 0, max: 10000,
    },
    'forward.header': {
        default: true,
        type: 'boolean',
    },
    'forward.keepDays': {
        default: 90,
        type: 'number', min: 1, max: 3650,
    },
    'forward.max': {
        default: 10,
        type: 'number', min: 1, max: 50,
    },
    'forward.maxRecipients': {
        default: 30,
        type: 'number', min: 1, max: 200,
    },
    'forward.status': {
        default: true,
        type: 'boolean',
    },
    'get.cache.maxDays': {
        default: 2,
        type: 'number', min: 1, max: 365,
    },
    'get.cache.tmp': {
        default: true,
        type: 'boolean',
    },
    'get.maxDownloadMB': {
        default: 200,
        type: 'number', min: 10, max: 2000,
    },
    'get.maxInlineSizeMB': {
        default: 16,
        type: 'number', min: 1, max: 100,
    },
    'get.maxSizeMB': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'get.showAsMedia': {
        default: true,
        type: 'boolean',
    },
    'giphy.api.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'giphy.tag': {
        default: 'fail',
        type: 'string',
    },
    'gpt.admin.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'gpt.api.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'gpt.api.model': {
        default: 'gpt-4o-mini',
        type: 'string',
        options: OPENAI_MODELS,
    },
    'gpt.credit.since': {
        default: '',
        type: 'string',
        allowEmpty: true,
        validate: (v) => {
            if (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) throw new Error(t('adm.settings.dateFormat'));
            return v;
        }
    },
    'gpt.credit.total': {
        default: 0,
        type: 'number', min: 0, max: 100000,
    },
    'gpt.footer': {
        default: true,
        type: 'boolean',
    },
    'gpt.gif.frameMs': {
        default: 200,
        type: 'number', min: 20, max: 2000,
    },
    'gpt.gif.frames': {
        default: 9,
        type: 'number', min: 2, max: 16,
    },
    'gpt.image.gifModel': {
        default: 'gpt-image-2.6-flare',
        type: 'string',
    },
    'gpt.image.model': {
        default: 'gpt-image-2',
        type: 'string',
    },
    'gpt.image.quality': {
        default: 'auto',
        type: 'string',
        validate: (v) => parseQuality(v),
    },
    'gpt.image.size': {
        default: 'auto',
        type: 'string',
        validate: (v) => parseSize(v),
    },
    'gpt.pricing': {
        default: [],
        type: 'list',
        item: (v) => {
            if (!/^[^=\s]+=\d+(\.\d+)?\/\d+(\.\d+)?$/.test(v)) throw new Error(t('adm.settings.priceFormat', { v }));
            return v;
        }
    },
    'gpt.pricing.auto': {
        default: true,
        type: 'boolean',
    },
    'gpt.pricing.updated': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'gpt.status': {
        default: true,
        type: 'boolean',
    },
    'gpt.timeout.ms': {
        default: 60000,
        type: 'number', min: 5000, max: 300000,
    },
    'gpt.transcribe.model': {
        default: 'gpt-transcribe',
        type: 'string',
    },
    'gpt.tts.instructions': {
        default: 'Fale como um robô: voz metálica, monótona e pausada, sem emoção.',
        type: 'string',
    },
    'gpt.tts.model': {
        default: 'gpt-4o-mini-tts',
        type: 'string',
    },
    'gpt.tts.speed': {
        default: 100,
        type: 'number', min: 50, max: 200,
    },
    'gpt.tts.voice': {
        default: 'onyx',
        type: 'string',
        options: OPENAI_VOICES,
    },
    'me.maxRepeat': {
        default: 500,
        type: 'number', min: 1, max: 1000,
    },
    'monitor.enabled': {
        default: true,
        type: 'boolean',
    },
    'monitor.max': {
        default: 5,
        type: 'number', min: 1, max: 5,
    },
    'monitor.maxRecords': {
        default: 30,
        type: 'number', min: 1, max: 1000,
    },
    'monitor.pool': {
        default: 300,
        type: 'number', min: 120, max: 86400,
    },
    'news.brazil': {
        // The feeds listed at https://rss.feedspot.com/brazil_rss_feeds/ (the page is HTML, not RSS)
        default: [
            'https://braziliangringo.com/feed/',
            'https://brazilianspace.blogspot.com/feeds/posts/default?alt=rss',
            'https://cursosbiblicos.teo.br/feed/',
            'https://feeds.feedburner.com/aviacaobrasil',
            'https://feeds.feedburner.com/Eatrionet',
            'https://foodsafetybrazil.org/feed/',
            'https://jornaldebrasilia.com.br/feed/',
            'https://lyricalbrazil.com/feed/',
            'https://nocoupinbrazil.wordpress.com/feed/',
            'https://rioonwatch.org/?feed=rss2',
            'https://riorealblog.com/feed/',
            'https://vexus.com.br/en/feed/feed.xml',
            'https://www.absoluterio.com.br/blog-feed.xml',
            'https://www.brasilwire.com/feed/'
        ],
        type: 'list',
        item: validateUrlFeed
    },
    'news.g1': {
        default: ['https://g1.globo.com/dynamo/rss2.xml'],
        type: 'list',
        item: validateUrlFeed
    },
    'news.gazeta': {
        default: ['https://www.gazetadopovo.com.br/feed/rss/brasil.xml'],
        type: 'list',
        item: validateUrlFeed
    },
    'news.hack': {
        default: [
            'https://feeds.feedburner.com/TheHackersNews',
            'https://www.bleepingcomputer.com/feed/',
            'https://krebsonsecurity.com/feed/'
        ],
        type: 'list',
        item: validateUrlFeed
    },
    'news.max': {
        default: 5,
        type: 'number', min: 1, max: 10,
    },
    'notes.lockMinutes': {
        default: 5,
        type: 'number', min: 1, max: 120,
    },
    'notes.lockPrivateOnly': {
        default: true,
        type: 'boolean',
    },
    'ocr.engine': {
        default: 'local',
        type: 'string',
        options: ['local', 'gpt'],
        normalize: (v) => v.toLowerCase(),
    },
    'ocr.footer': {
        default: true,
        type: 'boolean',
    },
    'ocr.language': {
        default: 'por+eng',
        type: 'string',
        validate: (v) => {
            if (!/^[a-z_]{3,8}(\+[a-z_]{3,8})*$/i.test(v)) throw new Error('Use códigos do Tesseract separados por +, como por+eng.');
            return v;
        },
    },
    'pixelart.maxParts': {
        default: 3,
        type: 'number', min: 1, max: 10,
    },
    'pixelart.packs': {
        default: ['chuck-norris-lvl'],
        type: 'list',
        item: (v) => {
            if (!/^[A-Za-z0-9._-]{1,100}$/.test(v)) throw new Error(t('adm.settings.badPack', { v }));
            return v;
        }
    },
    'poll.retentionDays': {
        default: 90,
        type: 'number', min: 1, max: 365,
    },
    'screenshot.timeout': {
        default: 30,
        type: 'number', min: 5, max: 120,
    },
    'show.alert.deleted': {
        default: true,
        type: 'boolean',
    },
    'show.alert.edited': {
        default: true,
        type: 'boolean',
    },
    'show.alert.reaction': {
        default: true,
        type: 'boolean',
    },
    'show.alert.status': {
        default: true,
        type: 'boolean',
    },
    'show.delayMs': {
        default: 700,
        type: 'number', min: 0, max: 10000,
    },
    'show.max': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'stats.enable': {
        default: true,
        type: 'boolean',
    },
    'stats.retentionDays': {
        default: 90,
        type: 'number', min: 7, max: 365,
    },
    'status.warnAfter': {
        default: 3,
        type: 'number', min: 1, max: 50,
    },
    'sticker.author': {
        default: 'https://github.com/jpereira/zapbot/',
        type: 'string',
    },
    'sticker.name': {
        default: 'ZapBot',
        type: 'string',
    },
    'stocks.alert.intervalMin': {
        default: 5,
        type: 'number', min: 1, max: 60,
    },
    'stocks.alert.max': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'stocks.alert.msgPrepend': {
        default: '🔔 ',
        type: 'string',
        preserveWhitespace: true,
        allowEmpty: true,
    },
    'stocks.symbols': {
        default: ['USD', 'EUR', 'USDT', 'MSTR'],
        type: 'list',
        item: (v) => {
            const ticker = normalizeTicker(v);
            if (!ticker) throw new Error(t('stocks.badTicker', { value: v }));
            return ticker;
        }
    },
    'stt.beam': {
        default: 1,
        type: 'number', min: 1, max: 10,
    },
    'stt.engine': {
        default: 'local',
        type: 'string',
        options: ['local', 'gpt'],
        normalize: (v) => v.toLowerCase(),
    },
    'stt.footer': {
        default: true,
        type: 'boolean',
    },
    'stt.language': {
        default: 'auto',
        type: 'string',
    },
    'stt.maxMinutes': {
        default: 20,
        type: 'number', min: 1, max: 180,
    },
    'stt.model': {
        default: modelDefault('STT_MODEL', 'large-v3', isSttModel),
        type: 'string',
        // a name faster-whisper knows (src/models.js), or a Hugging Face repository (org/name) of a converted model
        validate: (v) => {
            const { STT_MODEL_NAMES } = require('./constants');
            if (!STT_MODEL_NAMES.includes(v) && !/^[\w.-]+\/[\w.-]+$/.test(v)) throw new Error(t('adm.settings.unsupported', { s: v, list: STT_MODEL_NAMES.join(', ') }));
            return v;
        }
    },
    'stt.vad': {
        default: true,
        type: 'boolean',
    },
    'tldr.footer': {
        default: true,
        type: 'boolean',
    },
    'tldr.maxMsgs': {
        default: 500,
        type: 'number', min: 10, max: 2000,
    },
    'translate.lang': {
        default: 'pt',
        type: 'string',
    },
    'tts.engine': {
        default: 'local',
        type: 'string',
        options: ['local', 'gpt'],
        normalize: (v) => v.toLowerCase(),
    },
    'tts.footer': {
        default: true,
        type: 'boolean',
    },
    'tts.maxChars': {
        default: 32000,
        type: 'number', min: 100, max: 100000,
    },
    'tts.pause': {
        default: 300,
        type: 'number', min: 0, max: 3000,
    },
    'tts.pitch': {
        default: 0,
        type: 'number', min: -12, max: 12,
    },
    'tts.speed': {
        default: 50,
        type: 'number', min: 50, max: 200,
    },
    'tts.voice.en': {
        default: modelDefault('TTS_VOICE_EN', 'en_US-lessac-high', isPiperVoice),
        type: 'string',
    },
    'tts.voice.pt': {
        default: modelDefault('TTS_VOICE_PT', 'pt_PT-tugão-medium', isPiperVoice),
        type: 'string',
    },
    'tts.volume': {
        default: 100,
        type: 'number', min: 20, max: 300,
    },
    'usage.footer': {
        default: true,
        type: 'boolean',
    },
    'usage.logDays': {
        default: 90,
        type: 'number', min: 1, max: 365,
    },
    'wallets.blockscout.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'wallets.enabled': {
        default: true,
        type: 'boolean',
    },
    'wallets.etherscan.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'wallets.intervalMin': {
        default: 5,
        type: 'number', min: 1, max: 1440,
    },
    'wallets.max': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'wallets.retentionDays': {
        default: 365,
        type: 'number', min: 1, max: 3650,
    },
    'warn.max': {
        default: 3,
        type: 'number', min: 0, max: 20,
    },
    'watch.hitsRetentionDays': {
        default: 30,
        type: 'number', min: 1, max: 365,
    },
    'watch.max': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'watch.rules': {
        default: [],
        type: 'list',
        separator: '\n',
        item: (v) => {
            compileRuleWatch(v); // throws Error if the rule is invalid
            return v;
        }
    },
    'watch.showMax': {
        default: 20,
        type: 'number', min: 1, max: 100,
    },
    'weather.city': {
        default: 'Niteroi, Rio de Janeiro, Brazil',
        type: 'string',
    },
    'weather.maxDays': {
        default: 16,
        type: 'number', min: 1, max: 16, // 16: Open-Meteo limit
    },
    'weather.sources': {
        default: ['met', 'cptec'],
        type: 'list',
        item: (v) => {
            const f = v.toLowerCase();
            if (!['met', 'cptec'].includes(f)) throw new Error(t('adm.settings.unsupported', { s: v, list: 'met, cptec' }));
            return f;
        }
    },
    'zapbot.api.enabled': {
        default: false,
        type: 'boolean',
    },
    'zapbot.api.host': {
        default: '127.0.0.1',
        type: 'string',
    },
    'zapbot.api.key': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
        validate: (v) => {
            const min = 20;
            if (v && v.length < min) throw new Error(t('adm.settings.badApiKey', { min }));
            return v;
        },
    },
    'zapbot.api.port': {
        default: 3100,
        type: 'number', min: 1024, max: 65535,
    },
    'zapbot.api.sendTo': {
        default: [],
        type: 'list',
        item: apiDestination
    },
    'zapbot.client.userAgent': {
        default: zapbotUserAgentTemplate,
        type: 'string',
        maxLength: 300,
    },
    'zapbot.email.alerts': {
        default: true,
        type: 'boolean',
    },
    'zapbot.email.antiphishing': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'zapbot.email.from': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'zapbot.email.imap.host': {
        default: '',
        type: 'string',
        allowEmpty: true,
        // smtp.mail.yahoo.com here never answers on 993 (the /bot -test waited 20 s): the IMAP one, suggested
        validate: (v) => {
            if (/^smtp[.-]/i.test(v)) throw new Error(t('adm.settings.imapIsSmtp', { host: v, imap: v.replace(/^smtp/i, 'imap') }));
            return v;
        }
    },
    'zapbot.email.overrideEnv': {
        default: false,
        type: 'boolean',
    },
    'zapbot.email.qr': {
        default: false,
        type: 'boolean',
    },
    'zapbot.email.qrFallbackTerminal': {
        default: true,
        type: 'boolean',
    },
    // Set by a reply "stop" to a QR email (src/qrReplies.js) and by "continue", /set or the web; pairing clears it
    'zapbot.email.qrPaused': {
        default: false,
        type: 'boolean',
    },
    // While the QR emails are paused and the bot waits: one reminder per this time (off: none)
    'zapbot.email.qrPausedReminder': {
        default: '12h',
        type: 'string',
        validate: (v) => {
            const s = String(v).trim().toLowerCase();
            if (['off', 'none'].includes(s)) return 'off';
            const ms = require('./util/when').readDuration(s);
            if (!ms || ms < 5 * 60_000) throw new Error(t('adm.settings.qrReminderBad', { v }));
            return s;
        }
    },
    // The QR emails of one wait: the 1st at once, then one per gap (the last gap repeats); off: only the 1st
    'zapbot.email.qrReminders': {
        default: ['10m', '30m', '1h', '2h', '6h'],
        type: 'list',
        item: (v) => {
            if (['off', 'none'].includes(String(v).trim().toLowerCase())) return null; // "off": only the 1st email
            const ms = require('./util/when').readDuration(String(v).trim());
            if (!ms || ms < 5 * 60_000) throw new Error(t('adm.settings.qrReminderBad', { v }));
            return String(v).trim().toLowerCase();
        }
    },
    'zapbot.email.qrReplyControl': {
        default: true,
        type: 'boolean',
    },
    'zapbot.email.smtp.host': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'zapbot.email.smtp.pass': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
    },
    'zapbot.email.smtp.port': {
        default: 465,
        type: 'number', min: 1, max: 65535,
    },
    'zapbot.email.smtp.user': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'zapbot.email.to': {
        default: '',
        type: 'string',
        allowEmpty: true,
    },
    'zapbot.lang': {
        default: 'en_US',
        type: 'string',
        options: ['en_US', 'pt_BR'],
        normalize: (v) => ({ en: 'en_US', en_us: 'en_US', pt: 'pt_BR', pt_br: 'pt_BR' })[v.toLowerCase().replace('-', '_')] ?? v,
    },
    'zapbot.lang.byCountry': {
        default: true,
        type: 'boolean',
    },
    'zapbot.mcp.enabled': {
        default: false,
        type: 'boolean',
    },
    'zapbot.web.alertsLogOnly': {
        default: false,
        type: 'boolean',
    },
    'zapbot.web.captcha': {
        default: false,
        type: 'boolean',
    },
    'zapbot.web.enabled': {
        default: true,
        type: 'boolean',
    },
    'zapbot.web.host': {
        default: '127.0.0.1',
        type: 'string',
    },
    'zapbot.web.humanCheck': {
        default: true,
        type: 'boolean',
    },
    'zapbot.web.label': {
        default: '',
        type: 'string',
        allowEmpty: true,
        validate: (v) => {
            if (String(v).trim().length > 40) throw new Error(t('adm.settings.labelTooLong'));
            return String(v).trim();
        },
    },
    'zapbot.web.login': {
        default: '',
        type: 'string',
        allowEmpty: true,
        validate: (v) => {
            if (v && !/^[\w.@-]{3,40}$/.test(v)) throw new Error(t('adm.settings.badWebLogin'));
            return v;
        },
    },
    'zapbot.web.pageSize': {
        default: 100,
        type: 'number', min: 20, max: 500,
    },
    'zapbot.web.password': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
        validate: (v) => {
            if (!v || v.startsWith('scrypt$')) return v;
            // 12, the same as the first setup and the change on the web (src/web/setup.js); a stored hash stays valid
            if (v.length < 12) throw new Error(t('login.passwordShort', { min: 12 }));
            return createHash(v);
        },
    },
    'zapbot.web.port': {
        default: 3200,
        type: 'number', min: 1024, max: 65535,
    },
    'zapbot.web.refreshSeconds': {
        default: 15,
        type: 'number', min: 0, max: 300,
    },
    'zapbot.web.sessionHours': {
        default: 12,
        type: 'number', min: 1, max: 720,
    },
    'zapbot.web.sessionTimeout': {
        default: 30,
        type: 'number', min: 0, max: 1440,
    },
    'zapbot.web.totp': {
        default: '',
        type: 'string',
        allowEmpty: true,
        secret: true,
        validate: (v) => {
            if (v && !/^[A-Za-z2-7 =-]{16,}$/.test(v)) throw new Error(t('adm.settings.badTotp'));
            return v.replace(/[\s=-]/g, '').toUpperCase();
        },
    },
    'zapbot.web.trustProxy': {
        default: false,
        type: 'boolean',
    },
    'zapbot.web.url': {
        default: '',
        type: 'string',
        allowEmpty: true,
        validate: (v) => {
            if (v && !/^https?:\/\/[^\s]+$/i.test(v)) throw new Error(t('adm.settings.badUrl', { v }));
            return v.replace(/\/+$/, '');
        },
    },
    'zapbot.web.warnAccess': {
        default: true,
        type: 'boolean',
    },
    'zapbot.web.warnChangedPhone': {
        default: true,
        type: 'boolean',
    }
});

const settings = new Map();

function updateAxiosUserAgent() {
    axios.defaults ??= {};
    axios.defaults.headers ??= {};
    axios.defaults.headers.common ??= {};
    axios.defaults.headers.common['User-Agent'] = getSetting('zapbot.client.userAgent');
}

updateAxiosUserAgent();

const AUTO_UA_PREFIX = /^ZapBot\/\d+\.\d+\.\d+(?: \(devel\))?(?: \(git\+[0-9a-f]{7}\/(?:HEAD|v\d+\.\d+\.\d+)\))?/;

function automaticUserAgentSuffix(value) {
    const match = String(value ?? '').match(AUTO_UA_PREFIX);
    if (!match || match[0].length !== String(value).length && !/^\s/.test(String(value).slice(match[0].length))) return null;
    return String(value).slice(match[0].length);
}

// Once: the old defaults of the local models (small, pt_BR-faber-medium, en_US-lessac-medium) become the new ones
// (STT_MODEL, TTS_VOICE_PT, TTS_VOICE_EN: the best by default); a model chosen by hand is not touched. Done once
// (migrations_done), so a later /set stt.model small stays
const OLD_MODEL_DEFAULTS = [['stt.model', 'small'], ['tts.voice.pt', 'pt_BR-faber-medium'], ['tts.voice.en', 'en_US-lessac-medium']];
async function migrateBestModels() {
    await dbRun('CREATE TABLE IF NOT EXISTS migrations_done (name TEXT PRIMARY KEY, at INTEGER)');
    if (await dbGet("SELECT 1 FROM migrations_done WHERE name = 'best-models'")) return;
    for (const [key, before] of OLD_MODEL_DEFAULTS) {
        const after = SETTINGS_SCHEMA[key].default;
        if (after === before) continue;
        const r = await dbRun('UPDATE settings SET value = ? WHERE key = ? AND value = ?', [JSON.stringify(after), key, JSON.stringify(before)]);
        if (r?.changes) printInfo(`Setting '${key}': ${before} → ${after} (the new default, the best one)`);
    }
    await dbRun("INSERT OR IGNORE INTO migrations_done (name, at) VALUES ('best-models', ?)", [Date.now()]);
}

// Once: bot.admins.notify saved with every category of before 'web' (the default, written at the first start) becomes "all"
async function migrateAdminNotices() {
    if (await dbGet("SELECT 1 FROM migrations_done WHERE name = 'admin-notices-all'")) return;
    const r = await dbRun("UPDATE settings SET value = ? WHERE key = 'bot.admins.notify' AND value = ?",
        [JSON.stringify(['all']), JSON.stringify(['startup', 'denied', 'models', 'crash', 'login'])]);
    if (r?.changes) printInfo("Setting 'bot.admins.notify' → all (the web notices are on too)");
    await dbRun("INSERT OR IGNORE INTO migrations_done (name, at) VALUES ('admin-notices-all', ?)", [Date.now()]);
}

// STT_MODEL, TTS_VOICE_PT and TTS_VOICE_EN changed in config/default.env since the last start: the setting takes the new one
// (and src/models.js downloads it at this start). The value applied is kept (env_applied), so an unchanged .env
// never undoes a later /set; the first time it is only recorded (the setting stays as it was)
const MODEL_ENVS = { 'stt.model': 'STT_MODEL', 'tts.voice.pt': 'TTS_VOICE_PT', 'tts.voice.en': 'TTS_VOICE_EN' };
async function applyModelEnvChanges() {
    await dbRun('CREATE TABLE IF NOT EXISTS env_applied (key TEXT PRIMARY KEY, value TEXT)');
    for (const [key, env] of Object.entries(MODEL_ENVS)) {
        const value = String(process.env[env] ?? '').trim();
        if (!value || value !== SETTINGS_SCHEMA[key].default) continue; // empty, or not a model (modelDefault said why)
        const last = (await dbGet('SELECT value FROM env_applied WHERE key = ?', [key]))?.value;
        if (last === value) continue;
        if (last !== undefined) {
            await dbRun('UPDATE settings SET value = ? WHERE key = ?', [JSON.stringify(value), key]);
            printInfo(`Setting '${key}' → ${value}: ${env} changed in config/default.env (${last} before)`);
        }
        await dbRun('INSERT OR REPLACE INTO env_applied (key, value) VALUES (?, ?)', [key, value]);
    }
}

async function migrateClientUserAgent() {
    const rows = await dbAll(`SELECT key, value FROM settings
        WHERE key IN ('zapbot.client.userAgent', 'weather.userAgent', 'screenshot.userAgent')`);
    const saved = new Map(rows.flatMap(row => {
        try {
            return [[row.key, JSON.parse(row.value)]];
        } catch {
            return [];
        }
    }));
    const key = 'zapbot.client.userAgent';
    const current = saved.get(key) ?? SETTINGS_SCHEMA[key].default;
    const currentText = String(current ?? '');
    const suffix = currentText === zapbotUserAgentTemplate || currentText.startsWith(`${zapbotUserAgentTemplate} `)
        ? currentText.slice(zapbotUserAgentTemplate.length).trim()
        : automaticUserAgentSuffix(current);

    if (suffix !== null) {
        const legacy = [saved.get('weather.userAgent'), saved.get('screenshot.userAgent')]
            .filter(value => typeof value === 'string' && value.trim() &&
                !['auto', 'weather-bot/1.0'].includes(value.trim()) &&
                automaticUserAgentSuffix(value) === null);
        const combined = [suffix.trim(), ...legacy.map(value => value.trim())].filter(Boolean).join(' ');
        const next = `${zapbotUserAgentTemplate}${combined ? ` ${combined}` : ''}`;
        await dbRun('UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
            [JSON.stringify(next), key]);
        settings.set(key, next);
    }

    await dbRun("DELETE FROM settings WHERE key IN ('weather.userAgent', 'screenshot.userAgent')");
}

/*
 * Validates/normalizes a value for the key. Accepts the already typed value (coming from the
 * database) or text (coming from /set). Throws Error with the message for the user.
 */
function validateSetting(key, value) {
    const schema = SETTINGS_SCHEMA[key];
    if (!schema) throw new Error(t('adm.settings.unknown', { key }));

    switch (schema.type) {
        case 'boolean': {
            if (typeof value === 'boolean') return value;
            const v = String(value).trim().toLowerCase();
            if (['on', 'true', '1', 'yes'].includes(v)) return true;
            if (['off', 'false', '0', 'no'].includes(v)) return false;
            throw new Error(t('adm.settings.onOff'));
        }

        case 'number': {
            const n = Number(value);
            if (String(value).trim() === '' || !Number.isInteger(n)) throw new Error(t('adm.settings.integer'));
            if (n < schema.min || n > schema.max) throw new Error(t('adm.settings.range', { min: schema.min, max: schema.max }));
            return n;
        }

        case 'string': {
            let s = String(value ?? '');
            if (!schema.preserveWhitespace) s = s.trim();
            if (schema.normalize) s = schema.normalize(s);
            if (!s.trim() && schema.allowEmpty) return s;
            // API keys go over 100 (OpenAI's sk-proj- ones are ~164)
            const max = schema.secret ? 500 : (schema.maxLength ?? 100);
            if (!s || s.length > max) throw new Error(t('adm.settings.length', { max }));
            if (schema.options && !schema.options.includes(s)) throw new Error(t('adm.settings.unsupported', { s, list: schema.options.join(', ') }));
            return schema.validate ? schema.validate(s) : s;
        }

        case 'list': {
            const items = Array.isArray(value)
                ? value.map(String)
                : String(value ?? '').split(schema.separator ?? /[\s,]+/);
            const list = items.map(v => v.trim()).filter(Boolean)
                .map(schema.item ?? (v => v)).filter(v => v !== null);
            return schema.list ? schema.list([...new Set(list)]) : [...new Set(list)];
        }
    }

    throw new Error(t('adm.settings.badType', { type: schema.type }));
}

/*
 * A saved list with some item that stopped being valid (e.g.: a removed command
 * in a new version): validates item by item and keeps the valid ones. If it is not a
 * list, null (the default applies).
 */
function listWithoutOsInvalid(key, valueSaved) {
    if (SETTINGS_SCHEMA[key]?.type !== 'list') return null;

    let items;
    try {
        items = JSON.parse(valueSaved);
    } catch {
        return null;
    }
    if (!Array.isArray(items)) return null;

    const valid = items.flatMap((item) => {
        try {
            return validateSetting(key, [item]);
        } catch {
            return [];
        }
    });
    return [...new Set(valid)];
}

// What goes to the database for a value (schema.stored: a shorter form that validateSetting reads back)
function storedValue(key, value) {
    const { stored } = SETTINGS_SCHEMA[key];
    return JSON.stringify(stored ? stored(value) : value);
}

async function loadSettings() {
    for (const [key, schema] of Object.entries(SETTINGS_SCHEMA)) {
        await dbRun('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, storedValue(key, schema.default)]);
    }

    await migrateClientUserAgent();
    await migrateBestModels();
    await migrateAdminNotices();
    await applyModelEnvChanges();

    for (const row of await dbAll('SELECT key, value FROM settings')) {
        if (!SETTINGS_SCHEMA[row.key]) {
            printInfo(`Setting '${row.key}' unknown, ignored.`);
            continue;
        }

        try {
            const stored = JSON.parse(row.value);
            settings.set(row.key, validateSetting(row.key, stored));
        } catch (e) {
            const list = listWithoutOsInvalid(row.key, row.value);
            if (list) {
                // E.g.: commands.disabled with a command that no longer exists (/status): the others stay
                settings.set(row.key, list);
                printError(`Setting '${row.key}' with an invalid item (${e.message}), ignored: ${list.join(',') || '(empty)'}`);
                continue;
            }
            printError(`Setting '${row.key}' invalid (${e.message}), using the default.`);
        }
    }

    updateAxiosUserAgent();

    await limitHistoryMonitor(getSetting('monitor.maxRecords'));

    printSuccess(`Loaded ${settings.size} settings (${[...settings.keys()].join(',')})`);
    printSuccess(`Loaded ${getSetting('crypto.coins').length} crypto coins (${getSetting('crypto.coins').join(',')})`);
    printInfo(`debug.enabled=${getSetting('debug.enabled')} commands.disabled=${getSetting('commands.disabled').join(',') || '-'}`);
    printInfo(`Loaded ${getSetting('watch.rules').length} watch rules`);
    // The email settings saved in the database become the QRCODE_EMAIL_* the bot reads (the .env wins)
    require('./mailConfig').applyMailSettings({ boot: true });
}

function getSetting(key) {
    const value = settings.has(key) ? settings.get(key) : SETTINGS_SCHEMA[key]?.default;
    return key === 'zapbot.client.userAgent' ? expandUserAgent(value) : value;
}

/*
 * Value from config/default.env or, if empty, from the setting (e.g.: API keys, timeouts).
 * The .env value goes through the same validation as the setting: invalid is ignored
 * (with a log warning) and the setting applies.
 */
function envOuSetting(env, key) {
    const value = process.env[env]?.trim();
    if (!value) return getSetting(key);

    try {
        return validateSetting(key, value);
    } catch (e) {
        printError(`${env} invalid (${e.message}), using the setting '${key}'.`);
        return getSetting(key);
    }
}

async function setSetting(key, value) {
    value = validateSetting(key, value);
    if (key === 'monitor.max') {
        const { n } = await dbGet('SELECT COUNT(*) AS n FROM monitor_contacts');
        if (value < n) throw new Error(t('adm.settings.monitorMax', { n }));
    }

    await dbRun(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [key, storedValue(key, value)]
    );
    settings.set(key, value);
    if (key === 'zapbot.client.userAgent') updateAxiosUserAgent();
    if (key === 'monitor.maxRecords') await limitHistoryMonitor(value);
    if (require('./mailConfig').isMailSetting(key)) require('./mailConfig').applyMailSettings();
    // a model that is not here (stt.model, tts.voice.*): downloaded in the background, with a notice in your private chat
    if (key === 'stt.model' || key === 'tts.voice.pt' || key === 'tts.voice.en') require('./models').onSettingChanged(key, value).catch(() => {});

    return value;
}

// The categories one admin turned off (/bot -notify, bot.admins.mute)
function adminMuted(phone) {
    const entry = getSetting('bot.admins.mute').find(i => i.split('=')[0] === phone);
    return entry ? entry.split('=')[1].split(',') : [];
}

// What one admin gets: the owner's bot.admins.notify less what they turned off
function adminNotices(phone) {
    const muted = adminMuted(phone);
    return getSetting('bot.admins.notify').filter(c => !muted.includes(c));
}

// Saves what one admin turned off ([]: gets everything the owner sends)
async function setAdminMuted(phone, categories) {
    const others = getSetting('bot.admins.mute').filter(i => i.split('=')[0] !== phone);
    await setSetting('bot.admins.mute', categories.length ? [...others, `${phone}=${categories.join(',')}`] : others);
}

function isDebugMode() {
    return getSetting('debug.enabled');
}

function stickerMeta() {
    return { stickerName: getSetting('sticker.name'), stickerAuthor: getSetting('sticker.author') };
}

module.exports = {
    ADMIN_NOTICES,
    adminMuted,
    adminNotices,
    setAdminMuted,
    SETTINGS_SCHEMA,
    settingDesc,
    loadSettings,
    userCommand,
    envOuSetting,
    getSetting,
    isDebugMode,
    setSetting,
    validateSetting,
    stickerMeta
};

/*
 * Price alerts from /stocks -alert and /crypto -alert.
 */

const { loopGuard } = require('./util/loopGuard');
const axios = require('axios');

const { state } = require('./state');
const { findCommand } = require('./commands/base');
const { QUOTE_TIMEOUT_MS, searchQuote, fmtPriceCrypto, fmtReal, fmtChange } = require('./quotes');
const { dbAll, dbGet, dbReady, dbRun } = require('./db');
const {
    destinationColumns, describeDestinations, describeDestinationsBlock, lineDestination, destinationsSaved, sendToDestinations, extractDestinations,
    recipientsDe, resolveDestinations
} = require('./destinations');
const { pushNotice } = require('./webPush');
const { printError, printInfo } = require('./log');
const { quoteAction, fmtPrice, normalizeTicker } = require('./actions');
const { QUOTE_SUPPORTED, CRYPTO_SUPPORTED } = require('./currencies');
const { inOwnerLanguage, t } = require('./i18n');
const { GetOptFromCommand } = require('./options');
const { getSetting } = require('./settings');
const { formatData, formatDataShort, plural } = require('./util/format');

/*
 * Price alerts: /stocks -alert and /crypto -alert
 * -alert                 → lists the command's alerts, numbered
 * -alert USD > 5.30      → (in /stocks) notifies your private chat when USD goes above R$ 5.30
 * -alert BTC < 90000     → (in /crypto) when BTC drops below $90,000
 * BTC -alert > 90000     → the same, with the currency before -alert
 * -alert -rm 2 | all     → removes alert no. 2 from the list (or all); -rm 1 2 3 removes several
 * -alert BTC > 90000 -to /Grupo L200/  → notifies a group (or a contact,
 * -to /Jorge Pereira/, a number, -to +5521999999999,
 * or by email, -to email) instead of your private chat;
 * repeat -to to notify several
 * -alert BTC > 90000 -msg Time to sell!  → the text goes at the start of the notice; the
 * -msg goes to the end (the text just cannot have a loose " -to "); $COIN, $VALUE, $PRICE... are filled in
 * -alert BTC < 27500, 26500, 24500  → a ladder: each step fires once (also (27500, 26500), 30000..20000/1000
 * and 5%, 10% from the price now); several crossed together make one notice
 * -alert BTC > 100000 -rearm 2  → a fired step is armed again when the price goes 2% back from it
 * Each alert fires ONCE and is removed (a ladder, when its last step fires; with -rearm, never). The check runs every
 * '<stocks|crypto>.alert.intervalMin' minutes. Only the owner creates and removes.
 */
// The settings of each type are '<config>.alert.max' and '<config>.alert.intervalMin'
const ALERT_TYPES = {
    crypto: {
        cmd: '/crypto',
        config: 'crypto',
        supported: (sym) => Boolean(CRYPTO_SUPPORTED[sym]),
        icon: (sym) => CRYPTO_SUPPORTED[sym],
        pair: (sym) => `${sym}/USDT`,
        fmt: (v) => `$${fmtPriceCrypto(v)}`,
        example: 'BTC < 90000',
        prices: async (syms) => {
            const { data } = await axios.get('https://api.binance.com/api/v3/ticker/price', {
                params: { symbols: JSON.stringify(syms.map(sym => `${sym}USDT`)) },
                timeout: QUOTE_TIMEOUT_MS
            });
            return Object.fromEntries(data.map(d => [d.symbol.replace(/USDT$/, ''), Number(d.price)]));
        }
    },
    // Currencies against the real (USD, EUR, GBP, USDT), stocks, ETFs and indexes (/stocks): currencies in brl, the rest in
    // asset currency (brl on B3 tickers, ".SA"; dollars on the others)
    acao: {
        cmd: '/stocks',
        config: 'stocks',
        supported: (sym) => Boolean(QUOTE_SUPPORTED[sym] || normalizeTicker(sym)),
        icon: (sym) => QUOTE_SUPPORTED[sym]?.icon ?? '🏢',
        pair: (sym) => (QUOTE_SUPPORTED[sym] ? `${sym}/BRL` : sym),
        fmt: (v, sym) => (QUOTE_SUPPORTED[sym] ? fmtReal(v) : fmtPrice(v, sym?.endsWith('.SA') ? 'BRL' : 'USD')),
        example: 'USD > 5.30',
        prices: async (syms) => Object.fromEntries(
            await Promise.all(syms.map(async (sym) => [sym, (QUOTE_SUPPORTED[sym] ? await searchQuote(sym) : await quoteAction(sym)).current]))
        )
    }
};

const alertSetting = (type, name) => getSetting(`${type.config}.alert.${name}`);

const OPERATORS = {
    '>': { test: (price, target) => price > target, get text() { return t('alerts.above'); }, icon: '📈' },
    '<': { test: (price, target) => price < target, get text() { return t('alerts.below'); }, icon: '📉' }
};

// "5.30", "5,30" or "90000" (without a thousands separator)
function readValueAlert(text) {
    const v = Number(String(text).replace(',', '.'));
    return Number.isFinite(v) && v > 0 ? v : null;
}

// At most this many steps in one alert (a range like 100000..1/1 would make a million)
const MAX_STEPS = 50;

// A value with 6 significant digits: 30000 stays 30000, 0.000123456789 becomes 0.000123457
const round = (v) => Number(v.toPrecision(6));

/*
 * One comma in a token: a decimal comma ("5,30", "0,0014") or two values without the space
 * ("27500,26500"): a list only with 3 or more digits on both sides and no leading zero
 */
function splitToken(token) {
    const commas = token.split(',');
    if (commas.length === 1) return [token];
    if (commas.length === 2) {
        const [a, b] = commas;
        const decimal = a.replace(/^[+-]/, '').length <= 2 || /^[+-]?0/.test(a) || b.replace(/%$/, '').length <= 2;
        if (decimal) return [token];
    }
    return commas.filter(Boolean);
}

/*
 * The targets of a rule, after the < or >: one value, several (27500, 26500 or (27500, 26500)), a range
 * with a step (30000..20000/1000) or percentages of the price now (5%, -10%: the direction comes from the
 * rule). null when something is not a value.
 * @returns {{ values: number[], percents: number[] } | null}
 */
function readTargets(body) {
    const inner = body.trim().replace(/^\((.*)\)$/s, '$1').trim();
    if (!inner) return null;
    const tokens = inner.split(/\s*;\s*|,\s+|\s+/).filter(Boolean).flatMap(splitToken);
    const values = [];
    const percents = [];
    for (const token of tokens) {
        const range = token.replace(/,/g, '.').match(/^(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
        if (range) {
            const [from, to, step] = range.slice(1).map(Number);
            if (!(step > 0) || !(from > 0) || !(to > 0)) return null;
            const count = Math.floor(Math.abs(to - from) / step + 1e-9) + 1;
            if (count > MAX_STEPS) return { values: new Array(count).fill(1), percents };   // too many: refused later
            for (let i = 0; i < count; i++) values.push(round(from + (to > from ? 1 : -1) * step * i));
            continue;
        }
        const pct = token.match(/^[+-]?(\d+(?:[.,]\d+)?)%$/);
        if (pct) {
            const p = Number(pct[1].replace(',', '.'));
            if (!(p > 0 && p < 100)) return null;
            percents.push(p);
            continue;
        }
        if (!/^\d[\d.,]*$/.test(token)) return null;
        const v = readValueAlert(token);
        if (v === null) return null;
        values.push(v);
    }
    return values.length || percents.length ? { values, percents } : null;
}

/**
 * Reads "USD > 5.30", "USD>5,30", "btc < 90000" and the ladders: "BTC < 27500, 26500, 24500",
 * "BTC < (27500, 26500)", "BTC < 30000..20000/1000", "BTC < 5%, 10%".
 * @returns {{sym: string, op: string, values: number[], percents: number[]} | null}
 */
function readRuleAlert(text) {
    const m = String(text).trim().match(/^([a-z0-9.^=-]+?)\s*([<>])\s*(.+)$/is);
    if (!m) return null;
    const targets = readTargets(m[3]);
    return targets ? { sym: m[1].toUpperCase(), op: m[2], ...targets } : null;
}

/*
 * The steps of a rule with the price now: the percentages become values (fixed at the creation), no
 * repeats, the nearest first (the order they fire in: from the top down in a <, from the bottom up in a >)
 */
function resolveSteps(rule, price) {
    const fromPercent = rule.percents.map(p => round(rule.op === '<' ? price * (1 - p / 100) : price * (1 + p / 100)));
    return sortSteps(rule.op, [...new Set([...rule.values, ...fromPercent])]);
}

const sortSteps = (op, steps) => [...steps].sort((a, b) => (op === '<' ? b - a : a - b));

// The steps of an alert and the ones already fired (an alert from before the ladders: its one target)
const parseList = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v.filter(Number.isFinite) : null; } catch { return null; } };
const stepsOf = (a) => parseList(a.targets) ?? [a.target];
const firedOf = (a) => parseList(a.fired) ?? [];

/*
 * The variables of the -msg: $COIN (or $TOKEN, $SYMBOL, $TICKER, $ASSET), $RULE (< or >), $RULETEXT
 * (below/above), $VALUE or $V (the step(s) crossed), $PRICE, $CHANGE (since the creation), $STEP (3/5),
 * $NEXT (the next step), $LEFT (how far the next one is) and $DATE (the creation). An unknown $WORD stays.
 */
const MESSAGE_VARS = ['RULETEXT', 'RULE', 'VALUE', 'COIN', 'TOKEN', 'SYMBOL', 'TICKER', 'ASSET', 'PRICE', 'CHANGE', 'STEP', 'NEXT', 'LEFT', 'DATE', 'V'];
const MESSAGE_VAR_RE = new RegExp(`\\$(${MESSAGE_VARS.join('|')})(?![A-Za-z0-9_])`, 'gi');

function fillMessage(message, vars) {
    if (!message) return message;
    return message.replace(MESSAGE_VAR_RE, (whole, name) => {
        const key = name.toUpperCase();
        const value = ['TOKEN', 'SYMBOL', 'TICKER', 'ASSET'].includes(key) ? vars.COIN : key === 'V' ? vars.VALUE : vars[key];
        return value == null ? whole : String(value);
    });
}

// The values of the variables when steps of an alert are crossed (also the preview of the web)
function messageVars(kind, a, { crossed, price, firedCount, steps, next }) {
    const type = ALERT_TYPES[kind];
    const fmt = (v) => type.fmt(v, a.symbol);
    // $LEFT: "-1,75%" (the % without the icon of $CHANGE)
    const pct = (v) => (fmtChange(1 + v / 100, 1) ?? '').replace(/^\S+ /, '');
    return {
        COIN: a.symbol,
        RULE: a.op,
        RULETEXT: OPERATORS[a.op].text,
        VALUE: crossed.map(fmt).join(' · '),
        PRICE: fmt(price),
        CHANGE: fmtChange(price, a.price_at_creation) || '',
        STEP: `${firedCount}/${steps.length}`,
        NEXT: next != null ? fmt(next) : t('alerts.noNext'),
        LEFT: next != null ? pct((next / price - 1) * 100) : '',
        DATE: formatData(a.created_at)
    };
}

// -rearm <%>: a fired step is armed again when the price goes this far back from it
function readRearm(text) {
    if (text == null) return null;
    const v = Number(String(text).replace(',', '.').replace(/%$/, ''));
    return Number.isFinite(v) && v >= 0.1 && v <= 50 ? v : NaN;
}

// The price went back far enough from a fired step (below it in a <, above in a >)?
const awayFrom = (op, price, step, rearm) => (op === '<' ? price > step * (1 + rearm / 100) : price < step * (1 - rearm / 100));

const listAlerts = (kind) =>
    dbAll('SELECT * FROM price_alerts WHERE kind = ? ORDER BY id', [kind]);

// Where the notice goes: the -to chats or emails; without them ([]), your private chat
const alertDestinations = (a) => destinationsSaved(a.recipients, lineDestination(a));

/*
 * "-msg|-m <text>": from -msg to the end, with spaces and whatever else comes (the -to already
 * went out first, so it can come after -msg).
 */
const MESSAGE = /(^|\s)-(?:msg|m)(?=\s|$)([\s\S]*)$/;

function extractMessage(text) {
    const m = text.match(MESSAGE);
    if (!m) return { message: null, given: false, rest: text };
    const rest = text.slice(0, m.index).trim();
    return { message: m[2].trim() || null, given: true, rest };
}

// The -msg message, indented below the alert (in the list and in the confirmation)
const messageLine = (kind, a) => (a.message
    ? `\n   💬 ${alertSetting(ALERT_TYPES[kind], 'msgPrepend')}${a.message.replace(/\n/g, '\n   ')}`
    : '');

/*
 * The steps of an alert: "*$27,500*" for one; in a ladder, each one (the fired struck through, with ✅)
 * and the progress, "(1/3)"; 🔁 with -rearm
 */
function describeSteps(kind, a) {
    const type = ALERT_TYPES[kind];
    const steps = stepsOf(a);
    const fired = new Set(firedOf(a));
    const list = steps.map(v => (fired.has(v) ? `~${type.fmt(v, a.symbol)}~ ✅` : `*${type.fmt(v, a.symbol)}*`)).join(' · ');
    return list + (steps.length > 1 ? ` _(${fired.size}/${steps.length})_` : '') + (a.rearm ? ` 🔁 _${a.rearm}%_` : '');
}

// withDestinations: the old "→ A, B" at the end of the line (the removal notices); the lists put them below instead
function describeAlert(kind, a, { withDestinations = true } = {}) {
    const type = ALERT_TYPES[kind];
    const destinations = alertDestinations(a);
    return `${type.icon(a.symbol)} ${type.pair(a.symbol)} ${OPERATORS[a.op].text} ${describeSteps(kind, a)}` +
        (withDestinations && destinations.length ? ` → ${describeDestinations(destinations)}` : '');
}

// What goes under the alert in the list and in the confirmation: where it notifies, one per line, and the message
const detailsAlert = (kind, a, { whenEmpty = '' } = {}) =>
    describeDestinationsBlock(alertDestinations(a), { whenEmpty }) + messageLine(kind, a);

async function priceHandleAlert(kind, { msg, args, admin }) {
    const type = ALERT_TYPES[kind];

    /*
     * Destinations and message are extracted before the price rule, preserving
     * all the -to and the -msg free text.
     */
    const { destinations: destinationsText, given: withDestination, rest: withoutDestination } =
        extractDestinations(args);
    const { message, given: withMessage, rest } = extractMessage(withoutDestination);
    const opts = GetOptFromCommand(rest, findCommand(type.cmd));

    // The notices use your account (in your private chat or in the -to chats): owner and admins only
    if (!admin) {
        await msg.reply(t('alerts.ownerOnly'));
        return;
    }

    const alerts = await listAlerts(kind);

    // -pause / -resume <no....|all>: the same numbers as -rm; a paused alert stays in the list, out of the check
    const pausing = opts.given.has('pause');
    if (pausing || opts.given.has('resume')) {
        const parts = [pausing ? opts.opt.pause : opts.opt.resume, ...opts.argv].join(' ').toLowerCase()
            .split(/[\s,]+/).filter(Boolean);
        const numbers = parts.includes('all') ? alerts.map((_, i) => String(i + 1)) : [...new Set(parts)].sort((a, b) => a - b);
        if (!numbers.length) return msg.reply(t('alerts.whichOnes', { cmd: type.cmd, opt: pausing ? 'pause' : 'resume' }));
        const missing = numbers.filter(n => !/^\d+$/.test(n) || !alerts[Number(n) - 1]);
        if (missing.length) {
            await msg.reply(missing.length > 1
                ? t('alerts.notFoundManyKept', { list: missing.join(', '), cmd: type.cmd })
                : t('alerts.notFoundOne', { n: missing[0] ?? '?', cmd: type.cmd }));
            return;
        }
        const changed = numbers.map(n => alerts[Number(n) - 1]).filter(a => Boolean(a.paused) !== pausing);
        if (!changed.length) {
            await msg.reply(t('alerts.nothingToChange', { which: t(pausing ? 'alerts.allPaused' : 'alerts.noneToResume') }));
            return;
        }
        for (const a of changed) await dbRun('UPDATE price_alerts SET paused = ? WHERE id = ?', [pausing ? 1 : 0, a.id]);
        const list = changed.map(a => `${alerts.indexOf(a) + 1}. ${describeAlert(kind, a, { withDestinations: false })}`).join('\n');
        await msg.reply(t(pausing ? 'alerts.pausedDone' : 'alerts.resumedDone', { n: changed.length, list }));
        return;
    }

    // -rm <no....|all>: -rm 2, -rm 1 2 3 or -rm 1,3 (the list numbers). Does any not exist? None is removed,
    // because removing halfway is worse than not removing
    if (opts.given.has('rm')) {
        const parts = [opts.opt.rm, ...opts.argv].join(' ').toLowerCase()
            .split(/[\s,]+/).filter(Boolean);

        if (parts.includes('all')) {
            await dbRun('DELETE FROM price_alerts WHERE kind = ?', [kind]);
            await msg.reply(t('alerts.removedAll', { count: plural(alerts.length, t('alerts.removedOne'), t('alerts.removedMany')) }));
            return;
        }

        const numbers = [...new Set(parts)].sort((a, b) => a - b);
        if (!numbers.length) return msg.reply(t('alerts.whichOnes', { cmd: type.cmd, opt: 'rm' }));
        const missing = numbers.filter(n => !/^\d+$/.test(n) || !alerts[Number(n) - 1]);

        if (missing.length) {
            await msg.reply(missing.length > 1
                ? t('alerts.notFoundMany', { list: missing.join(', '), cmd: type.cmd })
                : t('alerts.notFoundOne', { n: missing[0] ?? '?', cmd: type.cmd }));
            return;
        }

        const removed = numbers.map(n => alerts[Number(n) - 1]);
        for (const a of removed) await dbRun('DELETE FROM price_alerts WHERE id = ?', [a.id]);
        await msg.reply(removed.length === 1
            ? t('alerts.removedOneDone', { alert: describeAlert(kind, removed[0]) })
            : t('alerts.removedManyDone', { n: removed.length }) + '\n' +
              removed.map(a => `• ${describeAlert(kind, a)}`).join('\n'));
        return;
    }

    const ruleText = opts.argv.join(' ').trim();

    if (!ruleText && withDestination) {
        await msg.reply(t('alerts.toOnlyCreate', { cmd: type.cmd, example: type.example }));
        return;
    }

    if (!ruleText && withMessage) {
        await msg.reply(t('alerts.msgOnlyCreate', { cmd: type.cmd, example: type.example }));
        return;
    }

    if (!ruleText && opts.given.has('rearm')) {
        await msg.reply(t('alerts.rearmOnlyCreate', { cmd: type.cmd, example: type.example }));
        return;
    }

    if (withMessage && !message) {
        await msg.reply(t('alerts.msgEmpty', { cmd: type.cmd, example: type.example }));
        return;
    }

    // Without a rule: lists
    if (!ruleText) {
        if (!alerts.length) {
            await msg.reply(t('alerts.none', { cmd: type.cmd, example: type.example }));
            return;
        }

        const lines = alerts.map((a, i) => t('alerts.listItem', { n: i + 1, alert: describeAlert(kind, a, { withDestinations: false }) + (a.paused ? t('alerts.paused') : ''), details: detailsAlert(kind, a), date: formatDataShort(a.created_at) }));
        await msg.reply(t('alerts.list', {
            cmd: type.cmd,
            items: lines.join('\n\n'),
            every: plural(alertSetting(type, 'intervalMin'), t('alerts.minute'), t('alerts.minutes'))
        }));
        return;
    }

    const rule = readRuleAlert(ruleText);

    if (!rule) {
        await msg.reply(t('alerts.invalidRule', { rule: ruleText, cmd: type.cmd, example: type.example }));
        return;
    }

    if (rule.values.length + rule.percents.length > MAX_STEPS) {
        await msg.reply(t('alerts.tooManySteps', { max: MAX_STEPS }));
        return;
    }

    const rearm = readRearm(opts.opt.rearm);
    if (Number.isNaN(rearm)) {
        await msg.reply(t('alerts.rearmInvalid', { cmd: type.cmd, example: type.example }));
        return;
    }

    if (!type.supported(rule.sym)) {
        await msg.reply(t('alerts.unsupported', { sym: rule.sym, cmd: type.cmd }));
        return;
    }

    // Several -to: a single alert, which notifies all of them
    let destinations = [];

    if (withDestination) {
        destinations = await resolveDestinations(msg, destinationsText, { acceptsEmail: true });
        if (!destinations) return;
    }

    const max = alertSetting(type, 'max');
    const total = (await dbGet('SELECT COUNT(*) AS n FROM price_alerts WHERE kind = ?', [kind])).n;

    if (total >= max) {
        await msg.reply(t('alerts.limit', { max, setting: `${type.config}.alert.max` }));
        return;
    }

    let price;
    try {
        price = (await type.prices([rule.sym]))[rule.sym];
        if (!Number.isFinite(price)) throw new Error('sem preço');
    } catch (err) {
        printError(`${type.cmd} -alert: price of ${rule.sym}:`, err.message);
        await msg.reply(t('alerts.priceFailed', { sym: rule.sym }));
        return;
    }

    const op = OPERATORS[rule.op];
    const steps = resolveSteps(rule, price);
    const fmtList = (list) => list.map(v => type.fmt(v, rule.sym)).join(' · ');

    // Already fulfilled: it would fire right away, which is not what you want from an alert. In a ladder,
    // only the steps already crossed are left out
    const met = steps.filter(v => op.test(price, v));
    const pending = steps.filter(v => !op.test(price, v));
    if (!pending.length) {
        await msg.reply(t('alerts.alreadyMet', { pair: type.pair(rule.sym), op: op.text, target: fmtList(met), price: type.fmt(price, rule.sym) }));
        return;
    }

    const c = destinationColumns(destinations[0]);
    const row = {
        symbol: rule.sym, op: rule.op, target: pending[0], targets: pending.length > 1 ? JSON.stringify(pending) : null, rearm
    };
    await dbRun(
        `INSERT INTO price_alerts (kind, symbol, op, target, targets, rearm, price_at_creation, last_price, last_check_at, created_at,
            dest_id, dest_name, dest_is_group, dest_email, recipients, message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [kind, row.symbol, row.op, row.target, row.targets, rearm, price, price, Date.now(), Date.now(),
            c.dest_id, c.dest_name, c.dest_is_group, c.dest_email, recipientsDe(destinations), message]
    );

    await msg.reply(t('alerts.created', {
        alert: describeAlert(kind, row) +
            describeDestinationsBlock(destinations, { whenEmpty: t('alerts.yourPrivate') }) + messageLine(kind, { message }),
        price: type.fmt(price, rule.sym),
        every: plural(alertSetting(type, 'intervalMin'), t('alerts.minute'), t('alerts.minutes'))
    }) + (met.length ? `\n${t('alerts.skippedMet', { list: fmtList(met), op: op.text })}` : ''));
}

/*
 * Alerts alike (the same kind, coin, direction, message, recipients, -rearm and pause) become one ladder:
 * the oldest stays, with the steps of all of them (and the fired ones), the others go. dry: only the plan.
 * @returns {Promise<{ kind, symbol, op, count, steps: number[], message }[]>}
 */
async function groupSimilarAlerts({ dry = false } = {}) {
    const all = await dbAll('SELECT * FROM price_alerts ORDER BY id');
    const key = (a) => JSON.stringify([a.kind, a.symbol, a.op, (a.message ?? '').trim(), alertDestinations(a), a.rearm ?? null, a.paused ? 1 : 0]);
    const groups = new Map();
    for (const a of all) groups.set(key(a), [...(groups.get(key(a)) ?? []), a]);

    const plans = [];
    for (const list of groups.values()) {
        if (list.length < 2) continue;
        const [keep, ...rest] = list;
        const steps = sortSteps(keep.op, [...new Set(list.flatMap(stepsOf))]);
        const fired = sortSteps(keep.op, [...new Set(list.flatMap(firedOf))].filter(v => steps.includes(v)));
        const pending = steps.filter(v => !fired.includes(v));
        plans.push({ kind: keep.kind, symbol: keep.symbol, op: keep.op, count: list.length, steps, message: keep.message ?? '' });
        if (dry) continue;
        await dbRun('UPDATE price_alerts SET targets = ?, fired = ?, target = ?, created_at = ? WHERE id = ?', [
            JSON.stringify(steps), fired.length ? JSON.stringify(fired) : null, pending[0] ?? steps[0],
            Math.min(...list.map(a => a.created_at)), keep.id
        ]);
        for (const a of rest) await dbRun('DELETE FROM price_alerts WHERE id = ?', [a.id]);
    }
    if (plans.length && !dry) printInfo(`Price alerts: ${plans.reduce((n, p) => n + p.count, 0)} alerts grouped into ${plans.length} ladders`);
    return plans;
}

/*
 * The web's preview of a rule and a message, with the price now: the steps (and the ones already crossed,
 * which are left out) and the notice of the first step as it would arrive. Nothing is saved.
 */
async function previewAlert(kind, { rule: ruleText, message }) {
    const type = ALERT_TYPES[kind];
    if (!type) return { ok: false, error: 'kind: crypto or stocks' };
    const rule = readRuleAlert(String(ruleText ?? ''));
    if (!rule) return { ok: false, error: t('alerts.invalidRule', { rule: ruleText ?? '', cmd: type.cmd, example: type.example }) };
    if (rule.values.length + rule.percents.length > MAX_STEPS) return { ok: false, error: t('alerts.tooManySteps', { max: MAX_STEPS }) };
    if (!type.supported(rule.sym)) return { ok: false, error: t('alerts.unsupported', { sym: rule.sym, cmd: type.cmd }) };
    let price;
    try {
        price = (await type.prices([rule.sym]))[rule.sym];
        if (!Number.isFinite(price)) throw new Error('no price');
    } catch {
        return { ok: false, error: t('alerts.priceFailed', { sym: rule.sym }) };
    }
    const op = OPERATORS[rule.op];
    const steps = resolveSteps(rule, price);
    const pending = steps.filter(v => !op.test(price, v));
    const a = { symbol: rule.sym, op: rule.op, price_at_creation: price, created_at: Date.now() };
    const first = pending[0];
    const vars = first != null ? messageVars(kind, a, { crossed: [first], price: first, firedCount: 1, steps: pending, next: pending[1] ?? null }) : null;
    return {
        ok: true,
        price: type.fmt(price, rule.sym),
        steps: steps.map(v => ({ value: type.fmt(v, rule.sym), met: op.test(price, v) })),
        // the message of the first step, as if the price had just crossed it
        message: vars && message ? `${alertSetting(type, 'msgPrepend')}${fillMessage(String(message), vars)}` : '',
        vars: vars ?? {}
    };
}

/*
 * Periodic check: one tick per minute, which only queries the prices of a type
 * when its '<stocks|crypto>.alert.intervalMin' has passed since the last time. One query per
 * currency, even with several alerts on it.
 */
const lastCheckAlerts = {};
const guard = loopGuard('price alerts');

async function priceCheckAlerts({ force = false } = {}) {
    if (guard.busy() || !state.ready) return;
    const now = Date.now();
    const due = Object.entries(ALERT_TYPES).filter(([kind, type]) =>
        force || now - (lastCheckAlerts[kind] ?? 0) >= alertSetting(type, 'intervalMin') * 60 * 1000);
    if (!due.length) return;

    guard.start();
    for (const [kind] of due) lastCheckAlerts[kind] = now;

    try {
        await dbReady;
        // A paused alert (-alert -pause) is out of the check until -resume
        const alerts = await dbAll('SELECT * FROM price_alerts WHERE COALESCE(paused, 0) = 0 ORDER BY id');

        for (const [kind, type] of due) {
            const ofKind = alerts.filter(a => a.kind === kind);
            if (!ofKind.length) continue;

            let prices;
            try {
                prices = await type.prices([...new Set(ofKind.map(a => a.symbol))]);
            } catch (err) {
                printError(`${type.cmd} alerts: failed to fetch prices:`, err.message);
                continue;
            }

            // The price seen (the web shows where it is between the steps)
            for (const [symbol, price] of Object.entries(prices)) {
                if (Number.isFinite(price)) await dbRun('UPDATE price_alerts SET last_price = ?, last_check_at = ? WHERE kind = ? AND symbol = ?', [price, now, kind, symbol]);
            }

            for (const a of ofKind) {
                const price = prices[a.symbol];
                if (!Number.isFinite(price)) continue;
                const op = OPERATORS[a.op];
                const steps = stepsOf(a);
                const fired = firedOf(a);
                // -rearm: a fired step the price went far enough back from is armed again (silently)
                const rearmed = a.rearm ? fired.filter(v => awayFrom(a.op, price, v, a.rearm)) : [];
                // Every step crossed since the last check, together: a fast fall makes one notice, not one per step
                const crossed = steps.filter(v => !fired.includes(v) && op.test(price, v));
                if (!crossed.length && !rearmed.length) continue;

                const nowFired = sortSteps(a.op, [...fired.filter(v => !rearmed.includes(v)), ...crossed]);
                const pending = steps.filter(v => !nowFired.includes(v));
                const done = !a.rearm && !pending.length;

                // Changes BEFORE notifying: if the send fails, the notice does not repeat on every check.
                // The list was read before the prices came (seconds): an alert paused, removed, edited (the web
                // makes it again with a new id) or fired in that window is not touched, so it does not fire
                const same = 'id = ? AND COALESCE(paused, 0) = 0 AND COALESCE(fired, \'\') = ?';
                const claimed = done
                    ? await dbRun(`DELETE FROM price_alerts WHERE ${same}`, [a.id, a.fired ?? ''])
                    : await dbRun(`UPDATE price_alerts SET fired = ?, target = ? WHERE ${same}`,
                        [nowFired.length ? JSON.stringify(nowFired) : null, pending[0] ?? a.target, a.id, a.fired ?? '']);
                if (!claimed.changes || !crossed.length) continue;

                const change = fmtChange(price, a.price_at_creation);
                const destinations = alertDestinations(a);
                const targets = crossed.map(v => type.fmt(v, a.symbol)).join(' · ');
                const vars = messageVars(kind, a, { crossed, price, firedCount: nowFired.length, steps, next: pending[0] ?? null });
                // The -msg message comes before everything, with its $VARIABLES
                const prepend = alertSetting(type, 'msgPrepend');
                // written for each destination, in its language (src/destinations.js)
                const ladder = () => (steps.length > 1
                    ? `\n${pending.length ? t('alerts.stepLine', { step: vars.STEP, next: vars.NEXT, left: vars.LEFT }) : t('alerts.lastStep', { step: vars.STEP })}`
                    : '');
                const firedText = () => `${prepend}${a.message ? `${fillMessage(a.message, vars)}\n\n` : ''}` +
                    t('alerts.fired', {
                        opIcon: op.icon,
                        icon: type.icon(a.symbol),
                        pair: type.pair(a.symbol),
                        op: op.text,
                        target: targets,
                        price: type.fmt(price, a.symbol),
                        change: change ? t('alerts.sinceCreation', { change }) : '',
                        date: formatData(a.created_at)
                    }) + ladder();
                const subject = () => t('alerts.subject', { pair: type.pair(a.symbol), op: op.text, target: targets });
                inOwnerLanguage(() => pushNotice('price', { title: subject(), body: firedText().replace(/[*_~`]/g, ''), url: '/?view=alerts', tag: `price:${a.id}`, urgent: true }));
                await sendToDestinations(destinations, firedText, { subject }).catch(err => printError('Price alert: failed to notify:', err.message));

                printInfo(`Price alert triggered: ${a.symbol} ${a.op} ${crossed.join(', ')} (now ${price})` +
                    (destinations.length ? ` → ${destinations.map(d => d.email ?? d.id).join(', ')}` : ''));
            }
        }
    } catch (err) {
        printError('Error checking price alerts:', err.message);
    } finally {
        guard.end();
    }
}

// Called in app.js
function priceStartAlerts() {
    setInterval(priceCheckAlerts, 60 * 1000);
}

module.exports = {
    MAX_STEPS,
    extractMessage,
    fillMessage,
    firedOf,
    groupSimilarAlerts,
    previewAlert,
    priceStartAlerts,
    priceHandleAlert,
    priceCheckAlerts,
    readRuleAlert,
    stepsOf
};

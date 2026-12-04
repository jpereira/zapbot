/*
 * /stocks command: market quotes in one place.
 * - currencies against the real (USD, EUR, GBP) and USDT: value, open, previous close, high and low;
 * - stocks, ETFs and indexes (Yahoo Finance): price, change, the day, volume and the 52 weeks.
 * /stocks                  → the enabled ones (setting stocks.symbols; default: USD, EUR, USDT and MSTR)
 * /stocks usd MSTR PETR4.SA → only those, enabled or not
 * /stocks -list            → the enabled ones      -add/-del <SYMBOL>  → turns one on or off
 * /stocks MSTR -alert < 90 → price alert (same structure as /crypto)
 * Crypto stays in /crypto.
 */

const { priceHandleAlert } = require('../priceAlerts');
const { commandUsage } = require('./base');
const { quoteAction, fmtPrice, fmtVolume, normalizeTicker } = require('../actions');
const { searchQuote, fmtReal, fmtChange } = require('../quotes');
const { dbReady } = require('../db');
const { language, t } = require('../i18n');
const { printError } = require('../log');
const { QUOTE_SUPPORTED } = require('../currencies');
const { getSetting, setSetting } = require('../settings');

const isCurrency = (sym) => Boolean(QUOTE_SUPPORTED[sym]);

// The list of requested symbols: "usd mstr", "USD,MSTR"; null for what does not look like a ticker
const readSymbols = (argv) => [...new Set(argv.join(' ').split(/[\s,]+/).filter(Boolean).map(normalizeTicker))];

// A symbol's quote: exchange rate against the real (currencies) or the stock price
const search = (sym) => (isCurrency(sym) ? searchQuote(sym).then((c) => ({ type: 'moeda', ...c })) : quoteAction(sym).then((c) => ({ type: 'acao', ...c })));

// A currency's block (the same output the old rates command had): "🇺🇸 USD/BRL (Dollar)"
function currencyBlock(sym, c) {
    const { icon, name } = QUOTE_SUPPORTED[sym];
    const day = fmtChange(c.current, c.closing);
    const sinceOpening = fmtChange(c.current, c.opening);

    let text = `\n${icon} *${sym}/BRL* _(${name})_\n`;
    text += `   💰 *${fmtReal(c.current)}*${day ? `  ${day}` : ''}\n`;
    text += `   🔔 ${t('stocks.open')}: ${c.opening ? fmtReal(c.opening) : '—'}${sinceOpening ? ` _(${t('stocks.sinceOpen', { change: sinceOpening })})_` : ''}\n`;
    text += `   🏁 ${t('stocks.prevClose')}: ${c.closing ? fmtReal(c.closing) : '—'}\n`;
    if (c.max && c.min) text += `   ${t('stocks.maxMin', { max: fmtReal(c.max), min: fmtReal(c.min) })}\n`;
    return text;
}

// The block of a stock, ETF or index, in the asset's currency
function actionBlock(c) {
    const p = (v) => fmtPrice(v, c.currency);
    const day = fmtChange(c.current, c.closing);
    const sinceOpening = fmtChange(c.current, c.opening);
    const where = [c.name, c.exchange].filter(Boolean).join(' · ');

    let text = `\n🏢 *${c.ticker}*${where ? ` _(${where})_` : ''}\n`;
    text += `   💰 *${p(c.current)}*${day ? `  ${day}` : ''}\n`;
    text += `   🔔 ${t('stocks.open')}: ${c.opening ? p(c.opening) : '—'}${sinceOpening ? ` _(${t('stocks.sinceOpen', { change: sinceOpening })})_` : ''}\n`;
    text += `   🏁 ${t('stocks.prevClose')}: ${c.closing ? p(c.closing) : '—'}\n`;
    if (c.max && c.min) text += `   ${t('stocks.maxMin', { max: p(c.max), min: p(c.min) })}\n`;
    if (c.volume) text += `   📊 ${t('stocks.volume')}: ${fmtVolume(c.volume)}\n`;
    if (c.max52 && c.min52) text += `   🗓️ ${t('stocks.week52', { min: p(c.min52), max: p(c.max52) })}\n`;
    return text;
}

async function cmdStocks(ctx) {
    const { msg, opts } = ctx;
    await dbReady;

    if (opts.given.has('alert')) {
        await priceHandleAlert('acao', ctx);
        return;
    }

    const assets = getSetting('stocks.symbols');

    if (opts.opt.list) {
        const line = (s) => (isCurrency(s) ? `• ${QUOTE_SUPPORTED[s].icon} ${s} — ${QUOTE_SUPPORTED[s].name}` : `• 🏢 ${s}`);
        // Everything the command supports: the enabled ones, the currencies (✅ on the enabled ones) and the ticker kinds
        const currencies = Object.entries(QUOTE_SUPPORTED)
            .map(([s, m]) => `${m.icon} ${s} — ${m.name}${assets.includes(s) ? ' ✅' : ''}`).join('\n');
        await msg.reply(t('stocks.enabledList', {
            list: assets.length ? assets.map(line).join('\n') : t('stocks.listNone'),
            currencies
        }));
        return;
    }

    if (opts.given.has('add') || opts.given.has('del')) {
        const add = opts.given.has('add');
        const raw = add ? opts.opt.add : opts.opt.del;
        if (!String(raw ?? '').trim()) {
            await msg.reply(commandUsage('/stocks'));
            return;
        }
        const sym = normalizeTicker(raw);
        if (!sym) {
            await msg.reply(t('stocks.badTicker', { value: raw }));
            return;
        }

        if (!add) {
            if (!assets.includes(sym)) {
                await msg.reply(t('stocks.notEnabled', { sym }));
                return;
            }
            await setSetting('stocks.symbols', assets.filter((s) => s !== sym));
            await msg.reply(t('stocks.removed', { sym }));
            return;
        }

        if (assets.includes(sym)) {
            await msg.reply(t('stocks.alreadyEnabled', { sym }));
            return;
        }
        // A supported currency goes straight in; a ticker only if Yahoo knows it
        if (isCurrency(sym)) {
            await setSetting('stocks.symbols', [...assets, sym]);
            await msg.reply(t('stocks.added', { sym, name: QUOTE_SUPPORTED[sym].name }));
            return;
        }
        try {
            const c = await quoteAction(sym);
            await setSetting('stocks.symbols', [...assets, sym]);
            await msg.reply(t('stocks.added', { sym, name: c.name ?? sym }));
        } catch (err) {
            if (err.message !== 'notfound') printError(`/stocks -add ${sym}:`, err.message);
            await msg.reply(t(err.message === 'notfound' ? 'stocks.notFound' : 'stocks.failed', { list: sym }));
        }
        return;
    }

    // Without arguments: the enabled ones; with arguments: only the requested ones
    const requests = opts.argv.length ? readSymbols(opts.argv) : assets;
    if (requests.includes(null)) {
        await msg.reply(t('stocks.badTicker', { value: opts.argv.join(' ') }));
        return;
    }
    if (!requests.length) {
        await msg.reply(t('stocks.noneEnabled'));
        return;
    }

    const results = await Promise.allSettled(requests.map(search));
    const notFound = requests.filter((_, i) => results[i].status === 'rejected' && results[i].reason?.message === 'notfound');
    // A ticker Yahoo does not know, alone: clear error; among others, becomes the line's own notice
    if (notFound.length === requests.length) {
        await msg.reply(t('stocks.notFound', { list: notFound.join(', ') }));
        return;
    }

    // -quiet: only the prices, one line per symbol ("USD R$ 5,4321", "MSTR $245.10"), with no header, no details and no footer
    if (opts.opt.quiet) {
        const lines = requests.map((sym, i) => {
            const r = results[i];
            if (r.status === 'rejected') return `${sym} -`;
            return r.value.type === 'moeda' ? `${sym} ${fmtReal(r.value.current)}` : `${r.value.ticker} ${fmtPrice(r.value.current, r.value.currency)}`;
        });
        await msg.reply(lines.join('\n'));
        return;
    }

    const sources = new Set();
    let text = t('stocks.title') + '\n';
    requests.forEach((sym, i) => {
        const r = results[i];
        if (r.status === 'rejected') {
            if (r.reason?.message !== 'notfound') printError(`/stocks ${sym}:`, r.reason?.message);
            text += `\n${isCurrency(sym) ? `${QUOTE_SUPPORTED[sym].icon} *${sym}/BRL* _(${QUOTE_SUPPORTED[sym].name})_` : `🏢 *${sym}*`}\n   ⚠️ _${t(r.reason?.message === 'notfound' ? 'stocks.lineNotFound' : 'stocks.lineUnavailable')}_\n`;
            return;
        }
        sources.add(r.value.source);
        text += r.value.type === 'moeda' ? currencyBlock(sym, r.value) : actionBlock(r.value);
    });

    const now = new Date().toLocaleString(language() === 'pt_BR' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
    text += `\n🕐 _${now}${sources.size ? ` · ${[...sources].join(', ')}` : ''}_\n`;
    text += t('stocks.footer');

    await msg.reply(text);
}

module.exports = { cmdStocks };

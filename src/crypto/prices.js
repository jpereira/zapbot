/*
 * The prices in US$ of the coins of /wallet, from Binance (<SYMBOL>USDT): the stablecoins are 1.
 *   priceUsd(symbol)      now (kept for 5 minutes)
 *   priceUsdAt(symbol, t) at a moment: the close of the 1 h candle that holds it (the last 30 days), or of the day
 *   dailyCloses(symbol)   the close of each UTC day, for the history of the summary of the web
 * A coin Binance does not have (or a failure): null, never a guess. POL (ex-MATIC) uses MATIC before it existed.
 */

const axios = require('axios');

const { printError } = require('../log');

const STABLE = new Set(['USDC', 'USDT', 'DAI', 'USDE', 'USDS', 'FDUSD', 'PYUSD', 'TUSD', 'BUSD', 'USDC.E', 'USDBC', 'USD₮0', 'USDT0']);
const HOUR = 3_600_000;
const DAY = 86_400_000;
const TTL_MS = 5 * 60 * 1000;
const KLINES = 'https://api.binance.com/api/v3/klines';
const cache = new Map();   // symbol → { price, at }
const candles = new Map(); // `${symbol}:${interval}:${openTime}` → close (a closed candle does not change)
const days = new Map();    // symbol → { at, list: [{ open, close }] }

// "WETH" is ETH, "WBTC" is BTC; the rest as it is, in capitals
const normalize = (symbol) => String(symbol ?? '').toUpperCase().replace(/^W(?=(ETH|BTC|SOL|POL)$)/, '');

async function priceUsd(symbol) {
    const s = normalize(symbol);
    if (!s) return null;
    if (STABLE.has(s)) return 1;
    const saved = cache.get(s);
    if (saved && Date.now() - saved.at < TTL_MS) return saved.price;
    try {
        const { data } = await axios.get('https://api.binance.com/api/v3/ticker/price', { params: { symbol: `${s}USDT` }, timeout: 10_000 });
        const price = Number(data?.price);
        const value = Number.isFinite(price) && price > 0 ? price : null;
        cache.set(s, { price: value, at: Date.now() });
        return value;
    } catch (err) {
        if (err.response?.status !== 400) printError(`/wallet: price of ${s}:`, err.message);
        cache.set(s, { price: null, at: Date.now() });
        return null;
    }
}

// The close of one candle of Binance (null: the coin is not there, or not yet at that time)
async function candleClose(symbol, interval, openTime) {
    const key = `${symbol}:${interval}:${openTime}`;
    if (candles.has(key)) return candles.get(key);
    let close = null;
    try {
        const { data } = await axios.get(KLINES, { params: { symbol: `${symbol}USDT`, interval, startTime: openTime, limit: 1 }, timeout: 10_000 });
        const k = Array.isArray(data) ? data[0] : null;
        if (k && Number(k[0]) === openTime && Number(k[4]) > 0) close = Number(k[4]);
    } catch (err) {
        if (err.response?.status !== 400) { printError(`/wallet: price of ${symbol} at ${new Date(openTime).toISOString()}:`, err.message); return null; }
    }
    // only a closed candle is kept for good (the current one still moves)
    if (openTime + (interval === '1h' ? HOUR : DAY) < Date.now()) {
        if (candles.size > 20_000) candles.clear();
        candles.set(key, close);
    }
    return close;
}

/**
 * The price at a moment: the close of the hour (in the last 30 days) or of the UTC day that holds it.
 * @returns {Promise<number|null>}
 */
async function priceUsdAt(symbol, at) {
    const s = normalize(symbol);
    if (!s) return null;
    if (STABLE.has(s)) return 1;
    if (!Number.isFinite(at) || Date.now() - at < 5 * 60_000) return priceUsd(s);
    const hourly = Date.now() - at <= 30 * DAY;
    const span = hourly ? HOUR : DAY;
    const open = Math.floor(at / span) * span;
    const close = await candleClose(s, hourly ? '1h' : '1d', open);
    if (close != null || s !== 'POL') return close;
    return candleClose('MATIC', hourly ? '1h' : '1d', open);
}

// Every daily candle of a coin since a moment, in pages of 1000 (oldest first): [{ open, close }]
async function fetchDays(symbol, since) {
    const list = [];
    let start = Math.floor(since / DAY) * DAY;
    for (let page = 0; page < 5 && start < Date.now(); page++) {
        const { data } = await axios.get(KLINES, { params: { symbol: `${symbol}USDT`, interval: '1d', startTime: start, limit: 1000 }, timeout: 15_000 });
        const rows = Array.isArray(data) ? data : [];
        for (const k of rows) if (Number(k[4]) > 0) list.push({ open: Number(k[0]), close: Number(k[4]) });
        if (rows.length < 1000) break;
        start = Number(rows.at(-1)[0]) + DAY;
    }
    return list;
}

/**
 * The close of each UTC day of a coin since a moment: Map(openTime of the day → close). A stablecoin: null (always 1).
 * A coin Binance does not have: an empty Map. POL: the days before it existed come from MATIC (the same coin, 1:1).
 */
async function dailyCloses(symbol, since) {
    const s = normalize(symbol);
    if (STABLE.has(s)) return null;
    const saved = days.get(s);
    if (saved && Date.now() - saved.at < 10 * 60_000 && saved.since <= since) return saved.map;
    const map = new Map();
    try {
        for (const d of await fetchDays(s, since)) map.set(d.open, d.close);
        if (s === 'POL') {
            const first = Math.min(...map.keys(), Date.now());
            if (first > since) for (const d of await fetchDays('MATIC', since)) if (d.open < first) map.set(d.open, d.close);
        }
    } catch (err) {
        if (err.response?.status !== 400) { printError(`/wallet: daily prices of ${s}:`, err.message); throw err; }
    }
    days.set(s, { at: Date.now(), since, map });
    return map;
}

/**
 * The price now and 24 h ago of several coins (Binance's rolling 24 h): { BTC: { now, before } }. A stablecoin: 1 and 1.
 */
async function prices24h(symbols) {
    const out = {};
    const list = [...new Set(symbols.map(normalize))].filter(s => s && !STABLE.has(s));
    for (const s of symbols.map(normalize)) if (STABLE.has(s)) out[s] = { now: 1, before: 1 };
    if (!list.length) return out;
    try {
        const { data } = await axios.get('https://api.binance.com/api/v3/ticker/24hr', { params: { symbols: JSON.stringify(list.map(s => `${s}USDT`)) }, timeout: 10_000 });
        for (const x of Array.isArray(data) ? data : []) {
            const s = String(x.symbol).replace(/USDT$/, '');
            const now = Number(x.lastPrice);
            const before = Number(x.openPrice);
            if (now > 0 && before > 0) out[s] = { now, before };
        }
    } catch (err) {
        printError('/wallet: prices of 24 h:', err.message);
    }
    return out;
}

const resetPrices = () => { cache.clear(); candles.clear(); days.clear(); };

module.exports = { DAY, STABLE, dailyCloses, normalize, priceUsd, priceUsdAt, prices24h, resetPrices };

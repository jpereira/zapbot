/*
 * The summary of the /wallet wallets (Crypto > Wallets of the web): the value now by asset, the change in 24 h and in
 * the period, and the history of the total. The history is an estimate: the balance of each wallet is taken back in
 * time through its movements (the native coin; the ones the explorer gave and the retention kept), and the daily
 * reading of each wallet (crypto_wallet_daily, one row a day) replaces the estimate on the days it exists. Each day
 * is valued at the close of the coin on Binance (<SYMBOL>USDT); the stablecoins are 1.
 */

const axios = require('axios');

const { dbAll, dbRun } = require('../db');
const { printError } = require('../log');

const DAY = 86_400_000;
const PERIODS = [7, 30, 90, 365, 1095];
const STABLE = new Set(['USDC', 'USDT', 'DAI', 'USDE', 'USDS', 'FDUSD', 'PYUSD']);
const TTL_MS = 10 * 60 * 1000;
const cache = new Map(); // `${symbol}:${days}` → { at, points }

const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

async function createTables() {
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_wallet_daily (
        wallet_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        balance REAL NOT NULL,
        price REAL,
        PRIMARY KEY (wallet_id, day)
    )`);
}

// The reading of today (the last one of the day wins): a real point for the history from now on
async function recordDaily(walletId, balance, price, now = Date.now()) {
    if (!Number.isFinite(balance)) return;
    await dbRun('INSERT OR REPLACE INTO crypto_wallet_daily (wallet_id, day, balance, price) VALUES (?, ?, ?, ?)',
        [walletId, dayKey(now), balance, Number.isFinite(price) ? price : null]);
}

/*
 * The closes of a coin in the period: [{ at, price }] from the oldest; a day each (a week each past a year).
 * A coin Binance does not have, or a failure: [] (the history goes without it).
 */
async function closes(symbol, days) {
    const s = String(symbol).toUpperCase();
    if (STABLE.has(s)) return null; // always 1
    const key = `${s}:${days}`;
    const saved = cache.get(key);
    if (saved && Date.now() - saved.at < TTL_MS) return saved.points;
    const weekly = days > 365;
    try {
        const { data } = await axios.get('https://api.binance.com/api/v3/klines', {
            params: { symbol: `${s}USDT`, interval: weekly ? '1w' : '1d', limit: Math.min(1000, weekly ? Math.ceil(days / 7) + 1 : days + 1) },
            timeout: 15_000
        });
        const points = (Array.isArray(data) ? data : []).map(k => ({ at: Math.min(Number(k[6]), Date.now()), price: Number(k[4]) }))
            .filter(p => Number.isFinite(p.price) && p.price > 0);
        cache.set(key, { at: Date.now(), points });
        return points;
    } catch (err) {
        if (err.response?.status !== 400) printError(`/wallet: history of ${s}:`, err.message);
        cache.set(key, { at: Date.now(), points: [] });
        return [];
    }
}

// The change in 24 h of each coin (Binance's 24 h ticker): { BTC: 1.52, ... } in %
async function changes24h(symbols) {
    const list = symbols.filter(s => !STABLE.has(s));
    if (!list.length) return {};
    try {
        const { data } = await axios.get('https://api.binance.com/api/v3/ticker/24hr', {
            params: { symbols: JSON.stringify(list.map(s => `${s}USDT`)) }, timeout: 10_000
        });
        return Object.fromEntries((Array.isArray(data) ? data : []).map(x => [String(x.symbol).replace(/USDT$/, ''), Number(x.priceChangePercent)])
            .filter(([, v]) => Number.isFinite(v)));
    } catch (err) {
        printError('/wallet: change in 24 h:', err.message);
        return {};
    }
}

/*
 * The balance of a wallet at each time, going back from now: a movement after the time is undone (an in is taken
 * out, an out and its fee come back). A daily reading of that day wins over the estimate.
 */
function balanceAt(wallet, moves, daily) {
    const native = moves.filter(m => m.asset === wallet.symbol && m.status !== 'failed').sort((a, b) => b.at - a.at);
    return (at) => {
        const real = daily.get(dayKey(at));
        if (real != null) return real;
        let balance = wallet.balance ?? 0;
        for (const m of native) {
            if (m.at <= at) break;
            if (m.direction === 'in') balance -= m.amount;
            else if (m.direction === 'out') balance += m.amount + (m.fee ?? 0);
            else balance += m.fee ?? 0;
        }
        return Math.max(0, balance);
    };
}

/**
 * The summary for the web: the totals, the assets and the history of the total in the period.
 * @param {object[]} wallets the wallets ({ id, symbol, balance, balance_usd })
 */
async function portfolio(wallets, days = 30) {
    const period = PERIODS.includes(Number(days)) ? Number(days) : 30;
    const now = Date.now();
    const since = now - period * DAY;
    const symbols = [...new Set(wallets.map(w => w.symbol).filter(Boolean))];
    const [history, change24] = await Promise.all([
        Promise.all(symbols.map(async s => [s, await closes(s, period)])).then(Object.fromEntries),
        changes24h(symbols)
    ]);

    // the price now: the one of the last reading of the wallet (balance_usd / balance), or the last close
    const priceNow = {};
    for (const s of symbols) {
        const w = wallets.find(x => x.symbol === s && x.balance > 0 && x.balance_usd != null);
        priceNow[s] = STABLE.has(s) ? 1 : w ? w.balance_usd / w.balance : history[s]?.at(-1)?.price ?? null;
    }
    const priceAt = (s, at) => {
        if (STABLE.has(s)) return 1;
        const list = history[s] ?? [];
        let found = null;
        for (const p of list) { if (p.at <= at + DAY / 2) found = p.price; else break; }
        return found ?? list[0]?.price ?? null;
    };

    // the times of the chart: the closes of the period (the coin with the most), and now
    const times = [...new Set(Object.values(history).filter(Boolean).flatMap(list => list.map(p => p.at)))]
        .filter(at => at >= since - DAY && at < now - 60_000).sort((a, b) => a - b);
    if (!times.length) for (let at = since; at < now; at += DAY) times.push(at);
    times.push(now);

    const ids = wallets.map(w => w.id);
    const marks = ids.map(() => '?').join(', ');
    const moves = ids.length ? await dbAll(`SELECT wallet_id, at, direction, asset, amount, fee, status FROM crypto_movements WHERE wallet_id IN (${marks}) AND at >= ?`, [...ids, since - DAY]) : [];
    const daily = ids.length ? await dbAll(`SELECT wallet_id, day, balance FROM crypto_wallet_daily WHERE wallet_id IN (${marks}) AND day >= ?`, [...ids, dayKey(since - DAY)]) : [];
    const balanceOf = new Map(wallets.map(w => [w.id, balanceAt(w,
        moves.filter(m => m.wallet_id === w.id),
        new Map(daily.filter(d => d.wallet_id === w.id).map(d => [d.day, d.balance])))]));
    const realDays = new Set(daily.map(d => d.day));

    const series = times.map((at, i) => {
        const last = i === times.length - 1;
        let usd = 0;
        let known = false;
        for (const w of wallets) {
            const balance = last ? (w.balance ?? 0) : balanceOf.get(w.id)(at);
            const price = last ? priceNow[w.symbol] : priceAt(w.symbol, at);
            if (price == null) continue;
            usd += balance * price;
            known = true;
        }
        return { at, usd: known ? usd : null, real: last || realDays.has(dayKey(at)) };
    }).filter(p => p.usd != null);

    // the assets: the amount in all the wallets, the value now and at the start of the period
    const assets = symbols.map(s => {
        const mine = wallets.filter(w => w.symbol === s);
        const amount = mine.reduce((n, w) => n + (w.balance ?? 0), 0);
        const amountThen = mine.reduce((n, w) => n + balanceOf.get(w.id)(times[0]), 0);
        const price = priceNow[s];
        const then = priceAt(s, times[0]);
        return {
            symbol: s, wallets: mine.length, amount, price,
            usd: price != null ? amount * price : null,
            usdThen: then != null ? amountThen * then : null,
            change24h: STABLE.has(s) ? 0 : change24[s] ?? null,
            changePeriod: price != null && then ? (price / then - 1) * 100 : null
        };
    }).sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));

    const total = assets.reduce((n, a) => n + (a.usd ?? 0), 0);
    const totalThen = series[0]?.usd ?? null;
    // 24 h: the value of each asset 24 h ago, by its change (the balance as it is now)
    const total24h = assets.reduce((n, a) => n + (a.usd != null && a.change24h != null ? a.usd / (1 + a.change24h / 100) : a.usd ?? 0), 0);
    return {
        days: period, periods: PERIODS, at: now, total, wallets: wallets.length,
        change24h: total24h ? { usd: total - total24h, pct: (total / total24h - 1) * 100 } : null,
        changePeriod: totalThen ? { usd: total - totalThen, pct: (total / totalThen - 1) * 100 } : null,
        high: series.length ? Math.max(...series.map(p => p.usd)) : null,
        low: series.length ? Math.min(...series.map(p => p.usd)) : null,
        assets: assets.map(a => ({ ...a, share: total ? (a.usd ?? 0) / total : 0 })),
        series,
        estimated: series.some(p => !p.real)
    };
}

const resetPortfolio = () => cache.clear();

module.exports = { PERIODS, createTables, portfolio, recordDaily, resetPortfolio };

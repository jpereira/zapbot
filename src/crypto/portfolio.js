/*
 * The summary of the /wallet wallets (Crypto > Wallets of the web): the coin of each chain (BTC, ETH, POL, SOL) and
 * the tokens with a known price (src/crypto/tokens.js: ERC-20 and SPL, by their contract), valued in US$. Each coin
 * or token of a wallet is a position with its own history.
 *
 * The balances come from the chain, exact:
 *   the coin    Bitcoin by every transaction, the EVM chains by Blockscout's balance history (internal transactions
 *               and fees too), Solana by the balance after each of its transactions (postBalances)
 *   a token     EVM by its transfers (Blockscout), from the balance now back; one whose balance does not match its
 *               transfers (a rebase, a fee on transfer: Aave's aTokens) is out of the history. Solana by the balances
 *               of the tokens after each transaction (postTokenBalances)
 * Solana is read little by little in the background and kept (crypto_balance_points, crypto_token_points: the public
 * RPC is limited); until it reaches the first transaction, the history goes back only that far.
 *
 * The prices: the coins, the close of each UTC day on Binance (<SYMBOL>USDT; POL before it existed: MATIC), now and
 * 24 h ago Binance's rolling 24 h; the tokens, DefiLlama's by the contract (each day, now, 24 h ago). A position whose
 * balance or price at the start of the period is not known is out of the chart and of the change of the period (and
 * said so), never guessed.
 *
 * The change of a period separates what the market did from what came in and went out:
 *   flows   each change of the balance in the period, at the price of its day (in − out, fees included)
 *   market  V1 − V0 − flows (the gain or loss of holding the coins)
 *   return  market / (V0 + Σ wᵢ·flowᵢ), wᵢ the part of the period after the flow (Modified Dietz)
 */

const { balanceHistory, evmTokenHistory, solBalanceAfter, solSignatures } = require('./chains');
const { DAY, STABLE, dailyCloses, normalize, priceUsdAt, prices24h } = require('./prices');
const { tokenCloses, tokenKey, tokenPriceAt, tokenPricesAt, tokenPricesNow } = require('./tokens');
const { dbAll, dbGet, dbRun } = require('../db');
const { printError, printInfo } = require('../log');

const PERIODS = [7, 30, 90, 365, 1095];
const HISTORY_TTL_MS = 10 * 60 * 1000;
const histories = new Map(); // `${chain}:${address}[:${token}]` → { at, since, promise }

const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const startOfDay = (ms) => Math.floor(ms / DAY) * DAY;

async function createTables() {
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_wallet_daily (
        wallet_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        balance REAL NOT NULL,
        price REAL,
        PRIMARY KEY (wallet_id, day)
    )`);
    // Solana: the balance after each transaction (balance null: one that did not touch the SOL of the address)
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_balance_points (
        wallet_id INTEGER NOT NULL,
        sig TEXT NOT NULL,
        at INTEGER NOT NULL,
        slot INTEGER NOT NULL DEFAULT 0,
        balance REAL,
        PRIMARY KEY (wallet_id, sig)
    )`);
    // Solana: the balance of each token (mint) after each transaction that touched it
    const hadTokens = await dbGet("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'crypto_token_points'");
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_token_points (
        wallet_id INTEGER NOT NULL,
        sig TEXT NOT NULL,
        token TEXT NOT NULL,
        at INTEGER NOT NULL,
        slot INTEGER NOT NULL DEFAULT 0,
        balance REAL NOT NULL,
        PRIMARY KEY (wallet_id, sig, token)
    )`);
    // history_done: the backfill reached the first transaction of the wallet
    const columns = (await dbAll('PRAGMA table_info(crypto_wallets)')).map(c => c.name);
    if (!columns.includes('history_done')) await dbRun('ALTER TABLE crypto_wallets ADD COLUMN history_done INTEGER NOT NULL DEFAULT 0');
    // the transactions read before the tokens were kept: read again, now with them
    if (!hadTokens) {
        await dbRun('DELETE FROM crypto_balance_points');
        await dbRun("UPDATE crypto_wallets SET history_done = 0 WHERE chain = 'sol'");
    }
}

const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/*
 * The history of the Solana wallets, a little at a time: first the new
 * ones (any of the last 100 not read yet), then going back from the oldest read, until the first one ever.
 * A complete one only looks for new ones every gapMs. An RPC failure stops it until the next time, without losing
 * what was read.
 */
const lastBackfill = new Map();
// HTTP 429 (the public RPC limits by IP): a pause that grows (5 min, 10, 20… up to 1 h), or the RPC's Retry-After
const backoff = { until: 0, ms: 0 };
const BACKOFF_MIN_MS = 5 * 60_000;
const BACKOFF_MAX_MS = 60 * 60_000;

/*
 * budget: the transactions read in a round, all the wallets together (the ones still incomplete first); delayMs
 * between each request. The defaults (15 a round, 1 s apart, a round a minute) stay well under the public RPC's limit.
 */
async function backfillSolana(wallets, { budget = 15, delayMs = 1000, gapMs = 0 } = {}) {
    if (Date.now() < backoff.until) return;
    let left = budget;
    const solana = wallets.filter(x => x.chain === 'sol').sort((x, y) => (x.history_done ? 1 : 0) - (y.history_done ? 1 : 0));
    for (const w of solana) {
        if (left <= 0) break;
        if (w.history_done && Date.now() - (lastBackfill.get(w.id) ?? 0) < gapMs) continue;
        lastBackfill.set(w.id, Date.now());
        const known = new Set((await dbAll('SELECT sig FROM crypto_balance_points WHERE wallet_id = ?', [w.id])).map(r => r.sig));
        const call = async (fn) => {
            const r = await fn();
            if (delayMs) await pause(delayMs);
            return r;
        };
        const read = async (s) => {
            const r = await call(() => solBalanceAfter(w.address, s.signature));
            if (r === undefined) throw new Error(`no transaction ${s.signature.slice(0, 8)}…`);
            const at = r.at || (s.blockTime ?? 0) * 1000;
            const slot = r.slot || s.slot || 0;
            for (const [mint, balance] of r.tokens ?? []) {
                await dbRun('INSERT OR IGNORE INTO crypto_token_points (wallet_id, sig, token, at, slot, balance) VALUES (?, ?, ?, ?, ?, ?)', [w.id, s.signature, mint, at, slot, balance]);
            }
            await dbRun('INSERT OR IGNORE INTO crypto_balance_points (wallet_id, sig, at, slot, balance) VALUES (?, ?, ?, ?, ?)', [w.id, s.signature, at, slot, r.balance]);
            known.add(s.signature);
            left--;
        };
        try {
            for (const s of await call(() => solSignatures(w.address, { limit: 100 }))) {
                if (left <= 0) break;
                if (!known.has(s.signature)) await read(s);
            }
            while (!w.history_done && left > 0) {
                const oldest = await dbGet('SELECT sig FROM crypto_balance_points WHERE wallet_id = ? ORDER BY at, slot LIMIT 1', [w.id]);
                const page = await call(() => solSignatures(w.address, { before: oldest?.sig ?? null, limit: 50 }));
                for (const s of page) {
                    if (left <= 0) break;
                    if (!known.has(s.signature)) await read(s);
                }
                if (page.length < 50 && page.every(s => known.has(s.signature))) {
                    await dbRun('UPDATE crypto_wallets SET history_done = 1 WHERE id = ?', [w.id]);
                    w.history_done = 1;
                    printInfo(`/wallet: the Solana history of #${w.id} is complete (${known.size} transactions)`);
                }
                if (!page.length) break;
            }
            backoff.ms = 0;
        } catch (err) {
            if (err.response?.status === 429) {
                const retry = Number(err.response.headers?.['retry-after']) * 1000;
                backoff.ms = Math.min(BACKOFF_MAX_MS, Math.max(BACKOFF_MIN_MS, backoff.ms * 2, Number.isFinite(retry) ? retry : 0));
                backoff.until = Date.now() + backoff.ms;
                printError(`/wallet: the Solana RPC limited the requests (HTTP 429): the history waits ${Math.round(backoff.ms / 60_000)} min`);
                return;
            }
            printError(`/wallet: the Solana history of #${w.id}:`, err.response?.status ? `HTTP ${err.response.status}` : err.message);
        }
    }
}

// The history of a Solana wallet, from what the backfill kept
async function solanaHistory(w) {
    const rows = await dbAll('SELECT at, balance FROM crypto_balance_points WHERE wallet_id = ? AND balance IS NOT NULL ORDER BY at, slot', [w.id]);
    const complete = Boolean(w.historyDone);
    return { points: rows.map(r => ({ at: r.at, balance: r.balance })), before: complete ? 0 : null, complete, current: w.balance ?? 0, solana: true };
}

// The history of a token of a Solana wallet, from what the backfill kept (before the first transaction that touched
// it, with the whole history read: none of it)
async function solanaTokenHistory(w, t) {
    const rows = await dbAll('SELECT at, balance FROM crypto_token_points WHERE wallet_id = ? AND token = ? ORDER BY at, slot', [w.id, t.token]);
    const complete = Boolean(w.historyDone);
    return { points: rows.map(r => ({ at: r.at, balance: r.balance })), before: complete ? 0 : null, complete, current: t.amount, solana: true };
}

// The reading of today (the last one of the day wins): the history of the chains without one (Solana)
async function recordDaily(walletId, balance, price, now = Date.now()) {
    if (!Number.isFinite(balance)) return;
    await dbRun('INSERT OR REPLACE INTO crypto_wallet_daily (wallet_id, day, balance, price) VALUES (?, ?, ?, ?)',
        [walletId, dayKey(now), balance, Number.isFinite(price) ? price : null]);
}

// A history kept for a while (one page of the web asks it again for each period)
function cached(key, since, read) {
    const saved = histories.get(key);
    if (saved && Date.now() - saved.at < HISTORY_TTL_MS && saved.since <= since) return saved.promise;
    const promise = read();
    histories.set(key, { at: Date.now(), since, promise });
    promise.catch(() => histories.delete(key));
    return promise;
}

const historyOf = (w, since) => cached(`${w.chain}:${w.address}`, since, () => balanceHistory(w.chain, w.address, since));

// The history of a token of a wallet (EVM: from the balance now, so it is read again when the balance changes)
function tokenHistoryOf(w, t, since) {
    if (w.chain === 'sol') return solanaTokenHistory(w, t);
    return cached(`${w.chain}:${w.address}:${t.token}:${t.raw}`, since, () => evmTokenHistory(w.chain, w.address, t.token, { raw: t.raw, decimals: t.decimals }, since));
}

/*
 * The balance of a wallet at a moment, from its history: the last point at or before it; before the oldest point,
 * the balance before it only when the history is complete (else: not known, null)
 */
function balanceAt(h, at) {
    if (!h) return null;
    const points = h.points;
    if (!points.length || at < points[0].at) return h.complete ? (points.length ? h.before : h.current) : null;
    let lo = 0;
    let hi = points.length - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (points[mid].at <= at) lo = mid; else hi = mid - 1;
    }
    return points[lo].balance;
}

// The daily readings of a wallet as a history (Solana): the last reading of a day is its balance at the end of that
// day (the start of the next one)
async function dailyHistory(walletId, current) {
    const rows = await dbAll('SELECT day, balance FROM crypto_wallet_daily WHERE wallet_id = ? ORDER BY day', [walletId]);
    return { points: rows.map(r => ({ at: Date.parse(`${r.day}T00:00:00Z`) + DAY, balance: r.balance })), before: null, complete: false, current, daily: true };
}

// The price of a coin at the end of a UTC day (the moment of the start of the next one): the close of that day
function closeAt(map, at) {
    if (map === null) return 1;
    return map?.get(startOfDay(at) - DAY) ?? null;
}

const errorText = (err) => (err.response?.status ? `HTTP ${err.response.status}` : err.message);

/**
 * The summary for the web.
 * @param {object[]} wallets [{ id, chain, address, name, symbol, balance, historyDone }]
 */
async function portfolio(wallets, days = 30) {
    const period = PERIODS.includes(Number(days)) ? Number(days) : 30;
    const now = Date.now();
    const step = period > 365 ? 7 : 1;
    // the moments of the chart: the end of each day (each week past a year) and now; the first is the start
    const today = startOfDay(now);
    const times = [];
    for (let k = Math.ceil(period / step); k >= 0; k--) times.push(today - k * step * DAY);
    const t0 = times[0];
    times.push(now);

    // the positions: the coin of each wallet and each of its tokens with a known price (the others are listed apart)
    const byId = new Map(wallets.map(w => [w.id, w]));
    // (as they count: one marked as spam is out, src/crypto/wallets.js)
    const tokenRows = (await require('./wallets').allTokens(wallets.map(w => w.id))).filter(t => byId.has(t.wallet_id));
    const positions = [
        ...wallets.map(w => ({ w, kind: 'native', key: normalize(w.symbol), symbol: normalize(w.symbol), chain: null })),
        ...tokenRows.filter(t => t.status === 'ok' && tokenKey(byId.get(t.wallet_id).chain, t.token)).map(t => {
            const w = byId.get(t.wallet_id);
            return { w, kind: 'token', key: tokenKey(w.chain, t.token), symbol: t.symbol, chain: w.chain, t };
        })
    ].filter(p => p.key);

    const nativeKeys = [...new Set(positions.filter(p => p.kind === 'native').map(p => p.key))];
    const tokenKeys = [...new Set(positions.filter(p => p.kind === 'token').map(p => p.key))];
    const isToken = new Set(tokenKeys);
    const quiet = (fallback) => (err) => { printError('/wallet: the prices of the summary:', errorText(err)); return fallback; };
    const [nativeCloses, live, tokenDaily, tokenNow, token24] = await Promise.all([
        Promise.all(nativeKeys.map(async s => [s, await dailyCloses(s, t0 - 2 * DAY).catch(() => new Map())])).then(Object.fromEntries),
        prices24h(nativeKeys),
        Promise.all(tokenKeys.map(async k => [k, await tokenCloses(k, t0 - 2 * DAY).catch(() => new Map())])).then(Object.fromEntries),
        tokenPricesNow(tokenKeys).catch(quiet({})),
        tokenPricesAt(tokenKeys, now - DAY).catch(quiet({}))
    ]);
    const closes = { ...nativeCloses, ...tokenDaily };
    const priceNow = (k) => (isToken.has(k) ? tokenNow[k] : live[k]?.now) ?? null;
    const price24 = (k) => (isToken.has(k) ? token24[k] : live[k]?.before) ?? null;
    const priceAtHour = (k, at) => (isToken.has(k) ? tokenPriceAt(k, at).catch(() => null) : priceUsdAt(k, at));

    // each position: its history (exact from the chain; a failure: out of the history)
    const rows = await Promise.all(positions.map(async p => {
        let h = null;
        let error = null;
        let needsKey = false;
        try {
            h = p.kind === 'native' ? await historyOf(p.w, t0 - DAY) : await tokenHistoryOf(p.w, p.t, t0 - DAY);
        } catch (err) {
            error = errorText(err);
            needsKey = Boolean(err.needsKey);
            if (!err.needsKey) printError(`/wallet: history of ${p.symbol} in ${p.w.name || p.w.address} (${p.w.chain}):`, error);
        }
        if (!h && !error && p.kind === 'native') h = p.w.chain === 'sol' ? await solanaHistory(p.w) : await dailyHistory(p.w.id, p.w.balance);
        const current = h?.current ?? (p.kind === 'native' ? p.w.balance : p.t.amount) ?? 0;
        return { ...p, h, current, error, needsKey };
    }));

    // in the period: the balance and the price at its start are known (and the history is consistent)
    const usable = (r) => r.h && !r.h.inconsistent;
    const inPeriod = rows.filter(r => usable(r) && balanceAt(r.h, t0) != null && closeAt(closes[r.key], t0) != null && priceNow(r.key) != null);
    const out = rows.filter(r => !inPeriod.includes(r)).map(r => ({
        id: r.w.id, name: r.w.name, chain: r.w.chain, symbol: r.symbol, token: r.kind === 'token',
        usd: priceNow(r.key) != null ? r.current * priceNow(r.key) : null,
        since: r.h?.points?.length ? r.h.points[0].at : null,
        reason: r.needsKey ? 'needsKey' : r.error ? 'error' : r.h?.inconsistent ? 'inconsistent' : r.h?.solana && !r.h.complete && balanceAt(r.h, t0) == null ? 'loading'
            : r.h?.daily ? 'daily' : priceNow(r.key) == null || closeAt(closes[r.key], t0) == null ? 'price' : 'history'
    }));

    const series = times.map((at, i) => {
        const last = i === times.length - 1;
        let usd = 0;
        for (const r of inPeriod) {
            const balance = last ? r.current : balanceAt(r.h, at);
            const price = last ? priceNow(r.key) : closeAt(closes[r.key], at) ?? null;
            if (balance == null || price == null) return null;
            usd += balance * price;
        }
        return { at, usd };
    });
    // a day without the close of a coin (the source out that day) is left out of the line, not drawn as zero
    const line = series.filter(Boolean);

    // the change of the period: the flows (each change of the balance, at the close of its day), the market, the return
    const change = async (rowsIn, from, valueAtStart, priceAtFlow) => {
        if (!rowsIn.length) return null;
        let v0 = 0;
        let v1 = 0;
        let flows = 0;
        let weighted = 0;
        for (const r of rowsIn) {
            const [b0, p0, p1] = [balanceAt(r.h, from), valueAtStart(r), priceNow(r.key)];
            v0 += b0 * p0;
            v1 += r.current * p1;
            let previous = b0;
            const moves = r.h.points.filter(p => p.at > from && p.at <= now).map(p => ({ at: p.at, balance: p.balance }));
            // what the last point does not have yet (a Bitcoin transaction in the mempool): a flow now
            moves.push({ at: now, balance: r.current });
            for (const m of moves) {
                const delta = m.balance - previous;
                previous = m.balance;
                if (Math.abs(delta) < 1e-12) continue;
                const price = m.at >= now ? p1 : await priceAtFlow(r, m.at);
                if (price == null) return null;
                flows += delta * price;
                weighted += delta * price * ((now - m.at) / (now - from));
            }
        }
        const market = v1 - v0 - flows;
        const base = v0 + weighted;
        return { from, start: v0, end: v1, flows, market, pct: base > 0 ? (market / base) * 100 : null };
    };
    const changePeriod = await change(inPeriod, t0, r => closeAt(closes[r.key], t0), async (r, at) => closeAt(closes[r.key], at + DAY) ?? priceNow(r.key));
    // 24 h: the price of 24 h ago; the flows at the price of their hour
    const in24 = rows.filter(r => usable(r) && balanceAt(r.h, now - DAY) != null && price24(r.key) != null && priceNow(r.key) != null);
    const change24h = await change(in24, now - DAY, r => price24(r.key), (r, at) => priceAtHour(r.key, at));

    // the assets: the same coin or token of all the wallets, at the price now
    const keys = [...new Set(rows.map(r => r.key))];
    const assets = keys.map(k => {
        const mine = rows.filter(r => r.key === k);
        const amount = mine.reduce((n, r) => n + r.current, 0);
        const price = priceNow(k);
        const start = closeAt(closes[k], t0);
        const before = price24(k);
        return {
            key: k, symbol: mine[0].symbol, token: mine[0].kind === 'token', chain: mine[0].chain, contract: mine[0].t?.token ?? null,
            wallets: new Set(mine.map(r => r.w.id)).size, amount, price,
            usd: price != null ? amount * price : null,
            change24h: price != null && before ? (price / before - 1) * 100 : null,
            changePeriod: price != null && start ? (price / start - 1) * 100 : null
        };
    }).sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
    const total = assets.reduce((n, a) => n + (a.usd ?? 0), 0);
    const values = line.map(p => p.usd);
    // the tokens out of the total: a DeFi receipt (in the DeFi tab) or without a known price
    const apart = (status) => tokenRows.filter(t => t.status === status).map(t => ({
        id: t.wallet_id, name: byId.get(t.wallet_id).name, chain: byId.get(t.wallet_id).chain, symbol: t.symbol, amount: t.amount, reason: t.reason, contract: t.token
    }));

    return {
        days: period, periods: PERIODS, at: now, wallets: wallets.length, tokens: positions.filter(p => p.kind === 'token').length,
        total, unpriced: assets.filter(a => a.usd == null).map(a => a.symbol),
        assets: assets.map(a => ({ ...a, share: total > 0 && a.usd != null ? a.usd / total : 0 })),
        series: line, high: values.length ? Math.max(...values) : null, low: values.length ? Math.min(...values) : null,
        changePeriod, change24h, inPeriod: inPeriod.length, outOfPeriod: out,
        // how much of the value now is out of the chart (its history not read); a re-read asked in the web
        outUsd: out.reduce((n, o) => n + (o.usd ?? 0), 0), reread: rereadStatus(),
        defiTokens: apart('defi'), unpricedTokens: apart('unpriced'),
        // each wallet now: its coin and its tokens with a price
        byWallet: wallets.map(w => {
            const mine = rows.filter(r => r.w.id === w.id && priceNow(r.key) != null);
            const usd = (kind) => mine.filter(r => r.kind === kind).reduce((n, r) => n + r.current * priceNow(r.key), 0);
            return { id: w.id, name: w.name, chain: w.chain, coinUsd: usd('native'), tokensUsd: usd('token'), usd: usd('native') + usd('token') };
        }),
        // each coin and token of each wallet: its price now and the change in 24 h
        holdings: rows.map(r => {
            const price = priceNow(r.key);
            const before = price24(r.key);
            return { id: r.w.id, chain: r.w.chain, symbol: r.symbol, token: r.t?.token ?? null, price, change24h: price != null && before ? (price / before - 1) * 100 : null };
        }),
        stable: nativeKeys.filter(s => STABLE.has(s))
    };
}

// The start of the chart of a period (portfolio's t0)
function periodStart(period, now = Date.now()) {
    const step = period > 365 ? 7 : 1;
    return startOfDay(now) - Math.ceil(period / step) * step * DAY;
}

/*
 * The histories read again (asked in the web: ↻ Re-read the histories): the ones kept are dropped and each coin and
 * token is read in its turn, one at a time, so the page shows how far it got (0 to 100%). The next summary uses them.
 */
const reread = { running: false, done: 0, total: 0, failed: 0, startedAt: 0, finishedAt: 0, cancelled: false };
const rereadStatus = () => ({ ...reread, pct: reread.total ? Math.round((reread.done / reread.total) * 100) : 100 });

async function rereadHistories(wallets, days = 30) {
    if (reread.running) return rereadStatus();
    const period = PERIODS.includes(Number(days)) ? Number(days) : 30;
    const since = periodStart(period) - DAY;
    const byId = new Map(wallets.map(w => [w.id, w]));
    const tokens = (await require('./wallets').allTokens(wallets.map(w => w.id)))
        .filter(t => byId.has(t.wallet_id) && t.status === 'ok' && tokenKey(byId.get(t.wallet_id).chain, t.token));
    const jobs = [
        ...wallets.map(w => () => (w.chain === 'sol' ? solanaHistory(w) : historyOf(w, since))),
        ...tokens.map(t => () => tokenHistoryOf(byId.get(t.wallet_id), t, since))
    ];
    histories.clear();
    Object.assign(reread, { running: true, done: 0, total: jobs.length, failed: 0, startedAt: Date.now(), finishedAt: 0, cancelled: false });
    (async () => {
        for (const job of jobs) {
            // cancelled in the web (the ✕ of its bar): what was read stays, the rest is not
            if (reread.cancelled) break;
            try {
                await job();
            } catch {
                reread.failed++;
            }
            reread.done++;
        }
        Object.assign(reread, { running: false, finishedAt: Date.now() });
        printInfo(`/wallet: histories read again (${reread.done - reread.failed} of ${reread.total}; ${reread.failed} failed${reread.cancelled ? '; cancelled' : ''})`);
    })();
    return rereadStatus();
}

const resetPortfolio = () => {
    histories.clear();
    lastBackfill.clear();
    Object.assign(backoff, { until: 0, ms: 0 });
    Object.assign(reread, { running: false, done: 0, total: 0, failed: 0, startedAt: 0, finishedAt: 0 });
};

// Stops the re-read of the histories after the one being read
const cancelReread = () => { if (reread.running) reread.cancelled = true; return rereadStatus(); };

module.exports = { PERIODS, backfillSolana, cancelReread, balanceAt, createTables, portfolio, recordDaily, rereadHistories, rereadStatus, resetPortfolio };

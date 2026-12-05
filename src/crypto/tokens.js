/*
 * The prices of the tokens of the wallets (ERC-20, SPL) in US$, by the address of the contract (the mint), never by
 * the symbol (anyone can make a token called USDC): DefiLlama (coins.llama.fi, no key), now, at a moment and the
 * price of each day. Only a price with a confidence of 0.9 or more counts.
 *
 * Which token has a value (classify):
 *   defi      a receipt of a DeFi protocol (Aave's aTokens and debt tokens): it is in the DeFi tab, not counted here
 *   ok        EVM: priced by DefiLlama and listed by the explorer (Blockscout's exchange_rate), the two within 10%;
 *             Solana: priced by DefiLlama
 *   unpriced  the others (most are the airdrops of spam): listed, never in a total
 */

const axios = require('axios');
const { DAY } = require('./prices');

const LLAMA = 'https://coins.llama.fi';
const TIMEOUT_MS = 20_000;
const CONFIDENCE = 0.9;
const NOW_TTL_MS = 5 * 60_000;
const CHART_TTL_MS = 10 * 60_000;
const CHUNK = 40;
const CHART_SPAN = 500;
const LLAMA_CHAIN = { eth: 'ethereum', base: 'base', arbitrum: 'arbitrum', optimism: 'optimism', polygon: 'polygon', sol: 'solana' };

const nowCache = new Map(); // key → { at, price }
const atCache = new Map(); // `${key}@${hour}` → price
const charts = new Map(); // key → { at, since, promise }

// The DefiLlama key of a token ('ethereum:0x…', 'solana:<mint>'); null on a chain it does not cover
const tokenKey = (chain, contract) => (LLAMA_CHAIN[chain] && contract ? `${LLAMA_CHAIN[chain]}:${chain === 'sol' ? contract : String(contract).toLowerCase()}` : null);

const confident = (c) => (c && Number.isFinite(c.price) && c.price > 0 && (c.confidence ?? 0) >= CONFIDENCE ? c.price : null);

async function fetchChunks(keys, url) {
    const out = {};
    for (let i = 0; i < keys.length; i += CHUNK) {
        const chunk = keys.slice(i, i + CHUNK);
        const { data } = await axios.get(url(chunk.map(encodeURIComponent).join(',')), { timeout: TIMEOUT_MS });
        for (const k of chunk) out[k] = confident(data?.coins?.[k]);
    }
    return out;
}

/** The price now of each key: { key: price|null } */
async function tokenPricesNow(keys) {
    const want = [...new Set(keys.filter(Boolean))];
    const fresh = want.filter(k => !(Date.now() - (nowCache.get(k)?.at ?? 0) < NOW_TTL_MS));
    if (fresh.length) {
        const got = await fetchChunks(fresh, (list) => `${LLAMA}/prices/current/${list}?searchWidth=4h`);
        for (const k of fresh) nowCache.set(k, { at: Date.now(), price: got[k] });
    }
    return Object.fromEntries(want.map(k => [k, nowCache.get(k)?.price ?? null]));
}

/** The price of each key at a moment (the nearest within 4 h); now, the price now */
async function tokenPricesAt(keys, at) {
    if (Date.now() - at < NOW_TTL_MS) return tokenPricesNow(keys);
    const hour = Math.floor(at / 3_600_000);
    const want = [...new Set(keys.filter(Boolean))];
    const fresh = want.filter(k => !atCache.has(`${k}@${hour}`));
    if (fresh.length) {
        const got = await fetchChunks(fresh, (list) => `${LLAMA}/prices/historical/${Math.floor(at / 1000)}/${list}?searchWidth=4h`);
        for (const k of fresh) atCache.set(`${k}@${hour}`, got[k]);
    }
    return Object.fromEntries(want.map(k => [k, atCache.get(`${k}@${hour}`) ?? null]));
}

const tokenPriceAt = async (key, at) => (await tokenPricesAt([key], at))[key] ?? null;

/*
 * The price of a token at the end of each UTC day (the start of the next one), as dailyCloses (src/crypto/prices.js):
 * Map(the start of the day → price). DefiLlama gives one price a day near 00:00 UTC; that price closes the day before.
 */
function tokenCloses(key, since) {
    const saved = charts.get(key);
    if (saved && Date.now() - saved.at < CHART_TTL_MS && saved.since <= since) return saved.promise;
    const promise = (async () => {
        const map = new Map();
        const first = Math.floor(since / DAY) * DAY;
        for (let start = first; start <= Date.now(); start += CHART_SPAN * DAY) {
            const { data } = await axios.get(`${LLAMA}/chart/${encodeURIComponent(key)}`, {
                params: { start: Math.floor(start / 1000), span: CHART_SPAN, period: '1d', searchWidth: '6h' }, timeout: TIMEOUT_MS
            });
            const coin = data?.coins?.[key];
            if (!coin || (coin.confidence ?? 0) < CONFIDENCE) continue;
            for (const p of coin.prices ?? []) {
                if (Number.isFinite(p.price) && p.price > 0) map.set(Math.round((p.timestamp * 1000) / DAY) * DAY - DAY, p.price);
            }
        }
        return map;
    })();
    charts.set(key, { at: Date.now(), since, promise });
    promise.catch(() => charts.delete(key));
    return promise;
}

// A receipt of a DeFi protocol: Aave's aTokens and debt tokens (their value is in the DeFi tab, with the debt)
const isReceipt = (t) => /^aave\b/i.test(String(t.name ?? '')) || /^(variable|stable)Debt/i.test(String(t.symbol ?? ''));

/**
 * What a token of a wallet is (see the top), with its price now
 * @param {{ name, symbol, explorerPrice }} t  explorerPrice: the explorer's (EVM; null when it does not list it)
 * @returns {{ status: 'defi'|'ok'|'unpriced', price: number|null, reason: string|null }}
 */
function classify(chain, t, price) {
    if (isReceipt(t)) return { status: 'defi', price: price ?? null, reason: null };
    if (price == null) return { status: 'unpriced', price: null, reason: 'noPrice' };
    if (chain !== 'sol') {
        if (!(t.explorerPrice > 0)) return { status: 'unpriced', price: null, reason: 'unlisted' };
        if (Math.abs(price / t.explorerPrice - 1) > 0.1) return { status: 'unpriced', price: null, reason: 'divergent' };
    }
    return { status: 'ok', price, reason: null };
}

const resetTokens = () => { nowCache.clear(); atCache.clear(); charts.clear(); };

module.exports = { classify, isReceipt, resetTokens, tokenCloses, tokenKey, tokenPriceAt, tokenPricesAt, tokenPricesNow };

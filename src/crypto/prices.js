/*
 * The price in US$ of a coin (the wallets of /wallet): the stablecoins are 1; the rest, Binance's <SYMBOL>USDT, kept for
 * 5 minutes. A coin Binance does not have (or a failure): null, and the movement goes without the value in dollars.
 */

const axios = require('axios');

const { printError } = require('../log');

const STABLE = new Set(['USDC', 'USDT', 'DAI', 'USDE', 'USDS', 'FDUSD', 'PYUSD', 'TUSD', 'BUSD', 'USDC.E', 'USDBC', 'USD₮0', 'USDT0']);
const TTL_MS = 5 * 60 * 1000;
const cache = new Map(); // symbol → { price, at }

async function priceUsd(symbol) {
    const s = String(symbol ?? '').toUpperCase().replace(/^W(?=(ETH|BTC|SOL|POL)$)/, '');
    if (!s) return null;
    if (STABLE.has(s)) return 1;
    const saved = cache.get(s);
    if (saved && Date.now() - saved.at < TTL_MS) return saved.price;
    try {
        const { data } = await axios.get('https://api.binance.com/api/v3/ticker/price', { params: { symbol: `${s === 'POL' ? 'POL' : s}USDT` }, timeout: 10_000 });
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

const resetPrices = () => cache.clear();

module.exports = { priceUsd, resetPrices };

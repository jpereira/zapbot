/*
 * The icons of the wallets' page: each coin, each chain (the badge on a token) and each token, kept in
 * CACHE_DIR/crypto-icons as a PNG of 64 px. The page only loads images of its own server (its CSP), so the server
 * fetches each icon once and serves the copy:
 *   a coin, a chain   DefiLlama's icon of the chain (icons.llamao.fi)
 *   an EVM token      the icon the explorer gives (Blockscout's icon_url, kept with the token at each read), else
 *                     DefiLlama's by the contract (token-icons.llamao.fi)
 *   a Solana token    the icon of Jupiter's token list (lite-api.jup.ag), by its mint
 *   a DeFi protocol   DefiLlama's icon of the protocol (icons.llamao.fi/icons/protocols)
 * An icon that could not be had is tried again after 6 hours (the page draws the letter of the symbol meanwhile).
 * The URL of a token's icon comes from the token itself (anyone creates one): only https, never an address of the
 * local network (httpGetSafe), at most 1 MB, and what comes back is redrawn as a PNG (sharp): only an image is served.
 */
const crypto = require('crypto');
const path = require('path');
const axios = require('axios');
const fs = require('fs-extra');
const { CACHE_DIR } = require('../constants');
const { EVM } = require('./chains');
const { dbGet } = require('../db');
const { httpGetSafe } = require('../util/url');

const DIR = path.join(CACHE_DIR, 'crypto-icons');
const SIZE = 64;
const MAX_BYTES = 1024 * 1024;
const TIMEOUT_MS = 8000;
const RETRY_MS = 6 * 3600_000;

const LLAMA = (slug) => `https://icons.llamao.fi/icons/chains/rsz_${slug}.jpg`;
// the icon of each chain (its badge) and of each coin
const CHAIN_SLUG = { btc: 'bitcoin', eth: 'ethereum', base: 'base', arbitrum: 'arbitrum', optimism: 'optimism', polygon: 'polygon', sol: 'solana' };
const COIN_SLUG = { BTC: 'bitcoin', ETH: 'ethereum', POL: 'polygon', MATIC: 'polygon', SOL: 'solana' };
// the protocols of /defi (src/web/crypto.js PROTOCOLS), by DefiLlama's name
const PROTOCOL_SLUG = { aave: 'aave-v3', morpho: 'morpho-blue', orca: 'orca', prjx: 'project-x', liquidswap: 'liquidswap' };

// The image at a URL, as a PNG of SIZE px (null: not https, not an image, too big). httpGetSafe (src/util/url.js):
// never an address of the local network, a redirect checked again, the connection on the address checked
async function fetchIcon(url) {
    if (!/^https:\/\//i.test(url)) return null;
    const r = await httpGetSafe(url, { responseType: 'arraybuffer', timeout: TIMEOUT_MS, maxContentLength: MAX_BYTES, headers: { Accept: 'image/*' } });
    if (r.status !== 200 || !r.data) return null;
    const sharp = require('sharp');
    return sharp(Buffer.from(r.data), { limitInputPixels: 4096 * 4096 }).resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

// The URLs of a token's icon, in order: the explorer's (kept at the read), then DefiLlama's (EVM) or Jupiter's (Solana)
async function tokenIconUrls(chain, token) {
    const kept = await dbGet(`SELECT t.icon FROM crypto_wallet_tokens t JOIN crypto_wallets w ON w.id = t.wallet_id
        WHERE w.chain = ? AND t.token = ? AND t.icon IS NOT NULL LIMIT 1`, [chain, token]);
    const urls = kept?.icon ? [kept.icon] : [];
    if (EVM[chain]) return [...urls, `https://token-icons.llamao.fi/icons/tokens/${EVM[chain].id}/${token}?h=64&w=64`];
    const { data } = await axios.get('https://lite-api.jup.ag/tokens/v2/search', { params: { query: token }, timeout: TIMEOUT_MS }).catch(() => ({ data: [] }));
    const found = (Array.isArray(data) ? data : []).find(x => x?.id === token);
    return typeof found?.icon === 'string' ? [...urls, found.icon] : urls;
}

// What an icon is: { key, urls() } (null: nothing asked, or not known)
function iconSource({ coin, chain, token, protocol }) {
    if (protocol) {
        const slug = PROTOCOL_SLUG[protocol];
        return slug ? { key: `protocol:${slug}`, urls: async () => [`https://icons.llamao.fi/icons/protocols/${slug}?w=64&h=64`] } : null;
    }
    if (token) {
        if (!CHAIN_SLUG[chain] || chain === 'btc') return null;
        const t = String(token);
        if (chain === 'sol' ? !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t) : !/^0x[0-9a-f]{40}$/.test(t)) return null;
        return { key: `tok:${chain}:${t}`, urls: () => tokenIconUrls(chain, t) };
    }
    if (coin) {
        const slug = COIN_SLUG[String(coin).toUpperCase()];
        return slug ? { key: `coin:${slug}`, urls: async () => [LLAMA(slug)] } : null;
    }
    const slug = CHAIN_SLUG[chain];
    return slug ? { key: `chain:${slug}`, urls: async () => [LLAMA(slug)] } : null;
}

const pending = new Map();

/**
 * The icon of a coin ({ coin }), a chain ({ chain }), a token ({ chain, token }) or a protocol ({ protocol }), from the cache or fetched once.
 * @returns {Promise<Buffer|null>} a PNG; null: none (tried again after RETRY_MS)
 */
async function icon(what) {
    const source = iconSource(what);
    if (!source) return null;
    const name = crypto.createHash('sha1').update(source.key).digest('hex');
    const png = path.join(DIR, `${name}.png`);
    const none = path.join(DIR, `${name}.none`);
    if (await fs.pathExists(png)) return fs.readFile(png);
    const missed = await fs.stat(none).catch(() => null);
    if (missed && Date.now() - missed.mtimeMs < RETRY_MS) return null;
    if (!pending.has(name)) {
        pending.set(name, (async () => {
            let body = null;
            for (const url of await source.urls().catch(() => [])) {
                body = await fetchIcon(url).catch(() => null);
                if (body) break;
            }
            await fs.ensureDir(DIR);
            if (body) await fs.writeFile(png, body);
            else await fs.writeFile(none, '');
            return body;
        })().finally(() => pending.delete(name)));
    }
    return pending.get(name);
}

module.exports = { icon };

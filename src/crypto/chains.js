/*
 * The wallets of /wallet, chain by chain, with public APIs (no key):
 *   btc      mempool.space: the balance and the last transactions (the confirmed and the ones in the mempool)
 *   eth...   Blockscout (Ethereum, Base, Arbitrum, Optimism, Polygon): the coin and the ERC-20 tokens. With a key
 *            (wallets.blockscout.key, free at dev.blockscout.com) its API of every chain; without one, each chain's
 *            own explorer, and some of them answer only a browser (Cloudflare's challenge): then only the balance,
 *            by the chain's RPC, and the wallet says why
 *   sol      the public Solana RPC: SOL and the SPL tokens of each new signature
 *
 * Each read gives { balance: { amount, symbol }, movements: [{ hash, at, direction, asset, amount, counterparty, fee,
 * status, native, trusted, spot }] } from the point of view of the wallet: in (it received), out (it sent) or self (to
 * itself, only the fee). native: the coin of the chain; trusted: a token whose identity is known (an ERC-20 the
 * explorer prices and does not mark as a scam, a known SPL mint), the only ones valued in US$; spot: its price now.
 *
 * balanceHistory: the exact balance of the coin of the chain after each change (Bitcoin: every transaction, by the
 * net of what it received and spent; EVM: Blockscout's coin balance history, which also has the internal
 * transactions and the fees). Solana: each transaction has the balance of the account after it (postBalances),
 * read once and kept (src/crypto/portfolio.js, backfillSolana).
 */

const axios = require('axios');
const { t } = require('../i18n');
const { getSetting } = require('../settings');
const { printInfo } = require('../log');

const TIMEOUT_MS = 20_000;

const EVM = {
    eth: { name: 'Ethereum', id: 1, host: 'eth.blockscout.com', symbol: 'ETH', explorer: 'https://etherscan.io' },
    base: { name: 'Base', id: 8453, host: 'base.blockscout.com', symbol: 'ETH', explorer: 'https://basescan.org' },
    arbitrum: { name: 'Arbitrum', id: 42161, host: 'arbitrum.blockscout.com', symbol: 'ETH', explorer: 'https://arbiscan.io' },
    optimism: { name: 'Optimism', id: 10, host: 'explorer.optimism.io', symbol: 'ETH', explorer: 'https://optimistic.etherscan.io' },
    polygon: { name: 'Polygon', id: 137, host: 'polygon.blockscout.com', symbol: 'POL', explorer: 'https://polygonscan.com' }
};

const CHAINS = {
    btc: { name: 'Bitcoin', symbol: 'BTC', icon: '🟠', explorer: 'https://mempool.space', validate: (a) => /^(bc1[02-9ac-hj-np-z]{8,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a) },
    ...Object.fromEntries(Object.entries(EVM).map(([k, v]) => [k, { ...v, icon: k === 'polygon' ? '🟣' : '🔷', validate: (a) => /^0x[0-9a-fA-F]{40}$/.test(a) }])),
    sol: { name: 'Solana', symbol: 'SOL', icon: '🟢', explorer: 'https://solscan.io', validate: (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) }
};

// The link of a transaction and of an address in the explorer of the chain
function txUrl(chain, hash) {
    const h = encodeURIComponent(String(hash).split(':')[0]);
    if (chain === 'btc') return `https://mempool.space/tx/${h}`;
    if (chain === 'sol') return `https://solscan.io/tx/${h}`;
    return `${CHAINS[chain].explorer}/tx/${h}`;
}
function tokenUrl(chain, contract) {
    const c = encodeURIComponent(String(contract ?? ''));
    if (chain === 'sol') return `https://solscan.io/token/${c}`;
    return CHAINS[chain]?.explorer ? `${CHAINS[chain].explorer}/token/${c}` : null;
}
function addressUrl(chain, raw) {
    const address = encodeURIComponent(String(raw ?? ''));
    if (chain === 'btc') return `https://mempool.space/address/${address}`;
    if (chain === 'sol') return `https://solscan.io/account/${address}`;
    return `${CHAINS[chain].explorer}/address/${address}`;
}

const get = async (url, params) => (await axios.get(url, { params, timeout: TIMEOUT_MS })).data;

// A token's symbol comes from whoever made it ("USDC", or "Visit x.com to claim"): letters, digits and . _ - $ only
const cleanSymbol = (s) => String(s ?? '').replace(/[^\p{L}\p{N}._$-]/gu, '').slice(0, 12) || 'token';

// Most pages of history read for one wallet (a very active one stops there: the history starts where it stopped)
const MAX_PAGES = 40;

/* Bitcoin */

const BTC_API = 'https://mempool.space/api';
const sats = (s) => (s?.funded_txo_sum ?? 0) - (s?.spent_txo_sum ?? 0);

/*
 * What a transaction did to the balance of an address, in satoshis: what it received minus what it spent (exact, the
 * fee inside). The fee is the wallet's only when every input is its own (in a coinjoin, others pay part of it).
 */
function btcNet(tx, address) {
    const mine = (addr) => addr === address;
    const inputs = tx.vin ?? [];
    const spent = inputs.filter(v => mine(v.prevout?.scriptpubkey_address)).reduce((s, v) => s + (v.prevout?.value ?? 0), 0);
    const received = (tx.vout ?? []).filter(o => mine(o.scriptpubkey_address)).reduce((s, o) => s + (o.value ?? 0), 0);
    const allMine = inputs.length > 0 && inputs.every(v => mine(v.prevout?.scriptpubkey_address));
    return { net: received - spent, spent, fee: allMine ? (tx.fee ?? 0) : 0 };
}

async function readBtc(address) {
    const info = await get(`${BTC_API}/address/${address}`);
    const txs = await get(`${BTC_API}/address/${address}/txs`);
    const movements = [];
    for (const tx of Array.isArray(txs) ? txs : []) {
        const { net, spent, fee } = btcNet(tx, address);
        if (!net && !spent) continue;
        const status = tx.status?.confirmed ? 'confirmed' : 'pending';
        const at = tx.status?.block_time ? tx.status.block_time * 1000 : Date.now();
        const common = { hash: tx.txid, at, status, asset: 'BTC', native: true };
        if (net > 0) {
            const from = (tx.vin ?? []).find(v => v.prevout?.scriptpubkey_address && v.prevout.scriptpubkey_address !== address);
            movements.push({ ...common, direction: 'in', amount: net / 1e8, fee: 0, counterparty: from?.prevout?.scriptpubkey_address ?? null });
            continue;
        }
        // out: what left the wallet besides the fee (|net| = amount + fee); only the fee: to itself
        const amount = Math.max(0, -net - fee);
        const toOthers = (tx.vout ?? []).filter(o => o.scriptpubkey_address !== address);
        movements.push({
            ...common, direction: amount > 0 ? 'out' : 'self', amount: amount > 0 ? amount / 1e8 : fee / 1e8, fee: fee / 1e8,
            counterparty: amount > 0 ? toOthers[0]?.scriptpubkey_address ?? null : null
        });
    }
    return { balance: { amount: (sats(info.chain_stats) + sats(info.mempool_stats)) / 1e8, symbol: 'BTC' }, movements };
}

/*
 * The confirmed balance of a Bitcoin address after each of its transactions, from the newest back (pages of 25),
 * until one older than since; current: with the mempool.
 */
async function btcHistory(address, since) {
    const info = await get(`${BTC_API}/address/${address}`);
    let balance = sats(info.chain_stats);
    const points = [];
    let last = null;
    let complete = false;
    for (let page = 0; page < MAX_PAGES; page++) {
        const txs = await get(`${BTC_API}/address/${address}/txs/chain${last ? `/${last}` : ''}`);
        const list = Array.isArray(txs) ? txs : [];
        for (const tx of list) {
            points.push({ at: (tx.status?.block_time ?? 0) * 1000, balance: balance / 1e8 });
            balance -= btcNet(tx, address).net;
            last = tx.txid;
        }
        if (list.length < 25) { complete = true; break; }
        if (points.at(-1).at < since) break;
    }
    return { points: points.reverse(), before: balance / 1e8, complete, current: (sats(info.chain_stats) + sats(info.mempool_stats)) / 1e8 };
}

/* EVM (Blockscout) */

const wei = (v, decimals = 18) => Number(v ?? 0) / 10 ** Number(decimals ?? 18);

/*
 * A path of Blockscout's API v2 for a chain: with the key, the API of every chain (api.blockscout.com/<chain id>);
 * without it, the chain's own explorer. A refusal says why, in words (not a bare HTTP 403): err.needsKey, the explorer
 * wants a key (it answers a browser only); err.noCredits, the key's credits of the day are over.
 */
const blockscoutKey = () => String(getSetting('wallets.blockscout.key') ?? '').trim();
async function explorer(chain, path, params) {
    return blockscout(chain, `api/v2/${path}`, params);
}

/*
 * Blockscout's pace: its free plan takes 5 requests a second (the public explorers, fewer), and the reads of the
 * wallets, of the histories and of the approvals run at the same time; so every request waits its turn, PACE_MS
 * apart, and a 429 is tried once more after the wait the answer gives (x-ratelimit-reset, in ms; at most 5 s)
 */
let PACE_MS = 250;
let RETRY_CAP_MS = 5000;
let nextSlot = 0;
async function paced(fn) {
    const wait = Math.max(0, nextSlot - Date.now());
    nextSlot = Math.max(nextSlot, Date.now()) + PACE_MS;
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    return fn();
}
// the tests: no waits
const setBlockscoutPace = (pace, retryCap) => { PACE_MS = pace; RETRY_CAP_MS = retryCap; nextSlot = 0; credits = null; };

// The credits of the key left today, as Blockscout's last answer said (x-credits-remaining); null: not known yet
let credits = null;
const noteCredits = (headers) => {
    const left = Number(headers?.['x-credits-remaining']);
    if (headers?.['x-credits-remaining'] != null && Number.isFinite(left)) credits = { left, at: Date.now() };
};
const blockscoutCredits = () => (blockscoutKey() && credits && sameUtcDay(credits.at, Date.now()) ? credits.left : null);
const sameUtcDay = (a, b) => Math.floor(a / 86_400_000) === Math.floor(b / 86_400_000);
const hasBlockscoutKey = () => Boolean(blockscoutKey());
const fetchNoting = async (url, params) => {
    try {
        const r = await axios.get(url, { params, timeout: TIMEOUT_MS });
        noteCredits(r.headers);
        return r.data;
    } catch (err) {
        noteCredits(err.response?.headers);
        throw err;
    }
};

/*
 * A chain the plan of the key does not cover ("Featured chain 8453 requires one of the following plans"): the same
 * answer for hours, so it is not asked again (each wallet read, every round) until PLAN_REFUSED_MS passes or the key
 * changes; the error is thrown at once, marked quiet (logged the first time only)
 */
const PLAN_REFUSED_MS = 6 * 3600_000;
const planRefusedAt = new Map(); // chain → { key, until, message }

// A request to Blockscout (path: api/v2/... or api, its Etherscan-style API), with the key when there is one
async function blockscout(chain, path, params) {
    const key = blockscoutKey();
    const known = key ? planRefusedAt.get(chain) : null;
    if (known && known.key === key && known.until > Date.now()) {
        throw Object.assign(new Error(known.message), { needsKey: false, noCredits: true, planRefused: true, quiet: true });
    }
    const url = key ? `https://api.blockscout.com/${EVM[chain].id}/${path}` : `https://${EVM[chain].host}/${path}`;
    const query = key ? { ...params, apikey: key } : params;
    try {
        const fetch = () => (key ? fetchNoting(url, query) : get(url, query));
        return await paced(fetch).catch(async (err) => {
            if (err.response?.status !== 429) throw err;
            const reset = Number(err.response.headers?.['x-ratelimit-reset']);
            await new Promise(resolve => setTimeout(resolve, Math.min(RETRY_CAP_MS, Number.isFinite(reset) && reset > 0 ? reset : 1000)));
            return paced(fetch);
        });
    } catch (err) {
        const status = err.response?.status;
        const refused = !key && (status === 403 || status === 401 || status === 402);
        if (!refused && !(key && (status === 402 || status === 401))) throw err;
        // with a key: a 401, the key not accepted; a 402, the credits of the day over, or what the plan does not
        // cover (its own words: "Featured chain ... requires one of the following plans")
        const said = String(err.response?.data?.error ?? err.response?.data?.message ?? '').replace(/[^\p{L}\p{N} .,:;()_/'-]/gu, '').slice(0, 160);
        const credits = err.response?.headers?.['x-credits-remaining'];
        const message = refused ? t('wallet.needsKey', { chain: EVM[chain].name })
            : status === 401 ? t('wallet.badKey')
                : said && !/credit|x402|payment/i.test(said) && String(credits) !== '0' ? t('wallet.keyRefused', { chain: EVM[chain].name, error: said })
                    : t('wallet.noCredits');
        const e = new Error(message);
        e.needsKey = refused;
        e.noCredits = !refused;
        e.planRefused = refused || (status === 402 && Boolean(said) && !/credit|x402|payment/i.test(said));
        e.response = undefined;
        if (key && e.planRefused) planRefusedAt.set(chain, { key, until: Date.now() + PLAN_REFUSED_MS, message });
        throw e;
    }
}

// The coin's balance by the chain's RPC (wei), when the explorer refuses
async function rpcBalance(chain, address) {
    const { data } = await axios.post(EVM_RPC[chain], { jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [address, 'latest'] }, { timeout: TIMEOUT_MS });
    if (data?.result == null) throw new Error(data?.error?.message ?? 'no result');
    return Number(BigInt(data.result)) / 1e18;
}

// An address Blockscout never saw (never used on that chain) answers 404: an empty one, not a failure
const UNSEEN = Symbol('unseen');
const getAddress = (chain, path) => explorer(chain, path).catch((err) => { if (err.response?.status === 404) return UNSEEN; throw err; });

// The balance (wei) and the transactions sent (the nonce) by the chain's RPC, free; null: it did not answer
async function rpcState(chain, address) {
    try {
        const { data } = await axios.post(EVM_RPC[chain], [
            { jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [address, 'latest'] },
            { jsonrpc: '2.0', id: 2, method: 'eth_getTransactionCount', params: [address, 'latest'] }
        ], { timeout: TIMEOUT_MS });
        const [balance, nonce] = [1, 2].map(id => (Array.isArray(data) ? data.find(r => r.id === id)?.result : null));
        return /^0x[0-9a-f]+$/i.test(balance ?? '') && /^0x[0-9a-f]+$/i.test(nonce ?? '') ? { balance: BigInt(balance), nonce: BigInt(nonce) } : null;
    } catch {
        return null;
    }
}

/*
 * An EVM wallet now. Blockscout's credits are counted (a key's day has 100 thousand on the free plan), so a read
 * starts by what tells a change: the balance and the nonce by the RPC (free) and the last token transfer (one
 * request). The same as the last read (fingerprint) and not a full one: unchanged, nothing more is asked; else the
 * transactions too. Without the RPC: the balance by Blockscout, as before.
 * @returns {Promise<{ balance, movements, fingerprint: string|null, unchanged?: boolean, warning?: string }>}
 */
async function readEvm(chain, address, { fingerprint = null, full = true } = {}) {
    const net = EVM[chain];
    const base = `addresses/${address}`;
    const me = address.toLowerCase();
    const rpc = await rpcState(chain, address);
    let info = null;
    if (!rpc) {
        try {
            info = await getAddress(chain, base);
        } catch (err) {
            // refused without a key: the balance by the RPC, no movements, and the reason (the wallet shows it)
            if (!err.needsKey) throw err;
            return { balance: { amount: await rpcBalance(chain, address), symbol: net.symbol }, movements: [], fingerprint: null, warning: err.message };
        }
        if (info === UNSEEN) return { balance: { amount: 0, symbol: net.symbol }, movements: [], fingerprint: null };
    }
    const balance = { amount: info ? wei(info.coin_balance) : wei(String(rpc.balance)), symbol: net.symbol };
    let tokens;
    let complete = true;
    try {
        tokens = await explorer(chain, `${base}/token-transfers`, { type: 'ERC-20' });
    } catch (err) {
        // refused (no key, the credits over): the balance by the RPC, and why
        if ((err.needsKey || err.noCredits) && rpc) return { balance, movements: [], fingerprint: null, warning: err.message };
        if (err.needsKey || err.noCredits) throw err;
        complete = err.response?.status === 404;
        tokens = { items: [] };
    }
    const top = tokens.items?.[0];
    const mark = rpc && complete ? `${rpc.balance}|${rpc.nonce}|${top ? `${top.transaction_hash ?? top.tx_hash}:${top.log_index ?? 0}` : ''}` : null;
    if (!full && mark && mark === fingerprint) return { balance, movements: [], fingerprint: mark, unchanged: true };
    const movements = [];
    const direction = (from, to) => (from === me && to === me ? 'self' : from === me ? 'out' : 'in');
    const txs = await explorer(chain, `${base}/transactions`).catch(() => ({ items: [] }));
    for (const tx of txs.items ?? []) {
        const from = tx.from?.hash?.toLowerCase();
        const to = tx.to?.hash?.toLowerCase() ?? null;
        const value = wei(tx.value);
        // a call without a value (a swap, an approve) shows up by its token transfers
        if (!value) continue;
        const dir = direction(from, to);
        movements.push({
            hash: tx.hash, at: Date.parse(tx.timestamp) || Date.now(), status: tx.status === 'error' ? 'failed' : (tx.block_number || tx.block ? 'confirmed' : 'pending'),
            asset: net.symbol, amount: value, direction: dir, counterparty: dir === 'in' ? from : to, fee: dir === 'in' ? 0 : wei(tx.fee?.value), native: true
        });
    }
    for (const x of tokens.items ?? []) {
        // a token the explorer marks as a scam (the fake "USDC" airdrops) is not even recorded
        if (x.token?.reputation === 'scam') continue;
        const from = x.from?.hash?.toLowerCase();
        const to = x.to?.hash?.toLowerCase();
        const dir = direction(from, to);
        const hash = x.transaction_hash ?? x.tx_hash;
        if (!hash) continue;
        const spot = Number(x.token?.exchange_rate) || null;
        movements.push({
            hash: `${hash}:${x.log_index ?? 0}`, at: Date.parse(x.timestamp) || Date.now(), status: 'confirmed',
            asset: cleanSymbol(x.token?.symbol), amount: wei(x.total?.value, x.total?.decimals ?? x.token?.decimals), direction: dir,
            counterparty: dir === 'in' ? from : to, fee: 0, native: false, trusted: spot != null, spot,
            token: x.token?.address_hash?.toLowerCase() ?? x.token?.address?.toLowerCase() ?? null
        });
    }
    return { balance, movements, fingerprint: mark };
}

/*
 * The balance of the coin of an EVM wallet after each change (Blockscout: every block that moved it, internal
 * transactions and fees too), from the newest back, until one older than since
 */
async function evmHistory(chain, address, since) {
    const base = `addresses/${address}`;
    const info = await getAddress(chain, base);
    if (info === UNSEEN) return { points: [], before: 0, complete: true, current: 0 };
    const points = [];
    let before = null;
    let complete = false;
    let params;
    for (let page = 0; page < MAX_PAGES; page++) {
        const data = await explorer(chain, `${base}/coin-balance-history`, params);
        for (const x of data?.items ?? []) {
            const value = wei(x.value);
            points.push({ at: Date.parse(x.block_timestamp) || 0, balance: value });
            before = value - wei(x.delta);
        }
        if (!data?.next_page_params) { complete = true; break; }
        if (points.length && points.at(-1).at < since) break;
        params = data.next_page_params;
    }
    return { points: points.reverse(), before: complete ? 0 : before, complete, current: wei(info.coin_balance) };
}

// The public RPC of each EVM chain: only to tell whether an address is used there, when Blockscout does not answer
const EVM_RPC = {
    eth: 'https://ethereum-rpc.publicnode.com', base: 'https://base-rpc.publicnode.com', arbitrum: 'https://arbitrum-one-rpc.publicnode.com',
    optimism: 'https://optimism-rpc.publicnode.com', polygon: 'https://polygon-bor-rpc.publicnode.com'
};
const httpError = (err) => (err.response?.status ? `HTTP ${err.response.status}` : err.message);

/*
 * Whether an EVM address is used on a chain: a balance, a token or a token transfer (Blockscout, which answers 404 for
 * an address it never saw). When Blockscout does not answer, the chain's RPC: a balance or a transaction sent (one
 * that only received tokens is not seen there).
 * @returns {Promise<{ active: boolean|null, error?: string }>}  null: could not tell
 */
async function evmUsed(chain, address) {
    let refused;
    try {
        const info = await explorer(chain, `addresses/${address}`);
        return { active: BigInt(info?.coin_balance ?? 0) > 0n || Boolean(info?.has_tokens || info?.has_token_transfers) };
    } catch (err) {
        if (err.response?.status === 404) return { active: false };
        refused = httpError(err);
    }
    try {
        const { data } = await axios.post(EVM_RPC[chain], [
            { jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [address, 'latest'] },
            { jsonrpc: '2.0', id: 2, method: 'eth_getTransactionCount', params: [address, 'latest'] }
        ], { timeout: TIMEOUT_MS });
        const [balance, nonce] = [1, 2].map(id => (Array.isArray(data) ? data.find(r => r.id === id)?.result : null));
        if (balance == null || nonce == null) throw new Error('no result');
        return { active: BigInt(balance) > 0n || BigInt(nonce) > 0n };
    } catch (err) {
        return { active: null, error: `${refused}; RPC: ${httpError(err)}` };
    }
}

// An amount in minimum units (a string or a BigInt) in tokens
const units = (raw, decimals) => Number(BigInt(raw ?? 0)) / 10 ** Number(decimals ?? 0);

/*
 * The ERC-20 tokens of an EVM wallet now (Blockscout): not the ones it marks as a scam, not the empty ones
 * @returns {Promise<{ contract, symbol, name, decimals, raw, amount, explorerPrice }[]>}
 */
async function evmTokens(chain, address) {
    const list = await getAddress(chain, `addresses/${address}/token-balances`);
    return (Array.isArray(list) ? list : []).filter(x => x.token?.type === 'ERC-20' && x.token?.reputation !== 'scam' && BigInt(x.value ?? 0) > 0n)
        .map(x => ({
            contract: String(x.token.address_hash ?? x.token.address).toLowerCase(), symbol: cleanSymbol(x.token.symbol), name: String(x.token.name ?? '').slice(0, 60),
            decimals: Number(x.token.decimals ?? 0), raw: String(x.value), amount: units(x.value, x.token.decimals), explorerPrice: Number(x.token.exchange_rate) || null,
            icon: /^https:\/\/[^\s]{1,400}$/.test(x.token.icon_url ?? '') ? x.token.icon_url : null
        }));
}

/*
 * The balance of a token in an EVM wallet after each of its transfers (Blockscout), from the newest back until one
 * older than since, from the balance now (raw, exact in BigInt). The check: no balance below zero and, with the whole
 * history, nothing before the first transfer. A token whose balance changes without a transfer (rebase, a fee on
 * transfer) fails it: inconsistent, and it is out of the history (never a guess).
 */
async function evmTokenHistory(chain, address, contract, { raw, decimals }, since) {
    return evmTokenTransfersHistory(chain, address, contract, { raw, decimals }, since)
        .catch(byArchive(chain, () => archiveHistory(chain, address, contract, decimals, since)));
}

async function evmTokenTransfersHistory(chain, address, contract, { raw, decimals }, since) {
    const base = `addresses/${address}/token-transfers`;
    const me = address.toLowerCase();
    const points = [];
    let balance = BigInt(raw ?? 0);
    let max = balance;
    let negative = balance < 0n;
    let complete = false;
    let params = { type: 'ERC-20', token: contract };
    for (let page = 0; page < MAX_PAGES; page++) {
        const data = await explorer(chain, base, params);
        for (const x of data?.items ?? []) {
            const value = BigInt(x.total?.value ?? 0);
            const from = x.from?.hash?.toLowerCase();
            const to = x.to?.hash?.toLowerCase();
            const delta = (to === me ? value : 0n) - (from === me ? value : 0n);
            points.push({ at: Date.parse(x.timestamp) || 0, raw: balance });
            balance -= delta;
            if (balance < 0n) negative = true;
            if (balance > max) max = balance;
        }
        if (!data?.next_page_params) { complete = true; break; }
        if (points.length && points.at(-1).at < since) break;
        params = { ...data.next_page_params, type: 'ERC-20', token: contract };
    }
    // rounding of a few units per transfer (stETH-like) is tolerated; more is not a plain ERC-20
    const slack = BigInt(points.length * 4) + max / 1_000_000_000n;
    const inconsistent = negative || (complete && (balance > slack || balance < -slack));
    return {
        points: points.reverse().map(p => ({ at: p.at, balance: units(p.raw, decimals) })),
        before: complete ? 0 : units(balance, decimals), complete, current: units(raw, decimals), inconsistent
    };
}

/* Solana (RPC) */

// The Solana RPC: the same as /defi's (defi.solana.rpc; one with a key, like Helius', has much higher limits)
const solRpc = () => getSetting('defi.solana.rpc') || 'https://api.mainnet-beta.solana.com';
const SPL = {
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC', Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT',
    So11111111111111111111111111111111111111112: 'SOL', JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: 'JUP',
    DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 'BONK', mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: 'MSOL',
    J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: 'JITOSOL', '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': 'RAY'
};

let rpcId = 0;
async function rpc(method, params) {
    const { data } = await axios.post(solRpc(), { jsonrpc: '2.0', id: ++rpcId, method, params }, { timeout: TIMEOUT_MS });
    if (data?.error) throw new Error(`${method}: ${data.error.message ?? 'error'}`);
    return data?.result;
}

/**
 * @param {string} address
 * @param {Set<string>} known  the signatures already in the database (only the new ones are read)
 */
async function readSol(address, known = new Set()) {
    const lamports = (await rpc('getBalance', [address]))?.value ?? 0;
    const signatures = (await rpc('getSignaturesForAddress', [address, { limit: 20 }])) ?? [];
    const movements = [];
    for (const s of signatures.filter(x => !known.has(x.signature)).slice(0, 15)) {
        const tx = await rpc('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]).catch(() => null);
        if (!tx?.meta) continue;
        const keys = (tx.transaction?.message?.accountKeys ?? []).map(k => (typeof k === 'string' ? k : k.pubkey));
        const at = (tx.blockTime ?? s.blockTime ?? Date.now() / 1000) * 1000;
        const status = tx.meta.err ? 'failed' : 'confirmed';
        const i = keys.indexOf(address);
        const fee = (tx.meta.fee ?? 0) / 1e9;
        if (i >= 0) {
            const delta = (tx.meta.postBalances[i] - tx.meta.preBalances[i]) / 1e9 + (i === 0 ? fee : 0);
            if (Math.abs(delta) >= 1e-9) {
                // the other side: the account whose balance moved the other way the most
                let other = null;
                let best = 0;
                keys.forEach((k, j) => {
                    if (j === i) return;
                    const d = (tx.meta.postBalances[j] - tx.meta.preBalances[j]) / 1e9;
                    if (Math.sign(d) === -Math.sign(delta) && Math.abs(d) > best) { best = Math.abs(d); other = k; }
                });
                movements.push({ hash: `${s.signature}:SOL`, at, status, asset: 'SOL', amount: Math.abs(delta), direction: delta > 0 ? 'in' : 'out', counterparty: other, fee: delta < 0 && i === 0 ? fee : 0, native: true });
            }
        }
        // the tokens: the balances of this owner before and after, by mint
        const byMint = new Map();
        for (const [list, sign] of [[tx.meta.preTokenBalances ?? [], -1], [tx.meta.postTokenBalances ?? [], 1]]) {
            for (const b of list) {
                const owner = b.owner;
                const amount = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0);
                if (!byMint.has(b.mint)) byMint.set(b.mint, { mine: 0, others: new Map() });
                const m = byMint.get(b.mint);
                if (owner === address) m.mine += sign * amount;
                else m.others.set(owner, (m.others.get(owner) ?? 0) + sign * amount);
            }
        }
        for (const [mint, m] of byMint) {
            if (Math.abs(m.mine) < 1e-12) continue;
            const other = [...m.others].filter(([, d]) => Math.sign(d) === -Math.sign(m.mine)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]?.[0] ?? null;
            movements.push({
                hash: `${s.signature}:${mint}`, at, status, asset: SPL[mint] ?? `${mint.slice(0, 4)}…${mint.slice(-4)}`,
                amount: Math.abs(m.mine), direction: m.mine > 0 ? 'in' : 'out', counterparty: other, fee: 0,
                // only a known mint has a known coin (anyone can make a token called USDC)
                native: false, trusted: Boolean(SPL[mint]), token: mint
            });
        }
    }
    return { balance: { amount: lamports / 1e9, symbol: 'SOL' }, movements };
}

// The signatures of a Solana address, the newest first (before: older than that one)
async function solSignatures(address, { before = null, limit = 50 } = {}) {
    return (await rpc('getSignaturesForAddress', [address, { limit, ...(before ? { before } : {}) }])) ?? [];
}

/*
 * The balances of an address right after a transaction (exact), and when: SOL (postBalances; null when the address
 * is not among its accounts) and each token it touched (postTokenBalances of this owner; one only in the pre ones:
 * its account was closed, 0). undefined: the RPC did not give the transaction (try again later).
 */
async function solBalanceAfter(address, signature) {
    const tx = await rpc('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
    if (!tx?.meta) return undefined;
    const keys = (tx.transaction?.message?.accountKeys ?? []).map(k => (typeof k === 'string' ? k : k.pubkey));
    const i = keys.indexOf(address);
    const tokens = new Map();
    for (const b of tx.meta.preTokenBalances ?? []) if (b.owner === address) tokens.set(b.mint, 0);
    const after = new Map();
    for (const b of tx.meta.postTokenBalances ?? []) {
        if (b.owner !== address) continue;
        after.set(b.mint, (after.get(b.mint) ?? 0) + Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0));
    }
    for (const [mint, amount] of after) tokens.set(mint, amount);
    return { at: (tx.blockTime ?? 0) * 1000, slot: tx.slot ?? 0, balance: i >= 0 && Number.isFinite(tx.meta.postBalances?.[i]) ? tx.meta.postBalances[i] / 1e9 : null, tokens };
}

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];

// The SPL tokens of a Solana wallet now (both token programs), by mint; not the NFTs (0 decimals, 1 unit)
async function solTokens(address) {
    const byMint = new Map();
    for (const programId of TOKEN_PROGRAMS) {
        const r = await rpc('getTokenAccountsByOwner', [address, { programId }, { encoding: 'jsonParsed' }]);
        for (const a of r?.value ?? []) {
            const info = a.account?.data?.parsed?.info;
            const amount = info?.tokenAmount;
            if (!info?.mint || !amount || BigInt(amount.amount ?? 0) <= 0n) continue;
            if (Number(amount.decimals) === 0 && BigInt(amount.amount) === 1n) continue;
            const o = byMint.get(info.mint) ?? { contract: info.mint, symbol: SPL[info.mint] ?? null, name: '', decimals: Number(amount.decimals ?? 0), raw: 0n, explorerPrice: null };
            o.raw += BigInt(amount.amount);
            byMint.set(info.mint, o);
        }
    }
    return [...byMint.values()].map(o => ({ ...o, raw: String(o.raw), amount: units(o.raw, o.decimals) }));
}

// The tokens of a wallet now ([] on Bitcoin)
async function tokenHoldings(chain, address) {
    if (EVM[chain]) return evmTokens(chain, address);
    if (chain === 'sol') return solTokens(address);
    return [];
}

async function readWallet(chain, address, known, options) {
    if (chain === 'btc') return readBtc(address);
    if (chain === 'sol') return readSol(address, known);
    if (EVM[chain]) return usesEtherscan(chain) ? readEvmEtherscan(chain, address, options) : readEvm(chain, address, options);
    throw new Error(`unknown chain: ${chain}`);
}

/*
 * Etherscan (wallets.etherscan.key): its API V2 counts calls, not credits (the free plan: 100 thousand a day, 3 a
 * second), but covers for free only some chains (Ethereum, Arbitrum and Polygon of these; Base and Optimism are paid).
 * On those, it takes the reads every few minutes off Blockscout: from the block the last read got to, the token
 * transfers in and out (its logs: the same index as Blockscout's, so a movement is never kept twice) and, when the
 * balance or the nonce changed, the transactions. Blockscout stays for the first read of a wallet, its tokens (when
 * something changed, and every 6 hours), the history and the names of the contracts.
 */
const ETHERSCAN_FREE = new Set(['eth', 'arbitrum', 'polygon']);
const ETHERSCAN_URL = 'https://api.etherscan.io/v2/api';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const etherscanKey = () => String(getSetting('wallets.etherscan.key') ?? '').trim();
const usesEtherscan = (chain) => ETHERSCAN_FREE.has(chain) && Boolean(etherscanKey());
let ES_PACE_MS = 350;
let esNext = 0;
const setEtherscanPace = (pace) => { ES_PACE_MS = pace; esNext = 0; };
async function etherscanRaw(chain, params) {
    const wait = Math.max(0, esNext - Date.now());
    esNext = Math.max(esNext, Date.now()) + ES_PACE_MS;
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    return get(ETHERSCAN_URL, { chainid: EVM[chain].id, ...params, apikey: etherscanKey() });
}
// A list from Etherscan; none: []. An error ("Max rate limit reached", "Invalid API Key", a chain not on the plan): thrown
async function etherscanList(chain, params) {
    const r = await etherscanRaw(chain, params);
    if (Array.isArray(r?.result)) return r.result;
    const said = String(r?.result ?? r?.message ?? 'no answer');
    if (/no (transactions|records|logs)/i.test(`${r?.message} ${said}`)) return [];
    throw new Error(`Etherscan: ${said.replace(/[^\p{L}\p{N} .,:;()_/'-]/gu, '').slice(0, 140)}`);
}

// The symbol and the decimals of the tokens seen in the transfers (by the RPC, once)
const tokenMeta = new Map();
async function metaOf(chain, tokens) {
    const unknown = tokens.filter(x => !tokenMeta.has(`${chain}:${x}`));
    if (unknown.length) {
        const meta = await evmTokenMeta(chain, unknown).catch(() => ({}));
        for (const x of unknown) if (meta[x]?.decimals != null) tokenMeta.set(`${chain}:${x}`, meta[x]);
    }
    return Object.fromEntries(tokens.map(x => [x, tokenMeta.get(`${chain}:${x}`) ?? null]));
}

async function readEvmEtherscan(chain, address, { fingerprint = null, full = true, cursor = null } = {}) {
    const net = EVM[chain];
    const me = address.toLowerCase();
    const head = await axios.post(EVM_RPC[chain], { jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }, { timeout: TIMEOUT_MS })
        .then(({ data }) => (/^0x[0-9a-f]+$/i.test(data?.result ?? '') ? Number(BigInt(data.result)) : null)).catch(() => null);
    const rpc = head == null ? null : await rpcState(chain, address);
    // the first read (no block yet), or no RPC: Blockscout's, and the block it got to
    if (cursor == null || !rpc) {
        const read = await readEvm(chain, address, { fingerprint: null, full: true });
        return { ...read, cursor: rpc ? head : cursor };
    }
    const balance = { amount: wei(String(rpc.balance)), symbol: net.symbol };
    const mark = `${rpc.balance}|${rpc.nonce}`;
    if (head <= cursor) return { balance, movements: [], fingerprint: mark, cursor, unchanged: !full && mark === fingerprint };
    let logs;
    let txs = [];
    let reached = head;
    try {
        const range = { module: 'logs', action: 'getLogs', fromBlock: cursor + 1, toBlock: head, topic0: TRANSFER_TOPIC };
        const sent = await etherscanList(chain, { ...range, topic1: word(me), topic0_1_opr: 'and' });
        const received = await etherscanList(chain, { ...range, topic2: word(me), topic0_2_opr: 'and' });
        logs = [...sent, ...received];
        // a list that came full (1000, Etherscan's most): the next read goes on from the last block it got to
        for (const list of [sent, received]) if (list.length >= 1000) reached = Math.min(reached, Number(list.at(-1).blockNumber) - 1);
        if (mark !== fingerprint) txs = await etherscanList(chain, { module: 'account', action: 'txlist', address, startblock: cursor + 1, endblock: head, sort: 'asc' });
    } catch (err) {
        // Etherscan refused (its limit of the day, the key): this read by Blockscout, from the same block next time
        printInfo(`/wallet: ${net.name} by Etherscan: ${err.message}; by Blockscout this time`);
        return { ...(await readEvm(chain, address, { fingerprint: null, full: true })), cursor };
    }
    const movements = [];
    const direction = (from, to) => (from === me && to === me ? 'self' : from === me ? 'out' : 'in');
    for (const tx of txs) {
        const value = wei(tx.value);
        if (!value) continue;
        const from = String(tx.from ?? '').toLowerCase();
        const to = tx.to ? String(tx.to).toLowerCase() : null;
        const dir = direction(from, to);
        movements.push({
            hash: tx.hash, at: Number(tx.timeStamp) * 1000 || Date.now(), status: tx.isError === '1' ? 'failed' : 'confirmed', asset: net.symbol, amount: value,
            direction: dir, counterparty: dir === 'in' ? from : to, fee: dir === 'in' ? 0 : wei(String(BigInt(tx.gasUsed ?? 0) * BigInt(tx.gasPrice ?? 0))), native: true
        });
    }
    // ERC-20 only (an NFT's Transfer has the tokenId as a 4th topic), each once (sent to itself: in both lists)
    const seen = new Set();
    const erc20 = logs.filter(l => l?.topics?.length === 3 && /^0x[0-9a-f]+$/i.test(l.data ?? '') && l.transactionHash)
        .filter(l => { const k = `${l.transactionHash}:${Number(l.logIndex) || 0}`; if (seen.has(k)) return false; seen.add(k); return true; });
    const meta = await metaOf(chain, [...new Set(erc20.map(l => l.address.toLowerCase()))]);
    for (const l of erc20) {
        const token = l.address.toLowerCase();
        const from = addressOf(l.topics[1]);
        const to = addressOf(l.topics[2]);
        const dir = direction(from, to);
        movements.push({
            hash: `${l.transactionHash}:${Number(l.logIndex) || 0}`, at: Number(l.timeStamp) * 1000 || Date.now(), status: 'confirmed',
            asset: cleanSymbol(meta[token]?.symbol ?? `${token.slice(0, 6)}…`), amount: wei(String(BigInt(l.data.slice(0, 66))), meta[token]?.decimals ?? 18), direction: dir,
            counterparty: dir === 'in' ? from : to, fee: 0, native: false, trusted: false, spot: null, token
        });
    }
    return { balance, movements, fingerprint: mark, cursor: reached, unchanged: !full && !movements.length && mark === fingerprint };
}

/**
 * The exact balance history of the coin of a wallet: { points: [{ at, balance }] oldest first (the balance after each
 * change), before (the balance before the oldest point; with complete, the first one ever), complete, current }.
 * null: the chain has none (Solana).
 */
async function balanceHistory(chain, address, since) {
    if (chain === 'btc') return btcHistory(address, since);
    if (EVM[chain]) return evmHistory(chain, address, since).catch(byArchive(chain, () => archiveHistory(chain, address, null, 18, since)));
    return null;
}

/*
 * The history by the chain itself, when Blockscout refuses the chain (Base and Polygon are not on its free plan; their
 * public explorers refuse a bot): a public RPC that keeps the old state (an archive node) gives the balance at the
 * block of each day, the coin's or a token's (balanceOf). One point a day (the balance at 00:00 UTC), not each change.
 * The block of a moment: from the rate of the chain over the period (Base: one every 2 s), within minutes.
 */
const ARCHIVE_RPC = { base: 'https://mainnet.base.org', polygon: 'https://polygon.drpc.org' };
const ARCHIVE_BATCH = 10;
const byArchive = (chain, read) => (err) => {
    if (!err?.planRefused || !ARCHIVE_RPC[chain]) throw err;
    return read();
};
// one batch at a time on each chain, ARCHIVE_PACE_MS apart (Base's: 25 calls a second); a limit reached: once more
let ARCHIVE_PACE_MS = 700;
const setArchivePace = (pace) => { ARCHIVE_PACE_MS = pace; };
const archiveTurn = {};
function archivePost(chain, batch) {
    const run = async () => {
        for (let attempt = 0; ; attempt++) {
            const { data } = await axios.post(ARCHIVE_RPC[chain], batch, { timeout: TIMEOUT_MS });
            const limited = /limit|too many/i.test(JSON.stringify(Array.isArray(data) ? data.find(x => x?.error) ?? '' : data?.error ?? ''));
            await new Promise(resolve => setTimeout(resolve, ARCHIVE_PACE_MS * (limited ? 3 : 1)));
            if (!limited || attempt >= 2) return data;
        }
    };
    const turn = (archiveTurn[chain] ?? Promise.resolve()).then(run, run);
    archiveTurn[chain] = turn.catch(() => null);
    return turn;
}
async function archiveCall(chain, calls) {
    const out = [];
    for (let i = 0; i < calls.length; i += ARCHIVE_BATCH) {
        const batch = calls.slice(i, i + ARCHIVE_BATCH).map((c, k) => ({ jsonrpc: '2.0', id: i + k, ...c }));
        const data = await archivePost(chain, batch);
        if (!Array.isArray(data)) throw new Error(`${EVM[chain].name} RPC: ${String(data?.error?.message ?? 'no answer').slice(0, 120)}`);
        for (const r of batch) {
            const answer = data.find(x => x.id === r.id);
            if (answer?.result == null) throw new Error(`${EVM[chain].name} RPC: ${String(answer?.error?.message ?? 'no answer').slice(0, 120)}`);
            out.push(answer.result);
        }
    }
    return out;
}
async function archiveHistory(chain, address, contract, decimals, since) {
    const DAY_MS = 86_400_000;
    const [head] = await archiveCall(chain, [{ method: 'eth_getBlockByNumber', params: ['latest', false] }]);
    const headNumber = Number(BigInt(head.number));
    const headAt = Number(BigInt(head.timestamp)) * 1000;
    const start = Math.floor(since / DAY_MS) * DAY_MS;
    // the rate of the chain over the period: a block about its start, by 2 s a block, and its real time
    const guess = Math.max(1, headNumber - Math.round((headAt - start) / 2000));
    const [probe] = await archiveCall(chain, [{ method: 'eth_getBlockByNumber', params: [`0x${guess.toString(16)}`, false] }]);
    const probeAt = Number(BigInt(probe.timestamp)) * 1000;
    const msPerBlock = headAt > probeAt ? (headAt - probeAt) / (headNumber - guess) : 2000;
    const days = [];
    for (let at = start; at < headAt; at += DAY_MS) days.push({ at, block: Math.max(1, Math.min(headNumber, headNumber - Math.round((headAt - at) / msPerBlock))) });
    const ask = (block) => {
        const tag = typeof block === 'number' ? `0x${block.toString(16)}` : block;
        return contract
            ? { method: 'eth_call', params: [{ to: contract, data: `0x70a08231${word(address).slice(2)}` }, tag] }
            : { method: 'eth_getBalance', params: [address, tag] };
    };
    const results = await archiveCall(chain, [...days.map(d => ask(d.block)), ask('latest')]);
    const value = (hex) => (/^0x[0-9a-f]*$/i.test(hex) && hex.length > 2 ? units(BigInt(hex), decimals) : 0);
    return {
        points: days.map((d, i) => ({ at: d.at, balance: value(results[i]) })), before: null, complete: false,
        current: value(results.at(-1)), daily: true, archive: true
    };
}

/* Approvals: who may spend the tokens of a wallet */

const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
const word = (address) => `0x${String(address).toLowerCase().replace(/^0x/, '').padStart(64, '0')}`;
const addressOf = (w) => `0x${String(w).slice(-40)}`.toLowerCase();
const LOGS_PAGE = 1000;
const APPROVAL_PAGES = 10;
let PAGE_PAUSE_MS = 700;
let RETRY_429_MS = 3000;
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Many eth_call at once (JSON-RPC batches of 40): the hex answer of each, in order (null: it failed)
async function evmCalls(chain, calls) {
    const out = [];
    for (let i = 0; i < calls.length; i += 40) {
        const batch = calls.slice(i, i + 40).map((c, k) => ({ jsonrpc: '2.0', id: k, method: 'eth_call', params: [{ to: c.to, data: c.data }, 'latest'] }));
        const { data } = await axios.post(EVM_RPC[chain], batch, { timeout: TIMEOUT_MS });
        const byId = new Map((Array.isArray(data) ? data : []).map(r => [r.id, r.result ?? null]));
        out.push(...batch.map(b => (/^0x[0-9a-f]*$/i.test(byId.get(b.id) ?? '') ? byId.get(b.id) : null)));
    }
    return out;
}

/*
 * The approvals an EVM wallet gave (ERC-20): its Approval events on Blockscout (the last of each token and spender),
 * then the allowance now by the RPC (a transfer by the spender spends it; zero: none). Not the NFTs' (the tokenId
 * indexed). @returns {Promise<{ token, spender, raw: string, at: number }[]>}
 */
async function evmApprovals(chain, owner) {
    const last = new Map();
    let fromBlock = 0;
    for (let page = 0; page < APPROVAL_PAGES; page++) {
        // paced (Blockscout answers 429 to pages in a row), one more try after a 429
        if (page) await sleep(PAGE_PAUSE_MS);
        const params = { module: 'logs', action: 'getLogs', fromBlock, toBlock: 'latest', topic0: APPROVAL_TOPIC, topic1: word(owner), topic0_1_opr: 'and' };
        const ask = () => (usesEtherscan(chain) ? etherscanRaw(chain, params) : blockscout(chain, 'api', params));
        const r = await ask().catch(async (err) => {
            if (err.response?.status !== 429) throw err;
            await sleep(RETRY_429_MS);
            return ask();
        });
        if (!Array.isArray(r?.result)) {
            if (/no (logs|records|transactions)/i.test(`${r?.message} ${r?.result}`)) break;
            throw new Error(String(r?.result ?? r?.message ?? 'getLogs').slice(0, 120));
        }
        for (const l of r.result) {
            if (!l?.address || !l.topics?.[2] || l.topics[3] || !/^0x[0-9a-f]{64}/i.test(l.data ?? '')) continue;
            const x = { token: l.address.toLowerCase(), spender: addressOf(l.topics[2]), raw: BigInt(l.data.slice(0, 66)), at: Number(l.timeStamp) * 1000 || null, block: Number(l.blockNumber), index: Number(l.logIndex) || 0 };
            const key = `${x.token}|${x.spender}`;
            const before = last.get(key);
            if (!before || x.block > before.block || (x.block === before.block && x.index >= before.index)) last.set(key, x);
        }
        if (r.result.length < LOGS_PAGE) break;
        const next = Number(r.result.at(-1).blockNumber);
        if (!(next > fromBlock)) break;
        fromBlock = next;
    }
    const open = [...last.values()].filter(x => x.raw > 0n);
    // allowance(owner, spender) now
    const now = await evmCalls(chain, open.map(x => ({ to: x.token, data: `0xdd62ed3e${word(owner).slice(2)}${word(x.spender).slice(2)}` })));
    return open.map((x, i) => ({ ...x, raw: now[i] && now[i].length >= 66 ? BigInt(now[i].slice(0, 66)) : x.raw }))
        .filter(x => x.raw > 0n).map(x => ({ token: x.token, spender: x.spender, raw: String(x.raw), at: x.at }));
}

// A string of a contract's answer: an ABI string, or a bytes32 (the old tokens)
function abiString(hex) {
    const h = String(hex ?? '').replace(/^0x/, '');
    if (h.length >= 192) {
        const length = Number.parseInt(h.slice(64, 128), 16);
        return Buffer.from(h.slice(128, 128 + length * 2), 'hex').toString('utf8');
    }
    return Buffer.from(h.slice(0, 64), 'hex').toString('utf8').replace(/\0+$/, '');
}

// The symbol and the decimals of tokens, by the RPC: { [token]: { symbol, decimals } }
async function evmTokenMeta(chain, tokens) {
    const answers = await evmCalls(chain, tokens.flatMap(to => [{ to, data: '0x95d89b41' }, { to, data: '0x313ce567' }]));
    return Object.fromEntries(tokens.map((token, i) => {
        const [symbol, decimals] = [answers[2 * i], answers[2 * i + 1]];
        return [token, { symbol: symbol ? cleanSymbol(abiString(symbol)) : null, decimals: decimals && decimals.length > 2 ? Number(BigInt(decimals.slice(0, 66))) : null }];
    }));
}

// The name the explorer gives a contract (Uniswap Permit2, LI.FI...), or null
async function evmContractName(chain, address) {
    // with an Etherscan key: its verified source code (one call, on every chain, the free plan too); none: not a
    // verified contract (a wallet), no name
    if (etherscanKey()) {
        const r = await etherscanRaw(chain, { module: 'contract', action: 'getsourcecode', address });
        if (Array.isArray(r?.result)) {
            const name = r.result[0]?.ContractName;
            return name ? String(name).replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 40) || null : null;
        }
    }
    const info = await explorer(chain, `addresses/${address}`);
    const tag = (info?.metadata?.tags ?? []).find(x => x?.tagType === 'name' || x?.tag_type === 'name');
    const name = info?.name ?? info?.implementations?.[0]?.name ?? tag?.name ?? null;
    return name ? String(name).replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 40) || null : null;
}

// The delegations of a Solana wallet (an SPL token account with a delegate): { token: mint, spender: delegate, raw, decimals }
async function solApprovals(owner) {
    const out = [];
    for (const programId of TOKEN_PROGRAMS) {
        const r = await rpc('getTokenAccountsByOwner', [owner, { programId }, { encoding: 'jsonParsed' }]);
        for (const a of r?.value ?? []) {
            const info = a.account?.data?.parsed?.info;
            const amount = info?.delegatedAmount;
            if (!info?.delegate || !amount || BigInt(amount.amount ?? 0) <= 0n) continue;
            out.push({ token: info.mint, spender: info.delegate, raw: String(amount.amount), decimals: Number(amount.decimals ?? 0), at: null });
        }
    }
    return out;
}

// the tests: no pauses
const setApprovalPauses = (pause, retry) => { PAGE_PAUSE_MS = pause; RETRY_429_MS = retry; };

module.exports = { ARCHIVE_RPC, CHAINS, archiveHistory, setArchivePace, EVM, addressUrl, blockscoutCredits, evmApprovals, hasBlockscoutKey, setApprovalPauses, setBlockscoutPace, setEtherscanPace, usesEtherscan, evmContractName, evmTokenMeta, solApprovals, balanceHistory, cleanSymbol, evmTokenHistory, evmUsed, readWallet, solBalanceAfter, solSignatures, tokenHoldings, tokenUrl, txUrl };

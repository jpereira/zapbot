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
    const key = blockscoutKey();
    const url = key ? `https://api.blockscout.com/${EVM[chain].id}/api/v2/${path}` : `https://${EVM[chain].host}/api/v2/${path}`;
    try {
        return await get(url, key ? { ...params, apikey: key } : params);
    } catch (err) {
        const status = err.response?.status;
        const refused = !key && (status === 403 || status === 401 || status === 402);
        if (!refused && !(key && status === 402)) throw err;
        const e = new Error(refused ? t('wallet.needsKey', { chain: EVM[chain].name }) : t('wallet.noCredits'));
        e.needsKey = refused;
        e.noCredits = !refused;
        e.response = undefined;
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

async function readEvm(chain, address) {
    const net = EVM[chain];
    const base = `addresses/${address}`;
    const me = address.toLowerCase();
    let info;
    try {
        info = await getAddress(chain, base);
    } catch (err) {
        // refused without a key: the balance by the RPC, no movements, and the reason (the wallet shows it)
        if (!err.needsKey) throw err;
        return { balance: { amount: await rpcBalance(chain, address), symbol: net.symbol }, movements: [], warning: err.message };
    }
    if (info === UNSEEN) return { balance: { amount: 0, symbol: net.symbol }, movements: [] };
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
    const tokens = await explorer(chain, `${base}/token-transfers`, { type: 'ERC-20' }).catch(() => ({ items: [] }));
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
    return { balance: { amount: wei(info.coin_balance), symbol: net.symbol }, movements };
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

async function readWallet(chain, address, known) {
    if (chain === 'btc') return readBtc(address);
    if (chain === 'sol') return readSol(address, known);
    if (EVM[chain]) return readEvm(chain, address);
    throw new Error(`unknown chain: ${chain}`);
}

/**
 * The exact balance history of the coin of a wallet: { points: [{ at, balance }] oldest first (the balance after each
 * change), before (the balance before the oldest point; with complete, the first one ever), complete, current }.
 * null: the chain has none (Solana).
 */
async function balanceHistory(chain, address, since) {
    if (chain === 'btc') return btcHistory(address, since);
    if (EVM[chain]) return evmHistory(chain, address, since);
    return null;
}

module.exports = { CHAINS, EVM, addressUrl, balanceHistory, cleanSymbol, evmTokenHistory, evmUsed, readWallet, solBalanceAfter, solSignatures, tokenHoldings, tokenUrl, txUrl };

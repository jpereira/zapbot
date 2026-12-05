/*
 * The wallets of /wallet, chain by chain, with public APIs (no key):
 *   btc      mempool.space: the balance and the last transactions (the confirmed and the ones in the mempool)
 *   eth...   Blockscout (Ethereum, Base, Arbitrum, Optimism, Polygon): the coin and the ERC-20 tokens
 *   sol      the public Solana RPC: SOL and the SPL tokens of each new signature
 *
 * Each read gives { balance: { amount, symbol }, movements: [{ hash, at, direction, asset, amount, counterparty, fee,
 * status }] } from the point of view of the wallet: in (it received), out (it sent) or self (to itself, only the fee).
 */

const axios = require('axios');

const TIMEOUT_MS = 20_000;

const EVM = {
    eth: { name: 'Ethereum', host: 'eth.blockscout.com', symbol: 'ETH', explorer: 'https://etherscan.io' },
    base: { name: 'Base', host: 'base.blockscout.com', symbol: 'ETH', explorer: 'https://basescan.org' },
    arbitrum: { name: 'Arbitrum', host: 'arbitrum.blockscout.com', symbol: 'ETH', explorer: 'https://arbiscan.io' },
    optimism: { name: 'Optimism', host: 'optimism.blockscout.com', symbol: 'ETH', explorer: 'https://optimistic.etherscan.io' },
    polygon: { name: 'Polygon', host: 'polygon.blockscout.com', symbol: 'POL', explorer: 'https://polygonscan.com' }
};

const CHAINS = {
    btc: { name: 'Bitcoin', symbol: 'BTC', icon: '🟠', explorer: 'https://mempool.space', validate: (a) => /^(bc1[02-9ac-hj-np-z]{8,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a) },
    ...Object.fromEntries(Object.entries(EVM).map(([k, v]) => [k, { ...v, icon: k === 'polygon' ? '🟣' : '🔷', validate: (a) => /^0x[0-9a-fA-F]{40}$/.test(a) }])),
    sol: { name: 'Solana', symbol: 'SOL', icon: '🟢', explorer: 'https://solscan.io', validate: (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) }
};

// The link of a transaction and of an address in the explorer of the chain
function txUrl(chain, hash) {
    const h = String(hash).split(':')[0];
    if (chain === 'btc') return `https://mempool.space/tx/${h}`;
    if (chain === 'sol') return `https://solscan.io/tx/${h}`;
    return `${CHAINS[chain].explorer}/tx/${h}`;
}
function addressUrl(chain, address) {
    if (chain === 'btc') return `https://mempool.space/address/${address}`;
    if (chain === 'sol') return `https://solscan.io/account/${address}`;
    return `${CHAINS[chain].explorer}/address/${address}`;
}

const get = async (url, params) => (await axios.get(url, { params, timeout: TIMEOUT_MS })).data;

/* Bitcoin */

async function readBtc(address) {
    const base = 'https://mempool.space/api';
    const info = await get(`${base}/address/${address}`);
    const sats = (s) => (s?.funded_txo_sum ?? 0) - (s?.spent_txo_sum ?? 0);
    const txs = await get(`${base}/address/${address}/txs`);
    const movements = [];
    for (const tx of Array.isArray(txs) ? txs : []) {
        const mine = (addr) => addr === address;
        const inputs = (tx.vin ?? []).filter(v => mine(v.prevout?.scriptpubkey_address));
        const outputs = tx.vout ?? [];
        const spent = inputs.reduce((s, v) => s + (v.prevout?.value ?? 0), 0);
        const received = outputs.filter(o => mine(o.scriptpubkey_address)).reduce((s, o) => s + o.value, 0);
        const toOthers = outputs.filter(o => !mine(o.scriptpubkey_address));
        const status = tx.status?.confirmed ? 'confirmed' : 'pending';
        const at = tx.status?.block_time ? tx.status.block_time * 1000 : Date.now();
        const fee = (tx.fee ?? 0) / 1e8;
        if (spent > 0) {
            const sent = toOthers.reduce((s, o) => s + o.value, 0);
            movements.push({
                hash: tx.txid, at, status, asset: 'BTC', fee,
                direction: sent ? 'out' : 'self', amount: (sent || tx.fee || 0) / 1e8,
                counterparty: toOthers[0]?.scriptpubkey_address ?? null
            });
        } else if (received > 0) {
            const from = (tx.vin ?? []).find(v => v.prevout?.scriptpubkey_address && !mine(v.prevout.scriptpubkey_address));
            movements.push({ hash: tx.txid, at, status, asset: 'BTC', fee: 0, direction: 'in', amount: received / 1e8, counterparty: from?.prevout?.scriptpubkey_address ?? null });
        }
    }
    return { balance: { amount: (sats(info.chain_stats) + sats(info.mempool_stats)) / 1e8, symbol: 'BTC' }, movements };
}

/* EVM (Blockscout) */

const wei = (v, decimals = 18) => Number(v ?? 0) / 10 ** Number(decimals ?? 18);

async function readEvm(chain, address) {
    const net = EVM[chain];
    const base = `https://${net.host}/api/v2/addresses/${address}`;
    const me = address.toLowerCase();
    const info = await get(base);
    const movements = [];
    const direction = (from, to) => (from === me && to === me ? 'self' : from === me ? 'out' : 'in');
    const txs = await get(`${base}/transactions`).catch(() => ({ items: [] }));
    for (const tx of txs.items ?? []) {
        const from = tx.from?.hash?.toLowerCase();
        const to = tx.to?.hash?.toLowerCase() ?? null;
        const value = wei(tx.value);
        // a call without a value (a swap, an approve) shows up by its token transfers
        if (!value) continue;
        const dir = direction(from, to);
        movements.push({
            hash: tx.hash, at: Date.parse(tx.timestamp) || Date.now(), status: tx.status === 'error' ? 'failed' : (tx.block_number || tx.block ? 'confirmed' : 'pending'),
            asset: net.symbol, amount: value, direction: dir, counterparty: dir === 'in' ? from : to, fee: dir === 'in' ? 0 : wei(tx.fee?.value)
        });
    }
    const tokens = await get(`${base}/token-transfers`, { type: 'ERC-20' }).catch(() => ({ items: [] }));
    for (const x of tokens.items ?? []) {
        const from = x.from?.hash?.toLowerCase();
        const to = x.to?.hash?.toLowerCase();
        const dir = direction(from, to);
        const hash = x.transaction_hash ?? x.tx_hash;
        if (!hash) continue;
        movements.push({
            hash: `${hash}:${x.log_index ?? 0}`, at: Date.parse(x.timestamp) || Date.now(), status: 'confirmed',
            asset: x.token?.symbol || 'token', amount: wei(x.total?.value, x.total?.decimals ?? x.token?.decimals), direction: dir,
            counterparty: dir === 'in' ? from : to, fee: 0, priceUsd: Number(x.token?.exchange_rate) || null
        });
    }
    return { balance: { amount: wei(info.coin_balance), symbol: net.symbol, priceUsd: Number(info.exchange_rate) || null }, movements };
}

/* Solana (RPC) */

const SOL_RPC = 'https://api.mainnet-beta.solana.com';
const SPL = {
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC', Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT',
    So11111111111111111111111111111111111111112: 'SOL', JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: 'JUP',
    DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 'BONK', mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: 'MSOL',
    J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: 'JITOSOL', '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': 'RAY'
};

let rpcId = 0;
async function rpc(method, params) {
    const { data } = await axios.post(SOL_RPC, { jsonrpc: '2.0', id: ++rpcId, method, params }, { timeout: TIMEOUT_MS });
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
                movements.push({ hash: `${s.signature}:SOL`, at, status, asset: 'SOL', amount: Math.abs(delta), direction: delta > 0 ? 'in' : 'out', counterparty: other, fee: delta < 0 && i === 0 ? fee : 0 });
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
                amount: Math.abs(m.mine), direction: m.mine > 0 ? 'in' : 'out', counterparty: other, fee: 0
            });
        }
    }
    return { balance: { amount: lamports / 1e9, symbol: 'SOL' }, movements };
}

async function readWallet(chain, address, known) {
    if (chain === 'btc') return readBtc(address);
    if (chain === 'sol') return readSol(address, known);
    if (EVM[chain]) return readEvm(chain, address);
    throw new Error(`unknown chain: ${chain}`);
}

module.exports = { CHAINS, EVM, addressUrl, readWallet, txUrl };

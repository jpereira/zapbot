/*
 * /wallet: the wallets watched (Bitcoin, Ethereum and the EVM L2s, Solana), like an explorer's watch list.
 *
 * crypto_wallets     each wallet: the chain, the address, a name, the alert (on/off, the least in US$, where to), the
 *                    balance of the last read and when it was
 * crypto_movements   what came in and went out: from where / to where, how much, of what, in US$, the fee, pending or
 *                    confirmed; kept for wallets.retentionDays
 *
 * Every wallets.intervalMin minutes each wallet is read (src/crypto/chains.js). The first read only records (the past
 * does not notify); from then on each new movement notifies, at the alert's destinations (default: your private chat).
 */

const { CHAINS, addressUrl, readWallet, txUrl } = require('./chains');
const { createTables: createPortfolioTables, recordDaily } = require('./portfolio');
const { priceUsd } = require('./prices');
const { client } = require('../client');
const { dbAll, dbGet, dbRun } = require('../db');
const { t } = require('../i18n');
const { printError, printInfo } = require('../log');
const { getSetting } = require('../settings');
const { state } = require('../state');
const { loopGuard } = require('../util/loopGuard');

const DAY = 86_400_000;

async function createTables() {
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chain TEXT NOT NULL,
        address TEXT NOT NULL,
        name TEXT,
        alert INTEGER NOT NULL DEFAULT 1,
        min_usd REAL NOT NULL DEFAULT 0,
        recipients TEXT,
        balance REAL,
        balance_usd REAL,
        seeded INTEGER NOT NULL DEFAULT 0,
        last_check_at INTEGER,
        last_error TEXT,
        created_at INTEGER NOT NULL,
        UNIQUE (chain, address)
    )`);
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_movements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wallet_id INTEGER NOT NULL,
        hash TEXT NOT NULL,
        at INTEGER NOT NULL,
        direction TEXT NOT NULL,
        asset TEXT NOT NULL,
        amount REAL NOT NULL,
        amount_usd REAL,
        counterparty TEXT,
        fee REAL,
        status TEXT NOT NULL DEFAULT 'confirmed',
        UNIQUE (wallet_id, hash, asset, direction)
    )`);
    await dbRun('CREATE INDEX IF NOT EXISTS idx_crypto_movements_wallet ON crypto_movements (wallet_id, at)');
    // the reading of each day (the history of the summary of the web: src/crypto/portfolio.js)
    await createPortfolioTables();
}

/* the wallets */

const parse = (v) => { try { return JSON.parse(v); } catch { return null; } };
const row = (w) => (w ? { ...w, alert: Boolean(w.alert), recipients: parse(w.recipients) ?? [] } : null);

const listWallets = async () => (await dbAll('SELECT * FROM crypto_wallets ORDER BY id')).map(row);
const getWallet = async (id) => row(await dbGet('SELECT * FROM crypto_wallets WHERE id = ?', [id]));

// The chain of a typed name (btc, bitcoin, eth, ethereum, arb, op, matic, solana...)
const ALIASES = { bitcoin: 'btc', ethereum: 'eth', ether: 'eth', arb: 'arbitrum', op: 'optimism', matic: 'polygon', pol: 'polygon', solana: 'sol' };
const chainOf = (word) => {
    const w = String(word ?? '').toLowerCase();
    const c = ALIASES[w] ?? w;
    return CHAINS[c] ? c : null;
};

// The chain from the address alone, when it is clear (bc1/1/3: Bitcoin; base58: Solana; 0x: Ethereum by default)
function guessChain(address) {
    if (CHAINS.btc.validate(address)) return 'btc';
    if (CHAINS.eth.validate(address)) return 'eth';
    if (CHAINS.sol.validate(address)) return 'sol';
    return null;
}

/**
 * @returns {Promise<{ ok: true, wallet } | { ok: false, error: string }>}
 */
async function addWallet({ chain, address, name = null }) {
    const c = chainOf(chain) ?? guessChain(String(address ?? '').trim());
    const a = String(address ?? '').trim();
    if (!c) return { ok: false, error: t('wallet.badChain', { chains: Object.keys(CHAINS).join(', ') }) };
    if (!CHAINS[c].validate(a)) return { ok: false, error: t('wallet.badAddress', { chain: CHAINS[c].name, address: a }) };
    const max = getSetting('wallets.max');
    if ((await dbGet('SELECT COUNT(*) AS n FROM crypto_wallets')).n >= max) return { ok: false, error: t('wallet.tooMany', { max }) };
    const stored = c === 'btc' || c === 'sol' ? a : a.toLowerCase();
    if (await dbGet('SELECT 1 FROM crypto_wallets WHERE chain = ? AND address = ?', [c, stored])) return { ok: false, error: t('wallet.already', { address: a }) };
    const r = await dbRun('INSERT INTO crypto_wallets (chain, address, name, created_at) VALUES (?, ?, ?, ?)', [c, stored, String(name ?? '').trim().slice(0, 40) || null, Date.now()]);
    return { ok: true, wallet: await getWallet(r.lastID) };
}

async function editWallet(id, { name, alert, minUsd, recipients } = {}) {
    const w = await getWallet(id);
    if (!w) return { ok: false, error: t('wallet.notFound', { n: id }) };
    await dbRun('UPDATE crypto_wallets SET name = ?, alert = ?, min_usd = ?, recipients = ? WHERE id = ?', [
        name === undefined ? w.name : (String(name ?? '').trim().slice(0, 40) || null),
        (alert === undefined ? w.alert : alert) ? 1 : 0,
        minUsd === undefined ? w.min_usd : Math.max(0, Number(minUsd) || 0),
        JSON.stringify(recipients === undefined ? w.recipients : (Array.isArray(recipients) ? recipients.filter(d => d && (d.id || d.email)) : [])),
        w.id
    ]);
    return { ok: true, wallet: await getWallet(w.id) };
}

async function removeWallet(id) {
    await dbRun('DELETE FROM crypto_movements WHERE wallet_id = ?', [id]);
    await dbRun('DELETE FROM crypto_wallet_daily WHERE wallet_id = ?', [id]);
    return (await dbRun('DELETE FROM crypto_wallets WHERE id = ?', [id])).changes > 0;
}

/* reading a wallet */

const short = (a) => (a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '?');
const label = (w) => w.name || short(w.address);
const fmtAmount = (n) => (n >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n >= 1 ? String(Number(n.toFixed(4))) : String(Number(n.toPrecision(4))));
const fmtUsd = (n) => (n == null ? '' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

function movementText(w, m) {
    const usd = m.amount_usd != null ? ` (${fmtUsd(m.amount_usd)})` : '';
    const key = m.direction === 'in' ? 'wallet.in' : m.direction === 'out' ? 'wallet.out' : 'wallet.self';
    return t(key, {
        icon: CHAINS[w.chain]?.icon ?? '🪙', wallet: label(w), chain: CHAINS[w.chain]?.name ?? w.chain,
        amount: fmtAmount(m.amount), asset: m.asset, usd, other: short(m.counterparty),
        pending: m.status === 'pending' ? t('wallet.pending') : m.status === 'failed' ? t('wallet.failed') : '', link: txUrl(w.chain, m.hash)
    });
}

async function notifyMovement(w, m) {
    const { sendToDestinations } = require('../destinations');
    await sendToDestinations(w.recipients ?? [], movementText(w, m), { subject: `🪙 ${label(w)}` })
        .catch(err => printError(`/wallet: could not notify ${label(w)}:`, err.message));
}

/**
 * Reads a wallet now: the balance, the new movements (in the database) and, past the first read, their notices.
 * @returns {Promise<{ ok: boolean, added: number, error?: string }>}
 */
async function checkWallet(w, { notify = true } = {}) {
    let read;
    try {
        const known = w.chain === 'sol'
            ? new Set((await dbAll('SELECT hash FROM crypto_movements WHERE wallet_id = ?', [w.id])).map(r => r.hash.split(':')[0]))
            : undefined;
        read = await readWallet(w.chain, w.address, known);
    } catch (err) {
        const error = err.response?.status ? `HTTP ${err.response.status}` : err.message;
        await dbRun('UPDATE crypto_wallets SET last_check_at = ?, last_error = ? WHERE id = ?', [Date.now(), String(error).slice(0, 200), w.id]);
        printError(`/wallet: could not read ${label(w)} (${w.chain}):`, error);
        return { ok: false, added: 0, error };
    }
    const nativePrice = read.balance.priceUsd ?? await priceUsd(read.balance.symbol);
    const fresh = [];
    for (const m of read.movements) {
        const price = m.priceUsd ?? (m.asset === read.balance.symbol ? nativePrice : await priceUsd(m.asset));
        const amountUsd = price != null ? m.amount * price : null;
        const r = await dbRun(`INSERT OR IGNORE INTO crypto_movements (wallet_id, hash, at, direction, asset, amount, amount_usd, counterparty, fee, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [w.id, m.hash, m.at, m.direction, m.asset, m.amount, amountUsd, m.counterparty ?? null, m.fee ?? null, m.status]);
        if (r.changes) fresh.push({ ...m, amount_usd: amountUsd });
        else if (m.status !== 'pending') {
            // a pending one that got confirmed (or failed): the status, and the time of the block
            await dbRun("UPDATE crypto_movements SET status = ?, at = ? WHERE wallet_id = ? AND hash = ? AND asset = ? AND direction = ? AND status = 'pending'",
                [m.status, m.at, w.id, m.hash, m.asset, m.direction]);
        }
    }
    await dbRun('UPDATE crypto_wallets SET balance = ?, balance_usd = ?, seeded = 1, last_check_at = ?, last_error = NULL WHERE id = ?', [
        read.balance.amount, nativePrice != null ? read.balance.amount * nativePrice : null, Date.now(), w.id
    ]);
    await recordDaily(w.id, read.balance.amount, nativePrice);
    if (fresh.length) printInfo(`/wallet ${label(w)}: ${fresh.length} new movement(s)`);
    // the first read only records; after it, each new movement (from the oldest) notifies, from the least in US$ up
    if (notify && w.seeded && w.alert) {
        for (const m of fresh.sort((a, b) => a.at - b.at)) {
            if (m.amount_usd != null && m.amount_usd < (w.min_usd ?? 0)) continue;
            await notifyMovement(w, m);
        }
    }
    return { ok: true, added: fresh.length };
}

/* the loop and the retention */

const guard = loopGuard('/wallet');
let lastCleanup = 0;

async function checkWallets({ force = false, now = Date.now() } = {}) {
    if (guard.busy() || !getSetting('wallets.enabled')) return;
    if (!force && !state.ready) return;
    guard.start();
    try {
        const every = getSetting('wallets.intervalMin') * 60_000;
        for (const w of await listWallets()) {
            if (!force && w.last_check_at && now - w.last_check_at < every) continue;
            await checkWallet(w);
        }
        if (now - lastCleanup > DAY) {
            lastCleanup = now;
            const r = await dbRun('DELETE FROM crypto_movements WHERE at < ?', [now - getSetting('wallets.retentionDays') * DAY]);
            if (r.changes) printInfo(`/wallet: ${r.changes} movement(s) past wallets.retentionDays removed`);
        }
    } catch (err) {
        printError('/wallet: checking the wallets:', err.message);
    } finally {
        guard.end();
    }
}

// The daily cleanup again from zero (the tests)
const resetWallets = () => { lastCleanup = 0; };

function startWallets() {
    setInterval(() => checkWallets(), 60_000);
}

/* what the command and the web show */

async function movements(walletId, { days = 30, direction = null, limit = 500 } = {}) {
    const where = ['wallet_id = ?', 'at >= ?'];
    const params = [walletId, Date.now() - days * DAY];
    if (['in', 'out', 'self'].includes(direction)) { where.push('direction = ?'); params.push(direction); }
    return dbAll(`SELECT * FROM crypto_movements WHERE ${where.join(' AND ')} ORDER BY at DESC, id DESC LIMIT ?`, [...params, limit]);
}

// In and out in the period, by asset, with the totals in US$, and the last movement
async function summary(walletId, days = 30) {
    const rows = await dbAll(`SELECT direction, asset, SUM(amount) AS amount, SUM(amount_usd) AS usd, COUNT(*) AS n
        FROM crypto_movements WHERE wallet_id = ? AND at >= ? AND status <> 'failed' GROUP BY direction, asset`, [walletId, Date.now() - days * DAY]);
    const total = (dir) => rows.filter(r => r.direction === dir).reduce((s, r) => s + (r.usd ?? 0), 0);
    const last = await dbGet('SELECT * FROM crypto_movements WHERE wallet_id = ? ORDER BY at DESC, id DESC LIMIT 1', [walletId]);
    return {
        days, inUsd: total('in'), outUsd: total('out'), count: rows.reduce((s, r) => s + r.n, 0),
        byAsset: rows.map(r => ({ direction: r.direction, asset: r.asset, amount: r.amount, usd: r.usd, n: r.n })), last: last ?? null
    };
}

const selfId = () => client.info?.wid?._serialized;

module.exports = {
    CHAINS,
    addWallet,
    addressUrl,
    chainOf,
    checkWallet,
    checkWallets,
    createTables,
    editWallet,
    fmtAmount,
    fmtUsd,
    getWallet,
    label,
    listWallets,
    movementText,
    movements,
    removeWallet,
    resetWallets,
    selfId,
    short,
    startWallets,
    summary,
    txUrl
};

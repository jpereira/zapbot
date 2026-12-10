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

const { CHAINS, EVM, addressUrl, blockscoutCredits, cleanSymbol, evmUsed, hasBlockscoutKey, readWallet, tokenHoldings, tokenUrl, txUrl, usesEtherscan } = require('./chains');
const { backfillSolana, createTables: createPortfolioTables, recordDaily } = require('./portfolio');
const { createTables: createApprovalTables, refreshDueApprovals, removeApprovals } = require('./approvals');
const { DAY: ONE_DAY, STABLE, normalize, priceUsd, priceUsdAt } = require('./prices');
const { classify, tokenKey, tokenPriceAt, tokenPricesNow } = require('./tokens');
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
    // usd_source: how amount_usd was valued (hist: the price at the time of the movement; stable: 1; spot: the
    // explorer's price, only for a movement of the last day); null: not valued (yet), or a token without a known price
    const columns = (await dbAll('PRAGMA table_info(crypto_movements)')).map(c => c.name);
    if (!columns.includes('usd_source')) await dbRun('ALTER TABLE crypto_movements ADD COLUMN usd_source TEXT');
    // token: the contract (the mint) of a token movement (its price by it, never by the symbol)
    if (!columns.includes('token')) await dbRun('ALTER TABLE crypto_movements ADD COLUMN token TEXT');
    // the tokens of each wallet at its last read (src/crypto/tokens.js, classify: ok, defi, unpriced)
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_wallet_tokens (
        wallet_id INTEGER NOT NULL,
        token TEXT NOT NULL,
        symbol TEXT NOT NULL,
        decimals INTEGER NOT NULL DEFAULT 0,
        raw TEXT NOT NULL,
        amount REAL NOT NULL,
        price REAL,
        status TEXT NOT NULL,
        reason TEXT,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (wallet_id, token)
    )`);
    // icon: the URL of the token's icon the explorer gives (src/crypto/icons.js keeps a copy and serves it)
    if (!(await dbAll('PRAGMA table_info(crypto_wallet_tokens)')).some(c => c.name === 'icon')) await dbRun('ALTER TABLE crypto_wallet_tokens ADD COLUMN icon TEXT');
    // an EVM wallet: what told a change at the last read (src/crypto/chains.js readEvm) and its last full read
    const walletColumns = (await dbAll('PRAGMA table_info(crypto_wallets)')).map(c => c.name);
    if (!walletColumns.includes('fingerprint')) await dbRun('ALTER TABLE crypto_wallets ADD COLUMN fingerprint TEXT');
    if (!walletColumns.includes('full_at')) await dbRun('ALTER TABLE crypto_wallets ADD COLUMN full_at INTEGER');
    // the block the last read by Etherscan got to (null: read by Blockscout; the next by Etherscan starts over)
    if (!walletColumns.includes('cursor_block')) await dbRun('ALTER TABLE crypto_wallets ADD COLUMN cursor_block INTEGER');
    // in /defi: its positions are read with the others (src/defi/linked.js)
    if (!walletColumns.includes('defi')) await dbRun('ALTER TABLE crypto_wallets ADD COLUMN defi INTEGER NOT NULL DEFAULT 1');
    // the tokens marked as spam (by chain and contract, for all the wallets): out of every total, hidden, no notice;
    // symbol: the one it had when marked (the old movements, recorded before the contract was kept, go by it)
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_token_flags (
        chain TEXT NOT NULL,
        token TEXT NOT NULL,
        symbol TEXT,
        spam INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (chain, token)
    )`);
    // an EVM chain removed from an address by hand: the search for the chains it is used on does not add it back
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_wallet_skips (
        chain TEXT NOT NULL,
        address TEXT NOT NULL,
        PRIMARY KEY (chain, address)
    )`);
    // the reading of each day (the history of the summary of the web: src/crypto/portfolio.js)
    await createPortfolioTables();
    await createApprovalTables();
}

/* the wallets */

const parse = (v) => { try { return JSON.parse(v); } catch { return null; } };
const row = (w) => (w ? { ...w, alert: Boolean(w.alert), recipients: parse(w.recipients) ?? [] } : null);

const listWallets = async () => (await dbAll('SELECT * FROM crypto_wallets ORDER BY id')).map(row);
const getWallet = async (id) => row(await dbGet('SELECT * FROM crypto_wallets WHERE id = ?', [id]));

// Every EVM chain at once: the address is watched on each one it is used on (and on the ones it starts to be)
const ALL_EVM = 'evm';

// The chain of a typed name (btc, bitcoin, eth, ethereum, arb, op, matic, solana...; evm: all the EVM chains)
const ALIASES = { bitcoin: 'btc', ethereum: 'eth', ether: 'eth', arb: 'arbitrum', op: 'optimism', matic: 'polygon', pol: 'polygon', solana: 'sol' };
const chainOf = (word) => {
    const w = String(word ?? '').toLowerCase();
    const c = ALIASES[w] ?? w;
    return CHAINS[c] || c === ALL_EVM ? c : null;
};

// The chain from the address alone, when it is clear (bc1/1/3: Bitcoin; base58: Solana; 0x: every EVM chain)
function guessChain(address) {
    if (CHAINS.btc.validate(address)) return 'btc';
    if (CHAINS.eth.validate(address)) return ALL_EVM;
    if (CHAINS.sol.validate(address)) return 'sol';
    return null;
}

const chainList = () => [...Object.keys(CHAINS), ALL_EVM].join(', ');

/*
 * One wallet more, if there is room (wallets.max counts the addresses: one on many chains is one wallet); the settings
 * (the name, the alert) from a model
 */
async function insertWallet(chain, address, { name = null, alert = 1, min_usd: minUsd = 0, recipients = null } = {}) {
    const max = getSetting('wallets.max');
    const known = await dbGet('SELECT 1 AS yes FROM crypto_wallets WHERE address = ? LIMIT 1', [address]);
    if (!known && (await dbGet('SELECT COUNT(DISTINCT address) AS n FROM crypto_wallets')).n >= max) return { ok: false, error: t('wallet.tooMany', { max }) };
    const r = await dbRun('INSERT INTO crypto_wallets (chain, address, name, alert, min_usd, recipients, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [chain, address, name, alert ? 1 : 0, minUsd ?? 0, typeof recipients === 'string' || recipients == null ? recipients : JSON.stringify(recipients), Date.now()]);
    await dbRun('DELETE FROM crypto_wallet_skips WHERE chain = ? AND address = ?', [chain, address]);
    return { ok: true, wallet: await getWallet(r.lastID) };
}

// The EVM chains an address is used on, of the ones given: { used: [chain], unknown: [{ chain, error }] }
async function usedChains(address, chains) {
    const found = await Promise.all(chains.map(async (chain) => ({ chain, ...(await evmUsed(chain, address)) })));
    return { used: found.filter(f => f.active).map(f => f.chain), unknown: found.filter(f => f.active === null) };
}

/*
 * An EVM address on every chain it is used on (none: on Ethereum, the others searched again at each read). The chains
 * it is already watched on are kept as they are; a chain removed by hand before comes back (it was asked again).
 * @returns {Promise<{ ok: true, wallet, wallets: object[], unknown: { chain, error }[], unused: boolean } | { ok: false, error }>}
 */
async function addEveryEvm(typed, name) {
    if (!CHAINS.eth.validate(typed)) return { ok: false, error: t('wallet.badAddress', { chain: 'EVM', address: typed }) };
    const address = typed.toLowerCase();
    const have = new Set((await dbAll('SELECT chain FROM crypto_wallets WHERE address = ?', [address])).map(r => r.chain));
    const missing = Object.keys(EVM).filter(c => !have.has(c));
    if (!missing.length) return { ok: false, error: t('wallet.already', { address: typed }) };
    await dbRun('DELETE FROM crypto_wallet_skips WHERE address = ?', [address]);
    const { used, unknown } = await usedChains(address, missing);
    const unused = !used.length && !have.size;
    const chains = unused ? ['eth'] : used;
    if (!chains.length) return { ok: false, error: t('wallet.already', { address: typed }) };
    const wallets = [];
    for (const chain of chains) {
        const r = await insertWallet(chain, address, { name });
        if (!r.ok) {
            if (!wallets.length) return r;
            break;
        }
        wallets.push(r.wallet);
    }
    return { ok: true, wallet: wallets[0], wallets, unknown, unused };
}

/**
 * @returns {Promise<{ ok: true, wallet } | { ok: false, error: string }>}
 */
async function addWallet({ chain, address, name = null }) {
    const a = String(address ?? '').trim();
    const typed = String(chain ?? '').trim();
    const c = typed ? chainOf(typed) : guessChain(a);
    const nickname = String(name ?? '').trim().slice(0, 40) || null;
    if (!c) return { ok: false, error: t('wallet.badChain', { chains: chainList() }) };
    if (c === ALL_EVM) return addEveryEvm(a, nickname);
    if (!CHAINS[c].validate(a)) return { ok: false, error: t('wallet.badAddress', { chain: CHAINS[c].name, address: a }) };
    const stored = c === 'btc' || c === 'sol' ? a : a.toLowerCase();
    if (await dbGet('SELECT 1 FROM crypto_wallets WHERE chain = ? AND address = ?', [c, stored])) return { ok: false, error: t('wallet.already', { address: a }) };
    const r = await insertWallet(c, stored, { name: nickname });
    return r.ok ? { ...r, wallets: [r.wallet], unknown: [], unused: false } : r;
}

/*
 * An EVM wallet already watched, on every other chain its address is used on: the same settings (the name, the alert,
 * its minimum, where to); the chains removed by hand before come back (it was asked). The first read only records.
 * @returns {Promise<{ ok: true, wallets: object[], unknown: { chain, error }[] } | { ok: false, error }>}
 */
async function watchEveryEvm(id) {
    const w = await getWallet(id);
    if (!w) return { ok: false, error: t('wallet.notFound', { n: id }) };
    if (!EVM[w.chain]) return { ok: false, error: t('wallet.notEvm', { chain: CHAINS[w.chain].name }) };
    await dbRun('DELETE FROM crypto_wallet_skips WHERE address = ?', [w.address]);
    const have = new Set((await dbAll('SELECT chain FROM crypto_wallets WHERE address = ?', [w.address])).map(r => r.chain));
    const { used, unknown } = await usedChains(w.address, Object.keys(EVM).filter(c => !have.has(c)));
    const wallets = [];
    for (const chain of used) {
        const r = await insertWallet(chain, w.address, w);
        if (!r.ok) return wallets.length ? { ok: true, wallets, unknown } : r;
        await checkWallet(r.wallet, { notify: false });
        wallets.push(await getWallet(r.wallet.id));
    }
    return { ok: true, wallets, unknown };
}

/*
 * Every watched EVM address on every other chain it is used on (watchEveryEvm on the first wallet of each address)
 * @returns {Promise<{ ok: boolean, addresses: number, wallets: object[], unknown: { chain, wallet }[], error?: string }>}
 */
async function watchAllEveryEvm() {
    const first = new Map();
    for (const w of await listWallets()) if (EVM[w.chain] && !first.has(w.address)) first.set(w.address, w);
    const wallets = [];
    const unknown = [];
    for (const w of first.values()) {
        const r = await watchEveryEvm(w.id);
        if (!r.ok) return { ok: wallets.length > 0, addresses: first.size, wallets, unknown, error: r.error };
        wallets.push(...r.wallets);
        unknown.push(...r.unknown.map(u => ({ chain: u.chain, wallet: w })));
    }
    return { ok: true, addresses: first.size, wallets, unknown };
}

const isEvm = (chain) => Boolean(EVM[chain]);
// the chains /defi reads from a wallet: the EVM ones and Solana (Orca)
const isEvmOrSol = (chain) => isEvm(chain) || chain === 'sol';

/*
 * The EVM chains each watched address started to be used on (every 6 h, or now with force): added with the settings
 * of the address (the name, the alert, its minimum, where to), the first read only records (no notice of the past).
 * The chains removed by hand stay out.
 * @returns {Promise<object[]>} the wallets added
 */
const SEARCH_EVERY_MS = 6 * 3600_000;
const lastSearch = new Map();
async function searchEvmChains({ force = false, now = Date.now() } = {}) {
    const byAddress = new Map();
    for (const w of await listWallets()) if (EVM[w.chain]) byAddress.set(w.address, [...(byAddress.get(w.address) ?? []), w]);
    const added = [];
    for (const [address, list] of byAddress) {
        if (!force && now - (lastSearch.get(address) ?? 0) < SEARCH_EVERY_MS) continue;
        lastSearch.set(address, now);
        const skipped = (await dbAll('SELECT chain FROM crypto_wallet_skips WHERE address = ?', [address])).map(r => r.chain);
        const missing = Object.keys(EVM).filter(c => !list.some(w => w.chain === c) && !skipped.includes(c));
        if (!missing.length) continue;
        const { used } = await usedChains(address, missing);
        for (const chain of used) {
            const r = await insertWallet(chain, address, list[0]);
            if (!r.ok) return added;
            await checkWallet(r.wallet, { notify: false });
            printInfo(`/wallet ${label(r.wallet)}: used on ${CHAINS[chain].name} too, watched there`);
            added.push(await getWallet(r.wallet.id));
        }
    }
    return added;
}

// The settings are of the address: the same on every chain it is watched on
async function editWallet(id, { name, alert, minUsd, recipients, defi } = {}) {
    const w = await getWallet(id);
    if (!w) return { ok: false, error: t('wallet.notFound', { n: id }) };
    if (defi !== undefined) {
        await dbRun('UPDATE crypto_wallets SET defi = ? WHERE address = ?', [defi ? 1 : 0, w.address]);
        // on again: what you removed from /defi comes back too
        if (defi) await dbRun('DELETE FROM defi_link_skips WHERE lower(address) = lower(?)', [w.address]).catch(() => {});
    }
    await dbRun('UPDATE crypto_wallets SET name = ?, alert = ?, min_usd = ?, recipients = ? WHERE address = ?', [
        name === undefined ? w.name : (String(name ?? '').trim().slice(0, 40) || null),
        (alert === undefined ? w.alert : alert) ? 1 : 0,
        minUsd === undefined ? w.min_usd : Math.max(0, Number(minUsd) || 0),
        JSON.stringify(recipients === undefined ? w.recipients : (Array.isArray(recipients) ? recipients.filter(d => d && (d.id || d.email)) : [])),
        w.address
    ]);
    return { ok: true, wallet: await getWallet(w.id) };
}

async function removeWallet(id) {
    // an EVM chain removed by hand is not added back by the search (searchEvmChains)
    const w = await getWallet(id);
    if (w && EVM[w.chain]) await dbRun('INSERT OR IGNORE INTO crypto_wallet_skips (chain, address) VALUES (?, ?)', [w.chain, w.address]);
    await dbRun('DELETE FROM crypto_movements WHERE wallet_id = ?', [id]);
    await dbRun('DELETE FROM crypto_wallet_daily WHERE wallet_id = ?', [id]);
    await dbRun('DELETE FROM crypto_balance_points WHERE wallet_id = ?', [id]);
    await dbRun('DELETE FROM crypto_token_points WHERE wallet_id = ?', [id]);
    await dbRun('DELETE FROM crypto_wallet_tokens WHERE wallet_id = ?', [id]);
    await removeApprovals(id);
    return (await dbRun('DELETE FROM crypto_wallets WHERE id = ?', [id])).changes > 0;
}

// A wallet on every chain: the address out of all of them (and nothing kept to skip: it is not watched anymore)
async function removeAddress(id) {
    const w = await getWallet(id);
    if (!w) return false;
    for (const x of await dbAll('SELECT id FROM crypto_wallets WHERE address = ?', [w.address])) await removeWallet(x.id);
    await dbRun('DELETE FROM crypto_wallet_skips WHERE address = ?', [w.address]);
    return true;
}

/* reading a wallet */

const short = (a) => (a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '?');
const label = (w) => w.name || short(w.address);
/*
 * An amount as people read it, never in scientific notation (1e-7): from 1000 with 2 decimals, from 1 with 4, below it
 * 4 significant digits (0.0000001); below a satoshi, "<0.00000001"; not a number: "?"
 */
function fmtAmount(n) {
    const v = Number(n);
    if (n == null || !Number.isFinite(v)) return '?';
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a < 1e-8) return v > 0 ? '<0.00000001' : '>-0.00000001';
    if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (a >= 1) return v.toLocaleString('en-US', { maximumFractionDigits: 4, useGrouping: false });
    return v.toLocaleString('en-US', { maximumSignificantDigits: 4, useGrouping: false });
}
const fmtUsd = (n) => (n == null ? '' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/*
 * The value in US$ of a movement, at the price of its time (a past one read now is not valued at today's price):
 *   the coin of the chain     the close of the hour (or of the day) of the movement on Binance
 *   a token                   DefiLlama's price at that time by its contract (src/crypto/tokens.js), when the token
 *                             is known (EVM: listed by the explorer; Solana: priced by DefiLlama)
 *   a known stablecoin        else 1 (if the explorer's price agrees, within 5%)
 *   another known token       else Binance's price at that time, if Binance's coin of that symbol is the same one (its
 *                             price now within 5% of the explorer's); else, for a movement of the last day, the explorer's
 *   an unknown token          not valued (a scam can call itself USDC)
 * @returns {Promise<{ usd: number|null, source: string|null }>}
 */
async function valueMovement(nativeSymbol, m) {
    const none = { usd: null, source: null };
    if (m.native ?? m.asset === nativeSymbol) {
        const price = await priceUsdAt(nativeSymbol, m.at);
        return price != null ? { usd: m.amount * price, source: 'hist' } : none;
    }
    const key = m.token ? tokenKey(m.chain, m.token) : null;
    if (key && (m.trusted || m.chain === 'sol')) {
        const price = await tokenPriceAt(key, m.at).catch(() => null);
        if (price != null) return { usd: m.amount * price, source: 'hist' };
    }
    if (!m.trusted) return none;
    const symbol = normalize(m.asset);
    const close = (a, b) => Math.abs(a / b - 1) < 0.05;
    if (STABLE.has(symbol) && (m.spot == null || close(m.spot, 1))) return { usd: m.amount, source: 'stable' };
    const now = m.spot != null ? await priceUsd(symbol) : null;
    if (m.spot == null || (now != null && close(now, m.spot))) {
        const price = await priceUsdAt(symbol, m.at);
        if (price != null) return { usd: m.amount * price, source: 'hist' };
    }
    if (m.spot != null && Date.now() - m.at < ONE_DAY) return { usd: m.amount * m.spot, source: 'spot' };
    return none;
}

/*
 * The movements recorded before the values took the price of their time (or never valued): the coin of the chain
 * gets the price of its time; a token is left without a value until a read of the chain brings it again with what
 * says whether it is known. A few at a time, in the loop.
 */
async function revalueMovements(limit = 60) {
    const rows = await dbAll(`SELECT m.id, m.at, m.asset, m.amount, w.chain FROM crypto_movements m JOIN crypto_wallets w ON w.id = m.wallet_id
        WHERE m.usd_source IS NULL AND m.amount_usd IS NOT NULL ORDER BY m.id LIMIT ?`, [limit]);
    for (const r of rows) {
        const native = CHAINS[r.chain]?.symbol;
        const value = r.asset === native ? await valueMovement(native, { native: true, asset: r.asset, amount: r.amount, at: r.at }) : { usd: null, source: null };
        // the price of its time could not be read now (Binance out): it stays as it is, for the next pass
        if (r.asset === native && value.usd == null) continue;
        await dbRun('UPDATE crypto_movements SET amount_usd = ?, usd_source = ? WHERE id = ?', [value.usd, value.source, r.id]);
    }
    return rows.length;
}

function movementText(w, m) {
    const usd = m.amount_usd != null ? ` (${fmtUsd(m.amount_usd)})` : (m.native === false && !m.trusted ? ` ${t('wallet.unknownToken')}` : '');
    const key = m.direction === 'in' ? 'wallet.in' : m.direction === 'out' ? 'wallet.out' : 'wallet.self';
    return t(key, {
        icon: CHAINS[w.chain]?.icon ?? '🪙', wallet: label(w), chain: CHAINS[w.chain]?.name ?? w.chain,
        amount: fmtAmount(m.amount), asset: m.asset, usd, other: short(m.counterparty),
        pending: m.status === 'pending' ? t('wallet.pending') : m.status === 'failed' ? t('wallet.failed') : '', link: txUrl(w.chain, m.hash)
    });
}

async function notifyMovement(w, m) {
    const { sendToDestinations } = require('../destinations');
    await sendToDestinations(w.recipients ?? [], () => movementText(w, m), { subject: `🪙 ${label(w)}` })
        .catch(err => printError(`/wallet: could not notify ${label(w)}:`, err.message));
}

/**
 * Reads a wallet now: the balance, the new movements (in the database) and, past the first read, their notices.
 * @returns {Promise<{ ok: boolean, added: number, error?: string }>}
 */
/*
 * An EVM wallet is read in full (its tokens by Blockscout too) when something changed, or every FULL_EVERY_MS
 * anyway (a token whose balance changes without a transfer, a rebasing one); in between, an unchanged one costs one
 * request of Blockscout, and its tokens only get the price of now
 */
const FULL_EVERY_MS = 6 * 3600_000;

async function checkWallet(w, { notify = true, full = false } = {}) {
    let read;
    const fullRead = full || !w.full_at || Date.now() - w.full_at >= FULL_EVERY_MS;
    try {
        const known = w.chain === 'sol'
            ? new Set((await dbAll('SELECT hash FROM crypto_movements WHERE wallet_id = ?', [w.id])).map(r => r.hash.split(':')[0]))
            : undefined;
        read = await readWallet(w.chain, w.address, known, { fingerprint: w.fingerprint ?? null, full: fullRead, cursor: w.cursor_block ?? null });
    } catch (err) {
        const error = err.response?.status ? `HTTP ${err.response.status}` : err.message;
        await dbRun('UPDATE crypto_wallets SET last_check_at = ?, last_error = ? WHERE id = ?', [Date.now(), String(error).slice(0, 200), w.id]);
        printError(`/wallet: could not read ${label(w)} (${w.chain}):`, error);
        return { ok: false, added: 0, error };
    }
    const nativePrice = await priceUsd(read.balance.symbol);
    const fresh = [];
    for (const m of read.movements) {
        const value = await valueMovement(read.balance.symbol, { ...m, chain: w.chain });
        const r = await dbRun(`INSERT OR IGNORE INTO crypto_movements (wallet_id, hash, at, direction, asset, amount, amount_usd, usd_source, counterparty, fee, status, token)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [w.id, m.hash, m.at, m.direction, m.asset, m.amount, value.usd, value.source, m.counterparty ?? null, m.fee ?? null, m.status, m.token ?? null]);
        // a token with a price by its contract is a known one (the notice does not call it unknown)
        if (r.changes) { fresh.push({ ...m, amount_usd: value.usd, trusted: m.trusted || value.usd != null }); continue; }
        // one recorded before the values took the price of their time: valued again now, with what this read knows
        await dbRun('UPDATE crypto_movements SET amount_usd = ?, usd_source = ? WHERE wallet_id = ? AND hash = ? AND asset = ? AND direction = ? AND usd_source IS NULL',
            [value.usd, value.source, w.id, m.hash, m.asset, m.direction]);
        if (m.status !== 'pending') {
            // a pending one that got confirmed (or failed): the status, and the time of the block
            await dbRun("UPDATE crypto_movements SET status = ?, at = ? WHERE wallet_id = ? AND hash = ? AND asset = ? AND direction = ? AND status = 'pending'",
                [m.status, m.at, w.id, m.hash, m.asset, m.direction]);
        }
    }
    // read.warning: read in part (the balance only), and why
    await dbRun('UPDATE crypto_wallets SET balance = ?, balance_usd = ?, seeded = 1, last_check_at = ?, last_error = ? WHERE id = ?', [
        read.balance.amount, nativePrice != null ? read.balance.amount * nativePrice : null, Date.now(), read.warning ?? null, w.id
    ]);
    await recordDaily(w.id, read.balance.amount, nativePrice);
    if (EVM[w.chain]) await dbRun('UPDATE crypto_wallets SET fingerprint = ?, cursor_block = ? WHERE id = ?', [read.fingerprint ?? null, read.cursor ?? null, w.id]);
    if (read.unchanged) await repriceTokens(w);
    else {
        await refreshTokens(w);
        if (EVM[w.chain] && !read.warning) await dbRun('UPDATE crypto_wallets SET full_at = ? WHERE id = ?', [Date.now(), w.id]);
    }
    if (fresh.length) printInfo(`/wallet ${label(w)}: ${fresh.length} new movement(s)`);
    // the first read only records; after it, each new movement (from the oldest) notifies, from the least in US$ up
    if (notify && w.seeded && w.alert) {
        const spam = await dbAll('SELECT token, symbol FROM crypto_token_flags WHERE chain = ? AND spam = 1', [w.chain]);
        const isSpam = (m) => m.native === false && spam.some(f => f.token === m.token || (!m.token && f.symbol === m.asset));
        for (const m of fresh.sort((a, b) => a.at - b.at)) {
            if (isSpam(m)) continue;
            if (m.amount_usd != null ? m.amount_usd < (w.min_usd ?? 0) : (w.min_usd ?? 0) > 0 && m.native === false) continue;
            await notifyMovement(w, m);
        }
    }
    return { ok: true, added: fresh.length };
}

/*
 * The tokens of a wallet now, with their price and what each one is (src/crypto/tokens.js, classify), in place of the
 * ones of the last read. A failure keeps the last ones (and says so in the log). The unpriced ones: at most 50.
 */
async function refreshTokens(w) {
    try {
        const list = await tokenHoldings(w.chain, w.address);
        const prices = await tokenPricesNow(list.map(x => tokenKey(w.chain, x.contract)));
        const now = Date.now();
        // one said not to be spam (in the web): never suspicious; DefiLlama's price, when there is one
        const trusted = new Set((await dbAll('SELECT token FROM crypto_token_flags WHERE chain = ? AND spam = 0', [w.chain])).map(f => f.token));
        const rows = list.map(x => {
            const price = prices[tokenKey(w.chain, x.contract)] ?? null;
            const c = classify(w.chain, x, price);
            return { ...x, ...(c.status === 'unpriced' && trusted.has(x.contract) ? { status: 'ok', price, reason: null } : c) };
        });
        const keep = [...rows.filter(x => x.status !== 'unpriced'), ...rows.filter(x => x.status === 'unpriced').slice(0, 50)];
        await dbRun('DELETE FROM crypto_wallet_tokens WHERE wallet_id = ?', [w.id]);
        for (const x of keep) {
            await dbRun(`INSERT OR REPLACE INTO crypto_wallet_tokens (wallet_id, token, symbol, decimals, raw, amount, price, status, reason, icon, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [w.id, x.contract, cleanSymbol(x.symbol ?? `${x.contract.slice(0, 4)}…${x.contract.slice(-4)}`), x.decimals, x.raw, x.amount, x.price, x.status, x.reason, x.icon ?? null, now]);
        }
    } catch (err) {
        // the explorer that wants a key: said on the wallet already, not in the log at each read
        if (!err.needsKey && !err.quiet) printError(`/wallet: the tokens of ${label(w)} (${w.chain}):`, err.response?.status ? `HTTP ${err.response.status}` : err.message);
    }
}

// The tokens kept of a wallet at the price of now (an unchanged read: the amounts are the same)
async function repriceTokens(w) {
    try {
        const rows = await dbAll("SELECT token FROM crypto_wallet_tokens WHERE wallet_id = ? AND status = 'ok'", [w.id]);
        const prices = await tokenPricesNow(rows.map(x => tokenKey(w.chain, x.token)));
        for (const x of rows) {
            const price = prices[tokenKey(w.chain, x.token)];
            if (price != null) await dbRun('UPDATE crypto_wallet_tokens SET price = ? WHERE wallet_id = ? AND token = ?', [price, w.id, x.token]);
        }
    } catch (err) {
        printError(`/wallet: the prices of the tokens of ${label(w)} (${w.chain}):`, err.message);
    }
}

/*
 * How often each EVM wallet is read: wallets.intervalMin, or more apart when Blockscout's credits of the day (what the
 * last answer said were left, else a free plan's 100 thousand) would not last until they come back (midnight UTC):
 * 70% for these reads (READ_COST each, on average), the rest for the histories and the approvals
 */
const DAY_CREDITS = 100_000;
const READ_COST = 45;
function evmEvery(count, every, now = Date.now()) {
    if (!count || !hasBlockscoutKey()) return every;
    const untilReset = DAY - (now % DAY);
    const left = blockscoutCredits() ?? DAY_CREDITS * (untilReset / DAY);
    const reads = (left * 0.7) / (count * READ_COST);
    return reads < 1 ? untilReset : Math.max(every, Math.round(untilReset / reads));
}
// How many wallets weigh on Blockscout: one read by Etherscan (wallets.etherscan.key) asks it only when it changed
const blockscoutLoad = (wallets) => wallets.filter(w => EVM[w.chain]).reduce((n, w) => n + (usesEtherscan(w.chain) ? 0.2 : 1), 0);
async function evmReadEvery(now = Date.now()) {
    const wallets = await listWallets();
    return {
        everyMs: evmEvery(blockscoutLoad(wallets), getSetting('wallets.intervalMin') * 60_000, now), credits: blockscoutCredits(), key: hasBlockscoutKey(),
        etherscan: [...new Set(wallets.filter(w => usesEtherscan(w.chain)).map(w => CHAINS[w.chain].name))]
    };
}

// A movement (alias m) of a token marked as spam
const SPAM_MOVEMENT = `EXISTS (SELECT 1 FROM crypto_token_flags f JOIN crypto_wallets fw ON fw.chain = f.chain
    WHERE fw.id = m.wallet_id AND f.spam = 1 AND (f.token = m.token OR (m.token IS NULL AND f.symbol = m.asset)))`;

/*
 * The tokens of the wallets as they count: one marked as spam is 'unpriced' with the reason 'marked'; one said not to
 * be spam (trusted) is never suspicious: 'ok', without a value until a read finds its price (the stored status stays:
 * unmarked, it is back at once). walletId null: all the wallets.
 */
const TOKENS_SQL = `SELECT t.*, CASE WHEN f.spam = 1 THEN 'unpriced' WHEN f.spam = 0 AND t.status = 'unpriced' THEN 'ok' ELSE t.status END AS status,
    CASE WHEN f.spam = 1 THEN 'marked' WHEN f.spam = 0 AND t.status = 'unpriced' THEN NULL ELSE t.reason END AS reason,
    CASE WHEN f.spam = 1 THEN 1 ELSE 0 END AS marked, CASE WHEN f.spam = 0 THEN 1 ELSE 0 END AS trusted
    FROM crypto_wallet_tokens t JOIN crypto_wallets w ON w.id = t.wallet_id LEFT JOIN crypto_token_flags f ON f.chain = w.chain AND f.token = t.token`;
const walletTokens = (walletId) => dbAll(`${TOKENS_SQL} WHERE t.wallet_id = ? ORDER BY status, t.amount * COALESCE(t.price, 0) DESC`, [walletId]);
const allTokens = (ids) => (ids.length ? dbAll(`${TOKENS_SQL} WHERE t.wallet_id IN (${ids.map(() => '?').join(', ')})`, ids) : Promise.resolve([]));

/**
 * Marks a token of a chain as spam, or says it is not (trusted: never suspicious, even without a price), for all the
 * wallets.
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
async function markSpam(chain, token, spam = true) {
    if (!CHAINS[chain] || chain === 'btc') return { ok: false, error: `no tokens on ${chain}` };
    const t = String(token ?? '').trim();
    if (chain === 'sol' ? !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t) : !/^0x[0-9a-f]{40}$/.test(t)) return { ok: false, error: `not a token contract: ${t.slice(0, 50)}` };
    const known = await dbGet('SELECT t.symbol FROM crypto_wallet_tokens t JOIN crypto_wallets w ON w.id = t.wallet_id WHERE w.chain = ? AND t.token = ? LIMIT 1', [chain, t]);
    await dbRun('INSERT OR REPLACE INTO crypto_token_flags (chain, token, symbol, spam, created_at) VALUES (?, ?, ?, ?, ?)', [chain, t, known?.symbol ?? null, spam ? 1 : 0, Date.now()]);
    return { ok: true };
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
        const wallets = await listWallets();
        const evm = evmEvery(blockscoutLoad(wallets), every, now);
        for (const w of wallets) {
            if (!force && w.last_check_at && now - w.last_check_at < (EVM[w.chain] && !usesEtherscan(w.chain) ? evm : every)) continue;
            await checkWallet(w);
        }
        await revalueMovements();
        // the EVM chains a watched address started to be used on (in the background; the web's button searches now)
        if (!force) await searchEvmChains({ now });
        // the Solana history in the background only (a forced check, the web's button, does not wait for it)
        if (!force) await backfillSolana(await listWallets(), { gapMs: every });
        // the approvals, every 6 hours each (crypto/approvals.js)
        if (!force) await refreshDueApprovals(await listWallets(), now);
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
const resetWallets = () => { lastCleanup = 0; lastSearch.clear(); };

function startWallets() {
    setInterval(() => checkWallets(), 60_000);
}

/* what the command and the web show */

async function movements(walletId, { days = 30, direction = null, limit = 500 } = {}) {
    const where = ['wallet_id = ?', 'at >= ?'];
    const params = [walletId, Date.now() - days * DAY];
    if (['in', 'out', 'self'].includes(direction)) { where.push('direction = ?'); params.push(direction); }
    return dbAll(`SELECT m.*, ${SPAM_MOVEMENT} AS spam FROM crypto_movements m WHERE ${where.join(' AND ')} ORDER BY at DESC, id DESC LIMIT ?`, [...params, limit]);
}

// In and out in the period, by asset, with the totals in US$, and the last movement
async function summary(walletId, days = 30) {
    // a token marked as spam is not in it
    const rows = await dbAll(`SELECT direction, asset, SUM(amount) AS amount, SUM(amount_usd) AS usd, COUNT(*) AS n
        FROM crypto_movements m WHERE wallet_id = ? AND at >= ? AND status <> 'failed' AND NOT ${SPAM_MOVEMENT} GROUP BY direction, asset`, [walletId, Date.now() - days * DAY]);
    const total = (dir) => rows.filter(r => r.direction === dir).reduce((s, r) => s + (r.usd ?? 0), 0);
    const last = await dbGet(`SELECT * FROM crypto_movements m WHERE wallet_id = ? AND NOT ${SPAM_MOVEMENT} ORDER BY at DESC, id DESC LIMIT 1`, [walletId]);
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
    evmReadEvery,
    removeAddress,
    fmtAmount,
    fmtUsd,
    getWallet,
    label,
    listWallets,
    movementText,
    movements,
    removeWallet,
    resetWallets,
    searchEvmChains,
    watchEveryEvm,
    watchAllEveryEvm,
    isEvm, isEvmOrSol,
    revalueMovements,
    selfId,
    short,
    startWallets,
    refreshTokens,
    summary,
    tokenUrl,
    txUrl,
    allTokens,
    markSpam,
    walletTokens
};

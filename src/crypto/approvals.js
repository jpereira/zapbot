/*
 * The approvals of the watched wallets: who may spend their tokens (an ERC-20 allowance on the EVM chains, a delegate
 * of an SPL token account on Solana). Read every 6 hours (APPROVALS_EVERY_MS) and when asked in the web; a new
 * unlimited one notifies where the wallet's movements do (from the second read on: the first only records). The bot
 * only reads: to revoke, the web opens revoke.cash, where the owner signs with the wallet.
 */
const { EVM, CHAINS, addressUrl, evmApprovals, evmContractName, evmTokenMeta, solApprovals } = require('./chains');
const { dbAll, dbGet, dbRun } = require('../db');
const { t } = require('../i18n');
const { printError, printInfo } = require('../log');

const APPROVALS_EVERY_MS = 6 * 3600_000;
const NAMES_EVERY_MS = 30 * 24 * 3600_000;
const NAMES_PER_READ = 15;
// an allowance this big is unlimited in practice (2^256 − 1, Permit2's 2^160 − 1...)
const UNLIMITED = 2n ** 128n;

async function createTables() {
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_approvals (
        wallet_id INTEGER NOT NULL,
        token TEXT NOT NULL,
        spender TEXT NOT NULL,
        raw TEXT NOT NULL,
        decimals INTEGER,
        symbol TEXT,
        unlimited INTEGER NOT NULL DEFAULT 0,
        approved_at INTEGER,
        first_seen INTEGER NOT NULL,
        PRIMARY KEY (wallet_id, token, spender)
    )`);
    // each wallet's last read of its approvals: when, the last that worked, and why it failed
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_approval_reads (
        wallet_id INTEGER PRIMARY KEY,
        read_at INTEGER,
        ok_at INTEGER,
        error TEXT
    )`);
    // the names the explorer gives the contracts (Uniswap Permit2...); '' when it has none
    await dbRun(`CREATE TABLE IF NOT EXISTS crypto_contract_names (
        chain TEXT NOT NULL,
        address TEXT NOT NULL,
        name TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (chain, address)
    )`);
}

const short = (a) => (a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '?');
const isUnlimited = (raw) => BigInt(raw) >= UNLIMITED;

// The page of revoke.cash for a wallet on a chain (EVM only: none for Solana)
const revokeUrl = (chain, address) => (EVM[chain] ? `https://revoke.cash/address/${address}?chainIds=${EVM[chain].id}` : null);

// The names of some contracts: from the copy, else the explorer (a few per read; a failure: tried in the next)
async function contractNames(chain, spenders) {
    if (!EVM[chain] || !spenders.length) return {};
    const kept = await dbAll(`SELECT address, name, updated_at FROM crypto_contract_names WHERE chain = ? AND address IN (${spenders.map(() => '?').join(', ')})`, [chain, ...spenders]);
    const names = Object.fromEntries(kept.map(r => [r.address, r.name || null]));
    const old = new Set(kept.filter(r => Date.now() - r.updated_at < NAMES_EVERY_MS).map(r => r.address));
    for (const spender of spenders.filter(s => !old.has(s)).slice(0, NAMES_PER_READ)) {
        try {
            names[spender] = await evmContractName(chain, spender);
            await dbRun('INSERT OR REPLACE INTO crypto_contract_names (chain, address, name, updated_at) VALUES (?, ?, ?, ?)', [chain, spender, names[spender] ?? '', Date.now()]);
        } catch {
            break;
        }
    }
    return names;
}

async function notifyApproval(w, a, name) {
    const { sendToDestinations } = require('../destinations');
    const text = () => t('wallet.approvalNew', {
        wallet: w.name || short(w.address), chain: CHAINS[w.chain]?.name ?? w.chain, symbol: a.symbol || short(a.token),
        spender: name ? `${name} (${short(a.spender)})` : short(a.spender), url: revokeUrl(w.chain, w.address) ?? addressUrl(w.chain, w.address)
    });
    await sendToDestinations(w.recipients ?? [], text, { subject: `⚠️ ${w.name || short(w.address)}` })
        .catch(err => printError(`/wallet: could not notify the approval of ${w.name || short(w.address)}:`, err.message));
}

/**
 * Reads the approvals of a wallet now, in place of the ones kept; a new unlimited one notifies (when the wallet's
 * alert is on and it is not the first read).
 * @returns {Promise<{ ok: boolean, count: number, fresh: number, error?: string }>}
 */
async function refreshApprovals(w, { notify = true } = {}) {
    if (!EVM[w.chain] && w.chain !== 'sol') return { ok: true, count: 0, fresh: 0 };
    const before = await dbGet('SELECT ok_at FROM crypto_approval_reads WHERE wallet_id = ?', [w.id]);
    let list;
    try {
        list = EVM[w.chain] ? await evmApprovals(w.chain, w.address) : await solApprovals(w.address);
    } catch (err) {
        const error = err.needsKey || err.noCredits ? err.message
            : err.response?.status === 429 ? t('wallet.approvalsLimit') : err.response?.status ? `HTTP ${err.response.status}` : err.message;
        await dbRun(`INSERT INTO crypto_approval_reads (wallet_id, read_at, error) VALUES (?, ?, ?)
            ON CONFLICT (wallet_id) DO UPDATE SET read_at = excluded.read_at, error = excluded.error`, [w.id, Date.now(), String(error).slice(0, 200)]);
        printInfo(`/wallet: the approvals of ${w.name || short(w.address)} (${w.chain}) could not be read: ${error}`);
        return { ok: false, count: 0, fresh: 0, error };
    }
    // the symbol and the decimals: the wallet's tokens, else the contract's (EVM)
    const mine = Object.fromEntries((await dbAll('SELECT token, symbol, decimals FROM crypto_wallet_tokens WHERE wallet_id = ?', [w.id])).map(r => [r.token, r]));
    const unknown = [...new Set(list.filter(a => !mine[a.token] && a.decimals == null).map(a => a.token))];
    const meta = EVM[w.chain] && unknown.length ? await evmTokenMeta(w.chain, unknown).catch(() => ({})) : {};
    const known = Object.fromEntries((await dbAll('SELECT token, spender, first_seen FROM crypto_approvals WHERE wallet_id = ?', [w.id])).map(r => [`${r.token}|${r.spender}`, r.first_seen]));
    const now = Date.now();
    const rows = list.map(a => ({
        ...a, symbol: mine[a.token]?.symbol ?? meta[a.token]?.symbol ?? null, decimals: a.decimals ?? mine[a.token]?.decimals ?? meta[a.token]?.decimals ?? null,
        unlimited: isUnlimited(a.raw), firstSeen: known[`${a.token}|${a.spender}`] ?? now
    }));
    await dbRun('DELETE FROM crypto_approvals WHERE wallet_id = ?', [w.id]);
    for (const a of rows) {
        await dbRun(`INSERT OR REPLACE INTO crypto_approvals (wallet_id, token, spender, raw, decimals, symbol, unlimited, approved_at, first_seen)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [w.id, a.token, a.spender, a.raw, a.decimals, a.symbol, a.unlimited ? 1 : 0, a.at, a.firstSeen]);
    }
    await dbRun(`INSERT INTO crypto_approval_reads (wallet_id, read_at, ok_at, error) VALUES (?, ?, ?, NULL)
        ON CONFLICT (wallet_id) DO UPDATE SET read_at = excluded.read_at, ok_at = excluded.ok_at, error = NULL`, [w.id, now, now]);
    const fresh = rows.filter(a => a.unlimited && !known[`${a.token}|${a.spender}`]);
    if (notify && before?.ok_at && w.alert && fresh.length) {
        const names = await contractNames(w.chain, [...new Set(fresh.map(a => a.spender))]);
        for (const a of fresh) await notifyApproval(w, a, names[a.spender]);
    }
    return { ok: true, count: rows.length, fresh: fresh.length };
}

/*
 * The wallets whose approvals are due (APPROVALS_EVERY_MS since the last read), one at a time; the loop of the
 * wallets calls it
 */
async function refreshDueApprovals(wallets, now = Date.now()) {
    const reads = Object.fromEntries((await dbAll('SELECT wallet_id, read_at FROM crypto_approval_reads')).map(r => [r.wallet_id, r.read_at]));
    for (const w of wallets) {
        if (!EVM[w.chain] && w.chain !== 'sol') continue;
        if (reads[w.id] && now - reads[w.id] < APPROVALS_EVERY_MS) continue;
        await refreshApprovals(w);
    }
}

/**
 * The approvals of some wallets for the web: each with its token (the amount approved, or unlimited), the contract
 * (its name), what is at risk (what the wallet holds of the token, up to the amount, at its price) and the reads.
 */
async function approvalsOf(wallets) {
    const ids = wallets.map(w => w.id);
    if (!ids.length) return { approvals: [], reads: [] };
    const marks = ids.map(() => '?').join(', ');
    const rows = await dbAll(`SELECT * FROM crypto_approvals WHERE wallet_id IN (${marks})`, ids);
    const held = await dbAll(`SELECT wallet_id, token, amount, price, status FROM crypto_wallet_tokens WHERE wallet_id IN (${marks})`, ids);
    const reads = await dbAll(`SELECT * FROM crypto_approval_reads WHERE wallet_id IN (${marks})`, ids);
    const byId = new Map(wallets.map(w => [w.id, w]));
    const names = {};
    for (const chain of new Set(rows.map(r => byId.get(r.wallet_id).chain))) {
        const spenders = [...new Set(rows.filter(r => byId.get(r.wallet_id).chain === chain).map(r => r.spender))];
        if (!spenders.length || !EVM[chain]) continue;
        const kept = await dbAll(`SELECT address, name FROM crypto_contract_names WHERE chain = ? AND address IN (${spenders.map(() => '?').join(', ')})`, [chain, ...spenders]);
        names[chain] = Object.fromEntries(kept.map(r => [r.address, r.name || null]));
    }
    const approvals = rows.map(r => {
        const w = byId.get(r.wallet_id);
        const h = held.find(x => x.wallet_id === r.wallet_id && x.token === r.token);
        const amount = r.unlimited || r.decimals == null ? null : Number(BigInt(r.raw)) / 10 ** r.decimals;
        const price = h?.status === 'ok' ? h.price : null;
        const exposed = h ? (amount == null ? h.amount : Math.min(h.amount, amount)) : 0;
        return {
            walletId: w.id, chain: w.chain, chainName: CHAINS[w.chain]?.name ?? w.chain, token: r.token, symbol: r.symbol ?? short(r.token),
            spender: r.spender, spenderName: names[w.chain]?.[r.spender] ?? null, spenderUrl: addressUrl(w.chain, r.spender),
            unlimited: Boolean(r.unlimited), amount, held: h?.amount ?? 0, atRiskUsd: price != null ? exposed * price : (exposed ? null : 0),
            approvedAt: r.approved_at, firstSeen: r.first_seen, revokeUrl: revokeUrl(w.chain, w.address)
        };
    }).sort((a, b) => (b.atRiskUsd ?? -1) - (a.atRiskUsd ?? -1) || Number(b.unlimited) - Number(a.unlimited));
    return {
        approvals,
        reads: wallets.filter(w => EVM[w.chain] || w.chain === 'sol').map(w => {
            const r = reads.find(x => x.wallet_id === w.id);
            return { walletId: w.id, chain: w.chain, chainName: CHAINS[w.chain]?.name ?? w.chain, readAt: r?.read_at ?? null, okAt: r?.ok_at ?? null, error: r?.error ?? null };
        })
    };
}

// The names of the contracts of some wallets' approvals, from the explorer (after a read, in the web)
async function nameSpenders(wallets) {
    for (const w of wallets.filter(x => EVM[x.chain])) {
        const spenders = (await dbAll('SELECT DISTINCT spender FROM crypto_approvals WHERE wallet_id = ?', [w.id])).map(r => r.spender);
        await contractNames(w.chain, spenders).catch(() => null);
    }
}

async function removeApprovals(walletId) {
    await dbRun('DELETE FROM crypto_approvals WHERE wallet_id = ?', [walletId]);
    await dbRun('DELETE FROM crypto_approval_reads WHERE wallet_id = ?', [walletId]);
}

module.exports = { APPROVALS_EVERY_MS, approvalsOf, contractNames, createTables, isUnlimited, nameSpenders, refreshApprovals, refreshDueApprovals, removeApprovals, revokeUrl };

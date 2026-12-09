/*
 * /defi with the /wallet wallets: one address book, like DeBank or Zerion. Each /wallet wallet (with /wallet -defi
 * on, the default) becomes a registration of /defi, made by the bot (auto = 1):
 *   - an EVM address (0x, on any chain): Aave, Morpho and Project X;
 *   - a Solana address: each Orca position it holds (found on the RPC, src/defi/orca.js walletPositionsOrca).
 * A registration of yours with the same address is linked to the wallet (wallet_id) and takes its name: no
 * duplicate. The ones the bot made go away with the wallet or with /wallet -defi off; one you remove (/defi -rm)
 * is not made again (defi_link_skips) until /wallet -defi on.
 *
 * Discovery: the /defi alert loop reads, every FRESH_MS, the registrations the bot made; one with nothing open is
 * skipped by /defi in that window (a line at the end counts them; -full reads them again).
 */
const { dbAll, dbGet, dbRun } = require('../db');
const { EVM } = require('../crypto/chains');
const { printError } = require('../log');

const EVM_PROTOCOLS = ['aave', 'morpho', 'prjx'];
const FRESH_MS = 6 * 60 * 60 * 1000;
const ORCA_EVERY_MS = 5 * 60 * 1000;
const skipKey = (protocol, address) => `${protocol}|${String(address ?? '').toLowerCase()}`;

const forget = (p) => dbRun('DELETE FROM defi_positions WHERE id = ?', [p.id]);

async function skips() {
    return new Set((await dbAll('SELECT protocol, address FROM defi_link_skips')).map(s => skipKey(s.protocol, s.address)));
}

// The /defi registrations as the wallets say (database only, no network): called before /defi reads them
async function syncLinked() {
    const wallets = await dbAll('SELECT id, chain, address, name, defi FROM crypto_wallets ORDER BY id');
    const byId = new Map(wallets.map(w => [w.id, w]));
    // an EVM address on several chains is one wallet: the first row, with the first name given
    const evm = new Map();
    for (const w of wallets) {
        if (!EVM[w.chain]) continue;
        const key = w.address.toLowerCase();
        const g = evm.get(key);
        if (!g) evm.set(key, { ...w });
        else if (!g.name && w.name) g.name = w.name;
    }
    const skipped = await skips();

    for (const p of await dbAll('SELECT * FROM defi_positions ORDER BY id')) {
        const w = EVM_PROTOCOLS.includes(p.protocol) && p.wallet ? evm.get(p.wallet.toLowerCase()) ?? null
            : p.wallet_id != null ? byId.get(p.wallet_id) ?? null : null;
        if (p.auto && !(w && w.defi && !skipped.has(skipKey(p.protocol, p.wallet ?? p.address)))) {
            await forget(p);
            continue;
        }
        const id = w ? w.id : null;
        const name = w?.name || p.name;
        if (id !== p.wallet_id || name !== p.name) await dbRun('UPDATE defi_positions SET wallet_id = ?, name = ? WHERE id = ?', [id, name, p.id]);
    }

    const have = new Set((await dbAll('SELECT protocol, wallet FROM defi_positions WHERE wallet IS NOT NULL')).map(r => skipKey(r.protocol, r.wallet)));
    for (const [address, w] of evm) {
        if (!w.defi) continue;
        for (const protocol of EVM_PROTOCOLS) {
            const key = skipKey(protocol, address);
            if (have.has(key) || skipped.has(key)) continue;
            await dbRun('INSERT OR IGNORE INTO defi_positions (protocol, wallet, name, created_at, wallet_id, auto) VALUES (?, ?, ?, ?, ?, 1)',
                [protocol, address, w.name, Date.now(), w.id]);
        }
    }
}

// The Orca positions of the Solana wallets (network): new ones are registered, closed ones go away
let orcaAt = 0;
async function discoverOrca({ force = false } = {}) {
    if (!force && Date.now() - orcaAt < ORCA_EVERY_MS) return;
    orcaAt = Date.now();
    const wallets = await dbAll("SELECT id, address, name FROM crypto_wallets WHERE chain = 'sol' AND defi = 1 ORDER BY id");
    if (!wallets.length) return;
    const { walletPositionsOrca } = require('./orca');
    const skipped = await skips();
    for (const w of wallets) {
        let found;
        try { found = await walletPositionsOrca(w.address); } catch (err) {
            printError(`/defi: could not list the Orca positions of ${w.address}:`, err.message);
            continue;
        }
        for (const p of await dbAll("SELECT id, address FROM defi_positions WHERE protocol = 'orca' AND wallet_id = ? AND auto = 1", [w.id])) {
            if (!found.some(f => f.address === p.address)) await forget(p);
        }
        for (const f of found) {
            if (skipped.has(skipKey('orca', f.address))) continue;
            const existing = await dbGet("SELECT id, wallet_id FROM defi_positions WHERE protocol = 'orca' AND address = ?", [f.address]);
            if (existing) {
                if (existing.wallet_id == null) await dbRun('UPDATE defi_positions SET wallet_id = ?, name = COALESCE(?, name) WHERE id = ?', [w.id, w.name, existing.id]);
                continue;
            }
            await dbRun('INSERT INTO defi_positions (protocol, address, nft, pool, name, created_at, wallet_id, auto) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
                ['orca', f.address, f.nft, f.pool, w.name, Date.now(), w.id]);
        }
    }
}

// A registration you removed that the bot made: not made again
async function skip(p) {
    if (p.auto) await dbRun('INSERT OR IGNORE INTO defi_link_skips (protocol, address) VALUES (?, ?)', [p.protocol, String(p.wallet ?? p.address).toLowerCase()]);
}

const statusOf = (p) => { try { return JSON.parse(p.last_status ?? 'null'); } catch { return null; } };
// Made by the bot, read not long ago, with nothing open: /defi skips it (unless -full)
const emptyFresh = (p, now = Date.now()) => Boolean(p.auto) && statusOf(p)?.open === false && now - (p.last_read_at ?? 0) < FRESH_MS;
// Made by the bot and not read for FRESH_MS: the alert loop reads it (to know whether it has something)
const stale = (p, now = Date.now()) => Boolean(p.auto) && now - (p.last_read_at ?? 0) >= FRESH_MS;

module.exports = { EVM_PROTOCOLS, FRESH_MS, discoverOrca, emptyFresh, skip, stale, syncLinked };

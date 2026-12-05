/*
 * Crypto of the web: DeFi (the /defi registrations with the status of the last read and their alerts: the range, the
 * health factor, the fees) and Wallets (the /wallet wallets, their movements). What /api/manage does with them, in the
 * sections 'defi' and 'wallet'.
 */

const { dbAll, dbGet, dbRun } = require('../db');
const W = require('../crypto/wallets');
const { isAddressAptos, normalizeAddress } = require('../defi/aptos');
const { isAddressEvm } = require('../defi/hyperevm');
const { isAddressSolana } = require('../defi/solana');

const PROTOCOLS = {
    orca: { name: 'Orca', chain: 'Solana', kind: 'liquidity', by: 'address' },
    prjx: { name: 'Project X', chain: 'HyperEVM', kind: 'liquidity', by: 'wallet' },
    liquidswap: { name: 'Liquidswap', chain: 'Aptos', kind: 'liquidity', by: 'wallet' },
    morpho: { name: 'Morpho', chain: 'EVM', kind: 'lending', by: 'wallet' },
    aave: { name: 'Aave V3', chain: 'EVM', kind: 'lending', by: 'wallet' }
};
const MAX_POSITIONS = 20;

class CryptoError extends Error {}

const parse = (v, fallback = null) => { try { return v ? JSON.parse(v) : fallback; } catch { return fallback; } };

function recipientsOf(p) {
    const list = parse(p.alert_recipients, null);
    if (Array.isArray(list)) return list;
    if (p.alert_email) return [{ email: p.alert_email }];
    return p.alert_dest_id ? [{ id: p.alert_dest_id, name: p.alert_dest_name, group: Boolean(p.alert_dest_is_group) }] : [];
}

async function defiList() {
    const rows = await dbAll('SELECT * FROM defi_positions ORDER BY id');
    return {
        protocols: Object.entries(PROTOCOLS).map(([key, v]) => ({ key, ...v })),
        positions: rows.map((p, i) => ({
            n: i + 1, id: p.id, protocol: p.protocol, name: p.name, wallet: p.wallet, address: p.address,
            kind: PROTOCOLS[p.protocol]?.kind ?? 'liquidity',
            alert: Boolean(p.alert), alertHf: p.alert_hf, alertFees: p.alert_fees, inRange: p.in_range, hfNotified: Boolean(p.hf_notified),
            recipients: recipientsOf(p), status: parse(p.last_status), readAt: p.last_read_at
        }))
    };
}

const positionOf = async (id) => {
    const p = await dbGet('SELECT * FROM defi_positions WHERE id = ?', [Number(id)]);
    if (!p) throw new CryptoError('id: no such registration');
    return p;
};

const DEFI = {
    // Reads it now (the same read of the alerts) and keeps the status
    async refresh(body) {
        const p = await positionOf(body.id);
        const { readRegistration } = require('../commands/defi');
        const { saveStatus } = require('../defi/alerts');
        try {
            const r = await readRegistration(p);
            await saveStatus(p, r);
            if (r.inRange !== null && r.inRange !== undefined) await dbRun('UPDATE defi_positions SET in_range = ? WHERE id = ? AND in_range IS NULL', [r.inRange ? 1 : 0, p.id]);
            return { ok: true, status: { ...(r.status ?? {}), hf: r.hf ?? null } };
        } catch (err) {
            await saveStatus(p, null, err.reason ?? err.message);
            return { ok: false, error: String(err.reason ?? err.message).slice(0, 300) };
        }
    },
    async add(body) {
        const protocol = String(body.protocol ?? '');
        const info = PROTOCOLS[protocol];
        if (!info) throw new CryptoError('protocol: one of orca, prjx, liquidswap, morpho, aave');
        const name = String(body.name ?? '').trim().slice(0, 40) || null;
        if ((await dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n >= MAX_POSITIONS) throw new CryptoError(`at most ${MAX_POSITIONS} registrations`);
        if (info.by === 'wallet') {
            const typed = String(body.wallet ?? '').trim();
            const ok = protocol === 'liquidswap' ? isAddressAptos(typed) : isAddressEvm(typed);
            if (!ok) throw new CryptoError(`wallet: not a${protocol === 'liquidswap' ? 'n Aptos' : 'n EVM'} address`);
            const wallet = protocol === 'liquidswap' ? normalizeAddress(typed) : typed.toLowerCase();
            if (await dbGet('SELECT 1 FROM defi_positions WHERE protocol = ? AND lower(wallet) = lower(?)', [protocol, wallet])) throw new CryptoError('wallet: already registered');
            const r = await dbRun('INSERT INTO defi_positions (protocol, wallet, name, created_at) VALUES (?, ?, ?, ?)', [protocol, wallet, name, Date.now()]);
            return { ok: true, id: r.lastID };
        }
        const address = String(body.address ?? '').trim();
        if (!isAddressSolana(address)) throw new CryptoError('address: not a Solana address');
        if (await dbGet("SELECT 1 FROM defi_positions WHERE protocol = 'orca' AND address = ?", [address])) throw new CryptoError('address: already registered');
        const { validatePosition } = require('../defi/orca');
        const v = await validatePosition({ address, nft: body.nft || null, pool: body.pool || null });
        if (v.error) throw new CryptoError(v.error);
        const r = await dbRun('INSERT INTO defi_positions (protocol, address, name, nft, pool, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            ['orca', address, name, v.position.mint, v.position.whirlpool, Date.now()]);
        return { ok: true, id: r.lastID };
    },
    // The name and the alerts: on/off (the range of the liquidity ones), the health factor, the fees, where to
    async edit(body) {
        const p = await positionOf(body.id);
        // A field left out keeps its value (the 🔔/🔕 of the card sends only the alert)
        const hf = body.alertHf === undefined ? p.alert_hf ?? null
            : body.alertHf === '' || body.alertHf === null ? null : Number(String(body.alertHf).replace(',', '.'));
        if (hf !== null && !(hf > 1 && hf <= 10)) throw new CryptoError('health factor: between 1 and 10 (empty: none)');
        if (hf !== null && PROTOCOLS[p.protocol]?.kind !== 'lending') throw new CryptoError('health factor: only Aave and Morpho');
        const fees = body.alertFees === undefined ? p.alert_fees ?? null
            : body.alertFees === '' || body.alertFees === null ? null : Number(String(body.alertFees).replace(',', '.'));
        if (fees !== null && !(fees > 0)) throw new CryptoError('fees: a value in US$ (empty: none)');
        const recipients = Array.isArray(body.recipients) ? body.recipients.filter(d => d && (d.id || d.email)) : recipientsOf(p);
        const first = recipients[0] ?? null;
        await dbRun(`UPDATE defi_positions SET name = ?, alert = ?, alert_hf = ?, hf_notified = CASE WHEN ? IS NULL THEN 0 ELSE hf_notified END,
            alert_fees = ?, fees_notified = CASE WHEN ? IS NULL THEN 0 ELSE fees_notified END, alert_recipients = ?,
            alert_dest_id = ?, alert_dest_name = ?, alert_dest_is_group = ?, alert_email = ? WHERE id = ?`, [
            body.name === undefined ? p.name : (String(body.name ?? '').trim().slice(0, 40) || null),
            body.alert === undefined ? p.alert : (body.alert ? 1 : 0), hf, hf, fees, fees,
            recipients.length ? JSON.stringify(recipients) : null,
            first?.id ?? null, first?.name ?? null, first?.group ? 1 : 0, first?.email ?? null, p.id
        ]);
        return { ok: true };
    },
    async delete(body) {
        const p = await positionOf(body.id);
        await dbRun('DELETE FROM defi_positions WHERE id = ?', [p.id]);
        return { ok: true };
    }
};

/* the wallets */

async function walletsList() {
    const wallets = [];
    for (const [i, w] of (await W.listWallets()).entries()) {
        const s = await W.summary(w.id, 30);
        wallets.push({
            n: i + 1, id: w.id, chain: w.chain, chainName: W.CHAINS[w.chain]?.name ?? w.chain, icon: W.CHAINS[w.chain]?.icon ?? '🪙',
            symbol: W.CHAINS[w.chain]?.symbol ?? '', address: w.address, name: w.name, url: W.addressUrl(w.chain, w.address),
            balance: w.balance, balanceUsd: w.balance_usd, alert: w.alert, minUsd: w.min_usd, recipients: w.recipients,
            checkedAt: w.last_check_at, error: w.last_error, in30: s.inUsd, out30: s.outUsd, count30: s.count, last: s.last
        });
    }
    return { wallets, chains: Object.entries(W.CHAINS).map(([key, c]) => ({ key, name: c.name, icon: c.icon, symbol: c.symbol })) };
}

// The summary on top of the wallets: the value by asset, the changes and the history of the total
async function walletsPortfolio(days) {
    const wallets = (await W.listWallets()).map(w => ({ id: w.id, symbol: W.CHAINS[w.chain]?.symbol ?? null, balance: w.balance, balance_usd: w.balance_usd }));
    return require('../crypto/portfolio').portfolio(wallets, Number(days) || 30);
}

async function walletMovements(walletId, days, direction) {
    const w = await W.getWallet(Number(walletId));
    if (!w) return null;
    const rows = await W.movements(w.id, { days: Math.min(3650, Math.max(1, Number(days) || 30)), direction: direction || null });
    return {
        wallet: { id: w.id, name: W.label(w), chain: w.chain, address: w.address },
        summary: await W.summary(w.id, Math.min(3650, Math.max(1, Number(days) || 30))),
        movements: rows.map(m => ({ ...m, url: W.txUrl(w.chain, m.hash), counterpartyUrl: m.counterparty ? W.addressUrl(w.chain, m.counterparty) : null }))
    };
}

const WALLET = {
    async add(body) {
        const r = await W.addWallet({ chain: body.chain, address: body.address, name: body.name });
        if (!r.ok) throw new CryptoError(r.error);
        const read = await W.checkWallet(r.wallet, { notify: false });
        return { ok: true, id: r.wallet.id, read: read.ok, added: read.added, error: read.error };
    },
    async edit(body) {
        const r = await W.editWallet(Number(body.id), { name: body.name, alert: body.alert, minUsd: body.minUsd, recipients: body.recipients });
        if (!r.ok) throw new CryptoError(r.error);
        return { ok: true };
    },
    async delete(body) {
        return { ok: await W.removeWallet(Number(body.id)) };
    },
    async check(body) {
        const list = body.id ? [await W.getWallet(Number(body.id))].filter(Boolean) : await W.listWallets();
        let added = 0;
        const errors = [];
        for (const w of list) {
            const r = await W.checkWallet(w);
            added += r.added;
            if (!r.ok) errors.push(`${W.label(w)}: ${r.error}`);
        }
        return { ok: true, added, errors };
    }
};

async function manageCrypto(section, op, body) {
    const ops = section === 'defi' ? DEFI : WALLET;
    try {
        return await ops[op](body);
    } catch (err) {
        if (err instanceof CryptoError) return { ok: false, error: err.message };
        throw err;
    }
}

module.exports = { DEFI_OPS: Object.keys(DEFI), WALLET_OPS: Object.keys(WALLET), defiList, manageCrypto, walletMovements, walletsList, walletsPortfolio };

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
    orca: { name: 'Orca', chain: 'Solana', kind: 'liquidity', by: 'address', url: 'https://www.orca.so/portfolio' },
    prjx: { name: 'Project X', chain: 'HyperEVM', kind: 'liquidity', by: 'wallet', url: 'https://www.prjx.com/portfolio' },
    liquidswap: { name: 'Liquidswap', chain: 'Aptos', kind: 'liquidity', by: 'wallet', url: 'https://liquidswap.com/' },
    morpho: { name: 'Morpho', chain: 'EVM', kind: 'lending', by: 'wallet', url: 'https://app.morpho.org/' },
    aave: { name: 'Aave V3', chain: 'EVM', kind: 'lending', by: 'wallet', url: 'https://app.aave.com/' }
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
    const linked = require('../defi/linked');
    await linked.syncLinked();
    const rows = await dbAll('SELECT * FROM defi_positions ORDER BY id');
    const wallets = new Map((await dbAll('SELECT id, address, name FROM crypto_wallets')).map(w => [w.id, w]));
    // the ones made from /wallet with nothing open: counted, not a card each
    const empty = rows.filter(p => linked.emptyFresh(p));
    return {
        protocols: Object.entries(PROTOCOLS).map(([key, v]) => ({ key, ...v })),
        emptyLinked: empty.map(p => ({ protocol: p.protocol, name: p.name, wallet: p.wallet ?? p.address })),
        positions: rows.map((p, i) => ({ p, i })).filter(({ p }) => !empty.includes(p)).map(({ p, i }) => ({
            n: i + 1, id: p.id, protocol: p.protocol, name: p.name, wallet: p.wallet, address: p.address, auto: Boolean(p.auto),
            owner: wallets.has(p.wallet_id) ? { id: p.wallet_id, name: wallets.get(p.wallet_id).name, address: wallets.get(p.wallet_id).address } : null,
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
        if ((await dbGet('SELECT COUNT(*) AS n FROM defi_positions WHERE auto = 0')).n >= MAX_POSITIONS) throw new CryptoError(`at most ${MAX_POSITIONS} registrations`);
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
        await require('../defi/linked').skip(p);
        await dbRun('DELETE FROM defi_positions WHERE id = ?', [p.id]);
        return { ok: true };
    }
};

/* the wallets */

async function walletsList() {
    const wallets = [];
    const { priceUsd } = require('../crypto/prices');
    for (const [i, w] of (await W.listWallets()).entries()) {
        const s = await W.summary(w.id, 30);
        // the value at the price now (the same as the summary on top), not at the one of the last read
        const price = w.balance != null ? await priceUsd(W.CHAINS[w.chain]?.symbol) : null;
        const tokens = (await W.walletTokens(w.id)).map(x => ({
            symbol: x.symbol, token: x.token, url: W.tokenUrl(w.chain, x.token), amount: x.amount, price: x.status === 'ok' ? x.price : null,
            icon: `/api/crypto/icon?chain=${w.chain}&token=${encodeURIComponent(x.token)}`,
            usd: x.status === 'ok' && x.price != null ? x.amount * x.price : null, status: x.status, reason: x.reason, marked: Boolean(x.marked), trusted: Boolean(x.trusted)
        }));
        const priced = tokens.filter(x => x.usd != null);
        wallets.push({
            tokens, tokensUsd: priced.length ? priced.reduce((n, x) => n + x.usd, 0) : null, tokensCount: priced.length,
            n: i + 1, id: w.id, chain: w.chain, chainName: W.CHAINS[w.chain]?.name ?? w.chain, icon: W.CHAINS[w.chain]?.icon ?? '🪙',
            symbol: W.CHAINS[w.chain]?.symbol ?? '', address: w.address, name: w.name, url: W.addressUrl(w.chain, w.address),
            balance: w.balance, balanceUsd: price != null ? w.balance * price : w.balance_usd, price, alert: w.alert, defi: w.defi !== 0, defiChain: W.isEvmOrSol(w.chain), minUsd: w.min_usd, recipients: w.recipients,
            checkedAt: w.last_check_at, error: w.last_error, in30: s.inUsd, out30: s.outUsd, count30: s.count, last: s.last
        });
    }
    // the DeFi of each address (a /defi registration with it as the wallet): its net in the wallet's total
    const defi = (await dbAll('SELECT * FROM defi_positions ORDER BY id')).map(p => ({ ...defiOf(p), owner: String(p.wallet || p.address || '').toLowerCase() }));
    const groups = walletGroups(wallets).map(g => {
        const mine = defi.filter(p => p.owner && p.owner === String(g.address).toLowerCase());
        const defiUsd = mine.reduce((s, p) => s + (p.net ?? 0), 0);
        return { ...g, defiIds: mine.map(p => p.id), defiUsd, tokensUsd: g.totalUsd, totalUsd: g.totalUsd + defiUsd };
    });
    return { wallets, groups, blockscout: await W.evmReadEvery(), chains: Object.entries(W.CHAINS).map(([key, c]) => ({ key, name: c.name, icon: c.icon, symbol: c.symbol, evm: W.isEvm(key) })) };
}

/*
 * The wallets as the page shows them: one for each address (an EVM one on every chain it is watched on is one wallet),
 * with what it holds on each chain: its coin (when there is some) and its tokens, each with its icon and its chain.
 */
function walletGroups(wallets) {
    const groups = new Map();
    for (const w of wallets) {
        let g = groups.get(w.address);
        if (!g) {
            g = { key: w.address, n: groups.size + 1, address: w.address, name: w.name, evm: W.isEvm(w.chain), url: w.url, ids: [], chains: [], assets: [],
                alert: w.alert, defi: w.defi, defiChain: w.defiChain, minUsd: w.minUsd, recipients: w.recipients, totalUsd: 0, in30: 0, out30: 0, count30: 0, last: null };
            groups.set(w.address, g);
        }
        g.name ??= w.name;
        g.ids.push(w.id);
        g.chains.push({ id: w.id, chain: w.chain, name: w.chainName, icon: w.icon, url: w.url, error: w.error, checkedAt: w.checkedAt });
        const badge = `/api/crypto/icon?chain=${w.chain}`;
        if (w.balance) {
            g.assets.push({ id: w.id, chain: w.chain, chainName: w.chainName, native: true, symbol: w.symbol, amount: w.balance, price: w.price ?? null,
                usd: w.balanceUsd ?? null, status: 'ok', icon: `/api/crypto/icon?coin=${encodeURIComponent(w.symbol)}`, badge });
        }
        for (const x of w.tokens) g.assets.push({ ...x, id: w.id, chain: w.chain, chainName: w.chainName, native: false, badge });
        g.totalUsd += (w.balanceUsd ?? 0) + (w.tokensUsd ?? 0);
        g.in30 += w.in30;
        g.out30 += w.out30;
        g.count30 += w.count30;
        if (w.last && (!g.last || w.last.at > g.last.at)) g.last = { ...w.last, chain: w.chain };
    }
    for (const g of groups.values()) g.assets.sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
    return [...groups.values()];
}

// The summary on top of the wallets: the value by asset, the changes and the history of the total
async function walletsPortfolio(days, ids = null) {
    const only = String(ids ?? '').split(',').map(Number).filter(Boolean);
    const wallets = (await W.listWallets()).filter(w => !only.length || only.includes(w.id)).map(w => ({ id: w.id, chain: w.chain, address: w.address, name: W.label(w), symbol: W.CHAINS[w.chain]?.symbol ?? null, balance: w.balance, historyDone: w.history_done }));
    return require('../crypto/portfolio').portfolio(wallets, Number(days) || 30);
}

// The approvals of an address's chains (ids), with what each could not read
async function walletApprovals(walletIds) {
    const list = (await Promise.all(String(walletIds ?? '').split(',').map(id => W.getWallet(Number(id))))).filter(Boolean);
    return require('../crypto/approvals').approvalsOf(list);
}

/*
 * Who an address is, for the transactions: one of our wallets (its name), a /defi registration (its name or
 * protocol), or a contract by the name the explorer gives (kept in crypto_contract_names; the unknown ones are asked
 * in the background, a few at a time, and show on the next visit)
 */
async function addressBook(chain, addresses) {
    const lower = [...new Set(addresses.filter(Boolean).map(a => String(a).toLowerCase()))];
    const book = {};
    for (const w of await W.listWallets()) {
        const a = String(w.address).toLowerCase();
        if (lower.includes(a)) book[a] ??= { name: W.label(w), kind: 'wallet' };
    }
    for (const p of await dbAll('SELECT protocol, name, wallet, address FROM defi_positions')) {
        for (const a of [p.wallet, p.address].filter(Boolean).map(x => String(x).toLowerCase())) {
            if (lower.includes(a)) book[a] ??= { name: p.name || PROTOCOLS[p.protocol]?.name || p.protocol, kind: 'defi', protocol: p.protocol };
        }
    }
    const rest = lower.filter(a => !book[a] && /^0x[0-9a-f]{40}$/.test(a));
    if (W.isEvm(chain) && rest.length) {
        const kept = await dbAll(`SELECT address, name FROM crypto_contract_names WHERE chain = ? AND address IN (${rest.map(() => '?').join(', ')})`, [chain, ...rest]);
        for (const r of kept) if (r.name) book[r.address] = { name: r.name, kind: 'contract' };
        const unknown = rest.filter(a => !kept.some(r => r.address === a));
        if (unknown.length) require('../crypto/approvals').contractNames(chain, unknown).catch(() => null);
    }
    return book;
}

async function walletMovements(walletIds, days, direction) {
    const list = (await Promise.all(String(walletIds ?? '').split(',').map(id => W.getWallet(Number(id))))).filter(Boolean);
    if (!list.length) return null;
    const { priceUsd } = require('../crypto/prices');
    const period = Math.min(3650, Math.max(1, Number(days) || 30));
    const movements = [];
    const summary = { days: period, inUsd: 0, outUsd: 0, count: 0 };
    for (const w of list) {
        const symbol = W.CHAINS[w.chain]?.symbol;
        const coinPrice = await priceUsd(symbol).catch(() => null);
        const rows = await W.movements(w.id, { days: period, direction: direction || null });
        const book = await addressBook(w.chain, rows.map(m => m.counterparty));
        for (const m of rows) {
            const who = m.counterparty ? book[String(m.counterparty).toLowerCase()] : null;
            const hash = String(m.hash).split(':')[0];
            movements.push({
                ...m, spam: Boolean(m.spam), chain: w.chain, chainName: W.CHAINS[w.chain]?.name ?? w.chain, symbol,
                url: W.txUrl(w.chain, hash), txHash: hash, counterpartyUrl: m.counterparty ? W.addressUrl(w.chain, m.counterparty) : null,
                counterpartyName: who?.name ?? null, counterpartyKind: who?.kind ?? null, protocol: who?.protocol ?? null,
                tokenIcon: m.token ? `/api/crypto/icon?chain=${w.chain}&token=${encodeURIComponent(m.token)}` : `/api/crypto/icon?coin=${encodeURIComponent(m.asset)}`,
                tokenUrl: m.token ? W.tokenUrl(w.chain, m.token) : null, feeUsd: m.fee && coinPrice != null ? m.fee * coinPrice : null
            });
        }
        const s = await W.summary(w.id, period);
        summary.inUsd += s.inUsd;
        summary.outUsd += s.outUsd;
        summary.count += s.count;
    }
    const w = list[0];
    return {
        wallet: { id: w.id, name: W.label(w), chain: w.chain, address: w.address, chains: list.map(x => x.chain) },
        summary, movements: movements.sort((a, b) => b.at - a.at || b.id - a.id)
    };
}

const WALLET = {
    async add(body) {
        const r = await W.addWallet({ chain: body.chain || null, address: body.address, name: body.name });
        if (!r.ok) throw new CryptoError(r.error);
        // each chain it was added on: its first read (only records)
        let added = 0;
        const errors = [];
        for (const w of r.wallets) {
            const read = await W.checkWallet(w, { notify: false });
            added += read.added;
            if (!read.ok) errors.push(`${W.CHAINS[w.chain].name}: ${read.error}`);
        }
        return {
            ok: true, id: r.wallet.id, read: !errors.length, added, error: errors.join('; ') || undefined,
            chains: r.wallets.map(w => W.CHAINS[w.chain].name), unknown: r.unknown.map(u => W.CHAINS[u.chain].name), unused: r.unused
        };
    },
    // a token marked (or unmarked) as spam, for all the wallets of its chain
    async spam(body) {
        const r = await W.markSpam(String(body.chain ?? ''), String(body.token ?? ''), body.spam !== false);
        if (!r.ok) throw new CryptoError(r.error);
        return { ok: true };
    },
    async edit(body) {
        const r = await W.editWallet(Number(body.id), { name: body.name, alert: body.alert, minUsd: body.minUsd, recipients: body.recipients, defi: body.defi });
        if (!r.ok) throw new CryptoError(r.error);
        // asked in the form: also on every other EVM chain the address is used on (with the settings just saved)
        return body.everyEvm ? WALLET.evm({ id: body.id }) : { ok: true };
    },
    // every EVM address watched, on every other chain it is used on
    async evmAll() {
        const r = await W.watchAllEveryEvm();
        if (!r.ok) throw new CryptoError(r.error);
        const where = (w, chain) => `${W.label(w)} · ${W.CHAINS[chain].name}`;
        return { ok: true, addresses: r.addresses, chains: r.wallets.map(w => where(w, w.chain)), unknown: r.unknown.map(u => where(u.wallet, u.chain)), error: r.error };
    },
    // an EVM wallet on every other chain its address is used on
    async evm(body) {
        const r = await W.watchEveryEvm(Number(body.id));
        if (!r.ok) throw new CryptoError(r.error);
        return { ok: true, chains: r.wallets.map(w => W.CHAINS[w.chain].name), unknown: r.unknown.map(u => W.CHAINS[u.chain].name) };
    },
    async delete(body) {
        return { ok: await W.removeWallet(Number(body.id)) };
    },
    // the histories of the summary read again (in the background: its progress by rereadStatus)
    async rehistory(body) {
        const wallets = (await W.listWallets()).map(w => ({ id: w.id, chain: w.chain, address: w.address, name: W.label(w), symbol: W.CHAINS[w.chain]?.symbol ?? null, balance: w.balance, historyDone: w.history_done }));
        return { ok: true, ...(await require('../crypto/portfolio').rereadHistories(wallets, body.days)) };
    },
    async rehistoryCancel() {
        return { ok: true, ...require('../crypto/portfolio').cancelReread() };
    },
    // the wallet of an address on every chain
    async deleteAddress(body) {
        return { ok: await W.removeAddress(Number(body.id)) };
    },
    // the approvals of some wallets (ids) now, and the names of their contracts
    async approvals(body) {
        const A = require('../crypto/approvals');
        const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [Number(body.id)];
        const list = (await Promise.all(ids.map(id => W.getWallet(id)))).filter(Boolean);
        const errors = [];
        let count = 0;
        for (const w of list) {
            const r = await A.refreshApprovals(w, { notify: false });
            count += r.count;
            if (!r.ok) errors.push(`${W.CHAINS[w.chain]?.name ?? w.chain}: ${r.error}`);
        }
        await A.nameSpenders(list);
        return { ok: true, count, errors };
    },
    // all of them, one (id) or some (ids: an address on its chains)
    async check(body) {
        const ids = Array.isArray(body.ids) ? body.ids.map(Number) : body.id ? [Number(body.id)] : null;
        const list = ids ? (await Promise.all(ids.map(id => W.getWallet(id)))).filter(Boolean) : await W.listWallets();
        let added = 0;
        const errors = [];
        for (const w of list) {
            // asked by hand: a full read (the tokens by Blockscout too), not only what tells a change
            const r = await W.checkWallet(w, { full: true });
            added += r.added;
            if (!r.ok) errors.push(`${W.label(w)}: ${r.error}`);
        }
        // all of them: also the EVM chains each address started to be used on
        const found = ids ? [] : await W.searchEvmChains({ force: true });
        return { ok: true, added, errors, found: found.map(w => `${W.label(w)} · ${W.CHAINS[w.chain].name}`) };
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

/*
 * The report (Crypto > Report of the web), all together:
 *   net worth   the wallets (their coins and tokens with a price, src/crypto/portfolio.js) + the DeFi registrations
 *               (what is supplied or in the pools, with the fees to collect) − their debts
 *   platforms   each wallet and each registration, with its share of the net worth
 *   exposure    by asset, what is held minus what is owed; a wrapped coin is its coin (WETH is ETH, cbBTC and WBTC are
 *               BTC, WHYPE is HYPE) and the stablecoins are together as USD
 *   leverage    the debts / the net worth, and the lowest health factor
 *   history     the wallets exact from the chain; the DeFi by the value of each day kept since it was first read
 *               (defi_daily): a day where a registration has no value is not drawn (never a guess)
 * A registration without a value (not read, an error, a token without a price) is out of the totals and said so.
 */
const SAME_AS = { WETH: 'ETH', STETH: 'ETH', WBTC: 'BTC', CBBTC: 'BTC', TBTC: 'BTC', BTCB: 'BTC', WHYPE: 'HYPE', WSOL: 'SOL', WPOL: 'POL', WMATIC: 'POL', MATIC: 'POL' };
function assetOf(symbol) {
    const s = String(symbol ?? '').toUpperCase();
    const { STABLE } = require('../crypto/prices');
    if (STABLE.has(s) || /^USD/.test(s) || ['DAI', 'GHO', 'FRAX', 'LUSD', 'PYUSD', 'FDUSD', 'RLUSD'].includes(s)) return 'USD';
    return SAME_AS[s] ?? s;
}

const sumOf = (list, key) => list.reduce((n, x) => n + (Number.isFinite(x[key]) ? x[key] : 0), 0);

function defiOf(p) {
    const s = parse(p.last_status, null);
    const P = PROTOCOLS[p.protocol];
    const base = { id: p.id, protocol: p.protocol, protocolName: P?.name ?? p.protocol, chain: P?.chain ?? null, kind: P?.kind ?? 'liquidity', name: p.name, readAt: p.last_read_at };
    if (!s || s.error) return { ...base, error: s?.error ?? 'unread', value: null, debt: null, fees: null, net: null, assets: [] };
    const parts = s.parts ?? [];
    if (s.kind === 'lending') {
        const assets = [
            ...parts.flatMap(x => (x.supplied ?? []).map(f => ({ symbol: f.symbol, qty: f.qty, usd: f.usd }))),
            ...parts.flatMap(x => (x.owed ?? []).map(d => ({ symbol: d.symbol, qty: d.qty == null ? null : -d.qty, usd: d.usd == null ? null : -d.usd })))
        ];
        const ok = Number.isFinite(s.suppliedUsd) && Number.isFinite(s.borrowedUsd);
        const n = (v) => (Number.isFinite(v) ? v : null);
        return {
            ...base, value: ok ? s.suppliedUsd : null, debt: ok ? s.borrowedUsd : null, fees: 0, net: ok ? s.suppliedUsd - s.borrowedUsd : null, hf: Number.isFinite(s.hf) ? s.hf : null, assets,
            interest: n(s.yieldUsd) == null && n(s.costUsd) == null ? null : {
                yieldUsd: n(s.yieldUsd) ?? 0, costUsd: n(s.costUsd) ?? 0, interestUsd: n(s.interestUsd) ?? 0, supplyApy: n(s.supplyApy), borrowApy: n(s.borrowApy),
                netApy: n(s.netApy), carry: n(s.carry), rewardsUsd: n(s.rewardsUsd) ?? 0, partial: Boolean(s.partial)
            }
        };
    }
    if (!parts.length) return { ...base, value: 0, debt: 0, fees: 0, net: 0, assets: [], positions: 0 };
    const fees = Number.isFinite(s.feesUsd) ? s.feesUsd : null;
    const value = Number.isFinite(s.valueUsd) ? s.valueUsd : null;
    return {
        ...base, value, debt: 0, fees, net: value == null ? null : value + (fees ?? 0), inRange: s.inRange ?? null, outOfRange: s.outOfRange ?? 0, positions: parts.length,
        assets: parts.flatMap(x => [...(x.amounts ?? []), ...(x.fees ?? [])]).filter(a => Number(a.qty) !== 0)
    };
}

/*
 * The interest of the loans: now, by registration and in all (by year, at the rates of the last read); and the
 * history, each day kept (defi_daily), with the interest of the period: the sum of each day's (by year / 365), an
 * estimate (the rates change within a day, and a day without a read is not in it: said by the days counted).
 */
async function interestReport(defi, positions, days) {
    const lending = defi.filter(d => d.interest);
    const now = lending.map(d => ({ id: d.id, name: d.name, protocol: d.protocolName, value: d.value, debt: d.debt, net: d.net, ...d.interest }));
    const total = (key) => now.reduce((n, x) => n + (x[key] ?? 0), 0);
    const yieldUsd = total('yieldUsd');
    const costUsd = total('costUsd');
    const equity = now.reduce((n, x) => n + (x.net ?? 0), 0);
    const supplied = now.reduce((n, x) => n + (x.supplyApy != null ? x.value ?? 0 : 0), 0);
    const debt = now.reduce((n, x) => n + (x.borrowApy != null ? x.debt ?? 0 : 0), 0);
    const ids = positions.filter(p => PROTOCOLS[p.protocol]?.kind === 'lending').map(p => p.id);
    const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const rows = ids.length
        ? await dbAll(`SELECT day, SUM(value_usd) AS value, SUM(debt_usd) AS debt, SUM(net_usd) AS net, SUM(yield_usd) AS yield, SUM(cost_usd) AS cost, COUNT(*) AS n
            FROM defi_daily WHERE day >= ? AND (yield_usd IS NOT NULL OR cost_usd IS NOT NULL) AND position_id IN (${ids.map(() => '?').join(', ')}) GROUP BY day ORDER BY day`, [since, ...ids])
        : [];
    const history = rows.map(r => ({
        day: r.day, positions: r.n, complete: r.n === ids.length, yieldUsd: r.yield ?? 0, costUsd: r.cost ?? 0, interestUsd: (r.yield ?? 0) - (r.cost ?? 0),
        supplyApy: r.value > 0 ? (r.yield ?? 0) / r.value : null, borrowApy: r.debt > 0 ? (r.cost ?? 0) / r.debt : null, netApy: r.net > 0 ? ((r.yield ?? 0) - (r.cost ?? 0)) / r.net : null
    }));
    return {
        positions: now, yieldUsd, costUsd, interestUsd: yieldUsd - costUsd, rewardsUsd: total('rewardsUsd'),
        supplyApy: supplied > 0 ? yieldUsd / supplied : null, borrowApy: debt > 0 ? costUsd / debt : null, netApy: equity > 0 ? (yieldUsd - costUsd) / equity : null,
        partial: now.some(x => x.partial), history,
        period: history.length ? { days: history.length, from: history[0].day, yieldUsd: history.reduce((n, h) => n + h.yieldUsd / 365, 0), costUsd: history.reduce((n, h) => n + h.costUsd / 365, 0) } : null
    };
}

async function cryptoReport(days) {
    const pf = await walletsPortfolio(days);
    const positions = await dbAll('SELECT * FROM defi_positions ORDER BY id');
    const defi = positions.map(defiOf);
    const known = defi.filter(d => d.net != null);
    const defiAssets = sumOf(known, 'value') + sumOf(known, 'fees');
    const defiDebt = sumOf(known, 'debt');
    const netWorth = pf.total + defiAssets - defiDebt;
    const hfs = defi.map(d => d.hf).filter(Number.isFinite);

    const platforms = [
        ...pf.byWallet.map(w => ({ kind: 'wallet', id: w.id, name: w.name, chain: w.chain, value: w.usd, debt: 0, fees: 0, net: w.usd, tokens: w.tokensUsd })),
        ...defi.map(d => ({ kind: 'defi', id: d.id, name: d.name, protocol: d.protocolName, chain: d.chain, value: d.value, debt: d.debt, fees: d.fees, net: d.net, hf: d.hf ?? null,
            inRange: d.inRange ?? null, outOfRange: d.outOfRange ?? 0, error: d.error ?? null, readAt: d.readAt }))
    ].map(x => ({ ...x, share: netWorth > 0 && x.net != null ? x.net / netWorth : null }));

    // the exposure: the assets of the wallets and of the DeFi (what is owed negative)
    const exposure = new Map();
    const add = (symbol, qty, usd) => {
        const key = assetOf(symbol);
        const e = exposure.get(key) ?? { asset: key, symbols: new Set(), long: 0, short: 0, qty: 0, unpriced: false };
        e.symbols.add(String(symbol));
        if (usd == null || !Number.isFinite(usd)) e.unpriced = true;
        else if (usd >= 0) e.long += usd; else e.short -= usd;
        if (Number.isFinite(qty)) e.qty += key === 'USD' && Number.isFinite(usd) ? usd : qty;
        exposure.set(key, e);
    };
    for (const a of pf.assets) add(a.symbol, a.amount, a.usd);
    for (const d of known) for (const a of d.assets) add(a.symbol, a.qty, a.usd);
    const list = [...exposure.values()].map(e => ({ ...e, symbols: [...e.symbols], net: e.long - e.short, share: netWorth > 0 ? (e.long - e.short) / netWorth : null }))
        .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    // what the exposure does not explain (a registration read before the bot kept its tokens): said, not hidden
    const gap = netWorth - list.reduce((n, e) => n + e.net, 0);

    // the history: the wallets (exact) and the DeFi of each day, when every registration has the value of that day
    const first = pf.series[0]?.at ?? Date.now();
    const daily = positions.length
        ? await dbAll(`SELECT position_id, day, net_usd FROM defi_daily WHERE day >= ? AND position_id IN (${positions.map(() => '?').join(', ')})`,
            [new Date(first - 86_400_000).toISOString().slice(0, 10), ...positions.map(p => p.id)])
        : [];
    const byDay = new Map();
    for (const r of daily) {
        if (!byDay.has(r.day)) byDay.set(r.day, new Map());
        byDay.get(r.day).set(r.position_id, r.net_usd);
    }
    const protocols = [...new Set(defi.map(d => d.protocolName))];
    const last = pf.series.length - 1;
    const series = pf.series.map((p, i) => {
        // the end of a day (the start of the next one); the last point is now
        let layers = null;
        if (i === last) {
            if (known.length === defi.length) layers = Object.fromEntries(protocols.map(name => [name, sumOf(defi.filter(d => d.protocolName === name), 'net')]));
        } else {
            const values = byDay.get(new Date(p.at - 86_400_000).toISOString().slice(0, 10));
            if (values && positions.every(x => Number.isFinite(values.get(x.id)))) {
                layers = Object.fromEntries(protocols.map(name => [name, defi.filter(d => d.protocolName === name).reduce((n, d) => n + values.get(d.id), 0)]));
            }
        }
        const defiUsd = layers ? Object.values(layers).reduce((n, v) => n + v, 0) : (positions.length ? null : 0);
        return { at: p.at, wallets: p.usd, defi: defiUsd, layers, total: defiUsd == null ? null : p.usd + defiUsd };
    });

    return {
        interest: await interestReport(defi, positions, pf.days),
        days: pf.days, periods: pf.periods, at: pf.at,
        netWorth, gross: pf.total + defiAssets, walletsUsd: pf.total, defiAssets, defiDebt, defiNet: defiAssets - defiDebt,
        leverage: netWorth > 0 ? defiDebt / netWorth : null, worstHf: hfs.length ? Math.min(...hfs) : null,
        platforms, exposure: list, gap: Math.abs(gap) >= 1 ? gap : 0,
        missing: defi.filter(d => d.net == null).map(d => ({ name: d.name, protocol: d.protocolName, error: d.error ?? 'noValue' })),
        series, protocols, defiSince: series.find(x => x.defi != null && positions.length)?.at ?? null,
        walletsChange: pf.changePeriod, outOfPeriod: pf.outOfPeriod.length, tokens: pf.tokens
    };
}

module.exports = { DEFI_OPS: Object.keys(DEFI), WALLET_OPS: Object.keys(WALLET), cryptoReport, defiList, manageCrypto, walletApprovals, walletMovements, walletsList, walletsPortfolio };

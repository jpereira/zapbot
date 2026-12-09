/*
 * /wallet: the watched wallets from WhatsApp (src/crypto/wallets.js): the list with the balances, add, the history of a
 * wallet, the alert (on/off, the least in US$), rename, read now and remove. The web has the same in Crypto → Wallets.
 */

const W = require('../crypto/wallets');
const { t } = require('../i18n');
const { fmtWhen } = require('../util/when');
const { regexDangerous } = require('../util/safeRegex');

// "#2", "2" or "all" → the wallets it names (null: none matched)
/*
 * The wallets a text names: all; the # of /wallet (1, #1); a /regex/ (flags i by default) or a name with * and ? (L1.*,
 * L1*: every one starting with L1) against the name (or the address); otherwise the name, case ignored (whole, or
 * else the ones that start with it). null: none.
 */
function matcher(text) {
    const s = String(text ?? '').trim();
    const re = s.match(/^\/(.+)\/([a-z]*)$/i);
    if (re) {
        if (regexDangerous(re[1])) return null;
        try { const r = new RegExp(re[1], re[2].replace(/[gy]/g, '') || 'i'); return (name) => r.test(name); } catch { return null; }
    }
    if (/[*?]/.test(s)) {
        // L1.* is a prefix as typed (the dot of a regex habit), the same as L1*
        const glob = s.replace(/\.\*/g, '*').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
        const r = new RegExp(`^${glob}$`, 'i');
        return (name) => r.test(name);
    }
    return null;
}

async function pick(text) {
    const all = await W.listWallets();
    const s = String(text ?? '').trim();
    if (!s) return null;
    if (/^all$/i.test(s)) return all;
    if (/^#?\d+$/.test(s)) { const w = all[Number(s.replace('#', '')) - 1]; return w ? [w] : null; }
    const test = matcher(s);
    if (test) { const found = all.filter(w => test(W.label(w)) || test(w.address)); return found.length ? found : null; }
    const low = s.toLowerCase();
    const exact = all.filter(w => (w.name ?? '').toLowerCase() === low || w.address.toLowerCase() === low);
    if (exact.length) return exact;
    const start = all.filter(w => (w.name ?? '').toLowerCase().startsWith(low));
    return start.length ? start : null;
}

// all of them, or the ones a text names (/wallet 1, /wallet /L1.*Pools/, /wallet L1*), each with its # of the list
async function list(msg, which = '') {
    const wallets = await W.listWallets();
    if (!wallets.length) return msg.reply(t('wallet.empty'));
    const chosen = which ? await pick(which) : wallets;
    if (!chosen) return msg.reply(t('wallet.noMatch', { which }));
    const lines = [];
    for (const [i, w] of wallets.entries()) {
        if (!chosen.some(c => c.id === w.id)) continue;
        const s = await W.summary(w.id, 30);
        const chain = W.CHAINS[w.chain];
        const balance = w.balance == null ? t('wallet.notRead') : `${W.fmtAmount(w.balance)} ${chain.symbol}${w.balance_usd != null ? ` (${W.fmtUsd(w.balance_usd)})` : ''}`;
        lines.push(t('wallet.line', {
            n: i + 1, icon: chain.icon, name: W.label(w), chain: chain.name, address: W.short(w.address), balance,
            in: W.fmtUsd(s.inUsd) || '$0.00', out: W.fmtUsd(s.outUsd) || '$0.00', count: s.count,
            alert: (w.alert ? (w.min_usd ? t('wallet.alertMin', { min: W.fmtUsd(w.min_usd) }) : '🔔') : '🔕') + (W.isEvmOrSol(w.chain) ? ` · ${w.defi ? '🔗 DeFi' : t('wallet.noDefi')}` : ''),
            last: s.last ? `${s.last.direction === 'in' ? '🟢' : s.last.direction === 'out' ? '🔴' : '⚪'} ${W.fmtAmount(s.last.amount)} ${s.last.asset} · ${fmtWhen(s.last.at)}` : '—',
            error: w.last_error ? `\n   ⚠️ ${w.last_error}` : ''
        }));
    }
    return msg.reply(`${t('wallet.title')}\n\n${lines.join('\n\n')}\n\n${t('wallet.hint')}`);
}

async function history(msg, words) {
    const [which, daysText] = words;
    const [w] = (await pick(which ?? '')) ?? [];
    if (!w) return msg.reply(t('wallet.which'));
    const days = Math.min(3650, Math.max(1, Number(daysText) || 7));
    const rows = await W.movements(w.id, { days, limit: 40 });
    const s = await W.summary(w.id, days);
    if (!rows.length) return msg.reply(t('wallet.noMovements', { name: W.label(w), days }));
    const lines = rows.map(m => `${m.direction === 'in' ? '🟢 +' : m.direction === 'out' ? '🔴 -' : '⚪ '}${W.fmtAmount(m.amount)} ${m.asset}` +
        `${m.amount_usd != null ? ` (${W.fmtUsd(m.amount_usd)})` : ''} · ${m.direction === 'in' ? t('wallet.from') : t('wallet.to')} ${W.short(m.counterparty)} · ${fmtWhen(m.at)}` +
        `${m.status === 'pending' ? ' ⏳' : m.status === 'failed' ? ' ❌' : ''}`);
    return msg.reply(`${t('wallet.historyTitle', { name: W.label(w), days })}\n\n${lines.join('\n')}\n\n` +
        t('wallet.totals', { in: W.fmtUsd(s.inUsd) || '$0.00', out: W.fmtUsd(s.outUsd) || '$0.00', count: s.count }) + `\n${W.addressUrl(w.chain, w.address)}`);
}

async function cmdWallet({ msg, opts }) {
    const o = opts.opt;
    const words = opts.argv.map(String);
    if (o.add) {
        const chain = W.chainOf(words[0]) ? words.shift() : null;
        const [address, ...name] = words;
        const r = await W.addWallet({ chain, address, name: name.join(' ') });
        if (!r.ok) return msg.reply(r.error);
        // one line for each chain it was added on (an 0x address: every EVM chain it is used on)
        const lines = [];
        for (const added of r.wallets) {
            const read = await W.checkWallet(added, { notify: false });
            const w = await W.getWallet(added.id);
            const chainInfo = W.CHAINS[w.chain];
            lines.push(t(read.ok ? 'wallet.added' : 'wallet.addedNotRead', {
                name: W.label(w), chain: chainInfo.name, balance: w.balance == null ? '?' : `${W.fmtAmount(w.balance)} ${chainInfo.symbol}`,
                usd: w.balance_usd != null ? ` (${W.fmtUsd(w.balance_usd)})` : '', count: read.added, error: read.error ?? ''
            }));
        }
        if (r.unused) lines.push(t('wallet.evmUnused'));
        if (r.unknown.length) lines.push(t('wallet.evmUnknown', { chains: r.unknown.map(u => W.CHAINS[u.chain].name).join(', ') }));
        return msg.reply(lines.join('\n'));
    }
    if (o.rm) {
        const ws = await pick(words[0] ?? '');
        if (!ws) return msg.reply(t('wallet.which'));
        for (const w of ws) await W.removeWallet(w.id);
        return msg.reply(t('wallet.removed', { names: ws.map(W.label).join(', ') }));
    }
    if (o.history) return history(msg, words);
    if (o.alert) {
        const ws = await pick(words[0] ?? '');
        const on = /^(on|sim|yes|1)$/i.test(words[1] ?? 'on');
        if (!ws) return msg.reply(t('wallet.which'));
        for (const w of ws) await W.editWallet(w.id, { alert: on });
        return msg.reply(t(on ? 'wallet.alertOn' : 'wallet.alertOff', { names: ws.map(W.label).join(', ') }));
    }
    // -defi <#|all> <on|off>: in /defi or not
    if (o.defi) {
        const ws = await pick(words[0] ?? '');
        const value = words[1] ?? 'on';
        if (!ws || !/^(on|off)$/i.test(value)) return msg.reply(t('wallet.defiUsage'));
        const yes = /^on$/i.test(value);
        for (const w of ws) await W.editWallet(w.id, { defi: yes });
        return msg.reply(t(yes ? 'wallet.defiOn' : 'wallet.defiOff', { names: ws.map(W.label).join(', ') }));
    }
    if (o.min) {
        const ws = await pick(words[0] ?? '');
        const min = Number(String(words[1] ?? '').replace(',', '.'));
        if (!ws || !(min >= 0)) return msg.reply(t('wallet.minUsage'));
        for (const w of ws) await W.editWallet(w.id, { minUsd: min });
        return msg.reply(t('wallet.minSet', { names: ws.map(W.label).join(', '), min: W.fmtUsd(min) }));
    }
    if (o.name) {
        const [w] = (await pick(words[0] ?? '')) ?? [];
        if (!w) return msg.reply(t('wallet.which'));
        const r = await W.editWallet(w.id, { name: words.slice(1).join(' ') });
        return msg.reply(t('wallet.renamed', { name: W.label(r.wallet) }));
    }
    if (o.check) {
        const ws = words[0] ? await pick(words[0]) : await W.listWallets();
        if (!ws?.length) return msg.reply(words[0] ? t('wallet.which') : t('wallet.empty'));
        let added = 0;
        const errors = [];
        for (const w of ws) {
            const r = await W.checkWallet(w, { full: true });
            added += r.added;
            if (!r.ok) errors.push(`${W.label(w)}: ${r.error}`);
        }
        // all of them: also the EVM chains each address started to be used on
        const found = words[0] ? [] : await W.searchEvmChains({ force: true });
        return msg.reply(t('wallet.checked', { n: ws.length, added }) +
            (found.length ? `\n${t('wallet.evmFound', { list: found.map(w => `${W.label(w)} · ${W.CHAINS[w.chain].name}`).join(', ') })}` : '') +
            (errors.length ? `\n⚠️ ${errors.join('\n⚠️ ')}` : ''));
    }
    return list(msg, words.join(' '));
}

module.exports = { cmdWallet, pick };

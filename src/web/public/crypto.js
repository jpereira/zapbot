/*
 * Crypto: DeFi (the /defi registrations: the status of each one and its alerts) and Wallets (the /wallet wallets and
 * their movements). A classic script after app.js and flows.js, in the same global scope: every top-level name here
 * starts with crypto/CRYPTO (a test checks that no name repeats among them).
 */

/* exported showCrypto */

const CRYPTO_TEXT = {
    en: {
        mask: 'Hide values', unmask: 'Show values', maskHint: 'Hides amounts, balances, values and addresses (to share the screen); HF, LTV, oracle and liquidation prices, the range and the fees stay',
        title: 'Crypto', subtitle: 'DeFi positions with their alerts, and the wallets watched with what comes in and goes out. /defi and /wallet in WhatsApp.',
        tabs: { defi: 'DeFi', wallets: 'Wallets' },
        addPosition: 'Add a position', readAll: 'Read all now', reading: 'Reading…', protocol: 'Protocol', wallet: 'Wallet (0x… or Aptos)', address: 'Position address (Orca)',
        nft: 'Position NFT (optional)', pool: 'Pool (optional)', name: 'Name (optional)', noPositions: 'No DeFi registration yet. ＋ Add a position (Orca, Project X, Liquidswap, Morpho, Aave) or /defi in WhatsApp.',
        lendingTitle: 'Loans', liquidityTitle: 'Liquidity', lowestHf: 'Lowest HF', owed: 'To repay', owedTotal: 'To repay', value: 'Value', feesShort: 'Fees', inUnit: (u) => `in ${u}`, now: 'now', min: 'min', max: 'max', valueTotal: 'Value', nativeTip: (v, unit, rate) => `${v} (Morpho's oracle, in ${unit}; 1 ${unit} = ${rate})`, joint: (d) => `liquidation: all the collaterals falling together ${(d * 100).toFixed(2)}%`,
        jointHint: 'With several collaterals, the liquidation price of each one is when all of them fall by the same % (1 − 1/HF), the debt price unchanged',
        owedHint: 'What closes the loan: the debt with the interest up to the read. The interest keeps running: in the protocol app, repay with "max".', inRangeStat: 'In range', noRange: 'no range (AMM)', hf: 'Health factor', noDebt: 'no debt', oracle: 'oracle', liquidation: 'liquidation', failures: (n) => `⚠️ ${n} network(s) did not answer`, net: 'Net', supplied: 'Supplied', borrowed: 'Borrowed', inRange: '✅ in range', outRange: '🚨 out of range',
        positions: (n) => `${n} position${n === 1 ? '' : 's'}`, outOf: (n) => `${n} out of range`, fees: 'Fees to collect', notRead: 'Not read yet: ↻ reads it now.', readAt: 'read',
        alertOn: '🔔 alert on', alertOff: '🔕 alert off', toggleAlert: 'Click to turn the alert on or off', hfBelow: (v) => `❤️ HF below ${v}`, range: '📏 the range', feesOver: (v) => `💸 fees ≥ $${v}`, to: 'to',
        refresh: 'Read now', edit: 'Edit', remove: 'Delete', removeText: (d) => `The registration ${d} is deleted (its alerts too).`,
        editTitle: (d) => `Alerts · ${d}`, alert: '🔔 Alerts on (the range of a liquidity position, and the ones below)', alertHf: 'Notify when the health factor is below (1–10, empty: none)',
        alertFees: 'Notify when the fees to collect pass US$ (empty: none)', recipients: 'Notify', saved: 'Saved.',
        addWallet: 'Add a wallet', checkAll: 'Read all now', chain: 'Chain', walletAddress: 'Address', noWallets: 'No wallet watched yet. ＋ Add a wallet (Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon, Solana) or /wallet -add in WhatsApp.',
        cols: { n: '#', chain: 'chain', name: 'name', address: 'address', balance: 'balance', usd: 'US$', in: 'in (30 d)', out: 'out (30 d)', count: 'movements', last: 'last', alert: 'alert', actions: '' },
        history: 'Movements', check: 'Read now', minUsd: 'Only notify from US$ (0: every movement)', walletAlert: '🔔 Notify each new movement', added: (n) => `Watched: ${n} past movements recorded.`,
        addedFail: (e) => `Added, but the first read failed (${e}): it is tried again every wallets.intervalMin minutes.`, checked: (n) => `${n} new movement(s).`,
        removeWallet: (d) => `The wallet ${d} stops being watched, and its movements are deleted.`,
        days: (n) => `${n} days`, all: 'All', ins: 'In', outs: 'Out', totalIn: 'In', totalOut: 'Out', moves: 'Movements', none: 'No movement in the period.',
        mcols: { at: 'when', direction: 'kind', amount: 'amount', usd: 'US$', other: 'from / to', fee: 'fee', status: 'status', tx: '' },
        dirs: { in: '🟢 In', out: '🔴 Out', self: '⚪ To itself' }, statuses: { confirmed: '✅', pending: '⏳ pending', failed: '❌ failed' }, close: 'Close', error: 'error',
        pf: { title: 'Summary', total: 'Total', h24: '24 h', period: (p) => `in ${p}`, high: 'High', low: 'Low', walletsCount: (n) => `${n} wallet${n === 1 ? '' : 's'}`, periods: { 7: '7 d', 30: '30 d', 90: '90 d', 365: '1 y', 1095: '3 y' },
            cols: { asset: 'asset', wallets: 'wallets', amount: 'amount', price: 'price', h24: '24 h', period: 'period', value: 'value', share: 'share' },
            estimated: 'Estimated: each wallet\'s balance taken back through its movements, valued at the daily close (Binance). The daily readings replace the estimate from now on.',
            masked: 'Values hidden: 👁️ Show values at the top.', loading: 'Reading the history…', none: 'No balance read yet.', listTitle: 'Wallets', chartLabel: 'Total value in the period' }
    },
    pt: {
        mask: 'Ocultar valores', unmask: 'Mostrar valores', maskHint: 'Esconde quantidades, saldos, valores e endereços (para compartilhar a tela); HF, LTV, preços do oráculo e de liquidação, a faixa e as taxas ficam',
        title: 'Cripto', subtitle: 'As posições DeFi com os alertas, e as carteiras acompanhadas com o que entra e sai. /defi e /wallet no WhatsApp.',
        tabs: { defi: 'DeFi', wallets: 'Carteiras' },
        addPosition: 'Adicionar uma posição', readAll: 'Ler todas agora', reading: 'Lendo…', protocol: 'Protocolo', wallet: 'Carteira (0x… ou Aptos)', address: 'Endereço da posição (Orca)',
        nft: 'NFT da posição (opcional)', pool: 'Pool (opcional)', name: 'Nome (opcional)', noPositions: 'Nenhum cadastro DeFi ainda. ＋ Adicionar uma posição (Orca, Project X, Liquidswap, Morpho, Aave) ou /defi no WhatsApp.',
        lendingTitle: 'Empréstimos', liquidityTitle: 'Liquidez', lowestHf: 'Menor HF', owed: 'Para quitar', owedTotal: 'Para quitar', value: 'Valor', feesShort: 'Taxas', inUnit: (u) => `em ${u}`, now: 'atual', min: 'mín', max: 'máx', valueTotal: 'Valor', nativeTip: (v, unit, rate) => `${v} (oráculo do Morpho, em ${unit}; 1 ${unit} = ${rate})`, joint: (d) => `liquidação: todos os colaterais caindo juntos ${(d * 100).toFixed(2)}%`,
        jointHint: 'Com vários colaterais, o preço de liquidação de cada um é quando todos caem o mesmo % (1 − 1/HF), com o preço da dívida igual',
        owedHint: 'O que encerra o empréstimo: a dívida com os juros até a leitura. Os juros continuam correndo: no app do protocolo, pague com "max".', inRangeStat: 'Na faixa', noRange: 'sem faixa (AMM)', hf: 'Health factor', noDebt: 'sem dívida', oracle: 'oráculo', liquidation: 'liquidação', failures: (n) => `⚠️ ${n} rede(s) não respondeu(ram)`, net: 'Líquido', supplied: 'Fornecido', borrowed: 'Emprestado', inRange: '✅ na faixa', outRange: '🚨 fora da faixa',
        positions: (n) => `${n} posiç${n === 1 ? 'ão' : 'ões'}`, outOf: (n) => `${n} fora da faixa`, fees: 'Taxas a coletar', notRead: 'Ainda não lido: ↻ lê agora.', readAt: 'lido',
        alertOn: '🔔 alerta ligado', alertOff: '🔕 alerta desligado', toggleAlert: 'Clique para ligar ou desligar o alerta', hfBelow: (v) => `❤️ HF abaixo de ${v}`, range: '📏 a faixa', feesOver: (v) => `💸 taxas ≥ $${v}`, to: 'para',
        refresh: 'Ler agora', edit: 'Editar', remove: 'Apagar', removeText: (d) => `O cadastro ${d} é apagado (os alertas dele também).`,
        editTitle: (d) => `Alertas · ${d}`, alert: '🔔 Alertas ligados (a faixa de uma posição de liquidez, e os de baixo)', alertHf: 'Avisar quando o health factor estiver abaixo de (1–10, vazio: nenhum)',
        alertFees: 'Avisar quando as taxas a coletar passarem de US$ (vazio: nenhum)', recipients: 'Avisar', saved: 'Salvo.',
        addWallet: 'Adicionar uma carteira', checkAll: 'Ler todas agora', chain: 'Rede', walletAddress: 'Endereço', noWallets: 'Nenhuma carteira acompanhada ainda. ＋ Adicionar uma carteira (Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon, Solana) ou /wallet -add no WhatsApp.',
        cols: { n: '#', chain: 'rede', name: 'nome', address: 'endereço', balance: 'saldo', usd: 'US$', in: 'entrou (30 d)', out: 'saiu (30 d)', count: 'movimentos', last: 'último', alert: 'alerta', actions: '' },
        history: 'Movimentos', check: 'Ler agora', minUsd: 'Só avisar a partir de US$ (0: todo movimento)', walletAlert: '🔔 Avisar cada movimento novo', added: (n) => `Acompanhada: ${n} movimentos passados registrados.`,
        addedFail: (e) => `Adicionada, mas a primeira leitura falhou (${e}): tenta de novo a cada wallets.intervalMin minutos.`, checked: (n) => `${n} movimento(s) novo(s).`,
        removeWallet: (d) => `A carteira ${d} deixa de ser acompanhada, e os movimentos dela são apagados.`,
        days: (n) => `${n} dias`, all: 'Todos', ins: 'Entradas', outs: 'Saídas', totalIn: 'Entrou', totalOut: 'Saiu', moves: 'Movimentos', none: 'Nenhum movimento no período.',
        mcols: { at: 'quando', direction: 'tipo', amount: 'quantidade', usd: 'US$', other: 'de / para', fee: 'taxa', status: 'situação', tx: '' },
        dirs: { in: '🟢 Entrada', out: '🔴 Saída', self: '⚪ Para si' }, statuses: { confirmed: '✅', pending: '⏳ pendente', failed: '❌ falhou' }, close: 'Fechar', error: 'erro',
        pf: { title: 'Resumo', total: 'Total', h24: '24 h', period: (p) => `em ${p}`, high: 'Máxima', low: 'Mínima', walletsCount: (n) => `${n} carteira${n === 1 ? '' : 's'}`, periods: { 7: '7 d', 30: '30 d', 90: '90 d', 365: '1 a', 1095: '3 a' },
            cols: { asset: 'ativo', wallets: 'carteiras', amount: 'quantidade', price: 'preço', h24: '24 h', period: 'período', value: 'valor', share: 'fatia' },
            estimated: 'Estimado: o saldo de cada carteira é levado para trás pelos movimentos e valorizado pelo fechamento diário (Binance). As leituras diárias substituem a estimativa daqui para frente.',
            masked: 'Valores ocultos: 👁️ Mostrar valores no topo.', loading: 'Lendo o histórico…', none: 'Nenhum saldo lido ainda.', listTitle: 'Carteiras', chartLabel: 'Valor total no período' }
    }
};

const CT = () => (state.lang === 'pt' ? CRYPTO_TEXT.pt : CRYPTO_TEXT.en);
const cryptoUi = { tab: 'defi', wallet: null, days: 30, direction: '', mask: true, period: 30 };
// Masked (like /defi -mask): amounts, balances, values and addresses become *, keeping the format; the HF, LTV,
// oracle and liquidation prices, the range and the fees to collect stay
const cryptoMask = (text) => (cryptoUi.mask ? String(text).replace(/[0-9]/g, '*') : text);
const cryptoMaskAddress = (a) => (cryptoUi.mask && a ? a.replace(/^(0x)?(.*)$/, (_, p, rest) => (p ?? '') + rest.replace(/[0-9a-zA-Z]/g, '*')) : a);
const cryptoShort = (a) => cryptoMaskAddress(a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '');
// A price in USD ($) or in a token (Morpho: the loan token per collateral token)
const cryptoPrice = (v, unit) => (unit === 'USD' ? cryptoUsdPlain(v)
    : `${Number(v).toLocaleString('en-US', { maximumSignificantDigits: Math.abs(v) >= 1 ? undefined : 6, maximumFractionDigits: 2 })} ${unit}`);
const cryptoUsdPlain = (v) => (v == null ? '—' : `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const cryptoUsd = (v) => cryptoMask(cryptoUsdPlain(v));
// Morpho: the price as its oracle gives it (in the loan token), on hover over the US$
function cryptoNativeTip(o, key) {
    const n = o.native;
    if (!n || n[key] == null) return {};
    return { class: `${key === 'liquidation' ? 'hf-bad ' : ''}crypto-native`, title: CT().nativeTip(cryptoPrice(n[key], n.unit), n.unit, `$${Number(n.rate).toFixed(4)}`) };
}
const cryptoAmount = (n) => cryptoMask((n == null ? '—' : n >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n >= 1 ? String(Number(n.toFixed(4))) : String(Number(Number(n).toPrecision(4)))));
const cryptoDest = (list) => (list ?? []).map(d => d.name || d.email || d.id).join(', ');

async function showCrypto(content) {
    cryptoUi.mask = true;
    await cryptoPage(content);
}

async function cryptoPage(content) {
    const C = CT();
    const body = el('div', { class: 'crypto-body' });
    const tabs = el('div', { class: 'flow-tabs' }, Object.entries(C.tabs).map(([key, label]) =>
        el('button', { class: `btn${cryptoUi.tab === key ? ' on' : ''}`, onclick: () => { cryptoUi.tab = key; cryptoPage(content); } }, label)));
    content.replaceChildren(el('div', { class: 'page crypto-page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🪙 ${C.title}`), el('div', { class: 'toolbar-inline' },
            el('button', { class: `btn${cryptoUi.mask ? ' on' : ''}`, title: C.maskHint, onclick: () => { cryptoUi.mask = !cryptoUi.mask; cryptoPage(content); } },
                cryptoUi.mask ? `👁️ ${C.unmask}` : `🙈 ${C.mask}`),
            el('button', { class: 'btn', onclick: () => cryptoPage(content) }, `↻ ${T.refresh}`))),
        el('p', { class: 'muted' }, C.subtitle), tabs, body));
    if (cryptoUi.tab === 'wallets') await cryptoWallets(body, () => cryptoPage(content));
    else await cryptoDefi(body, () => cryptoPage(content));
}

/* DeFi */

function cryptoHfClass(hf) {
    if (hf == null) return '';
    return hf >= 2 ? 'hf-ok' : hf >= 1.3 ? 'hf-warn' : 'hf-bad';
}

function cryptoStatus(p) {
    const C = CT();
    const s = p.status;
    if (!s) return el('div', { class: 'muted' }, C.notRead);
    if (s.error) return el('div', { class: 'warning' }, `⚠️ ${s.error}`);
    if (p.kind === 'lending') {
        // Aave and Morpho alike: the totals, then each part (an Aave network, a Morpho market) with its risk
        const hf = s.hf;
        const supplied = s.suppliedUsd ?? s.providedUsd;   // providedUsd: a status saved before the parts
        // A part: the name on its own line, HF / LTV / net as chips, the debt to repay, and the prices as a table
        const prices = (x) => ((x.prices ?? []).length ? el('table', { class: 'crypto-prices' },
            el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, C.oracle), el('th', {}, C.liquidation))),
            el('tbody', {}, x.prices.map(o => el('tr', {},
                el('td', {}, o.symbol),
                el('td', cryptoNativeTip(o, 'price'), cryptoPrice(o.price, o.unit)),
                el('td', { class: 'hf-bad', ...cryptoNativeTip(o, 'liquidation') }, o.liquidation != null ? cryptoPrice(o.liquidation, o.unit) : '—'))))) : null);
        const part = (x) => el('div', { class: 'crypto-part' },
            el('div', { class: 'crypto-part-name' }, x.name),
            el('div', { class: 'crypto-minis' },
                cryptoMini('HF', x.hf == null ? '∞' : Number(x.hf).toFixed(2), cryptoHfClass(x.hf)),
                x.ltv != null ? cryptoMini('LTV', `${(x.ltv * 100).toFixed(2)}%`) : null,
                cryptoMini(C.net, cryptoUsd(x.netUsd))),
            ...(x.owed ?? []).map(o => el('div', { class: 'crypto-owed', title: C.owedHint },
                `${C.owed}: `, el('strong', {}, `${cryptoAmount(o.qty)} ${o.symbol}`), o.usd != null ? ` (${cryptoUsd(o.usd)})` : '')),
            prices(x),
            x.jointDrop != null && (x.prices ?? []).some(o => o.liquidation != null) ? el('div', { class: 'muted crypto-joint', title: C.jointHint }, C.joint(x.jointDrop)) : null);
        return el('div', { class: 'crypto-status' },
            el('div', { class: `crypto-hf ${cryptoHfClass(hf)}` }, el('span', { class: 'muted' }, C.hf), el('strong', {}, hf == null ? C.noDebt : Number(hf).toFixed(2))),
            s.netUsd != null ? el('div', {}, `${C.net}: ${cryptoUsd(s.netUsd)}`) : null,
            supplied != null ? el('div', {}, `${C.supplied}: ${cryptoUsd(supplied)} · ${C.borrowed}: ${cryptoUsd(s.borrowedUsd)}`) : null,
            ...(s.parts ?? []).map(part),
            s.failures ? el('div', { class: 'warning' }, C.failures(s.failures)) : null);
    }
    // Liquidity (Orca, Project X, Liquidswap), like the loans: the range in big, the totals, then each position
    const range = (inRange) => (inRange == null ? '' : inRange ? 'range-in' : 'range-out');
    const part = (x) => el('div', { class: 'crypto-part' },
        el('div', { class: 'crypto-part-name' }, x.name),
        el('div', { class: 'crypto-minis' },
            x.inRange != null ? el('span', { class: `crypto-mini ${range(x.inRange)}` }, x.inRange ? C.inRange : C.outRange) : null,
            x.valueUsd != null ? cryptoMini(C.value, cryptoUsd(x.valueUsd)) : null,
            x.feesUsd != null ? cryptoMini(C.feesShort, cryptoUsdPlain(x.feesUsd)) : null),
        (x.amounts ?? []).length ? el('div', { class: 'muted' }, x.amounts.map(a => `${cryptoAmount(a.qty)} ${a.symbol}`).join(' + ')) : null,
        x.lower != null && x.upper != null ? cryptoRangeBar(x) : null,
        x.price != null ? el('table', { class: 'crypto-prices' },
            el('thead', {}, el('tr', {}, el('th', {}, cryptoIsDollar(x.unit) ? '' : C.inUnit(x.unit)), el('th', {}, C.now), x.lower != null ? el('th', {}, C.min) : null, x.upper != null ? el('th', {}, C.max) : null)),
            el('tbody', {}, el('tr', {}, el('td', {}, x.name.split('/')[0]),
                el('td', {}, cryptoPairPrice(x.price, x.unit)),
                x.lower != null ? el('td', {}, cryptoPairPrice(x.lower, x.unit)) : null,
                x.upper != null ? el('td', {}, cryptoPairPrice(x.upper, x.unit)) : null))) : null);
    return el('div', { class: 'crypto-status' },
        el('div', { class: `crypto-range ${range(s.inRange)}` }, s.inRange == null ? C.noRange : s.inRange ? C.inRange : C.outRange),
        el('div', {}, [s.parts ? null : s.pair, s.positions != null ? C.positions(s.positions) : null, s.outOfRange ? C.outOf(s.outOfRange) : null].filter(Boolean).join(' · ')),
        s.valueUsd != null || s.feesUsd != null ? el('div', {}, [s.valueUsd != null ? `${C.value}: ${cryptoUsd(s.valueUsd)}` : null, s.feesUsd != null ? `${C.fees}: ${cryptoUsdPlain(s.feesUsd)}` : null].filter(Boolean).join(' · ')) : null,
        ...(s.parts ?? []).map(part));
}

// A value as a chip: the label, muted, and the value
function cryptoMini(label, value, cls = '') {
    return el('span', { class: 'crypto-mini' }, el('span', { class: 'muted' }, label), ' ', el('strong', { class: cls }, value));
}

// A pair price (the second token per the first): in $ against a dollar stablecoin; otherwise the bare
// number (the unit goes in the table header)
const cryptoIsDollar = (unit) => /^(USDC|USDT|USDT0|USD₮0|USDE|USDH|USDS|DAI|FDUSD|PYUSD|USDB|USD)$/i.test(unit ?? '');
function cryptoPairPrice(v, unit) {
    return cryptoIsDollar(unit) ? cryptoUsdPlain(v) : cryptoPrice(v, '').trim();
}

// Where the price is in the range: a bar from the minimum to the maximum and a mark (red when outside)
function cryptoRangeBar(x) {
    const where = (x.price - x.lower) / (x.upper - x.lower);
    const at = Math.min(1, Math.max(0, where));
    return el('div', { class: `crypto-rangebar ${x.inRange ? 'range-in' : 'range-out'}`, title: `${(where * 100).toFixed(1)}%` },
        el('span', { class: 'crypto-rangebar-mark', style: `left: calc(${(at * 100).toFixed(2)}% - 5px)` }));
}

async function cryptoDefi(body, refresh) {
    const C = CT();
    const data = await (await api('/api/crypto/defi')).json();
    const protocolName = (k) => data.protocols.find(p => p.key === k)?.name ?? k;
    const describe = (p) => `#${p.n} ${protocolName(p.protocol)} · ${p.name || cryptoShort(p.wallet || p.address)}`;
    const run = async (b) => { const r = await manage(b); if (r.error) messageBox(r.error); return r; };

    const add = () => openForm({
        title: `＋ ${C.addPosition}`,
        fields: [{ name: 'protocol', label: C.protocol, type: 'select', options: data.protocols.map(p => [p.key, `${p.name} (${p.chain})`]) },
            { name: 'wallet', label: C.wallet, type: 'text', placeholder: '0x…' }, { name: 'address', label: C.address, type: 'text' },
            { name: 'nft', label: C.nft, type: 'text' }, { name: 'pool', label: C.pool, type: 'text' }, { name: 'name', label: C.name, type: 'text' }],
        submitLabel: `＋ ${C.addPosition}`,
        onSubmit: async (b) => {
            const r = await manage({ section: 'defi', op: 'add', ...b });
            if (!r.error) { await manage({ section: 'defi', op: 'refresh', id: r.id }); refresh(); }
            return r;
        }
    });
    const readAll = async (button) => {
        button.disabled = true;
        button.textContent = C.reading;
        for (const p of data.positions) await manage({ section: 'defi', op: 'refresh', id: p.id });
        refresh();
    };
    const edit = (p) => openForm({
        title: C.editTitle(describe(p)),
        fields: [{ name: 'name', label: C.name, type: 'text' }, { name: 'alert', label: C.alert, type: 'checkbox' },
            ...(p.kind === 'lending' ? [{ name: 'alertHf', label: C.alertHf, type: 'text', placeholder: '1.5' }] : [{ name: 'alertFees', label: C.alertFees, type: 'text', placeholder: '50' }]),
            { name: 'recipients', label: C.recipients, type: 'people' }],
        values: { name: p.name ?? '', alert: p.alert, alertHf: p.alertHf ?? '', alertFees: p.alertFees ?? '', recipients: p.recipients },
        onSubmit: async (b) => {
            const r = await manage({ section: 'defi', op: 'edit', id: p.id, ...b });
            if (!r.error) refresh();
            return r;
        }
    });

    const card = (p) => el('div', { class: `card crypto-card proto-${p.protocol}${p.status?.inRange === false || (p.alertHf && p.status?.hf != null && p.status.hf < p.alertHf) ? ' alarm' : ''}` },
        el('div', { class: 'crypto-card-head' },
            el('span', { class: 'crypto-proto' }, protocolName(p.protocol)),
            el('strong', { class: 'crypto-card-name' }, p.name || cryptoShort(p.wallet || p.address)),
            el('span', { class: 'muted' }, `#${p.n}`)),
        el('div', { class: 'muted crypto-addr', title: cryptoUi.mask ? '' : p.wallet || p.address }, cryptoShort(p.wallet || p.address)),
        cryptoStatus(p),
        el('div', { class: 'crypto-card-bottom' },
        el('div', { class: 'crypto-alerts' },
            el('button', { class: 'chip chip-toggle', title: C.toggleAlert, onclick: async (e) => { e.target.disabled = true; const r = await manage({ section: 'defi', op: 'edit', id: p.id, alert: !p.alert }); if (r.error) messageBox(r.error); refresh(); } }, p.alert ? C.alertOn : C.alertOff),
            p.alert && p.kind === 'liquidity' ? el('span', { class: 'chip' }, C.range) : null,
            p.alertHf ? el('span', { class: 'chip' }, C.hfBelow(p.alertHf)) : null,
            p.alertFees ? el('span', { class: 'chip' }, C.feesOver(p.alertFees)) : null,
            p.alert && p.recipients.length ? el('span', { class: 'muted' }, `${C.to} ${cryptoDest(p.recipients)}`) : null),
        el('div', { class: 'crypto-card-foot' },
            el('span', { class: 'muted' }, p.readAt ? `${C.readAt} ${fmtFull(p.readAt)}` : ''),
            el('span', { class: 'row-actions' },
                el('button', { class: 'icon-btn', title: C.refresh, onclick: async (e) => { e.target.disabled = true; await run({ section: 'defi', op: 'refresh', id: p.id }); refresh(); } }, '↻'),
                el('button', { class: 'icon-btn', title: C.edit, onclick: () => edit(p) }, '✏️'),
                el('button', { class: 'icon-btn', title: C.remove, onclick: () => confirmBox({ title: C.remove, text: C.removeText(describe(p)), action: async () => { const r = await manage({ section: 'defi', op: 'delete', id: p.id }); if (!r.error) refresh(); return r; } }) }, '🗑️')))));

    // Two rows: the loans (Aave, Morpho) above, the liquidity (Orca, Project X, Liquidswap) below, each with its totals
    const lending = data.positions.filter(p => p.kind === 'lending');
    const liquidity = data.positions.filter(p => p.kind !== 'lending');
    const stat = (label, value, cls = '') => el('div', { class: 'crypto-stat' }, el('span', { class: 'muted' }, label), el('strong', { class: cls }, value));
    const total = (list, key) => list.reduce((s, p) => s + (Number(p.status?.[key] ?? (key === 'suppliedUsd' ? p.status?.providedUsd : null)) || 0), 0);
    const hfs = lending.map(p => p.status?.hf).filter(v => v != null);
    const lowest = hfs.length ? Math.min(...hfs) : null;
    const read = liquidity.filter(p => p.status && !p.status.error && p.status.inRange != null);
    const inRange = read.filter(p => p.status.inRange).length;
    const section = (icon, title, stats, list) => el('section', { class: 'crypto-section' },
        el('div', { class: 'crypto-section-head' }, el('h3', {}, `${icon} ${title}`, el('span', { class: 'muted' }, ` · ${list.length}`)), el('div', { class: 'crypto-stats' }, stats)),
        el('div', { class: 'crypto-cards' }, list.map(card)));

    const readButton = el('button', { class: 'btn', onclick: (e) => readAll(e.target) }, `↻ ${C.readAll}`);
    body.replaceChildren(...[
        el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addPosition}`), data.positions.length ? readButton : null),
        data.positions.length ? null : el('div', { class: 'empty' }, C.noPositions),
        lending.length ? section('🏦', C.lendingTitle, [
            stat(C.net, cryptoUsd(total(lending, 'netUsd'))),
            stat(C.supplied, cryptoUsd(total(lending, 'suppliedUsd'))),
            stat(C.owedTotal, cryptoUsd(total(lending, 'borrowedUsd'))),
            stat(C.lowestHf, lowest == null ? '∞' : lowest.toFixed(2), cryptoHfClass(lowest))
        ], lending) : null,
        liquidity.length ? section('💧', C.liquidityTitle, [
            stat(C.inRangeStat, read.length ? `${inRange}/${read.length}` : '—', !read.length ? '' : inRange === read.length ? 'hf-ok' : 'hf-bad'),
            stat(C.valueTotal, cryptoUsd(total(liquidity, 'valueUsd'))),
            stat(C.fees, cryptoUsdPlain(total(liquidity, 'feesUsd')))
        ], liquidity) : null
    ].filter(Boolean));
}

/* the wallets */

async function cryptoWallets(body, refresh) {
    const C = CT();
    const data = await (await api('/api/crypto/wallets')).json();
    const add = () => openForm({
        title: `＋ ${C.addWallet}`,
        fields: [{ name: 'chain', label: C.chain, type: 'select', options: data.chains.map(c => [c.key, `${c.icon} ${c.name} (${c.symbol})`]) },
            { name: 'address', label: C.walletAddress, type: 'text', required: true }, { name: 'name', label: C.name, type: 'text' }],
        submitLabel: `＋ ${C.addWallet}`,
        onSubmit: async (b) => {
            const r = await manage({ section: 'wallet', op: 'add', ...b });
            if (!r.error) { messageBox(r.read ? C.added(r.added) : C.addedFail(r.error)); refresh(); }
            return r;
        }
    });
    const edit = (w) => openForm({
        title: `${C.edit} · ${w.name || cryptoShort(w.address)}`,
        fields: [{ name: 'name', label: C.name, type: 'text' }, { name: 'alert', label: C.walletAlert, type: 'checkbox' },
            { name: 'minUsd', label: C.minUsd, type: 'text' }, { name: 'recipients', label: C.recipients, type: 'people' }],
        values: { name: w.name ?? '', alert: w.alert, minUsd: String(w.minUsd ?? 0), recipients: w.recipients },
        onSubmit: async (b) => { const r = await manage({ section: 'wallet', op: 'edit', id: w.id, ...b }); if (!r.error) refresh(); return r; }
    });
    const checkAll = async (button) => {
        button.disabled = true;
        button.textContent = C.reading;
        const r = await manage({ section: 'wallet', op: 'check' });
        messageBox(r.error ?? [C.checked(r.added), ...(r.errors ?? [])].join('\n'));
        refresh();
    };

    const history = el('div', { class: 'crypto-history' });
    const rows = data.wallets.map(w => el('tr', { class: w.alert ? '' : 'flow-off' },
        el('td', { 'data-sort': w.n }, String(w.n)),
        el('td', { class: 'nowrap' }, `${w.icon} ${w.chainName}`),
        el('td', {}, w.name ?? ''),
        el('td', { class: 'nowrap', title: cryptoUi.mask ? '' : w.address }, el('a', { href: w.url, target: '_blank', rel: 'noopener', class: 'link' }, cryptoShort(w.address))),
        el('td', { class: 'nowrap', 'data-sort': w.balance ?? '' }, w.balance == null ? '—' : `${cryptoAmount(w.balance)} ${w.symbol}`, w.error ? el('span', { class: 'flow-warn', title: w.error }, ' ⚠️') : null),
        el('td', { class: 'nowrap', 'data-sort': w.balanceUsd ?? '' }, cryptoUsd(w.balanceUsd)),
        el('td', { class: 'nowrap crypto-in', 'data-sort': w.in30 }, cryptoUsd(w.in30)),
        el('td', { class: 'nowrap crypto-out', 'data-sort': w.out30 }, cryptoUsd(w.out30)),
        el('td', { 'data-sort': w.count30 }, String(w.count30)),
        el('td', { class: 'nowrap', 'data-sort': w.last?.at ?? '' }, w.last ? `${w.last.direction === 'in' ? '🟢' : w.last.direction === 'out' ? '🔴' : '⚪'} ${cryptoAmount(w.last.amount)} ${w.last.asset} · ${fmtFull(w.last.at)}` : '—'),
        el('td', { 'data-sort': w.alert ? 1 : 0 }, el('button', { class: 'bell', title: w.alert ? C.alertOn : C.alertOff, onclick: async () => { const r = await manage({ section: 'wallet', op: 'edit', id: w.id, alert: !w.alert }); if (r.error) messageBox(r.error); else refresh(); } }, w.alert ? '🔔' : '🔕')),
        el('td', { class: 'row-actions' },
            el('button', { class: 'icon-btn', title: C.history, onclick: () => { cryptoUi.wallet = w.id; cryptoHistory(history); } }, '📜'),
            el('button', { class: 'icon-btn', title: C.check, onclick: async (e) => { e.target.disabled = true; const r = await manage({ section: 'wallet', op: 'check', id: w.id }); messageBox(r.error ?? [C.checked(r.added), ...(r.errors ?? [])].join('\n')); refresh(); } }, '↻'),
            el('button', { class: 'icon-btn', title: C.edit, onclick: () => edit(w) }, '✏️'),
            el('button', { class: 'icon-btn', title: C.remove, onclick: () => confirmBox({ title: C.remove, text: C.removeWallet(w.name || cryptoShort(w.address)), action: async () => { const r = await manage({ section: 'wallet', op: 'delete', id: w.id }); if (!r.error) { cryptoUi.wallet = null; refresh(); } return r; } }) }, '🗑️'))));

    const checkButton = el('button', { class: 'btn', onclick: (e) => checkAll(e.target) }, `↻ ${C.checkAll}`);
    const summary = el('div', { class: 'crypto-portfolio' });
    body.replaceChildren(
        data.wallets.length ? summary : null,
        el('div', { class: 'section-head' }, el('h3', {}, `👛 ${C.pf.listTitle}`), el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addWallet}`), data.wallets.length ? checkButton : null)),
        data.wallets.length
            ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
                el('thead', {}, el('tr', {}, Object.values(C.cols).map(h => el('th', {}, h)))),
                el('tbody', {}, rows)), 'crypto-wallets'))
            : el('div', { class: 'empty' }, C.noWallets),
        history);
    if (data.wallets.length) cryptoPortfolio(summary);
    if (cryptoUi.wallet && data.wallets.some(w => w.id === cryptoUi.wallet)) await cryptoHistory(history);
}

/* The summary of the wallets: the totals, the chart of the total in the period and the assets */
const cryptoPct = (v) => (v == null ? '—' : `${v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}${v.toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const cryptoTrend = (v) => (v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'crypto-up' : 'crypto-down');

async function cryptoPortfolio(box) {
    const C = CT();
    const P = C.pf;
    fill(box, loadBar(P.loading));
    const response = await api(`/api/crypto/portfolio?days=${cryptoUi.period}`);
    if (!response.ok) { box.replaceChildren(); return; }
    const d = await response.json();
    const periods = el('div', { class: 'toolbar-inline' }, d.periods.map(n => el('button', {
        class: `btn${n === d.days ? ' on' : ''}`, onclick: () => { cryptoUi.period = n; cryptoPortfolio(box); }
    }, P.periods[n] ?? `${n} d`)));
    const tile = (label, value, sub = null, cls = '') => el('div', { class: 'crypto-stat' }, el('span', { class: 'muted' }, label), el('strong', { class: cls }, value), sub ? el('span', { class: `crypto-stat-sub ${cls}` }, sub) : null);
    const delta = (c) => (c ? [cryptoPct(c.pct), `${c.usd >= 0 ? '+' : '−'}${cryptoUsd(Math.abs(c.usd))}`] : ['—', null]);
    const [d24, d24usd] = delta(d.change24h);
    const [dp, dpusd] = delta(d.changePeriod);
    const stats = el('div', { class: 'crypto-stats' },
        tile(P.total, cryptoUsd(d.total), P.walletsCount(d.wallets)),
        tile(P.h24, d24, d24usd, cryptoTrend(d.change24h?.pct)),
        tile(P.period(P.periods[d.days]), dp, dpusd, cryptoTrend(d.changePeriod?.pct)),
        tile(P.high, cryptoUsd(d.high)), tile(P.low, cryptoUsd(d.low)));
    const rows = d.assets.map(a => el('tr', {},
        el('td', { class: 'nowrap' }, el('b', {}, a.symbol)),
        el('td', { 'data-sort': a.wallets }, String(a.wallets)),
        el('td', { class: 'nowrap', 'data-sort': a.amount }, cryptoAmount(a.amount)),
        el('td', { class: 'nowrap', 'data-sort': a.price ?? '' }, cryptoUsdPlain(a.price)),
        el('td', { class: `nowrap ${cryptoTrend(a.change24h)}`, 'data-sort': a.change24h ?? '' }, cryptoPct(a.change24h)),
        el('td', { class: `nowrap ${cryptoTrend(a.changePeriod)}`, 'data-sort': a.changePeriod ?? '' }, cryptoPct(a.changePeriod)),
        el('td', { class: 'nowrap', 'data-sort': a.usd ?? '' }, cryptoUsd(a.usd)),
        el('td', { 'data-sort': a.share }, el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(a.share * 100)}%` }), el('span', { class: 'num' }, `${(a.share * 100).toFixed(1)}%`)))));
    fill(box, el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `📊 ${P.title}`), periods),
        stats,
        d.series.length > 1 ? cryptoChart(d.series, P) : el('div', { class: 'empty' }, P.none),
        el('div', { class: 'muted crypto-note' }, cryptoUi.mask ? `🙈 ${P.masked} ` : '', d.estimated ? `ℹ️ ${P.estimated}` : ''),
        rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, Object.values(P.cols).map(h => el('th', {}, h)))),
            el('tbody', {}, rows)), 'crypto-assets')) : null));
}

/*
 * The total in the period: one line (the accent of the page) with its area, the high and the low on the axis, and a
 * crosshair with the date, the value and the change from the start under the mouse (or the finger)
 */
function cryptoChart(series, P) {
    const W = 800, H = 220, PAD = { l: 8, r: 8, t: 12, b: 22 };
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const values = series.map(p => p.usd);
    const [min, max] = [Math.min(...values), Math.max(...values)];
    const span = max - min || Math.abs(max) || 1;
    const [lo, hi] = [min - span * 0.08, max + span * 0.08];
    const [t0, t1] = [series[0].at, series.at(-1).at];
    const x = (at) => PAD.l + ((at - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r);
    const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)},${y(p.usd).toFixed(1)}`).join('');
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'crypto-chart-svg', role: 'img', 'aria-label': P.chartLabel });
    for (const v of [max, min]) svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: y(v), y2: y(v), class: 'crypto-chart-grid' }));
    svg.append(svgEl('path', { d: `${line}L${x(t1).toFixed(1)},${H - PAD.b}L${x(t0).toFixed(1)},${H - PAD.b}Z`, class: 'crypto-chart-area' }));
    svg.append(svgEl('path', { d: line, class: 'crypto-chart-line' }));
    const cross = svgEl('line', { y1: PAD.t, y2: H - PAD.b, class: 'crypto-chart-cross', visibility: 'hidden' });
    const dot = svgEl('circle', { r: 5, class: 'crypto-chart-dot', visibility: 'hidden' });
    svg.append(cross, dot);
    const tip = el('div', { class: 'crypto-chart-tip', hidden: true });
    const date = (at) => new Date(at).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: 'short', year: t1 - t0 > 200 * 86_400_000 ? '2-digit' : undefined });
    const wrap = el('div', { class: 'crypto-chart' },
        el('div', { class: 'crypto-chart-axis' }, el('span', {}, `${P.high}: ${cryptoUsd(max)}`), el('span', {}, `${P.low}: ${cryptoUsd(min)}`)),
        svg, tip,
        el('div', { class: 'crypto-chart-dates muted' }, el('span', {}, date(t0)), el('span', {}, date(t1))));
    const show = (event) => {
        const box = svg.getBoundingClientRect();
        const px = ((event.touches?.[0] ?? event).clientX - box.left) / box.width * W;
        let i = 0;
        for (let k = 1; k < series.length; k++) if (Math.abs(x(series[k].at) - px) < Math.abs(x(series[i].at) - px)) i = k;
        const p = series[i];
        cross.setAttribute('x1', x(p.at)); cross.setAttribute('x2', x(p.at));
        dot.setAttribute('cx', x(p.at)); dot.setAttribute('cy', y(p.usd));
        cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
        const pct = series[0].usd ? (p.usd / series[0].usd - 1) * 100 : null;
        fill(tip, el('div', { class: 'muted' }, new Date(p.at).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US')), el('b', {}, cryptoUsd(p.usd)), el('div', { class: cryptoTrend(pct) }, cryptoPct(pct)));
        tip.hidden = false;
        const left = (x(p.at) / W) * box.width;
        tip.style.left = `${Math.min(Math.max(left, 70), box.width - 70)}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('mousemove', show);
    svg.addEventListener('touchmove', show, { passive: true });
    svg.addEventListener('mouseleave', hide);
    return wrap;
}

async function cryptoHistory(box) {
    const C = CT();
    const p = new URLSearchParams({ wallet: cryptoUi.wallet, days: cryptoUi.days });
    if (cryptoUi.direction) p.set('direction', cryptoUi.direction);
    const response = await api(`/api/crypto/movements?${p}`);
    if (!response.ok) { box.replaceChildren(); return; }
    const data = await response.json();
    const redraw = () => cryptoHistory(box);
    const days = el('select', { onchange: (e) => { cryptoUi.days = Number(e.target.value); redraw(); } }, [7, 30, 90, 365].map(n => el('option', { value: n, selected: n === cryptoUi.days }, C.days(n))));
    const dir = el('select', { onchange: (e) => { cryptoUi.direction = e.target.value; redraw(); } }, [['', C.all], ['in', C.ins], ['out', C.outs]].map(([v, l]) => el('option', { value: v, selected: v === cryptoUi.direction }, l)));
    const s = data.summary;
    const card = (label, value, cls = '') => el('div', { class: `card ${cls}` }, el('div', { class: 'card-value' }, value), el('div', { class: 'card-label' }, label));
    const rows = data.movements.map(m => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': m.at }, fmtFull(m.at)),
        el('td', { class: 'nowrap' }, C.dirs[m.direction] ?? m.direction),
        el('td', { class: `nowrap ${m.direction === 'in' ? 'crypto-in' : m.direction === 'out' ? 'crypto-out' : ''}`, 'data-sort': m.amount }, `${m.direction === 'in' ? '+' : m.direction === 'out' ? '−' : ''}${cryptoAmount(m.amount)} ${m.asset}`),
        el('td', { class: 'nowrap', 'data-sort': m.amount_usd ?? '' }, cryptoUsd(m.amount_usd)),
        el('td', { class: 'nowrap', title: cryptoUi.mask ? '' : m.counterparty ?? '' }, m.counterpartyUrl ? el('a', { href: m.counterpartyUrl, target: '_blank', rel: 'noopener', class: 'link' }, cryptoShort(m.counterparty)) : '—'),
        el('td', { class: 'nowrap muted', 'data-sort': m.fee ?? '' }, m.fee ? cryptoAmount(m.fee) : ''),
        el('td', { class: 'nowrap' }, C.statuses[m.status] ?? m.status),
        el('td', {}, el('a', { href: m.url, target: '_blank', rel: 'noopener', class: 'icon-btn', title: m.hash }, '🔗'))));
    box.replaceChildren(el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `📜 ${C.history} · ${data.wallet.name}`),
            el('div', { class: 'toolbar-inline' }, days, dir, el('button', { class: 'btn', onclick: () => { cryptoUi.wallet = null; box.replaceChildren(); } }, C.close))),
        el('div', { class: 'cards' }, card(C.totalIn, cryptoUsd(s.inUsd), 'crypto-in'), card(C.totalOut, cryptoUsd(s.outUsd), 'crypto-out'), card(C.moves, String(s.count))),
        rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, Object.values(C.mcols).map(h => el('th', {}, h)))),
            el('tbody', {}, rows)), 'crypto-movements')) : el('div', { class: 'empty' }, C.none)));
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

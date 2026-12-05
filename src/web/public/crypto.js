/*
 * Crypto: DeFi (the /defi registrations: the status of each one and its alerts) and Wallets (the /wallet wallets and
 * their movements). A classic script after app.js and flows.js, in the same global scope: every top-level name here
 * starts with crypto/CRYPTO (a test checks that no name repeats among them).
 */

/* exported showCrypto */

const CRYPTO_TEXT = {
    en: {
        title: 'Crypto', subtitle: 'DeFi positions with their alerts, and the wallets watched with what comes in and goes out. /defi and /wallet in WhatsApp.',
        tabs: { defi: 'DeFi', wallets: 'Wallets' },
        addPosition: 'Add a position', readAll: 'Read all now', reading: 'Reading…', protocol: 'Protocol', wallet: 'Wallet (0x… or Aptos)', address: 'Position address (Orca)',
        nft: 'Position NFT (optional)', pool: 'Pool (optional)', name: 'Name (optional)', noPositions: 'No DeFi registration yet. ＋ Add a position (Orca, Project X, Liquidswap, Morpho, Aave) or /defi in WhatsApp.',
        lending: 'lending', liquidity: 'liquidity', hf: 'Health factor', noDebt: 'no debt', net: 'Net', supplied: 'Supplied', borrowed: 'Borrowed', inRange: '✅ in range', outRange: '🚨 out of range',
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
        dirs: { in: '🟢 In', out: '🔴 Out', self: '⚪ To itself' }, statuses: { confirmed: '✅', pending: '⏳ pending', failed: '❌ failed' }, close: 'Close', error: 'error'
    },
    pt: {
        title: 'Cripto', subtitle: 'As posições DeFi com os alertas, e as carteiras acompanhadas com o que entra e sai. /defi e /wallet no WhatsApp.',
        tabs: { defi: 'DeFi', wallets: 'Carteiras' },
        addPosition: 'Adicionar uma posição', readAll: 'Ler todas agora', reading: 'Lendo…', protocol: 'Protocolo', wallet: 'Carteira (0x… ou Aptos)', address: 'Endereço da posição (Orca)',
        nft: 'NFT da posição (opcional)', pool: 'Pool (opcional)', name: 'Nome (opcional)', noPositions: 'Nenhum cadastro DeFi ainda. ＋ Adicionar uma posição (Orca, Project X, Liquidswap, Morpho, Aave) ou /defi no WhatsApp.',
        lending: 'empréstimo', liquidity: 'liquidez', hf: 'Health factor', noDebt: 'sem dívida', net: 'Líquido', supplied: 'Fornecido', borrowed: 'Emprestado', inRange: '✅ na faixa', outRange: '🚨 fora da faixa',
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
        dirs: { in: '🟢 Entrada', out: '🔴 Saída', self: '⚪ Para si' }, statuses: { confirmed: '✅', pending: '⏳ pendente', failed: '❌ falhou' }, close: 'Fechar', error: 'erro'
    }
};

const CT = () => (state.lang === 'pt' ? CRYPTO_TEXT.pt : CRYPTO_TEXT.en);
const cryptoUi = { tab: 'defi', wallet: null, days: 30, direction: '' };
const cryptoShort = (a) => (a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '');
const cryptoUsd = (v) => (v == null ? '—' : `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const cryptoAmount = (n) => (n == null ? '—' : n >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n >= 1 ? String(Number(n.toFixed(4))) : String(Number(Number(n).toPrecision(4))));
const cryptoDest = (list) => (list ?? []).map(d => d.name || d.email || d.id).join(', ');

async function showCrypto(content) {
    const C = CT();
    const body = el('div', { class: 'crypto-body' });
    const tabs = el('div', { class: 'flow-tabs' }, Object.entries(C.tabs).map(([key, label]) =>
        el('button', { class: `btn${cryptoUi.tab === key ? ' on' : ''}`, onclick: () => { cryptoUi.tab = key; showCrypto(content); } }, label)));
    content.replaceChildren(el('div', { class: 'page crypto-page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🪙 ${C.title}`), el('button', { class: 'btn', onclick: () => showCrypto(content) }, `↻ ${T.refresh}`)),
        el('p', { class: 'muted' }, C.subtitle), tabs, body));
    if (cryptoUi.tab === 'wallets') await cryptoWallets(body, () => showCrypto(content));
    else await cryptoDefi(body, () => showCrypto(content));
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
        const hf = s.hf;
        return el('div', { class: 'crypto-status' },
            el('div', { class: `crypto-hf ${cryptoHfClass(hf)}` }, el('span', { class: 'muted' }, C.hf), el('strong', {}, hf == null ? C.noDebt : Number(hf).toFixed(2))),
            s.netUsd != null ? el('div', {}, `${C.net}: ${cryptoUsd(s.netUsd)}`) : null,
            s.providedUsd != null ? el('div', {}, `${C.supplied}: ${cryptoUsd(s.providedUsd)} · ${C.borrowed}: ${cryptoUsd(s.borrowedUsd)}`) : null,
            (s.networks ?? []).length > 1 ? el('div', { class: 'muted' }, s.networks.map(n => `${n.name}: HF ${n.hf == null ? '∞' : n.hf.toFixed(2)} · ${cryptoUsd(n.netUsd)}`).join(' · ')) : null);
    }
    return el('div', { class: 'crypto-status' },
        el('div', { class: `crypto-range ${s.inRange === false ? 'hf-bad' : s.inRange ? 'hf-ok' : ''}` }, s.inRange == null ? '—' : s.inRange ? C.inRange : C.outRange),
        el('div', {}, [s.pair, s.positions != null ? C.positions(s.positions) : null, s.outOfRange ? C.outOf(s.outOfRange) : null].filter(Boolean).join(' · ')),
        s.feesUsd != null ? el('div', {}, `${C.fees}: ${cryptoUsd(s.feesUsd)}`) : null);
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

    const cards = data.positions.map(p => el('div', { class: `card crypto-card${p.status?.inRange === false || (p.alertHf && p.status?.hf != null && p.status.hf < p.alertHf) ? ' alarm' : ''}` },
        el('div', { class: 'crypto-card-head' },
            el('strong', {}, describe(p)), el('span', { class: 'chip' }, p.kind === 'lending' ? C.lending : C.liquidity)),
        el('div', { class: 'muted crypto-addr', title: p.wallet || p.address }, cryptoShort(p.wallet || p.address)),
        cryptoStatus(p),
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

    const readButton = el('button', { class: 'btn', onclick: (e) => readAll(e.target) }, `↻ ${C.readAll}`);
    body.replaceChildren(
        el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addPosition}`), data.positions.length ? readButton : null),
        data.positions.length ? el('div', { class: 'crypto-cards' }, cards) : el('div', { class: 'empty' }, C.noPositions));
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
        el('td', { class: 'nowrap', title: w.address }, el('a', { href: w.url, target: '_blank', rel: 'noopener', class: 'link' }, cryptoShort(w.address))),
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
    body.replaceChildren(
        el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addWallet}`), data.wallets.length ? checkButton : null),
        data.wallets.length
            ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
                el('thead', {}, el('tr', {}, Object.values(C.cols).map(h => el('th', {}, h)))),
                el('tbody', {}, rows)), 'crypto-wallets'))
            : el('div', { class: 'empty' }, C.noWallets),
        history);
    if (cryptoUi.wallet && data.wallets.some(w => w.id === cryptoUi.wallet)) await cryptoHistory(history);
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
        el('td', { class: 'nowrap', title: m.counterparty ?? '' }, m.counterpartyUrl ? el('a', { href: m.counterpartyUrl, target: '_blank', rel: 'noopener', class: 'link' }, cryptoShort(m.counterparty)) : '—'),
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

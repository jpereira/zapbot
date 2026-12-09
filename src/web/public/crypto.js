/*
 * Finance: DeFi (the /defi registrations: the status of each one and its alerts), Wallets (the /wallet wallets and
 * their movements), Report and Alerts (the price alerts, the list of app.js). A classic script after app.js and flows.js, in the same global scope: every top-level name here
 * starts with crypto/CRYPTO (a test checks that no name repeats among them).
 */

/* exported showCrypto */

const CRYPTO_TEXT = {
    en: {
        mask: 'Hide values', unmask: 'Show values', maskHint: 'Hides amounts, balances, values and addresses (to share the screen); HF, LTV, oracle and liquidation prices, the range and the fees stay',
        pdf: { button: 'PDF', hint: 'The whole of Finance (Report, Wallets, DeFi and Alerts) in a PDF; with Show values off, the values hidden', title: 'ZapBot · Finance report', masked: 'values hidden', shown: 'values shown', making: 'Putting the report together…' },
        title: 'Finance', subtitle: 'DeFi positions with their alerts, the wallets watched with what comes in and goes out, and the price alerts of crypto and stocks. /defi, /wallet, /crypto and /stocks in WhatsApp.',
        tabs: { report: '📊 Report', wallets: 'Wallets', defi: 'DeFi', alerts: '🔔 Alerts' },
        credits: (n, min) => `Blockscout: ${n} credits left today · each EVM wallet read every ${min} min`, etherscanBy: (chains) => ` · ${chains} by Etherscan`, creditsUnknown: (min) => `Blockscout: each EVM wallet read every ${min} min`,
        creditsHint: 'The key\'s credits of the day (the free plan: 100 thousand, back at midnight UTC). An EVM wallet without changes costs one request; the reads space out so the credits last the day.',
        tx: { send: 'Send', receive: 'Receive', self: 'Self', gas: 'Gas fee', hideScam: 'Hide fraudulent transactions', noMore: (d) => `No more transactions in the last ${d} days.`,
            failed: 'failed', pending: 'pending', scamHint: 'A token marked as spam, or one without a known price (usually a fake airdrop)', copyHash: 'Copy the transaction hash' },
        defiTab: 'DeFi', approvalsTab: 'Approvals', totalSplit: (tokens, defi) => `tokens ${tokens} + DeFi (net) ${defi}`,
        wd: {
            lending: 'Lending', liquidity: 'Liquidity pool', hf: 'Health factor', supplied: 'Supplied', borrowed: 'Borrowed', balance: 'Balance',
            usd: 'USD value', pool: 'Pool', fees: 'Fees to collect', openApp: 'Open the protocol', none: 'No DeFi position registered for this address.',
            add: 'Add a DeFi position', allInDefi: 'Every registration, with the prices and the liquidation, is in the DeFi tab on top.', parts: (n) => `${n} position(s)`
        },
        ap: {
            byContract: 'By contract', byToken: 'By token', search: 'Search a contract or token', read: 'Read the approvals now', reading: 'Reading the approvals…',
            contract: 'Contract', chain: 'Chain', token: 'Token', tokens: 'Approved tokens', amount: 'Approved', atRisk: 'At risk', approvedAt: 'Approved at', revoke: 'Revoke',
            unlimited: 'Unlimited', revokeHint: 'Opens revoke.cash on this wallet and chain, where you sign the revoke with your wallet (the bot never signs)',
            atRiskHint: 'What the wallet holds of the token, up to the approved amount, at the price now', stats: (n, u) => `${n} approval(s) · ${u} unlimited`,
            totalRisk: 'at risk', none: 'No open approval: no contract may spend the tokens of this wallet.', notRead: 'Not read yet: the bot reads them every 6 hours, or now by the button.',
            readAt: 'read at', failed: 'Could not read', solana: 'Solana: a token account with a delegate', done: (n) => `${n} approval(s) open.`,
            hint: 'Who may spend the tokens of this wallet (an ERC-20 approve, a Solana delegate). A new unlimited one notifies where the wallet\'s alerts go.'
        },
        rep: { interest: {
            title: '💸 Interest of the loans', yield: 'Earned / year', cost: 'Paid / year', net: 'Net / year', netApy: 'Net APY',
            netApySub: 'on the net of the loans', supplyApy: (v) => `supplied at ${v}`, borrowApy: (v) => `owed at ${v}`, month: (v) => `≈ ${v} by month`,
            period: (n, d) => `in the period (${n} day(s) kept, since ${d}), estimated`, periodValue: (y, c) => `+${y} − ${c}`,
            cols: { protocol: 'platform', name: 'name', supplied: 'supplied', supplyApy: 'APY', debt: 'debt', borrowApy: 'APY', year: 'net / year', netApy: 'net APY' },
            history: 'Rates of each day', hcols: { day: 'day', supplyApy: 'supplied APY', borrowApy: 'debt APY', year: 'net / year', netApy: 'net APY', positions: 'read' },
            noHistory: 'The rates are kept each day from now on (the last read of the day): the history fills in from tomorrow.',
            method: 'By year, at the rates of the read: an estimate, the rates float with the use of each market. The period: each kept day counts 1/365 of its interest by year (a day without a read is out). The rewards (Morpho) are apart.'
        }, netWorth: 'Net worth', netSub: (w, d, b) => `wallets ${w} + DeFi ${d} − debts ${b}`, wallets: 'Wallets', defi: 'DeFi (net)', defiSub: (a, b) => `${a} supplied or in pools − ${b} owed`,
            debts: 'Debts', leverage: 'Leverage', leverageSub: (hf) => (hf == null ? 'no debt' : `lowest health factor ${hf}`), platforms: 'By platform', exposure: 'Exposure by asset',
            pcols: { kind: 'platform', name: 'name', chain: 'chain', value: 'value', debt: 'debt', fees: 'fees', net: 'net', share: 'share', status: 'status' },
            ecols: { asset: 'asset', symbols: 'as', qty: 'amount', long: 'held', short: 'owed', net: 'net', share: 'share' },
            walletKind: '👛 wallet', usd: 'US$ (stablecoins)', inRange: (n, out) => (out ? `⚠️ ${out} of ${n} out of range` : '✅ in range'), hf: (v) => `❤️ HF ${v}`, unread: 'not read yet', noValue: 'no value (a token without a price)',
            missing: 'Out of the totals (no value now):', gap: (v) => `${v} of the net worth is not detailed by asset (a DeFi registration read before the bot kept its tokens: it comes at its next read)`, unpricedAsset: 'part without a price',
            zoomAll: 'See all', zoomHint: '🔍 The wheel zooms in and out, dragging moves the period, a double click shows it all', zoomRange: (n, total) => `🔍 ${n} of ${total} days · dragging moves it`,
            chartTitle: 'Net worth in the period', chartLabel: 'Net worth by platform in the period', walletsTitle: 'Wallets in the period', fromDefi: (d) => `The whole net worth is charted from ${d}, when the bot started keeping the DeFi each day; before it, only the wallets (the Wallets tab).`, defiTooNew: (d) => `The DeFi is kept each day since ${d}: the chart of the whole net worth comes from its second day on. Meanwhile, the wallets (exact from the chain).`, noDefiYet: 'The DeFi has no history yet: its value is kept each day from now on (the wallets have theirs from the chain).',
            total: 'Total', method: 'Wallets: their coins and the tokens with a price, exact from the chain. DeFi: the last read of each registration (what is supplied or in the pools, the fees to collect, minus the debts); its history is the value of each day kept by the bot. Exposure: a wrapped coin counts as its coin (WETH is ETH, cbBTC is BTC, WHYPE is HYPE), the stablecoins together as US$; what is owed is negative. Leverage: the debts / the net worth.',
            loading: 'Reading the wallets and the DeFi…', readDefi: 'Read the DeFi now',
            dust: (n) => `Hide under $1${n ? ` (${n})` : ''}`, dustHint: 'Rows worth less than one dollar (the value, the debt, the fees and the net), unless they have a warning' },
        addPosition: 'Add a position', readAll: 'Read all now', reading: 'Reading…', protocol: 'Protocol', wallet: 'Wallet (0x… or Aptos)', address: 'Position address (Orca)',
        nft: 'Position NFT (optional)', pool: 'Pool (optional)', name: 'Name (optional)', noPositions: 'No DeFi registration yet. ＋ Add a position (Orca, Project X, Liquidswap, Morpho, Aave) or /defi in WhatsApp.',
        lendingTitle: 'Loans', liquidityTitle: 'Liquidity', lowestHf: 'Lowest HF', owed: 'To repay', owedTotal: 'To repay', value: 'Value', feesShort: 'Fees', inUnit: (u) => `in ${u}`, now: 'now', min: 'min', max: 'max', valueTotal: 'Value', nativeTip: (v, unit, rate) => `${v} (Morpho's oracle, in ${unit}; 1 ${unit} = ${rate})`, joint: (d) => `liquidation: all the collaterals falling together ${(d * 100).toFixed(2)}%`,
        jointHint: 'With several collaterals, the liquidation price of each one is when all the ones that move fall by the same % (the stablecoins and the asset of the debt stay), the debt price unchanged',
        rates: {
            cols: { asset: '', value: 'value', apy: 'APY', year: 'by year' }, collateral: 'collateral', debt: 'debt',
            hint: 'The rates of the last read (they float). Aave calls them Supply APY and Borrow APY; Morpho, APY (to supply, a vault: after its fee) and Rate (to borrow). Here, APY for all: a year compounded. A Morpho collateral earns nothing.',
            line: (y, c, n) => `Interest: +${y} − ${c} = ${n} by year`, month: (v) => `≈ ${v} by month`, netApy: (v) => `${v} a year on the net`,
            carry: (v) => `the supplied pays ${v} of the debt's interest`, withRewards: (v) => `${v} with the rewards`, rewards: (v) => `+ ${v} by year in rewards (apart: they must be claimed)`,
            partial: 'a rate is unknown: the sums are of what is known', stat: 'Interest / year'
        },
        owedHint: 'What closes the loan: the debt with the interest up to the read. The interest keeps running: in the protocol app, repay with "max".', inRangeStat: 'In range', noRange: 'no range (AMM)', hf: 'Health factor', noDebt: 'no debt', oracle: 'oracle', liquidation: 'liquidation', failures: (n) => `⚠️ ${n} network(s) did not answer`, net: 'Net', supplied: 'Supplied', borrowed: 'Borrowed', inRange: '✅ in range', outRange: '🚨 out of range',
        positions: (n) => `${n} position${n === 1 ? '' : 's'}`, outOf: (n) => `${n} out of range`, fees: 'Fees to collect', notRead: 'Not read yet: ↻ reads it now.', readAt: 'read',
        alertOn: '🔔 alert on', alertOff: '🔕 alert off', defiIn: 'In /defi (Aave, Morpho, Project X, Orca)', defiOut: 'Out of /defi', noDefi: 'no DeFi', fromWallet: 'From /wallet', emptyLinked: (list) => `🔎 Wallets with nothing open: ${list}`, toggleAlert: 'Click to turn the alert on or off', hfBelow: (v) => `❤️ HF below ${v}`, range: '📏 the range', feesOver: (v) => `💸 fees ≥ $${v}`, to: 'to',
        refresh: 'Read now', edit: 'Edit', remove: 'Delete', removeText: (d) => `The registration ${d} is deleted (its alerts too).`,
        editTitle: (d) => `Alerts · ${d}`, alert: '🔔 Alerts on (the range of a liquidity position, and the ones below)', alertHf: 'Notify when the health factor is below (1–10, empty: none)',
        alertFees: 'Notify when the fees to collect pass US$ (empty: none)', recipients: 'Notify', saved: 'Saved.',
        addWallet: 'Add a wallet', checkAll: 'Read all now', chain: 'Chain', walletAddress: 'Address', noWallets: 'No wallet watched yet. ＋ Add a wallet (Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon, Solana) or /wallet -add in WhatsApp.',
        cols: { n: '#', chain: 'chain', name: 'name', address: 'address', balance: 'balance', tokens: 'tokens', total: 'total', flow: 'in / out (30 d)', last: 'last', alert: 'alert', actions: '' },
        tokensTitle: 'Tokens', more: 'More actions', moves30: (n) => `${n} movement(s) in 30 days`, defiTokens: (n, list) => `🏦 ${n} DeFi position token(s): ${list}`, toDefi: 'see in the DeFi tab', showSpamLink: 'show', tcols: { symbol: 'token', status: 'what', amount: 'amount', price: 'price', usd: 'US$', link: '' },
        tstatus: { ok: '✅ priced', defi: '🏦 DeFi (in the DeFi tab)', unpriced: 'suspicious' }, hideToken: 'Hide', showToken: 'Show', spamCount: (n) => `${n} suspicious`, markSpam: 'Mark as spam: hidden and out of every total, in all the wallets (no notice of it either)', unmarkSpam: 'Not spam: always shown, in all the wallets (its value counts once a read finds its price)', notSpam: 'Not spam', spamMarked: 'spam', hideSpam: 'Hide suspicious tokens', hideSpamHint: 'The tokens without a known price (most are spam airdrops, some a scam to lure you to a site): hidden; unchecked, they show with 🚫. Never in a total', spamHidden: (n) => `🚫 ${n} suspicious token(s) hidden`, treasons: { marked: 'marked as spam by you', noPrice: 'no price by its contract (usually spam)', unlisted: 'not listed by the explorer', divergent: 'the prices of the sources do not agree' }, noTokens: 'No token in this wallet.',
        history: 'Movements', check: 'Read now', minUsd: 'Only notify from US$ (0: every movement)', walletAlert: '🔔 Notify each new movement', added: (n) => `Watched: ${n} past movements recorded.`,
        addedFail: (e) => `Added, but the first read failed (${e}): it is tried again every wallets.intervalMin minutes.`, checked: (n) => `${n} new movement(s).`, autoChain: 'Automatic, by the address (0x: every EVM chain it is used on)', everyEvm: 'Also watch it on every other EVM chain it is used on', everyEvmMenu: 'Every EVM chain', copyAddress: 'Copy the address', allChains: 'All chains', searchToken: 'Search token', transactions: 'Transactions', lastMove: 'last', noMatch: 'No token matches.', change24Hint: 'What the prices did in 24 h to what the wallet holds (without what came in and went out)', wcols: { token: 'token', price: 'price', amount: 'amount', usd: 'value in US$', actions: '' }, everyEvmAll: 'Every EVM chain, for every address', everyEvmAllText: (n) => `Search the ${n} 0x address(es) on every EVM chain and watch each one on every chain it is used on (with the name and the alerts of each)? A chain removed by hand comes back too.`, evmSearching: 'Searching the EVM chains…', evmAdded: (list) => `Now also on: ${list}.`, evmNothing: 'No other EVM chain where this address is used (searched again every 6 h).', addedOn: (list) => `Watched on ${list}.`, evmUnused: 'Not used on the EVM chains yet: watched on Ethereum; the others are searched again every 6 h.', evmUnknown: (list) => `Could not check ${list} now; searched again every 6 h (or with Read all now).`, evmFound: (list) => `Used on more chains, now watched: ${list}.`,
        removeWallet: (d) => `The wallet ${d} stops being watched on every chain, and its movements are deleted.`,
        days: (n) => `${n} days`, all: 'All', ins: 'In', outs: 'Out', totalIn: 'In', totalOut: 'Out', moves: 'Movements', none: 'No movement in the period.',
        mcols: { at: 'when', direction: 'kind', amount: 'amount', usd: 'US$', other: 'from / to', fee: 'fee', status: 'status', tx: '' },
        dirs: { in: '🟢 In', out: '🔴 Out', self: '⚪ To itself' }, statuses: { confirmed: '✅', pending: '⏳ pending', failed: '❌ failed' }, close: 'Close', error: 'error',
        pf: { title: 'Summary', total: 'Total now', h24: 'Market · 24 h', period: (p) => `Market · ${p}`, high: 'Highest', low: 'Lowest', walletsCount: (n, k) => `${n} wallet${n === 1 ? '' : 's'} · ${k} token${k === 1 ? '' : 's'} with a price`, periods: { 7: '7 d', 30: '30 d', 90: '90 d', 365: '1 y', 1095: '3 y' },
            cols: { asset: 'coin / token', wallets: 'wallets', amount: 'amount', price: 'price', h24: 'price 24 h', period: 'price in the period', value: 'value', share: 'share', hide: '' },
            flows: (v) => `in − out: ${v}`, noFlows: 'no in or out',
            defiTokens: (n) => `🏦 ${n} DeFi receipt(s) (Aave's aTokens and debt): their value is in the DeFi tab, with the debt`, defiCols: { wallet: 'wallet', chain: 'chain', token: 'token', amount: 'amount', kind: 'kind' }, defiKinds: { supply: 'supplied (aToken)', debt: 'debt' }, unpricedTokens: (n) => `🚫 ${n} suspicious token(s), without a known price (usually spam airdrops): out of the total`,
            method: 'Market: what the price did to the coins held, without what came in and went out (fees included); % by Modified Dietz. Balances from the chain (Bitcoin: mempool.space; EVM: Blockscout; Solana: the RPC, transaction by transaction). Tokens: by their transfers, priced by their contract on DefiLlama (a token whose balance changes without a transfer, like a rebase, stays out of the history). Prices: the daily close on Binance (coins) and DefiLlama (tokens).',
            out: 'Out of the chart and of the change of the period:', outCount: (n) => `${n} position(s) out of the chart and of the change of the period`, outCols: { wallet: 'wallet', where: 'chains / tokens', usd: 'value now', why: 'why' }, covered: 'History read:', coveredHint: 'The share of the value now whose history is in the chart and in the change of the period', outValue: (out, total) => `(${out} of ${total} out of the chart)`, reread: 'Re-read the histories', rereadHint: 'Reads the history of each coin and token again, from the chains (a chain whose explorer wants a key needs wallets.blockscout.key)', rereading: (done, total) => `Reading the histories: ${done} of ${total}`, reasons: { needsKey: () => 'the chain\'s explorer wants a key: set wallets.blockscout.key (free at dev.blockscout.com)', loading: (d) => `still reading its history in the chain, a little each minute${d ? ` (back to ${d} so far)` : ''}`, daily: (d) => `no public balance history: from the readings of the bot${d ? `, since ${d}` : ' (none yet)'}`, history: (d) => `its history read goes back to ${d ?? '?'} only`, price: () => 'no price at the start of the period', error: () => 'the history could not be read now', inconsistent: () => 'its balance changes without transfers (rebase or fee): no exact history' },
            unpriced: (list) => `Without a price now (left out of the total): ${list}`,
            masked: 'Values hidden: 👁️ Show values at the top.', loading: 'Reading the history in the chains…', none: 'No history in the period.', listTitle: 'Wallets', chartLabel: 'Total value in the period' }
    },
    pt: {
        mask: 'Ocultar valores', unmask: 'Mostrar valores', maskHint: 'Esconde quantidades, saldos, valores e endereços (para compartilhar a tela); HF, LTV, preços do oráculo e de liquidação, a faixa e as taxas ficam',
        pdf: { button: 'PDF', hint: 'Finanças inteira (Relatório, Carteiras, DeFi e Alertas) em PDF; com Mostrar valores desligado, os valores ocultos', title: 'ZapBot · Relatório de finanças', masked: 'valores ocultos', shown: 'valores visíveis', making: 'Montando o relatório…' },
        title: 'Finanças', subtitle: 'As posições DeFi com os alertas, as carteiras acompanhadas com o que entra e sai, e os alertas de preço de cripto e ações. /defi, /wallet, /crypto e /stocks no WhatsApp.',
        tabs: { report: '📊 Relatório', wallets: 'Carteiras', defi: 'DeFi', alerts: '🔔 Alertas' },
        credits: (n, min) => `Blockscout: ${n} créditos restantes hoje · cada carteira EVM lida a cada ${min} min`, etherscanBy: (chains) => ` · ${chains} pelo Etherscan`, creditsUnknown: (min) => `Blockscout: cada carteira EVM lida a cada ${min} min`,
        creditsHint: 'Os créditos do dia da chave (no plano grátis, 100 mil, renovados à meia-noite UTC). Uma carteira EVM sem mudança custa uma consulta; as leituras se espaçam para os créditos durarem o dia.',
        tx: { send: 'Envio', receive: 'Recebimento', self: 'Para si mesmo', gas: 'Taxa de gás', hideScam: 'Ocultar transações fraudulentas', noMore: (d) => `Não há mais transações nos últimos ${d} dias.`,
            failed: 'falhou', pending: 'pendente', scamHint: 'Um token marcado como spam, ou sem preço conhecido (em geral um airdrop falso)', copyHash: 'Copiar o hash da transação' },
        defiTab: 'DeFi', approvalsTab: 'Aprovações', totalSplit: (tokens, defi) => `tokens ${tokens} + DeFi (líquido) ${defi}`,
        wd: {
            lending: 'Empréstimo', liquidity: 'Pool de liquidez', hf: 'Health factor', supplied: 'Fornecido', borrowed: 'Emprestado', balance: 'Quantidade',
            usd: 'Valor em US$', pool: 'Pool', fees: 'Fees a coletar', openApp: 'Abrir o protocolo', none: 'Nenhuma posição DeFi cadastrada para este endereço.',
            add: 'Adicionar uma posição DeFi', allInDefi: 'Todos os cadastros, com os preços e a liquidação, estão na aba DeFi do topo.', parts: (n) => `${n} posição(ões)`
        },
        ap: {
            byContract: 'Por contrato', byToken: 'Por token', search: 'Buscar contrato ou token', read: 'Ler as aprovações agora', reading: 'Lendo as aprovações…',
            contract: 'Contrato', chain: 'Rede', token: 'Token', tokens: 'Tokens aprovados', amount: 'Aprovado', atRisk: 'Em risco', approvedAt: 'Aprovado em', revoke: 'Revogar',
            unlimited: 'Ilimitado', revokeHint: 'Abre o revoke.cash nesta carteira e rede, onde você assina a revogação com a sua carteira (o bot nunca assina)',
            atRiskHint: 'O que a carteira tem do token, até o valor aprovado, ao preço de agora', stats: (n, u) => `${n} aprovação(ões) · ${u} ilimitada(s)`,
            totalRisk: 'em risco', none: 'Nenhuma aprovação aberta: nenhum contrato pode gastar os tokens desta carteira.', notRead: 'Ainda não lidas: o bot lê a cada 6 horas, ou agora pelo botão.',
            readAt: 'lido em', failed: 'Não deu para ler', solana: 'Solana: uma conta de token com um delegado', done: (n) => `${n} aprovação(ões) aberta(s).`,
            hint: 'Quem pode gastar os tokens desta carteira (um approve ERC-20, um delegate na Solana). Uma ilimitada nova avisa para onde vão os alertas da carteira.'
        },
        rep: { interest: {
            title: '💸 Juros dos empréstimos', yield: 'Rende / ano', cost: 'Custa / ano', net: 'Líquido / ano', netApy: 'APY líquido',
            netApySub: 'sobre o líquido dos empréstimos', supplyApy: (v) => `fornecido a ${v}`, borrowApy: (v) => `devido a ${v}`, month: (v) => `≈ ${v} por mês`,
            period: (n, d) => `no período (${n} dia(s) guardado(s), desde ${d}), estimado`, periodValue: (y, c) => `+${y} − ${c}`,
            cols: { protocol: 'plataforma', name: 'nome', supplied: 'fornecido', supplyApy: 'APY', debt: 'dívida', borrowApy: 'APY', year: 'líquido / ano', netApy: 'APY líquido' },
            history: 'Taxas de cada dia', hcols: { day: 'dia', supplyApy: 'APY fornecido', borrowApy: 'APY dívida', year: 'líquido / ano', netApy: 'APY líquido', positions: 'lidos' },
            noHistory: 'As taxas são guardadas a cada dia a partir de agora (a última leitura do dia): o histórico começa a aparecer amanhã.',
            method: 'Por ano, nas taxas da leitura: uma estimativa, as taxas flutuam com o uso de cada mercado. O período: cada dia guardado conta 1/365 dos juros por ano dele (um dia sem leitura fica fora). As recompensas (Morpho) ficam à parte.'
        }, netWorth: 'Patrimônio líquido', netSub: (w, d, b) => `carteiras ${w} + DeFi ${d} − dívidas ${b}`, wallets: 'Carteiras', defi: 'DeFi (líquido)', defiSub: (a, b) => `${a} fornecido ou em pools − ${b} devido`,
            debts: 'Dívidas', leverage: 'Alavancagem', leverageSub: (hf) => (hf == null ? 'sem dívida' : `menor health factor ${hf}`), platforms: 'Por plataforma', exposure: 'Exposição por ativo',
            pcols: { kind: 'plataforma', name: 'nome', chain: 'rede', value: 'valor', debt: 'dívida', fees: 'fees', net: 'líquido', share: 'fatia', status: 'situação' },
            ecols: { asset: 'ativo', symbols: 'como', qty: 'quantidade', long: 'tem', short: 'deve', net: 'líquido', share: 'fatia' },
            walletKind: '👛 carteira', usd: 'US$ (stablecoins)', inRange: (n, out) => (out ? `⚠️ ${out} de ${n} fora da faixa` : '✅ na faixa'), hf: (v) => `❤️ HF ${v}`, unread: 'ainda não lido', noValue: 'sem valor (um token sem preço)',
            missing: 'Fora dos totais (sem valor agora):', gap: (v) => `${v} do patrimônio não está detalhado por ativo (um cadastro DeFi lido antes de o bot guardar os tokens dele: vem na próxima leitura)`, unpricedAsset: 'parte sem preço',
            zoomAll: 'Ver tudo', zoomHint: '🔍 A roda do mouse aproxima e afasta, arrastar move o período, duplo clique mostra tudo', zoomRange: (n, total) => `🔍 ${n} de ${total} dias · arrastar move`,
            chartTitle: 'Patrimônio no período', chartLabel: 'Patrimônio por plataforma no período', walletsTitle: 'Carteiras no período', fromDefi: (d) => `O patrimônio inteiro aparece a partir de ${d}, quando o bot começou a guardar a DeFi a cada dia; antes disso, só as carteiras (aba Carteiras).`, defiTooNew: (d) => `A DeFi é guardada a cada dia desde ${d}: o gráfico do patrimônio inteiro vem a partir do segundo dia. Enquanto isso, as carteiras (exatas pela blockchain).`, noDefiYet: 'A DeFi ainda não tem histórico: o valor dela é guardado a cada dia a partir de agora (as carteiras têm o delas pela blockchain).',
            total: 'Total', method: 'Carteiras: as moedas e os tokens com preço, exatos pela blockchain. DeFi: a última leitura de cada cadastro (o fornecido ou nas pools, as fees a coletar, menos as dívidas); o histórico dela é o valor de cada dia guardado pelo bot. Exposição: uma moeda embrulhada conta como a moeda (WETH é ETH, cbBTC é BTC, WHYPE é HYPE), as stablecoins juntas como US$; o que se deve fica negativo. Alavancagem: as dívidas / o patrimônio.',
            loading: 'Lendo as carteiras e a DeFi…', readDefi: 'Ler a DeFi agora',
            dust: (n) => `Ocultar abaixo de $1${n ? ` (${n})` : ''}`, dustHint: 'Linhas que valem menos de um dólar (o valor, a dívida, as fees e o líquido), a não ser que tenham um aviso' },
        addPosition: 'Adicionar uma posição', readAll: 'Ler todas agora', reading: 'Lendo…', protocol: 'Protocolo', wallet: 'Carteira (0x… ou Aptos)', address: 'Endereço da posição (Orca)',
        nft: 'NFT da posição (opcional)', pool: 'Pool (opcional)', name: 'Nome (opcional)', noPositions: 'Nenhum cadastro DeFi ainda. ＋ Adicionar uma posição (Orca, Project X, Liquidswap, Morpho, Aave) ou /defi no WhatsApp.',
        lendingTitle: 'Empréstimos', liquidityTitle: 'Liquidez', lowestHf: 'Menor HF', owed: 'Para quitar', owedTotal: 'Para quitar', value: 'Valor', feesShort: 'Taxas', inUnit: (u) => `em ${u}`, now: 'atual', min: 'mín', max: 'máx', valueTotal: 'Valor', nativeTip: (v, unit, rate) => `${v} (oráculo do Morpho, em ${unit}; 1 ${unit} = ${rate})`, joint: (d) => `liquidação: todos os colaterais caindo juntos ${(d * 100).toFixed(2)}%`,
        jointHint: 'Com vários colaterais, o preço de liquidação de cada um é quando todos os que se movem caem o mesmo % (as stablecoins e o ativo da dívida ficam), com o preço da dívida igual',
        rates: {
            cols: { asset: '', value: 'valor', apy: 'APY', year: 'por ano' }, collateral: 'colateral', debt: 'dívida',
            hint: 'As taxas da última leitura (elas flutuam). O Aave chama de Supply APY e Borrow APY; o Morpho, de APY (fornecer, vault: já sem a taxa dele) e Rate (pegar emprestado). Aqui, APY para todos: o ano com juros compostos. Um colateral no Morpho não rende.',
            line: (y, c, n) => `Juros: +${y} − ${c} = ${n} por ano`, month: (v) => `≈ ${v} por mês`, netApy: (v) => `${v} a.a. sobre o líquido`,
            carry: (v) => `o fornecido paga ${v} dos juros da dívida`, withRewards: (v) => `${v} com as recompensas`, rewards: (v) => `+ ${v} por ano em recompensas (à parte: precisam ser resgatadas)`,
            partial: 'uma taxa é desconhecida: as somas são do que se sabe', stat: 'Juros / ano'
        },
        owedHint: 'O que encerra o empréstimo: a dívida com os juros até a leitura. Os juros continuam correndo: no app do protocolo, pague com "max".', inRangeStat: 'Na faixa', noRange: 'sem faixa (AMM)', hf: 'Health factor', noDebt: 'sem dívida', oracle: 'oráculo', liquidation: 'liquidação', failures: (n) => `⚠️ ${n} rede(s) não respondeu(ram)`, net: 'Líquido', supplied: 'Fornecido', borrowed: 'Emprestado', inRange: '✅ na faixa', outRange: '🚨 fora da faixa',
        positions: (n) => `${n} posiç${n === 1 ? 'ão' : 'ões'}`, outOf: (n) => `${n} fora da faixa`, fees: 'Taxas a coletar', notRead: 'Ainda não lido: ↻ lê agora.', readAt: 'lido',
        alertOn: '🔔 alerta ligado', alertOff: '🔕 alerta desligado', defiIn: 'No /defi (Aave, Morpho, Project X, Orca)', defiOut: 'Fora do /defi', noDefi: 'sem DeFi', fromWallet: 'Do /wallet', emptyLinked: (list) => `🔎 Carteiras sem nada aberto: ${list}`, toggleAlert: 'Clique para ligar ou desligar o alerta', hfBelow: (v) => `❤️ HF abaixo de ${v}`, range: '📏 a faixa', feesOver: (v) => `💸 taxas ≥ $${v}`, to: 'para',
        refresh: 'Ler agora', edit: 'Editar', remove: 'Apagar', removeText: (d) => `O cadastro ${d} é apagado (os alertas dele também).`,
        editTitle: (d) => `Alertas · ${d}`, alert: '🔔 Alertas ligados (a faixa de uma posição de liquidez, e os de baixo)', alertHf: 'Avisar quando o health factor estiver abaixo de (1–10, vazio: nenhum)',
        alertFees: 'Avisar quando as taxas a coletar passarem de US$ (vazio: nenhum)', recipients: 'Avisar', saved: 'Salvo.',
        addWallet: 'Adicionar uma carteira', checkAll: 'Ler todas agora', chain: 'Rede', walletAddress: 'Endereço', noWallets: 'Nenhuma carteira acompanhada ainda. ＋ Adicionar uma carteira (Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon, Solana) ou /wallet -add no WhatsApp.',
        cols: { n: '#', chain: 'rede', name: 'nome', address: 'endereço', balance: 'saldo', tokens: 'tokens', total: 'total', flow: 'entrou / saiu (30 d)', last: 'último', alert: 'alerta', actions: '' },
        tokensTitle: 'Tokens', more: 'Mais ações', moves30: (n) => `${n} movimento(s) em 30 dias`, defiTokens: (n, list) => `🏦 ${n} token(s) de posição DeFi: ${list}`, toDefi: 'ver na aba DeFi', showSpamLink: 'mostrar', tcols: { symbol: 'token', status: 'o quê', amount: 'quantidade', price: 'preço', usd: 'US$', link: '' },
        tstatus: { ok: '✅ com preço', defi: '🏦 DeFi (na aba DeFi)', unpriced: 'suspeito' }, hideToken: 'Ocultar', showToken: 'Mostrar', spamCount: (n) => `${n} suspeito(s)`, markSpam: 'Marcar como spam: oculto e fora de todo total, em todas as carteiras (sem aviso dele também)', unmarkSpam: 'Não é spam: sempre exibido, em todas as carteiras (o valor conta quando uma leitura achar o preço)', notSpam: 'Não é spam', spamMarked: 'spam', hideSpam: 'Ocultar tokens suspeitos', hideSpamHint: 'Os tokens sem preço conhecido (a maioria é airdrop de spam, alguns um golpe para levar a um site): ocultos; desmarcado, aparecem com 🚫. Nunca entram num total', spamHidden: (n) => `🚫 ${n} token(s) suspeito(s) oculto(s)`, treasons: { marked: 'marcado como spam por você', noPrice: 'sem preço pelo contrato (em geral spam)', unlisted: 'não listado pelo explorer', divergent: 'os preços das fontes não batem' }, noTokens: 'Nenhum token nesta carteira.',
        history: 'Movimentos', check: 'Ler agora', minUsd: 'Só avisar a partir de US$ (0: todo movimento)', walletAlert: '🔔 Avisar cada movimento novo', added: (n) => `Acompanhada: ${n} movimentos passados registrados.`,
        addedFail: (e) => `Adicionada, mas a primeira leitura falhou (${e}): tenta de novo a cada wallets.intervalMin minutos.`, checked: (n) => `${n} movimento(s) novo(s).`, autoChain: 'Automático, pelo endereço (0x: toda rede EVM em que ele é usado)', everyEvm: 'Acompanhar também nas outras redes EVM em que ele é usado', everyEvmMenu: 'Todas as redes EVM', copyAddress: 'Copiar o endereço', allChains: 'Todas as redes', searchToken: 'Buscar token', transactions: 'Transações', lastMove: 'último', noMatch: 'Nenhum token encontrado.', change24Hint: 'O que os preços fizeram em 24 h com o que a carteira tem (sem o que entrou e saiu)', wcols: { token: 'token', price: 'preço', amount: 'quantidade', usd: 'valor em US$', actions: '' }, everyEvmAll: 'Todas as redes EVM, em todos os endereços', everyEvmAllText: (n) => `Procurar os ${n} endereço(s) 0x em toda rede EVM e acompanhar cada um em toda rede em que for usado (com o nome e os alertas de cada)? Uma rede removida à mão também volta.`, evmSearching: 'Procurando nas redes EVM…', evmAdded: (list) => `Agora também em: ${list}.`, evmNothing: 'Nenhuma outra rede EVM em que este endereço é usado (procuro de novo a cada 6 h).', addedOn: (list) => `Acompanhada em: ${list}.`, evmUnused: 'Nenhum uso nas redes EVM ainda: acompanhada na Ethereum; as outras são procuradas de novo a cada 6 h.', evmUnknown: (list) => `Não deu para consultar ${list} agora; procuro de novo a cada 6 h (ou com Ler todas agora).`, evmFound: (list) => `Em uso em mais redes, agora acompanhadas: ${list}.`,
        removeWallet: (d) => `A carteira ${d} deixa de ser acompanhada em todas as redes, e os movimentos dela são apagados.`,
        days: (n) => `${n} dias`, all: 'Todos', ins: 'Entradas', outs: 'Saídas', totalIn: 'Entrou', totalOut: 'Saiu', moves: 'Movimentos', none: 'Nenhum movimento no período.',
        mcols: { at: 'quando', direction: 'tipo', amount: 'quantidade', usd: 'US$', other: 'de / para', fee: 'taxa', status: 'situação', tx: '' },
        dirs: { in: '🟢 Entrada', out: '🔴 Saída', self: '⚪ Para si' }, statuses: { confirmed: '✅', pending: '⏳ pendente', failed: '❌ falhou' }, close: 'Fechar', error: 'erro',
        pf: { title: 'Resumo', total: 'Total agora', h24: 'Mercado · 24 h', period: (p) => `Mercado · ${p}`, high: 'Máxima', low: 'Mínima', walletsCount: (n, k) => `${n} carteira${n === 1 ? '' : 's'} · ${k} token${k === 1 ? '' : 's'} com preço`, periods: { 7: '7 d', 30: '30 d', 90: '90 d', 365: '1 a', 1095: '3 a' },
            cols: { asset: 'moeda / token', wallets: 'carteiras', amount: 'quantidade', price: 'preço', h24: 'preço 24 h', period: 'preço no período', value: 'valor', share: 'fatia', hide: '' },
            flows: (v) => `entradas − saídas: ${v}`, noFlows: 'sem entradas nem saídas',
            defiTokens: (n) => `🏦 ${n} recibo(s) DeFi (aTokens e dívida do Aave): o valor está na aba DeFi, com a dívida`, defiCols: { wallet: 'carteira', chain: 'rede', token: 'token', amount: 'quantidade', kind: 'tipo' }, defiKinds: { supply: 'depositado (aToken)', debt: 'dívida' }, unpricedTokens: (n) => `🚫 ${n} token(s) suspeito(s), sem preço conhecido (em geral airdrops de spam): fora do total`,
            method: 'Mercado: o que o preço fez com as moedas que você tinha, sem contar o que entrou e saiu (taxas incluídas); % pelo método Modified Dietz. Saldos da blockchain (Bitcoin: mempool.space; EVM: Blockscout; Solana: o RPC, transação por transação). Tokens: pelas transferências, com o preço pelo contrato na DefiLlama (um token cujo saldo muda sem transferência, como um rebase, fica fora do histórico). Preços: o fechamento diário da Binance (moedas) e da DefiLlama (tokens).',
            out: 'Fora do gráfico e da variação do período:', outCount: (n) => `${n} posição(ões) fora do gráfico e da variação do período`, outCols: { wallet: 'carteira', where: 'redes / tokens', usd: 'valor agora', why: 'motivo' }, covered: 'Histórico capturado:', coveredHint: 'A parte do valor de agora cujo histórico está no gráfico e na variação do período', outValue: (out, total) => `(${out} de ${total} fora do gráfico)`, reread: 'Reler históricos', rereadHint: 'Lê de novo o histórico de cada moeda e token, nas redes (uma rede cujo explorer pede chave precisa da wallets.blockscout.key)', rereading: (done, total) => `Lendo os históricos: ${done} de ${total}`, reasons: { needsKey: () => 'o explorer da rede pede uma chave: configure wallets.blockscout.key (grátis em dev.blockscout.com)', loading: (d) => `ainda buscando o histórico na rede, um pouco a cada minuto${d ? ` (já desde ${d})` : ''}`, daily: (d) => `sem histórico público de saldo: vale a partir das leituras do bot${d ? `, desde ${d}` : ' (nenhuma ainda)'}`, history: (d) => `o histórico lido só vai até ${d ?? '?'}`, price: () => 'sem preço no início do período', error: () => 'não deu para ler o histórico agora', inconsistent: () => 'o saldo muda sem transferências (rebase ou taxa): sem histórico exato' },
            unpriced: (list) => `Sem preço agora (fora do total): ${list}`,
            masked: 'Valores ocultos: 👁️ Mostrar valores no topo.', loading: 'Lendo o histórico nas blockchains…', none: 'Sem histórico no período.', listTitle: 'Carteiras', chartLabel: 'Valor total no período' }
    }
};

const CT = () => (state.lang === 'pt' ? CRYPTO_TEXT.pt : CRYPTO_TEXT.en);
const cryptoUi = { tab: 'report', wallet: null, days: 30, direction: '', mask: true, period: 30, hideSpam: true, hideDust: true, group: null, chain: '', q: '', walletTab: 'tokens' };
// Masked (like /defi -mask): amounts, balances, values and addresses become *, keeping the format; the HF, LTV,
// oracle and liquidation prices, the range and the fees to collect stay
const cryptoMask = (text) => (cryptoUi.mask ? String(text).replace(/[0-9]/g, '*') : text);
const cryptoMaskAddress = (a) => (cryptoUi.mask && a ? a.replace(/^(0x)?(.*)$/, (_, p, rest) => (p ?? '') + rest.replace(/[0-9a-zA-Z]/g, '*')) : a);
const cryptoShort = (a) => cryptoMaskAddress(a && a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '');
// A price in USD ($) or in a token (Morpho: the loan token per collateral token)
const cryptoPrice = (v, unit) => (unit === 'USD' ? cryptoUsdPlain(v)
    : `${Number(v).toLocaleString('en-US', { maximumSignificantDigits: Math.abs(v) >= 1 ? undefined : 6, maximumFractionDigits: 2 })} ${unit}`);
const cryptoUsdPlain = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const cryptoUsd = (v) => cryptoMask(cryptoUsdPlain(v));
const cryptoApy = (v) => (v == null ? '—' : `${(v * 100).toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
// The interest (what a loan earns and costs) stays visible with Show values off: it says the cost, not your balance
const cryptoInterestUsd = (v) => cryptoUsdPlain(v);
const cryptoInterestSigned = (v) => (v == null ? '—' : `${v < 0 ? '−' : '+'}${cryptoUsdPlain(Math.abs(v))}`);

/*
 * The interest of a loan (a part or the whole registration): each asset with its rate and what it earns or costs by
 * year, then the net, by month, on the net, how much of the debt's interest the supplied pays, and the rewards apart
 */
function cryptoInterest(x, key, { withSum = true } = {}) {
    const C = CT();
    const T = C.rates;
    if (x.interestUsd == null) return null;
    const row = (a, debt) => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': `${debt ? 1 : 0} ${a.symbol}` }, a.symbol, el('span', { class: 'muted' }, debt ? ` · ${T.debt}` : a.collateral ? ` · ${T.collateral}` : '')),
        el('td', { class: 'nowrap', 'data-sort': a.usd ?? '' }, cryptoUsd(a.usd)),
        el('td', { class: `nowrap ${debt ? 'crypto-out' : ''}`, 'data-sort': a.apy ?? '', title: a.netApy != null && a.apy != null && Math.abs(a.netApy - a.apy) > 1e-6 ? T.withRewards(cryptoApy(a.netApy)) : '' }, cryptoApy(a.apy)),
        el('td', { class: 'nowrap', 'data-sort': a.apy != null && a.usd != null ? (debt ? -1 : 1) * a.usd * a.apy : '' },
            a.apy != null && a.usd != null ? cryptoInterestSigned((debt ? -1 : 1) * a.usd * a.apy) : '—'));
    const rows = [...(x.supplied ?? []).filter(a => a.usd > 0).map(a => row(a, false)), ...(x.owed ?? []).filter(a => a.usd > 0).map(a => row(a, true))];
    return el('div', { class: 'crypto-interest', title: T.hint },
        rows.length ? sortableTable(el('table', { class: 'crypto-prices crypto-rates' },
            el('thead', {}, el('tr', {}, Object.values(T.cols).map(h => el('th', {}, h)))), el('tbody', {}, rows)), key) : null,
        withSum ? cryptoInterestSum(x) : null);
}

// The interest of a part in a line (what is supplied earns − what the debt costs, by year) and what it means
function cryptoInterestSum(x) {
    const T = CT().rates;
    if (x.interestUsd == null) return null;
    const facts = [
        x.netApy != null ? T.netApy(cryptoApy(x.netApy)) : null,
        T.month(cryptoInterestSigned(x.interestUsd / 12)),
        x.carry != null ? T.carry(`${Math.round(x.carry * 100)}%`) : null
    ].filter(Boolean).join(' · ');
    return el('div', { class: 'crypto-interest', title: T.hint },
        el('div', {}, el('strong', { class: x.interestUsd < 0 ? 'crypto-out' : 'crypto-in' }, T.line(cryptoInterestUsd(x.yieldUsd), cryptoInterestUsd(x.costUsd), cryptoInterestSigned(x.interestUsd)))),
        el('div', { class: 'muted' }, facts),
        x.rewardsUsd ? el('div', { class: 'muted' }, T.rewards(cryptoInterestUsd(x.rewardsUsd))) : null,
        x.partial ? el('div', { class: 'warning-text' }, `⚠️ ${T.partial}`) : null);
}
// Morpho: the price as its oracle gives it (in the loan token), on hover over the US$
function cryptoNativeTip(o, key) {
    const n = o.native;
    if (!n || n[key] == null) return {};
    return { class: `${key === 'liquidation' ? 'hf-bad ' : ''}crypto-native`, title: CT().nativeTip(cryptoPrice(n[key], n.unit), n.unit, `$${Number(n.rate).toFixed(4)}`) };
}
// An amount, never in scientific notation (1e-7 is 0.0000001; below a satoshi, <0.00000001); not a number: —
function cryptoNumber(n) {
    const v = Number(n);
    if (n == null || !Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a < 1e-8) return v > 0 ? '<0.00000001' : '>-0.00000001';
    if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (a >= 1) return v.toLocaleString('en-US', { maximumFractionDigits: 4, useGrouping: false });
    return v.toLocaleString('en-US', { maximumSignificantDigits: 4, useGrouping: false });
}
const cryptoAmount = (n) => cryptoMask(cryptoNumber(n));
const cryptoDest = (list) => (list ?? []).map(d => d.name || d.email || d.id).join(', ');

// "Show values" is kept while you move around the interface; the login screen (logout or an expired session)
// hides them again, like the spam
window.addEventListener('zapbot:login', () => {
    cryptoUi.mask = true;
    cryptoUi.hideSpam = true;
    cryptoUi.hideDust = true;
});

// tab: the one to open (a link to the price alerts); none: the last one seen
async function showCrypto(content, tab = null) {
    if (tab && CT().tabs[tab]) cryptoUi.tab = tab;
    await cryptoPage(content);
}

/*
 * The whole of Finance in a PDF: Report, Wallets, DeFi and Alerts drawn one after the other in a page made for
 * printing, with a header (the instance, when, whether the values are hidden), and the browser's "Save as PDF" with the
 * name ready: ZapBot_Web_FinanceReport-<label>-YYYYMMDD-HHMM-<id>.pdf. Show values counts: hidden, the PDF too.
 */
async function cryptoPdf() {
    const C = CT();
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const id = Math.random().toString(16).slice(2, 6);
    const label = String(state.label ?? '').normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
    const name = ['ZapBot_Web_FinanceReport', label, stamp, id].filter(Boolean).join('-');
    const sheet = el('div', { class: 'print-report' });
    const part = (title) => { const box = el('div', { class: 'print-part' }); sheet.append(el('h2', { class: 'print-title' }, title), box); return box; };
    sheet.append(el('div', { class: 'print-head' },
        el('h1', {}, `📈 ${C.pdf.title}`),
        el('div', { class: 'muted' }, [state.label ? `🏷️ ${state.label}` : null, `🕐 ${now.toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US')}`, `#${id}`,
            cryptoUi.mask ? `🙈 ${C.pdf.masked}` : `👁️ ${C.pdf.shown}`].filter(Boolean).join(' · '))));
    document.body.append(sheet);
    const noop = () => {};
    const done = await busyWhile(C.pdf.making, async () => {
        await cryptoReport(part(C.tabs.report), noop);
        await cryptoWallets(part(C.tabs.wallets), noop);
        await cryptoDefi(part(C.tabs.defi), noop);
        await showList(part(C.tabs.alerts), 'alerts');
        return true;
    });
    if (!done) { sheet.remove(); return; }
    const title = document.title;
    const restore = () => { document.title = title; document.body.classList.remove('printing'); sheet.remove(); };
    window.addEventListener('afterprint', restore, { once: true });
    document.title = name; // the browser suggests the PDF's name from it
    document.body.classList.add('printing');
    window.print();
}

async function cryptoPage(content) {
    const C = CT();
    const body = el('div', { class: 'crypto-body' });
    const alertsTab = cryptoUi.tab === 'alerts';
    const tabs = el('div', { class: 'flow-tabs' }, Object.entries(C.tabs).map(([key, label]) =>
        el('button', { class: `btn${cryptoUi.tab === key ? ' on' : ''}`, onclick: () => { cryptoUi.tab = key; cryptoPage(content); } }, label)));
    content.replaceChildren(el('div', { class: 'page crypto-page' },
        el('div', { class: 'page-head' }, el('h2', {}, `📈 ${C.title}`), el('div', { class: 'toolbar-inline' },
            // the price alerts show market prices, not your money: nothing to hide there
            alertsTab ? null : el('button', { class: `btn${cryptoUi.mask ? ' on' : ''}`, title: C.maskHint, onclick: () => { cryptoUi.mask = !cryptoUi.mask; cryptoPage(content); } },
                cryptoUi.mask ? `👁️ ${C.unmask}` : `🙈 ${C.mask}`),
            el('button', { class: 'btn', title: C.pdf.hint, onclick: cryptoPdf }, `⬇ ${C.pdf.button}`),
            el('button', { class: 'btn', onclick: () => cryptoPage(content) }, `↻ ${T.refresh}`))),
        el('p', { class: 'muted' }, C.subtitle), tabs, body));
    fill(body, loadBar(C.reading));
    if (alertsTab) await showList(body, 'alerts'); // the price alerts of /crypto and /stocks (app.js)
    else if (cryptoUi.tab === 'wallets') await cryptoWallets(body, () => cryptoPage(content));
    else if (cryptoUi.tab === 'report') await cryptoReport(body, () => cryptoPage(content));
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
        const prices = (x) => ((x.prices ?? []).length ? sortableTable(el('table', { class: 'crypto-prices' },
            el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, C.oracle), el('th', {}, C.liquidation))),
            el('tbody', {}, x.prices.map(o => el('tr', {},
                el('td', {}, o.symbol),
                el('td', cryptoNativeTip(o, 'price'), cryptoPrice(o.price, o.unit)),
                el('td', { class: 'hf-bad', ...cryptoNativeTip(o, 'liquidation') }, o.liquidation != null ? cryptoPrice(o.liquidation, o.unit) : '—'))))), 'crypto-prices') : null);
        // with one part, its interest and its joint liquidation go to the foot of the card (the same height in each card)
        const single = (s.parts ?? []).length === 1;
        const joint = (x) => (x.jointDrop != null && (x.prices ?? []).some(o => o.liquidation != null) ? el('div', { class: 'muted crypto-joint', title: C.jointHint }, C.joint(x.jointDrop)) : null);
        const part = (x) => el('div', { class: 'crypto-part' },
            el('div', { class: 'crypto-part-name' }, x.name),
            el('div', { class: 'crypto-minis' },
                cryptoMini('HF', x.hf == null ? '∞' : Number(x.hf).toFixed(2), cryptoHfClass(x.hf)),
                x.ltv != null ? cryptoMini('LTV', `${(x.ltv * 100).toFixed(2)}%`) : null,
                cryptoMini(C.net, cryptoUsd(x.netUsd))),
            ...(x.owed ?? []).map(o => el('div', { class: 'crypto-owed', title: C.owedHint },
                `${C.owed}: `, el('strong', {}, `${cryptoAmount(o.qty)} ${o.symbol}`), o.usd != null ? ` (${cryptoUsd(o.usd)})` : '')),
            prices(x),
            cryptoInterest(x, 'crypto-rates', { withSum: !single }),
            single ? null : joint(x));
        const status = el('div', { class: 'crypto-status' },
            el('div', { class: `crypto-hf ${cryptoHfClass(hf)}` }, el('span', { class: 'muted' }, C.hf), el('strong', {}, hf == null ? C.noDebt : Number(hf).toFixed(2))),
            s.netUsd != null ? el('div', {}, `${C.net}: ${cryptoUsd(s.netUsd)}`) : null,
            supplied != null ? el('div', {}, `${C.supplied}: ${cryptoUsd(supplied)} · ${C.borrowed}: ${cryptoUsd(s.borrowedUsd)}`) : null,
            s.interestUsd != null && (s.parts ?? []).length > 1 ? el('div', { title: C.rates.hint },
                `${C.rates.stat}: `, el('strong', { class: s.interestUsd < 0 ? 'crypto-out' : 'crypto-in' }, cryptoInterestSigned(s.interestUsd)), s.netApy != null ? ` · ${C.rates.netApy(cryptoApy(s.netApy))}` : '') : null,
            ...(s.parts ?? []).map(part),
            s.failures ? el('div', { class: 'warning' }, C.failures(s.failures)) : null);
        const [only] = s.parts ?? [];
        const foot = single ? [cryptoInterestSum(only), joint(only)].filter(Boolean) : [];
        if (foot.length) status.cardSum = el('div', { class: 'crypto-card-sum' }, foot);
        return status;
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
        x.price != null ? sortableTable(el('table', { class: 'crypto-prices' },
            el('thead', {}, el('tr', {}, el('th', {}, cryptoIsDollar(x.unit) ? '' : C.inUnit(x.unit)), el('th', {}, C.now), x.lower != null ? el('th', {}, C.min) : null, x.upper != null ? el('th', {}, C.max) : null)),
            el('tbody', {}, el('tr', {}, el('td', {}, x.name.split('/')[0]),
                el('td', {}, cryptoPairPrice(x.price, x.unit)),
                x.lower != null ? el('td', {}, cryptoPairPrice(x.lower, x.unit)) : null,
                x.upper != null ? el('td', {}, cryptoPairPrice(x.upper, x.unit)) : null))), 'crypto-range') : null);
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

// The forms of a DeFi registration (add, edit): the DeFi tab and a wallet's DeFi tab
function cryptoDefiForms(data, refresh) {
    const C = CT();
    const protocolName = (k) => data.protocols.find(p => p.key === k)?.name ?? k;
    const describe = (p) => `#${p.n} ${protocolName(p.protocol)} · ${p.name || cryptoShort(p.wallet || p.address)}`;
    const add = (values = {}) => openForm({
        title: `＋ ${C.addPosition}`,
        fields: [{ name: 'protocol', label: C.protocol, type: 'select', options: data.protocols.map(p => [p.key, `${p.name} (${p.chain})`]) },
            { name: 'wallet', label: C.wallet, type: 'text', placeholder: '0x…' }, { name: 'address', label: C.address, type: 'text' },
            { name: 'nft', label: C.nft, type: 'text' }, { name: 'pool', label: C.pool, type: 'text' }, { name: 'name', label: C.name, type: 'text' }],
        values, submitLabel: `＋ ${C.addPosition}`,
        onSubmit: async (b) => {
            const r = await manage({ section: 'defi', op: 'add', ...b });
            if (!r.error) { await manage({ section: 'defi', op: 'refresh', id: r.id }); refresh(); }
            return r;
        }
    });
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
    return { add, edit, describe, protocolName };
}

async function cryptoDefi(body, refresh) {
    const C = CT();
    const data = await (await api('/api/crypto/defi')).json();
    if (barCancelled(body)) return;
    const protocolName = (k) => data.protocols.find(p => p.key === k)?.name ?? k;
    const describe = (p) => `#${p.n} ${protocolName(p.protocol)} · ${p.name || cryptoShort(p.wallet || p.address)}`;
    const run = async (b) => { const r = await manage(b); if (r.error) messageBox(r.error); return r; };

    const forms = cryptoDefiForms(data, refresh);
    const add = () => forms.add();
    const readAll = async () => {
        await busyWhile(C.reading, async () => { for (const p of data.positions) await manage({ section: 'defi', op: 'refresh', id: p.id }); });
        refresh();
    };
    const edit = forms.edit;

    const card = (p) => el('div', { class: `card crypto-card proto-${p.protocol}${p.status?.inRange === false || (p.alertHf && p.status?.hf != null && p.status.hf < p.alertHf) ? ' alarm' : ''}` },
        // three rows shared with the other cards of the row (CSS subgrid): the body, the interest, the alerts
        ...(() => {
            const status = cryptoStatus(p);
            return [el('div', { class: 'crypto-card-main' },
                el('div', { class: 'crypto-card-head' },
                    el('span', { class: 'crypto-proto' }, protocolName(p.protocol)),
                    el('strong', { class: 'crypto-card-name' }, p.name || cryptoShort(p.wallet || p.address)),
                    p.auto ? el('span', { class: 'muted', title: C.fromWallet }, '🔗') : null,
                    el('span', { class: 'muted' }, `#${p.n}`)),
                el('div', { class: 'muted crypto-addr', title: cryptoUi.mask ? '' : p.wallet || p.address }, cryptoShort(p.wallet || p.address)),
                status), status.cardSum ?? el('div', { class: 'crypto-card-sum empty' })];
        })(),
        el('div', { class: 'crypto-card-bottom' },
        el('div', { class: 'crypto-alerts' },
            el('button', { class: 'chip chip-toggle', title: C.toggleAlert, onclick: async () => { const r = await busyWhile(null, () => manage({ section: 'defi', op: 'edit', id: p.id, alert: !p.alert })); if (r.error) messageBox(r.error); refresh(); } }, p.alert ? C.alertOn : C.alertOff),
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
    // with /wallet wallets: each wallet's cards together (the first one's order)
    const owners = [...new Set(data.positions.map(p => p.owner?.id ?? null))];
    const byOwner = (list) => owners.flatMap(id => list.filter(p => (p.owner?.id ?? null) === id));
    const lending = byOwner(data.positions.filter(p => p.kind === 'lending'));
    const liquidity = byOwner(data.positions.filter(p => p.kind !== 'lending'));
    const stat = (label, value, cls = '') => el('div', { class: 'crypto-stat' }, el('span', { class: 'muted' }, label), el('strong', { class: cls }, value));
    const total = (list, key) => list.reduce((s, p) => s + (Number(p.status?.[key] ?? (key === 'suppliedUsd' ? p.status?.providedUsd : null)) || 0), 0);
    const hfs = lending.map(p => p.status?.hf).filter(v => v != null);
    const lowest = hfs.length ? Math.min(...hfs) : null;
    const read = liquidity.filter(p => p.status && !p.status.error && p.status.inRange != null);
    const inRange = read.filter(p => p.status.inRange).length;
    const section = (icon, title, stats, list) => el('section', { class: 'crypto-section' },
        el('div', { class: 'crypto-section-head' }, el('h3', {}, `${icon} ${title}`, el('span', { class: 'muted' }, ` · ${list.length}`)), el('div', { class: 'crypto-stats' }, stats)),
        el('div', { class: 'crypto-cards' }, list.map(card)));

    const readButton = el('button', { class: 'btn', onclick: (e) => readAll() }, `↻ ${C.readAll}`);
    body.replaceChildren(...[
        el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addPosition}`), data.positions.length ? readButton : null),
        data.positions.length ? null : el('div', { class: 'empty' }, C.noPositions),
        data.emptyLinked?.length ? el('div', { class: 'muted crypto-linked-empty' }, C.emptyLinked(Object.entries(data.emptyLinked.reduce((n, p) => {
            const name = protocolName(p.protocol);
            n[name] = (n[name] ?? 0) + 1;
            return n;
        }, {})).map(([name, n]) => `${name} (${n})`).join(', '))) : null,
        lending.length ? section('🏦', C.lendingTitle, [
            stat(C.net, cryptoUsd(total(lending, 'netUsd'))),
            stat(C.supplied, cryptoUsd(total(lending, 'suppliedUsd'))),
            stat(C.owedTotal, cryptoUsd(total(lending, 'borrowedUsd'))),
            stat(C.lowestHf, lowest == null ? '∞' : lowest.toFixed(2), cryptoHfClass(lowest)),
            lending.some(p => p.status?.interestUsd != null) ? stat(C.rates.stat, cryptoInterestSigned(total(lending, 'interestUsd')), total(lending, 'interestUsd') < 0 ? 'crypto-out' : 'crypto-in') : null
        ].filter(Boolean), lending) : null,
        liquidity.length ? section('💧', C.liquidityTitle, [
            stat(C.inRangeStat, read.length ? `${inRange}/${read.length}` : '—', !read.length ? '' : inRange === read.length ? 'hf-ok' : 'hf-bad'),
            stat(C.valueTotal, cryptoUsd(total(liquidity, 'valueUsd'))),
            stat(C.fees, cryptoUsdPlain(total(liquidity, 'feesUsd')))
        ], liquidity) : null
    ].filter(Boolean));
}

/* the wallets */

// Marks (or unmarks) a token as spam, then shows everything again
async function cryptoMarkSpam(chain, token, spam, refresh) {
    const r = await busyWhile(null, () => manage({ section: 'wallet', op: 'spam', chain, token, spam }));
    if (r.error) messageBox(r.error); else refresh();
}

// The suspicious tokens (without a known price): hidden or shown at once, without reading again (a class on the tab)
function cryptoSpamToggle(body) {
    const C = CT();
    body.classList.toggle('hide-spam', cryptoUi.hideSpam);
    return el('label', { class: 'check crypto-spam-toggle', title: C.hideSpamHint },
        el('input', { type: 'checkbox', checked: cryptoUi.hideSpam, onchange: (e) => {
            cryptoUi.hideSpam = e.target.checked;
            body.classList.toggle('hide-spam', cryptoUi.hideSpam);
            for (const box of body.querySelectorAll('.crypto-spam-toggle input')) box.checked = cryptoUi.hideSpam;
        } }),
        el('span', {}, C.hideSpam));
}

/*
 * The wallets, like a wallet app: the list of the wallets on the side (one for each address: an EVM one on all its
 * chains is one wallet) and the chosen one in the middle: its total, the change of 24 h and the chart, what came in and
 * went out in 30 days, the last movement, the alert and its actions; then its tokens (each coin and token of each chain,
 * with its icon) by chain and by a search, or its transactions.
 */
async function cryptoWallets(body, refresh) {
    const C = CT();
    const data = await (await api('/api/crypto/wallets')).json();
    if (barCancelled(body)) return;
    cryptoUi.chains = Object.fromEntries(data.chains.map(c => [c.key, c.name]));
    const add = () => openForm({
        title: `＋ ${C.addWallet}`,
        fields: [{ name: 'chain', label: C.chain, type: 'select', options: [['', `🔎 ${C.autoChain}`], ...data.chains.map(c => [c.key, `${c.icon} ${c.name} (${c.symbol})`])] },
            { name: 'address', label: C.walletAddress, type: 'text', required: true }, { name: 'name', label: C.name, type: 'text' }],
        submitLabel: `＋ ${C.addWallet}`,
        onSubmit: async (b) => {
            const r = await manage({ section: 'wallet', op: 'add', ...b });
            if (!r.error) {
                messageBox([r.chains?.length > 1 || !b.chain ? C.addedOn(r.chains.join(', ')) : null, r.read ? C.added(r.added) : C.addedFail(r.error),
                    r.unused ? C.evmUnused : null, r.unknown?.length ? C.evmUnknown(r.unknown.join(', ')) : null].filter(Boolean).join('\n'));
                refresh();
            }
            return r;
        }
    });
    // the answer of a search on every EVM chain: where it was added, or that there was none; what could not be checked
    const evmDone = (r) => {
        messageBox([r.chains.length ? C.evmAdded(r.chains.join(', ')) : C.evmNothing, r.unknown.length ? C.evmUnknown(r.unknown.join(', ')) : null].filter(Boolean).join('\n'));
        refresh();
    };
    const checkAll = async () => {
        const r = await busyWhile(C.reading, () => manage({ section: 'wallet', op: 'check' }));
        messageBox(r.error ?? [C.checked(r.added), r.found?.length ? C.evmFound(r.found.join(', ')) : null, ...(r.errors ?? [])].filter(Boolean).join('\n'));
        refresh();
    };

    // a wallet: its settings are of the address (the server saves them on every chain of it)
    const groups = data.groups ?? [];
    const label = (g) => g.name || cryptoShort(g.address);
    const edit = (g) => openForm({
        title: `${C.edit} · ${label(g)}`,
        fields: [{ name: 'name', label: C.name, type: 'text' }, { name: 'alert', label: C.walletAlert, type: 'checkbox' },
            { name: 'minUsd', label: C.minUsd, type: 'text' }, { name: 'recipients', label: C.recipients, type: 'people' },
            ...(g.evm ? [{ name: 'everyEvm', label: C.everyEvm, type: 'checkbox' }] : []),
            ...(g.defiChain ? [{ name: 'defi', label: C.defiIn, type: 'checkbox' }] : [])],
        values: { name: g.name ?? '', alert: g.alert, defi: g.defi, minUsd: String(g.minUsd ?? 0), recipients: g.recipients, everyEvm: false },
        onSubmit: async (b) => {
            const send = () => manage({ section: 'wallet', op: 'edit', id: g.ids[0], ...b });
            const r = await (b.everyEvm ? busyWhile(C.evmSearching, send) : send());
            if (!r.error) { if (b.everyEvm) evmDone(r); else refresh(); }
            return r;
        }
    });
    const read = async (g) => {
        const r = await busyWhile(C.reading, () => manage({ section: 'wallet', op: 'check', ids: g.ids }));
        messageBox(r.error ?? [C.checked(r.added), ...(r.errors ?? [])].join('\n'));
        refresh();
    };
    const everyEvm = async (g) => {
        const r = await busyWhile(C.evmSearching, () => manage({ section: 'wallet', op: 'evm', id: g.ids[0] }));
        if (r.error) messageBox(r.error); else evmDone(r);
    };
    const remove = (g) => confirmBox({ title: C.remove, text: C.removeWallet(label(g)), action: async () => {
        const r = await manage({ section: 'wallet', op: 'deleteAddress', id: g.ids[0] });
        if (!r.error) { cryptoUi.group = null; refresh(); }
        return r;
    } });
    const bell = (g) => el('button', { class: 'bell', title: g.alert ? C.alertOn : C.alertOff, onclick: async () => {
        const r = await busyWhile(null, () => manage({ section: 'wallet', op: 'edit', id: g.ids[0], alert: !g.alert }));
        if (r.error) messageBox(r.error); else refresh();
    } }, g.alert ? '🔔' : '🔕');
    // in /defi or not: its Aave, Morpho, Project X and Orca read with no registration
    const defiChip = (g) => el('button', { class: `chip chip-toggle${g.defi ? ' on' : ''}`, title: g.defi ? C.defiIn : C.defiOut, onclick: async () => {
        const r = await busyWhile(null, () => manage({ section: 'wallet', op: 'edit', id: g.ids[0], defi: !g.defi }));
        if (r.error) messageBox(r.error); else refresh();
    } }, g.defi ? '🔗 DeFi' : C.noDefi);

    // the side: one card for each wallet (its chains, name, address and total)
    const list = el('aside', { class: 'wallet-list' }, groups.map(g => {
        const pick = () => { cryptoUi.group = g.key; cryptoUi.chain = ''; cryptoUi.q = ''; draw(); };
        const card = el('div', { class: `wallet-card${g.alert ? '' : ' flow-off'}`, role: 'button', tabindex: '0', 'data-key': g.key, onclick: (e) => { if (!e.target.closest('button')) pick(); },
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } } },
            cryptoChainStack(g.chains),
            el('div', { class: 'wallet-card-text' },
                el('b', { class: 'wallet-card-name', title: label(g) }, label(g)),
                el('div', { class: 'muted wallet-card-sub' }, el('span', { title: cryptoUi.mask ? '' : g.address }, cryptoShort(g.address)), cryptoCopy(g.address, C),
                    el('span', { class: 'wallet-card-usd' }, cryptoUsd(g.totalUsd)))));
        return card;
    }));

    const panel = el('div', { class: 'wallet-main' });
    const draw = () => {
        const g = groups.find(x => x.key === cryptoUi.group) ?? groups[0];
        cryptoUi.group = g.key;
        if (cryptoUi.chain && !g.chains.some(c => c.chain === cryptoUi.chain)) cryptoUi.chain = '';
        for (const card of list.children) card.classList.toggle('on', card.dataset.key === g.key);
        const errors = g.chains.filter(c => c.error);
        const last = g.last;
        const change = el('span', { class: 'wallet-change muted' });
        const chart = el('div', { class: 'wallet-chart' });
        const strip = el('div', { class: 'wallet-strip' },
            el('span', { title: C.moves30(g.count30) }, el('span', { class: 'muted' }, '30 d: '),
                el('span', { class: 'crypto-in' }, `+${cryptoUsd(g.in30)}`), el('span', { class: 'muted' }, ' / '), el('span', { class: 'crypto-out' }, `−${cryptoUsd(g.out30)}`),
                g.count30 ? el('span', { class: 'muted' }, ` · ${g.count30}`) : null),
            el('span', { class: 'wallet-dot muted' }, '·'),
            el('span', {}, el('span', { class: 'muted' }, `${C.lastMove}: `), last
                ? [`${last.direction === 'in' ? '🟢' : last.direction === 'out' ? '🔴' : '⚪'} ${cryptoAmount(last.amount)} ${last.asset}`,
                    el('span', { class: 'muted' }, ` · ${cryptoUi.chains[last.chain] ?? last.chain} · ${fmtFull(last.at)}`)]
                : '—'),
            el('span', { class: 'wallet-dot muted' }, '·'),
            bell(g),
            g.defiChain ? defiChip(g) : null,
            errors.length ? el('span', { class: 'flow-warn', title: errors.map(c => `${c.name}: ${c.error}`).join('\n') }, '⚠️') : null,
            cryptoRowMenu(C.more, [
                ['✏️', C.edit, () => edit(g)],
                ['↻', C.check, () => read(g)],
                ...(g.evm ? [['🔎', C.everyEvmMenu, () => everyEvm(g)]] : []),
                ['🗑️', C.remove, () => remove(g)]]));
        const head = el('div', { class: 'wallet-head' },
            el('div', { class: 'wallet-head-main' },
                el('div', { class: 'wallet-title' }, el('b', {}, label(g)),
                    el('a', { href: g.url, target: '_blank', rel: 'noopener', class: 'link wallet-address', title: cryptoUi.mask ? '' : g.address }, cryptoShort(g.address)),
                    cryptoCopy(g.address, C)),
                el('div', { class: 'wallet-total' }, el('span', { class: 'wallet-total-usd', title: g.defiIds?.length && !cryptoUi.mask ? C.totalSplit(cryptoUsd(g.tokensUsd), cryptoUsd(g.defiUsd)) : '' }, cryptoUsd(g.totalUsd)), change),
                strip),
            chart);
        const tab = cryptoUi.walletTab ?? 'tokens';
        const tabs = el('div', { class: 'wallet-tabs' }, [['tokens', C.tokensTitle], ['defi', C.defiTab], ['moves', C.transactions], ['approvals', C.approvalsTab]].map(([key, text]) =>
            el('button', { class: `wallet-tab${tab === key ? ' on' : ''}`, 'data-tab': key, onclick: () => { cryptoUi.walletTab = key; draw(); } }, text)));
        const content = el('div', { class: 'wallet-content' });
        panel.replaceChildren(head, tabs, content);
        const cells = tab === 'tokens' ? cryptoWalletAssets(g, content, body, refresh) : null;
        if (tab === 'moves') {
            cryptoUi.wallet = g.ids.join(',');
            cryptoHistory(content, { embedded: true });
        } else if (tab === 'defi') cryptoWalletDefi(g, content, refresh);
        else if (tab === 'approvals') cryptoWalletApprovals(g, content);
        // the change of 24 h, the chart and the change of each price: the summary of this wallet (it takes a moment)
        api(`/api/crypto/portfolio?days=30&ids=${g.ids.join(',')}`).then(r => (r.ok ? r.json() : null)).then(pf => {
            if (!pf || cryptoUi.group !== g.key || !panel.contains(change)) return;
            const pct = pf.change24h?.pct;
            if (pct != null) {
                change.textContent = `${cryptoPct(pct)} (24 h)`;
                change.className = `wallet-change ${cryptoTrend(pct)}`;
                change.title = C.change24Hint;
            }
            if (pf.series?.length > 1) {
                const drawn = cryptoChart(pf.series, C.pf);
                drawn.querySelector('svg').setAttribute('preserveAspectRatio', 'none');
                chart.replaceChildren(drawn);
            }
            for (const h of pf.holdings ?? []) {
                const cell = cells?.get(`${h.id}:${h.token ?? ''}`);
                if (!cell || h.change24h == null) continue;
                cell.textContent = ` ${h.change24h > 0 ? '+' : ''}${h.change24h.toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
                cell.className = `wallet-ch ${cryptoTrend(h.change24h)}`;
            }
        }).catch(() => {});
    };

    const checkButton = el('button', { class: 'btn', onclick: () => checkAll() }, `↻ ${C.checkAll}`);
    // ⋯ by Read all now: the actions on every wallet at once (every EVM address on every EVM chain it is used on)
    const evmAddresses = groups.filter(g => g.evm).length;
    const allMenu = evmAddresses ? cryptoRowMenu(C.more, [['🔎', C.everyEvmAll, () => confirmBox({
        title: `🔎 ${C.everyEvmAll}`, text: C.everyEvmAllText(evmAddresses), submitLabel: T.contact.yes, cancelLabel: T.contact.no,
        action: async () => {
            const r = await busyWhile(C.evmSearching, () => manage({ section: 'wallet', op: 'evmAll' }));
            if (!r.error) evmDone(r);
            return r;
        }
    })]]) : null;
    if (allMenu) allMenu.classList.add('toolbar-menu');
    const summary = el('div', { class: 'crypto-portfolio' });
    body.replaceChildren(...[
        groups.length ? summary : null,
        el('div', { class: 'section-head' }, el('h3', {}, `👛 ${C.pf.listTitle}`),
            el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: add }, `＋ ${C.addWallet}`), groups.length ? checkButton : null, allMenu)),
        data.blockscout?.key && groups.some(g => g.evm) ? el('div', { class: 'muted crypto-subline crypto-credits', title: C.creditsHint },
            data.blockscout.credits != null ? C.credits(data.blockscout.credits.toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US'), Math.round(data.blockscout.everyMs / 60_000))
                : C.creditsUnknown(Math.round(data.blockscout.everyMs / 60_000)),
            data.blockscout.etherscan?.length ? C.etherscanBy(data.blockscout.etherscan.join(', ')) : '') : null,
        groups.length ? el('div', { class: 'wallet-layout' }, panel, list) : el('div', { class: 'empty' }, C.noWallets)].filter(Boolean));
    if (groups.length) {
        draw();
        cryptoPortfolio(summary, refresh);
    }
}

// An icon of the server (a coin, a chain, a token); none: the first letter in its place
const cryptoImg = (src, alt, cls) => el('img', { src, alt, title: alt, class: cls, loading: 'lazy', decoding: 'async',
    onerror: (e) => e.currentTarget.replaceWith(el('span', { class: `${cls} img-letter`, title: alt }, String(alt || '?').slice(0, 1).toUpperCase())) });

// The icons of the chains of a wallet, one over the other
const cryptoChainStack = (chains) => el('span', { class: 'chain-stack' },
    chains.slice(0, 4).map(c => cryptoImg(`/api/crypto/icon?chain=${c.chain}`, c.name, 'chain-img')),
    chains.length > 4 ? el('span', { class: 'chain-img img-letter' }, `+${chains.length - 4}`) : null);

// A button that copies an address
function cryptoCopy(address, C) {
    return el('button', { class: 'icon-btn wallet-copy', title: C.copyAddress, 'aria-label': C.copyAddress, onclick: async (e) => {
        e.stopPropagation();
        const button = e.currentTarget;
        try {
            await navigator.clipboard.writeText(address);
            button.textContent = '✓';
            setTimeout(() => { button.textContent = '⧉'; }, 1200);
        } catch {
            messageBox(address, C.copyAddress);
        }
    } }, '⧉');
}

// A price: cents from 1 up; below it, the significant digits ($0.0004)
const cryptoUnitPrice = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : cryptoMask(v >= 1 ? cryptoUsdPlain(v) : v > 0 && v < 1e-8 ? '<$0.00000001' : `$${Number(v).toLocaleString('en-US', { maximumSignificantDigits: 4 })}`));

/*
 * The tokens of a wallet: each coin and token of each chain (its icon with the chain's), the price (and its change in
 * 24 h, filled when the summary comes), the amount and the value; by chain and by a search, at once, without reading
 * again. The DeFi receipts in a line of their own (their value is in the DeFi tab); the suspicious ones hidden or shown
 * by the box. @returns the cells of the change of 24 h, by "<wallet id>:<token>" (the coin: "<id>:")
 */
function cryptoWalletAssets(g, box, body, refresh) {
    const C = CT();
    const defi = g.assets.filter(a => a.status === 'defi');
    const listed = g.assets.filter(a => a.status !== 'defi');
    const spam = listed.filter(a => a.status === 'unpriced').length;
    const cells = new Map();
    const rows = listed.map(a => {
        const ch = el('span', { class: 'wallet-ch' });
        cells.set(`${a.id}:${a.native ? '' : a.token}`, ch);
        const tr = el('tr', { class: a.status === 'unpriced' ? 'flow-off crypto-spam' : '' },
            el('td', { 'data-sort': a.symbol.toLowerCase() }, el('span', { class: 'tok-cell' },
                el('span', { class: 'tok-icon' }, cryptoImg(a.icon, a.symbol, 'tok-img'), cryptoImg(a.badge, a.chainName, 'tok-badge')),
                el('span', { class: 'tok-name' }, el('b', {}, a.symbol), el('span', { class: 'muted tok-chain' }, a.chainName)),
                a.status === 'unpriced' ? el('span', { class: 'spam-tag', title: a.reason ? C.treasons[a.reason] ?? a.reason : '' }, a.marked ? C.spamMarked : C.tstatus.unpriced) : null)),
            el('td', { class: 'nowrap', 'data-sort': a.price ?? '' }, cryptoUnitPrice(a.price), ch),
            el('td', { class: 'nowrap', 'data-sort': a.amount }, `${cryptoAmount(a.amount)} ${a.symbol}`),
            el('td', { class: 'nowrap num', 'data-sort': a.usd ?? '' }, a.usd != null && a.usd > 0 && a.usd < 0.01 ? cryptoMask('<$0.01') : cryptoUsd(a.usd)),
            el('td', { class: 'row-actions' }, a.native ? null : [
                a.url ? el('a', { href: a.url, target: '_blank', rel: 'noopener', class: 'icon-btn', title: cryptoUi.mask ? '' : a.token }, '🔗') : null,
                // a suspicious one (marked by hand or by the rules): not spam; any other: hide it as spam
                a.status === 'unpriced'
                    ? el('button', { class: 'crypto-hide crypto-show', title: C.unmarkSpam, onclick: () => cryptoMarkSpam(a.chain, a.token, false, refresh) }, C.notSpam)
                    : el('button', { class: 'crypto-hide', title: C.markSpam, onclick: () => cryptoMarkSpam(a.chain, a.token, true, refresh) }, C.hideToken)]));
        tr.dataset.chain = a.chain;
        tr.dataset.text = `${a.symbol} ${a.name ?? ''} ${a.token ?? ''} ${a.chainName}`.toLowerCase();
        return tr;
    });
    const nothing = el('div', { class: 'empty', hidden: true }, C.noMatch);
    const filter = () => {
        const q = (cryptoUi.q ?? '').trim().toLowerCase();
        let shown = 0;
        for (const tr of rows) {
            tr.hidden = Boolean((cryptoUi.chain && tr.dataset.chain !== cryptoUi.chain) || (q && !tr.dataset.text.includes(q)));
            if (!tr.hidden && !(cryptoUi.hideSpam && tr.classList.contains('crypto-spam'))) shown++;
        }
        nothing.hidden = shown > 0 || !rows.length;
    };
    const chainUsd = (chain) => listed.filter(a => a.chain === chain).reduce((n, a) => n + (a.usd ?? 0), 0);
    const select = el('select', { class: 'wallet-chain-select', 'aria-label': C.allChains, onchange: (e) => { cryptoUi.chain = e.target.value; filter(); } },
        el('option', { value: '' }, C.allChains),
        g.chains.map(c => el('option', { value: c.chain, selected: cryptoUi.chain === c.chain }, `${c.name} · ${cryptoUsd(chainUsd(c.chain))}`)));
    const search = el('input', { type: 'search', class: 'wallet-search', placeholder: `🔍 ${C.searchToken}`, 'aria-label': C.searchToken, value: cryptoUi.q ?? '',
        oninput: (e) => { cryptoUi.q = e.target.value; filter(); } });
    const spamBox = cryptoSpamToggle(body);
    spamBox.querySelector('input').addEventListener('change', filter);
    const showSpam = () => { for (const input of document.querySelectorAll('.crypto-spam-toggle input')) { input.checked = false; input.dispatchEvent(new Event('change')); } };
    box.replaceChildren(...[
        el('div', { class: 'wallet-controls' }, el('span', { class: 'wallet-chain-pick' }, cryptoChainStack(g.chains), select), search, spamBox),
        rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', { class: 'wallet-tokens' },
            el('colgroup', {}, ['tok', 'price', 'amount', 'usd', 'act'].map(k => el('col', { class: `wcol-${k}` }))),
            el('thead', {}, el('tr', {}, Object.values(C.wcols).map(h => el('th', {}, h)))),
            el('tbody', {}, rows)), 'crypto-wallet-tokens')) : el('div', { class: 'empty' }, C.noTokens),
        nothing,
        defi.length ? el('div', { class: 'muted crypto-subline' }, C.defiTokens(defi.length, defi.map(a => `${a.symbol} (${a.chainName})`).join(', ')), ' · ',
            el('button', { class: 'linklike', onclick: () => document.querySelector('.wallet-tab[data-tab="defi"]')?.click() }, C.toDefi)) : null,
        spam ? el('div', { class: 'muted crypto-subline crypto-spam-note' }, C.spamHidden(spam), ' · ', el('button', { class: 'linklike', onclick: showSpam }, C.showSpamLink)) : null].filter(Boolean));
    filter();
    return cells;
}

/*
 * The icon of a token known only by its symbol (the DeFi positions): the wallet's own token of that symbol, a coin,
 * or the well-known token on Ethereum; none: the letter
 */
const CRYPTO_KNOWN_TOKENS = {
    WBTC: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', WETH: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', USDC: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    USDT: '0xdac17f958d2ee523a2206206994597c13d831ec7', CBBTC: '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf', DAI: '0x6b175474e89094c44da98b954eedeac495271d0f',
    WSTETH: '0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0', EURC: '0x1abaea1f7c830bd89acc67ec4af516284b1bc33c'
};
function cryptoSymbolIcon(g, symbol) {
    const s = String(symbol ?? '').toUpperCase();
    const own = g.assets.find(a => a.symbol?.toUpperCase() === s && a.status !== 'unpriced');
    if (own) return own.icon;
    if (['BTC', 'ETH', 'SOL', 'POL', 'MATIC'].includes(s)) return `/api/crypto/icon?coin=${s}`;
    return CRYPTO_KNOWN_TOKENS[s] ? `/api/crypto/icon?chain=eth&token=${CRYPTO_KNOWN_TOKENS[s]}` : `/api/crypto/icon?coin=${encodeURIComponent(s)}`;
}

const cryptoTokCell = (src, symbol, sub) => el('span', { class: 'tok-cell' }, el('span', { class: 'tok-icon tok-sm' }, cryptoImg(src, symbol, 'tok-img')),
    el('span', { class: 'tok-name' }, el('b', {}, symbol), sub ? el('span', { class: 'muted tok-chain' }, sub) : null));

/*
 * A wallet's DeFi (the way a wallet app shows it): the /defi registrations of its address, one card each on top, then
 * each protocol with its value and, by kind, the supplied and the borrowed (a loan) or each pool (liquidity). The DeFi
 * tab on top stays the full view (prices, liquidation, rates).
 */
async function cryptoWalletDefi(g, box, refresh) {
    const C = CT();
    const W = C.wd;
    box.replaceChildren(el('div', { class: 'muted' }, C.reading));
    const data = await (await api('/api/crypto/defi')).json();
    if (cryptoUi.group !== g.key || cryptoUi.walletTab !== 'defi') return;
    const forms = cryptoDefiForms(data, refresh);
    const owner = String(g.address).toLowerCase();
    const mine = data.positions.filter(p => String(p.wallet || p.address || '').toLowerCase() === owner);
    const add = el('button', { class: 'btn', onclick: () => forms.add({ wallet: g.evm ? g.address : '', address: g.evm ? '' : g.address }) }, `＋ ${W.add}`);
    if (!mine.length) {
        box.replaceChildren(el('div', { class: 'empty' }, W.none), el('div', { class: 'toolbar-inline' }, add));
        return;
    }
    const proto = (p) => data.protocols.find(x => x.key === p.protocol) ?? { name: p.protocol };
    const valueOf = (p) => {
        const s = p.status;
        if (!s || s.error) return null;
        if (p.kind === 'lending') return s.netUsd ?? ((s.suppliedUsd ?? s.providedUsd ?? 0) - (s.borrowedUsd ?? 0));
        return s.valueUsd == null ? null : s.valueUsd + (s.feesUsd ?? 0);
    };
    const title = (p) => p.name || proto(p).name;
    const icon = (p) => cryptoImg(`/api/crypto/icon?protocol=${p.protocol}`, proto(p).name, 'tok-img');
    const anchor = (p) => `wd-${p.id}`;

    const cards = el('div', { class: 'wd-cards' }, mine.map(p => el('button', { class: 'wd-card', onclick: () => document.getElementById(anchor(p))?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
        el('span', { class: 'tok-icon tok-sm' }, icon(p)),
        el('span', { class: 'tok-name' }, el('span', { class: 'muted' }, title(p)), el('b', {}, cryptoUsd(valueOf(p)))))));

    const amountRow = (a, sub) => el('tr', {},
        el('td', {}, cryptoTokCell(cryptoSymbolIcon(g, a.symbol), a.symbol, sub)),
        el('td', { class: 'nowrap' }, `${cryptoAmount(a.qty)} ${a.symbol}`),
        el('td', { class: 'nowrap num' }, cryptoUsd(a.usd)));
    const subhead = (cols) => el('tr', { class: 'wd-subhead' }, cols.map((h, i) => el('th', { class: i === cols.length - 1 ? 'num' : '' }, h)));
    const lending = (p, x) => {
        const supplied = (x.supplied ?? []).filter(a => Number(a.qty) || Number(a.usd));
        const owed = (x.owed ?? []).filter(a => Number(a.qty) || Number(a.usd));
        return el('div', { class: 'wd-block' },
            el('div', { class: 'wd-badges' }, el('span', { class: 'wd-badge' }, W.lending), x.name ? el('span', { class: 'muted' }, x.name) : null,
                el('span', { class: 'muted' }, `${W.hf}:`), el('strong', { class: cryptoHfClass(x.hf) }, x.hf == null ? '∞' : Number(x.hf).toFixed(2))),
            el('table', { class: 'wd-table' },
                el('colgroup', {}, ['tok', 'amount', 'usd'].map(k => el('col', { class: `wdcol-${k}` }))),
                el('tbody', {}, subhead([W.supplied, W.balance, W.usd]), supplied.map(a => amountRow(a, a.collateral ? C.rates.collateral : ''))),
                owed.length ? el('tbody', {}, subhead([W.borrowed, W.balance, W.usd]), owed.map(a => amountRow(a, ''))) : null),
            cryptoInterestSum(x));
    };
    const liquidity = (p, parts) => el('div', { class: 'wd-block' },
        el('div', { class: 'wd-badges' }, el('span', { class: 'wd-badge' }, W.liquidity), el('span', { class: 'muted' }, W.parts(parts.length))),
        el('table', { class: 'wd-table' },
            el('colgroup', {}, ['pool', 'bal', 'fees', 'lusd'].map(k => el('col', { class: `wdcol-${k}` }))),
            el('tbody', {}, subhead([W.pool, W.balance, W.fees, W.usd]), parts.map(x => {
                const [a, b] = String(x.name ?? '').split(/[/+ ]/).filter(Boolean);
                return el('tr', {},
                    el('td', {}, el('span', { class: 'tok-cell' },
                        el('span', { class: 'wd-pair' }, cryptoImg(cryptoSymbolIcon(g, a), a ?? '?', 'tok-img'), b ? cryptoImg(cryptoSymbolIcon(g, b), b, 'tok-img') : null),
                        el('span', { class: 'tok-name' }, el('b', {}, x.name ?? '—'),
                            x.inRange == null ? null : el('span', { class: `tok-chain ${x.inRange ? 'range-in' : 'range-out'}` }, x.inRange ? C.inRange : C.outRange))),
                    x.lower != null && x.upper != null && x.price != null ? cryptoRangeBar(x) : null),
                    el('td', {}, (x.amounts ?? []).map(t => el('div', { class: 'nowrap' }, `${cryptoAmount(t.qty)} ${t.symbol}`))),
                    el('td', {}, (x.fees ?? []).length ? x.fees.map(t => el('div', { class: 'nowrap' }, `${cryptoAmount(t.qty)} ${t.symbol}`)) : null,
                        x.feesUsd != null ? el('div', { class: 'muted nowrap' }, cryptoUsdPlain(x.feesUsd)) : null),
                    el('td', { class: 'nowrap num' }, cryptoUsd(x.valueUsd)));
            }))));

    const section = (p) => {
        const s = p.status;
        const P = proto(p);
        const body = !s ? el('div', { class: 'muted wd-block' }, C.notRead)
            : s.error ? el('div', { class: 'warning wd-block' }, `⚠️ ${s.error}`)
                : p.kind === 'lending' ? (s.parts ?? []).map(x => lending(p, x))
                    : (s.parts ?? []).length ? liquidity(p, s.parts) : el('div', { class: 'muted wd-block' }, C.positions(0));
        return el('section', { class: 'wd-proto', id: anchor(p) },
            el('div', { class: 'wd-head' },
                el('span', { class: 'tok-icon tok-sm' }, icon(p)),
                el('h3', {}, title(p), p.name && p.name !== P.name ? el('span', { class: 'muted' }, ` · ${P.name}`) : null),
                P.url ? el('a', { href: P.url, target: '_blank', rel: 'noopener', class: 'icon-btn', title: W.openApp }, '↗') : null,
                el('span', { class: 'row-actions' },
                    el('button', { class: 'icon-btn', title: C.refresh, onclick: async (e) => { e.currentTarget.disabled = true; const r = await manage({ section: 'defi', op: 'refresh', id: p.id }); if (r.error) messageBox(r.error); refresh(); } }, '↻'),
                    el('button', { class: 'icon-btn', title: C.toggleAlert, onclick: async () => { const r = await busyWhile(null, () => manage({ section: 'defi', op: 'edit', id: p.id, alert: !p.alert })); if (r.error) messageBox(r.error); refresh(); } }, p.alert ? '🔔' : '🔕'),
                    el('button', { class: 'icon-btn', title: C.edit, onclick: () => forms.edit(p) }, '✏️')),
                el('strong', { class: 'wd-value' }, cryptoUsd(valueOf(p)))),
            body,
            p.readAt ? el('div', { class: 'muted wd-read' }, `${C.readAt} ${fmtFull(p.readAt)}`) : null);
    };
    box.replaceChildren(cards, ...mine.map(section),
        el('div', { class: 'toolbar-inline wd-foot' }, add, el('span', { class: 'muted' }, W.allInDefi)));
}

/*
 * A wallet's approvals: who may spend its tokens, by contract or by token, with what is at risk; the revoke opens
 * revoke.cash (the bot only reads: the owner signs with the wallet)
 */
async function cryptoWalletApprovals(g, box) {
    const C = CT();
    const A = C.ap;
    cryptoUi.apView ??= 'contract';
    box.replaceChildren(el('div', { class: 'muted' }, C.reading));
    const load = async () => (await api(`/api/crypto/approvals?ids=${g.ids.join(',')}`)).json();
    let data = await load();
    if (cryptoUi.group !== g.key || cryptoUi.walletTab !== 'approvals') return;
    const readNow = async () => {
        const r = await busyWhile(A.reading, () => manage({ section: 'wallet', op: 'approvals', ids: g.ids }));
        if (r.error || r.errors?.length) messageBox([r.error, ...(r.errors ?? [])].filter(Boolean).join('\n'));
        data = await load();
        draw();
    };
    const chainImg = (chain, name) => cryptoImg(`/api/crypto/icon?chain=${chain}`, name, 'chain-img');
    const tokenIcon = (a) => el('span', { class: 'tok-icon tok-sm' }, cryptoImg(`/api/crypto/icon?chain=${a.chain}&token=${encodeURIComponent(a.token)}`, a.symbol, 'tok-img'),
        cryptoImg(`/api/crypto/icon?chain=${a.chain}`, a.chainName, 'tok-badge'));
    const risk = (v) => (v == null ? '—' : v > 0 && v < 0.01 ? cryptoMask('<$0.01') : cryptoUsd(v));
    const amount = (a) => (a.unlimited ? el('span', { class: 'ap-unlimited' }, A.unlimited) : a.amount == null ? '—' : `${cryptoAmount(a.amount)} ${a.symbol}`);
    const contract = (a) => el('span', { class: 'ap-contract' },
        a.spenderName ? el('b', {}, a.spenderName) : null,
        el('a', { href: a.spenderUrl, target: '_blank', rel: 'noopener', class: 'link', title: cryptoUi.mask ? '' : a.spender }, cryptoShort(a.spender)),
        cryptoCopy(a.spender, C));
    const revoke = (a) => (a.revokeUrl ? el('a', { href: a.revokeUrl, target: '_blank', rel: 'noopener', class: 'btn ap-revoke', title: A.revokeHint }, `${A.revoke} ↗`) : el('span', { class: 'muted', title: A.solana }, '—'));
    const date = (a) => (a.approvedAt ? fmtFull(a.approvedAt) : '—');

    const draw = () => {
        const q = (cryptoUi.apQ ?? '').trim().toLowerCase();
        const list = data.approvals.filter(a => (!cryptoUi.chain || a.chain === cryptoUi.chain)
            && (!q || `${a.spender} ${a.spenderName ?? ''} ${a.symbol} ${a.token}`.toLowerCase().includes(q)));
        const unlimited = data.approvals.filter(a => a.unlimited).length;
        const atRisk = data.approvals.reduce((s, a) => s + (a.atRiskUsd ?? 0), 0);
        const views = el('span', { class: 'ap-views' }, [['contract', A.byContract], ['token', A.byToken]].map(([k, text]) =>
            el('button', { class: `btn${cryptoUi.apView === k ? ' on' : ''}`, onclick: () => { cryptoUi.apView = k; draw(); } }, text)));
        const chains = [...new Map(data.reads.map(r => [r.chain, r.chainName])).entries()];
        const select = el('select', { class: 'wallet-chain-select', 'aria-label': C.allChains, onchange: (e) => { cryptoUi.chain = e.target.value; draw(); } },
            el('option', { value: '' }, C.allChains), chains.map(([k, name]) => el('option', { value: k, selected: cryptoUi.chain === k }, name)));
        const search = el('input', { type: 'search', class: 'wallet-search', placeholder: A.search, value: cryptoUi.apQ ?? '',
            oninput: (e) => { cryptoUi.apQ = e.target.value; const at = e.target.selectionStart; draw(); const input = box.querySelector('.wallet-search'); input.focus(); input.setSelectionRange(at, at); } });
        const failed = data.reads.filter(r => r.error);
        const read = data.reads.filter(r => r.okAt);
        const lastRead = read.length ? Math.min(...read.map(r => r.okAt)) : null;

        let table;
        if (cryptoUi.apView === 'contract') {
            const byContract = new Map();
            for (const a of list) {
                const key = `${a.chain}|${a.spender}`;
                if (!byContract.has(key)) byContract.set(key, { ...a, items: [] });
                byContract.get(key).items.push(a);
            }
            const rows = [...byContract.values()].map(c => {
                const sum = c.items.some(a => a.atRiskUsd == null) && !c.items.some(a => a.atRiskUsd) ? null : c.items.reduce((s, a) => s + (a.atRiskUsd ?? 0), 0);
                const last = Math.max(...c.items.map(a => a.approvedAt ?? 0)) || null;
                return el('tr', {},
                    el('td', { 'data-sort': (c.spenderName ?? c.spender).toLowerCase() }, contract(c)),
                    el('td', { class: 'nowrap', 'data-sort': c.chainName }, chainImg(c.chain, c.chainName), ` ${c.chainName}`),
                    el('td', { 'data-sort': c.items.length }, el('span', { class: 'ap-tokens' }, c.items.map(a => el('span', { class: 'ap-token', title: a.unlimited ? A.unlimited : '' },
                        tokenIcon(a), a.symbol, a.unlimited ? el('span', { class: 'ap-unlimited' }, ' ∞') : null)))),
                    el('td', { class: 'nowrap num', 'data-sort': sum ?? '', title: A.atRiskHint }, risk(sum)),
                    el('td', { class: 'nowrap', 'data-sort': last ?? '' }, last ? fmtFull(last) : '—'),
                    el('td', { class: 'row-actions' }, revoke(c)));
            });
            table = sortableTable(el('table', { class: 'ap-table' },
                el('thead', {}, el('tr', {}, [A.contract, A.chain, A.tokens, A.atRisk, A.approvedAt, ''].map((h, i) => el('th', { class: i === 3 ? 'num' : '' }, h)))),
                el('tbody', {}, rows)), 'crypto-approvals-contract');
        } else {
            const rows = list.map(a => el('tr', {},
                el('td', { 'data-sort': a.symbol.toLowerCase() }, el('span', { class: 'tok-cell' }, tokenIcon(a), el('span', { class: 'tok-name' }, el('b', {}, a.symbol), el('span', { class: 'muted tok-chain' }, a.chainName)))),
                el('td', { 'data-sort': (a.spenderName ?? a.spender).toLowerCase() }, contract(a)),
                el('td', { class: 'nowrap', 'data-sort': a.unlimited ? Infinity : a.amount ?? '' }, amount(a)),
                el('td', { class: 'nowrap num', 'data-sort': a.atRiskUsd ?? '', title: A.atRiskHint }, risk(a.atRiskUsd)),
                el('td', { class: 'nowrap', 'data-sort': a.approvedAt ?? '' }, date(a)),
                el('td', { class: 'row-actions' }, revoke(a))));
            table = sortableTable(el('table', { class: 'ap-table' },
                el('thead', {}, el('tr', {}, [A.token, A.contract, A.amount, A.atRisk, A.approvedAt, ''].map((h, i) => el('th', { class: i === 3 ? 'num' : '' }, h)))),
                el('tbody', {}, rows)), 'crypto-approvals-token');
        }
        box.replaceChildren(...[
            el('div', { class: 'wallet-controls' }, views, el('span', { class: 'wallet-chain-pick' }, cryptoChainStack(g.chains), select), search,
                el('button', { class: 'btn ap-read', onclick: readNow }, `↻ ${A.read}`)),
            el('div', { class: 'muted crypto-subline ap-summary', title: A.hint },
                A.stats(data.approvals.length, unlimited), ' · ', el('b', { class: atRisk > 0 ? 'crypto-out' : '' }, cryptoUsd(atRisk)), ` ${A.totalRisk}`,
                lastRead ? ` · ${A.readAt} ${fmtFull(lastRead)}` : ''),
            failed.length ? el('div', { class: 'warning' }, failed.map(r => el('div', {}, `⚠️ ${A.failed} ${r.chainName}: ${r.error}`))) : null,
            !read.length && !failed.length ? el('div', { class: 'empty' }, A.notRead)
                : !data.approvals.length ? el('div', { class: 'empty' }, A.none)
                    : list.length ? el('div', { class: 'tablewrap' }, table) : el('div', { class: 'empty' }, C.noMatch)].filter(Boolean));
    };
    draw();
}

/* The summary of the wallets: the totals, the chart of the total in the period and the assets */
const cryptoPct = (v) => (v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}${v.toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const cryptoTrend = (v) => (v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'crypto-up' : 'crypto-down');

async function cryptoPortfolio(box, refresh = () => cryptoPortfolio(box)) {
    const C = CT();
    const P = C.pf;
    fill(box, loadBar(P.loading));
    const response = await api(`/api/crypto/portfolio?days=${cryptoUi.period}`);
    if (barCancelled(box)) return;
    if (!response.ok) { box.replaceChildren(); return; }
    const d = await response.json();
    const periods = el('div', { class: 'toolbar-inline' }, d.periods.map(n => el('button', {
        class: `btn${n === d.days ? ' on' : ''}`, onclick: () => { cryptoUi.period = n; cryptoPortfolio(box); }
    }, P.periods[n] ?? `${n} d`)));
    const tile = (label, value, sub = null, cls = '') => el('div', { class: 'crypto-stat' }, el('span', { class: 'muted' }, label), el('strong', { class: cls }, value), sub ? el('div', { class: `crypto-stat-sub ${cls}` }, sub) : null);
    // a signed US$ ("+$1,234.56" / "−$12.00"), masked like the others
    const signed = (v) => `${v >= 0 ? '+' : '−'}${cryptoUsd(Math.abs(v))}`;
    // the market (the gain or loss of the price on what was held) with its %, and below what came in and went out
    const market = (c) => (c ? [cryptoPct(c.pct), [signed(c.market), el('br'), el('span', { class: 'muted' }, Math.abs(c.flows) >= 0.005 ? P.flows(signed(c.flows)) : P.noFlows)]] : ['—', null]);
    const [m24, m24sub] = market(d.change24h);
    const [mp, mpsub] = market(d.changePeriod);
    const stats = el('div', { class: 'crypto-stats' },
        tile(P.total, cryptoUsd(d.total), P.walletsCount(d.wallets, d.tokens ?? 0)),
        tile(P.h24, m24, m24sub, cryptoTrend(d.change24h?.pct)),
        tile(P.period(P.periods[d.days]), mp, mpsub, cryptoTrend(d.changePeriod?.pct)),
        tile(P.high, cryptoUsd(d.high)), tile(P.low, cryptoUsd(d.low)));
    const date = (at) => (at ? new Date(at).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US') : null);
    const chainName = (c) => (cryptoUi.chains?.[c] ?? c);
    // out of the chart: one line for each wallet and reason, with its chains (and tokens); closed, the count
    const outGroups = new Map();
    for (const o of d.outOfPeriod) {
        const why = (P.reasons[o.reason] ?? (() => o.reason))(date(o.since));
        const g = outGroups.get(`${o.name}\n${why}`) ?? { name: o.name, why, where: [], usd: 0 };
        g.where.push(o.token ? `${o.symbol} (${chainName(o.chain)})` : chainName(o.chain));
        g.usd += o.usd ?? 0;
        outGroups.set(`${o.name}\n${why}`, g);
    }
    // how much of the value now is in the chart, and the re-read of the histories (its progress, 0 to 100%)
    const covered = d.total > 0 ? Math.max(0, Math.min(1, (d.total - (d.outUsd ?? 0)) / d.total)) : 1;
    const bar = (pct) => el('span', { class: 'crypto-progress' }, el('span', { class: 'fill', style: `width:${Math.round(pct)}%` }));
    const rereadBox = el('div', { class: 'crypto-reread' });
    const showReread = (s) => {
        if (s?.running) {
            rereadBox.replaceChildren(el('span', {}, `↻ ${P.rereading(s.done, s.total)}`), bar(s.pct), el('b', {}, `${s.pct}%`),
                cancelButton(async () => { await manage({ section: 'wallet', op: 'rehistoryCancel' }); }));
            setTimeout(async () => {
                if (!box.isConnected) return;
                const next = await (await api('/api/crypto/reread')).json().catch(() => null);
                if (next?.running) showReread(next); else cryptoPortfolio(box, refresh);
            }, 1000);
            return;
        }
        rereadBox.replaceChildren(...[
            el('span', { title: P.coveredHint }, `📈 ${P.covered}`), bar(covered * 100), el('b', {}, `${Math.round(covered * 100)}%`),
            d.outUsd > 0 ? el('span', { class: 'muted' }, P.outValue(cryptoUsd(d.outUsd), cryptoUsd(d.total))) : null,
            el('button', { class: 'btn', title: P.rereadHint, onclick: async () => {
                const r = await manage({ section: 'wallet', op: 'rehistory', days: cryptoUi.period });
                if (r.error) messageBox(r.error); else showReread(r);
            } }, `↻ ${P.reread}`)].filter(Boolean));
    };
    showReread(d.reread);
    const outList = d.outOfPeriod.length ? el('details', { class: 'crypto-note crypto-out-list' },
        el('summary', { class: 'warning-text' }, `⚠️ ${P.outCount(d.outOfPeriod.length)}`),
        el('table', { class: 'crypto-subtable' },
            el('thead', {}, el('tr', {}, Object.values(P.outCols).map(h => el('th', {}, h)))),
            el('tbody', {}, [...outGroups.values()].map(g => el('tr', {}, el('td', { class: 'nowrap' }, el('b', {}, g.name)), el('td', {}, g.where.join(', ')),
                el('td', { class: 'nowrap num' }, g.usd > 0 ? cryptoUsd(g.usd) : '—'), el('td', {}, g.why)))))) : null;
    // the tokens out of the total, listed (closed by default: the spam can be long)
    const apart = (list, text) => (list?.length ? el('details', { class: 'muted crypto-note' }, el('summary', {}, text(list.length)),
        el('ul', {}, list.map(o => el('li', {}, `${o.symbol} · ${cryptoAmount(o.amount)} · ${o.name} (${o.chain})${o.reason && C.treasons[o.reason] ? ` · ${C.treasons[o.reason]}` : ''}`)))) : null);
    const rows = d.assets.map(a => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': a.symbol }, el('span', { class: 'tok-cell' },
            el('span', { class: 'tok-icon' }, cryptoImg(a.token ? `/api/crypto/icon?chain=${a.chain}&token=${encodeURIComponent(a.contract ?? '')}` : `/api/crypto/icon?coin=${encodeURIComponent(a.symbol)}`, a.symbol, 'tok-img'),
                a.token ? cryptoImg(`/api/crypto/icon?chain=${a.chain}`, chainName(a.chain), 'tok-badge') : null),
            el('span', { class: 'tok-name' }, el('b', {}, a.symbol), a.token ? el('span', { class: 'muted tok-chain' }, chainName(a.chain)) : null))),
        el('td', { 'data-sort': a.wallets }, String(a.wallets)),
        el('td', { class: 'nowrap', 'data-sort': a.amount }, cryptoAmount(a.amount)),
        el('td', { class: 'nowrap', 'data-sort': a.price ?? '' }, cryptoUsdPlain(a.price)),
        el('td', { class: `nowrap ${cryptoTrend(a.change24h)}`, 'data-sort': a.change24h ?? '' }, cryptoPct(a.change24h)),
        el('td', { class: `nowrap ${cryptoTrend(a.changePeriod)}`, 'data-sort': a.changePeriod ?? '' }, cryptoPct(a.changePeriod)),
        el('td', { class: 'nowrap', 'data-sort': a.usd ?? '' }, cryptoUsd(a.usd)),
        el('td', { 'data-sort': a.share }, el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(a.share * 100)}%` }), el('span', { class: 'num' }, `${(a.share * 100).toFixed(1)}%`))),
        el('td', { class: 'nowrap crypto-row-action' }, a.token && a.contract ? el('button', { class: 'crypto-hide', title: C.markSpam, onclick: () => cryptoMarkSpam(a.chain, a.contract, true, refresh) }, C.hideToken) : null)));
    fill(box, el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `📊 ${P.title}`), periods),
        stats,
        d.series.length > 1 ? cryptoChart(d.series, P) : el('div', { class: 'empty' }, P.none),
        rereadBox,
        outList,
        d.unpriced.length ? el('div', { class: 'warning-text crypto-note' }, `⚠️ ${P.unpriced(d.unpriced.join(', '))}`) : null,
        d.defiTokens?.length ? el('details', { class: 'crypto-note crypto-out-list' },
            el('summary', { class: 'muted' }, P.defiTokens(d.defiTokens.length)),
            el('table', { class: 'crypto-subtable crypto-receipts' },
                el('thead', {}, el('tr', {}, Object.values(P.defiCols).map(h => el('th', {}, h)))),
                el('tbody', {}, d.defiTokens.map(o => {
                    const debt = /debt/i.test(o.symbol);
                    return el('tr', {}, el('td', { class: 'nowrap' }, el('b', {}, o.name)), el('td', { class: 'nowrap' }, chainName(o.chain)),
                        el('td', { class: 'nowrap' }, el('span', { class: 'tok-cell' }, cryptoImg(`/api/crypto/icon?chain=${o.chain}&token=${encodeURIComponent(o.contract ?? '')}`, o.symbol, 'tok-img tok-sm-img'), o.symbol)),
                        el('td', { class: `nowrap num${debt ? ' crypto-out' : ''}` }, `${debt ? '−' : ''}${cryptoAmount(o.amount)}`),
                        el('td', { class: 'nowrap' }, debt ? P.defiKinds.debt : P.defiKinds.supply));
                })))) : null,
        d.unpricedTokens?.length ? el('div', { class: 'crypto-spam' }, apart(d.unpricedTokens, P.unpricedTokens)) : null,
        d.unpricedTokens?.length ? el('div', { class: 'muted crypto-note crypto-spam-note' }, C.spamHidden(d.unpricedTokens.length)) : null,
        el('div', { class: 'muted crypto-note' }, cryptoUi.mask ? `🙈 ${P.masked} ` : '', `ℹ️ ${P.method}`),
        rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', { class: 'crypto-assets' },
            el('thead', {}, el('tr', {}, Object.values(P.cols).map(h => el('th', {}, h)))),
            el('tbody', {}, rows)), 'crypto-assets')) : null));
}

/*
 * The total in the period: one line (the accent of the page) with its area, the high and the low on the axis, and a
 * crosshair with the date, the value and the change from the start under the mouse (or the finger)
 */
// The width of the drawing: the one of the page (so its height stays the same on a wide screen), at least 600
const cryptoChartWidth = () => Math.max(600, Math.round(document.querySelector('.crypto-page')?.clientWidth || 800));

function cryptoChart(series, P) {
    const W = cryptoChartWidth(), H = 300, PAD = { l: 8, r: 8, t: 12, b: 22 };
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

/*
 * The ⋯ of a row: its actions in a small menu. It opens fixed on the page (a table that scrolls sideways would cut it),
 * and closes on a choice, a click outside, Esc or a scroll.
 */
function cryptoRowMenu(label, items) {
    const list = el('div', { class: 'row-menu-list', role: 'menu' });
    const menu = el('details', { class: 'row-menu' }, el('summary', { class: 'icon-btn', title: label, 'aria-label': label }, '⋯'), list);
    const close = () => { menu.open = false; };
    for (const [icon, text, action] of items) {
        list.append(el('button', { role: 'menuitem', onclick: () => { close(); action(); } }, el('span', { class: 'row-menu-icon' }, icon), text));
    }
    const outside = (e) => { if (!menu.contains(e.target)) close(); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    menu.addEventListener('toggle', () => {
        if (menu.open) {
            const r = menu.querySelector('summary').getBoundingClientRect();
            list.style.top = `${Math.min(r.bottom + 4, window.innerHeight - list.offsetHeight - 8)}px`;
            list.style.left = `${Math.max(8, r.right - list.offsetWidth)}px`;
            document.addEventListener('click', outside, true);
            document.addEventListener('keydown', key);
            window.addEventListener('scroll', close, { capture: true, once: true });
        } else {
            document.removeEventListener('click', outside, true);
            document.removeEventListener('keydown', key);
        }
    });
    return menu;
}

async function cryptoHistory(box, { embedded = false } = {}) {
    const C = CT();
    const p = new URLSearchParams({ wallet: cryptoUi.wallet, days: cryptoUi.days });
    if (cryptoUi.direction) p.set('direction', cryptoUi.direction);
    const response = await api(`/api/crypto/movements?${p}`);
    if (!response.ok) { box.replaceChildren(); return; }
    const data = await response.json();
    const redraw = () => cryptoHistory(box, { embedded });
    const many = (data.wallet.chains ?? []).length > 1;
    const days = el('select', { onchange: (e) => { cryptoUi.days = Number(e.target.value); redraw(); } }, [7, 30, 90, 365].map(n => el('option', { value: n, selected: n === cryptoUi.days }, C.days(n))));
    const dir = el('select', { onchange: (e) => { cryptoUi.direction = e.target.value; redraw(); } }, [['', C.all], ['in', C.ins], ['out', C.outs]].map(([v, l]) => el('option', { value: v, selected: v === cryptoUi.direction }, l)));
    const s = data.summary;
    const card = (label, value, cls = '') => el('div', { class: `card ${cls}` }, el('div', { class: 'card-value' }, value), el('div', { class: 'card-label' }, label));
    const rows = data.movements.map(m => el('tr', { class: m.spam ? 'flow-off crypto-spam' : '' },
        el('td', { class: 'nowrap', 'data-sort': m.at }, fmtFull(m.at)),
        many ? el('td', { class: 'nowrap' }, m.chainName) : null,
        el('td', { class: 'nowrap' }, C.dirs[m.direction] ?? m.direction),
        el('td', { class: `nowrap ${m.direction === 'in' ? 'crypto-in' : m.direction === 'out' ? 'crypto-out' : ''}`, 'data-sort': m.amount }, `${m.direction === 'in' ? '+' : m.direction === 'out' ? '−' : ''}${cryptoAmount(m.amount)} ${m.asset}`, m.spam ? el('span', { class: 'spam-tag' }, ` ${C.spamMarked}`) : null),
        el('td', { class: 'nowrap', 'data-sort': m.amount_usd ?? '' }, cryptoUsd(m.amount_usd)),
        el('td', { class: 'nowrap', title: cryptoUi.mask ? '' : m.counterparty ?? '' }, m.counterpartyUrl ? el('a', { href: m.counterpartyUrl, target: '_blank', rel: 'noopener', class: 'link' }, cryptoShort(m.counterparty)) : '—'),
        el('td', { class: 'nowrap muted', 'data-sort': m.fee ?? '' }, m.fee ? cryptoAmount(m.fee) : ''),
        el('td', { class: 'nowrap' }, C.statuses[m.status] ?? m.status),
        el('td', {}, el('a', { href: m.url, target: '_blank', rel: 'noopener', class: 'icon-btn', title: m.hash }, '🔗'))));
    const heads = Object.entries(C.mcols).flatMap(([k, h]) => (k === 'at' && many ? [h, C.cols.chain] : [h]));
    const table = rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
        el('thead', {}, el('tr', {}, heads.map(h => el('th', {}, h)))),
        el('tbody', {}, rows)), 'crypto-movements')) : el('div', { class: 'empty' }, C.none);
    const cards = el('div', { class: 'cards' }, card(C.totalIn, cryptoUsd(s.inUsd), 'crypto-in'), card(C.totalOut, cryptoUsd(s.outUsd), 'crypto-out'), card(C.moves, String(s.count)));
    if (embedded) {
        cryptoTxList(box, data, { days, dir, cards });
        return;
    }
    box.replaceChildren(el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `📜 ${C.history} · ${data.wallet.name}`),
            el('div', { class: 'toolbar-inline' }, days, dir, el('button', { class: 'btn', onclick: () => { cryptoUi.wallet = null; box.replaceChildren(); } }, C.close))),
        cards, table));
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/*
 * A wallet's transactions the way a wallet app shows them: when, the chain and the hash; what it was and the other side
 * (by the name we know: one of our wallets, a /defi registration, a contract named by the explorer); the amount with
 * its token; the gas paid. The fraudulent ones (a token marked as spam, or one without a known price) hidden by default.
 */
function cryptoTxList(box, data, { days, dir, cards }) {
    const C = CT();
    const X = C.tx;
    cryptoUi.hideScam ??= true;
    const scam = (m) => m.spam || (m.token ? m.amount_usd == null : false);
    const chains = [...new Map(data.movements.map(m => [m.chain, m.chainName])).entries()];
    const select = el('select', { class: 'wallet-chain-select', 'aria-label': C.allChains, onchange: (e) => { cryptoUi.chain = e.target.value; draw(); } },
        el('option', { value: '' }, C.allChains), chains.map(([k, name]) => el('option', { value: k, selected: cryptoUi.chain === k }, name)));
    const toggle = el('label', { class: 'crypto-spam-toggle tx-scam', title: X.scamHint },
        el('input', { type: 'checkbox', checked: cryptoUi.hideScam, onchange: (e) => { cryptoUi.hideScam = e.target.checked; draw(); } }), ` ${X.hideScam}`);
    const list = el('div', { class: 'tx-list' });
    const two = (n) => String(n).padStart(2, '0');
    const when = (at) => {
        const d = new Date(at);
        return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
    };
    const who = (m) => {
        if (m.counterpartyKind === 'defi' && m.protocol) return cryptoImg(`/api/crypto/icon?protocol=${m.protocol}`, m.counterpartyName, 'tx-avatar');
        if (m.counterpartyKind === 'contract') return el('span', { class: 'tx-avatar img-letter', title: m.counterpartyName }, m.counterpartyName.slice(0, 1).toUpperCase());
        return el('span', { class: 'tx-avatar tx-person', 'aria-hidden': 'true' }, '👤');
    };
    const usdSmall = (v) => (v < 0.0001 ? '<$0.0001' : `$${v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`);
    const gas = (m) => (m.fee ? `${X.gas}: ${m.fee < 0.0001 ? '< 0.0001' : cryptoAmount(m.fee)} ${m.symbol ?? ''}${m.feeUsd != null ? ` (${cryptoMask(usdSmall(m.feeUsd))})` : ''}` : '');
    const row = (m) => {
        const sign = m.direction === 'in' ? '+' : m.direction === 'out' ? '−' : '';
        const action = m.direction === 'in' ? X.receive : m.direction === 'out' ? X.send : X.self;
        return el('div', { class: `tx-row${m.status === 'failed' ? ' tx-failed' : ''}` },
            el('div', { class: 'tx-when' },
                el('div', { class: 'muted' }, when(m.at), m.status !== 'confirmed' ? el('span', { class: `tx-status ${m.status}` }, ` · ${X[m.status] ?? m.status}`) : null),
                el('div', { class: 'tx-hash' }, cryptoImg(`/api/crypto/icon?chain=${m.chain}`, m.chainName, 'chain-img'),
                    el('a', { href: m.url, target: '_blank', rel: 'noopener', class: 'link', title: cryptoUi.mask ? '' : m.txHash }, cryptoShort(m.txHash)),
                    cryptoCopy(m.txHash, { copyAddress: X.copyHash }))),
            el('div', { class: 'tx-what' }, who(m),
                el('div', { class: 'tx-what-text' }, el('b', {}, action),
                    el('div', { class: 'tx-who' }, m.counterpartyName ? el('span', { class: 'tx-name' }, m.counterpartyName) : null,
                        m.counterparty ? el('a', { href: m.counterpartyUrl, target: '_blank', rel: 'noopener', class: 'muted', title: cryptoUi.mask ? '' : m.counterparty },
                            m.counterpartyName ? `(${cryptoShort(m.counterparty)})` : cryptoShort(m.counterparty)) : null,
                        m.counterparty ? cryptoCopy(m.counterparty, C) : null))),
            el('div', { class: `tx-amount ${m.direction === 'in' ? 'crypto-in' : ''}` },
                el('div', { class: 'tx-amount-line' }, cryptoImg(m.tokenIcon, m.asset, 'tx-token'), ` ${sign} ${cryptoAmount(m.amount)} `,
                    m.tokenUrl ? el('a', { href: m.tokenUrl, target: '_blank', rel: 'noopener', class: 'link' }, m.asset) : el('span', {}, m.asset)),
                m.amount_usd != null ? el('div', { class: 'muted tx-usd' }, cryptoUsd(m.amount_usd)) : null),
            el('div', { class: 'tx-gas muted' }, gas(m)));
    };
    const draw = () => {
        const shown = data.movements.filter(m => (!cryptoUi.chain || m.chain === cryptoUi.chain) && !(cryptoUi.hideScam && scam(m)));
        list.replaceChildren(...shown.map(row), el('div', { class: 'tx-end muted' }, el('span', {}, X.noMore(data.summary.days))));
    };
    box.replaceChildren(el('div', { class: 'wallet-controls' }, days, dir, el('span', { class: 'wallet-chain-pick' }, select), toggle), cards, list);
    draw();
}

/*
 * The report: the net worth (wallets + DeFi − debts), by platform, the exposure by asset, the leverage and the chart of
 * the net worth by platform (stacked: the wallets at the bottom, each DeFi protocol over them, from the day its value is
 * kept). Every table sorts by its columns.
 */
async function cryptoReport(body, refresh) {
    const C = CT();
    const P = C.rep;
    fill(body, loadBar(P.loading));
    const response = await api(`/api/crypto/report?days=${cryptoUi.period}`);
    if (barCancelled(body)) return;
    if (!response.ok) { body.replaceChildren(el('div', { class: 'empty' }, C.error)); return; }
    const d = await response.json();
    // under one cent (value, debt, fees and net): out by default, unless the row has something to say (a warning)
    const dust = (...values) => values.every(v => Math.abs(Number(v) || 0) < 1);
    const platformDust = (x) => (x.kind === 'wallet' || (!x.error && x.net != null)) && dust(x.value, x.debt, x.fees, x.net);
    const exposureDust = (e) => dust(e.long, e.short, e.net);
    const hidden = d.platforms.filter(platformDust).length + d.exposure.filter(exposureDust).length;
    const platforms = cryptoUi.hideDust ? d.platforms.filter(x => !platformDust(x)) : d.platforms;
    const exposure = cryptoUi.hideDust ? d.exposure.filter(e => !exposureDust(e)) : d.exposure;
    const periods = el('div', { class: 'toolbar-inline' },
        el('label', { class: 'crypto-dust', title: P.dustHint }, el('input', { type: 'checkbox', checked: cryptoUi.hideDust,
            onchange: (e) => { cryptoUi.hideDust = e.target.checked; cryptoReport(body, refresh); } }), ` ${P.dust(cryptoUi.hideDust ? hidden : 0)}`),
        d.periods.map(n => el('button', { class: `btn${n === d.days ? ' on' : ''}`, onclick: () => { cryptoUi.period = n; cryptoReport(body, refresh); } }, C.pf.periods[n] ?? `${n} d`)),
        el('button', { class: 'btn', onclick: async () => {
            await busyWhile(C.reading, async () => {
                const { positions } = await (await api('/api/crypto/defi')).json();
                for (const p of positions) await manage({ section: 'defi', op: 'refresh', id: p.id });
            });
            cryptoReport(body, refresh);
        } }, `↻ ${P.readDefi}`));
    const tile = (label, value, sub = null, cls = '') => el('div', { class: 'crypto-stat' }, el('span', { class: 'muted' }, label), el('strong', { class: cls }, value), sub ? el('div', { class: 'crypto-stat-sub muted' }, sub) : null);
    const pct = (v) => (v == null ? '—' : `${(v * 100).toLocaleString(state.lang === 'pt' ? 'pt-BR' : 'en-US', { maximumFractionDigits: 1 })}%`);
    const stats = el('div', { class: 'crypto-stats' },
        tile(P.netWorth, cryptoUsd(d.netWorth), P.netSub(cryptoUsd(d.walletsUsd), cryptoUsd(d.defiAssets), cryptoUsd(d.defiDebt))),
        tile(P.wallets, cryptoUsd(d.walletsUsd), pct(d.netWorth > 0 ? d.walletsUsd / d.netWorth : null)),
        tile(P.defi, cryptoUsd(d.defiNet), P.defiSub(cryptoUsd(d.defiAssets), cryptoUsd(d.defiDebt))),
        tile(P.leverage, pct(d.leverage), P.leverageSub(d.worstHf == null ? null : d.worstHf.toFixed(2)), cryptoHfClass(d.worstHf)));
    const date = (at) => (at ? new Date(at).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US') : '');
    const status = (x) => (x.kind === 'wallet' ? '' : x.error ? `⚠️ ${x.error === 'unread' ? P.unread : x.error}` : x.net == null ? `⚠️ ${P.noValue}` : x.hf != null ? P.hf(x.hf.toFixed(2)) : x.inRange != null ? P.inRange(x.positions ?? '', x.outOfRange) : '');
    const prow = platforms.map(x => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': x.kind === 'wallet' ? `0 ${x.name}` : `1 ${x.protocol}` }, x.kind === 'wallet' ? P.walletKind : `🏦 ${x.protocol}`),
        el('td', {}, x.name ?? ''),
        el('td', { class: 'nowrap' }, cryptoUi.chains?.[x.chain] ?? x.chain ?? ''),
        el('td', { class: 'nowrap', 'data-sort': x.value ?? '' }, cryptoUsd(x.value)),
        el('td', { class: 'nowrap crypto-out', 'data-sort': x.debt ?? '' }, x.debt ? cryptoUsd(x.debt) : '—'),
        el('td', { class: 'nowrap', 'data-sort': x.fees ?? '' }, x.fees ? cryptoUsd(x.fees) : '—'),
        el('td', { class: 'nowrap', 'data-sort': x.net ?? '' }, el('b', {}, cryptoUsd(x.net))),
        el('td', { 'data-sort': x.share ?? '' }, x.share == null ? '—' : el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(Math.max(0, x.share) * 100)}%` }), el('span', { class: 'num' }, pct(x.share)))),
        el('td', { class: `nowrap ${cryptoHfClass(x.hf)}`, title: x.readAt ? date(x.readAt) : '' }, status(x))));
    const erow = exposure.map(e => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': e.asset }, el('span', { class: 'tok-cell' },
            el('span', { class: 'tok-icon tok-sm' }, cryptoImg(cryptoSymbolIcon({ assets: [] }, e.asset === 'USD' ? 'USDC' : e.asset), e.asset, 'tok-img')),
            el('b', {}, e.asset === 'USD' ? P.usd : e.asset))),
        el('td', { class: 'muted' }, e.symbols.join(', ')),
        el('td', { class: 'nowrap', 'data-sort': e.qty }, cryptoAmount(e.qty)),
        el('td', { class: 'nowrap', 'data-sort': e.long }, cryptoUsd(e.long)),
        el('td', { class: 'nowrap crypto-out', 'data-sort': e.short }, e.short ? cryptoUsd(e.short) : '—'),
        el('td', { class: 'nowrap', 'data-sort': e.net }, el('b', { class: e.net < 0 ? 'crypto-out' : '' }, `${e.net < 0 ? '−' : ''}${cryptoUsd(Math.abs(e.net))}`), e.unpriced ? el('span', { class: 'flow-warn', title: P.unpricedAsset }, ' ⚠️') : null),
        el('td', { 'data-sort': e.share ?? '' }, e.share == null ? '—' : el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(Math.min(1, Math.abs(e.share)) * 100)}%` }), el('span', { class: 'num' }, pct(e.share))))));
    const table = (cols, rows, key) => el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
        el('thead', {}, el('tr', {}, Object.values(cols).map(h => el('th', {}, h)))), el('tbody', {}, rows)), key));
    // stacked only where every layer is known (the wallets and each DeFi protocol); with less than two such points,
    // the wallets alone on their own scale (a DeFi of one day would only squash them against zero)
    const whole = d.series.filter(p => p.total != null);
    const walletsOnly = d.series.filter(p => p.wallets != null).map(p => ({ at: p.at, usd: p.wallets }));
    const day = (at) => new Date(at).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US');
    const chart = whole.length > 1
        ? [el('h4', {}, P.chartTitle), cryptoZoom(whole, (part) => cryptoStackChart(part, d, P), P), whole[0].at > d.series[0].at ? el('div', { class: 'muted crypto-note' }, `ℹ️ ${P.fromDefi(day(whole[0].at))}`) : null]
        : [el('h4', {}, P.walletsTitle), walletsOnly.length > 1 ? cryptoZoom(walletsOnly, (part) => cryptoChart(part, { ...C.pf, chartLabel: P.walletsTitle }), P) : el('div', { class: 'empty' }, C.pf.none),
            el('div', { class: 'muted crypto-note' }, `ℹ️ ${d.defiSince ? P.defiTooNew(day(d.defiSince)) : d.protocols.length ? P.noDefiYet : ''}`)];
    fill(body, el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `📊 ${C.tabs.report.replace(/^📊 /, '')}`), periods),
        stats,
        d.missing.length ? el('div', { class: 'warning-text crypto-note' }, `⚠️ ${P.missing}`, el('ul', {}, d.missing.map(m => el('li', {}, `${m.protocol}${m.name ? ` · ${m.name}` : ''}: ${m.error === 'unread' ? P.unread : m.error === 'noValue' ? P.noValue : m.error}`)))) : null,
        d.gap ? el('div', { class: 'warning-text crypto-note' }, `⚠️ ${P.gap(cryptoUsd(Math.abs(d.gap)))}`) : null,
        chart,
        el('h4', {}, P.platforms), table(P.pcols, prow, 'crypto-report-platforms'),
        el('h4', {}, P.exposure), table(P.ecols, erow, 'crypto-report-exposure'),
        cryptoInterestReport(d.interest, tile, table),
        el('div', { class: 'muted crypto-note' }, cryptoUi.mask ? `🙈 ${C.pf.masked} ` : '', `ℹ️ ${P.method}`)));
}

// The report's interest of the loans: the tiles, each registration and the rates of each day
function cryptoInterestReport(r, tile, table) {
    const I = CT().rep.interest;
    if (!r?.positions?.length) return null;
    const cls = (v) => (v < 0 ? 'crypto-out' : 'crypto-in');
    const day = (s) => new Date(`${s}T12:00:00Z`).toLocaleDateString(state.lang === 'pt' ? 'pt-BR' : 'en-US');
    const rows = r.positions.map(x => el('tr', {},
        el('td', { class: 'nowrap' }, `🏦 ${x.protocol}`),
        el('td', {}, x.name ?? ''),
        el('td', { class: 'nowrap', 'data-sort': x.value ?? '' }, cryptoUsd(x.value)),
        el('td', { class: 'nowrap', 'data-sort': x.supplyApy ?? '' }, cryptoApy(x.supplyApy)),
        el('td', { class: 'nowrap crypto-out', 'data-sort': x.debt ?? '' }, x.debt ? cryptoUsd(x.debt) : '—'),
        el('td', { class: 'nowrap crypto-out', 'data-sort': x.borrowApy ?? '' }, cryptoApy(x.borrowApy)),
        el('td', { class: 'nowrap', 'data-sort': x.interestUsd ?? '' }, el('b', { class: cls(x.interestUsd) }, cryptoInterestSigned(x.interestUsd)), x.partial ? el('span', { class: 'flow-warn', title: CT().rates.partial }, ' ⚠️') : null),
        el('td', { class: 'nowrap', 'data-sort': x.netApy ?? '' }, cryptoApy(x.netApy))));
    const hrows = [...r.history].reverse().map(h => el('tr', {},
        el('td', { class: 'nowrap', 'data-sort': h.day }, day(h.day)),
        el('td', { class: 'nowrap', 'data-sort': h.supplyApy ?? '' }, cryptoApy(h.supplyApy)),
        el('td', { class: 'nowrap crypto-out', 'data-sort': h.borrowApy ?? '' }, cryptoApy(h.borrowApy)),
        el('td', { class: 'nowrap', 'data-sort': h.interestUsd }, el('span', { class: cls(h.interestUsd) }, cryptoInterestSigned(h.interestUsd))),
        el('td', { class: 'nowrap', 'data-sort': h.netApy ?? '' }, cryptoApy(h.netApy)),
        el('td', { class: `nowrap ${h.complete ? '' : 'flow-warn'}`, 'data-sort': h.positions }, `${h.positions}/${r.positions.length}`)));
    return el('div', { class: 'crypto-report-interest-block' },
        el('h4', {}, I.title),
        el('div', { class: 'crypto-stats' },
            tile(I.yield, cryptoInterestUsd(r.yieldUsd), I.supplyApy(cryptoApy(r.supplyApy))),
            tile(I.cost, cryptoInterestUsd(r.costUsd), I.borrowApy(cryptoApy(r.borrowApy)), r.costUsd > 0 ? 'crypto-out' : ''),
            tile(I.net, cryptoInterestSigned(r.interestUsd), I.month(cryptoInterestSigned(r.interestUsd / 12)), cls(r.interestUsd)),
            tile(I.netApy, cryptoApy(r.netApy), I.netApySub, cls(r.netApy ?? 0)),
            r.period ? tile(I.period(r.period.days, day(r.period.from)), cryptoInterestSigned(r.period.yieldUsd - r.period.costUsd), I.periodValue(cryptoInterestUsd(r.period.yieldUsd), cryptoInterestUsd(r.period.costUsd)), cls(r.period.yieldUsd - r.period.costUsd)) : null),
        r.rewardsUsd ? el('div', { class: 'muted crypto-note' }, CT().rates.rewards(cryptoInterestUsd(r.rewardsUsd))) : null,
        r.partial ? el('div', { class: 'warning-text crypto-note' }, `⚠️ ${CT().rates.partial}`) : null,
        table(I.cols, rows, 'crypto-report-interest'),
        el('h4', {}, I.history),
        hrows.length ? table(I.hcols, hrows, 'crypto-report-rates') : null,
        hrows.length < 2 ? el('div', { class: 'muted crypto-note' }, `ℹ️ ${I.noHistory}`) : null,
        el('div', { class: 'muted crypto-note' }, `ℹ️ ${I.method} ${CT().rates.hint}`));
}

/*
 * The net worth by platform, stacked: the wallets (exact from the chain) at the bottom and each DeFi protocol over them
 * where its value of the day is kept (a day without it: the DeFi is not drawn there, never a guess). A legend with the
 * value of each one; a crosshair with the date and the values under the mouse.
 */
/*
 * A chart you can zoom: the wheel over it narrows (or widens) the period around the mouse, dragging moves it, a double
 * click (or "See all") goes back to the whole period. draw(part) draws the chart of the points in the window.
 */
function cryptoZoom(series, draw, P) {
    const MIN = 3;
    let [a, b] = [0, series.length - 1];
    const holder = el('div', { class: 'crypto-zoom' });
    const info = el('span', { class: 'muted' });
    const reset = el('button', { class: 'btn', hidden: true, onclick: () => { [a, b] = [0, series.length - 1]; redraw(); } }, `⤢ ${P.zoomAll}`);
    const redraw = () => {
        holder.replaceChildren(draw(series.slice(a, b + 1)));
        const whole = a === 0 && b === series.length - 1;
        reset.hidden = whole;
        info.textContent = whole ? P.zoomHint : P.zoomRange(b - a + 1, series.length);
    };
    const at = (event) => {
        const box = holder.getBoundingClientRect();
        return Math.min(1, Math.max(0, (event.clientX - box.left) / (box.width || 1)));
    };
    holder.addEventListener('wheel', (event) => {
        if (series.length <= MIN) return;
        event.preventDefault();
        const f = at(event);
        const span = b - a;
        const next = Math.round(span * (event.deltaY < 0 ? 0.75 : 1.35));
        const size = Math.min(series.length - 1, Math.max(MIN - 1, next === span ? span + (event.deltaY < 0 ? -1 : 1) : next));
        const center = a + span * f;
        a = Math.max(0, Math.round(center - size * f));
        b = Math.min(series.length - 1, a + size);
        a = Math.max(0, b - size);
        redraw();
    }, { passive: false });
    let drag = null;
    holder.addEventListener('mousedown', (event) => { drag = { x: event.clientX, a, b }; holder.classList.add('dragging'); });
    window.addEventListener('mouseup', () => { drag = null; holder.classList.remove('dragging'); });
    holder.addEventListener('mousemove', (event) => {
        if (!drag || event.buttons !== 1) return;
        const width = holder.getBoundingClientRect().width || 1;
        const shift = Math.round(-(event.clientX - drag.x) / width * (drag.b - drag.a));
        const size = drag.b - drag.a;
        a = Math.min(Math.max(0, drag.a + shift), series.length - 1 - size);
        b = a + size;
        redraw();
    });
    holder.addEventListener('dblclick', () => { [a, b] = [0, series.length - 1]; redraw(); });
    redraw();
    return el('div', {}, holder, el('div', { class: 'crypto-zoom-bar' }, info, reset));
}

function cryptoStackChart(series, d, P) {
    const W = cryptoChartWidth(), H = 340, PAD = { l: 8, r: 8, t: 12, b: 22 };
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const names = [P.wallets, ...d.protocols];
    const layerOf = (p, k) => (k === 0 ? p.wallets : p.layers ? p.layers[names[k]] ?? 0 : null);
    const tops = series.map(p => names.reduce((n, _, k) => n + Math.max(0, layerOf(p, k) ?? 0), 0));
    const max = Math.max(...tops, 1);
    const [t0, t1] = [series[0].at, series.at(-1).at];
    const x = (at) => PAD.l + ((at - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r);
    const y = (v) => PAD.t + (1 - v / (max * 1.08)) * (H - PAD.t - PAD.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'crypto-chart-svg', role: 'img', 'aria-label': P.chartLabel });
    svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: y(0), y2: y(0), class: 'crypto-chart-grid' }));
    // each layer over the ones below it, in the runs of points where it has a value
    const base = series.map(() => 0);
    names.forEach((name, k) => {
        const runs = [];
        let run = [];
        series.forEach((p, i) => {
            const v = layerOf(p, k);
            if (v == null) { if (run.length) runs.push(run); run = []; return; }
            run.push({ i, lo: base[i], hi: base[i] + Math.max(0, v) });
        });
        if (run.length) runs.push(run);
        for (const r of runs) {
            const top = r.map((q, j) => `${j ? 'L' : 'M'}${x(series[q.i].at).toFixed(1)},${y(q.hi).toFixed(1)}`).join('');
            const bottom = [...r].reverse().map(q => `L${x(series[q.i].at).toFixed(1)},${y(q.lo).toFixed(1)}`).join('');
            const one = r.length === 1 ? `L${(x(series[r[0].i].at) - 3).toFixed(1)},${y(r[0].hi).toFixed(1)}` : '';
            svg.append(svgEl('path', { d: `${top}${one}${bottom}Z`, class: `rep-layer rep-s${(k % 6) + 1}` }));
        }
        for (const q of runs.flat()) base[q.i] = q.hi;
    });
    const cross = svgEl('line', { y1: PAD.t, y2: H - PAD.b, class: 'crypto-chart-cross', visibility: 'hidden' });
    svg.append(cross);
    const tip = el('div', { class: 'crypto-chart-tip', hidden: true });
    const lang = state.lang === 'pt' ? 'pt-BR' : 'en-US';
    const date = (at) => new Date(at).toLocaleDateString(lang, { day: '2-digit', month: 'short', year: t1 - t0 > 200 * 86_400_000 ? '2-digit' : undefined });
    const now = series.at(-1);
    const legend = el('div', { class: 'rep-legend' }, names.map((name, k) => el('span', { class: 'rep-key' },
        el('i', { class: `rep-swatch rep-s${(k % 6) + 1}` }), `${name}: `, el('b', {}, cryptoUsd(layerOf(now, k))))));
    const wrap = el('div', { class: 'crypto-chart' },
        legend, svg, tip,
        el('div', { class: 'crypto-chart-dates muted' }, el('span', {}, date(t0)), el('span', {}, date(t1))));
    const show = (event) => {
        const box = svg.getBoundingClientRect();
        const px = ((event.touches?.[0] ?? event).clientX - box.left) / box.width * W;
        let i = 0;
        for (let k = 1; k < series.length; k++) if (Math.abs(x(series[k].at) - px) < Math.abs(x(series[i].at) - px)) i = k;
        const p = series[i];
        cross.setAttribute('x1', x(p.at)); cross.setAttribute('x2', x(p.at)); cross.setAttribute('visibility', 'visible');
        fill(tip, el('div', { class: 'muted' }, new Date(p.at).toLocaleDateString(lang)),
            ...names.map((name, k) => (layerOf(p, k) == null ? null : el('div', {}, el('i', { class: `rep-swatch rep-s${(k % 6) + 1}` }), ` ${name}: `, el('b', {}, cryptoUsd(layerOf(p, k)))))),
            p.total != null ? el('div', {}, `${P.total}: `, el('b', {}, cryptoUsd(p.total))) : null);
        tip.hidden = false;
        tip.style.left = `${Math.min(Math.max((x(p.at) / W) * box.width, 90), box.width - 90)}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('mousemove', show);
    svg.addEventListener('touchmove', show, { passive: true });
    svg.addEventListener('mouseleave', hide);
    return wrap;
}

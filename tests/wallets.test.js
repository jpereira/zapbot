/*
 * /wallet (src/crypto): Bitcoin (mempool.space), Ethereum (Blockscout, the coin and an ERC-20) and Solana (the RPC, SOL
 * and an SPL token), read without a network: the first read only records, a new movement notifies (from the least in
 * US$), a pending one gets confirmed, the retention, the command (list, history, alert, min, name, rm) and the web.
 */
const bot = require('./helpers/bot');

const { test, before, after, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network, errorHttp } = bot;
const W = bot.src('crypto/wallets');
const { resetPrices } = bot.src('crypto/prices');
const { createServer, resetWeb } = bot.src('web/server');

const BTC = 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';
const BTC_OTHER = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
const ETH = '0x12b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const ETH_OTHER = '0x1111111111111111111111111111111111111234';
const SOL = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const SOL_OTHER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const now = () => Math.floor(Date.now() / 1000);
const textOf = (e) => bot.text(e.content, e.options);
const sentSince = (n) => bot.client.sent.slice(n).map(textOf);

let btcTxs;
let ethTxs;
let ethTokens;

function btcIn(txid, sats, confirmed = true) {
    return { txid, fee: 1000, status: confirmed ? { confirmed: true, block_time: now() - 3600 } : { confirmed: false },
        vin: [{ prevout: { scriptpubkey_address: BTC_OTHER, value: sats + 5000 } }], vout: [{ scriptpubkey_address: BTC, value: sats }, { scriptpubkey_address: BTC_OTHER, value: 4000 }] };
}
function btcOut(txid, sats) {
    return { txid, fee: 1000, status: { confirmed: true, block_time: now() - 7200 },
        vin: [{ prevout: { scriptpubkey_address: BTC, value: sats + 2000 } }], vout: [{ scriptpubkey_address: BTC_OTHER, value: sats }, { scriptpubkey_address: BTC, value: 1000 }] };
}

beforeEach(async () => {
    await bot.restart();
    W.resetWallets();
    resetPrices();
    bot.src('crypto/tokens').resetTokens();
    bot.src('crypto/portfolio').resetPortfolio();
    btcTxs = [btcIn('a1', 100_000_000), btcOut('a2', 50_000_000)];
    ethTxs = [{ hash: '0xh1', timestamp: new Date(Date.now() - 3600_000).toISOString(), from: { hash: ETH_OTHER }, to: { hash: ETH }, value: '500000000000000000', fee: { value: '0' }, status: 'ok', block_number: 1 }];
    ethTokens = [{ transaction_hash: '0xh2', log_index: 3, timestamp: new Date(Date.now() - 1800_000).toISOString(), from: { hash: ETH }, to: { hash: ETH_OTHER }, total: { value: '25000000', decimals: '6' }, token: { symbol: 'USDC', exchange_rate: '1' } }];
    // Binance: the price now, a candle (the close of the hour or of the day of a moment) and the 24 h; the prices are
    // the same at any time here (the summary's test has its own history)
    network.responder('get', 'api.binance.com', (url, cfg) => {
        const price = { BTCUSDT: '100000', ETHUSDT: '3000', SOLUSDT: '200' }[cfg.params?.symbol];
        if (url.includes('/klines')) return price ? [[cfg.params.startTime, price, price, price, price, '0', cfg.params.startTime + 3_599_999]] : errorHttp(400);
        return price ? { price } : errorHttp(400);
    });
    network.responder('get', 'mempool.space/api/address/', { chain_stats: { funded_txo_sum: 150_000_000, spent_txo_sum: 50_000_000 }, mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0 } });
    network.responder('get', '/txs', () => btcTxs);
    network.responder('get', 'eth.blockscout.com/api/v2/addresses/', { coin_balance: '2000000000000000000', exchange_rate: '3000' });
    network.responder('get', '/transactions', () => ({ items: ethTxs }));
    network.responder('get', '/token-transfers', () => ({ items: ethTokens }));
});

describe('/wallet: Bitcoin', () => {
    test('add: the first read records the past (no notice); a new one notifies; a pending one gets confirmed', async () => {
        const [added] = await bot.reply(`/wallet -add btc ${BTC} Fria`);
        assert.match(added, /✅ \*Fria\* \(Bitcoin\) acompanhada: 1 BTC \(\$100,000\.00\)\. 2 movimentos passados registrados/);
        const rows = await bot.dbAll('SELECT hash, direction, amount, amount_usd, counterparty, fee FROM crypto_movements ORDER BY hash');
        assert.deepEqual(rows.map(r => [r.hash, r.direction, r.amount, r.amount_usd, r.counterparty]), [
            ['a1', 'in', 1, 100000, BTC_OTHER], ['a2', 'out', 0.5, 50000, BTC_OTHER]
        ]);
        assert.equal(rows[1].fee, 0.00001);

        const before = bot.client.sent.length;
        btcTxs = [btcIn('a3', 1_000_000, false), ...btcTxs];
        await W.checkWallets({ force: true });
        const [notice] = sentSince(before);
        assert.match(notice, /🟠 \*Fria\* recebeu \*0\.01 BTC\* \(\$1,000\.00\) de bc1qar…5mdq \(⏳ pendente\)\n🔗 https:\/\/mempool\.space\/tx\/a3/);
        assert.equal(bot.client.sent.at(-1).chatId, bot.client.info.wid._serialized);

        btcTxs[0] = btcIn('a3', 1_000_000, true);
        await W.checkWallets({ force: true });
        assert.equal(bot.client.sent.length, before + 1, 'confirmed: no second notice');
        assert.equal((await bot.dbGet("SELECT status FROM crypto_movements WHERE hash = 'a3'")).status, 'confirmed');
    });

    test('the command: the list, the history, the alert off, the minimum, the name, rm', async () => {
        await bot.reply(`/wallet -add ${BTC}`);
        const [list] = await bot.reply('/wallet');
        assert.match(list, /\*#1\* 🟠 \*bc1qxy…0wlh\* · Bitcoin · bc1qxy…0wlh\n {3}💰 1 BTC \(\$100,000\.00\)\n {3}30 dias: 🟢 \$100,000\.00 · 🔴 \$50,000\.00 · 2 movimentos · 🔔/);
        const [history] = await bot.reply('/wallet -history 1');
        assert.match(history, /🟢 \+1 BTC \(\$100,000\.00\) · de bc1qar…5mdq/);
        assert.match(history, /🔴 -0\.5 BTC \(\$50,000\.00\) · para bc1qar…5mdq/);
        assert.match(history, /🟢 entrou \$100,000\.00 · 🔴 saiu \$50,000\.00 · 2 movimentos/);

        assert.match((await bot.reply('/wallet -min 1 5000'))[0], /só avisam movimentos a partir de \$5,000\.00/);
        let before = bot.client.sent.length;
        btcTxs = [btcIn('small', 1_000_000), ...btcTxs];
        await W.checkWallets({ force: true });
        assert.equal(bot.client.sent.length, before, 'below the minimum: recorded, not notified');
        assert.ok(await bot.dbGet("SELECT 1 FROM crypto_movements WHERE hash = 'small'"));

        assert.match((await bot.reply('/wallet -alert 1 off'))[0], /Avisos desligados/);
        before = bot.client.sent.length;
        btcTxs = [btcIn('big', 50_000_000), ...btcTxs];
        await W.checkWallets({ force: true });
        assert.equal(bot.client.sent.length, before, 'off: nothing');

        assert.match((await bot.reply('/wallet -name 1 Cofre'))[0], /Agora: Cofre/);
        assert.match((await bot.reply('/wallet -rm 1'))[0], /Removidas: Cofre/);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM crypto_movements')).n, 0);
        assert.match((await bot.reply('/wallet'))[0], /Nenhuma carteira acompanhada/);
    });

    test('/wallet <which>: by #, name, L1* and /regex/', async () => {
        await bot.reply(`/wallet -add btc ${BTC} L1 Pools`);
        await bot.reply(`/wallet -add btc ${BTC_OTHER} Fria`);
        const names = async (which) => [...(await bot.reply(`/wallet ${which}`))[0].matchAll(/\*#(\d+)\* \S+ \*([^*]+)\*/g)].map(m => `${m[1]} ${m[2]}`);
        assert.deepEqual(await names('2'), ['2 Fria']);
        assert.deepEqual(await names('fria'), ['2 Fria']);
        assert.deepEqual(await names('L1*'), ['1 L1 Pools']);
        assert.deepEqual(await names('L1.*'), ['1 L1 Pools']);
        assert.deepEqual(await names('/L1.*Pools/'), ['1 L1 Pools']);
        assert.deepEqual(await names('/^(l1|fria)/'), ['1 L1 Pools', '2 Fria']);
        assert.match((await bot.reply('/wallet Quente'))[0], /Nenhuma carteira bate com \*Quente\*/);
        assert.match((await bot.reply('/wallet -history fria'))[0], /Fria/);
    });

    test('a wrong address or chain, a repeated wallet', async () => {
        assert.match((await bot.reply('/wallet -add btc 0x12'))[0], /não é um endereço Bitcoin/);
        assert.match((await bot.reply('/wallet -add xyz'))[0], /Qual rede\?/);
        await bot.reply(`/wallet -add ${BTC}`);
        assert.match((await bot.reply(`/wallet -add btc ${BTC}`))[0], /já é acompanhada/);
    });

    test('the retention: a movement older than wallets.retentionDays goes away', async () => {
        await bot.reply(`/wallet -add ${BTC}`);
        await bot.setSetting('wallets.retentionDays', 30);
        await bot.dbRun("INSERT INTO crypto_movements (wallet_id, hash, at, direction, asset, amount) VALUES (1, 'old', ?, 'in', 'BTC', 1)", [Date.now() - 40 * 86_400_000]);
        W.resetWallets();
        await W.checkWallets({ force: true });
        assert.equal(await bot.dbGet("SELECT 1 FROM crypto_movements WHERE hash = 'old'"), undefined);
    });
});

describe('/wallet: Ethereum and Solana', () => {
    test('Ethereum: the coin and an ERC-20, with the price of the token; a zero-value call is skipped', async () => {
        ethTxs.push({ hash: '0xh3', timestamp: new Date().toISOString(), from: { hash: ETH }, to: { hash: ETH_OTHER }, value: '0', fee: { value: '1' }, status: 'ok', block_number: 2 });
        const r = await W.addWallet({ chain: 'eth', address: ETH.toUpperCase().replace('0X', '0x') });
        assert.equal(r.ok, true);
        await W.checkWallet(r.wallet, { notify: false });
        const rows = await bot.dbAll('SELECT hash, direction, asset, amount, amount_usd, counterparty FROM crypto_movements ORDER BY hash');
        assert.deepEqual(rows.map(x => [x.hash, x.direction, x.asset, x.amount, x.amount_usd, x.counterparty]), [
            ['0xh1', 'in', 'ETH', 0.5, 1500, ETH_OTHER], ['0xh2:3', 'out', 'USDC', 25, 25, ETH_OTHER]
        ]);
        const w = await W.getWallet(r.wallet.id);
        assert.deepEqual([w.balance, w.balance_usd], [2, 6000]);
    });

    test('tokens: a scam is not recorded, an unknown one has no value (and does not notify past a minimum), a stablecoin is 1', async () => {
        const at = new Date(Date.now() - 600_000).toISOString();
        const token = (hash, symbol, extra = {}) => ({ transaction_hash: hash, log_index: 1, timestamp: at, from: { hash: ETH_OTHER }, to: { hash: ETH }, total: { value: '1000000000', decimals: '6' }, token: { symbol, ...extra } });
        ethTokens = [
            token('0xs1', 'USDC', { exchange_rate: null, reputation: 'scam' }),
            token('0xs2', 'Visit usdc-claim.com', { exchange_rate: null, reputation: 'ok' }),
            token('0xs3', 'USDC', { exchange_rate: '0.9998', reputation: 'ok' })
        ];
        ethTxs = [];
        const r = await W.addWallet({ chain: 'eth', address: ETH });
        await W.checkWallet(r.wallet, { notify: false });
        await W.editWallet(r.wallet.id, { minUsd: 10 });
        const rows = await bot.dbAll('SELECT hash, asset, amount, amount_usd, usd_source FROM crypto_movements ORDER BY hash');
        assert.deepEqual(rows.map(x => [x.hash, x.asset, x.amount, x.amount_usd, x.usd_source]), [
            ['0xs2:1', 'Visitusdc-cl', 1000, null, null],
            ['0xs3:1', 'USDC', 1000, 1000, 'stable']
        ]);
        // a new unknown token, with a minimum of US$ 10: no notice (its value is not known)
        ethTokens = [token('0xs4', 'FREE', { exchange_rate: null, reputation: 'ok' })];
        const before = bot.client.sent.length;
        await W.checkWallet(await W.getWallet(r.wallet.id));
        assert.equal(bot.client.sent.length, before);
    });

    test('the tokens of a wallet: priced by the contract (never by the symbol); a DeFi receipt, unpriced, divergent and scam apart', async () => {
        const token = (address, symbol, name, value, decimals, rate, reputation = 'ok') => ({ value, token: { address_hash: address, symbol, name, decimals: String(decimals), exchange_rate: rate, type: 'ERC-20', reputation } });
        const A = (c) => `0x${c.repeat(40)}`;
        network.responder('get', '/token-balances', [
            token(A('a'), 'LINK', 'ChainLink Token', '5000000000000000000', 18, '20'),
            token(A('b'), 'aEthWETH', 'Aave Ethereum WETH', '1000000000000000000', 18, null),
            token(A('c'), 'FREE', 'Claim at free.example', '1000000', 0, null),
            token(A('d'), 'USDC', 'Fake USDC', '9000000', 6, '1'),
            token(A('e'), 'USDT', 'Tether', '9000000', 6, '1', 'scam'),
            token(A('f'), 'ZERO', 'Empty', '0', 18, '1')
        ]);
        // DefiLlama: by the contract; the fake USDC has the price of what it really is (nothing like 1)
        network.responder('get', 'coins.llama.fi/prices/', (url) => {
            const all = { [`ethereum:${A('a')}`]: 21, [`ethereum:${A('b')}`]: 3000, [`ethereum:${A('d')}`]: 0.02 };
            const keys = decodeURIComponent(url.split('/').pop().split('?')[0]).split(',');
            return { coins: Object.fromEntries(keys.filter(k => all[k]).map(k => [k, { price: all[k], confidence: 0.99, symbol: 'X' }])) };
        });
        const r = await W.addWallet({ chain: 'eth', address: ETH });
        await W.checkWallet(r.wallet, { notify: false });
        const rows = await bot.dbAll('SELECT token, symbol, amount, price, status, reason FROM crypto_wallet_tokens ORDER BY token');
        assert.deepEqual(rows.map(x => [x.symbol, x.amount, x.price, x.status, x.reason]), [
            ['LINK', 5, 21, 'ok', null],
            ['aEthWETH', 1, 3000, 'defi', null],
            ['FREE', 1000000, null, 'unpriced', 'noPrice'],
            ['USDC', 9, null, 'unpriced', 'divergent']
        ]);
        // not spam (the web): from the next read, never suspicious; the price of DefiLlama when it has one
        await W.markSpam('eth', A('c'), false);
        await W.markSpam('eth', A('d'), false);
        await W.checkWallet(await W.getWallet(r.wallet.id), { notify: false });
        const trusted = await bot.dbAll("SELECT symbol, price, status FROM crypto_wallet_tokens WHERE symbol IN ('FREE', 'USDC') ORDER BY token");
        assert.deepEqual(trusted.map(x => [x.symbol, x.price, x.status]), [['FREE', null, 'ok'], ['USDC', 0.02, 'ok']]);
        await bot.dbRun('DELETE FROM crypto_token_flags');
        // a token movement: the price of its time by the contract (DefiLlama), not Binance's by the symbol
        ethTokens = [{ transaction_hash: '0xh9', log_index: 1, timestamp: new Date(Date.now() - 3 * 86_400_000).toISOString(), from: { hash: ETH_OTHER }, to: { hash: ETH },
            total: { value: '2000000000000000000', decimals: '18' }, token: { address_hash: A('a'), symbol: 'LINK', exchange_rate: '20' } }];
        await W.checkWallet(await W.getWallet(r.wallet.id), { notify: false });
        const m = await bot.dbGet("SELECT amount_usd, usd_source, token FROM crypto_movements WHERE hash LIKE '0xh9%'");
        assert.deepEqual([m.amount_usd, m.usd_source, m.token], [42, 'hist', A('a')]);

        // marked as spam (for every wallet of the chain): out of the totals, its movements flagged and out of in/out
        const inBefore = (await W.summary(r.wallet.id, 30)).inUsd;
        assert.deepEqual(await W.markSpam('eth', A('a')), { ok: true });
        let link = (await W.walletTokens(r.wallet.id)).find(x => x.token === A('a'));
        assert.deepEqual([link.status, link.reason, link.marked], ['unpriced', 'marked', 1]);
        const s = await W.summary(r.wallet.id, 30);
        assert.deepEqual([s.byAsset.some(x => x.asset === 'LINK'), s.inUsd], [false, inBefore - 42]);
        assert.equal((await W.movements(r.wallet.id, { days: 30 })).find(x => x.hash.startsWith('0xh9')).spam, 1);
        // a new movement of it: no notice
        await bot.dbRun('UPDATE crypto_wallets SET alert = 1, min_usd = 0');
        ethTokens = [{ transaction_hash: '0xh10', log_index: 1, timestamp: new Date().toISOString(), from: { hash: ETH_OTHER }, to: { hash: ETH },
            total: { value: '1000000000000000000', decimals: '18' }, token: { address_hash: A('a'), symbol: 'LINK', exchange_rate: '20' } }];
        const sent = bot.client.sent.length;
        await W.checkWallet(await W.getWallet(r.wallet.id));
        assert.ok(!sentSince(sent).some(x => /LINK/.test(x)), 'no notice of a spam token');
        assert.match((await W.markSpam('eth', 'nope')).error, /not a token contract/);
        assert.match((await W.markSpam('btc', A('a'))).error, /no tokens/);
        // unmarked: back at once (without reading the chain)
        await W.markSpam('eth', A('a'), false);
        link = (await W.walletTokens(r.wallet.id)).find(x => x.token === A('a'));
        assert.deepEqual([link.status, link.marked], ['ok', 0]);
        // and its movements notify again (the check above is not empty by chance)
        ethTokens = [{ ...ethTokens[0], transaction_hash: '0xh11' }];
        const again = bot.client.sent.length;
        await W.checkWallet(await W.getWallet(r.wallet.id));
        assert.ok(sentSince(again).some(x => /LINK/.test(x)), 'unmarked: notified');
    });

    test('Bitcoin: what a transaction did to the balance is received − spent (a coinjoin: only its own share and no fee)', async () => {
        // two inputs, one of another wallet: it spends 0.3, gets 0.25 back; others pay the fee
        btcTxs = [{ txid: 'cj', fee: 2000, status: { confirmed: true, block_time: now() - 60 },
            vin: [{ prevout: { scriptpubkey_address: BTC, value: 30_000_000 } }, { prevout: { scriptpubkey_address: BTC_OTHER, value: 30_000_000 } }],
            vout: [{ scriptpubkey_address: BTC, value: 25_000_000 }, { scriptpubkey_address: BTC_OTHER, value: 34_998_000 }] }];
        const r = await W.addWallet({ chain: 'btc', address: BTC });
        await W.checkWallet(r.wallet, { notify: false });
        const [m] = await bot.dbAll('SELECT direction, amount, fee FROM crypto_movements');
        assert.deepEqual([m.direction, m.amount, m.fee], ['out', 0.05, 0]);
    });

    test('the old values: a movement valued at the price of the day it was read gets the price of its own time', async () => {
        const r = await W.addWallet({ chain: 'btc', address: BTC });
        await W.checkWallet(r.wallet, { notify: false });
        // as the old code left it: valued at another price, no source
        await bot.dbRun("UPDATE crypto_movements SET amount_usd = 1, usd_source = NULL");
        await bot.dbRun("INSERT INTO crypto_movements (wallet_id, hash, at, direction, asset, amount, amount_usd, status) VALUES (?, 'old', ?, 'in', 'FAKE', 5, 5, 'confirmed')", [r.wallet.id, Date.now() - 86_400_000 * 90]);
        await W.revalueMovements();
        const rows = await bot.dbAll('SELECT hash, amount, amount_usd, usd_source FROM crypto_movements ORDER BY hash');
        assert.deepEqual(rows.map(x => [x.hash, x.amount_usd, x.usd_source]), [['a1', 100000, 'hist'], ['a2', 50000, 'hist'], ['old', null, null]]);
    });

    test('the EVM balance history: Blockscout\'s, page by page, the balance after each change', async () => {
        const DAY = 86_400_000;
        const pages = {
            first: { items: [{ block_timestamp: new Date(Date.now() - DAY).toISOString(), value: '2000000000000000000', delta: '1000000000000000000' }], next_page_params: { block_number: 10 } },
            second: { items: [{ block_timestamp: new Date(Date.now() - 40 * DAY).toISOString(), value: '1000000000000000000', delta: '1000000000000000000' }], next_page_params: null }
        };
        network.responder('get', '/coin-balance-history', (url, cfg) => (cfg.params?.block_number ? pages.second : pages.first));
        const { balanceHistory } = bot.src('crypto/chains');
        const { balanceAt } = bot.src('crypto/portfolio');
        const h = await balanceHistory('eth', ETH, Date.now() - 30 * DAY);
        assert.deepEqual([h.points.map(x => x.balance), h.complete, h.before, h.current], [[1, 2], true, 0, 2]);
        assert.deepEqual([balanceAt(h, Date.now() - 50 * DAY), balanceAt(h, Date.now() - 10 * DAY), balanceAt(h, Date.now())], [0, 1, 2]);
    });

    test('Solana: SOL (without the fee) and an SPL token, the other side of each', async () => {
        const t = now() - 600;
        network.responder('post', 'api.mainnet-beta.solana.com', (url, cfg) => {
            const { method } = cfg.body;
            if (method === 'getBalance') return { result: { value: 5_000_000_000 } };
            if (method === 'getSignaturesForAddress') return { result: [{ signature: 'sig1', blockTime: t }] };
            return { result: { blockTime: t, transaction: { message: { accountKeys: [{ pubkey: SOL }, { pubkey: SOL_OTHER }] } }, meta: {
                fee: 5000, err: null, preBalances: [10_000_000_000, 1_000_000_000], postBalances: [10_000_000_000 - 2_000_000_000 - 5000, 3_000_000_000],
                preTokenBalances: [{ mint: USDC_MINT, owner: SOL, uiTokenAmount: { uiAmountString: '100' } }, { mint: USDC_MINT, owner: SOL_OTHER, uiTokenAmount: { uiAmountString: '0' } }],
                postTokenBalances: [{ mint: USDC_MINT, owner: SOL, uiTokenAmount: { uiAmountString: '60' } }, { mint: USDC_MINT, owner: SOL_OTHER, uiTokenAmount: { uiAmountString: '40' } }]
            } } };
        });
        const r = await W.addWallet({ chain: 'solana', address: SOL, name: 'Phantom' });
        await W.checkWallet(r.wallet, { notify: false });
        const rows = await bot.dbAll('SELECT hash, direction, asset, amount, amount_usd, counterparty, fee FROM crypto_movements ORDER BY hash');
        assert.deepEqual(rows.map(x => [x.hash, x.direction, x.asset, Number(x.amount.toFixed(6)), x.amount_usd === null ? null : Math.round(x.amount_usd), x.counterparty]), [
            ['sig1:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'out', 'USDC', 40, 40, SOL_OTHER],
            ['sig1:SOL', 'out', 'SOL', 2, 400, SOL_OTHER]
        ]);
        assert.equal(rows[1].fee, 0.000005);
        // already known: the transaction is not read again
        const calls = network.calls.filter(c => c.cfg.body?.method === 'getTransaction').length;
        await W.checkWallet(await W.getWallet(r.wallet.id));
        assert.equal(network.calls.filter(c => c.cfg.body?.method === 'getTransaction').length, calls);
    });
});

describe('/wallet: an 0x address on every EVM chain', () => {
    // which chains the address is used on: Blockscout (used, unused = 404, down) and, when it is down, the chain's RPC
    let explorer;
    let rpc;
    beforeEach(() => {
        explorer = { eth: 'used', base: 'unused', arbitrum: 'tokens', optimism: 'down', polygon: 'down' };
        rpc = { optimism: { balance: '0x1', nonce: '0x0' }, polygon: null };
        const HOST = { base: 'base.blockscout.com', arbitrum: 'arbitrum.blockscout.com', optimism: 'explorer.optimism.io', polygon: 'polygon.blockscout.com' };
        for (const chain of ['base', 'arbitrum', 'optimism', 'polygon']) {
            network.responder('get', `${HOST[chain]}/api/v2/addresses/`, () => ({
                used: { coin_balance: '1000000000000000000' }, tokens: { coin_balance: '0', has_tokens: true },
                unused: errorHttp(404), down: errorHttp(403)
            })[explorer[chain]]);
        }
        network.responder('post', /-rpc\.publicnode\.com/, (url, cfg) => {
            const chain = Object.keys(rpc).find(c => url.includes(c));
            if (!rpc[chain]) return errorHttp(502);
            // a batch (is it used: balance and nonce) or the balance alone (the read when the explorer refuses)
            if (!Array.isArray(cfg.body)) return { jsonrpc: '2.0', id: 1, result: rpc[chain].balance };
            return [{ jsonrpc: '2.0', id: 1, result: rpc[chain].balance }, { jsonrpc: '2.0', id: 2, result: rpc[chain].nonce }];
        });
    });
    const chains = async () => (await bot.dbAll('SELECT chain, name, alert, min_usd FROM crypto_wallets ORDER BY id')).map(r => [r.chain, r.name, r.alert, r.min_usd]);

    test('-add without a chain: each chain it is used on (the explorer, else the RPC); the one that could not be told, said', async () => {
        const [r] = await bot.reply(`/wallet -add ${ETH} Main`, { expectedError: true });
        assert.deepEqual(await chains(), [['eth', 'Main', 1, 0], ['arbitrum', 'Main', 1, 0], ['optimism', 'Main', 1, 0]]);
        assert.match(r, /✅ \*Main\* \(Ethereum\) acompanhada: 2 ETH/);
        assert.match(r, /✅ \*Main\* \(Arbitrum\) acompanhada/);
        // Optimism: used by the RPC; its explorer refuses without a key, so only the balance (by the RPC), and why
        assert.match(r, /✅ \*Main\* \(Optimism\) acompanhada: <0\.00000001 ETH/);
        assert.match((await bot.dbGet("SELECT last_error FROM crypto_wallets WHERE chain = 'optimism'")).last_error, /explorer da Optimism pede uma chave.*wallets\.blockscout\.key/);
        assert.match(r, /⚠️ Não deu para consultar Polygon agora/);
        assert.match((await bot.reply(`/wallet -add ${ETH}`))[0], /já é acompanhada/, 'the same chains: nothing new');
        assert.match((await bot.reply(`/wallet -add base ${ETH}`))[0], /✅ \*Main\*|acompanhada/, 'one chain by hand still works');
    });

    test('a wallet already watched on one chain: on every other one it is used on, with its settings', async () => {
        await bot.reply(`/wallet -add eth ${ETH} Main`);
        await bot.reply('/wallet -min 1 25');
        assert.deepEqual((await chains()).map(c => c[0]), ['eth'], 'a chain given: only that one');
        const { id } = await bot.dbGet("SELECT id FROM crypto_wallets WHERE chain = 'eth'");
        const r = await W.watchEveryEvm(id);
        assert.deepEqual([r.ok, r.wallets.map(w => w.chain), r.unknown.map(u => u.chain)], [true, ['arbitrum', 'optimism'], ['polygon']]);
        assert.deepEqual(await chains(), [['eth', 'Main', 1, 25], ['arbitrum', 'Main', 1, 25], ['optimism', 'Main', 1, 25]]);
        assert.deepEqual((await W.watchEveryEvm(id)).wallets, [], 'again: nothing new');
        explorer.polygon = 'used';
        await bot.reply(`/wallet -add polygon ${ETH_OTHER} Other`);
        const all = await W.watchAllEveryEvm();
        assert.deepEqual([all.ok, all.addresses, all.wallets.map(w => [w.name, w.chain])], [true, 2, [['Main', 'polygon'], ['Other', 'eth'], ['Other', 'arbitrum'], ['Other', 'optimism']]]);
        await bot.reply(`/wallet -add ${BTC}`);
        const btc = await bot.dbGet("SELECT id FROM crypto_wallets WHERE chain = 'btc'");
        assert.match((await W.watchEveryEvm(btc.id)).error, /Bitcoin não é uma rede EVM/);
    });

    test('wallets.blockscout.key: every EVM chain by the Blockscout API with the key; its credits over, said', async () => {
        await bot.setSetting('wallets.blockscout.key', 'proapi_test');
        const seen = [];
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, (url, cfg) => {
            seen.push([url.replace(/0x[0-9a-f]+/, 'A'), cfg.params?.apikey]);
            if (url.endsWith('/transactions')) return { items: ethTxs };
            if (url.includes('/token-')) return url.includes('balances') ? [] : { items: [] };
            return { coin_balance: '3000000000000000000' };
        });
        const [r] = await bot.reply(`/wallet -add base ${ETH}`);
        assert.match(r, /✅ \*0x12b2…5678\* \(Base\) acompanhada: 3 ETH \(\$9,000\.00\)\. 1 movimentos passados/);
        assert.ok(seen.some(([u, key]) => u === 'https://api.blockscout.com/8453/api/v2/addresses/A' && key === 'proapi_test'), JSON.stringify(seen));
        assert.equal((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, null);
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, errorHttp(402));
        await W.checkWallets({ force: true });
        assert.match((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, /créditos do dia da chave do Blockscout acabaram/);
        // a 402 of the plan (its own words), a key not accepted (401)
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, errorHttp(402, 'HTTP 402', { data: { error: 'Featured chain 8453 requires one of the following plans: builder' } }));
        await W.checkWallets({ force: true });
        assert.match((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, /Blockscout recusou a Base com esta chave: Featured chain 8453 requires/);
        // the plan does not change from one round to the next: not asked again with the same key (the same error)
        let askedAgain = 0;
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, () => { askedAgain++; return errorHttp(402); });
        await W.checkWallets({ force: true });
        assert.equal(askedAgain, 0);
        assert.match((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, /Blockscout recusou a Base com esta chave/);
        // another key: asked again at once
        await bot.setSetting('wallets.blockscout.key', 'proapi_test2');
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, errorHttp(402, 'HTTP 402', { data: { error: 'Featured chain 8453 requires one of the following plans: builder' } }));
        await W.checkWallets({ force: true });
        assert.match((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, /Blockscout recusou a Base com esta chave/);
        // the history of a chain the plan refuses: by the archive RPC, the balance at the block of each day
        const asked = [];
        network.responder('post', 'mainnet.base.org', (url, cfg) => cfg.body.map(c => {
            asked.push(c.method);
            if (c.method === 'eth_getBlockByNumber') return { jsonrpc: '2.0', id: c.id, result: c.params[0] === 'latest' ? { number: '0x2710', timestamp: `0x${Math.floor(Date.now() / 1000).toString(16)}` } : { number: c.params[0], timestamp: `0x${Math.floor((Date.now() - 3 * 86400_000) / 1000).toString(16)}` } };
            return { jsonrpc: '2.0', id: c.id, result: '0xde0b6b3a7640000' };
        }));
        const C = bot.src('crypto/chains');
        const h = await C.balanceHistory('base', ETH, Date.now() - 2 * 86400_000);
        assert.deepEqual([h.archive, h.daily, h.current, h.points.length >= 2, h.points.every(p => p.balance === 1)], [true, true, 1, true, true]);
        assert.ok(asked.includes('eth_getBalance'), asked.join());
        await bot.setSetting('wallets.blockscout.key', 'proapi_test3');
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\//, errorHttp(401));
        await W.checkWallets({ force: true });
        assert.match((await bot.dbGet('SELECT last_error FROM crypto_wallets')).last_error, /não aceitou a chave/);
        // a 429 (5 requests a second): tried once more, then read
        let tries = 0;
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\/addresses\/0x[0-9a-f]+$/, () => (++tries === 1 ? errorHttp(429) : { coin_balance: '4000000000000000000' }));
        network.responder('get', /api\.blockscout\.com\/8453\/api\/v2\/addresses\/0x[0-9a-f]+\/(transactions|token-)/, (url) => (url.includes('balances') ? [] : { items: [] }));
        await W.checkWallets({ force: true });
        assert.deepEqual([tries, (await bot.dbGet('SELECT balance, last_error FROM crypto_wallets')).last_error], [2, null]);
        await bot.setSetting('wallets.blockscout.key', '');
    });

    test('Blockscout\'s credits: an unchanged wallet costs one request (the RPC tells the balance and the nonce); the reads space out', async () => {
        await bot.setSetting('wallets.blockscout.key', 'proapi_test');
        let nonce = 1;
        network.responder('post', /-rpc\.publicnode\.com/, (url, cfg) => cfg.body.map(c => ({ id: c.id, result: c.method === 'eth_getBalance' ? '0x1bc16d674ec80000' : `0x${nonce.toString(16)}` })));
        const asked = [];
        let left = 90_000;
        network.responder('get', /api\.blockscout\.com\/1\/api\/v2\//, (url) => {
            asked.push(url.replace(/.*addresses\/0x[0-9a-f]+/, '') || '/');
            const data = url.endsWith('/transactions') ? { items: [] } : url.includes('/token-balances') ? [] : url.includes('/token-transfers') ? { items: ethTokens } : {};
            return network.http({ data, headers: { 'x-credits-remaining': String(left -= 20) } });
        });
        const [r] = await bot.reply(`/wallet -add eth ${ETH}`);
        assert.match(r, /acompanhada: 2 ETH/);
        assert.deepEqual(asked, ['/token-transfers', '/transactions', '/token-balances'], 'the first: in full, the balance by the RPC');
        // nothing changed: only the last token transfer (the tokens only get the price of now)
        asked.length = 0;
        await W.checkWallets({ force: true });
        assert.deepEqual(asked, ['/token-transfers']);
        // a transaction sent (the nonce): read
        nonce = 2;
        asked.length = 0;
        await W.checkWallets({ force: true });
        assert.deepEqual(asked, ['/token-transfers', '/transactions', '/token-balances']);
        // the credits left, as Blockscout said; few of them: the reads further apart (but never less than the interval)
        const { everyMs, credits } = await W.evmReadEvery();
        assert.equal(credits, left);
        assert.ok(everyMs >= 5 * 60_000);
        left = 100;
        await W.checkWallets({ force: true });
        // at the start of a UTC day (the credits come back at midnight UTC: near it, any wait is short)
        assert.ok((await W.evmReadEvery(Date.UTC(2026, 0, 1, 0, 1))).everyMs > 3600_000, 'about nothing left: wait for the credits');
        await bot.setSetting('wallets.blockscout.key', '');
    });

    test('wallets.etherscan.key: Ethereum read by Etherscan from the block the last read got to (its logs, never a movement twice); Blockscout when it refuses', async () => {
        await bot.setSetting('wallets.etherscan.key', 'es_test');
        const word = (a) => `0x${a.replace(/^0x/, '').padStart(64, '0')}`;
        const USDC = `0x${'a'.repeat(40)}`;
        let head = 100;
        let nonce = 1;
        network.responder('post', /-rpc\.publicnode\.com/, (url, cfg) => {
            const one = (c) => {
                if (c.method === 'eth_blockNumber') return { id: c.id, result: `0x${head.toString(16)}` };
                if (c.method === 'eth_getBalance') return { id: c.id, result: '0x1bc16d674ec80000' };
                if (c.method === 'eth_getTransactionCount') return { id: c.id, result: `0x${nonce.toString(16)}` };
                const data = c.params[0].data;
                if (data === '0x95d89b41') return { id: c.id, result: `0x${(32).toString(16).padStart(64, '0')}${(4).toString(16).padStart(64, '0')}${Buffer.from('USDC').toString('hex').padEnd(64, '0')}` };
                return { id: c.id, result: `0x${(6).toString(16).padStart(64, '0')}` };
            };
            return Array.isArray(cfg.body) ? cfg.body.map(one) : one(cfg.body);
        });
        const asked = [];
        let refuse = false;
        network.responder('get', 'api.etherscan.io/v2/api', (url, cfg) => {
            const p = cfg.params;
            asked.push([p.action, p.fromBlock ?? p.startblock, p.topic1 ? 'out' : p.topic2 ? 'in' : '']);
            if (refuse) return { status: '0', message: 'NOTOK', result: 'Max rate limit reached' };
            if (p.action === 'txlist') return { status: '0', message: 'No transactions found', result: [] };
            const received = [{ address: USDC, topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', word(ETH_OTHER), word(ETH)], data: `0x${(5_000_000).toString(16).padStart(64, '0')}`, blockNumber: '0x65', timeStamp: `0x${now().toString(16)}`, logIndex: '0x5', transactionHash: '0xh3' }];
            // the one Blockscout already gave (the same index): not again
            const sent = [{ address: USDC, topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', word(ETH), word(ETH_OTHER)], data: `0x${(25_000_000).toString(16).padStart(64, '0')}`, blockNumber: '0x64', timeStamp: `0x${now().toString(16)}`, logIndex: '0x3', transactionHash: '0xh2' }];
            return { status: '1', message: 'OK', result: p.topic2 ? received : sent };
        });
        await bot.reply(`/wallet -add eth ${ETH}`);
        assert.deepEqual(asked, [], 'the first read: Blockscout\'s');
        assert.equal((await bot.dbGet('SELECT cursor_block FROM crypto_wallets')).cursor_block, 100);
        const before = bot.client.sent.length;
        head = 110;
        await W.checkWallets({ force: true });
        assert.deepEqual(asked, [['getLogs', 101, 'out'], ['getLogs', 101, 'in'], ['txlist', 101, '']]);
        const moves = await bot.dbAll("SELECT hash, direction, amount, asset FROM crypto_movements WHERE hash LIKE '0xh%' ORDER BY hash");
        assert.deepEqual(moves.map(m => [m.hash, m.direction, m.amount, m.asset]), [['0xh1', 'in', 0.5, 'ETH'], ['0xh2:3', 'out', 25, 'USDC'], ['0xh3:5', 'in', 5, 'USDC']]);
        assert.equal(sentSince(before).filter(t => /USDC/.test(t)).length, 1, 'only the new one notified');
        assert.equal((await bot.dbGet('SELECT cursor_block FROM crypto_wallets')).cursor_block, 110);
        // no new block: nothing asked; new blocks, the same balance and nonce: only the logs
        asked.length = 0;
        await W.checkWallets({ force: true });
        assert.deepEqual(asked, []);
        head = 120;
        await W.checkWallets({ force: true });
        assert.deepEqual(asked.map(a => a[0]), ['getLogs', 'getLogs']);
        // Etherscan refusing: read by Blockscout this time, from the same block next time
        refuse = true;
        head = 130;
        nonce = 2;
        await W.checkWallets({ force: true });
        const w = await bot.dbGet('SELECT cursor_block, last_error FROM crypto_wallets');
        assert.deepEqual([w.cursor_block, w.last_error], [120, null]);
        await bot.setSetting('wallets.etherscan.key', '');
    });

    test('unused anywhere: watched on Ethereum; later used on more chains: found (with its settings), not the ones removed by hand', async () => {
        explorer = { eth: 'used', base: 'unused', arbitrum: 'unused', optimism: 'unused', polygon: 'unused' };
        network.responder('get', 'eth.blockscout.com/api/v2/addresses/', errorHttp(404));
        rpc = {};
        const [r] = await bot.reply(`/wallet -add ${ETH}`);
        assert.match(r, /Nenhum uso nas redes EVM ainda: acompanhada na Ethereum/);
        assert.deepEqual((await chains()).map(c => c[0]), ['eth']);
        network.responder('get', 'eth.blockscout.com/api/v2/addresses/', { coin_balance: '2000000000000000000' });
        await bot.reply('/wallet -name 1 Hot');
        await bot.reply('/wallet -min 1 50');

        explorer.base = 'used';
        explorer.polygon = 'tokens';
        await W.checkWallets({ force: true });
        assert.deepEqual((await chains()).map(c => c[0]), ['eth'], 'a forced read does not search (the web button and -check do)');
        const [check] = await bot.reply('/wallet -check');
        assert.match(check, /🔎 Em uso em mais redes, agora acompanhadas: Hot · Base, Hot · Polygon/);
        assert.deepEqual(await chains(), [['eth', 'Hot', 1, 50], ['base', 'Hot', 1, 50], ['polygon', 'Hot', 1, 50]]);
        // the first read of a found chain only records: no notice of its past
        assert.equal((await bot.dbGet("SELECT seeded FROM crypto_wallets WHERE chain = 'base'")).seeded, 1);

        // Polygon removed by hand: the search does not bring it back; the background one runs every 6 h
        await bot.reply('/wallet -rm 3');
        explorer.arbitrum = 'used';
        W.resetWallets();
        await W.checkWallets();
        assert.deepEqual((await chains()).map(c => c[0]), ['eth', 'base', 'arbitrum'], 'the loop searches too');
        explorer.optimism = 'used';
        await W.checkWallets();
        assert.deepEqual((await chains()).map(c => c[0]), ['eth', 'base', 'arbitrum'], 'once every 6 h');
        await W.searchEvmChains({ force: true });
        assert.deepEqual((await chains()).map(c => c[0]), ['eth', 'base', 'arbitrum', 'optimism']);
        // added again by hand for every chain: the removed one comes back
        await bot.reply(`/wallet -add evm ${ETH}`);
        assert.deepEqual((await chains()).map(c => c[0]), ['eth', 'base', 'arbitrum', 'optimism', 'polygon']);
    });
});

describe('Crypto in the web', () => {
    let server;
    let base;
    let cookie;
    before(async () => {
        server = createServer();
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        base = `http://127.0.0.1:${server.address().port}`;
    });
    after(() => new Promise(r => server.close(r)));
    beforeEach(async () => {
        resetWeb();
        await bot.setSetting('zapbot.web.login', 'jorge');
        await bot.setSetting('zapbot.web.password', 'uma-senha-bem-longa');
        const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'jorge', password: 'uma-senha-bem-longa' }) });
        cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
    });
    const json = async (route) => (await fetch(base + route, { headers: { cookie } })).json();
    const manage = async (body) => {
        const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return { status: r.status, ...(await r.json()) };
    };

    test('wallets: add (read at once), the list with 30 days, the movements by direction, edit, check, delete', async () => {
        const added = await manage({ section: 'wallet', op: 'add', chain: 'btc', address: BTC, name: 'Fria' });
        assert.deepEqual([added.status, added.read, added.added], [200, true, 2]);
        const { wallets, chains } = await json('/api/crypto/wallets');
        assert.deepEqual([wallets[0].name, wallets[0].balance, wallets[0].balanceUsd, wallets[0].in30, wallets[0].out30, wallets[0].count30], ['Fria', 1, 100000, 100000, 50000, 2]);
        assert.ok(chains.some(c => c.key === 'sol'));
        const moves = await json(`/api/crypto/movements?wallet=${added.id}&days=30&direction=in`);
        assert.deepEqual(moves.movements.map(m => [m.hash, m.direction, m.url]), [['a1', 'in', 'https://mempool.space/tx/a1']]);
        assert.equal((await manage({ section: 'wallet', op: 'edit', id: added.id, alert: false, minUsd: '10' })).status, 200);
        assert.equal((await json('/api/crypto/wallets')).wallets[0].alert, false);
        assert.equal((await manage({ section: 'wallet', op: 'check' })).status, 200);
        assert.match((await manage({ section: 'wallet', op: 'add', chain: 'eth', address: 'nope' })).error, /não é um endereço Ethereum/);
        // automatic (no chain): an 0x on every EVM chain it is used on; the ones that could not be checked, said
        const evm = await manage({ section: 'wallet', op: 'add', chain: '', address: ETH, name: 'Hot' });
        assert.deepEqual([evm.status, evm.chains, evm.unknown], [200, ['Ethereum'], ['Base', 'Arbitrum', 'Optimism', 'Polygon']]);
        await manage({ section: 'wallet', op: 'delete', id: evm.id });
        // an EVM wallet: every EVM chain from its edit (or its ⋯); Bitcoin is not one
        const one = await manage({ section: 'wallet', op: 'add', chain: 'eth', address: ETH });
        assert.deepEqual((await json('/api/crypto/wallets')).chains.filter(c => c.evm).map(c => c.key), ['eth', 'base', 'arbitrum', 'optimism', 'polygon']);
        const edited = await manage({ section: 'wallet', op: 'edit', id: one.id, name: 'Hot', everyEvm: true });
        assert.deepEqual([edited.status, edited.chains, edited.unknown], [200, [], ['Base', 'Arbitrum', 'Optimism', 'Polygon']]);
        assert.equal((await json('/api/crypto/wallets')).wallets.find(w => w.id === one.id).name, 'Hot', 'the edit is saved too');
        const btc = (await json('/api/crypto/wallets')).wallets.find(w => w.chain === 'btc');
        assert.match((await manage({ section: 'wallet', op: 'evm', id: btc.id })).error, /não é uma rede EVM/);
        // every address at once (the ⋯ by Read all now): the EVM ones, each on the chains it is used on
        const all = await manage({ section: 'wallet', op: 'evmAll' });
        assert.deepEqual([all.status, all.addresses, all.chains, all.unknown.length], [200, 1, [], 4]);
        await manage({ section: 'wallet', op: 'delete', id: one.id });
        await manage({ section: 'wallet', op: 'delete', id: added.id });
        assert.deepEqual((await json('/api/crypto/wallets')).wallets, []);
    });

    test('one wallet for each address: its chains together, its settings, movements and removal; wallets.max counts addresses', async () => {
        const at = Date.now();
        for (const [chain, address, balance] of [['eth', ETH, 0.5], ['base', ETH, 2], ['btc', BTC, 0]]) {
            await bot.dbRun('INSERT INTO crypto_wallets (chain, address, name, balance, seeded, last_check_at, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)', [chain, address, 'Main', balance, at, at]);
        }
        const [eth, baseId] = (await bot.dbAll("SELECT id FROM crypto_wallets WHERE chain IN ('eth', 'base') ORDER BY id")).map(r => r.id);
        await bot.dbRun("INSERT INTO crypto_wallet_tokens (wallet_id, token, symbol, decimals, raw, amount, price, status, icon, updated_at) VALUES (?, ?, 'USDC', 6, '5000000', 5, 1, 'ok', 'https://img.example/usdc.png', ?)", [baseId, `0x${'a'.repeat(40)}`, at]);
        for (const [id, hash, when] of [[eth, 'h1', at - 3600_000], [baseId, 'h2', at - 60_000]]) {
            await bot.dbRun("INSERT INTO crypto_movements (wallet_id, hash, at, direction, asset, amount, amount_usd, status) VALUES (?, ?, ?, 'in', 'ETH', 0.1, 300, 'confirmed')", [id, hash, when]);
        }
        const { groups } = await json('/api/crypto/wallets');
        const g = groups.find(x => x.address === ETH);
        assert.deepEqual([groups.length, g.ids, g.chains.map(c => c.name), g.evm, g.count30], [2, [eth, baseId], ['Ethereum', 'Base'], true, 2]);
        // the most valued first: 2 ETH, 0.5 ETH, $5
        assert.deepEqual(g.assets.map(a => [a.symbol, a.chain, a.native, a.icon, a.badge]), [
            ['ETH', 'base', true, '/api/crypto/icon?coin=ETH', '/api/crypto/icon?chain=base'],
            ['ETH', 'eth', true, '/api/crypto/icon?coin=ETH', '/api/crypto/icon?chain=eth'],
            ['USDC', 'base', false, `/api/crypto/icon?chain=base&token=0x${'a'.repeat(40)}`, '/api/crypto/icon?chain=base']]);
        assert.ok(!groups.find(x => x.address === BTC).assets.length, 'no coin: nothing listed');
        // the settings are of the address: on every chain of it
        await manage({ section: 'wallet', op: 'edit', id: eth, name: 'Hot', alert: false });
        assert.deepEqual(await bot.dbAll("SELECT name, alert FROM crypto_wallets WHERE address = ? ORDER BY id", [ETH]), [{ name: 'Hot', alert: 0 }, { name: 'Hot', alert: 0 }]);
        // the movements of all its chains, the newest first, with the chain
        const moves = await json(`/api/crypto/movements?wallet=${eth},${baseId}&days=30`);
        assert.deepEqual([moves.movements.map(m => [m.hash, m.chain]), moves.summary.count, moves.wallet.chains], [[['h2', 'base'], ['h1', 'eth']], 2, ['eth', 'base']]);
        // the other side by the name we know: one of our wallets, a contract the explorer named (kept)
        const contract = `0x${'c'.repeat(40)}`;
        await bot.dbRun("UPDATE crypto_movements SET counterparty = ? WHERE hash = 'h1'", [BTC]);
        await bot.dbRun("UPDATE crypto_movements SET counterparty = ? WHERE hash = 'h2'", [contract]);
        await bot.dbRun("INSERT INTO crypto_contract_names (chain, address, name, updated_at) VALUES ('base', ?, 'Morpho', ?)", [contract, at]);
        const named = await json(`/api/crypto/movements?wallet=${eth},${baseId}&days=30`);
        assert.deepEqual(named.movements.map(m => [m.hash, m.counterpartyName, m.counterpartyKind]), [['h2', 'Morpho', 'contract'], ['h1', 'Main', 'wallet']]);
        // the summary of this wallet only: each coin of each chain
        const pf = await json(`/api/crypto/portfolio?days=30&ids=${eth},${baseId}`);
        assert.deepEqual([pf.wallets, pf.holdings.map(h => [h.id, h.symbol, h.token])], [2, [[eth, 'ETH', null], [baseId, 'ETH', null], [baseId, 'USDC', `0x${'a'.repeat(40)}`]]]);
        // wallets.max counts the addresses: another chain of one already watched fits, a new address does not
        await bot.setSetting('wallets.max', 2);
        assert.equal((await W.addWallet({ chain: 'optimism', address: ETH })).ok, true);
        assert.match((await W.addWallet({ chain: 'btc', address: BTC_OTHER })).error, /No máximo 2 carteiras .*um endereço em várias redes conta uma/);
        // removed: from every chain, and none kept to skip (added again, it is searched everywhere)
        await bot.dbRun("INSERT INTO crypto_wallet_skips (chain, address) VALUES ('polygon', ?)", [ETH]);
        assert.equal((await manage({ section: 'wallet', op: 'deleteAddress', id: baseId })).ok, true);
        assert.deepEqual([(await bot.dbGet('SELECT COUNT(*) AS n FROM crypto_wallets WHERE address = ?', [ETH])).n, (await bot.dbGet('SELECT COUNT(*) AS n FROM crypto_wallet_skips')).n,
            (await bot.dbGet('SELECT COUNT(*) AS n FROM crypto_movements')).n], [0, 0, 0]);
    });

    test('the icons: fetched once and served as a PNG of 64 px; a token\'s icon on the local network (or plain http) refused', async () => {
        const dns = require('dns').promises;
        const lookup = dns.lookup;
        dns.lookup = async (host) => [{ address: host === 'evil.example' ? '192.168.0.10' : '93.184.216.34', family: 4 }];
        try {
            const png = await require('sharp')({ create: { width: 200, height: 200, channels: 4, background: '#3366ff' } }).png().toBuffer();
            network.responder('get', 'icons.llamao.fi/icons/chains/rsz_base.jpg', png);
            const icon = async (q) => fetch(`${base}/api/crypto/icon?${q}`, { headers: { cookie } });
            const r = await icon('chain=base');
            const body = Buffer.from(await r.arrayBuffer());
            assert.deepEqual([r.status, r.headers.get('content-type'), (await require('sharp')(body).metadata()).width], [200, 'image/png', 64]);
            const calls = network.calls.length;
            assert.equal((await icon('chain=base')).status, 200);
            assert.equal(network.calls.length, calls, 'the second time from the copy');
            // a token: the URL kept with it; on the local network (or not an image): none (the page draws the letter)
            const at = Date.now();
            await bot.dbRun('INSERT INTO crypto_wallets (chain, address, created_at) VALUES (?, ?, ?)', ['base', ETH, at]);
            const id = (await bot.dbGet('SELECT id FROM crypto_wallets')).id;
            for (const [token, url] of [['b', 'https://evil.example/x.png'], ['d', 'http://img.example/plain.png']]) {
                await bot.dbRun("INSERT INTO crypto_wallet_tokens (wallet_id, token, symbol, decimals, raw, amount, status, icon, updated_at) VALUES (?, ?, 'X', 0, '1', 1, 'ok', ?, ?)", [id, `0x${token.repeat(40)}`, url, at]);
            }
            const before = network.calls.length;
            for (const token of ['b', 'd']) assert.equal((await icon(`chain=base&token=0x${token.repeat(40)}`)).status, 404, token);
            // only DefiLlama's icon by the contract (the next source), never the local network or plain http
            assert.deepEqual(network.calls.slice(before).map(c => c.url.split('/icons/')[0]), ['https://token-icons.llamao.fi', 'https://token-icons.llamao.fi']);
            assert.equal((await icon('chain=base&token=nope')).status, 404);
            assert.equal((await icon('coin=DOGE')).status, 404);
        } finally {
            dns.lookup = lookup;
        }
    });

    test('the summary: exact balances from the chain, the market apart from the flows (Modified Dietz), a wallet without history said so', async () => {
        bot.src('crypto/portfolio').resetPortfolio();
        const DAY = 86_400_000;
        // Binance: every daily close 90000 (SOL 150), every hourly close 99000 (SOL 160); now 100000, 24 h ago 100000/1.025
        const CLOSE = { BTCUSDT: { '1d': 90000, '1h': 99000 }, SOLUSDT: { '1d': 150, '1h': 160 } };
        network.responder('get', 'api.binance.com/api/v3/klines', (url, cfg) => {
            const close = CLOSE[cfg.params.symbol]?.[cfg.params.interval];
            if (!close) return errorHttp(400);
            const span = cfg.params.interval === '1h' ? 3_600_000 : DAY;
            const out = [];
            for (let open = cfg.params.startTime; open <= Date.now() && out.length < cfg.params.limit; open += span) out.push([open, '0', '0', '0', String(close), '0', open + span - 1]);
            return out;
        });
        network.responder('get', 'api.binance.com/api/v3/ticker/24hr', [
            { symbol: 'BTCUSDT', lastPrice: '100000', openPrice: String(100000 / 1.025) },
            { symbol: 'SOLUSDT', lastPrice: '200', openPrice: '190' }
        ]);
        const added = await manage({ section: 'wallet', op: 'add', chain: 'btc', address: BTC, name: 'Fria' });
        assert.equal(added.status, 200);
        // the read of today is kept (Solana's history; the others have their own in the chain)
        assert.deepEqual(await bot.dbAll('SELECT wallet_id, balance, price FROM crypto_wallet_daily'), [{ wallet_id: added.id, balance: 1, price: 100000 }]);
        // a Solana wallet with no daily reading yet: in the total, out of the history (and said why)
        await bot.dbRun("INSERT INTO crypto_wallets (chain, address, name, balance, seeded, created_at) VALUES ('sol', ?, 'Quente', 3, 1, 1)", [SOL]);

        const pf = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual([pf.days, pf.wallets, pf.total, pf.inPeriod], [30, 2, 100000 + 3 * 200, 1]);
        assert.deepEqual(pf.outOfPeriod.map(o => [o.name, o.chain, o.reason, o.since]), [['Quente', 'sol', 'loading', null]]);
        assert.deepEqual(pf.assets.map(a => [a.symbol, a.amount, a.price, a.usd]), [['BTC', 1, 100000, 100000], ['SOL', 3, 200, 600]]);
        assert.equal(pf.assets[0].change24h.toFixed(4), '2.5000');
        assert.equal(pf.assets[0].changePeriod.toFixed(4), (100000 / 90000 * 100 - 100).toFixed(4));
        assert.equal(pf.assets[1].share.toFixed(6), (600 / 100600).toFixed(6));

        // the balance of the address a month ago, exact: 1 BTC now − 1 that came in (1 h ago) + 0.5 that went out and its
        // fee (2 h ago) = 0.50001; valued at the close of that day
        const p = pf.changePeriod;
        const v0 = 0.50001 * 90000;
        const flows = (1 - 0.50001) * 90000; // both at the close of their day
        assert.equal(p.start.toFixed(2), v0.toFixed(2));
        assert.equal(p.end, 100000);
        assert.equal(p.flows.toFixed(2), flows.toFixed(2));
        // the market: what the price did to what was held (1 BTC from 90000 to 100000, the flows at 90000)
        assert.equal(p.market.toFixed(2), '10000.00');
        // between the bounds (all the flows weighted 1 or 0); the in (1 h ago) and the out (2 h ago) nearly cancel in
        // Σ w·flow (1·1 h − 0.50001·2 h < 0), so the upper bound gets a tolerance of a millionth (the ms of the run)
        assert.ok(p.pct > (10000 / (v0 + flows)) * 100 && p.pct < (10000 / v0) * 100 * (1 + 1e-6), `Modified Dietz between the bounds: ${p.pct}`);
        assert.equal(pf.series[0].usd.toFixed(2), v0.toFixed(2));
        assert.equal(pf.series.at(-1).usd, 100000);
        // the low: v0, unless UTC midnight fell between the out (2 h ago) and the in (1 h ago): then that day closed with 0
        const day = (ago) => Math.floor((Date.now() - ago) / DAY);
        const low = day(3_600_000) === day(7_200_000) ? v0 : 0;
        assert.deepEqual([pf.high, pf.low.toFixed(2)], [100000, low.toFixed(2)]);

        // 24 h: the balance of 24 h ago at the price of 24 h ago; the flows at the close of their hour
        const d = pf.change24h;
        const v24 = 0.50001 * (100000 / 1.025);
        const flows24 = (1 - 0.50001) * 99000;
        assert.equal(d.start.toFixed(2), v24.toFixed(2));
        assert.equal(d.flows.toFixed(2), flows24.toFixed(2));
        assert.equal(d.market.toFixed(2), (100000 - v24 - flows24).toFixed(2));

        assert.equal((await json('/api/crypto/portfolio?days=999')).days, 30, 'a period that does not exist: 30 days');
        // the grid: the value at the price now
        assert.equal((await json('/api/crypto/wallets')).wallets[0].balanceUsd, 100000);
    });

    test('Solana: the exact history (postBalances), a little at a time until the first transaction; meanwhile out', async () => {
        const P = bot.src('crypto/portfolio');
        P.resetPortfolio();
        const DAY = 86_400_000;
        const at = (days) => Math.floor((Date.now() - days * DAY) / 1000);
        // newest first, as the RPC gives them: the balance of the address after each one
        const sigs = [{ signature: 's3', blockTime: at(2), slot: 3, sol: 2 }, { signature: 's2', blockTime: at(20), slot: 2, sol: 3 }, { signature: 's1', blockTime: at(40), slot: 1, sol: 1 }];
        network.responder('post', 'api.mainnet-beta.solana.com', (url, cfg) => {
            const { method, params } = cfg.body;
            if (method === 'getSignaturesForAddress') {
                const from = params[1].before ? sigs.findIndex(x => x.signature === params[1].before) + 1 : 0;
                return { result: sigs.slice(from, from + params[1].limit).map(({ sol, ...x }) => x) };
            }
            const x = sigs.find(y => y.signature === params[0]);
            return { result: { blockTime: x.blockTime, slot: x.slot, transaction: { message: { accountKeys: [{ pubkey: SOL_OTHER }, { pubkey: SOL }] } }, meta: { err: null, fee: 5000, preBalances: [0, 0], postBalances: [7e9, x.sol * 1e9] } } };
        });
        network.responder('get', 'api.binance.com/api/v3/klines', (url, cfg) => {
            const span = cfg.params.interval === '1h' ? 3_600_000 : DAY;
            const out = [];
            for (let open = cfg.params.startTime; open <= Date.now() && out.length < cfg.params.limit; open += span) out.push([open, '0', '0', '0', '150', '0', open + span - 1]);
            return out;
        });
        network.responder('get', 'api.binance.com/api/v3/ticker/24hr', [{ symbol: 'SOLUSDT', lastPrice: '200', openPrice: '190' }]);
        await bot.dbRun("INSERT INTO crypto_wallets (chain, address, name, balance, seeded, created_at) VALUES ('sol', ?, 'Quente', 2, 1, 1)", [SOL]);
        const wallets = () => bot.dbAll('SELECT * FROM crypto_wallets');

        // the first round reads 2 (the budget): the history reaches 20 days back, not 30
        await P.backfillSolana(await wallets(), { budget: 2, delayMs: 0 });
        assert.deepEqual((await bot.dbAll('SELECT sig, balance FROM crypto_balance_points ORDER BY at')).map(r => [r.sig, r.balance]), [['s2', 3], ['s3', 2]]);
        let pf = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual(pf.outOfPeriod.map(o => [o.reason, o.since]), [['loading', sigs[1].blockTime * 1000]]);

        // the second one gets to the first transaction: complete, in the period
        await P.backfillSolana(await wallets(), { budget: 2, delayMs: 0 });
        assert.equal((await bot.dbGet('SELECT history_done FROM crypto_wallets')).history_done, 1);
        pf = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual([pf.inPeriod, pf.outOfPeriod], [1, []]);
        // 30 days ago: 1 SOL at 150; +2 (20 days ago) and −1 (2 days ago) at 150; now 2 at 200
        const p = pf.changePeriod;
        assert.deepEqual([p.start, p.flows, p.end, Number(p.market.toFixed(6))], [150, 150, 400, 100]);
        // done: only the new ones are read
        const reads = network.calls.filter(c => c.cfg.body?.method === 'getTransaction').length;
        await P.backfillSolana(await wallets(), { budget: 2, delayMs: 0 });
        assert.equal(network.calls.filter(c => c.cfg.body?.method === 'getTransaction').length, reads);

        // HTTP 429: it waits (no request until the pause ends), not one more each minute
        await bot.dbRun('UPDATE crypto_wallets SET history_done = 0');
        network.responder('post', 'api.mainnet-beta.solana.com', () => errorHttp(429));
        const calls = () => network.calls.filter(c => String(c.url).includes('solana')).length;
        const before = calls();
        await P.backfillSolana(await wallets(), { budget: 2, delayMs: 0 });
        const after = calls();
        assert.ok(after > before, 'it tried');
        await P.backfillSolana(await wallets(), { budget: 2, delayMs: 0 });
        assert.equal(calls(), after);
    });

    test('the summary with the tokens: the history of each one by its transfers; a rebasing one out; the receipts apart', async () => {
        const DAY = 86_400_000;
        const TKN = `0x${'7'.repeat(40)}`;
        const REB = `0x${'8'.repeat(40)}`;
        const iso = (days) => new Date(Date.now() - days * DAY).toISOString();
        network.responder('get', 'api.binance.com/api/v3/klines', (url, cfg) => {
            const span = cfg.params.interval === '1h' ? 3_600_000 : DAY;
            const out = [];
            for (let open = cfg.params.startTime; open <= Date.now() && out.length < cfg.params.limit; open += span) out.push([open, '0', '0', '0', '3000', '0', open + span - 1]);
            return out;
        });
        network.responder('get', 'api.binance.com/api/v3/ticker/24hr', [{ symbol: 'ETHUSDT', lastPrice: '3300', openPrice: '3000' }]);
        // the coin: 2 ETH all the time (an empty balance history, complete)
        network.responder('get', '/coin-balance-history', { items: [] });
        // TKN: 10 now; +4 ten days ago, +6 forty days ago. REB: 5 now, but only 4 came in (a rebase)
        network.responder('get', '/token-transfers', (url, cfg) => ({
            items: cfg.params?.token === TKN
                ? [{ timestamp: iso(10), from: { hash: ETH_OTHER }, to: { hash: ETH }, total: { value: '4000000000000000000' } }, { timestamp: iso(40), from: { hash: ETH_OTHER }, to: { hash: ETH }, total: { value: '6000000000000000000' } }]
                : cfg.params?.token === REB ? [{ timestamp: iso(20), from: { hash: ETH_OTHER }, to: { hash: ETH }, total: { value: '4000000000000000000' } }] : []
        }));
        const added = await manage({ section: 'wallet', op: 'add', chain: 'eth', address: ETH, name: 'Principal' });
        assert.equal(added.status, 200);
        const insert = (token, symbol, raw, amount, price, status, reason = null) => bot.dbRun(`INSERT OR REPLACE INTO crypto_wallet_tokens (wallet_id, token, symbol, decimals, raw, amount, price, status, reason, updated_at)
            VALUES (?, ?, ?, 18, ?, ?, ?, ?, ?, 1)`, [added.id, token, symbol, raw, amount, price, status, reason]);
        await bot.dbRun('DELETE FROM crypto_wallet_tokens');
        await insert(TKN, 'TKN', '10000000000000000000', 10, 3, 'ok');
        await insert(REB, 'REB', '5000000000000000000', 5, 1, 'ok');
        await insert(`0x${'9'.repeat(40)}`, 'aEthWETH', '1000000000000000000', 1, 3000, 'defi');
        await insert(`0x${'6'.repeat(40)}`, 'FREE', '1', 1000, null, 'unpriced', 'noPrice');
        // DefiLlama: TKN 2 every day, 2.5 a day ago, 3 now; REB 1
        const price = (key, at) => (key.endsWith(TKN) ? (at == null ? 3 : 2.5) : 1);
        network.responder('get', 'coins.llama.fi/prices/', (url) => {
            const keys = decodeURIComponent(url.split('/').pop().split('?')[0]).split(',');
            const at = url.includes('/historical/') ? 1 : null;
            return { coins: Object.fromEntries(keys.map(k => [k, { price: price(k, at), confidence: 0.99 }])) };
        });
        network.responder('get', 'coins.llama.fi/chart/', (url, cfg) => {
            const key = decodeURIComponent(url.split('/chart/')[1]);
            const prices = [];
            for (let k = 0; k < cfg.params.span && (cfg.params.start + k * 86400) * 1000 <= Date.now(); k++) prices.push({ timestamp: cfg.params.start + k * 86400 + 120, price: key.endsWith(TKN) ? 2 : 1 });
            return { coins: { [key]: { confidence: 0.99, prices } } };
        });

        const pf = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual([pf.wallets, pf.tokens, pf.inPeriod], [1, 2, 2]);
        assert.deepEqual(pf.outOfPeriod.map(o => [o.symbol, o.reason]), [['REB', 'inconsistent']]);
        assert.deepEqual(pf.defiTokens.map(o => o.symbol), ['aEthWETH']);
        assert.deepEqual(pf.unpricedTokens.map(o => [o.symbol, o.reason]), [['FREE', 'noPrice']]);
        assert.equal(pf.total, 2 * 3300 + 10 * 3 + 5 * 1);
        const tkn = pf.assets.find(a => a.symbol === 'TKN');
        assert.deepEqual([tkn.token, tkn.chain, tkn.amount, tkn.price, tkn.usd, Number(tkn.change24h.toFixed(6)), Number(tkn.changePeriod.toFixed(6))], [true, 'eth', 10, 3, 30, 20, 50]);
        // 30 days ago: 2 ETH at 3000 and 6 TKN at 2; +4 TKN (10 days ago) at 2; now 2 × 3300 and 10 × 3
        const p = pf.changePeriod;
        assert.deepEqual([p.start, p.flows, p.end, Number(p.market.toFixed(6))], [6012, 8, 6630, 610]);
        // 24 h: TKN 10 at 2.5 → 3, ETH 3000 → 3300
        const d = pf.change24h;
        assert.deepEqual([d.start, d.flows, d.end, Number(d.market.toFixed(6))], [6025, 0, 6630, 605]);

        // 🚫 in the web: TKN marked as spam leaves the total and goes to the suspicious ones; ↩️ brings it back
        assert.equal((await manage({ section: 'wallet', op: 'spam', chain: 'eth', token: TKN, spam: true })).status, 200);
        let marked = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual([marked.total, marked.assets.some(a => a.symbol === 'TKN')], [2 * 3300 + 5, false]);
        assert.deepEqual(marked.unpricedTokens.map(o => [o.symbol, o.reason]), [['FREE', 'noPrice'], ['TKN', 'marked']].sort());
        assert.equal((await json('/api/crypto/wallets')).wallets[0].tokens.find(x => x.token === TKN).marked, true);
        assert.match((await manage({ section: 'wallet', op: 'spam', chain: 'eth', token: 'x' })).error, /not a token contract/);
        await manage({ section: 'wallet', op: 'spam', chain: 'eth', token: TKN, spam: false });
        marked = await json('/api/crypto/portfolio?days=30');
        assert.equal(marked.total, pf.total);
        // the re-read of the histories: in the background, its progress up to 100%; the summary after it the same
        const started = await manage({ section: 'wallet', op: 'rehistory', days: 30 });
        assert.deepEqual([started.status, started.total], [200, 3]);
        for (let i = 0; i < 50 && (await json('/api/crypto/reread')).running; i++) await new Promise(r => setTimeout(r, 20));
        const status = await json('/api/crypto/reread');
        assert.deepEqual([status.running, status.done, status.pct], [false, 3, 100]);
        const again = await json('/api/crypto/portfolio?days=30');
        // REB (out of the chart: inconsistent) is $5 of the total
        assert.deepEqual([again.total, again.reread.pct, again.outUsd], [pf.total, 100, 5]);
        // not spam: a suspicious one (FREE, no price) is shown as any other, without a value
        await manage({ section: 'wallet', op: 'spam', chain: 'eth', token: `0x${'6'.repeat(40)}`, spam: false });
        const free = (await json('/api/crypto/wallets')).wallets[0].tokens.find(x => x.symbol === 'FREE');
        assert.deepEqual([free.status, free.reason, free.trusted, free.usd], ['ok', null, true, null]);
        assert.deepEqual([(await json('/api/crypto/portfolio?days=30')).unpricedTokens, (await json('/api/crypto/portfolio?days=30')).total], [[], pf.total]);
    });

    test('the report: net worth (wallets + DeFi − debts), by platform, the exposure (WETH is ETH, stables as USD), the leverage, the history', async () => {
        const DAY = 86_400_000;
        network.responder('get', 'api.binance.com/api/v3/klines', (url, cfg) => {
            const span = cfg.params.interval === '1h' ? 3_600_000 : DAY;
            const out = [];
            for (let open = cfg.params.startTime; open <= Date.now() && out.length < cfg.params.limit; open += span) out.push([open, '0', '0', '0', '3000', '0', open + span - 1]);
            return out;
        });
        network.responder('get', 'api.binance.com/api/v3/ticker/24hr', [{ symbol: 'ETHUSDT', lastPrice: '3300', openPrice: '3000' }]);
        network.responder('get', '/coin-balance-history', { items: [] });
        network.responder('get', '/token-balances', []);
        assert.equal((await manage({ section: 'wallet', op: 'add', chain: 'eth', address: ETH, name: 'Principal' })).status, 200);

        const { saveStatus } = bot.src('defi/alerts');
        const position = async (protocol, wallet, name, status) => {
            const r = await bot.dbRun('INSERT INTO defi_positions (protocol, wallet, name, created_at) VALUES (?, ?, ?, 1)', [protocol, wallet, name]);
            const p = await bot.dbGet('SELECT * FROM defi_positions WHERE id = ?', [r.lastID]);
            if (status.error) await saveStatus(p, null, status.error); else await saveStatus(p, { status, hf: status.hf ?? null });
            return p;
        };
        // Aave: 2 WETH ($6,000) and 4,000 USDC supplied, 3,000 USDC owed; Project X: 30 WHYPE + 300 USDC, fees 1 WHYPE + 10 USDC
        // its interest by year: $100 earned, $150 owed (as the status of a read gives it)
        const aave = await position('aave', ETH, 'Empréstimo', { kind: 'lending', hf: 1.8, suppliedUsd: 10000, borrowedUsd: 3000, netUsd: 7000,
            yieldUsd: 100, costUsd: 150, interestUsd: -50, supplyApy: 0.01, borrowApy: 0.05, netApy: -50 / 7000, carry: 100 / 150, rewardsUsd: 0, partial: false,
            parts: [{ supplied: [{ symbol: 'WETH', qty: 2, usd: 6000 }, { symbol: 'USDC', qty: 4000, usd: 4000 }], owed: [{ symbol: 'USDC', qty: 3000, usd: 3000 }] }] });
        const prjx = await position('prjx', ETH, 'Pool', { kind: 'liquidity', inRange: true, outOfRange: 0, valueUsd: 1500, feesUsd: 50,
            parts: [{ amounts: [{ symbol: 'WHYPE', qty: 30, usd: 1200 }, { symbol: 'USDC', qty: 300, usd: 300 }], fees: [{ symbol: 'WHYPE', qty: 1, usd: 40 }, { symbol: 'USDC', qty: 10, usd: 10 }] }] });
        const orca = await position('orca', null, 'Sem leitura', { error: 'timeout' });
        assert.deepEqual((await bot.dbAll('SELECT position_id, net_usd FROM defi_daily ORDER BY position_id')).map(r => [r.position_id, r.net_usd]), [[aave.id, 7000], [prjx.id, 1550]]);

        let r = await json('/api/crypto/report?days=30');
        assert.deepEqual([r.walletsUsd, r.defiAssets, r.defiDebt, r.netWorth, r.worstHf], [6600, 11550, 3000, 15150, 1.8]);
        assert.equal(r.leverage.toFixed(6), (3000 / 15150).toFixed(6));
        assert.deepEqual(r.missing, [{ name: 'Sem leitura', protocol: 'Orca', error: 'timeout' }]);
        assert.deepEqual(r.platforms.map(x => [x.kind, x.name, x.net]), [['wallet', 'Principal', 6600], ['defi', 'Empréstimo', 7000], ['defi', 'Pool', 1550], ['defi', 'Sem leitura', null]]);
        // ETH: 2 in the wallet + 2 WETH; USD: 4,000 + 300 + 10 − 3,000; HYPE: 30 + 1 WHYPE
        assert.deepEqual(r.exposure.map(e => [e.asset, e.qty, e.long, e.short, e.net]), [['ETH', 4, 12600, 0, 12600], ['USD', 1310, 4310, 3000, 1310], ['HYPE', 31, 1240, 0, 1240]]);
        assert.equal(r.gap, 0);
        // the interest: now (the lending registrations) and of each day kept
        const i = r.interest;
        assert.deepEqual([i.yieldUsd, i.costUsd, i.interestUsd, i.supplyApy, i.borrowApy, i.positions.length], [100, 150, -50, 0.01, 0.05, 1]);
        assert.equal(i.netApy.toFixed(8), (-50 / 7000).toFixed(8));
        assert.deepEqual(i.history.map(h => [h.yieldUsd, h.costUsd, h.complete]), [[100, 150, true]]);
        // a registration without a value: the DeFi of the history is not drawn (not even now)
        assert.deepEqual([r.defiSince, r.series.at(-1).defi], [null, null]);

        // without it, and with the values of yesterday kept: the history of the DeFi starts at the end of yesterday
        await bot.dbRun('DELETE FROM defi_positions WHERE id = ?', [orca.id]);
        const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10);
        await bot.dbRun('INSERT OR REPLACE INTO defi_daily (position_id, day, net_usd, value_usd, debt_usd, yield_usd, cost_usd) VALUES (?, ?, 6500, 9500, 3000, 120, 150), (?, ?, 1400, NULL, NULL, NULL, NULL)', [aave.id, yesterday, prjx.id, yesterday]);
        r = await json('/api/crypto/report?days=7');
        // the rates of yesterday (120 / 9,500) and the interest of the period: each day's by year / 365
        assert.deepEqual(r.interest.history.map(h => [h.day, h.supplyApy, h.borrowApy]), [[yesterday, 120 / 9500, 0.05], [new Date().toISOString().slice(0, 10), 0.01, 0.05]]);
        assert.deepEqual([r.interest.period.days, r.interest.period.from], [2, yesterday]);
        assert.ok(Math.abs(r.interest.period.yieldUsd - 220 / 365) < 1e-9 && Math.abs(r.interest.period.costUsd - 300 / 365) < 1e-9);
        const today = Math.floor(Date.now() / DAY) * DAY;
        assert.equal(r.defiSince, today);
        const atToday = r.series.find(p => p.at === today);
        assert.deepEqual([atToday.wallets, atToday.defi, atToday.total, atToday.layers], [6000, 7900, 13900, { 'Aave V3': 6500, 'Project X': 1400 }]);
        assert.deepEqual([r.series.at(-1).defi, r.series.at(-1).total], [8550, 15150]);
        assert.ok(r.series.filter(p => p.at < today).every(p => p.defi === null), 'before it was kept: not drawn');
    });

    test('DeFi: the registrations with their alerts; edit checks the health factor and the kind', async () => {
        const added = await manage({ section: 'defi', op: 'add', protocol: 'aave', wallet: ETH, name: 'Empréstimo' });
        assert.equal(added.status, 200);
        assert.match((await manage({ section: 'defi', op: 'add', protocol: 'aave', wallet: ETH })).error, /already registered/);
        assert.match((await manage({ section: 'defi', op: 'add', protocol: 'morpho', wallet: 'x' })).error, /not an EVM address/);
        assert.match((await manage({ section: 'defi', op: 'edit', id: added.id, alertHf: '0.9' })).error, /between 1 and 10/);
        assert.equal((await manage({ section: 'defi', op: 'edit', id: added.id, alert: true, alertHf: '1.4', recipients: [{ email: 'eu@example.com' }] })).status, 200);
        const { positions } = await json('/api/crypto/defi');
        assert.deepEqual([positions[0].protocol, positions[0].kind, positions[0].alert, positions[0].alertHf, positions[0].recipients], ['aave', 'lending', true, 1.4, [{ email: 'eu@example.com' }]]);
        // The 🔔/🔕 of the card sends only the alert: the health factor and the recipients stay
        await manage({ section: 'defi', op: 'edit', id: added.id, alert: false });
        const [off] = (await json('/api/crypto/defi')).positions;
        assert.deepEqual([off.alert, off.alertHf, off.recipients], [false, 1.4, [{ email: 'eu@example.com' }]]);
        await manage({ section: 'defi', op: 'delete', id: added.id });
        assert.deepEqual((await json('/api/crypto/defi')).positions, []);
    });

    test('the page prefetches crypto.js and app.js runs it when the Finance screen opens', async () => {
        const html = await (await fetch(`${base}/`)).text();
        assert.match(html, /<link rel="prefetch" href="\/crypto\.js\?v=[\w-]+" as="script">/);
        assert.match(await (await fetch(`${base}/app.js`)).text(), /lazyScript\('\/crypto\.js'\)\.then\(\(\) => showCrypto\(content, tab\)\)/);
        assert.match(await (await fetch(`${base}/crypto.js`)).text(), /async function showCrypto\(content, tab = null\)/);
    });
});

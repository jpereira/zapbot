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
    btcTxs = [btcIn('a1', 100_000_000), btcOut('a2', 50_000_000)];
    ethTxs = [{ hash: '0xh1', timestamp: new Date(Date.now() - 3600_000).toISOString(), from: { hash: ETH_OTHER }, to: { hash: ETH }, value: '500000000000000000', fee: { value: '0' }, status: 'ok', block_number: 1 }];
    ethTokens = [{ transaction_hash: '0xh2', log_index: 3, timestamp: new Date(Date.now() - 1800_000).toISOString(), from: { hash: ETH }, to: { hash: ETH_OTHER }, total: { value: '25000000', decimals: '6' }, token: { symbol: 'USDC', exchange_rate: '1' } }];
    network.responder('get', 'api.binance.com', (url, cfg) => {
        const price = { BTCUSDT: '100000', ETHUSDT: '3000', SOLUSDT: '200' }[cfg.params?.symbol];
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
        await manage({ section: 'wallet', op: 'delete', id: added.id });
        assert.deepEqual((await json('/api/crypto/wallets')).wallets, []);
    });

    test('the summary: the total, the assets with 24 h and the period, and the history estimated back by the movements', async () => {
        bot.src('crypto/portfolio').resetPortfolio();
        const DAY = 86_400_000;
        // the daily closes of BTC: 90000 for the whole month; the 24 h change: +2.5%
        network.responder('get', 'api.binance.com/api/v3/klines', (url, cfg) => Array.from({ length: cfg.params.limit }, (_, i) => {
            const close = Date.now() - (cfg.params.limit - 1 - i) * DAY - DAY / 2;
            return [close - DAY, '0', '0', '0', '90000', '0', close];
        }));
        network.responder('get', 'api.binance.com/api/v3/ticker/24hr', [{ symbol: 'BTCUSDT', priceChangePercent: '2.5' }]);
        const added = await manage({ section: 'wallet', op: 'add', chain: 'btc', address: BTC, name: 'Fria' });
        assert.equal(added.status, 200);
        // the read of today is kept: the history is real from now on
        assert.deepEqual(await bot.dbAll('SELECT wallet_id, balance, price FROM crypto_wallet_daily'), [{ wallet_id: added.id, balance: 1, price: 100000 }]);

        const pf = await json('/api/crypto/portfolio?days=30');
        assert.deepEqual([pf.days, pf.total, pf.wallets], [30, 100000, 1]);
        assert.deepEqual(pf.periods, [7, 30, 90, 365, 1095]);
        const [btc] = pf.assets;
        assert.deepEqual([btc.symbol, btc.amount, btc.price, btc.change24h, btc.share], ['BTC', 1, 100000, 2.5, 1]);
        assert.equal(btc.changePeriod.toFixed(2), '11.11');
        // a month ago: the 1 BTC that came in (1 h ago) taken out, the 0.5 that went out (2 h ago, and its fee) back
        assert.equal(pf.series[0].usd.toFixed(1), (0.50001 * 90000).toFixed(1));
        assert.equal(pf.series.at(-1).usd, 100000);
        assert.equal(pf.estimated, true);
        assert.equal(pf.changePeriod.pct.toFixed(2), ((100000 / (0.50001 * 90000) - 1) * 100).toFixed(2));
        assert.equal(pf.change24h.pct.toFixed(2), '2.50');
        assert.equal((await json('/api/crypto/portfolio?days=999')).days, 30, 'a period that does not exist: 30 days');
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

    test('the page loads crypto.js', async () => {
        const html = await (await fetch(`${base}/`)).text();
        assert.ok(html.indexOf('/flows.js') < html.indexOf('/crypto.js'));
        assert.match(await (await fetch(`${base}/crypto.js`)).text(), /async function showCrypto\(content\)/);
    });
});

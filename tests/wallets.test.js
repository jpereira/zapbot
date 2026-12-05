/*
 * /wallet (src/crypto): Bitcoin (mempool.space), Ethereum (Blockscout, the coin and an ERC-20) and Solana (the RPC, SOL
 * and an SPL token), read without a network: the first read only records, a new movement notifies (from the least in
 * US$), a pending one gets confirmed, the retention, the command (list, history, alert, min, name, rm).
 */
const bot = require('./helpers/bot');

const { test, before, after, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network, errorHttp } = bot;
const W = bot.src('crypto/wallets');
const { resetPrices } = bot.src('crypto/prices');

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

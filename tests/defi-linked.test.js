/*
 * /defi with the /wallet wallets (src/defi/linked.js): one address book, the registrations the bot
 * makes from it, /wallet -defi, the -rm that sticks and the Orca positions found.
 */
const bot = require('./helpers/bot');

const path = require('path');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network } = bot;
const linked = bot.src('defi/linked');
const orca = bot.src('defi/orca');

const ETH = '0x12b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const SOL = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const POSITION = 'ime16qBVbQBfByHQPME5gdCMhX9e2NqpL8UB5sJVPcg';
const NFT = '9UkHH3evduHjCojFxGGabCvRyRLsimbUY8iiNSaCoQqv';
const POOL = 'J7HzHnKDshpc5Dvc1zW6SvA8Ltkkwn1tpwtBUrnCbHCh';
const ACCOUNTS = require(path.join(__dirname, 'fixtures', 'orca', 'accounts.json'));

const addWallet = (chain, address, name) => bot.dbRun('INSERT INTO crypto_wallets (chain, address, name, created_at) VALUES (?, ?, ?, ?)', [chain, address, name, Date.now()]);
const rows = () => bot.dbAll('SELECT protocol, wallet, address, name, auto, wallet_id FROM defi_positions ORDER BY protocol, id');

beforeEach(() => bot.restart());

test('each EVM wallet of /wallet becomes Aave, Morpho and Project X, with its name; removed, they go away', async () => {
    await addWallet('eth', ETH, 'Cold');
    await addWallet('base', ETH, null);
    await linked.syncLinked();
    const made = await rows();
    assert.deepEqual(made.map(r => [r.protocol, r.wallet, r.name, r.auto]), [['aave', ETH, 'Cold', 1], ['morpho', ETH, 'Cold', 1], ['prjx', ETH, 'Cold', 1]]);
    assert.match((await bot.reply('/defi -l'))[0], /Aave · Cold .*🔗/);

    await bot.reply('/wallet -rm all');
    await linked.syncLinked();
    assert.deepEqual(await rows(), []);
});

test('/wallet -defi off and on; /defi -rm of one the bot made sticks', async () => {
    await addWallet('eth', ETH, 'Cold');
    await linked.syncLinked();
    assert.match((await bot.reply('/wallet -defi 1 off'))[0], /Fora do \/defi: Cold/);
    await linked.syncLinked();
    assert.deepEqual(await rows(), []);
    assert.match((await bot.reply('/wallet -defi 1 on'))[0], /No \/defi: Cold/);
    await linked.syncLinked();
    assert.equal((await rows()).length, 3);

    // -rm 1 (aave): not made again, until /wallet -defi on
    await bot.reply('/defi -rm 1');
    await linked.syncLinked();
    assert.deepEqual((await rows()).map(r => r.protocol), ['morpho', 'prjx']);
    await bot.reply('/wallet -defi 1 on');
    await linked.syncLinked();
    assert.equal((await rows()).length, 3);
});

test('a registration of yours with the same address: linked (no duplicate) and with the wallet name', async () => {
    await bot.dbRun("INSERT INTO defi_positions (protocol, wallet, name, created_at) VALUES ('aave', ?, 'Mine', 1)", [ETH]);
    await addWallet('eth', ETH, 'Cold');
    await linked.syncLinked();
    const aave = (await rows()).filter(r => r.protocol === 'aave');
    assert.equal(aave.length, 1);
    assert.deepEqual([aave[0].auto, aave[0].name, aave[0].wallet_id != null], [0, 'Cold', true]);
});

test('/defi aave -w #1: the /wallet wallet; one the bot made becomes yours', async () => {
    await addWallet('eth', ETH, 'Cold');
    await linked.syncLinked();
    assert.match((await bot.reply('/defi aave -w #1'))[0], /veio do \/wallet: agora é um cadastro seu/);
    assert.equal((await rows()).find(r => r.protocol === 'aave').auto, 0);
    // out of /defi, yours stays
    await bot.reply('/wallet -defi 1 off');
    await linked.syncLinked();
    assert.deepEqual((await rows()).map(r => r.protocol), ['aave']);
});

test('read not long ago with nothing open: /defi skips it, one line at the end', async () => {
    await addWallet('eth', ETH, 'Cold');
    await linked.syncLinked();
    await bot.dbRun('UPDATE defi_positions SET last_status = ?, last_read_at = ?', [JSON.stringify({ open: false }), Date.now()]);
    const r = await bot.reply('/defi aave');
    assert.equal(r.length, 1);
    assert.match(r[0], /Carteiras do \/wallet sem nada aberto: Aave \(1\)/);
    assert.match((await bot.reply('/defi -l'))[0], /nada aberto/);
});

test('a Solana wallet: its Orca positions (NFTs of the wallet) are registered; closed, they go away', async () => {
    let open = true;
    network.responder('post', 'api.mainnet-beta.solana.com', (url, cfg) => {
        const { method, params } = cfg.body;
        if (method === 'getTokenAccountsByOwner') {
            assert.equal(params[0], SOL);
            const nft = { account: { data: { parsed: { info: { mint: NFT, tokenAmount: { amount: '1', decimals: 0 } } } } } };
            const coin = { account: { data: { parsed: { info: { mint: 'So11111111111111111111111111111111111111112', tokenAmount: { amount: '5', decimals: 9 } } } } } };
            return { result: { value: open && params[1].programId.startsWith('Tokenkeg') ? [nft, coin] : [] } };
        }
        return { result: { value: params[0].map(a => (ACCOUNTS[a] ? { data: [ACCOUNTS[a], 'base64'], owner: orca.WHIRLPOOL_PROGRAM } : null)) } };
    });
    await addWallet('sol', SOL, 'Phantom');
    await linked.discoverOrca({ force: true });
    assert.deepEqual((await bot.dbAll("SELECT address, nft, pool, name, auto FROM defi_positions WHERE protocol = 'orca'")).map(r => ({ ...r })),
        [{ address: POSITION, nft: NFT, pool: POOL, name: 'Phantom', auto: 1 }]);

    open = false;
    await linked.discoverOrca({ force: true });
    assert.equal((await bot.dbAll("SELECT 1 FROM defi_positions WHERE protocol = 'orca'")).length, 0);
});

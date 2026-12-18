/*
 * The approvals of the wallets (src/crypto/approvals.js): the Approval events of an EVM wallet (the last of each token
 * and contract, the allowance now by the RPC), a Solana delegate, what is at risk, the notice of a new unlimited one
 * (not on the first read), and the web: the approvals of a wallet, its DeFi in its total and a protocol's icon.
 */
const bot = require('./helpers/bot');

const { test, before, after, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network, errorHttp } = bot;
const W = bot.src('crypto/wallets');
const A = bot.src('crypto/approvals');
const { setApprovalPauses } = bot.src('crypto/chains');
const { resetPrices } = bot.src('crypto/prices');
const { createServer, resetWeb } = bot.src('web/server');

const ETH = '0x12b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const SOL = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const USDC = `0x${'a'.repeat(40)}`;
const DAI = `0x${'b'.repeat(40)}`;
const WETH = `0x${'c'.repeat(40)}`;
const PERMIT2 = `0x${'1'.repeat(40)}`;
const ROUTER = `0x${'2'.repeat(40)}`;
const TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
const MAX = `0x${'f'.repeat(64)}`;

const word = (a) => `0x${a.replace(/^0x/, '').padStart(64, '0')}`;
const hex = (n) => `0x${BigInt(n).toString(16).padStart(64, '0')}`;
const log = (token, spender, data, block, extra = {}) => ({ address: token, topics: [TOPIC, word(ETH), word(spender)], data, blockNumber: `0x${block.toString(16)}`, logIndex: '0x0', timeStamp: `0x${(1_700_000_000 + block).toString(16)}`, ...extra });
// an ABI string (a symbol)
const abiString = (s) => `0x${hex(32).slice(2)}${hex(s.length).slice(2)}${Buffer.from(s).toString('hex').padEnd(64, '0')}`;

let logs;
let allowances;

beforeEach(async () => {
    await bot.restart();
    W.resetWallets();
    resetPrices();
    setApprovalPauses(0, 0);
    logs = [
        log(USDC, PERMIT2, MAX, 10),
        // approved, then revoked: none
        log(USDC, ROUTER, hex(100e6), 11), log(USDC, ROUTER, hex(0), 12),
        // approved, then spent by the contract (the allowance now is zero): none
        log(DAI, ROUTER, hex(50n * 10n ** 18n), 13),
        // an NFT's (the tokenId indexed): not an ERC-20's
        log(WETH, ROUTER, '0x', 14, { topics: [TOPIC, word(ETH), word(ROUTER), hex(7)] })
    ];
    allowances = { [`${USDC}|${PERMIT2}`]: MAX, [`${DAI}|${ROUTER}`]: hex(0) };
    network.responder('get', 'eth.blockscout.com/api', (url, cfg) => {
        if (cfg.params?.module === 'logs') return { message: 'OK', result: logs };
        if (url.includes(`/addresses/${PERMIT2}`)) return { name: 'Uniswap Permit2' };
        return errorHttp(404);
    });
    network.responder('post', /-rpc\.publicnode\.com/, (url, cfg) => cfg.body.map(c => {
        const { to, data } = c.params[0];
        if (data.startsWith('0xdd62ed3e')) return { id: c.id, result: allowances[`${to}|0x${data.slice(-40)}`] ?? hex(0) };
        if (data === '0x95d89b41') return { id: c.id, result: abiString(to === WETH ? 'WETH' : 'TKN') };
        return { id: c.id, result: hex(18) };
    }));
});

async function addWallet(chain, address) {
    const r = await bot.dbRun('INSERT INTO crypto_wallets (chain, address, name, alert, created_at) VALUES (?, ?, ?, 1, ?)', [chain, address, 'Hot', Date.now()]);
    return W.getWallet(r.lastID);
}

describe('approvals', () => {
    test('EVM: the open ones only (revoked, spent and NFT ones out); what is at risk; a new unlimited one notifies, not the first read', async () => {
        const w = await addWallet('eth', ETH);
        await bot.dbRun("INSERT INTO crypto_wallet_tokens (wallet_id, token, symbol, decimals, raw, amount, price, status, updated_at) VALUES (?, ?, 'USDC', 6, '250000000', 250, 1, 'ok', ?)", [w.id, USDC, Date.now()]);
        const sent = bot.client.sent.length;
        assert.deepEqual(await A.refreshApprovals(w), { ok: true, count: 1, fresh: 1 });
        assert.equal(bot.client.sent.length, sent, 'the first read only records');
        const { approvals, reads } = await A.approvalsOf([w]);
        assert.deepEqual(approvals.map(a => [a.symbol, a.spender, a.unlimited, a.atRiskUsd, a.revokeUrl]), [['USDC', PERMIT2, true, 250, `https://revoke.cash/address/${ETH}?chainIds=1`]]);
        assert.equal(approvals[0].approvedAt, (1_700_000_000 + 10) * 1000);
        assert.ok(reads[0].okAt && !reads[0].error);

        // a new unlimited one (WETH, its symbol by the contract): notified, with the contract's name and revoke.cash
        logs.push(log(WETH, ROUTER, MAX, 20));
        allowances[`${WETH}|${ROUTER}`] = MAX;
        allowances[`${USDC}|${PERMIT2}`] = MAX;
        network.responder('get', 'eth.blockscout.com/api', (url, cfg) => {
            if (cfg.params?.module === 'logs') return { message: 'OK', result: logs };
            return url.includes(`/addresses/${ROUTER}`) ? { name: 'LI.FI Diamond' } : errorHttp(404);
        });
        assert.deepEqual(await A.refreshApprovals(w), { ok: true, count: 2, fresh: 1 });
        const [notice] = bot.client.sent.slice(sent).map(e => bot.text(e.content, e.options));
        assert.match(notice, /Aprovação ilimitada nova\* na carteira \*Hot\* \(Ethereum\)/);
        assert.match(notice, /LI\.FI Diamond \(0x2222…2222\) pode gastar todo o seu \*WETH\*/);
        assert.match(notice, /revoke\.cash\/address\/0x12b2c3d4e5f60718293a4b5c6d7e8f9012345678\?chainIds=1/);
        const both = (await A.approvalsOf([w])).approvals;
        assert.deepEqual(both.map(a => [a.symbol, a.atRiskUsd, a.spenderName]), [['USDC', 250, null], ['WETH', 0, 'LI.FI Diamond']]);

        // the explorer refusing: said, the ones kept stay
        network.responder('get', 'eth.blockscout.com/api', errorHttp(429));
        const failed = await A.refreshApprovals(w);
        assert.equal(failed.ok, false);
        assert.match(failed.error, /limitou as consultas/);
        assert.equal((await A.approvalsOf([w])).approvals.length, 2);
        // the wallet removed: its approvals too
        await W.removeWallet(w.id);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM crypto_approvals')).n, 0);
    });

    test('Solana: a token account with a delegate', async () => {
        network.responder('post', 'api.mainnet-beta.solana.com', (url, cfg) => ({ result: { value: cfg.body.params[1].programId.startsWith('Tokenkeg') ? [
            { account: { data: { parsed: { info: { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', delegate: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', delegatedAmount: { amount: '5000000', decimals: 6 } } } } } },
            { account: { data: { parsed: { info: { mint: 'So11111111111111111111111111111111111111112' } } } } }
        ] : [] } }));
        const w = await addWallet('sol', SOL);
        assert.deepEqual(await A.refreshApprovals(w), { ok: true, count: 1, fresh: 0 });
        const [a] = (await A.approvalsOf([w])).approvals;
        assert.deepEqual([a.amount, a.unlimited, a.revokeUrl], [5, false, null]);
    });

    test('wallets.etherscan.key: the Approval logs of Ethereum by Etherscan (not Blockscout)', async () => {
        await bot.setSetting('wallets.etherscan.key', 'es_test');
        network.responder('get', 'api.etherscan.io/v2/api', (url, cfg) => (cfg.params?.module === 'logs' && cfg.params.chainid === 1 ? { status: '1', message: 'OK', result: logs } : errorHttp(400)));
        const w = await addWallet('eth', ETH);
        const calls = network.calls.length;
        assert.deepEqual(await A.refreshApprovals(w), { ok: true, count: 1, fresh: 1 });
        const hosts = network.calls.slice(calls).filter(c => c.method === 'get').map(c => new URL(c.url).host);
        assert.deepEqual([...new Set(hosts)], ['api.etherscan.io']);
        await bot.setSetting('wallets.etherscan.key', '');
    });

    test('the loop: each wallet every 6 hours', async () => {
        const w = await addWallet('eth', ETH);
        const now = Date.now();
        // only this wallet's calls (a late call of another test, under load, does not count)
        const mine = () => network.calls.filter(c => JSON.stringify(c.cfg ?? {}).toLowerCase().includes(ETH.slice(2).toLowerCase())).length;
        await A.refreshDueApprovals([w], now);
        const calls = mine();
        assert.ok(calls > 0);
        await A.refreshDueApprovals([w], now + 3600_000);
        assert.equal(mine(), calls, 'not again within 6 hours');
        await A.refreshDueApprovals([w], now + A.APPROVALS_EVERY_MS + 1);
        assert.ok(mine() > calls);
    });
});

describe('approvals and DeFi in the web', () => {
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

    test('a wallet\'s approvals (read by the button) and its DeFi (net) in its total', async () => {
        const w = await addWallet('eth', ETH);
        assert.deepEqual((await json(`/api/crypto/approvals?ids=${w.id}`)).approvals, []);
        const r = await manage({ section: 'wallet', op: 'approvals', ids: [w.id] });
        assert.deepEqual([r.status, r.count, r.errors], [200, 1, []]);
        const { approvals } = await json(`/api/crypto/approvals?ids=${w.id}`);
        assert.deepEqual(approvals.map(a => [a.symbol, a.spenderName, a.unlimited]), [['TKN', 'Uniswap Permit2', true]]);

        // an Aave registration of this address (another case): its net in the wallet's total
        const status = { kind: 'lending', hf: 2, suppliedUsd: 1000, borrowedUsd: 400, netUsd: 600, parts: [] };
        await bot.dbRun('INSERT INTO defi_positions (protocol, wallet, created_at, last_status) VALUES (?, ?, ?, ?)', ['aave', ETH.toUpperCase().replace('0X', '0x'), Date.now(), JSON.stringify(status)]);
        const [g] = (await json('/api/crypto/wallets')).groups;
        assert.deepEqual([g.defiUsd, g.totalUsd - g.tokensUsd, g.defiIds.length], [600, 600, 1]);
        const { protocols } = await json('/api/crypto/defi');
        assert.equal(protocols.find(p => p.key === 'aave').url, 'https://app.aave.com/');
    });

    test('a protocol\'s icon: DefiLlama\'s, as a PNG', async () => {
        const dns = require('dns').promises;
        const lookup = dns.lookup;
        dns.lookup = async () => [{ address: '93.184.216.34', family: 4 }];
        try {
            const png = await require('sharp')({ create: { width: 100, height: 100, channels: 4, background: '#8855ff' } }).png().toBuffer();
            network.responder('get', 'icons.llamao.fi/icons/protocols/aave-v3', png);
            const r = await fetch(`${base}/api/crypto/icon?protocol=aave`, { headers: { cookie } });
            assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/png']);
            assert.equal((await fetch(`${base}/api/crypto/icon?protocol=nope`, { headers: { cookie } })).status, 404);
        } finally {
            dns.lookup = lookup;
        }
    });
});

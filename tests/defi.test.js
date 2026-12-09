/*
 * /defi: Solana (base58, PDA), the Orca accounts and the "Position Details".
 *
 * The fixtures in tests/fixtures/orca are real accounts (position, pool and the two
 * tick arrays of the range limits) and the Orca API replies, captured
 * together. The expected values of the fees and the amounts were checked
 * with the official SDK (@orca-so/whirlpools-core: collectFeesQuote and
 * decreaseLiquidityQuote).
 */
const bot = require('./helpers/bot');

const path = require('path');
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, OTHER, emails, nodemailer, network } = bot;
const solana = bot.src('defi/solana');
const orca = bot.src('defi/orca');
const { rangeBar } = bot.src('commands/defi');
const { checkAlertsDefi } = bot.src('defi/alerts');

const FIXTURES = path.join(__dirname, 'fixtures', 'orca');
const ACCOUNTS = require(path.join(FIXTURES, 'accounts.json'));
const API = {
    pool: require(path.join(FIXTURES, 'pool.json')),
    sol: require(path.join(FIXTURES, 'sol.json')),
    cbbtc: require(path.join(FIXTURES, 'cbbtc.json'))
};

const POSITION = 'ime16qBVbQBfByHQPME5gdCMhX9e2NqpL8UB5sJVPcg';
const NFT = '9UkHH3evduHjCojFxGGabCvRyRLsimbUY8iiNSaCoQqv';
const POOL = 'J7HzHnKDshpc5Dvc1zW6SvA8Ltkkwn1tpwtBUrnCbHCh';
const SOL = 'So11111111111111111111111111111111111111112';
const CBBTC = 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij';
const REGISTRATION = `/defi orca -address ${POSITION} -pool ${POOL} -nft ${NFT}`;

const account = (address) => Buffer.from(ACCOUNTS[address], 'base64');

// Simulated Solana RPC: returns the fixture accounts (the others do not exist)
function simulateSolana({ owner = orca.WHIRLPOOL_PROGRAM, accounts = ACCOUNTS } = {}) {
    network.responder('post', 'api.mainnet-beta.solana.com', (url, cfg) => {
        assert.equal(cfg.body.method, 'getMultipleAccounts');
        assert.equal(cfg.body.jsonrpc, '2.0', 'a versão do protocolo JSON-RPC (não a do bot)');
        return { result: { value: cfg.body.params[0].map(e => (accounts[e] ? { data: [accounts[e], 'base64'], owner } : null)) } };
    });
}

function simulateOrcaApi() {
    network.responder('get', `api.orca.so/v2/solana/pools/${POOL}`, API.pool);
    network.responder('get', `api.orca.so/v2/solana/tokens/${SOL}`, API.sol);
    network.responder('get', `api.orca.so/v2/solana/tokens/${CBBTC}`, API.cbbtc);
    network.responder('get', 'api.orca.so/v2/solana/tokens/orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE', new Error('não deveria buscar: recompensa zerada'));
}

beforeEach(async () => {
    await bot.restart();
    simulateSolana();
    simulateOrcaApi();
});

describe('Solana (defi/solana.js)', () => {
    test('base58 ida e volta, com zeros à esquerda', () => {
        for (const e of [POSITION, NFT, '11111111111111111111111111111111']) {
            assert.equal(solana.base58Encode(solana.base58Decode(e)), e);
        }
        assert.equal(solana.base58Decode('11111111111111111111111111111111').length, 32);
        assert.throws(() => solana.base58Decode('0OIl'), /caractere inválido/);
    });

    test('isEnderecoSolana', () => {
        assert.ok(solana.isAddressSolana(POSITION));
        assert.ok(!solana.isAddressSolana('abc'));
        assert.ok(!solana.isAddressSolana(`${POSITION}0`));
    });

    test('PDA: a posição sai do NFT, e os tick arrays da pool; PDAs ficam fora da curva', () => {
        assert.equal(orca.positionAddress(NFT), POSITION);
        assert.equal(orca.addressTickArray(POOL, -90112), 'DBXWJ7pvgGt3F4LJ3Q47BBPQYMUX58nTpQv8G6YzwdPX');
        assert.equal(orca.addressTickArray(POOL, -88704), '6uMwpdwsubtzQpJp4jhPYdGUHZxk74uCEK9zxfGTBGYE');
        assert.equal(solana.inCurve(solana.base58Decode(POSITION)), false);
        assert.equal(solana.inCurve(solana.base58Decode(NFT)), true, 'o mint do NFT é uma chave comum');
    });
});

describe('Orca (defi/orca.js)', () => {
    const position = orca.decodePosition(account(POSITION));
    const pool = orca.decodePool(account(POOL));
    const arrays = ['DBXWJ7pvgGt3F4LJ3Q47BBPQYMUX58nTpQv8G6YzwdPX', '6uMwpdwsubtzQpJp4jhPYdGUHZxk74uCEK9zxfGTBGYE']
        .map(e => orca.decodeTickArray(account(e)));
    const tickDe = (t) => {
        const a = arrays.find(x => x.start === orca.tickArrayStart(t, pool.tickSpacing));
        return a.ticks[(t - a.start) / pool.tickSpacing];
    };

    test('decodifica a posição e a pool', () => {
        assert.deepEqual([position.whirlpool, position.mint, position.liquidity, position.tickInferior, position.tickSuperior],
            [POOL, NFT, 470425599913n, -88720, -88320]);
        assert.deepEqual([pool.tickSpacing, pool.feeRate, pool.protocolRate, pool.mintA, pool.mintB], [16, 1600, 1300, SOL, CBBTC]);
        assert.deepEqual(arrays.map(a => a.start), [-90112, -88704]);
    });

    test('taxas a coletar iguais às do SDK; quantidades iguais até o arredondamento', () => {
        const c = orca.calculatePosition({ position, pool, tickInf: tickDe(position.tickInferior), tickSup: tickDe(position.tickSuperior) });

        assert.equal(c.rateA, 6249429909n);   // collectFeesQuote: feeOwedA
        assert.equal(c.rateB, 821247n);       // collectFeesQuote: feeOwedB
        assert.ok(Math.abs(c.qtyA - 778160344025) / 778160344025 < 1e-9, `qtdA ${c.qtyA}`);   // decreaseLiquidityQuote
        assert.ok(Math.abs(c.qtyB - 1144829) / 1144829 < 1e-6, `qtdB ${c.qtyB}`);
        assert.equal(c.inRange, true);
        assert.deepEqual(c.rewards.map(r => r.quantity), [0n]);
    });

    test('fora da faixa: tudo num token só', () => {
        const below = { ...pool, sqrtPrice: pool.sqrtPrice / 2n, currentTick: -100000 };
        const c = orca.calculatePosition({ position, pool: below, tickInf: tickDe(position.tickInferior), tickSup: tickDe(position.tickSuperior) });
        assert.equal(c.inRange, false);
        assert.ok(c.qtyA > 0);
        assert.equal(c.qtyB, 0);
    });

    test('tick array dinâmico: ticks vazios ocupam 1 byte', () => {
        const disc = require('crypto').createHash('sha256').update('account:DynamicTickArray').digest().subarray(0, 8);
        const tick = Buffer.alloc(112);
        tick.writeBigUInt64LE(77n, 32);   // fee_growth_outside_a
        const parts = [disc, Buffer.alloc(4), Buffer.alloc(32), Buffer.alloc(16)];
        parts[1].writeInt32LE(-1408);
        for (let i = 0; i < 88; i++) parts.push(i === 2 ? Buffer.concat([Buffer.from([1]), tick]) : Buffer.from([0]));

        const a = orca.decodeTickArray(Buffer.concat(parts));
        assert.equal(a.start, -1408);
        assert.equal(a.ticks[2].outOfRateA, 77n);
        assert.equal(a.ticks[3].outOfRateA, 0n);
        assert.throws(() => orca.decodeTickArray(Buffer.alloc(100)), /not an Orca tick array/);
    });

    test('barra da faixa', () => {
        assert.equal(rangeBar(5, 0, 10), '▕─────●─────▏ 50% da faixa');
        assert.equal(rangeBar(-1, 0, 10), '● ▕──────────▏');
        assert.equal(rangeBar(10, 0, 10), '▕──────────▏ ●');
    });
});

describe('/defi', () => {
    test('cadastra (conferindo NFT e pool), lista e mostra o Position Details', async () => {
        assert.deepEqual(await bot.reply(REGISTRATION), [`✅ *Posição da Orca cadastrada:* ime1…VPcg\n💡 _Veja com /defi orca_`]);
        assert.deepEqual(await bot.dbGet('SELECT protocol, address, wallet, nft, pool FROM defi_positions'),
            { protocol: 'orca', address: POSITION, wallet: null, nft: NFT, pool: POOL });

        assert.match((await bot.reply('/defi -l'))[0], /^🌊 \*Posições DeFi\* \(1\)\n\n1\. Orca · ime1…VPcg · pool J7Hz…bHCh _\(desde \d\d\/\d\d\/\d{4}\)_\n\n💡 /);

        // /defi with nothing: the Position Details of all
        const [r] = await bot.reply('/defi');
        assert.match(r, /^🌊 \*Orca · SOL\/cbBTC\* · taxa 0\.16%\n📍 ime1…VPcg · ✅ dentro da faixa\n\n/);
        assert.match(r, /💰 \*Saldo:\* \$[\d,]+\.\d\d\n   • 778\.16\d* SOL \(\$[\d,.]+\)\n   • 0\.01145 cbBTC \(\$[\d,.]+\)/);
        assert.match(r, /📏 \*Faixa:\* 0\.00140324 – 0\.0014605 cbBTC por SOL\n🎯 \*Preço atual:\* 0\.00140382 cbBTC por SOL\n   ▕●──────────▏ 1% da faixa\n   _\(1 cbBTC = 712\.\d+ SOL\)_/);
        assert.match(r, /💸 \*Taxas a coletar:\* \$[\d,.]+\n   • 6\.2494 SOL \(\$[\d,.]+\)\n   • 0\.008212 cbBTC \(\$[\d,.]+\)/);
        assert.match(r, /📊 \*Rende ~\$[\d,.]+\/dia\* _\(estimativa: 2\.4\d% da liquidez ativa × as taxas 24h dos LPs\)_/);
        assert.match(r, /🏊 \*Pool:\* TVL \$9\.\d+M · volume 24h \$[\d.]+M · taxas 24h \$[\d.]+K$/);
        assert.doesNotMatch(r, /Recompensas/, 'recompensa zerada não aparece');

        // The dollar value uses Orca's price: 778.16 SOL × priceUsdc
        const usdSol = Number(API.sol.data.priceUsdc);
        assert.match(r, new RegExp(`778\\.16\\d* SOL \\(\\$${Math.round(778.16 * usdSol).toLocaleString('en-US').slice(0, 4)}`));
    });

    test('o status da web: o par, a faixa, o preço e os limites, as quantidades, o valor e as taxas', async () => {
        await bot.reply(REGISTRATION);
        const row = await bot.dbGet('SELECT * FROM defi_positions');
        const { status } = await bot.src('commands/defi').readRegistration(row);
        assert.deepEqual([status.kind, status.inRange, status.positions, status.pair], ['liquidity', true, 1, 'SOL/cbBTC']);
        const [x] = status.parts;
        assert.deepEqual([x.name, x.unit, x.inRange, x.price.toFixed(8), x.lower.toFixed(8), x.upper.toFixed(7)],
            ['SOL/cbBTC', 'cbBTC', true, '0.00140382', '0.00140324', '0.0014605']);
        assert.deepEqual(x.amounts.map(a => [a.symbol, Number(a.qty.toFixed(2))]), [['SOL', 778.16], ['cbBTC', 0.01]]);
        assert.ok(x.valueUsd > 0 && x.feesUsd > 0 && status.valueUsd === x.valueUsd && status.feesUsd === x.feesUsd);
    });

    test('-mask: os números da carteira viram *; preço, faixa e pool continuam', async () => {
        await bot.reply(REGISTRATION);
        const [normal] = await bot.reply('/defi orca');
        const [r] = await bot.reply('/defi orca -m');

        assert.match(r, /💰 \*Saldo:\* \$[*,]+\.\*\*\n {3}• [*,]+\.?\** SOL \(\$[*,]+\.\*\*\)/);
        const rates = (text) => text.match(/💸 \*Taxas a coletar:\*[^]*?(?=📊|🎁|🏊|$)/)[0];
        assert.equal(rates(r), rates(normal));
        assert.match(r, /📊 \*Rende ~\$[*,]+\.\*\*\/dia\* _\(estimativa: [\d.]+% da liquidez/);
        // What belongs to the market stays the same
        const equal = (re) => assert.equal(r.match(re)?.[0], normal.match(re)[0], String(re));
        equal(/📏 \*Faixa:\*.*/);
        equal(/🎯 \*Preço atual:\*.*/);
        equal(/🏊 \*Pool:\*.*/);
        assert.match((await bot.reply('/defi -m'))[0], /💰 \*Saldo:\* \$[*,]+\.\*\*/);
        assert.match(r, /📍 \*\*\*\*…\*\*\*\* ·/);
        const [private] = await bot.reply('/defi orca -mask', { chat: OWNER.jid });
        assert.ok(!private.includes(POSITION));
        assert.match(private, /📍 \*\*\*\*…\*\*\*\* ·/);
        assert.match((await bot.reply(`${REGISTRATION} -mask`))[0], /ℹ️ \*\*\*\*…\*\*\*\* já está cadastrada/);
    });

    test('orca -name: entre aspas, na lista, no /defi e no -rm; de novo, troca', async () => {
        assert.equal((await bot.reply(`${REGISTRATION} -n "Posição TAL"`))[0],
            '✅ *Posição da Orca cadastrada:* Posição TAL (ime1…VPcg)\n💡 _Veja com /defi orca_');
        assert.match((await bot.reply('/defi -l'))[0], /1\. Orca · Posição TAL \(ime1…VPcg\) · pool J7Hz…bHCh _/);
        assert.match((await bot.reply('/defi orca'))[0], /\n📍 Posição TAL \(ime1…VPcg\) · ✅/);
        assert.equal((await bot.reply(`/defi orca -address ${POSITION} -n Outro Nome`))[0],
            '✏️ *Nome trocado:* Orca · Outro Nome (ime1…VPcg)');
        assert.equal((await bot.reply('/defi -rm 1'))[0], '🗑️ Removido: Orca · Outro Nome (ime1…VPcg)');
    });

    test('/defi orca, palavra desconhecida, -rm e as mensagens de lista vazia', async () => {
        await bot.reply(REGISTRATION);
        assert.match((await bot.reply('/defi orca'))[0], /Orca · SOL\/cbBTC/);
        assert.match((await bot.reply('/defi xyz'))[0], /^❌ "xyz" não é um protocolo: use orca, prjx, liquidswap \(liqswp\), morpho ou aave\.\n\n\*Uso\*\n`\/defi \[protocolo\]/);

        assert.deepEqual(await bot.reply('/defi -rm 1'), ['🗑️ Removido: Orca · ime1…VPcg']);
        assert.match((await bot.reply('/defi'))[0], /🌊 Nenhuma posição cadastrada/);
        assert.match((await bot.reply('/defi orca'))[0], /🌊 Nada cadastrado da Orca/);
        assert.match((await bot.reply('/defi -l'))[0], /🌊 Nenhuma posição cadastrada/);
    });

    test('cadastro: só -address basta; erros de protocolo, endereço, conta, NFT, pool e repetida', async () => {
        const error = async (line, expected) => assert.match((await bot.reply(line))[0], expected, line);

        await error(`/defi -address ${POSITION}`, /Informe o protocolo antes do -address ou do -wallet: orca, prjx, liquidswap, morpho ou aave/);
        await error('/defi orca -address', /❌ Informe o endereço da posição/);
        await error('/defi orca -address xyz', /❌ -address: "xyz" não é um endereço da Solana/);
        await error(`/defi orca -address ${POSITION} -nft ${POOL}`, /❌ O NFT .* não é o desta posição \(o dela é 9UkH/);
        await error(`/defi orca -address ${POSITION} -pool ${NFT}`, /❌ A posição é da pool J7Hz.*, não da 9UkH/);
        await error(`/defi orca -address ${POOL}`, /não é uma posição da Orca/);
        await error(`/defi orca -address ${'1'.repeat(32)}`, /❌ A conta 1{32} não existe na Solana/);

        simulateSolana({ owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' });
        await error(`/defi orca -address ${POSITION}`, /não é uma posição da Orca/);

        simulateSolana();
        await error(`/defi orca -address ${POSITION}`, /✅ \*Posição da Orca cadastrada/);
        await error(REGISTRATION, /ℹ️ ime1…VPcg já está cadastrada/);
    });

    test('RPC com limite ou posição fechada: avisa e sugere o defi.solana.rpc', async () => {
        await bot.reply(REGISTRATION);

        network.responder('post', 'api.mainnet-beta.solana.com', { error: { code: 429, message: 'Too many requests' } });
        const [r] = await bot.reply('/defi', { expectedError: true });
        assert.match(r, /⚠️ Não consegui ler Orca · ime1…VPcg agora: RPC da Solana: Too many requests\.\n💡 _O RPC público da Solana limita as consultas; um RPC próprio vai no setting defi\.solana\.rpc\._/);

        simulateSolana({ accounts: { [POOL]: ACCOUNTS[POOL] } });
        assert.match((await bot.reply('/defi', { expectedError: true }))[0], /a posição não existe mais \(foi fechada\?\)/);
    });

    test('defi.solana.rpc: troca o RPC e só aceita URL', async () => {
        await bot.setSetting('defi.solana.rpc', 'https://meu-rpc.exemplo.com/?api-key=x');
        network.responder('post', 'meu-rpc.exemplo.com', { result: { value: [null] } });
        await bot.reply(`/defi orca -address ${POSITION}`);
        assert.match(network.calls.at(-1).url, /meu-rpc\.exemplo\.com/);

        await assert.rejects(bot.setSetting('defi.solana.rpc', 'não é url'), /URL inválida/);
    });

    test('só o dono', async () => {
        assert.deepEqual(await bot.reply(REGISTRATION, { de: OTHER.jid }), []);
    });
});

/*
 * The pool with the price way down (half the sqrtPrice), as in the "out of the
 * range" of calculatePosition: sqrtPrice is u128 at offset 65 and the current tick, i32 at 81.
 */
function rangePoolOutside() {
    const b = account(POOL);
    const half = solana.u128(b, 65) / 2n;
    b.writeBigUInt64LE(half & 0xffffffffffffffffn, 65);
    b.writeBigUInt64LE(half >> 64n, 73);
    b.writeInt32LE(-100000, 81);
    return b.toString('base64');
}

const rangeOutside = () => simulateSolana({ accounts: { ...ACCOUNTS, [POOL]: rangePoolOutside() } });
const inRange = () => simulateSolana();

// A -alert check; returns what the bot sent
async function check() {
    const before = bot.client.sent.length;
    await checkAlertsDefi({ force: true });
    return bot.client.sent.slice(before);
}

describe('/defi -alert (-a)', () => {
    beforeEach(() => bot.reply(REGISTRATION));

    test('liga no seu privado; avisa ao sair da faixa, uma vez, e ao voltar', async () => {
        const [r] = await bot.reply('/defi -alert 1');
        assert.match(r, /^🔔 \*Alerta do \/defi ligado\* \(1\)\n\n1\. Orca · ime1…VPcg · ✅ na faixa\n\n📣 Aviso: seu privado, quando a posição sair da faixa e quando voltar \(verificada a cada 10 minutos\)\./);
        assert.deepEqual(await check(), [], 'na faixa: nada');

        rangeOutside();
        const [notice] = await check();
        assert.equal(notice.chatId, OWNER.jid);
        assert.match(notice.content, /^🚨 \*DeFi: Orca · ime1…VPcg saiu da faixa\*\n\n🌊 \*Orca · SOL\/cbBTC\*[\s\S]*⚠️ \*fora da faixa\* \(preço abaixo/);
        assert.match(notice.content, /💡 _Desligue com \/defi -a -rm 1\._$/);
        assert.deepEqual(await check(), [], 'continua fora: não repete');

        inRange();
        const [volta] = await check();
        assert.match(volta.content, /^✅ \*DeFi: Orca · ime1…VPcg voltou para a faixa\*\n\n🌊 \*Orca · SOL\/cbBTC\*[\s\S]*✅ dentro da faixa/);
        assert.deepEqual(await check(), [], 'continua na faixa: não repete');
        rangeOutside();
        assert.equal((await check()).length, 1, 'saiu de novo: avisa');
    });

    test('no cadastro: -alert [valor] liga o alerta da posição nova, no seu privado; o valor é o -fees', async () => {
        await bot.reply('/defi -rm all');
        const [registered, on] = await bot.reply(`${REGISTRATION} -alert 2000`);
        assert.match(registered, /^✅ \*Posição da Orca cadastrada:\* ime1…VPcg/);
        assert.match(on, /^🔔 \*Alerta do \/defi ligado\* \(1\)\n\n1\. Orca · ime1…VPcg · ✅ na faixa · 💸 ≥ \$2,000\.00\n\n📣 Aviso: seu privado,/);
        assert.equal((await bot.dbGet('SELECT alert, alert_fees, alert_dest_id FROM defi_positions')).alert_fees, 2000);
        assert.match((await bot.reply('/defi -l'))[0], /1\. Orca · ime1…VPcg · pool J7Hz…bHCh _\(desde [\d/]+\)_ 🔔 ≥ \$2,000\.00\n/);

        await bot.reply('/defi -rm all');
        const [, withoutValue] = await bot.reply(`${REGISTRATION} -alert -to /Fulano/`);
        assert.match(withoutValue, /1\. Orca · ime1…VPcg · ✅ na faixa\n\n📣 Aviso: 👤 Fulano, quando a posição sair/);

        await bot.reply('/defi -rm all');
        assert.deepEqual(await bot.reply(`${REGISTRATION} -alert abc`), ['❌ No cadastro, o -alert leva o limite das taxas em dólar (ex.: -alert 2000) ou nada.']);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n, 0, 'erro: nem cadastra');
    });

    test('a lista, o 🔔 no /defi -l e o -rm desliga', async () => {
        assert.match((await bot.reply('/defi -a'))[0], /^🔕 Nenhum alerta no \/defi\./);
        await bot.reply('/defi -a all');

        assert.match((await bot.reply('/defi -a'))[0], /^🔔 \*Alertas do \/defi\* \(1\)\n\n1\. Orca · ime1…VPcg · ✅ na faixa → seu privado\n\n💡 _Verificados a cada 10 minutos\./);
        assert.match((await bot.reply('/defi -l'))[0], /1\. Orca · ime1…VPcg · pool J7Hz…bHCh _\(desde [\d/]+\)_ 🔔\n/);

        assert.deepEqual(await bot.reply('/defi -a -rm 1'), ['🔕 Alerta desligado: Orca · ime1…VPcg']);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n, 1, 'a posição fica');
        rangeOutside();
        assert.deepEqual(await check(), []);
        assert.deepEqual(await bot.reply('/defi -a -rm all'), ['🔕 0 alertas desligados.']);
    });

    test('ligado já fora da faixa: não avisa a saída; avisa quando voltar', async () => {
        rangeOutside();
        assert.match((await bot.reply('/defi -a 1'))[0], /1\. Orca · ime1…VPcg · ⚠️ fora da faixa _\(avisa quando voltar para a faixa\)_/);
        assert.deepEqual(await check(), []);
        inRange();
        assert.match((await check())[0].content, /voltou para a faixa/);
    });

    test('RPC fora: liga sem o estado e avisa na primeira leitura fora da faixa', async () => {
        network.responder('post', 'api.mainnet-beta.solana.com', { error: { code: 429, message: 'Too many requests' } });
        assert.match((await bot.reply('/defi -a 1', { expectedError: true }))[0], /· ❔ ainda não lida/);
        assert.deepEqual(await check(), []);

        rangeOutside();
        assert.equal((await check()).length, 1);
    });

    test('-to: contato, grupo (com escolha) ou número', async () => {
        await bot.reply('/defi -alert 1 -to /Fulano/');
        rangeOutside();
        assert.equal((await check())[0].chatId, OTHER.jid);

        bot.createGroup('120363000000000300@g.us', 'Cripto Rio', [OWNER.jid]);
        bot.createGroup('120363000000000301@g.us', 'Cripto SP', [OWNER.jid]);
        const r = await bot.replyChoosing('/defi -a 1 -to cripto', 2);
        assert.match(r[0], /^🔎 "cripto" corresponde a 2 grupos:\n\n1\. 👥 Cripto Rio\n2\. 👥 Cripto SP/);
        assert.match(r.at(-1), /📣 Aviso: 👥 Cripto SP, quando a posição sair/);

        assert.match((await bot.reply('/defi -a 1 -to +5521911111111'))[0], /📣 Aviso: 👤 Fulano,/);
        assert.match((await bot.reply('/defi -a 1 -to xyz'))[0], /❌ Nenhum contato ou grupo com "xyz" no nome/);
        assert.match((await bot.reply('/defi -a 1 -to'))[0], /Informe o destino do -to/);
        assert.match((await bot.reply('/defi -to email'))[0], /❌ O -to é do -alert/);
        assert.match((await bot.reply('/defi -a 7'))[0], /❌ Posição nº 7 não existe/);
    });

    test('vários -to: avisa em todos; -rm desliga e limpa os destinos', async () => {
        const L200 = '120363000000000200@g.us';
        bot.createGroup(L200, 'Grupo sobre L200', [OWNER.jid]);

        assert.match((await bot.reply('/defi -a 1 -to /Fulano/ -to /Grupo L200/ -to /Fulano/'))[0],
            /📣 Aviso: 👤 Fulano, 👥 Grupo sobre L200, quando a posição sair/);
        assert.match((await bot.reply('/defi -a'))[0], /→ 👤 Fulano, 👥 Grupo sobre L200/);

        rangeOutside();
        assert.deepEqual((await check()).map(e => e.chatId), [OTHER.jid, L200]);

        // Without -to, goes back to your private chat; -rm clears everything
        await bot.reply('/defi -a 1');
        assert.equal((await bot.dbGet('SELECT alert_recipients FROM defi_positions')).alert_recipients, null);
        await bot.reply('/defi -a 1 -to /Fulano/ -to /Grupo L200/');
        await bot.reply('/defi -a -rm 1');
        assert.deepEqual(await bot.dbGet('SELECT alert, alert_dest_id, alert_recipients FROM defi_positions'),
            { alert: 0, alert_dest_id: null, alert_recipients: null });
    });

    test('-to email: pelo SMTP do bot, sem a formatação do WhatsApp', async () => {
        assert.match((await bot.reply('/defi -a 1 -to email'))[0], /❌ O "email" usa o QRCODE_EMAIL_SMTP_TO/);
        assert.match((await bot.reply('/defi -a 1 -to eu@exemplo.com'))[0], /❌ SMTP não configurado/);

        const env = { QRCODE_EMAIL_SMTP_HOST: 'smtp.exemplo.com', QRCODE_EMAIL_SMTP_USER: 'bot@exemplo.com', QRCODE_EMAIL_SMTP_TO: 'eu@exemplo.com' };
        Object.assign(process.env, env);
        try {
            assert.match((await bot.reply('/defi -a 1 -to "email, outro@exemplo.com"'))[0], /📣 Aviso: 📧 eu@exemplo\.com, outro@exemplo\.com,/);

            rangeOutside();
            assert.deepEqual(await check(), [], 'nada no WhatsApp');
            const [m] = emails;
            assert.equal(m.to, 'eu@exemplo.com, outro@exemplo.com');
            assert.equal(m.subject, '[ZapBot] DeFi: Orca · ime1…VPcg saiu da faixa');
            assert.match(m.text, /^🚨 DeFi: Orca · ime1…VPcg saiu da faixa\n\n🌊 Orca · SOL\/cbBTC/);
            assert.doesNotMatch(m.text, /[*_]/);

            // An email that fails does not repeat on every check
            nodemailer.fail = true;
            inRange();
            await check();
            rangeOutside();
            await checkAlertsDefi({ force: true });
            nodemailer.fail = false;
            assert.equal(emails.length, 1);
            assert.equal((await bot.dbGet('SELECT in_range FROM defi_positions')).in_range, 0);
        } finally {
            for (const v of Object.keys(env)) delete process.env[v];
        }
    });
});

/*
 * Project X: the simulated HyperEVM answers each eth_call by contract and by
 * selector. The wallet has 3 NFTs: no. 3 closed (no liquidity), no. 7 in range
 * (UBTC/USD₮0) and the 9 below the range (WHYPE/USD₮0).
 */
describe('/defi: Project X (HyperEVM)', () => {
    const prjx = bot.src('defi/prjx');
    const WALLET = '0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678';
    const EMPTY = '0x1111111111111111111111111111111111111111';
    const UBTC = `0x${'a'.repeat(40)}`;
    const USDT0 = `0x${'b'.repeat(40)}`;
    const WHYPE = '0x5555555555555555555555555555555555555555';
    const POOL_BTC = `0x${'c'.repeat(40)}`;
    const POOL_HYPE = `0x${'d'.repeat(40)}`;

    const w = (n) => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0');
    const a = (e) => e.slice(2).toLowerCase().padStart(64, '0');
    const s = (t) => w(32) + w(Buffer.byteLength(t)) + Buffer.from(t).toString('hex').padEnd(64, '0');   // in bytes: the ₮ takes 3
    const tickDe = (price) => Math.floor(Math.log(price) / Math.log(1.0001));
    const sqrtX96 = (price) => BigInt(Math.floor(Math.sqrt(price) * 2 ** 96));

    // Raw prices (token1 per token0, in the smallest units): BTC at $86,000 and HYPE at $30
    const RAW_BTC = 86000 * 10 ** (6 - 8);
    const RAW_HYPE = 30 * 10 ** (6 - 18);
    let chain;

    function newChain() {
        const tickHype = tickDe(RAW_HYPE);
        return {
            slot0: { [POOL_BTC]: RAW_BTC, [POOL_HYPE]: RAW_HYPE },
            positions: {
                3: { t0: UBTC, t1: USDT0, rate: 500, tl: 67000, tu: 68200, L: 0n },
                7: { t0: UBTC, t1: USDT0, rate: 500, tl: 67000, tu: 68200, L: 10n ** 10n },
                9: { t0: WHYPE, t1: USDT0, rate: 3000, tl: tickHype + 1000, tu: tickHype + 3000, L: 10n ** 15n }
            },
            collection: { 7: [100000n, 12500000n], 9: [0n, 0n] },
            tokens: { [UBTC]: ['UBTC', 8], [USDT0]: ['USD₮0', 6], [WHYPE]: ['WHYPE', 18] }
        };
    }

    function replyCall({ to, data, from }) {
        const sel = data.slice(0, 10);
        const args = data.slice(10);
        const arg = (i) => args.slice(i * 64, (i + 1) * 64);
        const target = to.toLowerCase();

        if (target === prjx.POSITIONS.toLowerCase()) {
            const owner = `0x${arg(0).slice(24)}`;
            if (sel === prjx.SEL.balanceOf) return w(owner === WALLET.toLowerCase() ? 3 : 0);
            if (sel === prjx.SEL.tokenOfOwnerByIndex) return w([3, 7, 9][Number(BigInt(`0x${arg(1)}`))]);
            const id = Number(BigInt(`0x${arg(0)}`));
            const p = chain.positions[id];
            if (sel === prjx.SEL.positions) return w(0) + w(0) + a(p.t0) + a(p.t1) + w(p.rate) + w(p.tl) + w(p.tu) + w(p.L) + w(0).repeat(4);
            if (sel === prjx.SEL.collect) {
                assert.equal(from, WALLET.toLowerCase(), 'o collect simulado sai da carteira dona do NFT');
                return w(chain.collection[id][0]) + w(chain.collection[id][1]);
            }
        }
        if (target === prjx.FACTORY.toLowerCase() && sel === prjx.SEL.getPool) return a(`0x${arg(0).slice(24)}` === UBTC ? POOL_BTC : POOL_HYPE);
        if (chain.slot0[target] && sel === prjx.SEL.slot0) {
            const price = chain.slot0[target];
            return w(sqrtX96(price)) + w(tickDe(price)) + w(0).repeat(5);
        }
        if (chain.tokens[target] && sel === prjx.SEL.symbol) return s(chain.tokens[target][0]);
        if (chain.tokens[target] && sel === prjx.SEL.decimals) return w(chain.tokens[target][1]);
        throw new Error(`eth_call não simulado: ${to} ${sel}`);
    }

    function simulateHyperEvm() {
        network.responder('post', 'rpc.hyperliquid.xyz/evm', (url, cfg) => {
            assert.ok(Array.isArray(cfg.body) && cfg.body.length <= 10, 'em lotes de até 10 (o RPC público recusa maiores)');
            return cfg.body.map(c => ({ jsonrpc: '2.0', id: c.id, result: `0x${replyCall(c.params[0])}` }));
        });
    }

    // Amounts by the Uniswap V3 formulas, to compare with the text
    function expected(p, price, dec0, dec1) {
        const sp = Math.sqrt(price);
        const [sa, sb] = [p.tl, p.tu].map(t => 1.0001 ** (t / 2));
        const L = Number(p.L);
        const q0 = sp <= sa ? L * (1 / sa - 1 / sb) : sp >= sb ? 0 : L * (1 / sp - 1 / sb);
        const q1 = sp <= sa ? 0 : sp >= sb ? L * (sb - sa) : L * (sp - sa);
        return [q0 / 10 ** dec0, q1 / 10 ** dec1];
    }
    const dollars = (text) => Number(text.match(/💰 \*Saldo:\* \$([\d,.]+)/)[1].replace(/,/g, ''));

    beforeEach(() => {
        chain = newChain();
        simulateHyperEvm();
    });

    test('prjx -wallet: cadastra a carteira; erros de endereço, repetida, sem -wallet e com -address', async () => {
        const error = async (line, expectedRe) => assert.match((await bot.reply(line))[0], expectedRe, line);

        await error('/defi prjx -wallet', /❌ Informe a carteira: -wallet <0x\.\.\.>/);
        await error('/defi prjx -wallet xyz', /❌ -wallet: "xyz" não é uma carteira EVM/);
        await error(`/defi prjx -address ${WALLET}`, /❌ No Project X, a carteira vai no -wallet: \/defi prjx -w <0x\.\.\.>/);
        await error(`/defi orca -wallet ${WALLET}`, /❌ Na Orca, a posição vai no -address/);
        await error(`/defi prjx -wallet <${WALLET}>`, /^✅ \*Carteira do Project X cadastrada:\* 0x12…5678\n📍 2 posições abertas\./);
        await error(`/defi prjx -wallet ${WALLET.toLowerCase()}`, /ℹ️ 0x12…5678 já está cadastrada no Project X/);

        const [list] = await bot.reply('/defi -l');
        assert.match(list, /^🌊 \*Posições DeFi\* \(1\)\n\n1\. Project X · carteira 0x12…5678 _\(desde /);
        assert.deepEqual(await bot.dbGet('SELECT protocol, address, wallet FROM defi_positions'),
            { protocol: 'prjx', address: null, wallet: WALLET.toLowerCase() });
    });

    test('/defi prjx: uma resposta por posição aberta, da mais nova para a mais velha (a fechada fica de fora)', async () => {
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        const [hype, btc, ...rest] = await bot.reply('/defi prjx');
        assert.deepEqual(rest, []);

        assert.match(btc, /^🌊 \*Project X · UBTC\/USD₮0\* · taxa 0\.05%\n📍 #7 · ✅ dentro da faixa\n\n💰 \*Saldo:\* \$/);
        const [q0, q1] = expected(chain.positions[7], RAW_BTC, 8, 6);
        assert.ok(Math.abs(dollars(btc) - (q0 * 86000 + q1)) < 0.01, `saldo ${dollars(btc)} ≠ ${q0 * 86000 + q1}`);
        assert.match(btc, /📏 \*Faixa:\* [\d,.]+ – [\d,.]+ USD₮0 por UBTC\n🎯 \*Preço atual:\* 86,000 USD₮0 por UBTC\n {3}▕─+●─+▏ \d+% da faixa/);
        assert.match(btc, /💸 \*Taxas a coletar:\* \$98\.50\n {3}• 0\.001 UBTC \(\$86\.00\)\n {3}• 12\.5 USD₮0 \(\$12\.50\)$/);

        // The web's status: each position like Orca's (the pair, in/out of the range, the price, the fees)
        const row = await bot.dbGet('SELECT * FROM defi_positions');
        const { status } = await bot.src('commands/defi').readRegistration(row);
        assert.deepEqual([status.inRange, status.positions, status.outOfRange, status.pair], [false, 2, 1, null]);
        const parts = Object.fromEntries(status.parts.map(x => [x.name, x]));
        assert.deepEqual([parts['UBTC/USD₮0'].inRange, parts['UBTC/USD₮0'].price, parts['UBTC/USD₮0'].unit, parts['UBTC/USD₮0'].feesUsd.toFixed(2)],
            [true, 86000, 'USD₮0', '98.50']);
        assert.equal(parts['WHYPE/USD₮0'].inRange, false);

        assert.match(hype, /^🌊 \*Project X · WHYPE\/USD₮0\* · taxa 0\.3%\n📍 #9 · ⚠️ \*fora da faixa\* \(preço abaixo: a posição não rende taxas\)/);
        const [h0] = expected(chain.positions[9], RAW_HYPE, 18, 6);
        assert.ok(Math.abs(dollars(hype) - h0 * 30) < 0.01);
        assert.match(hype, /• 0 USD₮0 \(\$0\.00\)\n\n📏/);   // below the range: all in WHYPE
    });

    test('prjx -mask: mantém as taxas a coletar e oculta os saldos', async () => {
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        const regular = await bot.reply('/defi prjx');
        const masked = await bot.reply('/defi prjx -mask');
        assert.equal(masked.length, regular.length);
        for (const [i, text] of masked.entries()) {
            assert.equal(text.split('💸')[1], regular[i].split('💸')[1]);
            assert.match(text, /💰 \*Saldo:\*[^]*?\*/);
        }
    });

    test('/defi orca e /defi prjx filtram, -rm de vários e a lista: inteira só no seu privado', async () => {
        await bot.reply(REGISTRATION);
        await bot.reply(`/defi prjx -wallet ${WALLET}`);

        const soOrca = await bot.reply('/defi orca');
        assert.deepEqual(soOrca.map(t => t.split('\n')[0].split(' ·')[0]), ['🌊 *Orca']);
        assert.deepEqual((await bot.reply('/defi prjx')).map(t => t.split(' ·')[0]), ['🌊 *Project X', '🌊 *Project X']);
        assert.deepEqual((await bot.reply('/defi')).map(t => t.split(' ·')[0]), ['🌊 *Orca', '🌊 *Project X', '🌊 *Project X']);
        assert.match((await bot.reply('/defi projectx'))[0], /❌ "projectx" não é um protocolo/);

        const [inGroup] = await bot.reply('/defi -l');
        assert.match(inGroup, /1\. Orca · ime1…VPcg · pool J7Hz…bHCh _\(desde [\d/]+\)_\n2\. Project X · carteira 0x12…5678 _/);
        const [inPrivate] = await bot.reply('/defi -l', { chat: OWNER.jid });
        assert.ok(inPrivate.includes(`1. Orca · ${POSITION} · pool ${POOL} _`));
        assert.ok(inPrivate.includes(`2. Project X · carteira ${WALLET.toLowerCase()} _`));
        for (const chat of [undefined, OWNER.jid]) {
            const [masked] = await bot.reply('/defi -l -mask', { chat });
            assert.match(masked, /Orca · \*\*\*\*…\*\*\*\* · pool/);
            assert.match(masked, /Project X · carteira \*\*\*\*…\*\*\*\*/);
            assert.ok(!masked.includes(POSITION));
            assert.ok(!masked.includes(WALLET.toLowerCase()));
        }

        assert.match((await bot.reply('/defi -rm 1 3'))[0], /^❌ Nº 3 não existe\. Nada foi removido/);
        assert.equal((await bot.reply('/defi -rm 2,1'))[0], '🗑️ *Removidos* (2)\n• Orca · ime1…VPcg\n• Project X · carteira 0x12…5678');
        assert.match((await bot.reply('/defi prjx'))[0], /🌊 Nada cadastrado do Project X/);
    });

    test('-name: o nome da carteira (com espaços), na lista, no /defi e no -rm; de novo, troca', async () => {
        const error = async (line, expectedRe) => assert.match((await bot.reply(line))[0], expectedRe, line);
        assert.equal((await bot.reply(`/defi prjx -w ${WALLET} -n Carteira Hare`))[0].split('\n')[0],
            '✅ *Carteira do Project X cadastrada:* Carteira Hare (0x12…5678)');
        assert.equal((await bot.dbGet('SELECT name FROM defi_positions')).name, 'Carteira Hare');

        assert.match((await bot.reply('/defi -l'))[0], /1\. Project X · Carteira Hare \(0x12…5678\) _\(desde /);
        assert.match((await bot.reply('/defi prjx'))[0], /\n📍 #9 · 👛 Carteira Hare · ⚠️/);

        // Before -wallet also works; on an already registered wallet, it changes the name
        assert.equal((await bot.reply(`/defi prjx -n Hare 2 -w ${WALLET}`))[0],
            '✏️ *Nome trocado:* Project X · Hare 2 (0x12…5678)');

        await error('/defi prjx -n Sozinho', /❌ O -name vai junto com o cadastro: \/defi orca -address <endereço> -n <nome> ou \/defi prjx -w/);
        await error(`/defi prjx -wallet ${EMPTY} -n ${'x'.repeat(41)}`, /❌ O nome tem até 40 caracteres/);
        assert.equal((await bot.reply('/defi -rm 1'))[0], '🗑️ Removido: Project X · Hare 2 (0x12…5678)');
    });

    test('-fees: o resumo das taxas a coletar numa mensagem, com o total; -fees -alert mostra o alerta', async () => {
        const [empty] = await bot.reply('/defi -fees');
        assert.match(empty, /🌊 \*Orca\* · ➖ _não cadastrado_\n\n🌊 \*Project X\* · ➖ _não cadastrado_\n\n🌊 \*Liquidswap\* · ➖ _não cadastrado_/);
        assert.match(empty, /💰 \*Total a coletar: \$0\.00\*$/);

        await bot.reply(REGISTRATION);
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        const replies = await bot.reply('/defi -fees');
        assert.equal(replies.length, 1, 'uma mensagem só');
        const [r] = replies;
        assert.match(r, /^💸 \*Resumo das taxas a coletar\* · \d\d\/\d\d\/\d{4} às \d\d:\d\d\n\n🌊 \*Orca · SOL\/cbBTC\* · 📍 ime1…VPcg\n/);
        assert.match(r, /📏 \*Faixa:\* 0\.00140324 – 0\.0014605 cbBTC por SOL\n🎯 \*Preço atual:\* 0\.00140382 cbBTC por SOL\n {3}▕●──────────▏ 1% da faixa\n/);
        assert.match(r, /💸 \*Taxas a coletar:\* \$[\d,.]+\n {3}• 6\.2494 SOL \(\$[\d,.]+\)\n {3}• 0\.008212 cbBTC/);
        assert.match(r, /🌊 \*Project X · UBTC\/USD₮0\* · 📍 #7\n[^]*💸 \*Taxas a coletar:\* \$98\.50\n/);
        assert.match(r, /🌊 \*Project X · WHYPE\/USD₮0\* · 📍 #9\n[^]*▏ ⚠️ \*fora da faixa\*\n/);
        assert.match(r, /🌊 \*Liquidswap\* · ➖ _não cadastrado_/);
        assert.doesNotMatch(r, /🔔|🔕/, 'sem -alert, sem o alerta');

        // The total is the sum, with each protocol's
        const orcaUsd = Number(r.match(/Orca · SOL[^]*?Taxas a coletar:\* \$([\d,.]+)/)[1].replace(/,/g, ''));
        const total = Number(r.match(/Total a coletar: \$([\d,.]+)/)[1].replace(/,/g, ''));
        assert.ok(Math.abs(total - (orcaUsd + 98.5)) < 0.011);
        assert.match(r, /\n {3}• Orca: \$[\d,.]+\n {3}• Project X: \$98\.50$/);

        assert.match((await bot.reply('/defi prjx -fees'))[0], /\n\n🌊 \*Project X · WHYPE[^]*Total a coletar: \$98\.50\*$/);
        assert.doesNotMatch((await bot.reply('/defi prjx -fees'))[0], /Orca|Liquidswap/);
        assert.match((await bot.reply('/defi morpho -fees'))[0], /❌ No Morpho não há taxas a coletar/);
        assert.match((await bot.reply('/defi -fees 50'))[0], /❌ O -fees com valor é do alerta/);

        // -fees -alert: the 🔔 (in Project X, the limit applies to the whole wallet) and the 🔕 of whoever has none
        await bot.reply('/defi -alert 2 -fees 200');
        const [a] = await bot.reply('/defi -fees -alert');
        assert.match(a, /\n🔕 _Sem alerta \(ligue com \/defi -a 1\)_\n/);
        assert.match(a, /👛 \*Project X · carteira 0x12…5678\*: \$98\.50\n🔔 \*Alerta:\* faixa e taxas ≥ \$200\.00 → seu privado\n {3}_faltam \$101\.50 \(49% do limite\)_/);
        await bot.reply('/defi -alert 2 -fees 90');
        assert.match((await bot.reply('/defi -fees -a'))[0], /✅ _passou do limite: hora de coletar_/);
    });

    test('no seu privado, o /defi mostra os endereços inteiros', async () => {
        await bot.reply(REGISTRATION);
        await bot.reply(`/defi prjx -wallet ${EMPTY}`);
        const r = await bot.reply('/defi', { chat: OWNER.jid });
        assert.match(r[0], new RegExp(`^🌊 \\*Orca · SOL/cbBTC\\* · taxa [\\d.]+%\n📍 ${POSITION} · `));
        assert.equal(r[1], `🌊 Project X · carteira ${EMPTY}: nenhuma posição aberta.`);
        assert.equal((await bot.reply('/defi -rm 2', { chat: OWNER.jid }))[0], `🗑️ Removido: Project X · carteira ${EMPTY}`);
    });

    test('carteira sem posição aberta: cadastra e avisa; o /defi diz que não há nenhuma', async () => {
        assert.match((await bot.reply(`/defi prjx -w ${EMPTY}`))[0], /ℹ️ Nenhuma posição aberta agora/);
        assert.deepEqual(await bot.reply('/defi'), ['🌊 Project X · carteira 0x11…1111: nenhuma posição aberta.']);
    });

    test('RPC com limite: não cadastra; no /defi, avisa e sugere o defi.hyperevm.rpc', async () => {
        network.responder('post', 'rpc.hyperliquid.xyz/evm', { jsonrpc: '2.0', id: null, error: { code: -32005, message: 'rate limited' } });
        assert.match((await bot.reply(`/defi prjx -w ${WALLET}`, { expectedError: true }))[0],
            /⚠️ Não consegui ler a carteira agora: RPC da HyperEVM: rate limited\.\n💡 _.*defi\.hyperevm\.rpc/);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n, 0);

        simulateHyperEvm();
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        network.responder('post', 'rpc.hyperliquid.xyz/evm', { jsonrpc: '2.0', id: null, error: { code: -32005, message: 'rate limited' } });
        assert.match((await bot.reply('/defi', { expectedError: true }))[0],
            /^⚠️ Não consegui ler Project X · carteira 0x12…5678 agora: RPC da HyperEVM: rate limited\.\n💡 _O RPC público da HyperEVM/);
    });

    test('-alert -fees: avisa uma vez quando as taxas passam do valor; depois de coletar, de novo', async () => {
        const checkNow = async () => {
            const before = bot.client.sent.length;
            bot.state.ready = true;
            await checkAlertsDefi({ force: true });
            return bot.client.sent.slice(before).map(e => e.content);
        };
        await bot.reply(`/defi prjx -wallet ${WALLET}`);

        assert.match((await bot.reply('/defi -a 1 -fees abc'))[0], /❌ -fees: informe o valor em dólar/);
        const [on] = await bot.reply('/defi -a 1 -fees $50');
        assert.match(on, /1\. Project X · carteira 0x12…5678 · ⚠️ fora da faixa · 💸 ≥ \$50\.00/);
        assert.match(on, /e quando as taxas a coletar passarem de \$50\.00 \(verificada/);
        assert.match((await bot.reply('/defi -a'))[0], /· 💸 ≥ \$50\.00 → seu privado/);
        assert.match((await bot.reply('/defi -l'))[0], /1\. Project X · carteira 0x12…5678 _\(desde [\d/]+\)_ 🔔 ≥ \$50\.00\n/);

        // $98.50 on the BTC one (the HYPE one has no fee)
        const [notice] = await checkNow();
        assert.match(notice, /^💸 \*DeFi: Project X · carteira 0x12…5678 tem \$98\.50 em taxas a coletar \(passou de \$50\.00\)\*\n\n🌊/);
        assert.deepEqual(await checkNow(), [], 'continua acima: não repete');

        chain.collection[7] = [0n, 0n];       // coletou
        assert.deepEqual(await checkNow(), []);
        chain.collection[7] = [0n, 60000000n]; // filled up again: $60
        assert.match((await checkNow())[0], /tem \$60\.00 em taxas a coletar/);

        // Turning on again without -fees keeps the value; -fees off removes it
        assert.match((await bot.reply('/defi -a 1'))[0], /💸 ≥ \$50\.00/);
        assert.doesNotMatch((await bot.reply('/defi -a 1 -fees off'))[0], /💸/);
    });

    test('-alert: na carteira, avisa ao voltar para a faixa, com todas as posições', async () => {
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        await bot.reply('/defi -a 1');
        chain.slot0[POOL_HYPE] = RAW_HYPE * 1.0001 ** 2000;
        const before = bot.client.sent.length;
        bot.state.ready = true;
        await checkAlertsDefi({ force: true });
        const [volta] = bot.client.sent.slice(before);
        assert.match(volta.content, /^✅ \*DeFi: Project X · carteira 0x12…5678 voltou para a faixa\*\n\n🌊 \*Project X · WHYPE\/USD₮0\*[\s\S]*🌊 \*Project X · UBTC\/USD₮0\*/);
    });

    test('-alert: na carteira, avisa quando alguma posição sai da faixa, só com as de fora', async () => {
        chain.slot0[POOL_HYPE] = RAW_HYPE * 1.0001 ** 2000;   // the HYPE one enters the range
        await bot.reply(`/defi prjx -wallet ${WALLET}`);
        assert.match((await bot.reply('/defi -a 1'))[0], /1\. Project X · carteira 0x12…5678 · ✅ na faixa/);

        chain.slot0[POOL_HYPE] = RAW_HYPE;                     // sai
        const before = bot.client.sent.length;
        bot.state.ready = true;
        await checkAlertsDefi({ force: true });
        const [notice, ...more] = bot.client.sent.slice(before);
        assert.deepEqual(more, []);
        assert.equal(notice.chatId, OWNER.jid);
        assert.match(notice.content, /^🚨 \*DeFi: Project X · carteira 0x12…5678 saiu da faixa\*\n\n🌊 \*Project X · WHYPE\/USD₮0\*/);
        assert.doesNotMatch(notice.content, /UBTC/);   // the BTC one stays in range: left out
    });
});

/*
 * Liquidswap on simulated Aptos: the indexer returns the wallet balances (the
 * LPs of the two versions, one from another package and a common coin) and the fullnode, the
 * pools, the LPs' supply and the tokens' symbol and decimals. The
 * balance and price are checked by hand, with round numbers.
 */
describe('/defi: Liquidswap (Aptos)', () => {
    const liquidswap = bot.src('defi/liquidswap');
    const aptos = bot.src('defi/aptos');
    const { errorHttp } = bot;

    const WALLET = '0x8f3c4d2a1b9e7f6a5c4b3a29180f7e6d5c4b3a2918f7e6d5c4b3a2918f7e6d5c';
    const SHORT = '0x8F3C';   // the short Aptos form: becomes 0x000…8f3c
    const V0 = { pack: '0x190d44266241744264b964a37b8f09863167a12d3e70cda39376cfb4e3561e12', accounts: '0x5a97986a9d031c4567e15b797be516910cfcb4156312482efc6a19c0a30c948' };
    const V05 = { pack: '0x163df34fccbf003ce219d3f1d9e70d140b60622cb9dd47599c25fb2f797ba6e', accounts: '0x61d2c22a6cb7831bee0f48363b0eec92369357aece0d1142062f7d5d85c7bef8' };
    const APT = '0x1::aptos_coin::AptosCoin';
    const USDC = '0xf22bede237a07e121b56d91a491eb7bcdfd1f5907926a9e58338f964a01b17fa::asset::USDC';
    const USDT = '0xf22bede237a07e121b56d91a491eb7bcdfd1f5907926a9e58338f964a01b17fa::asset::USDT';
    const MOJO = '0x881ac202b1f1e6ad4efcff7a1d0579411533f2502417a19211cfc49751ddb5f4::coin::MOJO';
    const TOKENS = { [APT]: ['APT', 8], [USDC]: ['USDC', 6], [USDT]: ['USDT', 6], [MOJO]: ['MOJO', 8] };

    const lp = (v, x, y, curve) => `${v.accounts}::lp_coin::LP<${x}, ${y}, ${v.pack}::curves::${curve}>`;
    /*
     * USDC/APT (v0): 1% of 40,000 USDC + 50,000 APT; 1 USDC = 1.25 APT (APT at $0.80).
     * USDC/USDT (v0.5, stable): 25% of 1,000 USDC + 3,000 USDT.
     * APT/MOJO (v0): no stablecoin, only the amounts.
     */
    const POOLS = [
        { type: lp(V0, USDC, APT, 'Uncorrelated'), v: V0, x: USDC, y: APT, curve: 'Uncorrelated', rx: 40000e6, ry: 50000e8, fee: 30, supply: 1e9, balance: 1e7 },
        { type: lp(V05, USDC, USDT, 'Stable'), v: V05, x: USDC, y: USDT, curve: 'Stable', rx: 1000e6, ry: 3000e6, fee: 4, supply: 4e9, balance: 1e9 },
        { type: lp(V0, APT, MOJO, 'Uncorrelated'), v: V0, x: APT, y: MOJO, curve: 'Uncorrelated', rx: 100e8, ry: 1000e8, fee: 30, supply: 1e6, balance: 1e5 }
    ];
    const norm = aptos.normalizeType;
    let balances;

    function simulateAptos() {
        network.responder('post', 'aptoslabs.com/v1/graphql', (url, cfg) => ({
            data: { current_fungible_asset_balances: cfg.body.variables.owner === WALLET ? balances : [] }
        }));
        network.responder('post', 'aptoslabs.com/v1/view', (url, cfg) => {
            const { function: fn, type_arguments: [type] } = cfg.body;
            const pool = POOLS.find(p => norm(p.type) === type);
            const token = Object.entries(TOKENS).find(([t]) => norm(t) === type)?.[1];
            if (fn === '0x1::coin::supply' && pool) return [{ vec: [String(pool.supply)] }];
            if (fn === '0x1::coin::symbol' && token) return [token[0]];
            if (fn === '0x1::coin::decimals' && token) return [token[1]];
            throw new Error(`view não simulada: ${fn}<${type}>`);
        });
        network.responder('get', 'aptoslabs.com/v1/accounts/', (url) => {
            const [, account, type] = url.match(/accounts\/(0x[0-9a-f]+)\/resource\/(.+)$/);
            const pool = POOLS.find(p => aptos.normalizeAddress(p.v.accounts) === account &&
                norm(`${p.v.pack}::liquidity_pool::LiquidityPool<${p.x}, ${p.y}, ${p.v.pack}::curves::${p.curve}>`) === decodeURIComponent(type));
            if (!pool) return errorHttp(404, 'HTTP 404', { data: { message: 'Resource not found' } });
            return { type: decodeURIComponent(type), data: { coin_x_reserve: { value: String(pool.rx) }, coin_y_reserve: { value: String(pool.ry) }, fee: String(pool.fee) } };
        });
    }

    beforeEach(() => {
        // As the indexer returns: the LPs (addresses in short form), a common coin and an LP from another package
        balances = [
            ...POOLS.map(p => ({ asset_type_v1: p.type, amount: p.balance })),
            { asset_type_v1: APT, amount: 5e8 },
            { asset_type_v1: `0xabc::lp_coin::LP<${APT}, ${USDC}, 0xabc::curves::Uncorrelated>`, amount: 1 },
            { asset_type_v1: null, amount: 7 }
        ];
        simulateAptos();
    });

    test('preço da pool: a razão das reservas na não correlacionada; a curva x³y + xy³ na estável', () => {
        assert.equal(liquidswap.poolPrice(40000, 50000, false), 1.25);
        assert.equal(liquidswap.poolPrice(1000, 1000, true), 1);
        assert.ok(Math.abs(liquidswap.poolPrice(1000, 3000, true) - 36 / 28) < 1e-12);
        assert.equal(liquidswap.poolPrice(0, 10, false), 0);
    });

    test('tipo do LP: só os das duas versões, com os endereços na forma curta ou inteira', () => {
        const wasRead = liquidswap.lpReadType(POOLS[0].type);
        assert.equal(wasRead.version.name, 'v0');
        assert.equal(wasRead.x, norm(USDC));
        assert.equal(wasRead.y, '0x0000000000000000000000000000000000000000000000000000000000000001::aptos_coin::AptosCoin');
        assert.equal(wasRead.stable, false);
        assert.equal(liquidswap.lpReadType(POOLS[1].type).version.name, 'v0.5');
        assert.equal(liquidswap.lpReadType(POOLS[1].type).stable, true);
        assert.equal(liquidswap.lpReadType(APT), null);
        assert.equal(liquidswap.lpReadType(`0xabc::lp_coin::LP<${APT}, ${USDC}, 0xabc::curves::Uncorrelated>`), null);
        assert.deepEqual(aptos.typeArguments('a::m::S<A, b::c::D<E, F>, G>'), ['A', 'b::c::D<E, F>', 'G']);
    });

    test('-wallet: cadastra a carteira da Aptos (a forma curta vira a inteira); erros e repetida', async () => {
        const error = async (line, expectedRe) => assert.match((await bot.reply(line))[0], expectedRe, line);

        await error('/defi liquidswap -wallet', /❌ Informe a carteira: -wallet <0x\.\.\.>\n💡 _\/defi liquidswap -w 0x8f3c/);
        await error('/defi liquidswap -wallet xyz', /❌ -wallet: "xyz" não é uma carteira da Aptos \(0x e até 64 caracteres hexadecimais\)/);
        await error(`/defi liquidswap -wallet 0x${'1'.repeat(65)}`, /não é uma carteira da Aptos/);
        await error(`/defi liquidswap -address ${WALLET}`, /❌ Na Liquidswap, a carteira vai no -wallet: \/defi liquidswap -w <0x\.\.\.>/);
        await error(`/defi liqswp -wallet ${WALLET} -alert`, /❌ O alerta do \/defi é de faixa, só da Orca e do Project X: a Liquidswap não tem/);

        assert.equal((await bot.reply(`/defi liqswp -w ${WALLET}`))[0],
            '✅ *Carteira da Liquidswap cadastrada:* 0x8f…6d5c\n📍 3 posições abertas.\n💡 _Veja com /defi liquidswap_');
        await error(`/defi liquidswap -wallet ${WALLET.toUpperCase().replace('0X', '0x')}`, /ℹ️ 0x8f…6d5c já está cadastrada na Liquidswap/);
        assert.deepEqual(await bot.dbGet('SELECT protocol, address, wallet FROM defi_positions'),
            { protocol: 'liquidswap', address: null, wallet: WALLET });

        // The short form is stored in full (and counts as the same wallet)
        await bot.reply(`/defi liquidswap -wallet ${SHORT} -n Curta`);
        assert.equal((await bot.dbGet("SELECT wallet FROM defi_positions WHERE name = 'Curta'")).wallet, `0x${'8f3c'.padStart(64, '0')}`);
        await error(`/defi liquidswap -wallet 0x000${SHORT.slice(2)}`, /já está cadastrada/);

        const [list] = await bot.reply('/defi -l');
        assert.match(list, /1\. Liquidswap · carteira 0x8f…6d5c _\(desde [\d/]+\)_\n2\. Liquidswap · Curta \(0x00…8f3c\) _/);
    });

    test('/defi liquidswap (e liqswp): uma resposta por pool, da maior para a menor em dólar; o resto fica de fora', async () => {
        await bot.reply(`/defi liquidswap -wallet ${WALLET}`);
        const replies = await bot.reply('/defi liquidswap');
        assert.deepEqual(await bot.reply('/defi liqswp'), replies);
        const [stable, usdcApt, withoutDollar, ...rest] = replies;
        assert.deepEqual(rest, []);

        assert.equal(usdcApt, [
            '🌊 *Liquidswap · USDC/APT* · taxa 0.3% · v0 não correlacionada',
            '📍 1% da pool',
            '',
            '💰 *Saldo:* $800.00',
            '   • 400 USDC ($400.00)',
            '   • 500 APT ($400.00)',
            '',
            '🎯 *Preço atual:* 1.25 APT por USDC',
            '   _(1 APT = 0.8 USDC)_',
            '',
            '🏊 *Pool:* TVL $80K · 40,000 USDC + 50,000 APT',
            '💸 _As taxas dos swaps entram na pool: já estão no saldo._'
        ].join('\n'));

        // Stable: the price comes from the curve (36/28), not from the reserve ratio (3)
        assert.match(stable, /^🌊 \*Liquidswap · USDC\/USDT\* · taxa 0\.04% · v0\.5 estável\n📍 25% da pool\n\n💰 \*Saldo:\* \$1,071\.43\n {3}• 250 USDC \(\$321\.43\)\n {3}• 750 USDT \(\$750\.00\)/);
        assert.match(stable, /🎯 \*Preço atual:\* 1\.28571 USDT por USDC/);

        // Without a stablecoin: only the amounts
        assert.match(withoutDollar, /^🌊 \*Liquidswap · APT\/MOJO\*[^\n]*\n📍 10% da pool\n\n💰 \*Saldo:\*\n {3}• 10 APT\n {3}• 100 MOJO\n/);
        assert.match(withoutDollar, /🏊 \*Pool:\* 100 APT \+ 1,000 MOJO/);

        // The indexer receives the whole wallet
        const query = network.calls.find(c => c.url.includes('graphql'));
        assert.equal(query.cfg.body.variables.owner, WALLET);
    });

    test('-mask e -name: os números da carteira escondidos; o nome junto da fatia', async () => {
        await bot.reply(`/defi liquidswap -wallet ${WALLET} -n Carteira Aptos`);
        const [, usdcApt] = await bot.reply('/defi liquidswap -mask');
        assert.match(usdcApt, /📍 👛 Carteira Aptos · \*% da pool\n\n💰 \*Saldo:\* \$\*\*\*\.\*\*\n {3}• \*\*\* USDC \(\$\*\*\*\.\*\*\)/);
        assert.match(usdcApt, /🎯 \*Preço atual:\* 1\.25 APT por USDC/);   // o mercado continua
        assert.match(usdcApt, /🏊 \*Pool:\* TVL \$80K/);
    });

    test('carteira sem LP: cadastra e avisa; /defi diz que não há nenhuma', async () => {
        balances = [{ asset_type_v1: APT, amount: 5e8 }];
        assert.match((await bot.reply(`/defi liquidswap -w ${WALLET}`))[0], /ℹ️ Nenhuma posição aberta agora: o \/defi liquidswap mostra/);
        assert.deepEqual(await bot.reply('/defi'), ['🌊 Liquidswap · carteira 0x8f…6d5c: nenhuma posição aberta.']);
        assert.match((await bot.reply('/defi -rm 1'))[0], /🗑️ Removido: Liquidswap · carteira 0x8f…6d5c/);
        assert.match((await bot.reply('/defi liqswp'))[0], /🌊 Nada cadastrado da Liquidswap/);
    });

    test('limite da API da Aptos: não cadastra; no /defi, avisa e sugere a chave', async () => {
        const limit = errorHttp(429, 'HTTP 429', { data: { errors: [{ message: 'Per anonymous IP rate limit exceeded' }] } });
        network.responder('post', 'aptoslabs.com/v1/graphql', limit);
        assert.match((await bot.reply(`/defi liquidswap -w ${WALLET}`, { expectedError: true }))[0],
            /^⚠️ Não consegui ler a carteira agora: Indexador da Aptos: limite de consultas atingido\.\n💡 _.*APTOS_API_KEY/);
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n, 0);

        simulateAptos();
        await bot.reply(`/defi liquidswap -wallet ${WALLET}`);
        network.responder('post', 'aptoslabs.com/v1/view', limit);
        assert.match((await bot.reply('/defi', { expectedError: true }))[0],
            /^⚠️ Não consegui ler Liquidswap · carteira 0x8f…6d5c agora: RPC da Aptos: limite de consultas atingido\.\n💡 _A API pública da Aptos/);
    });

    test('a chave da API (APTOS_API_KEY ou defi.aptos.apikey) vai no Authorization', async () => {
        await bot.reply(`/defi liquidswap -wallet ${WALLET}`);
        assert.ok(network.calls.every(c => !c.cfg.headers?.Authorization), 'sem chave, sem o cabeçalho');

        await bot.setSetting('defi.aptos.apikey', 'chave-do-setting');
        network.calls.length = 0;
        await bot.reply('/defi liquidswap');
        assert.ok(network.calls.length && network.calls.every(c => c.cfg.headers?.Authorization === 'Bearer chave-do-setting'));

        process.env.APTOS_API_KEY = 'chave-do-env';
        try {
            network.calls.length = 0;
            await bot.reply('/defi liquidswap');
            assert.ok(network.calls.every(c => c.cfg.headers?.Authorization === 'Bearer chave-do-env'));
        } finally {
            delete process.env.APTOS_API_KEY;
        }
    });
});

/*
 * Morpho: the simulated GraphQL API. The numbers of the cbBTC/USDC market (Base) are
 * of a real position, captured from the API along with the healthFactor and the
 * priceVariationToLiquidationPrice it computes: the calculations here (in
 * BigInt) have to match hers.
 */
describe('/defi morpho', () => {
    const morpho = bot.src('defi/morpho');
    const { errorHttp } = bot;
    const WALLET = '0x74459EA7df673CFd90afbe39F635AcE08Ccb97C4';
    const OTHER = '0x1111111111111111111111111111111111111234';
    const BASE = { id: 8453, network: 'Base' };

    const asset = (symbol, decimals, usd, chain = BASE) => ({
        address: `0x${symbol.length.toString(16).padStart(40, '0')}`, symbol, decimals, price: usd === null ? null : { usd }, chain
    });
    const CBBTC = asset('cbBTC', 8, 84908.54472240375);
    const USDC = asset('USDC', 6, 0.9999863948051431);

    // The real position: 193.24 cbBTC of collateral, 5.17 mi of USDC borrowed
    const MARKET_BTC = {
        healthFactor: 2.728444901801219,
        market: {
            marketId: '0x9103c3b4e834476c9a62ea009ba2c884ee42e94e6e314a26f04d312434191836',
            lltv: '860000000000000000',
            chain: BASE,
            collateralAsset: CBBTC,
            loanAsset: USDC,
            state: { price: '849095615471500000000000000000000000000', utilization: 0.9004279643323737 }
        },
        state: {
            collateral: 19324183428, collateralUsd: 16407882.928202711,
            borrowAssets: 5171791555324, borrowAssetsUsd: 5171721.192092131,
            supplyAssets: 0, supplyAssetsUsd: 0
        }
    };

    const VAULT = {
        vault: { name: 'Steakhouse USDC', symbol: 'steakUSDC', chain: BASE, asset: USDC },
        state: { assets: '2500000000', assetsUsd: 2499.97 }
    };

    let byNetwork;
    const replyApi = (reply) => network.responder('post', 'api.morpho.org/graphql', reply);
    const user = (x = {}) => ({ address: WALLET, marketPositions: [], vaultPositions: [], vaultV2Positions: [], ...x });

    beforeEach(() => {
        morpho.cleanCacheMorpho();
        process.env.MORPHO_WALLET_ADDRESS = WALLET;   // without a registration, the .env one applies
        byNetwork = { 8453: user({ marketPositions: [MARKET_BTC] }) };
        replyApi((url, cfg) => ({
            data: Object.fromEntries(Object.entries(byNetwork)
                .filter(([id]) => cfg.body.query.includes(`c${id}:`))
                .map(([id, u]) => [`c${id}`, u]))
        }));
    });

    test('as contas batem com as da API: HF, LTV e preço de liquidação (em BigInt)', () => {
        const r = morpho.marketRisk({
            collateral: 19324183428n, borrowed: 5171791555324n, lltv: 860000000000000000n,
            price: 849095615471500000000000000000000000000n
        });
        assert.ok(Math.abs(r.hf - MARKET_BTC.healthFactor) < 1e-6, `HF ${r.hf}`);
        assert.equal(r.ltv, 0.315197);

        // The API says how much the price needs to fall until liquidation (-63.35%)
        const oracle = 84909.56154715;
        const settlement = Number(r.liquidationPriceRaw) / 10 ** (36 - 8 + 6);
        assert.ok(Math.abs(settlement - oracle * (1 - 0.633490857982935)) < 0.01, `liquidação ${settlement}`);

        // Numbers larger than 2^53 (18 decimals): without losing precision along the way
        const large = morpho.marketRisk({
            collateral: 9497294999999976205989826n, borrowed: 1121922582611364335090401280n,
            lltv: 770000000000000000n, price: 50000000000000000000000000000000000000000n
        });
        assert.ok(Math.abs(large.hf - 325.9100611460455) < 1e-5, `HF ${large.hf}`);

        // Without debt: ∞; debt with no oracle price: cannot compute
        assert.equal(morpho.marketRisk({ collateral: 1n, borrowed: 0n, price: 1n, lltv: 1n }).hf, Infinity);
        assert.equal(morpho.marketRisk({ collateral: 1n, borrowed: 1n, price: null, lltv: 1n }).hf, null);
        assert.equal(morpho.inTokens(123456789012345678901234567890n, 18), 123456789012.34567);
        assert.equal(morpho.inTokens(1n, 99), null, 'decimals inválidos');
    });

    test('uma posição: líquido, Health Rate, colateral, dívida e risco', async () => {
        const [r] = await bot.reply('/defi morpho');
        const SEP = '\n\n━━━━━━━━━━━━━━\n\n';
        assert.equal(r.split(SEP).slice(0, -1).join(SEP), [
            '🦋 *MORPHO* · cbBTC/USDC · Base\n\n💰 *Posição líquida*\n`$11,236,161.74`\n\n❤️ *Health Rate*\n`2.73`',
            '📥 *SUPPLIED / COLLATERAL*\n\n₿ *cbBTC*\nQuantidade: `193.24183428 cbBTC`\nValor: `$16,407,882.93`',
            '📤 *BORROWED*\n\n💵 *USDC*\nQuantidade: `5,171,791.56 USDC`\nValor: `$5,171,721.19`',
            '📊 *RISCO*\n\nLTV atual: `31.52%`\nLLTV: `86.00%`\nPreço cbBTC (oráculo): `84,909.56 USDC`\n' +
                'Preço de liquidação: `31,120.13 USDC`\nUtilização do mercado: `90.04%`'
        ].join(SEP));
        assert.match(r.split(SEP).at(-1), /^👛 Carteira: `0x74…97C4`\n🌐 Rede: `Base`\n🕐 Atualizado: `\d\d:\d\d:\d\d`$/);

        // The web's status: the same shape as Aave's (the totals and each market with its risk)
        const { readRegistration } = bot.src('commands/defi');
        const { status } = await readRegistration({ protocol: 'morpho', wallet: WALLET });
        assert.deepEqual([status.kind, status.hf.toFixed(2), status.netUsd.toFixed(2), status.parts.length], ['lending', '2.73', '11236161.74', 1]);
        const [market] = status.parts;
        assert.deepEqual([market.name, market.ltv.toFixed(4), market.prices[0].symbol, market.prices[0].unit, market.prices[0].price.toFixed(2), market.prices[0].liquidation.toFixed(2)],
            // in US$, like Aave's: the oracle price (in USDC) × the USDC price
            ['cbBTC/USDC · Base', '0.3152', 'cbBTC', 'USD', '84908.41', '31119.71']);
        const { native } = market.prices[0];   // as the oracle gives it, for the web's tooltip
        assert.deepEqual([native.unit, native.price.toFixed(2), native.liquidation.toFixed(2)], ['USDC', '84909.56', '31120.13']);
        assert.deepEqual(market.owed.map(o => [o.symbol, o.qty.toFixed(2), o.usd.toFixed(2)]), [['USDC', '5171791.56', '5171721.19']]);

        // Read-only: one POST with the query, the wallet and the timeout
        const [call] = network.calls;
        assert.equal(call.url, 'https://api.morpho.org/graphql');
        assert.equal(call.cfg.body.variables.wallet, WALLET);
        assert.match(call.cfg.body.query, /c8453: userByAddress\(address: \$wallet, chainId: 8453\)/);
        assert.equal(call.cfg.timeout, 15000);
        assert.ok(bot.logs.some(l => l.includes('[MORPHO] Querying wallet 0x7445...97C4')));
        assert.ok(bot.logs.some(l => l.includes('[MORPHO] Total borrowed: $5,171,721.19')));
    });

    test('-mask: os juros (o custo do empréstimo) continuam visíveis; os saldos viram *', async () => {
        const market = { ...MARKET_BTC, market: { ...MARKET_BTC.market, state: { ...MARKET_BTC.market.state, borrowApy: 0.05 } } };
        byNetwork[8453] = user({ marketPositions: [market] });
        const cost = (MARKET_BTC.state.borrowAssetsUsd * 0.05).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        for (const command of ['/defi morpho', '/defi morpho -m']) {
            const [r] = await bot.reply(command);
            assert.match(r, /💸 \*JUROS\* _\(por ano, nas taxas de hoje\)_/, command);
            assert.ok(r.includes(`Custa: \`$${cost}\` _(APY 5.00%)_`), `${command}: ${r}`);
            assert.match(r, /Líquido: `-\$[\d,.]+` \/ ano · `-\$[\d,.]+` \/ mês/, command);
        }
        assert.match((await bot.reply('/defi morpho -m'))[0], /Posição líquida\*\n`\$[*,.]+`/, 'the balance stays masked');
    });

    test('as taxas: Rate do mercado (custo), APY do vault (líquido da taxa dele), recompensas à parte; taxa absurda descartada', async () => {
        const { readRegistration } = bot.src('commands/defi');
        const market = { ...MARKET_BTC, market: { ...MARKET_BTC.market, state: { ...MARKET_BTC.market.state, borrowApy: 0.05, netBorrowApy: 0.04, supplyApy: 0.045 } } };
        byNetwork[8453] = user({
            marketPositions: [market],
            vaultV2Positions: [{ vault: { ...VAULT.vault, netApyExcludingRewards: 0.06, netApy: 0.07 }, assets: VAULT.state.assets, assetsUsd: VAULT.state.assetsUsd }]
        });
        const { status } = await readRegistration({ protocol: 'morpho', wallet: WALLET });
        const [loan, vault] = status.parts;
        // the collateral earns nothing in Morpho; the debt at the market's Rate
        assert.deepEqual(loan.supplied.map(f => [f.symbol, f.apy]), [['cbBTC', 0]]);
        assert.deepEqual([loan.owed[0].apy, loan.owed[0].netApy], [0.05, 0.04]);
        const debt = MARKET_BTC.state.borrowAssetsUsd;
        assert.ok(Math.abs(loan.costUsd - debt * 0.05) < 1e-6);
        assert.deepEqual([loan.yieldUsd, loan.supplyApy, loan.borrowApy, loan.carry], [0, 0, 0.05, 0]);
        assert.ok(Math.abs(loan.netApy - (-debt * 0.05) / loan.netUsd) < 1e-12);
        assert.ok(Math.abs(loan.rewardsUsd - debt * 0.01) < 1e-6, 'the rewards: 5% − 4% of the debt');
        // the vault: what the depositor earns (after the fee); the rewards apart
        assert.ok(Math.abs(vault.yieldUsd - 2499.97 * 0.06) < 1e-9);
        assert.ok(Math.abs(vault.rewardsUsd - 2499.97 * 0.01) < 1e-9);
        assert.equal(vault.costUsd, 0);
        // the totals of the registration: the sum of the parts
        assert.ok(Math.abs(status.interestUsd - (vault.yieldUsd - loan.costUsd)) < 1e-6);
        assert.equal(status.partial, false);

        // a broken rate of the API (2979 = 297,995%): unknown, not in a sum (said as partial)
        morpho.cleanCacheMorpho();
        byNetwork[8453] = user({ vaultV2Positions: [{ vault: { ...VAULT.vault, netApyExcludingRewards: 2979.95, netApy: 2979.95 }, assets: VAULT.state.assets, assetsUsd: VAULT.state.assetsUsd }] });
        const broken = (await readRegistration({ protocol: 'morpho', wallet: WALLET })).status;
        assert.deepEqual([broken.parts[0].supplied[0].apy, broken.yieldUsd, broken.interestUsd], [null, null, null]);
    });

    test('sem dívida: Health Rate ∞, sem LTV nem preço de liquidação', async () => {
        byNetwork[8453].marketPositions = [{
            ...MARKET_BTC,
            healthFactor: null,
            state: { ...MARKET_BTC.state, borrowAssets: 0, borrowAssetsUsd: 0 }
        }];
        const [r] = await bot.reply('/defi morpho');
        assert.match(r, /💰 \*Posição líquida\*\n`\$16,407,882\.93`\n\n❤️ \*Health Rate\*\n`∞`/);
        assert.doesNotMatch(r, /BORROWED|LTV atual|liquidação/);
        assert.match(r, /LLTV: `86\.00%`/);
    });

    test('só fornecido num mercado (sem colateral nem dívida): sem Health Rate nem risco', async () => {
        byNetwork[8453].marketPositions = [{
            ...MARKET_BTC,
            healthFactor: null,
            state: { collateral: 0, collateralUsd: 0, borrowAssets: 0, borrowAssetsUsd: 0, supplyAssets: 1000000, supplyAssetsUsd: 0.99 }
        }];
        const [r] = await bot.reply('/defi morpho');
        assert.match(r, /💰 \*Posição líquida\*\n`\$0\.99`\n\n━+\n\n📥 \*SUPPLIED \/ COLLATERAL\*\n\n💵 \*USDC\*\nQuantidade: `1\.00 USDC`/);
        assert.doesNotMatch(r, /Health Rate|RISCO|BORROWED/);

        // Debt with no collateral: without dividing by zero
        assert.deepEqual(morpho.marketRisk({ collateral: 0n, borrowed: 5n, price: 10n ** 36n, lltv: 10n ** 17n }),
            { hf: null, ltv: null, liquidationPriceRaw: null });
    });

    test('várias posições (mercado e vault, duas redes): totais e o Health Rate de cada uma', async () => {
        await bot.setSetting('defi.morpho.chains', '8453 1');
        const ETH = { id: 1, network: 'Ethereum' };
        byNetwork[8453].vaultV2Positions = [{ vault: VAULT.vault, assets: VAULT.state.assets, assetsUsd: VAULT.state.assetsUsd }];
        byNetwork[1] = user({
            marketPositions: [{
                healthFactor: 1.4787878787878788,
                market: {
                    marketId: '0xeth', lltv: '915000000000000000', chain: ETH,
                    collateralAsset: asset('wstETH', 18, 4000, ETH), loanAsset: asset('WETH', 18, 3300, ETH),
                    state: { price: '1212121212121212121212121212121212121', utilization: 0.5 }
                },
                state: {
                    collateral: '2000000000000000000', collateralUsd: 8000,
                    borrowAssets: '1500000000000000000', borrowAssetsUsd: 4950,
                    supplyAssets: 0, supplyAssetsUsd: 0
                }
            }]
        });

        const [r] = await bot.reply('/defi morpho');
        // Fornecido: 16,407,882.93 + 2,499.97 + 8,000; borrowed: 5,171,721.19 + 4,950
        assert.match(r, /💰 \*Total líquido\*\n`\$11,241,711\.71`\n\n📥 \*Total supplied\/collateral\*\n`\$16,418,382\.90`\n\n📤 \*Total borrowed\*\n`\$5,176,671\.19`/);
        assert.match(r, /\*POSIÇÃO 1\* · cbBTC\/USDC · Base[\s\S]*Health Rate: `2\.73`/);
        assert.match(r, /\*POSIÇÃO 2\* · Vault Steakhouse USDC · Base\n\n📥 \*SUPPLIED\*\n\n💵 \*USDC\* _\(vault Steakhouse USDC\)_\nQuantidade: `2,500\.00 USDC`/);
        assert.match(r, /\*POSIÇÃO 3\* · wstETH\/WETH · Ethereum[\s\S]*Ξ \*wstETH\*\nQuantidade: `2\.00 wstETH`[\s\S]*Health Rate: `1\.48`/);
        assert.doesNotMatch(r, /❤️/, 'com várias, o HF fica em cada posição');
        assert.match(r, /🌐 Redes: `Base, Ethereum`/);
    });

    test('token sem preço: sem valor em dólar e fora dos totais', async () => {
        const RSS = asset('RSS', 18, null);
        const EUSD = asset('eUSD', 18, null);
        byNetwork[8453].marketPositions = [{
            healthFactor: 325.9100611460455,
            market: {
                marketId: '0xrss', lltv: '770000000000000000', chain: BASE, collateralAsset: RSS, loanAsset: EUSD,
                state: { price: '50000000000000000000000000000000000000000', utilization: 0.88 }
            },
            state: {
                collateral: '9497294999999976205989826', collateralUsd: null,
                borrowAssets: '1121922582611364335090401280', borrowAssetsUsd: null,
                supplyAssets: 0, supplyAssetsUsd: null
            }
        }];

        const [r] = await bot.reply('/defi morpho');
        assert.match(r, /^🦋 \*MORPHO\* · RSS\/eUSD · Base\n\n_Sem preço em USD \(fora dos totais\): RSS, eUSD_\n\n❤️ \*Health Rate\*\n`325\.91`/);
        assert.doesNotMatch(r, /Valor:|Posição líquida/);
        assert.match(r, /Quantidade: `9,497,295\.00 RSS`/);
        assert.match(r, /Preço de liquidação: `153\.42 eUSD`/);
    });

    test('sem cadastro: o MORPHO_WALLET_ADDRESS, o setting ou o aviso de não configurado', async () => {
        delete process.env.MORPHO_WALLET_ADDRESS;
        assert.deepEqual(await bot.reply('/defi morpho'), [
            '❌ Endereço da carteira Morpho não configurado.\n\n' +
            'Configure MORPHO_WALLET_ADDRESS no arquivo .env (ou /set defi.morpho.wallet <0x...>), ou cadastre a carteira: /defi morpho -w <0x...>']);

        await bot.setSetting('defi.morpho.wallet', OTHER);
        await bot.reply('/defi morpho');
        assert.equal(network.calls.at(-1).cfg.body.variables.wallet, OTHER);

        process.env.MORPHO_WALLET_ADDRESS = WALLET;   // the .env has priority
        await bot.reply('/defi morpho');
        assert.equal(network.calls.at(-1).cfg.body.variables.wallet, WALLET);
        await assert.rejects(bot.setSetting('defi.morpho.wallet', 'xyz'), /0x e 40 caracteres/);
    });

    test('-wallet cadastra: /defi e /defi morpho mostram, -l e -rm valem, o -alert não', async () => {
        delete process.env.MORPHO_WALLET_ADDRESS;
        assert.equal((await bot.reply(`/defi morpho -w ${WALLET}`))[0],
            '✅ *Carteira do Morpho cadastrada:* 0x74…97C4\n📍 1 posição aberta.\n💡 _Veja com /defi morpho_');
        assert.match((await bot.reply(`/defi morpho -w ${WALLET}`))[0], /ℹ️ 0x74…97C4 já está cadastrada no Morpho/);
        assert.match((await bot.reply('/defi morpho -w 0x123'))[0], /❌ -wallet: "0x123" não é uma carteira EVM/);
        assert.match((await bot.reply(`/defi morpho -address ${WALLET}`))[0], /❌ No Morpho, a carteira vai no -wallet/);
        assert.match((await bot.reply(`/defi morpho -w ${OTHER} -a`))[0], /❌ O alerta do \/defi é de faixa, só da Orca e do Project X: o Morpho não tem/);

        assert.match((await bot.reply('/defi morpho'))[0], /^🦋 \*MORPHO\* · cbBTC\/USDC · Base[\s\S]*👛 Carteira: `0x74…97c4`/);
        assert.match((await bot.reply('/defi'))[0], /^🦋 \*MORPHO\*/);
        assert.match((await bot.reply('/defi morpho', { chat: OWNER.jid }))[0], new RegExp(`👛 Carteira: \`${WALLET.toLowerCase()}\``));

        assert.match((await bot.reply('/defi -l'))[0], /1\. Morpho · carteira 0x74…97c4 _/);
        assert.match((await bot.reply('/defi -a 1'))[0], /❌ O alerta do \/defi é de faixa, só da Orca e do Project X: a nº 1 é do Morpho/);
        assert.match((await bot.reply('/defi -a all'))[0], /🌊 Nenhuma posição da Orca ou do Project X cadastrada/);
        assert.equal((await bot.reply('/defi -rm 1'))[0], '🗑️ Removido: Morpho · carteira 0x74…97c4');

        // With -name, the name goes in the footer
        await bot.reply(`/defi morpho -w ${WALLET} -n Carteira Empre`);
        assert.match((await bot.reply('/defi morpho'))[0], /👛 Carteira: Carteira Empre · `0x74…97c4`/);
        await bot.reply('/defi -rm 1');

        // The same wallet in Morpho and Project X: two registrations
        await bot.dbRun("INSERT INTO defi_positions (protocol, wallet, created_at) VALUES ('prjx', ?, 0)", [WALLET.toLowerCase()]);
        assert.match((await bot.reply(`/defi morpho -w ${WALLET}`))[0], /✅ \*Carteira do Morpho cadastrada/);
    });

    test('cadastrada com a API fora do ar: não cadastra; depois, o /defi avisa', async () => {
        network.clear();
        replyApi(errorHttp(503));
        assert.equal((await bot.reply(`/defi morpho -w ${WALLET}`, { expectedError: true }))[0],
            '⚠️ Não consegui ler a carteira agora: A API do Morpho está fora do ar.\n💡 _Tente de novo em alguns instantes._');
        assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM defi_positions')).n, 0);

        await bot.dbRun("INSERT INTO defi_positions (protocol, wallet, created_at) VALUES ('morpho', ?, 0)", [WALLET.toLowerCase()]);
        assert.deepEqual(await bot.reply('/defi', { expectedError: true }),
            ['⚠️ Não consegui ler Morpho · carteira 0x74…97c4 agora: A API do Morpho está fora do ar.\n💡 _Tente de novo em alguns instantes._']);
    });

    test('nenhuma posição aberta (as zeradas não contam)', async () => {
        byNetwork[8453] = user({ vaultPositions: [{ ...VAULT, state: { assets: 0, assetsUsd: 0 } }] });
        assert.deepEqual(await bot.reply('/defi morpho'),
            ['🦋 *MORPHO*\n\nNenhuma posição aberta na carteira `0x74…97C4` (chain 8453).']);
    });

    test('erros: fora do ar, timeout, rate limit, rede não suportada e resposta inesperada', async () => {
        const error = async (reply) => {
            morpho.cleanCacheMorpho();
            network.clear();
            replyApi(reply);
            const [r] = await bot.reply('/defi morpho', { expectedError: true });
            assert.match(r, /^❌ \*Erro ao consultar Morpho\*\n\n.*\n\nTente novamente em alguns instantes\.$/);
            return r.split('\n')[2];
        };

        assert.equal(await error(errorHttp(503)), 'A API do Morpho está fora do ar.');
        assert.equal(await error(errorHttp(429)), 'Muitas consultas seguidas: a API do Morpho pediu um tempo.');
        assert.equal(await error(Object.assign(new Error('timeout of 15000ms exceeded'), { code: 'ECONNABORTED' })),
            'A API do Morpho não respondeu em 15 segundos.');
        assert.equal(await error(new Error('getaddrinfo ENOTFOUND api.morpho.org')), 'Não consegui falar com a API do Morpho.');
        assert.equal(await error(errorHttp(400, 'HTTP 400', { data: { errors: [{ message: 'unsupported chainId "5"' }] } })),
            'Rede não suportada pelo Morpho (5): confira o setting defi.morpho.chains.');
        assert.equal(await error({ errors: [{ message: 'Internal error' }], data: null }), 'A API do Morpho recusou a consulta.');
        assert.equal(await error({ data: null }), 'A API do Morpho mandou uma resposta inesperada.');
        assert.equal(await error(''), 'A API do Morpho mandou uma resposta inesperada.');
        assert.equal(await error({ data: { c8453: user({ marketPositions: [{ market: MARKET_BTC.market }] }) } }),
            'A API do Morpho mandou uma posição incompleta.');
        assert.equal(await error({ data: { c8453: user({ marketPositions: [{ ...MARKET_BTC, state: { ...MARKET_BTC.state, collateral: 1.5 } }] }) } }),
            'A API do Morpho mandou números que não consegui ler.');

        // The technical detail stays in the log, not on WhatsApp
        assert.ok(bot.logs.some(l => l.includes('[MORPHO] API error: HTTP 503')));
    });

    test('-mask: valores e quantidades com *; HF, LTV e preços continuam', async () => {
        const [r] = await bot.reply('/defi morpho -mask');
        assert.match(r, /👛 Carteira: `\*\*\*\*…\*\*\*\*`/);
        assert.match(r, /💰 \*Posição líquida\*\n`\$\*\*,\*\*\*,\*\*\*\.\*\*`\n\n❤️ \*Health Rate\*\n`2\.73`/);
        assert.match(r, /Quantidade: `\*\*\*\.\*\*\*\*\*\*\*\* cbBTC`\nValor: `\$\*\*,\*\*\*,\*\*\*\.\*\*`/);
        assert.match(r, /LTV atual: `31\.52%`\nLLTV: `86\.00%`\nPreço cbBTC \(oráculo\): `84,909\.56 USDC`/);
    });

    test('cache de 30 s: a mesma carteira não consulta a API de novo', async () => {
        await bot.reply('/defi morpho');
        await bot.reply('/defi morpho');
        assert.equal(network.calls.length, 1);

        // The registration (in lowercase) is the same wallet; another query
        await bot.reply(`/defi morpho -w ${WALLET}`);
        assert.equal(network.calls.length, 1);
        await bot.reply(`/defi morpho -w ${OTHER}`);
        assert.equal(network.calls.length, 2, 'outra carteira consulta');
    });
});

/*
 * Aave V3: the simulated blockchain. The RPC receives the Multicall3 aggregate3 from
 * truth (encoded by the bot), each call goes to the fake contract, and the
 * reply comes encoded like the contract's. The numbers are round so
 * the math fitting in your head: WETH at $2,500, cbBTC at $100,000 and USDC at $1.
 */
describe('/defi aave', () => {
    const aave = bot.src('defi/aave');
    const { errorHttp } = bot;
    const WALLET = '0x1234567890abcdef1234567890abcdef12345678';
    const OTHER = '0x1111111111111111111111111111111111111234';
    const SEL = aave.SEL;

    const w = (n) => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0');
    const a = (e) => e.slice(2).toLowerCase().padStart(64, '0');
    const without0X = (h) => h.replace(/^0x/, '');
    const bytesAbi = (hex) => w(hex.length / 2) + hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
    const textAbi = (t) => w(32) + bytesAbi(Buffer.from(t).toString('hex'));
    const MAX = (1n << 256n) - 1n;
    const E = (n, places) => BigInt(Math.round(n * 1e6)) * 10n ** BigInt(places) / 1000000n;

    const end = (c) => `0x${c.repeat(40)}`;
    const TOKENS = {
        WETH: { address: end('e'), decimals: 18, price: 2500 },
        cbBTC: { address: end('b'), decimals: 8, price: 100000 },
        USDC: { address: end('c'), decimals: 6, price: 1 }
    };
    const NETWORKS = {
        1: { url: 'ethereum-rpc.publicnode.com', provider: '0x2f39d218133afab8f2b819b1066c7e434ad94e9e', pool: end('1'), oracle: end('2'), data: end('3') },
        8453: { url: 'mainnet.base.org', provider: '0xe20fcbdbffc4dd138ce8b2e6fbb6cb49777ad64d', pool: end('4'), oracle: end('5'), data: end('6') }
    };

    let chain;
    const newChain = () => ({
        // Ethereum: WETH and cbBTC as collateral, USDC borrowed; HF 1.62
        1: {
            emode: 0,
            account: { collateral: 600000, debt: 300000, available: 162000, lt: 8100, ltv: 7700, hf: 1.62 },
            balances: {
                WETH: { provided: 200, collateral: true },
                cbBTC: { provided: 1, collateral: true },
                USDC: { variable: 300000 }
            },
            cap: {}
        },
        // Base: only supplied USDC, not as collateral, and no debt
        8453: {
            emode: 0,
            account: { collateral: 0, debt: 0, available: 0, lt: 0, ltv: 0, hf: null },
            balances: { USDC: { provided: 1000, collateral: false } },
            cap: {}
        }
    });

    // Each call: (contract, calldata) → return in hex (without 0x), or null (failure)
    function contract(id, to, data) {
        const r = NETWORKS[id];
        const c = chain[id];
        const sel = data.slice(0, 10);
        const arg = (i) => data.slice(10 + i * 64, 10 + (i + 1) * 64);
        const token = (addressArg) => Object.entries(TOKENS).find(([, t]) => a(t.address) === addressArg);

        if (to === r.provider) return { [SEL.getPool]: a(r.pool), [SEL.getPriceOracle]: a(r.oracle), [SEL.getPoolDataProvider]: a(r.data) }[sel] ?? null;
        if (to === r.pool && sel === SEL.getUserAccountData) {
            const k = c.account;
            return w(E(k.collateral, 8)) + w(E(k.debt, 8)) + w(E(k.available, 8)) + w(k.lt) + w(k.ltv) + w(k.hf === null ? MAX : E(k.hf, 18));
        }
        if (to === r.pool && sel === SEL.getUserEMode) return w(c.emode);
        if (to === r.pool && sel === SEL.getEModeCategoryLabel) return textAbi('ETH correlated');
        if (to === r.oracle && sel === SEL.BASE_CURRENCY_UNIT) return w(10n ** 8n);
        if (to === r.oracle && sel === SEL.getAssetsPrices) {
            const n = Number(BigInt(`0x${arg(1)}`));
            const prices = Array.from({ length: n }, (_, i) => token(arg(2 + i))[1].price);
            return w(32) + w(n) + prices.map(p => w(E(p, 8))).join('');
        }
        if (to === r.data && sel === SEL.getAllReservesTokens) {
            const list = Object.entries(TOKENS);
            const tuples = list.map(([s, t]) => w(64) + a(t.address) + textAbi(s).slice(64));
            let offset = list.length * 32;
            const offsets = tuples.map(t => { const o = offset; offset += t.length / 2; return w(o); });
            return w(32) + w(list.length) + offsets.join('') + tuples.join('');
        }
        if (to === r.data) {
            const [symbol, t] = token(arg(0));
            const s = c.balances[symbol] ?? {};
            if (sel === SEL.getUserReserveData) {
                return w(E(s.provided ?? 0, t.decimals)) + w(E(s.stable ?? 0, t.decimals)) + w(E(s.variable ?? 0, t.decimals)) +
                    w(0) + w(0) + w(s.stable ? 6n * 10n ** 25n : 0) + w(0) + w(0) + w(s.collateral ? 1 : 0);
            }
            if (sel === SEL.getReserveConfigurationData) return w(t.decimals) + w(7500) + w(8000) + w(10500) + w(1000) + w(1) + w(1) + w(0) + w(1) + w(0);
            // liquidityRate 3% and variableBorrowRate 5% (APR in ray)
            if (sel === SEL.getReserveData) return w(0).repeat(5) + w(3n * 10n ** 25n) + w(5n * 10n ** 25n) + w(0).repeat(5);
            if (sel === SEL.getDebtCeiling) return w(c.cap[symbol] ?? 0);
        }
        return null;
    }

    // The RPC: only Multicall3's aggregate3 (the bot does not do a direct eth_call on the contracts)
    function simulateRpc(id) {
        network.responder('post', NETWORKS[id].url, (url, cfg) => {
            const { to, data } = cfg.body.params[0];
            assert.equal(to.toLowerCase(), '0xca11bde05977b3631167028862be2a173976ca11');
            const h = without0X(data).slice(8);
            const word = (pos) => BigInt(`0x${h.slice(pos, pos + 64)}`);
            const start = Number(word(0)) * 2;
            const n = Number(word(start));
            const base = start + 64;
            const calls = Array.from({ length: n }, (_, i) => {
                const el = base + Number(word(base + i * 64)) * 2;
                const target = `0x${h.slice(el + 24, el + 64)}`;
                const data = el + Number(word(el + 128)) * 2;
                return { to: target, data: `0x${h.slice(data + 64, data + 64 + Number(word(data)) * 2)}` };
            });

            const results = calls.map(c => contract(id, c.to, c.data));
            const elements = results.map(r => w(r === null ? 0 : 1) + w(64) + bytesAbi(r ?? ''));
            let offset = n * 32;
            const offsets = elements.map(e => { const o = offset; offset += e.length / 2; return w(o); });
            return { jsonrpc: '2.0', id: 1, result: `0x${w(32)}${w(n)}${offsets.join('')}${elements.join('')}` };
        });
    }

    beforeEach(() => {
        aave.cleanCacheAave();
        process.env.AAVE_WALLET_ADDRESS = WALLET;   // without a registration, the .env one applies
        chain = newChain();
        simulateRpc(1);
        simulateRpc(8453);
    });

    test('contas: APY composto por segundo, Health Factor ∞ (uint256 máximo) e os ativos do mercado', () => {
        assert.ok(Math.abs(aave.apy(5n * 10n ** 25n) - (Math.exp(0.05) - 1)) < 1e-6);
        assert.equal(aave.healthFactor(MAX, 1n), Infinity);
        assert.equal(aave.healthFactor(5n * 10n ** 17n, 0n), Infinity, 'sem dívida');
        assert.equal(aave.healthFactor(1620000000000000000n, 1n), 1.62);
        assert.deepEqual(aave.decodeReserves(contract(1, NETWORKS[1].data, SEL.getAllReservesTokens)).map(t => t.symbol), ['WETH', 'cbBTC', 'USDC']);
    });

    test('duas redes: o total global e cada rede com o seu Health Factor', async () => {
        const [r] = await bot.reply('/defi aave');
        const SEP = '\n\n━━━━━━━━━━━━━━\n\n';
        const [global, eth, base, footer] = r.split(SEP);

        assert.equal(global, '🟣 *AAVE V3*\n\n💰 *TOTAL GLOBAL*\nNet: `$301,000.00`');
        assert.equal(eth, '🌐 *Ethereum*\n\nNet: `$300,000.00`\nHealth Factor: `1.62`\n' +
            'Preço WETH (oráculo): `$2,500.00`\nPreço cbBTC (oráculo): `$100,000.00`\n' +
            'Preço de liquidação (WETH): `$1,543.21`\nPreço de liquidação (cbBTC): `$61,728.40`\n' +
            '⚠️ _Vários colaterais: cada preço de liquidação vale para todos caindo juntos (38.27%); as stablecoins e o ativo da dívida ficam._\n\n📥 *SUPPLIED*\n\n' +
            'Ξ *WETH*\n`200.00 WETH`\n`$500,000.00`\n\n₿ *cbBTC*\n`1.00 cbBTC`\n`$100,000.00`\n\n' +
            '📤 *BORROWED*\n\n💵 *USDC*\n`300,000.00 USDC`\n`$300,000.00`');
        assert.equal(base, '🌐 *Base*\n\nNet: `$1,000.00`\nHealth Factor: `∞`\n\n📥 *SUPPLIED*\n\n💵 *USDC*\n`1,000.00 USDC`\n`$1,000.00`');
        assert.match(footer, /^👛 Carteira: `0x12…5678`\n🌐 Redes: `Ethereum, Base`\n🕐 Atualizado: `\d\d:\d\d:\d\d`$/);
        assert.ok(bot.logs.some(l => l.includes('[AAVE] Querying wallet 0x1234...5678')));
        assert.ok(bot.logs.some(l => l.includes('[AAVE] Ethereum: Health Factor 1.62')));
    });

    test('-full numa rede: risco, APY, colateral, modo da dívida, eMode e isolation mode', async () => {
        await bot.setSetting('defi.aave.chains', '1');
        const [r] = await bot.reply('/defi aave -full');
        assert.match(r, /^🟣 \*AAVE V3 — FULL\* · Ethereum\n\n💰 Net Position: `\$300,000\.00`\n📥 Supplied: `\$600,000\.00`\n📤 Borrowed: `\$300,000\.00`\n\n❤️ Health Factor: `1\.62`/);
        assert.match(r, /📊 \*Risco\*\nLTV atual: `50\.00%`\nLTV máximo: `77\.00%`\nLiquidation Threshold: `81\.00%`\nAvailable Borrows: `\$162,000\.00`\nCollateral \(risco\): `\$600,000\.00`/);
        assert.match(r, /Preço de liquidação \(WETH\): `\$1,543\.21`\nPreço de liquidação \(cbBTC\): `\$61,728\.40`\n⚠️ _Vários colaterais: cada preço de liquidação vale para todos caindo juntos \(38\.27%\); as stablecoins e o ativo da dívida ficam\._/);
        assert.match(r, /\*WETH\*\nAmount: `200\.00`\nValue: `\$500,000\.00`\nCollateral: `Yes`\nSupply APY: `3\.05%`/);
        assert.match(r, /📤 \*DEBT\*\n\n\*USDC\*\nAmount: `300,000\.00`\nValue: `\$300,000\.00`\nBorrow APY: `5\.13%`\nRate Mode: `Variable`/);
        assert.match(r, /⚙️ \*CONFIGURAÇÃO\*\n\neMode: `Disabled`\nIsolation Mode: `No`/);
    });

    test('um colateral só: preço de liquidação (preço / HF); eMode e isolation mode ativos; dívida estável', async () => {
        await bot.setSetting('defi.aave.chains', '1');
        Object.assign(chain[1], {
            emode: 1,
            account: { collateral: 100000, debt: 50000, available: 20000, lt: 7500, ltv: 7000, hf: 1.5 },
            balances: { cbBTC: { provided: 1, collateral: true }, USDC: { variable: 40000, stable: 10000 } },
            cap: { cbBTC: 1000000 }   // 2 places: $10,000.00
        });
        const [r] = await bot.reply('/defi aave -f');
        assert.match(r, /Preço de liquidação \(cbBTC\): `\$66,666\.67`/);
        assert.doesNotMatch(r, /não é determinístico/);
        // Without -full too, after the Health Factor (as in Morpho)
        const [short] = await bot.reply('/defi aave');
        assert.match(short, /❤️ \*Health Factor\*\n`1\.50`\nPreço cbBTC \(oráculo\): `\$100,000\.00`\nPreço de liquidação \(cbBTC\): `\$66,666\.67`/);
        // To repay: the variable and the stable debt of the same token together
        const { status } = await bot.src('commands/defi').readRegistration({ protocol: 'aave', wallet: WALLET });
        const o = status.parts[0].owed[0];
        assert.deepEqual([o.symbol, o.qty, o.usd], ['USDC', 50000, 50000]);
        // its APY: the variable and the stable weighted by the amount (between the two), and what it costs by year
        const rates = [...r.matchAll(/Borrow APY: `([\d.]+)%`/g)].map(m => Number(m[1]) / 100);
        assert.equal(rates.length, 2);
        assert.ok(o.apy > Math.min(...rates) - 1e-4 && o.apy < Math.max(...rates) + 1e-4, `${o.apy} ${rates}`);
        assert.ok(Math.abs(status.parts[0].costUsd - 50000 * o.apy) < 1e-6);
        assert.ok(Math.abs(status.costUsd - status.parts[0].costUsd) < 1e-6);
        assert.match(r, /Rate Mode: `Variable`[\s\S]*Amount: `10,000\.00`[\s\S]*Borrow APY: `6\.18%`\nRate Mode: `Stable`/);
        assert.match(r, /eMode: `Enabled \(ETH correlated\)`\nIsolation Mode: `Yes \(cbBTC, debt ceiling \$10,000\.00\)`/);
    });

    test('uma stablecoin no colateral não cai com o mercado: a liquidação vem só da queda do que se move', async () => {
        await bot.setSetting('defi.aave.chains', '1');
        const { readRegistration } = bot.src('commands/defi');
        // 1 cbBTC ($100k) and 100k USDC as collateral (LT 80%), 90k USDC borrowed: HF = 160k / 90k
        Object.assign(chain[1], {
            account: { collateral: 200000, debt: 90000, available: 0, lt: 8000, ltv: 7500, hf: 160000 / 90000 },
            balances: { cbBTC: { provided: 1, collateral: true }, USDC: { provided: 100000, collateral: true, variable: 90000 } },
            cap: {}
        });
        let { status } = await readRegistration({ protocol: 'aave', wallet: WALLET });
        // at $12,500: 12,500 × 0.8 + 100,000 × 0.8 = 90,000, the debt (HF 1); price / HF would say $56,250
        // (the HF goes to the contract in 18 decimals: a few cents of rounding)
        const [btc, usdc] = status.parts[0].prices;
        assert.ok(btc.symbol === 'cbBTC' && Math.abs(btc.liquidation - 12500) < 0.5, `cbBTC liquidation ${btc.liquidation}`);
        assert.deepEqual([usdc.symbol, usdc.liquidation], ['USDC', null], 'a stablecoin: the oracle, no liquidation price');
        assert.equal(status.parts[0].jointDrop, null, 'one collateral that moves: no joint fall');

        // 60k borrowed: the USDC alone (80k at 80%) covers it, the cbBTC can go to zero
        aave.cleanCacheAave();
        Object.assign(chain[1], { account: { collateral: 200000, debt: 60000, available: 0, lt: 8000, ltv: 7500, hf: 160000 / 60000 }, balances: { cbBTC: { provided: 1, collateral: true }, USDC: { provided: 100000, collateral: true, variable: 60000 } } });
        ({ status } = await readRegistration({ protocol: 'aave', wallet: WALLET }));
        assert.deepEqual(status.parts[0].prices.map(o => [o.symbol, o.liquidation]), [['cbBTC', null], ['USDC', null]]);
    });

    test('fornecido sem ser colateral: entra no total, sai do risco; sem dívida, HF ∞ e sem LTV atual', async () => {
        await bot.setSetting('defi.aave.chains', '8453');
        const [r] = await bot.reply('/defi aave -full');
        assert.match(r, /📥 Supplied: `\$1,000\.00`\n📤 Borrowed: `\$0\.00`\n\n❤️ Health Factor: `∞`/);
        assert.match(r, /Collateral: `No`/);
        assert.doesNotMatch(r, /LTV atual|Preço de liquidação|DEBT/);
    });

    test('poeira (menos de $0.01) não aparece; carteira sem nada: nenhuma posição aberta', async () => {
        await bot.setSetting('defi.aave.chains', '8453');
        chain[8453].balances.WETH = { provided: 0.000000000001, collateral: true };
        assert.doesNotMatch((await bot.reply('/defi aave'))[0], /WETH/);
        await bot.setSetting('defi.aave.chains', '1 8453');

        aave.cleanCacheAave();
        chain = { 1: { ...newChain()[1], balances: {} }, 8453: { ...newChain()[8453], balances: {} } };
        assert.deepEqual(await bot.reply('/defi aave'), ['🟣 *AAVE V3*\n\nNenhuma posição aberta na carteira `0x12…5678` (chain 1, 8453).']);
    });

    test('RPC: fora do ar, timeout, rate limit e contrato inexistente; uma rede que falha não derruba a outra', async () => {
        const error = async (reply) => {
            aave.cleanCacheAave();
            network.clear();
            network.responder('post', NETWORKS[1].url, reply);
            simulateRpc(8453);
            return (await bot.reply('/defi aave', { expectedError: true }))[0];
        };

        const partial = await error(new Error('connect ECONNREFUSED'));
        assert.match(partial, /^🟣 \*AAVE V3\* · Base\n/);
        assert.match(partial, /⚠️ \*Ethereum\*: Não consegui falar com o RPC da Ethereum\./);
        assert.match(await error(Object.assign(new Error('timeout of 15000ms exceeded'), { code: 'ECONNABORTED' })),
            /⚠️ \*Ethereum\*: O RPC da Ethereum não respondeu em 15 segundos\./);
        assert.match(await error(errorHttp(429)), /⚠️ \*Ethereum\*: Muitas consultas seguidas: o RPC da Ethereum pediu um tempo\./);
        assert.match(await error({ jsonrpc: '2.0', id: 1, result: '0x' }), /⚠️ \*Ethereum\*: Contrato não encontrado na rede\./);
        assert.ok(bot.logs.some(l => l.includes('[AAVE] Timeout Ethereum')));

        // Both out: the Aave error, with each network's reason
        aave.cleanCacheAave();
        network.clear();
        network.responder('post', /./, errorHttp(503));
        assert.deepEqual(await bot.reply('/defi aave', { expectedError: true }), ['❌ *Erro ao consultar Aave*\n\n' +
            'Ethereum: O RPC da Ethereum está fora do ar.\nBase: O RPC da Base está fora do ar.\n\nTente novamente em alguns instantes.']);
    });

    test('-wallet cadastra (com nome) e já mostra; sem cadastro, o .env; o -alert não vale', async () => {
        delete process.env.AAVE_WALLET_ADDRESS;
        assert.deepEqual(await bot.reply('/defi aave'), ['❌ Endereço da carteira Aave não configurado.\n\n' +
            'Configure AAVE_WALLET_ADDRESS no arquivo .env (ou /set defi.aave.wallet <0x...>), ou cadastre a carteira: /defi aave -w <0x...>']);

        const r = await bot.reply(`/defi aave -w ${WALLET} -n CarteiraX -full`);
        assert.equal(r[0], '✅ *Carteira do Aave cadastrada:* CarteiraX (0x12…5678)\n📍 4 posições abertas.\n💡 _Veja com /defi aave_');
        assert.match(r[1], /^🟣 \*AAVE V3 — FULL\*[\s\S]*👛 Carteira: CarteiraX · `0x12…5678`/);

        assert.match((await bot.reply('/defi'))[0], /^🟣 \*AAVE V3\*\n\n💰 \*TOTAL GLOBAL\*/);
        assert.match((await bot.reply('/defi -l'))[0], /1\. Aave · CarteiraX \(0x12…5678\)/);
        assert.match((await bot.reply('/defi -a 1'))[0], /a nº 1 é do Aave/);
        assert.match((await bot.reply(`/defi aave -w ${OTHER} -a`))[0], /o Aave não tem/);
        await assert.rejects(bot.setSetting('defi.aave.chains', '137'), /rede sem Aave V3 no bot/);
    });

    test('-mask: os valores da carteira com *; HF, LTV e APY continuam', async () => {
        await bot.setSetting('defi.aave.chains', '1');
        const [r] = await bot.reply('/defi aave -full -m');
        assert.match(r, /👛 Carteira: `\*\*\*\*…\*\*\*\*`/);
        assert.match(r, /💰 Net Position: `\$\*\*\*,\*\*\*\.\*\*`\n📥 Supplied: `\$\*\*\*,\*\*\*\.\*\*`/);
        assert.match(r, /❤️ Health Factor: `1\.62`[\s\S]*LTV atual: `50\.00%`[\s\S]*Available Borrows: `\$\*\*\*,\*\*\*\.\*\*`/);
        assert.match(r, /\*WETH\*\nAmount: `\*\*\*\.\*\*`\nValue: `\$\*\*\*,\*\*\*\.\*\*`\nCollateral: `Yes`\nSupply APY: `3\.05%`/);
    });

    test('cache de 30 s por carteira e rede', async () => {
        await bot.reply('/defi aave');
        const calls = network.calls.length;
        await bot.reply('/defi aave -full');
        assert.equal(network.calls.length, calls);
    });

    test('-hf: below the value it notifies once, again when the HF comes back above it (with the margin); the status is kept', async () => {
        await bot.reply(`/defi aave -wallet ${WALLET}`);
        assert.match((await bot.reply('/defi -hf 1 1.8'))[0], /aviso quando o health factor ficar abaixo de 1\.8/);
        assert.match((await bot.reply('/defi -hf 1 0.5'))[0], /Uso: \/defi -hf/);

        const sentTo = () => bot.client.sent.map(e => bot.text(e.content, e.options));
        let before = bot.client.sent.length;
        await checkAlertsDefi({ force: true });
        assert.match(sentTo().slice(before).join('\n'), /health factor de .* está em 1\.62, abaixo de 1\.8/);
        const status = JSON.parse((await bot.dbGet('SELECT last_status FROM defi_positions')).last_status);
        assert.deepEqual([status.kind, status.hf, status.netUsd, status.suppliedUsd, status.borrowedUsd], ['lending', 1.62, 301000, 601000, 300000]);
        assert.deepEqual(status.parts.map(x => [x.name, x.hf, x.ltv, x.prices.map(o => [o.symbol, o.price, o.liquidation, o.unit])]),
            [['Ethereum', 1.62, 0.5, [['WETH', 2500, 2500 / 1.62, 'USD'], ['cbBTC', 100000, 100000 / 1.62, 'USD']]], ['Base', null, null, []]]);
        assert.equal(status.parts[0].jointDrop.toFixed(4), '0.3827');
        assert.deepEqual(status.parts.map(x => x.owed.map(o => [o.symbol, o.qty, o.usd])), [[['USDC', 300000, 300000]], []]);
        // the interest of the day is kept with the value (by year)
        const day = await bot.dbGet('SELECT yield_usd, cost_usd FROM defi_daily');
        assert.ok(day.cost_usd > 0 && Math.abs(day.cost_usd - status.costUsd) < 1e-6);

        // the same HF: no second notice; 1.82 (inside the margin): still nothing; 1.9: it came back
        aave.cleanCacheAave();
        before = bot.client.sent.length;
        await checkAlertsDefi({ force: true });
        chain[1].account.hf = 1.82;
        aave.cleanCacheAave();
        await checkAlertsDefi({ force: true });
        assert.equal(bot.client.sent.length, before);
        chain[1].account.hf = 1.9;
        aave.cleanCacheAave();
        await checkAlertsDefi({ force: true });
        assert.match(sentTo().slice(before).join('\n'), /health factor de .* voltou para 1\.90 \(acima de 1\.8\)/);

        assert.match((await bot.reply('/defi -hf 1 off'))[0], /sem alerta de health factor/);
        assert.equal((await bot.dbGet('SELECT alert_hf FROM defi_positions')).alert_hf, null);
    });
});

/*
 * Orca (Whirlpools): reading a concentrated liquidity position and the
 * "Position Details" (balance, range, price, fees and rewards to collect).
 */

const crypto = require('crypto');
const axios = require('axios');

const { t } = require('../i18n');
const { base58Decode, key, addressPda, readAccounts, u128 } = require('./solana');

/*
 * Everything is read on-chain, at the same instant (position, pool and the tick arrays of the
 * range limits), and the calculations follow Orca's program:
 * - amount of each token: the position liquidity between the range prices;
 * - fees to collect: fee_owed + liquidity × (growth of the fees INSIDE the
 * range − the position's checkpoint), in Q64.64 and module 2^128, like the
 * the SDK's collectFeesQuote; rewards, the same way (collectRewardsQuote).
 * Orca's public API gives what is not on-chain: symbols, decimals,
 * dollar prices and the pool statistics.
 */
const WHIRLPOOL_PROGRAM = 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc';
const ORCA_API = 'https://api.orca.so/v2/solana';
const API_TIMEOUT_MS = 15000;

const TICKS_PER_ARRAY = 88;
const MOD128 = 1n << 128n;
const Q64 = 1n << 64n;

// Anchor discriminators: sha256("account:<Name>")[0..8]
const discriminator = (name) => crypto.createHash('sha256').update(`account:${name}`).digest().subarray(0, 8);
const DISC = {
    position: discriminator('Position'),
    pool: discriminator('Whirlpool'),
    tickArray: discriminator('TickArray'),
    tickArrayDynamic: discriminator('DynamicTickArray')
};
const typeIs = (data, type) => data.subarray(0, 8).equals(DISC[type]);

/*
 * Account layouts (bytes) of the Whirlpool program
 */
function decodePosition(b) {
    return {
        whirlpool: key(b, 8),
        mint: key(b, 40),
        liquidity: u128(b, 72),
        tickInferior: b.readInt32LE(88),
        tickSuperior: b.readInt32LE(92),
        checkpointRateA: u128(b, 96),
        rateOwedA: b.readBigUInt64LE(112),
        checkpointRateB: u128(b, 120),
        rateOwedB: b.readBigUInt64LE(136),
        rewards: [0, 1, 2].map(i => ({
            checkpoint: u128(b, 144 + i * 24),
            owed: b.readBigUInt64LE(160 + i * 24)
        }))
    };
}

function decodePool(b) {
    return {
        tickSpacing: b.readUInt16LE(41),
        feeRate: b.readUInt16LE(45),            // in millionths: 1600 = 0.16%
        protocolRate: b.readUInt16LE(47),      // in tenths of a thousandth of the rate: 1300 = 13%
        liquidity: u128(b, 49),
        sqrtPrice: u128(b, 65),
        currentTick: b.readInt32LE(81),
        mintA: key(b, 101),
        rateGrowthA: u128(b, 165),
        mintB: key(b, 181),
        rateGrowthB: u128(b, 245),
        rewardUpdatedAt: Number(b.readBigUInt64LE(261)),
        rewards: [0, 1, 2].map(i => {
            const o = 269 + i * 128;
            return { mint: key(b, o), emissionsX64: u128(b, o + 96), growthX64: u128(b, o + 112) };
        })
    };
}

// A tick: what matters here are the "outside" growths (fees and rewards)
const decodeTick = (b, o) => ({
    outOfRateA: u128(b, o + 32),
    outOfRateB: u128(b, o + 48),
    outOfRewards: [u128(b, o + 64), u128(b, o + 80), u128(b, o + 96)]
});
const TICK_EMPTY = { outOfRateA: 0n, outOfRateB: 0n, outOfRewards: [0n, 0n, 0n] };

/*
 * Fixed tick array: start_tick_index (i32) and 88 ticks of 113 bytes (initialized,
 * liquidity_net, liquidity_gross, fee_growth_outside_a/b, reward_growths_outside[3]).
 * Dynamic: start_tick_index, whirlpool, bitmap (u128) and each tick with 1 byte of
 * tag (0 = empty, 1 = followed by the tick's 112 bytes).
 */
function decodeTickArray(b) {
    const ticks = [];

    if (typeIs(b, 'tickArray')) {
        for (let i = 0; i < TICKS_PER_ARRAY; i++) {
            const o = 12 + i * 113;
            ticks.push(b[o] ? decodeTick(b, o + 1) : TICK_EMPTY);
        }
    } else if (typeIs(b, 'tickArrayDynamic')) {
        let o = 60;
        for (let i = 0; i < TICKS_PER_ARRAY; i++) {
            if (b[o] === 1) {
                ticks.push(decodeTick(b, o + 1));
                o += 113;
            } else {
                ticks.push(TICK_EMPTY);
                o += 1;
            }
        }
    } else {
        throw new Error('the account is not an Orca tick array');
    }

    return { start: b.readInt32LE(8), ticks };
}

const tickArrayStart = (tick, spacing) => Math.floor(tick / (spacing * TICKS_PER_ARRAY)) * spacing * TICKS_PER_ARRAY;

const addressTickArray = (pool, start) =>
    addressPda([Buffer.from('tick_array'), base58Decode(pool), Buffer.from(String(start))], WHIRLPOOL_PROGRAM);

// The position is the PDA ["position", NFT mint]
const positionAddress = (nft) => addressPda([Buffer.from('position'), base58Decode(nft)], WHIRLPOOL_PROGRAM);

/*
 * Growth INSIDE the range = global − below(lower) − above(upper), module 2^128
 */
function growthInside(global, outsideInferior, outsideSuperior, tickCurrent, tickInferior, tickSuperior) {
    const below = tickCurrent >= tickInferior ? outsideInferior : global - outsideInferior;
    const above = tickCurrent < tickSuperior ? outsideSuperior : global - outsideSuperior;
    return (((global - below - above) % MOD128) + MOD128) % MOD128;
}

// owed + liquidity × (dentro − checkpoint) / 2^64
const aCollect = (due, inside, checkpoint, liquidity) =>
    due + (((((inside - checkpoint) % MOD128) + MOD128) % MOD128) * liquidity) / Q64;

/**
 * Amounts and values to collect from a position, in minimum units (BigInt).
 * Pure function: receives the accounts already decoded.
 */
function calculatePosition({ position, pool, tickInf, tickSup, now = Date.now() }) {
    const L = Number(position.liquidity);
    const sa = Math.pow(1.0001, position.tickInferior / 2);
    const sb = Math.pow(1.0001, position.tickSuperior / 2);
    const sc = Number(pool.sqrtPrice) / 2 ** 64;

    let qtyA = 0;
    let qtyB = 0;
    if (sc <= sa) qtyA = L * (sb - sa) / (sa * sb);
    else if (sc >= sb) qtyB = L * (sb - sa);
    else {
        qtyA = L * (sb - sc) / (sc * sb);
        qtyB = L * (sc - sa);
    }

    const args = [pool.currentTick, position.tickInferior, position.tickSuperior];
    const rateA = aCollect(position.rateOwedA,
        growthInside(pool.rateGrowthA, tickInf.outOfRateA, tickSup.outOfRateA, ...args),
        position.checkpointRateA, position.liquidity);
    const rateB = aCollect(position.rateOwedB,
        growthInside(pool.rateGrowthB, tickInf.outOfRateB, tickSup.outOfRateB, ...args),
        position.checkpointRateB, position.liquidity);

    // Rewards: the global growth moves with emissions since the pool's last update
    const elapsed = BigInt(Math.max(0, Math.floor(now / 1000) - pool.rewardUpdatedAt));
    const rewards = pool.rewards.map((r, i) => {
        if (r.mint === '11111111111111111111111111111111') return null; // slot without a reward

        const global = pool.liquidity > 0n ? r.growthX64 + (r.emissionsX64 * elapsed) / pool.liquidity : r.growthX64;
        const inside = growthInside(global, tickInf.outOfRewards[i], tickSup.outOfRewards[i], ...args);
        return { mint: r.mint, quantity: aCollect(position.rewards[i].owed, inside, position.rewards[i].checkpoint, position.liquidity) };
    }).filter(Boolean);

    return {
        qtyA, qtyB, rateA, rateB, rewards,
        inRange: sc >= sa && sc < sb,
        // Raw price (B per A, without decimals) now and of the limits
        currentPrice: sc * sc, priceLower: sa * sa, priceUpper: sb * sb
    };
}

/**
 * Reads the position on-chain and checks that it really is an Orca position (and, if
 * informados, o NFT e a pool).
 * @returns {Promise<{ position } | { error }>}
 */
async function validatePosition({ address, nft = null, pool = null }) {
    const [account] = await readAccounts([address]);

    if (!account) return { error: t('defi.err.orcaNoAccount', { addr: address }) };
    if (account.owner !== WHIRLPOOL_PROGRAM || !typeIs(account.data, 'position')) {
        return { error: t('defi.err.orcaNotPosition', { addr: address }) };
    }

    const position = decodePosition(account.data);

    if (pool && pool !== position.whirlpool) {
        return { error: t('defi.err.orcaOtherPool', { actual: position.whirlpool, pool }) };
    }
    if (nft && (nft !== position.mint || positionAddress(nft) !== address)) {
        return { error: t('defi.err.orcaOtherNft', { nft, mint: position.mint }) };
    }

    return { position };
}

const orcaApi = async (path) => (await axios.get(`${ORCA_API}/${path}`, { timeout: API_TIMEOUT_MS })).data.data;

/**
 * Everything /defi shows about a position. Two RPC reads: the
 * position with the pool (stored in the registration) and the limit tick arrays.
 */
async function positionDetails(address, addressPool, now = Date.now()) {
    const [accountPosition, accountPool] = await readAccounts([address, addressPool]);
    if (!accountPosition || !typeIs(accountPosition.data, 'position')) throw new Error(t('defi.err.orcaGone'));
    if (!accountPool || !typeIs(accountPool.data, 'pool')) throw new Error(t('defi.err.orcaPoolGone'));

    const position = decodePosition(accountPosition.data);
    const pool = decodePool(accountPool.data);

    // The tick arrays of the two range limits (they may be the same)
    const starts = [position.tickInferior, position.tickSuperior].map(t => tickArrayStart(t, pool.tickSpacing));
    const addresses = [...new Set(starts)].map(i => addressTickArray(position.whirlpool, i));
    const arrays = (await readAccounts(addresses)).map(c => (c ? decodeTickArray(c.data) : null));

    const tickDe = (tick) => {
        const arr = arrays.find(a => a && a.start === tickArrayStart(tick, pool.tickSpacing));
        return arr ? arr.ticks[(tick - arr.start) / pool.tickSpacing] : TICK_EMPTY;
    };

    const calculation = calculatePosition({ position, pool, tickInf: tickDe(position.tickInferior), tickSup: tickDe(position.tickSuperior), now });

    // Metadata and prices: Orca API
    const [infoPool, tokenA, tokenB, ...tokensReward] = await Promise.all([
        orcaApi(`pools/${position.whirlpool}`),
        orcaApi(`tokens/${pool.mintA}`),
        orcaApi(`tokens/${pool.mintB}`),
        ...calculation.rewards.map(r => orcaApi(`tokens/${r.mint}`).catch(() => null))
    ]);

    return { address, position, pool, calculation, infoPool, tokenA, tokenB, rewardTokens: tokensReward };
}

/*
 * The Orca positions of a Solana /wallet wallet: each position is an NFT (amount 1, no decimals) of the
 * wallet, in the Token or the Token-2022 program; its account (the PDA of the mint) says the pool.
 */
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
async function walletPositionsOrca(owner) {
    const { getSetting } = require('../settings');
    const mints = [];
    for (const programId of TOKEN_PROGRAMS) {
        const { data } = await axios.post(getSetting('defi.solana.rpc'), {
            jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { programId }, { encoding: 'jsonParsed' }]
        }, { timeout: API_TIMEOUT_MS });
        if (data.error) throw new Error(t('defi.err.solana', { reason: data.error.message }));
        for (const a of data.result?.value ?? []) {
            const info = a.account?.data?.parsed?.info;
            if (info?.tokenAmount?.decimals === 0 && info.tokenAmount.amount === '1') mints.push(info.mint);
        }
    }
    const found = [];
    for (let i = 0; i < mints.length; i += 100) {
        const chunk = mints.slice(i, i + 100);
        const addresses = chunk.map(positionAddress);
        (await readAccounts(addresses)).forEach((account, k) => {
            if (account?.owner === WHIRLPOOL_PROGRAM && typeIs(account.data, 'position')) {
                found.push({ address: addresses[k], nft: chunk[k], pool: decodePosition(account.data).whirlpool });
            }
        });
    }
    return found;
}

module.exports = {
    WHIRLPOOL_PROGRAM,
    walletPositionsOrca,
    calculatePosition,
    decodePool,
    decodePosition,
    decodeTickArray,
    positionDetails,
    positionAddress,
    addressTickArray,
    tickArrayStart,
    validatePosition
};

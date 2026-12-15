/*
 * Comando /defi.
 */

const { findCommand, commandUsage } = require('./base');
const { client } = require('../client');
const { chatCurrentIds } = require('../contacts');
const { dbAll, dbGet, dbReady, dbRun } = require('../db');
const { positionsAave } = require('../defi/aave');
const { isAddressAptos, normalizeAddress } = require('../defi/aptos');
const { isAddressEvm } = require('../defi/hyperevm');
const { positionsLiquidswap } = require('../defi/liquidswap');
const { positionsMorpho } = require('../defi/morpho');
const { positionDetails, validatePosition } = require('../defi/orca');
const { walletPositions } = require('../defi/prjx');
const { isAddressSolana } = require('../defi/solana');
const { describeDestinations, destinationsSaved, extractDestinations, recipientsDe, resolveDestinations } = require('../destinations');
const { language, t } = require('../i18n');
const { printError } = require('../log');
const { GetOptFromCommand } = require('../options');
const { getSetting } = require('../settings');
const { formatData, plural } = require('../util/format');
const linked = require('../defi/linked');

/*
 * /defi: registered positions from Orca (Solana), Project X (HyperEVM), the
 * Liquidswap (Aptos) and Morpho (loans, on Base and the defi.morpho.chains networks).
 * /defi                      → the "Position Details" of all of them
 * /defi orca|prjx|liquidswap|morpho  → only those of that protocol
 * /defi -l                   → lists the registrations
 *   /defi -rm <nº...|all>      → remove
 * /defi orca -address <address> [-pool <address>] [-nft <mint>]  → registers a position
 * /defi prjx|liquidswap|morpho -wallet <0x...>  → registers the wallet (the bot reads its positions)
 * /defi <protocol> -help    → the help for that protocol only
 * /defi [protocol] -fees [-alert]  → the summary of fees to collect (with each one's alert)
 * -nft and -pool are optional: if they come, the bot checks that they match the position.
 * In your private chat, addresses come in full; outside it, abbreviated (0x12…5678).
 *
 * And the out-of-range alert (the check lives in src/defi/alerts.js):
 * /defi -alert                         → lists the alerts
 * /defi -alert <no.|all> [-to <dest>]... → notifies when the position leaves the range and when
 * returns: in your private chat or in the -to (email, emails,
 * contact, group or number; repeat for several)
 * /defi -alert <no.|all> -fees <US$>   → and when the fees to collect pass the value
 *   /defi -alert -rm <nº|all>            → desliga
 */
const MAX_POSITIONS = 20;

const short = (address) => `${address.slice(0, 4)}…${address.slice(-4)}`;

// Dollar numbers in the /crypto standard (en-US)
const fmtUsd = (v) => (v > 0 && v < 0.01 ? '<$0.01' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtCompact = (v) => `$${Number(v).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 })}`;
const fmtQty = (v) => {
    if (v === 0) return '0';
    if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (Math.abs(v) >= 1) return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return v.toLocaleString('en-US', { maximumSignificantDigits: 4 });
};
const fmtPrice = (v) => v.toLocaleString('en-US', { maximumSignificantDigits: 6 });

// ▕──●───────▏: where the price is within the range
function rangeBar(current, inferior, superior) {
    const N = 10;
    if (current < inferior) return `● ▕${'─'.repeat(N)}▏`;
    if (current >= superior) return `▕${'─'.repeat(N)}▏ ●`;

    const k = Math.min(N, Math.round(((current - inferior) / (superior - inferior)) * N));
    return `▕${'─'.repeat(k)}●${'─'.repeat(N - k)}▏ ${t('defi.rangePct', { pct: Math.round(((current - inferior) / (superior - inferior)) * 100) })}`;
}

const PROTOCOLS = { aave: 'Aave', liquidswap: 'Liquidswap', morpho: 'Morpho', orca: 'Orca', prjx: 'Project X' };
// Protocol variables in the messages: {protocol}, {of} (of Orca), {in} (in Orca), {In} and {the} (the Orca)
const protocolInfo = (p) => ({
    protocol: PROTOCOLS[p],
    of: t(`defi.of.${p}`),
    in: t(`defi.in.${p}`),
    In: t(`defi.In.${p}`),
    the: t(`defi.the.${p}`)
});
// Those that register a wallet (-wallet), and not a position (-address)
const WALLET = ['aave', 'liquidswap', 'morpho', 'prjx'];
// Those that have a range (the -alert)
const WITH_RANGE = ['orca', 'prjx'];

// The registration address: the position (address, from Orca) or the wallet (wallet)
const walletAddress = (p) => p.address ?? p.wallet;

/*
 * "Orca · ime1…VPcg", "Project X · wallet 0x12…5678" or, with -name,
 * "Orca · Position TAL (ime1…VPcg)" and "Project X · Wallet Hare (0x12…5678)".
 * The end says how the address appears: abbreviated (the default) or in full (in your
 * ownerOnly).
 */
const walletWithName = (p, end) => (p.name ? `${p.name} (${end(p.wallet)})` : t('defi.walletLower', { addr: end(p.wallet) }));
const positionWithName = (p, end) => (p.name ? `${p.name} (${end(p.address)})` : end(p.address));
const describe = (p, end = short) => (WALLET.includes(p.protocol)
    ? `${PROTOCOLS[p.protocol]} · ${walletWithName(p, end)}`
    : `${PROTOCOLS[p.protocol] ?? p.protocol} · ${positionWithName(p, end)}`);

/*
 * -mask: wallet balances, amounts and values become * keeping the
 * format ($**,***.**); fees to collect and the market numbers (price,
 * range, pool, HF, LTV, APY) remain. Good for sending a screenshot without showing the
 * pocket size.
 */
const SHOW = (t) => t;
const HIDE = (t) => String(t).replace(/\d/g, '*');

// The position or wallet name (-name): up to 40 characters, on one line
const MAX_NAME = 40;

/**
 * "Position Details" text of a Project X position (from walletPositions).
 */
function positionPrjxText(x, name = null, m = SHOW) {
    const usd = (q, price, show = m) =>
        (price === null ? '' : ` (${show(fmtUsd(q * price))})`);
    const total = (a, b, show = m) =>
        (x.usd1 === null ? '' : ` ${show(fmtUsd(a * x.usd0 + b * x.usd1))}`);
    const qty = (q) => m(fmtQty(q));
    const status = x.inRange
        ? t('defi.inRange')
        : t('defi.outOfRange', { dir: t(x.price < x.inferior ? 'defi.below' : 'defi.above') });

    return `🌊 *Project X · ${x.symbol0}/${x.symbol1}* · ${t('defi.fee', { fee: (x.rate / 10000).toLocaleString('en-US', { maximumFractionDigits: 2 }) })}\n` +
        `📍 #${x.id}${name ? ` · 👛 ${name}` : ''} · ${status}\n\n` +
        `${t('defi.l.balance')}${total(x.qty0, x.qty1)}\n` +
        `   • ${qty(x.qty0)} ${x.symbol0}${usd(x.qty0, x.usd0)}\n` +
        `   • ${qty(x.qty1)} ${x.symbol1}${usd(x.qty1, x.usd1)}\n\n` +
        `${t('defi.l.range')} ${fmtPrice(x.inferior)} – ${fmtPrice(x.superior)} ${t('defi.per', { q: x.symbol1, b: x.symbol0 })}\n` +
        `${t('defi.l.price')} ${fmtPrice(x.price)} ${t('defi.per', { q: x.symbol1, b: x.symbol0 })}\n` +
        `   ${rangeBar(x.price, x.inferior, x.superior)}\n\n` +
        `${t('defi.l.fees')}${total(x.rate0, x.rate1, SHOW)}\n` +
        `   • ${fmtQty(x.rate0)} ${x.symbol0}${usd(x.rate0, x.usd0, SHOW)}\n` +
        `   • ${fmtQty(x.rate1)} ${x.symbol1}${usd(x.rate1, x.usd1, SHOW)}`;
}

/**
 * Text of a Liquidswap position (from positionsLiquidswap). In an AMM, the fees
 * enter the pool: there is no range nor fees to collect.
 */
function positionLiquidswapText(x, name = null, m = SHOW) {
    const usd = (q, price) => (price === null ? '' : ` (${m(fmtUsd(q * price))})`);
    const total = x.usdY === null ? '' : ` ${m(fmtUsd(x.qtyX * x.usdX + x.qtyY * x.usdY))}`;
    const tvl = x.usdY === null ? '' : `TVL ${fmtCompact(x.reserveX * x.usdX + x.reserveY * x.usdY)} · `;
    const slice = (x.slice * 100).toLocaleString('en-US', { maximumSignificantDigits: 3 });

    return `🌊 *Liquidswap · ${x.symbolX}/${x.symbolY}* · ${t('defi.fee', { fee: x.rate.toLocaleString('en-US', { maximumFractionDigits: 2 }) })}` +
        ` · ${x.version} ${t(x.stable ? 'defi.stable' : 'defi.uncorrelated')}\n` +
        `📍 ${name ? `👛 ${name} · ` : ''}${t('defi.poolShare', { pct: m(slice) })}\n\n` +
        `${t('defi.l.balance')}${total}\n` +
        `   • ${m(fmtQty(x.qtyX))} ${x.symbolX}${usd(x.qtyX, x.usdX)}\n` +
        `   • ${m(fmtQty(x.qtyY))} ${x.symbolY}${usd(x.qtyY, x.usdY)}\n\n` +
        `${t('defi.l.price')} ${fmtPrice(x.price)} ${t('defi.per', { q: x.symbolY, b: x.symbolX })}\n` +
        (x.price ? `   _(1 ${x.symbolY} = ${fmtPrice(1 / x.price)} ${x.symbolX})_\n\n` : '\n') +
        `${t('defi.l.pool')} ${tvl}${fmtQty(x.reserveX)} ${x.symbolX} + ${fmtQty(x.reserveY)} ${x.symbolY}\n` +
        t('defi.ammFeesNote');
}

/**
 * Reads a registration, from any protocol.
 * @returns {Promise<{ inRange: boolean|null, texts: string[], outOfRange: string[], ratesUsd: number|null }>}
 * inRange: all the positions in range (null: the wallet has none open)
 * ratesUsd: the fees to collect in dollars (null: no price, in a pair without a stablecoin)
 */
async function readRegistration(p, end = short, { full = false, m = SHOW } = {}) {
    if (p.protocol === 'aave') {
        const r = await positionsAave(p.wallet);
        const something = r.networks.length || r.failures.length;
        const hf = lowestHf(r.networks.map(x => x.hf));
        return {
            inRange: null, texts: something ? [textAave(r, end, p.name, { full, m })] : [], outOfRange: [], ratesUsd: null, hf,
            status: lendingStatus(hf, r.networks.map(partAave), r.failures.length)
        };
    }

    if (p.protocol === 'morpho') {
        const r = await positionsMorpho(p.wallet);
        const hf = lowestHf(r.positions.map(x => x.hf));
        return {
            inRange: null, texts: r.positions.length ? [textMorpho(r, end, p.name, m)] : [], outOfRange: [], ratesUsd: null, hf,
            status: lendingStatus(hf, r.positions.map(partMorpho), 0)
        };
    }

    if (p.protocol === 'liquidswap') {
        const positions = await positionsLiquidswap(p.wallet);
        return {
            inRange: null, texts: positions.map(x => positionLiquidswapText(x, p.name, m)), outOfRange: [], ratesUsd: null, hf: null,
            status: liquidityStatus(null, positions.map(partLiquidswap))
        };
    }

    if (p.protocol === 'prjx') {
        const positions = await walletPositions(p.wallet);
        const withPrice = positions.filter(x => x.usd1 !== null);
        const ratesUsd = withPrice.length ? withPrice.reduce((s, x) => s + x.rate0 * x.usd0 + x.rate1 * x.usd1, 0) : null;
        const inRange = positions.length ? positions.every(x => x.inRange) : null;
        return {
            inRange,
            texts: positions.map(x => positionPrjxText(x, p.name, m)),
            outOfRange: positions.filter(x => !x.inRange).map(x => positionPrjxText(x, p.name, m)),
            ratesUsd, hf: null,
            status: liquidityStatus(inRange, positions.map(partPrjx))
        };
    }

    const d = await positionDetails(p.address, p.pool);
    const text = positionText(d, end, p.name, m);
    const inUsd = (qty, token) => (Number(qty) / 10 ** token.decimals) * Number(token.priceUsdc ?? 0);
    const ratesUsd = inUsd(d.calculation.rateA, d.tokenA) + inUsd(d.calculation.rateB, d.tokenB);
    return {
        inRange: d.calculation.inRange,
        texts: [text],
        outOfRange: d.calculation.inRange ? [] : [text],
        ratesUsd, hf: null,
        status: liquidityStatus(d.calculation.inRange, [partOrca(d)])
    };
}

// The health factor that matters: the lowest of the positions with a debt (Infinity: no debt; null: none read)
const finite = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
// A rate (a fraction): unknown stays null (never 0%)
const rateOf = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sum = (xs) => xs.filter(x => Number.isFinite(x)).reduce((a, b) => a + b, 0);
function lowestHf(values) {
    const known = values.map(finite).filter(v => v !== null);
    return known.length ? Math.min(...known) : null;
}

/*
 * The status of a lending registration (Aave and Morpho alike, for the web's card): the totals and
 * each part (an Aave network, a Morpho market or vault) with its HF, LTV, the oracle price of the
 * collateral and the liquidation price, in US$ (`unit`; Morpho's in the loan token only without
 * its price).
 */
function lendingStatus(hf, parts, failures) {
    const suppliedUsd = sum(parts.map(x => x.suppliedUsd));
    const borrowedUsd = sum(parts.map(x => x.borrowedUsd));
    const netUsd = suppliedUsd - borrowedUsd;
    return { kind: 'lending', hf, netUsd, suppliedUsd, borrowedUsd, ...interestOf(parts.flatMap(x => x.supplied ?? []), parts.flatMap(x => x.owed ?? []), netUsd), parts, failures };
}

/*
 * The status of a liquidity registration (Orca, Project X, Liquidswap alike, for the web's card): the
 * totals and each position with the pair, in/out of the range, the price now and the limits (the
 * second token per the first), the value and the fees to collect (US$, null without a price).
 */
function liquidityStatus(inRange, parts) {
    const known = (key) => (parts.some(x => x[key] != null) ? sum(parts.map(x => x[key])) : null);
    const pair = [...new Set(parts.map(x => x.name))];
    return {
        kind: 'liquidity', inRange, positions: parts.length, outOfRange: parts.filter(x => x.inRange === false).length,
        valueUsd: known('valueUsd'), feesUsd: known('feesUsd'), pair: pair.length === 1 ? pair[0] : null, parts
    };
}

// The value in US$ of some amounts: null when one that is there (not zero) has no price (never a part of the sum)
const usdOrNull = (pairs) => {
    const held = pairs.filter(([qty]) => Number(qty) !== 0);
    return held.every(([qty, usd]) => Number.isFinite(qty) && usd != null && Number.isFinite(usd) && usd > 0)
        ? held.reduce((s, [qty, usd]) => s + qty * usd, 0) : null;
};

// An amount of a token with its value in US$ (null without a price)
const held = (symbol, qty, price) => ({ symbol, qty, usd: Number.isFinite(qty) && Number.isFinite(price) && price > 0 ? qty * price : (Number(qty) === 0 ? 0 : null) });

function partOrca(d) {
    const n = orcaNumbers(d);
    const usdA = n.usdA || null;
    const usdB = n.usdB || null;
    return {
        name: `${n.simA}/${n.simB}`, inRange: d.calculation.inRange, price: n.current, lower: n.inferior, upper: n.superior, unit: n.simB,
        amounts: [held(n.simA, n.qtyA, usdA), held(n.simB, n.qtyB, usdB)], fees: [held(n.simA, n.rateA, usdA), held(n.simB, n.rateB, usdB)],
        valueUsd: usdOrNull([[n.qtyA, usdA], [n.qtyB, usdB]]), feesUsd: usdOrNull([[n.rateA, usdA], [n.rateB, usdB]])
    };
}

function partPrjx(x) {
    return {
        name: `${x.symbol0}/${x.symbol1}`, inRange: x.inRange, price: x.price, lower: x.inferior, upper: x.superior, unit: x.symbol1,
        amounts: [held(x.symbol0, x.qty0, x.usd0), held(x.symbol1, x.qty1, x.usd1)], fees: [held(x.symbol0, x.rate0, x.usd0), held(x.symbol1, x.rate1, x.usd1)],
        valueUsd: usdOrNull([[x.qty0, x.usd0], [x.qty1, x.usd1]]), feesUsd: usdOrNull([[x.rate0, x.usd0], [x.rate1, x.usd1]])
    };
}

// An AMM (x·y = k): no range and no fees to collect (they go into the pool)
function partLiquidswap(x) {
    return {
        name: `${x.symbolX}/${x.symbolY}`, inRange: null, price: x.price, lower: null, upper: null, unit: x.symbolY,
        amounts: [held(x.symbolX, x.qtyX, x.usdX), held(x.symbolY, x.qtyY, x.usdY)],
        valueUsd: usdOrNull([[x.qtyX, x.usdX], [x.qtyY, x.usdY]]), feesUsd: null
    };
}

// What is owed, per token (to close the loan): the debt with the interest up to the read; its APY weighted by the
// amount (Aave's variable and stable of the same token together)
function owed(items) {
    const bySymbol = new Map();
    for (const d of items.filter(Boolean)) {
        const o = bySymbol.get(d.symbol) ?? { symbol: d.symbol, qty: 0, usd: 0, w: 0, apy: 0, netApy: 0 };
        o.qty = d.qty == null || o.qty == null ? null : o.qty + d.qty;
        o.usd = d.usd == null || o.usd == null ? null : o.usd + d.usd;
        const w = Number(d.qty) || 0;
        const apy = Number.isFinite(d.apy) ? d.apy : null;
        o.apy = o.apy == null || apy == null ? null : o.apy + apy * w;
        o.netApy = o.netApy == null || apy == null ? null : o.netApy + (Number.isFinite(d.netApy) ? d.netApy : apy) * w;
        o.w += w;
        bySymbol.set(d.symbol, o);
    }
    return [...bySymbol.values()].map(({ w, ...o }) => ({ ...o, apy: o.apy == null || !w ? null : o.apy / w, netApy: o.netApy == null || !w ? null : o.netApy / w }));
}

/*
 * The interest of a loan, by year at the rates of the read (they float: an estimate, not a promise):
 * yieldUsd, what what is supplied earns; costUsd, what the debt costs; netUsd, the difference.
 * supplyApy / borrowApy: weighted by the value; netApy: over the net (the equity), the real return of the position.
 * carry: the yield / the cost (above 1, the supplied pays the debt). rewardsUsd: the rewards on top (Morpho's
 * netApy), apart. With a rate unknown on a value, partial: the sums are of what is known.
 */
function interestOf(supplied, owedList, equityUsd) {
    const priced = (list) => list.filter(x => Number.isFinite(x.usd) && x.usd > 0);
    const s = priced(supplied);
    const o = priced(owedList);
    const known = (list) => list.filter(x => Number.isFinite(x.apy));
    if (!known(s).length && !known(o).length) return { yieldUsd: null, costUsd: null, interestUsd: null };
    const by = (list, key) => known(list).reduce((n, x) => n + x.usd * (Number.isFinite(x[key]) ? x[key] : x.apy), 0);
    const value = (list) => known(list).reduce((n, x) => n + x.usd, 0);
    const yieldUsd = by(s, 'apy');
    const costUsd = by(o, 'apy');
    const rewardsUsd = (by(s, 'netApy') - yieldUsd) + (costUsd - by(o, 'netApy'));
    const interestUsd = yieldUsd - costUsd;
    return {
        yieldUsd, costUsd, interestUsd,
        supplyApy: value(s) > 0 ? yieldUsd / value(s) : null,
        borrowApy: value(o) > 0 ? costUsd / value(o) : null,
        netApy: equityUsd > 0 ? interestUsd / equityUsd : null,
        carry: costUsd > 0 ? yieldUsd / costUsd : null,
        rewardsUsd: Math.abs(rewardsUsd) >= 0.01 ? rewardsUsd : 0,
        partial: known(s).length < s.length || known(o).length < o.length
    };
}

function partAave(x) {
    const debt = x.debtUsd > 0;
    const liquidation = new Map((x.liquidationPrices ?? []).map(l => [l.symbol, l.usd]));
    return withInterest({
        name: x.network, hf: finite(x.hf), netUsd: x.netUsd, suppliedUsd: x.providedUsd, borrowedUsd: x.debtUsd,
        ltv: debt ? finite(x.currentLtv) : null,
        supplied: (x.provided ?? []).map(f => ({ symbol: f.symbol, qty: f.qty, usd: f.usd, collateral: Boolean(f.collateral), apy: rateOf(f.apy), netApy: rateOf(f.apy) })),
        owed: owed(x.debts ?? []),   // variable and stable of the same token together
        prices: debt ? (x.oraclePrices ?? []).map(o => ({
            symbol: o.symbol, price: o.usd, liquidation: liquidation.get(o.symbol) ?? null, unit: 'USD'
        })) : [],
        jointDrop: x.jointDrop ?? null
    });
}

// A part with its interest (src: the supplied and the owed of the part)
function withInterest(part) {
    return { ...part, ...interestOf(part.supplied ?? [], part.owed ?? [], part.netUsd) };
}

// Morpho's oracle gives the price in the loan token: in US$ (like Aave's) with the loan token price;
// without it, in the loan token
function morphoPriceUsd(p) {
    const k = p.loanPriceUsd;
    return Number.isFinite(k) && k > 0
        ? {
            symbol: p.collateralSymbol, price: p.oraclePrice * k, liquidation: p.liquidationPrice === null ? null : p.liquidationPrice * k, unit: 'USD',
            // as the oracle gives it (the web's tooltip)
            native: { price: p.oraclePrice, liquidation: p.liquidationPrice, unit: p.loanSymbol, rate: k }
        }
        : { symbol: p.collateralSymbol, price: p.oraclePrice, liquidation: p.liquidationPrice, unit: p.loanSymbol };
}

function partMorpho(p) {
    const suppliedUsd = (p.collateral?.usd ?? 0) + (p.provided?.usd ?? 0);
    const borrowedUsd = p.borrowed?.usd ?? 0;
    const withDebt = p.type !== 'vault' && Boolean(p.borrowed);
    return withInterest({
        name: positionTitle(p), hf: withDebt ? finite(p.hf) : null, netUsd: suppliedUsd - borrowedUsd, suppliedUsd, borrowedUsd,
        ltv: withDebt ? finite(p.ltv) : null,
        supplied: [p.collateral, p.provided].filter(Boolean).map(f => ({
            symbol: f.symbol, qty: f.qty, usd: f.usd ?? null, collateral: f === p.collateral, apy: rateOf(f.apy), netApy: rateOf(f.netApy)
        })),
        owed: owed([p.borrowed]),
        prices: withDebt && p.oraclePrice !== null ? [morphoPriceUsd(p)] : []
    });
}

/*
 * An Orca position's numbers: minimum units → tokens and the price
 * raw → B per A (the Position Details and the -fees summary).
 */
function orcaNumbers(d) {
    const { calculation: c, tokenA, tokenB, infoPool } = d;
    const inA = (v) => Number(v) / 10 ** tokenA.decimals;
    const inB = (v) => Number(v) / 10 ** tokenB.decimals;
    const adjustment = 10 ** (tokenA.decimals - tokenB.decimals);
    const [current, inferior, superior] = [c.currentPrice, c.priceLower, c.priceUpper].map(p => p * adjustment);

    return {
        simA: tokenA.metadata?.symbol ?? infoPool.tokenA?.symbol ?? 'A',
        simB: tokenB.metadata?.symbol ?? infoPool.tokenB?.symbol ?? 'B',
        usdA: Number(tokenA.priceUsdc ?? 0),
        usdB: Number(tokenB.priceUsdc ?? 0),
        current,
        inferior,
        superior,
        qtyA: inA(c.qtyA),
        qtyB: inB(c.qtyB),
        rateA: inA(c.rateA),
        rateB: inB(c.rateB)
    };
}

/**
 * "Position Details" text of an Orca position.
 */
function positionText(d, end = short, name = null, m = SHOW) {
    const { calculation: c, infoPool } = d;
    const { simA, simB, usdA, usdB, current, inferior, superior, qtyA, qtyB, rateA, rateB } = orcaNumbers(d);

    const status = c.inRange
        ? t('defi.inRange')
        : t('defi.outOfRange', { dir: t(current < inferior ? 'defi.below' : 'defi.above') });

    let text = `🌊 *Orca · ${simA}/${simB}* · ${t('defi.fee', { fee: (d.pool.feeRate / 10000).toLocaleString('en-US', { maximumFractionDigits: 2 }) })}\n` +
        `📍 ${name ? `${name} (${end(d.address)})` : end(d.address)} · ${status}\n\n` +
        `${t('defi.l.balance')} ${m(fmtUsd(qtyA * usdA + qtyB * usdB))}\n` +
        `   • ${m(fmtQty(qtyA))} ${simA} (${m(fmtUsd(qtyA * usdA))})\n` +
        `   • ${m(fmtQty(qtyB))} ${simB} (${m(fmtUsd(qtyB * usdB))})\n\n` +
        `${t('defi.l.range')} ${fmtPrice(inferior)} – ${fmtPrice(superior)} ${t('defi.per', { q: simB, b: simA })}\n` +
        `${t('defi.l.price')} ${fmtPrice(current)} ${t('defi.per', { q: simB, b: simA })}\n` +
        `   ${rangeBar(current, inferior, superior)}\n` +
        `   _(1 ${simB} = ${fmtPrice(1 / current)} ${simA})_\n\n` +
        `${t('defi.l.fees')} ${fmtUsd(rateA * usdA + rateB * usdB)}\n` +
        `   • ${fmtQty(rateA)} ${simA} (${fmtUsd(rateA * usdA)})\n` +
        `   • ${fmtQty(rateB)} ${simB} (${fmtUsd(rateB * usdB)})\n`;

    // Rewards: only those with something to collect
    const rewards = c.rewards
        .map((r, i) => ({ ...r, token: d.rewardTokens[i] }))
        .filter(r => r.quantity > 0n && r.token);

    if (rewards.length) {
        text += t('defi.rewards') + '\n' + rewards.map(r => {
            const qty = Number(r.quantity) / 10 ** r.token.decimals;
            return `   • ${m(fmtQty(qty))} ${r.token.metadata?.symbol ?? short(r.mint)} (${m(fmtUsd(qty * Number(r.token.priceUsdc ?? 0)))})`;
        }).join('\n') + '\n';
    }

    /*
     * Estimate of the 24 h yield: the share of your liquidity in the liquidity
     * active pool × the fees of the last 24 h that stay with the LPs (the
     * protocol takes 'rateProtocol' of them). Only inside the range.
     */
    const s24 = infoPool.stats?.['24h'] ?? {};
    if (c.inRange && d.pool.liquidity > 0n && Number(s24.fees) > 0) {
        const slice = Number(d.position.liquidity) / Number(d.pool.liquidity);
        const ofLps = Number(s24.fees) * (1 - d.pool.protocolRate / 10000);
        text += t('defi.yield', {
            usd: m(fmtUsd(slice * ofLps)),
            pct: (slice * 100).toLocaleString('en-US', { maximumSignificantDigits: 3 })
        }) + '\n';
    }

    text += '\n' + t('defi.poolLine', {
        tvl: fmtCompact(infoPool.tvlUsdc ?? 0),
        volume: fmtCompact(s24.volume ?? 0),
        fees: fmtCompact(s24.fees ?? 0)
    });

    return text;
}

const examples = () => t('defi.examples');

// The protocol word: /defi orca, /defi prjx -wallet ..., /defi morpho, /defi liqswp (= liquidswap)
const WORDS = { aave: 'aave', liqswp: 'liquidswap', liquidswap: 'liquidswap', morpho: 'morpho', orca: 'orca', prjx: 'prjx' };
const protocolOfWord = (word) => WORDS[String(word ?? '').toLowerCase()] ?? null;

async function limitOrRepeated(msg, protocol, address, end) {
    const column = WALLET.includes(protocol) ? 'wallet' : 'address';
    if (await dbGet(`SELECT 1 AS ok FROM defi_positions WHERE protocol = ? AND lower(${column}) = lower(?)`, [protocol, address])) {
        await msg.reply(t('defi.alreadyRegistered', { addr: end(address), cmd: protocol, ...protocolInfo(protocol) }));
        return true;
    }
    // the ones the bot made from /wallet do not count
    if ((await dbGet('SELECT COUNT(*) AS n FROM defi_positions WHERE auto = 0')).n >= MAX_POSITIONS) {
        await msg.reply(t('defi.limit', { max: MAX_POSITIONS }));
        return true;
    }
    return false;
}

/*
 * prjx|morpho -wallet <0x...>: stores the wallet; the positions are read on each
 * /defi. First, checks the wallet on the RPC (or on the API): right address, but with no
 * open position, registers and warns.
 */
const READ_WALLET = {
    prjx: async (wallet) => ({ open: (await walletPositions(wallet)).length }),
    liquidswap: async (wallet) => ({ open: (await positionsLiquidswap(wallet)).length }),
    morpho: async (wallet) => {
        const r = await positionsMorpho(wallet);
        return { open: r.positions.length, text: (end, name, { m }) => textMorpho(r, end, name, m) };
    },
    aave: async (wallet) => {
        const r = await positionsAave(wallet);
        const open = r.networks.reduce((s, x) => s + x.provided.length + x.debts.length, 0);
        return { open, text: (end, name, options) => textAave(r, end, name, options) };
    }
};
const WALLET_TIP = {
    prjx: 'defi.tipHyperevm',
    liquidswap: 'defi.tipAptos',
    morpho: 'defi.tipRetry',
    aave: 'defi.tipAave'
};
const tip = (table, protocol) => (table[protocol] ? t(table[protocol]) : '');

/*
 * Each network's wallet: Aptos' (Liquidswap) has up to 64 hex digits and is
 * stored in full (0x1 = 0x000…001); the EVM ones, 40.
 */
const WALLETS = {
    aptos: {
        validate: isAddressAptos,
        normalize: normalizeAddress,
        error: (c) => t('defi.notAptos', { wallet: c }),
        example: '0x8f3c4d2a1b9e7f6a5c4b3a29180f7e6d5c4b3a2918f7e6d5c4b3a2918f7e6d5c'
    },
    evm: {
        validate: isAddressEvm,
        normalize: (c) => c.toLowerCase(),
        error: (c) => t('defi.notEvm', { wallet: c }),
        example: '0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678'
    }
};
const walletOf = (protocol) => WALLETS[protocol === 'liquidswap' ? 'aptos' : 'evm'];

/*
 * Morpho and Aave already show the position in the registration (with -full, Aave's
 * full one); Project X and Liquidswap, which tend to have several, are left for the
 * /defi prjx e o /defi liquidswap.
 */
async function registerWallet(msg, o, protocol, end) {
    const typed = String(o.wallet ?? '').trim().replace(/^<(.*)>$/, '$1');
    const type = walletOf(protocol);
    const nickname = o.name || null;

    if (!typed) {
        await msg.reply(t('defi.walletMissing', { proto: protocol, example: type.example }));
        return;
    }
    // Not an address: a /wallet wallet (#2, its name, /regex/, L1*), each EVM address of it registered
    if (!type.validate(typed) && type === WALLETS.evm) {
        const picked = (await require('./wallet').pick(typed) ?? []).filter(w => /^0x[0-9a-f]{40}$/i.test(w.address));
        const addresses = [...new Map(picked.map(w => [w.address.toLowerCase(), w])).values()];
        if (addresses.length) {
            for (const w of addresses) await registerWallet(msg, { ...o, wallet: w.address, name: o.name || w.name || null }, protocol, end);
            return;
        }
    }
    if (!type.validate(typed)) {
        await msg.reply(type.error(typed));
        return;
    }
    // In the database, normalized; in the messages and on reading, the EVM as typed (with the checksum)
    const wallet = type.normalize(typed);
    const shown = type === WALLETS.evm ? typed : wallet;

    // Already registered, with -name: changes the name
    const existing = await dbGet('SELECT * FROM defi_positions WHERE protocol = ? AND wallet = ?', [protocol, wallet]);
    // one the bot made from /wallet: now yours (it stays with /wallet -defi off)
    if (existing?.auto) {
        await dbRun('UPDATE defi_positions SET auto = 0, name = COALESCE(?, name) WHERE id = ?', [nickname, existing.id]);
        await msg.reply(t('defi.adopted', { desc: describe({ ...existing, name: nickname ?? existing.name }, end) }));
        return;
    }
    if (existing && nickname) {
        await dbRun('UPDATE defi_positions SET name = ? WHERE id = ?', [nickname, existing.id]);
        await msg.reply(t('defi.renamed', { desc: describe({ ...existing, name: nickname }, end) }));
        return;
    }
    if (await limitOrRepeated(msg, protocol, shown, end)) return;

    let open;
    let text;
    try {
        ({ open, text } = await READ_WALLET[protocol](shown));
    } catch (err) {
        printError(`/defi ${protocol} ${shown}:`, err.message);
        await msg.reply(t('defi.walletReadFailed', { reason: err.reason ?? `${err.message}.`, tip: tip(WALLET_TIP, protocol) }));
        return;
    }

    await dbRun('INSERT INTO defi_positions (protocol, wallet, name, created_at) VALUES (?, ?, ?, ?)',
        [protocol, wallet, nickname, Date.now()]);
    await msg.reply(t('defi.walletRegistered', { ...protocolInfo(protocol), addr: nickname ? `${nickname} (${end(shown)})` : end(shown) }) + '\n' +
        (open
            ? `📍 ${plural(open, t('defi.openPosition'), t('defi.openPositions'))}.`
            : t('defi.noOpenPosition', { cmd: protocol })) +
        '\n' + t('defi.seeWith', { cmd: protocol }));
    if (open && text) await msg.reply(text(end, nickname, { full: Boolean(o.full), m: o.mask ? HIDE : SHOW }));
    return wallet;
}

/*
 * The registered address, or null (the error was already replied). Orca registers
 * the position (-address); Project X, Liquidswap, Morpho and Aave, the wallet (-wallet).
 */
async function register(msg, { opt: o, given }, protocol, end) {
    if (!protocol) {
        await msg.reply(t('defi.needProtocol', { examples: examples() }));
        return null;
    }
    if (WALLET.includes(protocol)) {
        if (given.has('address')) {
            await msg.reply(t('defi.walletGoesInWallet', { ...protocolInfo(protocol), cmd: protocol }));
            return null;
        }
        return registerWallet(msg, o, protocol, end);
    }
    if (given.has('wallet')) {
        await msg.reply(t('defi.orcaGoesInAddress'));
        return null;
    }

    const [address, nft, pool] = [o.address, o.nft, o.pool].map(v => (v ? String(v).trim() : null));

    if (!address) {
        await msg.reply(t('defi.addressMissing'));
        return;
    }

    const invalid = [['-address', address], ['-nft', nft], ['-pool', pool]].find(([, v]) => v && !isAddressSolana(v));
    if (invalid) {
        await msg.reply(t('defi.notSolana', { opt: invalid[0], value: invalid[1] }));
        return;
    }

    // Already registered, with -name: changes the name
    const existing = await dbGet('SELECT * FROM defi_positions WHERE protocol = ? AND address = ?', ['orca', address]);
    if (existing && o.name) {
        await dbRun('UPDATE defi_positions SET name = ? WHERE id = ?', [o.name, existing.id]);
        await msg.reply(t('defi.renamed', { desc: describe({ ...existing, name: o.name }, end) }));
        return;
    }
    if (await limitOrRepeated(msg, 'orca', address, end)) return;

    const r = await validatePosition({ address, nft, pool });
    if (r.error) {
        await msg.reply(r.error);
        return;
    }

    await dbRun('INSERT INTO defi_positions (protocol, address, name, nft, pool, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ['orca', address, o.name || null, r.position.mint, r.position.whirlpool, Date.now()]);

    const registered = positionWithName({ address, name: o.name || null }, end);
    await msg.reply(t('defi.orcaRegistered', { addr: registered }));
    return address;
}

const TIP_RPC = {
    liquidswap: 'defi.tipAptos',
    orca: 'defi.tipSolana',
    prjx: 'defi.tipHyperevm'
};

async function showPositions(msg, positions, end, { full = false, m = SHOW } = {}) {
    // several /wallet wallets: grouped by wallet, a 👛 line on top of each one's first message
    const wallets = new Map((await dbAll('SELECT id, address, name FROM crypto_wallets')).map(w => [w.id, w]));
    const owner = (p) => (p.wallet_id != null && wallets.has(p.wallet_id) ? p.wallet_id : null);
    const owners = [...new Set(positions.map(owner))];
    const grouped = owners.filter(id => id != null).length > 1 || (owners.length > 1 && owners.includes(null));
    if (grouped) positions = owners.flatMap(id => positions.filter(p => owner(p) === id));
    let headed = null;
    const header = (p) => {
        const id = owner(p);
        if (!grouped || id === headed || id == null) return '';
        headed = id;
        const w = wallets.get(id);
        return `👛 *${w.name || end(w.address)}* · ${end(w.address)}\n\n`;
    };
    // the ones the bot made with nothing open: one line at the end, not a message each
    const empty = [];
    const { saveStatus } = require('../defi/alerts');
    for (const p of positions) {
        if (!full && linked.emptyFresh(p)) { empty.push(p); continue; }
        try {
            const wasRead = await readRegistration(p, end, { full, m });
            const { texts } = wasRead;
            if (p.auto) await saveStatus(p, wasRead).catch(() => {});
            if (!texts.length && p.auto) { empty.push(p); continue; }
            if (!texts.length) await msg.reply(header(p) + t('defi.noOpen', { desc: describe(p, end) }));
            for (const [k, text] of texts.entries()) await msg.reply((k ? '' : header(p)) + text);
        } catch (err) {
            printError(`/defi ${walletAddress(p)}:`, err.response?.status ?? '', err.message);
            // Morpho and Aave already bring the readable reason (and the details stayed in the log)
            await msg.reply(err.reason
                ? t('defi.readFailed', { desc: describe(p, end), reason: err.reason, tip: tip(WALLET_TIP, p.protocol) })
                : t('defi.readFailed', { desc: describe(p, end), reason: `${err.message}.`, tip: tip(TIP_RPC, p.protocol) }));
        }
    }
    if (empty.length) {
        const count = {};
        for (const p of empty) count[PROTOCOLS[p.protocol]] = (count[PROTOCOLS[p.protocol]] ?? 0) + 1;
        await msg.reply(t('defi.linkedEmpty', { list: Object.entries(count).map(([name, n]) => `${name} (${n})`).join(', ') }));
    }
}

/*
 * Morpho: the query text (the data comes from src/defi/morpho.js)
 */
const { SEPARATOR } = require('../util/whatsapp');
const STABLE = /USD|DAI|EUR|GHO|FRAX|LUSD/i;

// $1,234.56 (and -$1,234.56 when the debt exceeds the collateral)
const fmtUsdWithSignal = (v) => (v < 0 ? `-${fmtUsd(-v)}` : fmtUsd(v));
const fmtPct = (v) => `${(v * 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

// Health Rate: ∞ without debt, N/A when it cannot be computed, otherwise 2 decimals
const fmtHf = (hf) => (hf === Infinity ? '∞' : hf === null ? 'N/A'
    : hf.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/*
 * A token's amount: stablecoin with 2 decimals; BTC (cbBTC, WBTC...) with up to
 * 8; ETH and the others with up to 6. Without the trailing zeros.
 */
function fmtQtyToken(qty, t) {
    if (STABLE.test(t.symbol)) return qty.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const places = /BTC/i.test(t.symbol) ? 8 : 6;
    const max = Math.min(Number.isInteger(t.decimals) ? t.decimals : places, places);
    return qty.toLocaleString('en-US', { minimumFractionDigits: Math.min(2, max), maximumFractionDigits: max });
}

const tokenIcon = (symbol) => (/BTC/i.test(symbol) ? '₿' : STABLE.test(symbol) ? '💵' : /ETH/i.test(symbol) ? 'Ξ' : '🪙');

// The token: amount and value (only what the API brought)
function itemText(item, label = '', m = SHOW) {
    return [
        `${tokenIcon(item.symbol)} *${item.symbol}*${label}`,
        item.qty !== null && `${t('defi.amount')}: \`${m(fmtQtyToken(item.qty, item))} ${item.symbol}\``,
        item.usd !== null && `${t('defi.value')}: \`${m(fmtUsd(item.usd))}\``
    ].filter(Boolean).join('\n');
}

// The Health Rate highlighted: in a market with collateral or debt (without debt, ∞)
const hasHf = (p) => p.type === 'mercado' && Boolean(p.borrowed || p.collateral);
const hfHighlight = (p) => (hasHf(p) ? `❤️ *Health Rate*\n\`${fmtHf(p.hf)}\`` : null);

/*
 * A position's blocks: what came in, what went out and the risk. With
 * hfInRisk, the Health Rate goes in the risk block (with several positions); without,
 * it stays at the top of the message (hfHighlight).
 */
function positionMorphoText(p, { hfAtRisk: hfInRisk, m = SHOW }) {
    const blocks = [];

    if (p.type === 'vault') {
        blocks.push(`📥 *SUPPLIED*\n\n${itemText(p.provided, ` _(vault ${p.name})_`, m)}`);
        const interest = interestMorphoText(p);
        if (interest) blocks.push(interest);
        return blocks;
    }

    const entered = [
        p.collateral && itemText(p.collateral, '', m),
        p.provided && itemText(p.provided, p.collateral ? ` _(${t('defi.supplied')})_` : '', m)
    ].filter(Boolean);
    if (entered.length) blocks.push(`📥 *SUPPLIED / COLLATERAL*\n\n${entered.join('\n')}`);

    if (p.borrowed) blocks.push(`📤 *BORROWED*\n\n${itemText(p.borrowed, '', m)}`);

    // Risk: only makes sense with debt or collateral
    if (p.borrowed || p.collateral) {
        const lines = [];
        if (hfInRisk) lines.push(`Health Rate: \`${fmtHf(p.hf)}\``);
        if (p.borrowed && p.ltv !== null) lines.push(`${t('defi.currentLtv')}: \`${fmtPct(p.ltv)}\``);
        lines.push(`LLTV: \`${fmtPct(p.lltv)}\``);

        const inLoan = (v) => `${fmtQtyToken(v, { symbol: p.loanSymbol, decimals: 8 })} ${p.loanSymbol}`;
        if (p.oraclePrice !== null) lines.push(t('defi.oraclePrice', { symbol: p.collateralSymbol, value: inLoan(p.oraclePrice) }));
        if (p.liquidationPrice !== null) lines.push(`${t('defi.liquidationPrice')}: \`${inLoan(p.liquidationPrice)}\``);
        if (p.utilization !== null) lines.push(`${t('defi.utilization')}: \`${fmtPct(p.utilization)}\``);
        blocks.push(`${t('defi.riskTitle')}\n\n${lines.join('\n')}`);
    }

    const interest = interestMorphoText(p);
    if (interest) blocks.push(interest);
    return blocks;
}

/*
 * The interest of a Morpho position, by year at the rates of the read: what is supplied earns and what the debt
 * costs (with the APY), and the net by year and by month. Never masked (-mask): it is the cost of the loan, not the
 * balance of the wallet.
 */
function interestMorphoText(p) {
    const line = (x, key) => (x?.usd > 0 && x.apy != null
        ? t(key, { apy: fmtPct(x.apy), value: fmtUsd(x.usd * x.apy) })
        : null);
    const earn = line(p.provided, 'defi.interestEarns');
    const cost = line(p.borrowed, 'defi.interestCosts');
    if (!earn && !cost) return null;
    const net = (p.provided?.usd > 0 && p.provided.apy != null ? p.provided.usd * p.provided.apy : 0) -
        (p.borrowed?.usd > 0 && p.borrowed.apy != null ? p.borrowed.usd * p.borrowed.apy : 0);
    const lines = [earn, cost, t('defi.interestNet', { year: fmtUsdWithSignal(net), month: fmtUsdWithSignal(net / 12) })].filter(Boolean);
    return `${t('defi.interestTitle')}\n\n${lines.join('\n')}`;
}

const positionTitle = (p) => (p.type === 'vault'
    ? `Vault ${p.name} · ${p.network}`
    : `${p.collateralSymbol}/${p.loanSymbol} · ${p.network}`);

// The footer: the wallet, the network(s) and the time of the reading
const walletFooter = (r, end, name, networks, several) =>
    `👛 ${t('defi.walletLabel')}: ${name ? `${name} · ` : ''}\`${end(r.wallet)}\`\n` +
    `🌐 ${t(several ? 'defi.networks' : 'defi.network')}: \`${networks}\`\n` +
    `🕐 ${t('defi.updated')}: \`${new Date(r.when).toLocaleTimeString(language() === 'pt_BR' ? 'pt-BR' : 'en-US', { timeZone: 'America/Sao_Paulo' })}\``;

/**
 * The /defi morpho message: with one position, it directly; with several, the
 * totals and each with its own Health Rate (one market's does not apply to another).
 */
function textMorpho(r, end = short, name = null, m = SHOW) {
    const { positions, totals: tot } = r;
    const footer = walletFooter(r, end, name, [...new Set(positions.map(p => p.network))].join(', '), positions.length > 1);
    const withoutPrice = tot.noPrice.length ? '\n' + t('defi.noUsdPrice', { list: tot.noPrice.join(', ') }) : '';

    if (positions.length === 1) {
        const [p] = positions;
        const net = tot.noPrice.length ? withoutPrice.trim() : `${t('defi.netPosition')}\n\`${m(fmtUsdWithSignal(tot.net))}\``;
        const top = [`🦋 *MORPHO* · ${positionTitle(p)}`, net, hfHighlight(p)].filter(Boolean).join('\n\n');
        return [top, ...positionMorphoText(p, { hfAtRisk: false, m }), footer].join(`\n\n${SEPARATOR}\n\n`);
    }

    const top = '🦋 *MORPHO*\n\n' +
        `${t('defi.netTotal')}\n\`${m(fmtUsdWithSignal(tot.net))}\`\n\n` +
        `📥 *Total supplied/collateral*\n\`${m(fmtUsd(tot.provided))}\`\n\n` +
        `📤 *Total borrowed*\n\`${m(fmtUsd(tot.borrowed))}\`${withoutPrice}`;
    const each = positions.map((p, i) =>
        [`${t('defi.positionN', { n: i + 1 })} · ${positionTitle(p)}`, ...positionMorphoText(p, { hfAtRisk: true, m })].join('\n\n'));

    return [top, ...each, footer].join(`\n\n${SEPARATOR}\n\n`);
}

/*
 * Aave: the text (the data comes from src/defi/aave.js). The short one brings the net, the
 * Health Factor and the assets; with -full, the risk, the fees, what is collateral and
 * the configuration. Each network has its own Health Factor: never a single, mixed one.
 */
function itemAaveShort(x, m = SHOW) {
    return [
        `${tokenIcon(x.symbol)} *${x.symbol}*`,
        x.qty !== null && `\`${m(fmtQtyToken(x.qty, x))} ${x.symbol}\``,
        x.usd !== null && `\`${m(fmtUsd(x.usd))}\``
    ].filter(Boolean).join('\n');
}

function itemAaveFull(x, debt, m = SHOW) {
    return [
        `*${x.symbol}*`,
        x.qty !== null && `Amount: \`${m(fmtQtyToken(x.qty, x))}\``,
        x.usd !== null && `Value: \`${m(fmtUsd(x.usd))}\``,
        !debt && `Collateral: \`${x.collateral ? 'Yes' : 'No'}\``,
        x.apy !== null && `${debt ? 'Borrow' : 'Supply'} APY: \`${fmtPct(x.apy)}\``,
        debt && `Rate Mode: \`${x.mode}\``
    ].filter(Boolean).join('\n');
}

// With debt: the oracle price of each collateral and the liquidation price (as in Morpho's)
function liquidationAave(x) {
    if (!(x.debtUsd > 0)) return [];
    return [
        ...(x.oraclePrices ?? []).map(o => t('defi.oraclePrice', { symbol: o.symbol, value: fmtUsd(o.usd) })),
        ...(x.liquidationPrices ?? []).map(l => t('defi.liquidationPriceOf', { symbol: l.symbol, value: fmtUsd(l.usd) })),
        x.jointDrop != null && t('defi.jointLiquidation', { drop: fmtPct(x.jointDrop) })
    ].filter(Boolean);
}

// The network summary: the short one (with highlight, on a single network) or the technical one (-full)
function summaryAave(x, { full, highlight, m = SHOW }) {
    const withoutPrice = x.noPrice.length ? '\n' + t('defi.noPrice', { list: x.noPrice.join(', ') }) : '';
    if (!full) {
        const liquidation = liquidationAave(x).map(l => `\n${l}`).join('');
        return highlight
            ? `${t('defi.netPosition')}\n\`${m(fmtUsdWithSignal(x.netUsd))}\`\n\n❤️ *Health Factor*\n\`${fmtHf(x.hf)}\`${liquidation}${withoutPrice}`
            : `Net: \`${m(fmtUsdWithSignal(x.netUsd))}\`\nHealth Factor: \`${fmtHf(x.hf)}\`${liquidation}${withoutPrice}`;
    }

    const risk = [
        x.currentLtv !== null && `${t('defi.currentLtv')}: \`${fmtPct(x.currentLtv)}\``,
        `${t('defi.maxLtv')}: \`${fmtPct(x.ltvMax)}\``,
        `Liquidation Threshold: \`${fmtPct(x.liquidationThreshold)}\``,
        `Available Borrows: \`${m(fmtUsd(x.availableUsd))}\``,
        `${t('defi.collateralRisk')}: \`${m(fmtUsd(x.collateralUsd))}\``,
        ...liquidationAave(x)
    ].filter(Boolean).join('\n');

    return `💰 Net Position: \`${m(fmtUsdWithSignal(x.netUsd))}\`\n` +
        `📥 Supplied: \`${m(fmtUsd(x.providedUsd))}\`\n` +
        `📤 Borrowed: \`${m(fmtUsd(x.debtUsd))}\`${withoutPrice}\n\n` +
        `❤️ Health Factor: \`${fmtHf(x.hf)}\`\n\n${t('defi.risk')}\n${risk}`;
}

// A network's sections: the summary and the assets (and, with -full, the configuration)
function sectionsAave(x, { full, title, m = SHOW }) {
    const { provided, debts } = x;
    const list = (items, debt) => items.map(i => (full ? itemAaveFull(i, debt, m) : itemAaveShort(i, m))).join('\n\n');
    const sections = [
        `${title}${summaryAave(x, { full, m, highlight: !title.startsWith('🌐') })}`,
        provided.length && `📥 *SUPPLIED*\n\n${list(provided, false)}`,
        debts.length && `📤 *${full ? 'DEBT' : 'BORROWED'}*\n\n${list(debts, true)}`
    ];

    if (full) {
        const emode = x.emode ? `Enabled (${x.emode.name || t('defi.category', { id: x.emode.id })})` : 'Disabled';
        const isolation = x.isolation
            ? `Yes (${x.isolation.symbol}, debt ceiling ${fmtUsd(x.isolation.capUsd)})`
            : 'No';
        sections.push(`${t('defi.configTitle')}\n\neMode: \`${emode}\`\nIsolation Mode: \`${isolation}\``);
    }
    return sections.filter(Boolean);
}

/**
 * The /defi aave message: on a single network, it directly; on several, the total
 * global and each network with its own Health Factor.
 */
function textAave(r, end = short, name = null, { full = false, m = SHOW } = {}) {
    const title = `🟣 *AAVE V3${full ? ' — FULL' : ''}*`;
    const networks = r.networks;
    const sections = [];

    if (networks.length === 1) {
        sections.push(...sectionsAave(networks[0], { full, m, title: `${title} · ${networks[0].network}\n\n` }));
    } else {
        const total = networks.reduce((s, x) => s + x.netUsd, 0);
        sections.push(`${title}\n\n💰 *TOTAL GLOBAL*\nNet: \`${m(fmtUsdWithSignal(total))}\``);
        for (const x of networks) sections.push(sectionsAave(x, { full, m, title: `🌐 *${x.network}*\n\n` }).join('\n\n'));
    }

    if (r.failures.length) {
        sections.push(r.failures.map(f => `⚠️ *${f.network}*: ${f.reason}`).join('\n'));
    }

    sections.push(walletFooter(r, end, name, networks.map(x => x.network).join(', ') || '-', networks.length > 1));

    return sections.join(`\n\n${SEPARATOR}\n\n`);
}

/*
 * -alert
 */
/**
 * Where the position notice goes: "your private chat", "👥 Grupo", "📧 a@b.com".
 */
function alertDescribeDestination(p) {
    const destinations = alertDestinations(p);
    return destinations.length ? describeDestinations(destinations) : t('defi.yourPrivate');
}

// The destinations stored on the position (the -to ones); []: your private chat
function alertDestinations(p) {
    const single = p.alert_email
        ? { email: p.alert_email, name: p.alert_email, group: false }
        : p.alert_dest_id ? { id: p.alert_dest_id, name: p.alert_dest_name, group: Boolean(p.alert_dest_is_group) } : null;
    return destinationsSaved(p.alert_recipients, single);
}

const RANGE_STATE = { 1: 'defi.stateIn', 0: 'defi.stateOut' };
const ratesLimit = (p) => (p.alert_fees ? ` · 💸 ≥ ${fmtUsd(p.alert_fees)}` : '');
const rangeState = (p) => t(RANGE_STATE[p.in_range] ?? 'defi.stateUnknown');
const eachMinutes = () => plural(getSetting('defi.alert.intervalMin'), t('alerts.minute'), t('alerts.minutes'));

async function listAlerts(msg, positions, end) {
    const withAlert = positions.map((p, i) => ({ p, n: i + 1 })).filter(({ p }) => p.alert);

    if (!withAlert.length) {
        await msg.reply(t('defi.noAlerts'));
        return;
    }

    await msg.reply(`${t('defi.alertsTitle', { n: withAlert.length })}\n\n` +
        withAlert.map(({ p, n }) => `${n}. ${describe(p, end)} · ${rangeState(p)}${ratesLimit(p)} → ${alertDescribeDestination(p)}`).join('\n') +
        '\n\n' + t('defi.alertsFooter', { every: eachMinutes() }));
}

async function handleAlert(msg, opts, positions, { withDestination, destinationsText }, end = short) {
    const o = opts.opt;
    const byNumber = (v) => (/^\d+$/.test(v) ? positions[Number(v) - 1] : null);

    // -alert -rm <nº|all>: desliga
    if (opts.given.has('rm')) {
        const rm = String(o.rm ?? '').trim().toLowerCase();
        const targets = rm === 'all' ? positions.filter(p => p.alert) : [byNumber(rm)].filter(Boolean);

        if (rm !== 'all' && !targets.length) {
            await msg.reply(t('defi.positionNotFound', { n: o.rm ?? '?' }));
            return;
        }

        for (const p of targets) {
            await dbRun(`UPDATE defi_positions SET alert = 0, alert_dest_id = NULL, alert_dest_name = NULL,
                alert_dest_is_group = 0, alert_email = NULL, alert_recipients = NULL, alert_fees = NULL, fees_notified = 0,
                in_range = NULL WHERE id = ?`, [p.id]);
        }
        await msg.reply(rm === 'all'
            ? `🔕 ${plural(targets.length, t('defi.alertOff'), t('defi.alertsOff'))}.`
            : t('defi.alertOffOne', { desc: describe(targets[0], end) }));
        return;
    }

    const target = String(o.alert ?? '').trim().toLowerCase();

    if (!target) {
        if (withDestination) {
            await msg.reply(t('defi.alertNeedPosition'));
            return;
        }
        await listAlerts(msg, positions, end);
        return;
    }

    // The alert is range-based: only Orca and Project X have it (all skips Morpho)
    const chosen = target === 'all'
        ? positions.filter(p => WITH_RANGE.includes(p.protocol))
        : [byNumber(target)].filter(Boolean);
    if (!chosen.length) {
        await msg.reply(target === 'all'
            ? t('defi.noRangePositions', { examples: examples() })
            : t('defi.positionNotFound', { n: o.alert }));
        return;
    }
    const withoutRange = chosen.find(p => !WITH_RANGE.includes(p.protocol));
    if (withoutRange) {
        await msg.reply(t('defi.rangeOnlyPos', { n: positions.indexOf(withoutRange) + 1, ...protocolInfo(withoutRange.protocol) }));
        return;
    }

    // -fees <value>: the limit in dollars; off (or 0) removes it; without -fees, what was there stays
    let rates;
    if (opts.given.has('fees')) {
        const v = String(o.fees ?? '').trim().toLowerCase().replace(/^\$/, '').replace(',', '.');
        rates = v === 'off' || v === '0' ? null : Number(v);
        if (rates !== null && !(rates > 0)) {
            await msg.reply(t('defi.feesInvalid'));
            return;
        }
    }

    // Email or chat (several -to: notifies all); several contacts or groups with the name,
    // waits for you to choose from the list
    let destinations = [];
    if (withDestination) {
        destinations = await resolveDestinations(msg, destinationsText, { acceptsEmail: true });
        if (!destinations) return;
    }
    const [destination = {}] = destinations;

    // The current state becomes the reference: the notice goes out when the position goes from inside to outside
    const lines = [];
    for (const p of chosen) {
        const limit = rates === undefined ? p.alert_fees : rates;
        const inRange = await readRegistration(p, end)
            .then(({ inRange: f }) => (f === null ? null : f ? 1 : 0))
            .catch((err) => {
                printError(`/defi -alert ${walletAddress(p)}:`, err.response?.status ?? '', err.message);
                return null;
            });

        await dbRun(`UPDATE defi_positions SET alert = 1, alert_dest_id = ?, alert_dest_name = ?,
            alert_dest_is_group = ?, alert_email = ?, alert_recipients = ?, alert_fees = ?, fees_notified = 0, in_range = ?
            WHERE id = ?`,
        [destination.id ?? null, destination.email ? null : destination.name ?? null, destination.group ? 1 : 0, destination.email ?? null,
            recipientsDe(destinations), limit ?? null, inRange, p.id]);

        const updated = { ...p, in_range: inRange, alert_fees: limit };
        lines.push(`${positions.indexOf(p) + 1}. ${describe(p, end)} · ${rangeState(updated)}${ratesLimit(updated)}` +
            (inRange === 0 ? ' ' + t('defi.warnWhenBack') : ''));
    }

    const whereWarn = destinations.length ? describeDestinations(destinations) : t('defi.yourPrivate');

    await msg.reply(`${t('defi.alertOn', { n: chosen.length })}\n\n${lines.join('\n')}\n\n` +
        t('defi.alertNotice', { where: whereWarn }) +
        (rates ? t('defi.alertNoticeFees', { fees: fmtUsd(rates) }) : '') +
        t('defi.alertNoticeEvery', { every: eachMinutes() }) + '\n' +
        t('defi.alertOnTip'));
}

/*
 * Registration with -alert [value]: turns on the new position's alert, in your private chat (or in the -to).
 * The value is the fee limit in dollars (the same as -fees): -alert 2000.
 */
async function registerWithAlert(msg, opts, protocol, destination, end) {
    const o = opts.opt;
    let limit = null;
    if (opts.given.has('alert') && protocol && !WITH_RANGE.includes(protocol)) {
        await msg.reply(t('defi.rangeOnlyProto', protocolInfo(protocol)));
        return;
    }
    if (opts.given.has('alert')) {
        const v = String(o.alert ?? '').trim().replace(/^\$/, '').replace(',', '.');
        limit = v ? Number(v) : null;
        if (v && !(limit > 0)) {
            await msg.reply(t('defi.alertFeesInvalid'));
            return;
        }
    }

    const address = await register(msg, opts, protocol, end);
    if (!address || !opts.given.has('alert')) return;

    const positions = await dbAll('SELECT * FROM defi_positions ORDER BY id');
    const n = positions.findIndex(p => p.protocol === protocol && walletAddress(p).toLowerCase() === address.toLowerCase()) + 1;
    const rates = o.fees ?? (limit ? String(limit) : null);
    await handleAlert(msg, {
        opt: { ...o, alert: String(n), fees: rates },
        given: new Set(['alert', ...(rates ? ['fees'] : [])]),
        argv: []
    }, positions, destination, end);
}

/*
 * -fees (without -alert): the summary of fees to collect, in a single message. It goes
 * per liquidity protocol (Orca, Project X and Liquidswap), with the range, the
 * price and the fees of each position, and the total at the end. What is not
 * registered appears as such; Liquidswap (AMM) has no fees to collect.
 */
const WITH_RATES = ['orca', 'prjx', 'liquidswap'];

// The position in the summary format: token 0/1, range in 1 per 0 and the fees (usd null: no price)
function orcaRates(d, where) {
    const x = orcaNumbers(d);
    return {
        title: `Orca · ${x.simA}/${x.simB}`, where, inRange: d.calculation.inRange,
        sym0: x.simA, sym1: x.simB, price: x.current, inferior: x.inferior, superior: x.superior,
        rate0: x.rateA, rate1: x.rateB, usd0: x.usdA, usd1: x.usdB
    };
}

const prjxRates = (x, name) => ({
    title: `Project X · ${x.symbol0}/${x.symbol1}`, where: `#${x.id}${name ? ` · 👛 ${name}` : ''}`, inRange: x.inRange,
    sym0: x.symbol0, sym1: x.symbol1, price: x.price, inferior: x.inferior, superior: x.superior,
    rate0: x.rate0, rate1: x.rate1, usd0: x.usd0, usd1: x.usd1
});

// A registration's positions: { ranges } (Orca and Project X) or { amm } (Liquidswap: how many pools)
async function readRates(p, end) {
    if (p.protocol === 'liquidswap') return { amm: (await positionsLiquidswap(p.wallet)).length };
    if (p.protocol === 'prjx') return { ranges: (await walletPositions(p.wallet)).map(x => prjxRates(x, p.name)) };
    return { ranges: [orcaRates(await positionDetails(p.address, p.pool), positionWithName(p, end))] };
}

// The value of the fees in dollars (null: no price)
const ratesInUsd = (x) => (x.usd0 === null || x.usd1 === null ? null : x.rate0 * x.usd0 + x.rate1 * x.usd1);

function ratesText(x) {
    const usd = (q, price) => (price === null ? '' : ` (${fmtUsd(q * price)})`);
    const total = ratesInUsd(x);
    const outside = x.inRange ? '' : ' ' + t('defi.outShort');

    return `🌊 *${x.title}* · 📍 ${x.where}\n` +
        `${t('defi.l.range')} ${fmtPrice(x.inferior)} – ${fmtPrice(x.superior)} ${t('defi.per', { q: x.sym1, b: x.sym0 })}\n` +
        `${t('defi.l.price')} ${fmtPrice(x.price)} ${t('defi.per', { q: x.sym1, b: x.sym0 })}\n` +
        `   ${rangeBar(x.price, x.inferior, x.superior)}${outside}\n` +
        (x.price ? `   _(1 ${x.sym1} = ${fmtPrice(1 / x.price)} ${x.sym0})_\n` : '') +
        `${t('defi.l.fees')}${total === null ? ' ' + t('defi.noUsdShort') : ` ${fmtUsd(total)}`}\n` +
        `   • ${fmtQty(x.rate0)} ${x.sym0}${usd(x.rate0, x.usd0)}\n` +
        `   • ${fmtQty(x.rate1)} ${x.sym1}${usd(x.rate1, x.usd1)}`;
}

/*
 * With -alert: the registration's alert, after its positions. In Project X, the
 * the fee limit applies to the whole wallet (the sum of the positions), as in the
 * src/defi/alerts.js check.
 */
function alertInRatesText(p, n, sumUsd) {
    if (!p.alert) return t('defi.noAlertHint', { n });
    const range = t(p.alert_fees ? 'defi.alertLineFees' : 'defi.alertLine', { fees: fmtUsd(p.alert_fees ?? 0), where: alertDescribeDestination(p) });
    if (!p.alert_fees || sumUsd === null) return range;
    return `${range}\n   ${sumUsd >= p.alert_fees
        ? t('defi.overLimit')
        : t('defi.missing', { usd: fmtUsd(p.alert_fees - sumUsd), pct: Math.floor((sumUsd / p.alert_fees) * 100) })}`;
}

async function summarizeRates(msg, positions, protocol, end, { withAlert = false } = {}) {
    const blocks = [];
    const byProtocol = [];
    const totalOutside = [];

    for (const proto of protocol ? [protocol] : WITH_RATES) {
        const registrations = positions.filter(p => p.protocol === proto);
        if (!registrations.length) {
            blocks.push(t('defi.notRegistered', { protocol: PROTOCOLS[proto] }));
            continue;
        }

        let sum = 0;
        let withValue = false;
        for (const p of registrations) {
            try {
                const { ranges, amm } = await readRates(p, end);
                if (amm !== undefined) {
                    blocks.push(`🌊 *Liquidswap* · 📍 ${walletWithName(p, end)}\n` +
                        (amm ? t('defi.ammNote', { pools: plural(amm, t('defi.pool'), t('defi.pools')) }) : t('defi.ammNoneNote')));
                    continue;
                }
                if (!ranges.length) blocks.push(t('defi.noOpenShort', { desc: describe(p, end) }));
                let registration = 0;
                let withoutPrice = false;
                for (const x of ranges) {
                    blocks.push(ratesText(x));
                    const v = ratesInUsd(x);
                    if (v === null) {
                        totalOutside.push(t('defi.noPriceItem', { title: x.title }));
                        withoutPrice = true;
                    } else {
                        registration += v;
                        withValue = true;
                    }
                }
                sum += registration;
                if (withAlert) {
                    const alert = alertInRatesText(p, positions.indexOf(p) + 1, withoutPrice ? null : registration);
                    if (ranges.length > 1) blocks.push(`👛 *${describe(p, end)}*: ${fmtUsd(registration)}\n${alert}`);
                    else blocks[blocks.length - 1] += `\n${alert}`;
                }
            } catch (err) {
                printError(`/defi -fees ${walletAddress(p)}:`, err.response?.status ?? '', err.message);
                blocks.push(t('defi.cantReadNow', { desc: describe(p, end), reason: err.reason ?? `${err.message}.` }));
                totalOutside.push(t('defi.notRead', { desc: describe(p, end) }));
            }
        }
        if (withValue) byProtocol.push([PROTOCOLS[proto], sum]);
    }

    const total = byProtocol.reduce((s, [, v]) => s + v, 0);
    const when = formatData(Date.now()).replace(/,? (\d\d:\d\d):\d\d$/, (_, hour) => ` ${t('defi.at')} ${hour}`);
    const detail = byProtocol.length > 1 ? `\n${byProtocol.map(([name, v]) => `   • ${name}: ${fmtUsd(v)}`).join('\n')}` : '';
    const outside = totalOutside.length ? '\n' + t('defi.outOfTotal', { list: totalOutside.join(', ') }) : '';

    await msg.reply(`${t('defi.feesSummary', { when })}\n\n${blocks.join('\n\n')}\n\n${SEPARATOR}\n` +
        `${t('defi.totalToCollect', { total: fmtUsd(total) })}${detail}${outside}`);
}

// -rm 2, -rm 1 3 5, -rm 1,3 (the numbers from the previous list) or all; if any does not exist: none is removed
async function removePosition(msg, o, argv, positions, end) {
    const parts = [o.rm, ...argv].join(' ').toLowerCase().split(/[\s,]+/).filter(Boolean);

    if (parts.includes('all')) {
        for (const p of positions) await linked.skip(p);
        await dbRun('DELETE FROM defi_positions');
        await msg.reply(`🗑️ ${plural(positions.length, t('defi.registryRemoved'), t('defi.registriesRemoved'))}.`);
        return;
    }

    // "x" is not a number: it is reported as typed (Number("x") showed "Nº NaN")
    const numbers = [...new Set(parts)].sort((a, b) => a - b);
    const missing = numbers.filter(n => !/^\d+$/.test(n) || !positions[Number(n) - 1]);
    if (!numbers.length || missing.length) {
        await msg.reply(t(missing.length > 1 ? 'defi.numbersNotFoundMany' : 'defi.numbersNotFoundOne', { list: missing.join(', ') || '?' }));
        return;
    }

    const removed = numbers.map(n => positions[n - 1]);
    for (const p of removed) {
        await linked.skip(p);
        await dbRun('DELETE FROM defi_positions WHERE id = ?', [p.id]);
    }
    await msg.reply(removed.length === 1
        ? t('defi.removedOne', { desc: describe(removed[0], end) })
        : `${t('defi.removedMany', { n: removed.length })}\n${removed.map(p => `• ${describe(p, end)}`).join('\n')}`);
}

// The alert's 🔔, with the fee limit if there is one (🔔 ≥ $2,000.00)
const alertBell = (p) => (p.alert ? ` 🔔${p.alert_fees ? ` ≥ ${fmtUsd(p.alert_fees)}` : ''}` : '');

// The list: in your private chat, the full addresses; outside it, abbreviated
function listText(positions, end, endPool = end) {
    const line = (p, i) => `${i + 1}. ${PROTOCOLS[p.protocol] ?? p.protocol} · ` +
        (WALLET.includes(p.protocol) ? walletWithName(p, end) : `${positionWithName(p, end)} · pool ${endPool(p.pool)}`) +
        ` ${t('defi.since', { date: formatData(p.created_at).split(',')[0] })}${alertBell(p)}` +
        // 🔗 made from /wallet; empty: read not long ago with nothing open
        `${p.auto ? ' 🔗' : ''}${linked.emptyFresh(p) ? ` · ${t('defi.emptyMark')}` : ''}`;

    return `${t('defi.listTitle', { n: positions.length })}\n\n${positions.map(line).join('\n')}\n\n` +
        t('defi.listFooter');
}

/*
 * -hf: below the value, the health factor of an Aave or Morpho wallet notifies (src/defi/alerts.js), and again when it
 * comes back. Between 1 (liquidation) and 10; off takes it out. It turns the alert of the registration on.
 */
async function handleHf(msg, which, argv, positions) {
    const n = Number(String(which).replace('#', ''));
    const value = String(argv[0] ?? '').replace(',', '.').toLowerCase();
    if (!Number.isInteger(n) || n < 1) return msg.reply(t('defi.hfUsage'));
    const p = positions[n - 1];
    if (!p) return msg.reply(t('defi.positionNotFound', { n }));
    if (!['aave', 'morpho'].includes(p.protocol)) return msg.reply(t('defi.hfOnlyLending', { desc: describe(p) }));
    if (value === 'off' || value === '0') {
        await dbRun('UPDATE defi_positions SET alert_hf = NULL, hf_notified = 0 WHERE id = ?', [p.id]);
        return msg.reply(t('defi.hfOff', { n, desc: describe(p) }));
    }
    const limit = Number(value);
    if (!(limit > 1 && limit <= 10)) return msg.reply(t('defi.hfUsage'));
    await dbRun('UPDATE defi_positions SET alert = 1, alert_hf = ?, hf_notified = 0 WHERE id = ?', [limit, p.id]);
    return msg.reply(t('defi.hfSet', { n, desc: describe(p), limit }));
}

async function cmdDefi({ msg, opts: commandOpts, args, chatId }) {
    await dbReady;
    // the /wallet wallets: their registrations, before anything reads them
    await linked.syncLinked();
    await linked.discoverOrca().catch(err => printError('/defi: discovering the wallets positions:', err.message));

    // In your private chat, addresses and wallets come in full; outside it, abbreviated
    const inPrivate = (await chatCurrentIds(chatId)).includes(client.info?.wid?._serialized);
    const endNormal = inPrivate ? (e) => e : short;

    /*
     * -to accepts spaces (/Jorge Pereira/), which the option parser
     * would split: goes out of the text first, and the rest is read again.
     */
    const { destinations: destinationsText, given: withDestination, rest } = extractDestinations(args);
    const opts = withDestination ? GetOptFromCommand(rest, findCommand('/defi')) : commandOpts;
    const o = opts.opt;
    const end = o.mask ? () => '****…****' : endNormal;

    if (withDestination && !opts.given.has('alert')) {
        await msg.reply(t('defi.toIsForAlert'));
        return;
    }

    // The protocol comes as a word: /defi orca, /defi prjx -wallet ...
    const word = opts.argv.find(protocolOfWord);
    const argv = opts.argv.filter(a => a !== word);
    const protocol = protocolOfWord(word);

    /*
     * -name: the position or wallet name, with spaces (-n Carteira Hare,
     * or between quotes). The parser splits the words; those left in argv are
     * of the name.
     */
    if (opts.given.has('name')) {
        const name = [o.name, ...argv].filter(Boolean).join(' ').trim();
        argv.length = 0;
        const error = !opts.given.has('wallet') && !opts.given.has('address')
            ? t('defi.nameWithRegistration')
            : !name ? t('defi.nameMissing')
                : name.length > MAX_NAME ? t('defi.nameTooLong', { max: MAX_NAME }) : null;
        if (error) {
            await msg.reply(error);
            return;
        }
        o.name = name;
    }

    if (opts.given.has('address') || opts.given.has('wallet')) {
        await registerWithAlert(msg, opts, protocol, { withDestination, destinationsText }, end);
        return;
    }

    const positions = await dbAll('SELECT * FROM defi_positions ORDER BY id');

    // -hf <#> <value|off>: the health factor alert of an Aave or Morpho registration
    if (opts.given.has('hf')) {
        await handleHf(msg, String(o.hf ?? ''), argv, positions);
        return;
    }

    // -fees -alert (both without a value): the fee summary with each registration's alert
    const summaryWithAlert = opts.given.has('fees') && opts.given.has('alert') && !o.fees && !o.alert &&
        !opts.given.has('rm') && !withDestination;

    if (opts.given.has('alert') && !summaryWithAlert) {
        await handleAlert(msg, opts, positions, { withDestination, destinationsText }, end);
        return;
    }

    if (opts.given.has('rm')) {
        await removePosition(msg, o, argv, positions, end);
        return;
    }

    // -fees without -alert: the summary of fees to collect
    if (opts.given.has('fees')) {
        const error = o.fees
            ? t('defi.feesWithValue')
            : protocol && !WITH_RATES.includes(protocol)
                ? t('defi.noFeesFor', protocolInfo(protocol))
                : argv.length ? t('defi.notProtocolFees', { word: argv[0] }) : null;
        if (error) await msg.reply(error);
        else await summarizeRates(msg, positions, protocol, end, { withAlert: summaryWithAlert });
        return;
    }

    const empty = t('defi.noneRegistered', { examples: examples() });

    if (o.list) {
        await msg.reply(positions.length ? listText(positions, end, endNormal) : empty);
        return;
    }

    if (argv.length) {
        await msg.reply(`${t('defi.notProtocol', { word: argv[0] })}\n\n${commandUsage('/defi')}`);
        return;
    }

    // -full (the whole Aave) and -mask (the wallet numbers with *)
    const show = { full: Boolean(o.full), m: o.mask ? HIDE : SHOW };

    // /defi: the Position Details of all; /defi orca, prjx, liquidswap or morpho: only that one
    const chosen = positions.filter(x => !protocol || x.protocol === protocol);

    if (!chosen.length) {
        await msg.reply(protocol ? t('defi.nothingRegistered', { ...protocolInfo(protocol), examples: examples() }) : empty);
        return;
    }
    await showPositions(msg, chosen, end, show);
}

module.exports = {
    rangeBar,
    cmdDefi,
    describe,
    alertDescribeDestination,
    walletAddress,
    alertDestinations,
    fmtUsd,
    readRegistration,
    positionText,
    textAave,
    positionLiquidswapText,
    positionPrjxText,
    textMorpho
};

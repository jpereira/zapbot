/*
 * /defi -alert: notifies when a position leaves the range, when it comes back and (with -fees)
 * when the fees to collect go over a value.
 */

const { loopGuard } = require('../util/loopGuard');
const { state } = require('../state');
const { describe, alertDescribeDestination, alertDestinations, walletAddress, fmtUsd, readRegistration } = require('../commands/defi');
const { dbAll, dbReady, dbRun } = require('../db');
const { languageOfDestinations, sendToDestinations } = require('../destinations');
const { inLanguage, t } = require('../i18n');
const { printError, printInfo } = require('../log');
const linked = require('./linked');
const { getSetting } = require('../settings');

/*
 * Each position with the alert on is read every 'defi.alert.intervalMin'
 * minutes. The in_range column stores the state of the last read: notifies when
 * goes from inside (or unknown) to outside, and from outside to inside. The
 * fees_notified holds the fee notice: once per "filled up", until collected.
 * Read failed (RPC with a limit)? Nothing changes; tries again on the next one.
 * In a Project X wallet, "in range" means all the open positions in range.
 */
async function notify(p, n, emoji, title, texts) {
    const text = `${emoji} *${title}*\n\n${texts.join('\n\n')}\n\n${t('defi.alertTip', { n })}`;
    await sendToDestinations(alertDestinations(p), text, { subject: title })
        .then(() => printInfo(`/defi -alert: ${title} → ${alertDescribeDestination(p)}`))
        .catch(err => printError(`/defi -alert: failed to notify (${walletAddress(p)}):`, err.message));
}

// Saves BEFORE notifying: if the send fails, it does not repeat on every check
async function checkRange(p, n, wasRead) {
    if (wasRead.inRange === null) return;   // wallet without an open position: nothing to watch
    const inRange = wasRead.inRange ? 1 : 0;
    if (inRange === p.in_range) return;

    await dbRun('UPDATE defi_positions SET in_range = ? WHERE id = ?', [inRange, p.id]);
    if (inRange && p.in_range === null) return;   // first read, already in range: only records

    if (inRange) await notify(p, n, '✅', t('defi.backInRange', { desc: describe(p) }), wasRead.texts);
    else await notify(p, n, '🚨', t('defi.leftRange', { desc: describe(p) }), wasRead.outOfRange);
}

async function checkRates(p, n, wasRead) {
    if (!p.alert_fees || wasRead.ratesUsd === null) return;
    const passed = wasRead.ratesUsd >= p.alert_fees ? 1 : 0;
    if (passed === p.fees_notified) return;

    await dbRun('UPDATE defi_positions SET fees_notified = ? WHERE id = ?', [passed, p.id]);
    if (passed) {
        await notify(p, n, '💸', t('defi.feesOver', { desc: describe(p), fees: fmtUsd(wasRead.ratesUsd), limit: fmtUsd(p.alert_fees) }), wasRead.texts);
    }
}

/*
 * The health factor (Aave, Morpho): below alert_hf, a notice once; back above it (with 0.05 of margin, so a HF going
 * around the limit does not notify at each read), another. No debt (no HF): nothing to watch.
 */
const HF_MARGIN = 0.05;

async function checkHealth(p, n, wasRead) {
    if (!p.alert_hf || wasRead.hf === null || wasRead.hf === undefined) return;
    const below = wasRead.hf < p.alert_hf;
    if (below && !p.hf_notified) {
        await dbRun('UPDATE defi_positions SET hf_notified = 1 WHERE id = ?', [p.id]);
        await notify(p, n, '🚨', t('defi.hfLow', { desc: describe(p), hf: wasRead.hf.toFixed(2), limit: p.alert_hf }), wasRead.texts);
    } else if (!below && p.hf_notified && wasRead.hf >= p.alert_hf + HF_MARGIN) {
        await dbRun('UPDATE defi_positions SET hf_notified = 0 WHERE id = ?', [p.id]);
        await notify(p, n, '✅', t('defi.hfBack', { desc: describe(p), hf: wasRead.hf.toFixed(2), limit: p.alert_hf }), wasRead.texts);
    }
}

// The last read of a position, for the status of the web (Crypto → DeFi), and its value of the day (Crypto → Report)
async function saveStatus(p, wasRead, error = null) {
    // open: something to show (false: an empty wallet, which /defi skips for a while: src/defi/linked.js)
    const status = error ? { error: String(error).slice(0, 200) } : { ...(wasRead.status ?? {}), hf: wasRead.hf ?? wasRead.status?.hf ?? null, open: (wasRead.texts?.length ?? 0) > 0 };
    const now = Date.now();
    await dbRun('UPDATE defi_positions SET last_status = ?, last_read_at = ? WHERE id = ?', [JSON.stringify(status), now, p.id]);
    const v = error ? null : dailyValue(status);
    if (v) {
        await dbRun('INSERT OR REPLACE INTO defi_daily (position_id, day, value_usd, debt_usd, fees_usd, net_usd, yield_usd, cost_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [p.id, new Date(now).toISOString().slice(0, 10), v.value, v.debt, v.fees, v.net, v.yield ?? null, v.cost ?? null]);
    }
}

/*
 * The value of a status: lending, what is supplied, the debt and the net; liquidity, the value of the tokens and the
 * fees to collect (the net: both). Without a known value (a token without a price): null, not recorded.
 */
function dailyValue(s) {
    if (s.kind === 'lending' && Number.isFinite(s.suppliedUsd) && Number.isFinite(s.borrowedUsd)) {
        const known = (n) => (Number.isFinite(n) ? n : null);
        return { value: s.suppliedUsd, debt: s.borrowedUsd, fees: 0, net: s.suppliedUsd - s.borrowedUsd, yield: known(s.yieldUsd), cost: known(s.costUsd) };
    }
    if (s.kind === 'liquidity' && Number.isFinite(s.valueUsd)) {
        const fees = Number.isFinite(s.feesUsd) ? s.feesUsd : 0;
        return { value: s.valueUsd, debt: 0, fees, net: s.valueUsd + fees };
    }
    return null;
}

let lastCheck = 0;
const guard = loopGuard('/defi alerts');

async function checkAlertsDefi({ force = false } = {}) {
    if (guard.busy() || !state.ready) return;
    if (!force && Date.now() - lastCheck < getSetting('defi.alert.intervalMin') * 60 * 1000) return;

    guard.start();
    lastCheck = Date.now();

    try {
        await dbReady;
        // the /wallet wallets: their registrations and the Orca positions of the Solana ones
        await linked.syncLinked();
        await linked.discoverOrca().catch(err => printError('/defi: discovering the wallets positions:', err.message));
        // Each position's no. is the one from the /defi list (all of them, by id)
        const positions = await dbAll('SELECT * FROM defi_positions ORDER BY id');

        for (const [i, p] of positions.entries()) {
            // without an alert: only a registration the bot made, now and then (whether it has something open)
            if (!p.alert && !linked.stale(p)) continue;

            let wasRead;
            try {
                wasRead = await readRegistration(p);
            } catch (err) {
                printError(`/defi -alert: could not read ${walletAddress(p)}:`, err.message);
                await saveStatus(p, null, err.reason ?? err.message);
                continue;
            }

            await saveStatus(p, wasRead);
            if (!p.alert) continue;
            // the notices in the language of whoever receives them (src/destinations.js)
            await inLanguage(languageOfDestinations(alertDestinations(p)), async () => {
                await checkRange(p, i + 1, wasRead);
                await checkRates(p, i + 1, wasRead);
                await checkHealth(p, i + 1, wasRead);
            });
        }
    } catch (err) {
        printError('Error checking the /defi alerts:', err.message);
    } finally {
        guard.end();
    }
}

// Called in app.js: one tick per minute, which only reads the positions at the setting's interval
function startAlertsDefi() {
    setInterval(checkAlertsDefi, 60 * 1000);
}

module.exports = {
    checkAlertsDefi,
    saveStatus,
    startAlertsDefi
};

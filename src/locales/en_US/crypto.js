/*
 * The watched wallets (/wallet, src/crypto): the notices of a movement and what /wallet answers.
 * The same keys in pt_BR/crypto.js.
 */
module.exports = {
    'wallet.badChain': '❌ Which chain? One of: {chains}.',
    'wallet.badAddress': '❌ "{address}" is not a {chain} address.',
    'wallet.tooMany': '❌ At most {max} wallets (wallets.max).',
    'wallet.already': '❌ {address} is already watched.',
    'wallet.notFound': '❌ No wallet #{n}.',
    'wallet.in': '{icon} *{wallet}* received *{amount} {asset}*{usd} from {other}{pending}\n🔗 {link}',
    'wallet.out': '{icon} *{wallet}* sent *{amount} {asset}*{usd} to {other}{pending}\n🔗 {link}',
    'wallet.self': '{icon} *{wallet}*: a move to itself, {amount} {asset}{usd}{pending}\n🔗 {link}',
    'wallet.pending': ' (⏳ pending)',
    'wallet.failed': ' (❌ failed)',
    'wallet.empty': '🪙 No wallet watched yet. /wallet -add <chain> <address> [name] (btc, eth, base, arbitrum, optimism, polygon, sol).',
    'wallet.notRead': 'not read yet',
    'wallet.title': '🪙 *Wallets*',
    'wallet.line': '*#{n}* {icon} *{name}* · {chain} · {address}\n   💰 {balance}\n   30 days: 🟢 {in} · 🔴 {out} · {count} movements · {alert}\n   Last: {last}{error}',
    'wallet.alertMin': '🔔 from {min}',
    'wallet.hint': '💡 _/wallet -history <#> for the movements; the web has the same in Crypto → Wallets._',
    'wallet.which': '❌ Which wallet? The # of /wallet (or all).',
    'wallet.noMovements': '🪙 *{name}*: no movement in the last {days} days.',
    'wallet.from': 'from',
    'wallet.to': 'to',
    'wallet.historyTitle': '🪙 *{name}* · last {days} days',
    'wallet.totals': '🟢 in {in} · 🔴 out {out} · {count} movements',
    'wallet.added': '✅ *{name}* ({chain}) watched: {balance}{usd}. {count} past movements recorded; from now on, each new one notifies.',
    'wallet.addedNotRead': '✅ *{name}* ({chain}) added, but the first read failed ({error}); it is tried again every wallets.intervalMin minutes.',
    'wallet.removed': '🗑️ Removed: {names}.',
    'wallet.alertOn': '🔔 Notices on: {names}.',
    'wallet.alertOff': '🔕 Notices off: {names}.',
    'wallet.minUsage': '❌ Usage: /wallet -min <#|all> <US$> (0: every movement).',
    'wallet.minSet': '🔔 {names}: only movements from {min} notify.',
    'wallet.renamed': '✅ Now: {name}.',
    'wallet.checked': '🔄 {n} wallet(s) read: {added} new movement(s).'
};

/*
 * /wallet: Watches wallets (Bitcoin, Ethereum and L2s, Solana): what comes in and goes out
 */

const { OWNER } = require('../../roles').ROLES;

module.exports = {
    cmd: '/wallet',
    usage: '/wallet [-list | -add [chain] <address> [name] | -history <#> [days] | -alert <#|all> <on|off> | -defi <#|all> <on|off> | -min <#> <US$> | -name <#> <name> | -check [#] | -rm <#|all>]',
    summary: 'Watches crypto wallets: what comes in and goes out',
    help: '🪙 Like the watch list of an explorer: each wallet is read every wallets.intervalMin minutes and each movement is kept (wallets.retentionDays): received or sent, from where or to where, how much, of what coin or token, in US$, the fee, pending or confirmed. A new movement notifies (in your private chat, or where the web says), from the least in US$ of the wallet up; the first read only records. Chains: btc, eth, base, arbitrum, optimism, polygon, sol. In the web: Crypto → Wallets.',
    ex: ['/wallet', '/wallet -add eth 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678 Cold', '/wallet -history 1 7', '/wallet -min 1 100'],
    cmd_opts: [
        {
            opts: ['list', 'l'],
            values: [],
            desc: 'The wallets (the default): the balance (and in US$), what came in and went out in 30 days, the last movement and the alert.',
            ex: ['/wallet -l']
        },
        {
            opts: ['add', 'a'],
            values: [],
            desc: 'Adds a wallet: the chain (btc, eth, base, arbitrum, optimism, polygon, sol, or evm for all of these EVM ones; without it, guessed by the address: an 0x goes on every EVM chain it is used on, the others searched again every 6 h), the address and a name (optional). The first read only records the past.',
            ex: ['/wallet -add btc bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', '/wallet -add sol 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU Hot']
        },
        {
            opts: ['history', 'hi'],
            values: [],
            desc: 'The movements of a wallet in the last days (default 7): 🟢 received / 🔴 sent, how much, from or to whom, when, and the totals.',
            ex: ['/wallet -history 1', '/wallet -hi 2 30']
        },
        {
            opts: ['alert', 'al'],
            values: [],
            desc: 'Turns the notice of new movements of a wallet (or all) on or off.',
            ex: ['/wallet -alert 1 off', '/wallet -alert all on']
        },
        {
            opts: ['defi'],
            values: [],
            desc: 'Every EVM and Solana wallet is read by /defi (Aave, Morpho, Project X, Orca); off takes one (or all) out of it, on brings it back.',
            ex: ['/wallet -defi 2 off', '/wallet -defi all on']
        },
        {
            opts: ['min'],
            values: [],
            desc: 'Only notifies movements of at least this many US$ (0: all). One without a price always notifies.',
            ex: ['/wallet -min 1 50']
        },
        {
            opts: ['name', 'n'],
            values: [],
            desc: 'Renames a wallet (empty: takes the name out).',
            ex: ['/wallet -name 1 Cold wallet']
        },
        {
            opts: ['check', 'c'],
            values: [],
            desc: 'Reads now every wallet (or one), without waiting for wallets.intervalMin.',
            ex: ['/wallet -check', '/wallet -c 2']
        },
        {
            opts: ['rm'],
            values: [],
            desc: 'Removes a wallet (or all), with its movements.',
            ex: ['/wallet -rm 2']
        }
    ],
    role: OWNER
};

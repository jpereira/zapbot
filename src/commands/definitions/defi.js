/*
 * /defi: DeFi positions (Orca, Project X, Liquidswap, Morpho and Aave)
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/defi',
    usage: '/defi [protocol] [-mask]  or  /defi -l  or  /defi -rm <#...|all>  or  /defi [protocol] -fees [-alert]  or  /defi <protocol> <options>',
    summary: 'DeFi positions (Orca, Project X, Liquidswap, Morpho, and Aave)',
    help: 'Positions on Orca (Solana), Project X (HyperEVM), Liquidswap (Aptos), Morpho, and Aave V3, read on the spot: balance, range, and fees to collect for the liquidity ones; collateral, debt, and risk for the lending ones. With nothing, shows all; with the protocol, only its own. Each protocol has its own help.',
    ex: [
        '/defi orca -help',
        '/defi prjx -help',
        '/defi liquidswap -help',
        '/defi morpho -help',
        '/defi aave -help'
    ],
    cmd_opts: [
        {
            opts: ['address', 'ad'],
            values: ['<address>'],
            desc: 'Registers the Orca position by its address.',
            cron: false,
            protocols: ['orca']
        },
        {
            opts: ['alert', 'a'],
            values: ['[#|all|value]'],
            desc: 'Without #: lists the alerts. With # (or all): notifies when the position leaves the range and when it comes back, in your private chat or at the -to destinations (checked every defi.alert.intervalMin minutes). With -rm: turns it off. When registering (with -address or -wallet), turns on the alert for the new position; the value is the fee limit in dollars (like -fees).',
            ex: ['/defi -a 1', '/defi orca -address <address> -a 2000'],
            cron: false,
            protocols: ['orca', 'prjx']
        },
        {
            opts: ['full', 'f'],
            values: [],
            desc: 'With aave: the position details (LTV, liquidation threshold, available borrows, APY of each asset, what is collateral, eMode, and isolation mode).',
            ex: ['/defi aave -f'],
            protocols: ['aave']
        },
        {
            opts: ['hf'],
            values: ['<#> <value|off>'],
            desc: 'With an Aave or Morpho registration: notifies when the health factor (the lowest of the positions with a debt) goes below the value, and again when it comes back above it. Between 1 (liquidation) and 10; off takes it out. Checked every defi.alert.intervalMin minutes, at the -to destinations of the alert (default: your private chat).',
            ex: ['/defi -hf 1 1.5', '/defi -hf 2 off'],
            cron: false,
            protocols: ['aave', 'morpho']
        },
        {
            opts: ['list', 'l'],
            values: [],
            desc: 'Lists the registrations, with 🔔 on the ones that have an alert (and the fee limit). In your private chat, with full addresses; elsewhere, abbreviated.'
        },
        {
            opts: ['mask', 'm'],
            values: [],
            desc: 'Hides the wallet numbers with * ($**,***.**): balances, amounts, values, and yield. The fees to collect stay visible. The position (-address) and wallet (-wallet) addresses are also hidden, even in your private chat. Price, range, pool, Health Factor, LTV, and APY remain.',
            ex: ['/defi -m', '/defi aave -m']
        },
        {
            opts: ['name', 'n'],
            values: ['<name>'],
            desc: 'With -address or -wallet: a name for the position or the wallet (optional, up to 40 characters), shown next to the address. Spaces allowed, with or without quotes. On one already registered, renames it.',
            ex: [
                '/defi orca -address <address> -n "Position X"',
                '/defi prjx -w <0x...> -n Hare Wallet'
            ],
            cron: false
        },
        {
            opts: ['nft'],
            values: ['<mint>'],
            desc: 'With orca -address: the position NFT (optional; the bot checks that it matches).',
            cron: false,
            protocols: ['orca']
        },
        {
            opts: ['pool'],
            values: ['<address>'],
            desc: 'With orca -address: the pool (optional; the bot checks that it matches).',
            cron: false,
            protocols: ['orca']
        },
        {
            opts: ['rm'],
            values: ['<#...|all>'],
            desc: 'Removes registration #N, several (-rm 1 3 or 1,3), or all; if any # does not exist, none is removed. Only turns off the alert of #N (or of all) (with -alert).',
            cron: false
        },
        {
            opts: ['fees'],
            values: ['[value|off]'],
            desc: 'Alone: the summary of fees to collect. It comes in one message, with the range and price of each Orca and Project X position and the total in dollars (Liquidswap is included, but has nothing to collect; what is not registered shows up as such). With -alert (without value), also shows the alert of each registration and how far it is from the fee limit. Together with -alert <#|all>: also notifies when the fees to collect go over the value, in dollars (e.g.: -fees 50); notifies once and again after you collect; off removes it.',
            ex: ['/defi -fees', '/defi prjx -fees', '/defi -fees -a'],
            protocols: ['orca', 'prjx']
        },
        {
            opts: ['to'],
            values: ['<destination>'],
            desc: 'Notifies somewhere else instead of your private chat. A contact, a group, a number, or an email (several with the name: you pick from the list) (with -alert). Repeat to notify several.',
            ex: [
                '-to /Jorge Pereira/',
                '-to @Fulano (mention)',
                '-to /L200 Group/ -to /Family/',
                '-to +5521999999999',
                '-to email (the QRCODE_EMAIL_SMTP_TO)',
                '-to you@example.com'
            ],
            cron: false,
            protocols: ['orca', 'prjx']
        },
        {
            opts: ['wallet', 'w'],
            values: ['<0x...|#wallet>'],
            desc: 'Registers the wallet (EVM: 0x and 40 hexadecimal characters; Aptos, on Liquidswap: 0x and up to 64): the bot reads all its open positions. Instead of the address, a /wallet wallet: #2, its name, /regex/ or L1* (each EVM address, with its name).',
            ex: [
                '/defi prjx -w <0x...>',
                '/defi liquidswap -w <0x...>',
                '/defi morpho -w <0x...>',
                '/defi aave -w #2'
            ],
            protocols: ['prjx', 'liquidswap', 'morpho', 'aave'],
            cron: false
        },
        {
            argv: ['[orca|prjx|liquidswap|morpho|aave]'],
            desc: 'The protocol: orca (Orca, on Solana), prjx (Project X, on HyperEVM), liquidswap or liqswp (Liquidswap, on Aptos), morpho (Morpho), or aave (Aave V3). Alone, shows only its positions.',
            ex: ['/defi', '/defi orca', '/defi liqswp', '/defi aave']
        }
    ],
    role: ADMIN, // the owner's wallets and positions
    cron: true,
    protocols: {
        orca: {
            name: 'Orca',
            usage: '/defi orca [-mask]  or  /defi orca -address <address> [-pool <address>] [-nft <mint>] [-name <name>] [-alert [value]]',
            help: 'Liquidity positions on Orca (Whirlpools, on Solana): balance, range, price, and fees to collect, read on-chain. Each position is registered by its address (-address).',
            ex: ['/defi orca', '/defi orca -address <address> -a 2000']
        },
        prjx: {
            name: 'Project X',
            usage: '/defi prjx [-mask]  or  /defi prjx -wallet <0x...> [-name <name>] [-alert [value]]',
            help: 'Liquidity positions on Project X (on HyperEVM): balance, range, price, and fees to collect, read on-chain. Register the wallet (-wallet): the bot reads all its open positions.',
            ex: ['/defi prjx', '/defi prjx -w <0x...> -a']
        },
        liquidswap: {
            name: 'Liquidswap',
            aliases: ['liqswp'],
            usage: '/defi liquidswap|liqswp [-mask]  or  /defi liquidswap -wallet <0x...> [-name <name>]',
            help: 'Liquidity positions on Liquidswap (the Pontem DEX, on Aptos, versions v0 and v0.5): the pool share, the balance of each token, and the price, read on-chain. Register the wallet (-wallet): the bot reads all its positions. Swap fees go into the pool and are already in the balance, so there is no range, no fees to collect, and no -alert.',
            ex: ['/defi liquidswap', '/defi liqswp -w <0x...> -n Aptos Wallet']
        },
        morpho: {
            name: 'Morpho',
            usage: '/defi morpho [-mask]  or  /defi morpho -wallet <0x...> [-name <name>]',
            help: 'Position, loans, and risk on Morpho (on Base and the networks in the setting defi.morpho.chains): collateral, debt, Health Rate, LTV, LLTV, and liquidation price of each market, and the vaults. Register the wallet (-wallet); without a registration, the one in MORPHO_WALLET_ADDRESS (or the setting defi.morpho.wallet) is used.',
            ex: ['/defi morpho', '/defi morpho -w <0x...>']
        },
        aave: {
            name: 'Aave',
            usage: '/defi aave [-full] [-mask]  or  /defi aave -wallet <0x...> [-name <name>] [-full]',
            help: 'Position and risk on Aave V3, read on-chain from the official contracts (Ethereum and Base, setting defi.aave.chains): what was supplied and borrowed, the Health Factor of each network, and the net position. With -full, the details: LTV, liquidation threshold, available borrows, APY, what is collateral, eMode, and isolation mode. Register the wallet (-wallet); without a registration, the one in AAVE_WALLET_ADDRESS (or the setting defi.aave.wallet) is used.',
            ex: ['/defi aave', '/defi aave -f', '/defi aave -w <0x...> -n Wallet X']
        }
    }
};

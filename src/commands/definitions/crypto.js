/*
 * /crypto: Price and 24 h change of cryptocurrencies
 */

const { ADMIN, USER } = require('../../roles').ROLES;
const { OPTION_ALERT_MSG, OPTION_ALERT_PAUSE, OPTION_ALERT_REARM, OPTION_ALERT_RESUME, OPTION_ALERT_RM, OPTION_ALERT_TO } = require('./_options');

module.exports = {
    cmd: '/crypto',
    usage: '/crypto [OPTION] [CURRENCY...]  or  /crypto [CURRENCY] -alert [rule] [-rearm <%>] [-to <target>]... [-msg <text>]  or  /crypto -alert -rm|-pause|-resume <num...|all>',
    aliases: [],
    summary: 'Price and 24 h change of cryptocurrencies',
    help: 'Current price and 24 h change of the enabled cryptocurrencies (Binance) or only the requested ones (e.g. /crypto BTC ETH).',
    cmd_opts: [
        {
            opts: ['quiet', 'q'],
            values: [],
            desc: 'Only the prices, one line per coin (BTC $90,123.45), with no header, no details and no footer.',
            ex: ['/crypto -q', '/crypto -q BTC ETH']
        },
        {
            opts: ['add', 'a'],
            values: ['<TOKEN>'],
            desc: 'Enables a supported coin. Owner (or an admin) only.',
            cron: false,
            role: ADMIN
        },
        {
            opts: ['alert', 'al'],
            values: [],
            desc: 'Without a rule: lists the alerts. With a rule (e.g. BTC < 90000): notifies you in your private chat (or at the -to targets) when the price crosses the value. Several values make a ladder, each step fires once: BTC < 27500, 26500, 24500 (or (27500, 26500), a range 30000..20000/1000, or 5%, 10% from the price now). The coin can also come first: /crypto BTC -alert < 90000. Owner (or an admin) only.',
            cron: false
        },
        {
            opts: ['del', 'd'],
            values: ['<TOKEN>'],
            desc: 'Disables a coin. Owner (or an admin) only.',
            cron: false,
            role: ADMIN
        },
        { opts: ['list', 'l'], values: [], desc: 'Lists the supported coins (* = enabled).' },
        OPTION_ALERT_MSG,
        OPTION_ALERT_RM,
        OPTION_ALERT_PAUSE,
        OPTION_ALERT_RESUME,
        OPTION_ALERT_REARM,
        OPTION_ALERT_TO,
        {
            opts: ['tts'],
            values: [],
            desc: 'Speaks the reply as a voice note, with the default voice of /tts. Same as /tts -q {/crypto -q ...}, with only the voice note. The /tts settings (tts.*) apply.',
            ex: ['/crypto -tts'],
            cron: false
        }
    ],
    tts: true,   // -tts: speaks the reply (it is /tts {/crypto -q ...})
    role: USER,
    cron: true
};

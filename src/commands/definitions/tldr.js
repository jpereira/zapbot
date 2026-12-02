/*
 * /tldr: Summarizes the chat conversation with ChatGPT
 */

const { ADMIN } = require('../../roles').ROLES;
const { optionStatus, OPTION_QUIET_TIP } = require('./_options');

module.exports = {
    cmd: '/tldr',
    mentionsAsNames: true, // the @mentions of its text as names, never the WhatsApp id (src/contacts.js)
    usage: '/tldr [-status|-s] [OPTION] [period]',
    aliases: [],
    summary: 'Summarizes the chat conversation with ChatGPT',
    help: 'Summarizes the chat conversation with ChatGPT: topics, decisions and pending items. Audio messages (the most recent ones) are transcribed and included in the summary with who sent them and when.',
    cmd_opts: [
        OPTION_QUIET_TIP,
        {
            opts: ['chat', 'c'],
            values: ['<name>'],
            desc: 'Summarizes another chat: the group or contact name, /regex/ or @contact. If several match, lists them and waits for the number.',
            otherChats: true
        },
        {
            opts: ['private', 'p'],
            values: [],
            desc: 'Sends it to your private chat.',
            otherChats: true
        },
        optionStatus('/tldr -s 2h'),
        {
            argv: ['[period]'],
            desc: 'A duration, like in /cron (30m, 2h, 1d, 1h30m, 2d4h): the messages from that time until now; a number (300): the last 300 (max tldr.maxMsgs). Default: the last 100. Replying to a message (without a period or -c): from the replied message until now.'
        }
    ],
    strict: 'primeira',
    isDelegable: true,
    role: ADMIN // delegable: spends the owner's API, current chat only
};

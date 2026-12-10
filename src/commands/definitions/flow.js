/*
 * /flow: The automatic service (flows): menus, questions, a human, forward and mirror
 */

const { ADMIN, OWNER } = require('../../roles').ROLES;

module.exports = {
    cmd: '/flow',
    usage: '/flow [-list | -on <flow> | -off <flow> | -test <flow> | -stats <flow> [days] | -queue | -close <contact> | -reset <contact> | +direct <who...> | -direct <who...>]',
    summary: 'The automatic service: menus, questions, a human, forward and mirror',
    help: '🤖 Flows answer whoever writes to the bot like the service of a company: "Type 1 for Sales", questions with checked answers (email, phone...), a human agent with the conversation mirrored, forwards, tags, leads, a webhook, statistics. Each flow starts by a trigger (words, a regex, the first message, who sent, the hour). They are made and tested in the web interface (Flows), where the statistics are; here you turn them on and off (one at a time: turning one on turns the others off), test them in your private chat and see the queue. You and the admins never fall into a flow by chance. In a conversation: 0 shows the menu again, # calls a human, "exit" ends it; "stop" opts out for good.',
    ex: ['/flow -l', '/flow -on Sales', '/flow -test Support', '/flow -stats Sales 7', '/flow -q', '/flow -close +5521999999999', '/flow +direct /Maria Silva/'],
    cmd_opts: [
        {
            opts: ['list', 'l'],
            values: [],
            desc: 'The flows (the default): on or off, the trigger and the conversations of today and open now.',
            ex: ['/flow -l']
        },
        {
            opts: ['on'],
            values: [],
            desc: 'Turns a flow on (by its name or #id). Only one is on at a time: the others are turned off, and the reply says which.',
            ex: ['/flow -on Sales', '/flow -on #2']
        },
        {
            opts: ['off'],
            values: [],
            desc: 'Turns a flow off: the open conversations of it go on until they end.',
            ex: ['/flow -off Sales']
        },
        {
            opts: ['test', 't'],
            values: [],
            desc: 'Runs the flow in your private chat, as if you were a customer (even off): your answers there feed it. Never counted in the statistics. "exit" ends it. An admin tests in their own private chat with the bot.',
            ex: ['/flow -test Support']
        },
        {
            opts: ['stats', 's'],
            values: [],
            desc: 'The numbers of a flow in the last days (default 7): conversations, ended, to a human, the most chosen options, where people give up, the rating. The full ones are in the web.',
            ex: ['/flow -stats Sales', '/flow -stats Sales 30']
        },
        {
            opts: ['queue', 'q'],
            values: [],
            desc: 'The conversations with a human now (and the open bridges): who, since when, who took it.',
            ex: ['/flow -q']
        },
        {
            opts: ['close', 'c'],
            values: [],
            desc: 'Ends the conversation of a contact (with a human or not) and closes its bridge.',
            ex: ['/flow -close +5521999999999', '/flow -close @Fulano']
        },
        {
            opts: ['reset', 'r'],
            values: [],
            desc: 'Ends the conversation of a contact and undoes the "stop" (opt-out): flows can start for them again. Owner only: whoever asked to stop is not written to again by an admin.',
            ex: ['/flow -reset +5521999999999'],
            role: OWNER
        },
        {
            opts: ['direct', 'd'],
            signs: ['+', '-'],
            values: ['[who...|list]'],
            desc: 'The direct contacts (setting flows.direct): +direct adds people the flows never answer (a supplier, family): /name/, @mention or +number, several at once; -direct takes them out; alone or list, the list. Their messages go on as if there were no flow, and the log says which flow was skipped.',
            ex: ['/flow +direct /Maria Silva/', '/flow +direct +5521999990000', '/flow -direct +5521999990000', '/flow +direct list']
        }
    ],
    role: ADMIN // the admins run the service too; -reset (undoes an opt-out) stays with the owner
};

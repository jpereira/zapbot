/*
 * /goodbye: Message to whoever leaves the group, in private
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/goodbye',
    usage: '/goodbye [-on|-off|-test|-t] [<text>]',
    aliases: [],
    summary: 'Message to whoever leaves the group, in private',
    help: 'Sets the message the bot sends in private to whoever leaves the group (or is removed). It is per group: with nothing, shows this group\'s. {name} is the person and {group}, the group name. Works only in groups.',
    ex: [
        '/goodbye',
        '/goodbye Bye {name}, thanks for being in {group}! 👋',
        '/goodbye -off'
    ],
    cmd_opts: [
        {
            opts: ['on'],
            values: [],
            desc: 'Turns it on with the default text.',
            ex: ['/goodbye -on']
        },
        {
            opts: ['off'],
            values: [],
            desc: 'Turns it off in this group.',
            ex: ['/goodbye -off']
        },
        {
            opts: ['test', 't'],
            values: [],
            desc: 'Sends the message as it would look. You take the place of whoever leaves (with the text you gave, or the current one).',
            ex: ['/goodbye -t']
        },
        {
            argv: ['[<text>]'],
            desc: 'The message ({name} = the person, {group} = the group name; up to 1000 characters). It can have several lines.'
        }
    ],
    isDelegable: true,
    role: ADMIN // Each group's farewell (src/greetings.js)
};

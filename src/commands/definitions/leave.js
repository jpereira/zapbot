/*
 * /leave: Leaves a group
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/leave',
    usage: '/leave <group|no.>...  or  /leave -l  or  /leave -d [-yes]',
    summary: 'Leaves a group',
    help: 'Leaves one or more WhatsApp groups, separated by spaces or commas. Each group is looked up like in -to (by name or part of it; if several match, you pick from the list) or by its number in the /leave -l list. With nothing, lists the groups you are in. To come back, you need a new invite (/join). With -d, lists the groups you already left (they stay in the chat list, read-only); -d -yes deletes those chats.',
    ex: ['/leave /L200 Group/', '/leave 3', '/leave 3 1 /Family/ 5', '/leave -l', '/leave -d', '/leave -d -yes'],
    cmd_opts: [
        {
            argv: ['<group|no.>...'],
            desc: 'The groups, separated by spaces or commas: by name (a name with spaces goes between /.../ or quotes) or by the number in the last -l list. Loose words, without a number, slashes or quotes, are a single name.',
            ex: ['/leave /L200 Group/', '/leave 3 1 /Family/ 5']
        },
        {
            opts: ['list', 'l'],
            values: [],
            desc: 'Lists the groups you are in, numbered (same as /leave with nothing).'
        },
        {
            opts: ['delete', 'd'],
            values: [],
            desc: 'Lists the groups you already left, which stay in the chat list, read-only. With -yes, deletes those chats.'
        },
        {
            opts: ['yes', 'y'],
            values: [],
            desc: 'With -d, deletes the chats of every group you already left (the history goes away, with no way back).'
        },
        {
            opts: ['verbose', 'v'],
            values: [],
            desc: 'With -d, every group with what WhatsApp says of it (read-only, still a member, participants, ended), to check why one is taken as left or not.'
        }
    ],
    role: ADMIN // leaves groups
};

/*
 * /for: One command for each person of a list (the group's members, the admins, @mentions...)
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/for',
    pipeOut: false,     // its text is a command: a " | /x" in it is the pipe of each round, not of /for
    usage: '/for [-status|-s] [-dry|-d] [-stop] $u in <people> [-skip <people>]; do <command with $u>; done  or  /for <people> do <command with $u>  or  /for <command with $u>',
    summary: 'Runs one command for each person of a list',
    help: 'Runs one command for each person of a list, one after the other: each command answers as if typed. With -status (-s), first what will run and, at the end, a summary (✅/❌ per person). The people: $USERS, $U or $MEMBERS (the group\'s, without the bot and you), $ADMINS or $A (the group\'s admins), $MENTIONED or $MEN (the @ of the message), $REPLY or $R (the people of the replied message), @mention, /name/ and +number. With no list, the variable says who: /for /profile $u is everyone in the group, /for /profile $a only the admins. In the command, $u becomes the @mention of the person (the blue link in a message; a command that takes a person finds them by it), $u.name the name and $u.num the +number; each round can be a pipe (/a $u | /b). At most for.maxPeople people, with for.pauseSeconds between the rounds. Can be given to a user (/bot +cmd /for): each round only runs a command they can use. Like bash: if $u =~ regex; then ...; else ...; fi (=~ and !~ on the name, == and != on a list of people), and -skip <people> at the end of the list leaves people out.',
    ex: ['/for /profile $u', '/for /profile $a', '/for $u in $MEMBERS; do /profile $u; done', '/for @ana /beto/ +5521922222222 do /whois $u', '/for -dry $ADMINS do /demote $u', '/for /me Hi $u', '/for /me Hi $u.name ($u.num)', '/for $p in $USERS; do if $p =~ carlos|maria; then /me Not you; else /me Hi $p; fi; done', '/for $p in $USERS -skip $ADMINS; do /me Hi $p; done'],
    cmd_opts: [
        {
            opts: ['status', 's'],
            values: [],
            desc: 'Shows what will run (one command per person) and, at the end, a summary with the ✅/❌ of each person. Without it, only the commands\' own replies.',
            cron: false
        },
        {
            opts: ['dry', 'd'],
            values: [],
            desc: 'Only shows the commands, one per person, without running them.',
            cron: false
        },
        {
            opts: ['stop'],
            values: [],
            desc: 'Stops at the first person whose command fails (the default is to continue).',
            cron: false
        },
        {
            opts: ['skip'],
            values: ['<people>'],
            desc: 'At the end of the list: who is left out ($ADMINS, @mention, +number, "Name", /regex/ on the name).',
            cron: false
        }
    ],
    freeArguments: true,
    role: ADMIN, // runs a command for many people at once
    isDelegable: true, // /bot +cmd /for: each round is checked, a user only repeats the commands they already have
    cron: false
};

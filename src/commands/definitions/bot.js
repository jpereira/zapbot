/*
 * /bot: Turns the bot on/off and says who uses the commands
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/bot',
    usage: '/bot [-on|-off]  or  /bot +a|-a|+u|-u [+cmd|-cmd <commands>] [+limit <N[/period]>] [person...]  or  /bot -status|-info|-test|-reset  or  /bot -denied|-d [on|off|reset|<text>]  or  /bot +i|-i [who...]  or  /bot +f|-f <who...|list|stats> [-in <group>]  or  /bot -flood [off|on|<N>[/<seconds>]]  or  /bot -notify [on|off|<categories>]  or  /bot -passwd|-login <password>',
    aliases: [],
    summary: 'Turns the bot on/off and sets who uses the commands',
    help: 'Turns the bot on/off and sets who uses the commands: you and the admins use everything; users, the common commands. Without an option, shows the status (same as -status). -info shows the versions of what it uses.',
    cmd_opts: [
        { opts: ['on'], values: [], desc: 'Turns the bot on.', cron: false },
        {
            opts: ['off'],
            values: [],
            desc: 'Turns off all bot commands, except /bot. Admins and users stay on the lists.',
            cron: false
        },
        {
            opts: ['a'],
            signs: ['+', '-'],
            values: ['[person...]'],
            desc: 'Adds (+a) and removes (-a) admins, who use the admin commands: /name/, @mention, or +number (not a group). Without a parameter, the person of the private chat where the command was typed. The owner and the admins; an admin cannot take themselves out. The admins also get some of the bot\'s notices (startup, crash...): see /set bot.admins.notify.',
            ex: ['/bot +a /Jorge Pereira/', '/bot -a'],
            cron: false
        },
        {
            opts: ['u'],
            signs: ['+', '-'],
            values: ['[person|group...]'],
            desc: 'Adds (+u) and removes (-u) users for common commands: people, in any chat, and groups, anyone inside them. Typed in a group, the +u of a person applies only in that group (in private, they cannot use it). With nobody, the current chat: the group or the person of the private chat. The owner and the admins. +u all (or any): everyone, in any chat (it replaces the list: with someone there, it asks first; -y skips); -u all: only you and the admins again.',
            ex: ['/bot +u /Maria Lucia/ /Family Group/', '/bot -u', '/bot +u all', '/bot -u all'],
            cron: false
        },
        {
            opts: ['cmd'],
            signs: ['+', '-'],
            values: ['<commands>'],
            desc: 'The commands of a user (comma between them). With +u, it sets: +u +cmd /a,/b, only those; +u -cmd /a, all but that one. Alone, +cmd allows and -cmd removes (whoever is not a user gets in with only those); +cmd all allows all again. In the list, below the person: → Apenas: ... /help and /whois always go through. The owner and the admins.',
            ex: [
                '/bot +cmd /stocks,/crypto +u /Sofia Izabel/',
                '/bot -cmd /meme /Fulano/',
                '/bot +u +cmd /stocks'
            ],
            cron: false
        },
        {
            opts: ['limit', 'lim'],
            signs: ['+', '-'],
            values: ['<N[/period]|commands>'],
            desc: 'Usage limit of a user per command, together with +cmd: +cmd /gpt +limit 5/day (5 per day), +limit 20/month, +limit 5 (5 in total, no renewal). -limit /gpt (or all) removes it. Only successful calls count: help, usage and errors do not. The owner and admins have no limit. See /usage.',
            ex: [
                '/bot +u +cmd /gpt +limit 5/day /Rafael Silva/',
                '/bot +cmd /gpt +limit 20/month /Rafael Silva/',
                '/bot -limit /gpt /Rafael Silva/'
            ],
            cron: false
        },
        {
            opts: ['list-users', 'lu'],
            values: ['[all]'],
            desc: 'The users of this chat: in a group, who takes part in it (and the group); in someone\'s private chat, only the person; in your private chat, everyone. The all option shows everything anywhere (in a group, also people who are not from there, with the phone hidden: be careful not to expose anyone). Together with +a/+u, the reply brings everyone. Accepts -mask.',
            ex: ['/bot -lu', '/bot -lu all'],
            cron: false
        },
        {
            opts: ['list-commands', 'lc'],
            values: [],
            desc: 'The commands by level: what a user uses, what only an admin uses (and the ones you can delegate with +cmd) and what is only yours. With a person (/bot -lc /Fulano/): everything they can use and their limits.',
            ex: ['/bot -lc', '/bot -lc /Fulano/'],
            cron: false
        },
        {
            opts: ['reset', 'r'],
            values: ['[force]'],
            desc: 'Removes all users (and their limits), from any chat and group: only you and the extra admins remain. The admins, the on/off state, and the daily -status delivery do not change. With force, everything goes back to default: also removes the extra admins and turns the bot on. Both ask first: reply sim within 10 s (with -yes or -y, it does not ask and runs right away). Accepts -mask; the other options are refused. Owner only. With +u and a person (/bot -r +u /Fulano/) it resets only that person: back to the common commands, with no rule (+cmd), no limit (+limit) and nothing left only in a group.',
            ex: ['/bot -r', '/bot -r force', '/bot -r -y', '/bot -r force -yes', '/bot -r +u /Fulano/'],
            cron: false
        },
        {
            opts: ['yes', 'y'],
            values: [],
            desc: 'With -reset: confirms right away, without the question (reply sim within 10 s). With -flush-email: deletes the messages (without it, only counts). Only valid with those two.',
            ex: ['/bot -reset -yes', '/bot -r force -y', '/bot -fe -yes'],
            cron: 'dono'
        },
        {
            opts: ['status', 's'],
            values: ['[<time>|off]'],
            desc: 'The status (same as /bot without an option): the report of the last 24 h (uptime, cache, /watch, deleted, edited, deleted statuses, /mute, and last backup), the users, and the daily delivery. With a time (Brasília: 06h, 6h30, 06:00, or às 18h), sends every day at that time, to your private chat or the -to destinations. With -to and no time, sends now. With off, turns off the daily delivery. Accepts -to and -mask; the other options are refused.',
            ex: ['/bot -s', '/bot -s 06h', '/bot -s 06h -to you@example.com', '/bot -s off'],
            cron: false
        },
        {
            opts: ['to'],
            values: ['<destination>'],
            desc: 'Where the report goes, instead of your private chat (with -status). A person, a group, or an email (email = the QRCODE_EMAIL_SMTP_TO); repeat for several. At the end of the report, the daily delivery shows the destinations: 👤 person, 👥 group, or 📧 email.',
            ex: ['-to /Jorge Pereira/', '-to /Family Group/ -to email'],
            cron: false
        },
        {
            opts: ['info'],
            values: [],
            desc: 'Versions of the bot and of what it uses (Node.js, whatsapp-web.js, WhatsApp Web, SQLite, Chromium, yt-dlp, ffmpeg), with a new-version notice, and the system (host, CPU, memory, and how long they have been up). Accepts -mask; the other options are refused.'
        },
        {
            opts: ['test', 't'],
            values: [],
            desc: 'Tests everything: cache write/read, disk space, SQLite database, WhatsApp connection, DNS and internet, speed (downloads 8 MB and uploads 1 MB at speed.cloudflare.com), SMTP login, IMAP login (if configured), and the external programs (Chromium, yt-dlp, ffmpeg). Each item comes out with ✅ or ❌ (➖ = not configured). Alone: the other options are refused.',
            cron: false
        },
        {
            opts: ['denied', 'd'],
            values: ['[on|off|reset|<text>]'],
            desc: 'The notice for whoever types a command they cannot use (instead of silence). Without a value, shows it; on and off turn it on and off (setting bot.denied.enabled); reset brings back the default text; any other text becomes the message (setting bot.denied.message), where $cmd is the typed command and $admin, the bot owner.',
            ex: ['/bot -denied', '/bot -denied on', '/bot -d off', '/bot -denied You cannot use $cmd here. Talk to $admin!'],
            cron: false
        },
        {
            opts: ['i'],
            signs: ['+', '-'],
            values: ['[who...]'],
            desc: 'Ignores (+i) and listens again to (-i) a group or a chat where other bots already answer, or a person (another bot) in any chat: /group/, /name/, @mention or +number; with nobody, this chat. +i list shows them (setting bot.ignore). The commands there are ignored in silence, yours too (no ping-pong between two bots); a person, their commands anywhere and yours in the private chat with them; only /bot +i and -i pass (yours and the ones of the admins). +i 2h (30m, 1d): only for that long. An admin in their private chat with the bot is asked first (-y skips it), and !/command (yours, always run; the other bots do not see a command); @bot /command (anyone, mentioning this bot) runs here too.',
            ex: ['/bot +i', '/bot -i', '/bot +i /ZapBot Grupo Dev/', '/bot -i /ZapBot Grupo Dev/', '/bot +i +5521999990000', '/bot +i list', '/bot +i 2h'],
            cron: false
        },
        {
            opts: ['f'],
            signs: ['+', '-'],
            values: ['<who...|list|stats [days]|all>', '[-in <group>]'],
            desc: 'Forwards (+f) every message the bot receives to someone (/contact/, /group/, @mention, +number, an email or $me), with a prefix of who sent it (setting bot.forward.prefix: {name}, {number}, {chat}, {time}). The private chats; -in /Group/ (or #N of /g.list) adds a group. -f stops (all: everything), +f list shows (with the counts), +f stats [7d] the totals; the history is also in the web (Messages › Message Routing). Never yours, the bot\'s own, the destination\'s own, the status or the chats ignored with +i. Over bot.forward.maxPerMinute a minute, one "+N messages" line; to an email, the messages go together every bot.forward.emailMinutes.',
            ex: ['/bot +f /Maria Silva/', '/bot +f /Maria/ -in /Família/', '/bot +f fulano@example.com', '/bot +f list', '/bot +f stats 30d', '/bot -f /Maria Silva/', '/bot -f all'],
            cron: false
        },
        {
            // With +f only (its group): parsed there, off the help
            opts: ['in'],
            values: ['<group>'],
            desc: 'With +f: the messages of that group too (/Group/, "Group", #N of /g.list or its id).',
            ex: ['/bot +f /Maria/ -in /Family/'],
            cron: false,
            hidden: true
        },
        {
            opts: ['flood'],
            values: ['[off|on|<N>[/<seconds>]]'],
            desc: 'The flood protection: how many times a non-admin can repeat the same command within an interval (settings bot.flood.maxCommandRepeated and bot.flood.intervalCommand). Without a value, shows it; off turns it off; on brings back the defaults (3 times in 2 seconds); N changes the maximum and N/S also the interval in seconds.',
            ex: ['/bot -flood', '/bot -flood 5/10', '/bot -flood off'],
            cron: false
        },
        {
            opts: ['notify'],
            values: ['[on|off|<categories>]'],
            desc: 'The bot\'s notices the admins get too, in their private chat and language: startup (started or reconnected), denied (a command without permission, in debug mode), models (a /stt or /tts model download), crash (it came back after a crash), login (/bot -login), web (accesses, logins and wrong passwords of the web interface). An admin picks their own (only what the owner sends; bot.admins.mute); the owner picks for every admin (bot.admins.notify) and sees who turned what off. Without a value, shows; on: every one; off: none; categories: only those.',
            ex: ['/bot -notify', '/bot -notify startup crash', '/bot -notify off', '/bot -notify on'],
            cron: false
        },
        {
            opts: ['passwd', 'pw'],
            values: ['<password|off>'],
            desc: 'Owner only: sets the password for /bot -login (min. 8 characters; only the scrypt hash is kept in the database, setting bot.login). With off, turns off the login.',
            ex: ['/bot -passwd mypassword'],
            cron: false
        },
        {
            opts: ['login', 'lo'],
            values: ['<password>'],
            desc: 'For outsiders, in private only: with the right password, becomes admin (goes into bot.admins) and the owner is notified by WhatsApp and email (the other admins too, by bot.admins.notify). Get it wrong 5 times, blocked for 15 min. The password is deleted from the message database.',
            ex: ['/bot -login mypassword'],
            cron: false
        },
        {
            opts: ['flush-email', 'fe'],
            values: [],
            desc: 'Connects to the email IMAP (QRCODE_EMAIL_IMAP_HOST, with the SMTP login) and shows how many bot messages ([ZapBot] in the subject) there are in the Inbox, Sent, Drafts and Trash. With -yes (-y), deletes only those (the rest of the mailbox stays) and finishes by showing how many were cleaned (⏳ while cleaning). Only the owner deletes. Alone: the other options are refused.',
            ex: ['/bot -fe', '/bot -fe -yes'],
            cron: 'dono'
        },
        {
            opts: ['mask', 'm'],
            values: [],
            desc: 'Obfuscates phone numbers in the output (e.g. +55219****44). Saved data and destinations use the full numbers.',
            ex: ['/bot -m'],
            cron: false
        }
    ],
    mask: true,
    role: ADMIN, // permissions, password and on/off
    cron: 'dono'
};

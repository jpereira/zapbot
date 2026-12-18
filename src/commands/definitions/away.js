/*
 * /away: Automatic reply while you are away (vacation, travel, out of office hours)
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/away',
    usage: '/away [start] [end] [text]  or  /away -off|-edit|-every|-skip|-groups|-contacts|-forward|-forward-only|-forward-reply|-digest|-digest-to|-urgent|-about|-header|-repeat|-inbox|-test|-history <...>',
    aliases: [],
    summary: 'Automatic reply while you are away, with forwarding and digests',
    help: 'Like the vacation reply of an email client: from the start (none: now) to the end (none: until -off), whoever writes to you in private, or mentions you in a group, gets the text. At most one reply per person every hour (setting away.everyMinutes; -every): 100 messages from 01:00 to 01:59 get one reply, a new one at 02:00 gets another. Every message of the period is kept for the web (🏖️ Away) and /away -inbox, answered or not. A date without a time is the start of that day (the end: the day you are back). The text takes {name} (the first name of who wrote), {return} ("on 05/01 (in 3 days)") and {until} (the date and time it ends). Whoever replies with the urgent word (URGENTE, URGENT...) reaches you on WhatsApp, by email and on the phone. With nothing, shows the status.',
    ex: ['/away 20/12 05/01 Out until {until}, {name}. Urgent? Reply URGENT.', '/away 05/01 18h Traveling, I will reply when I am back.', '/away', '/away -off'],
    freeArguments: true,
    cmd_opts: [
        {
            argv: ['[start] [end] [text]'],
            desc: 'The period and the reply: two dates are the start and the end, one is the end (it starts now), none starts now with no end. 25/12, 25/12 18h, tomorrow, friday 8h, +3d. Without a text: a default one.',
            ex: ['/away 20/12 05/01 On vacation until {until}.', '/away +2h In a meeting, back {return}.']
        },
        { opts: ['off'], values: [], desc: 'Ends the away now: the about comes back, the summary comes to your private chat and the final digest goes by email.' },
        { opts: ['edit'], values: ['<text>'], desc: 'Changes the text of the reply, keeping the period.', ex: ['/away -edit Back on Monday, {name}!'] },
        {
            opts: ['every'],
            values: ['<time|once>'],
            desc: 'At most one reply per person (per chat) every this long: 30m, 1h, 4h, 1d. once: one per person in the whole period, like Gmail. The messages in between are kept, only not answered.',
            ex: ['/away -every 4h', '/away -every once']
        },
        {
            opts: ['skip'],
            values: ['<people/groups...|-rm ...|off>'],
            desc: 'Never answers nor forwards these (contacts, groups, numbers): their messages are only kept. -rm takes some out, off clears the list.',
            ex: ['/away -skip /Family/ /Mom/', '/away -skip -rm /Mom/', '/away -skip off']
        },
        {
            opts: ['groups'],
            values: ['<groups...|all>'],
            desc: 'In a group, only a mention of you is answered: with a list, only in these groups. all: in every group (the default).',
            ex: ['/away -groups /Work/ /Condo/', '/away -groups all']
        },
        { opts: ['contacts'], values: ['<on|off>'], desc: 'on: in private, only the contacts saved in your address book get the reply (a stranger does not learn that the number is active).' },
        {
            opts: ['forward'],
            values: ['<people/groups/emails...|off>'],
            desc: 'Who covers for you: what arrives also goes to these (an email gathers the messages and sends one every bot.forward.emailMinutes). off stops.',
            ex: ['/away -forward /Bruno/ boss@company.com', '/away -forward off']
        },
        {
            opts: ['forward-only'],
            values: ['<all|private|mentions|groups|urgent>'],
            desc: 'What is forwarded, one or several separated by commas: private (private chats), mentions (mentions in groups), groups (any group message), urgent (only the urgent ones), all. Default: private,mentions. An urgent one always goes.',
            ex: ['/away -forward-only private,mentions', '/away -forward-only urgent']
        },
        { opts: ['forward-reply'], values: ['<on|off>'], desc: 'on (default): when whoever covers for you replies on a forwarded message, the reply goes to the person, from your account. off: it does not.' },
        {
            opts: ['digest'],
            values: ['<daily|end|off|now>'],
            desc: 'The digest by email: daily (every day at away.digestHour, and the final one), end (only when it ends), off. now: sends one now, with what arrived so far.',
            ex: ['/away -digest end', '/away -digest now']
        },
        { opts: ['digest-to'], values: ['<email|off>'], desc: 'Where the digest goes (default: the email of the alerts, QRCODE_EMAIL_SMTP_TO).', ex: ['/away -digest-to me@gmail.com'] },
        { opts: ['urgent'], values: ['<word|off>'], desc: 'The urgent word (default: away.urgentWord, or URGENTE/URGENT by the language; the words of every language are accepted). off: no urgent.', ex: ['/away -urgent HELP'] },
        { opts: ['about'], values: ['<text|off>'], desc: 'Your WhatsApp about while the reply is on (it takes {until} and {return}); it comes back when it ends.', ex: ['/away -about 🏖️ On vacation until {until}'] },
        { opts: ['header'], values: ['<on|text|off>'], desc: 'A line on top of the reply telling it is automatic. on: "🤖 *AUTOMATIC MESSAGE*"; a text: yours; off: none.', ex: ['/away -header on', '/away -header ⚠️ Automatic reply', '/away -header off'] },
        {
            opts: ['repeat', 'r'],
            values: ['<daily|weekdays|weekend|mon,tue...> <from> <to> [text]'],
            desc: 'Repeats every listed day, from one time to the other (19h 8h crosses the night): out of office hours. The same time twice (0h 0h) is the whole day. With a text, starts a new away with it. A repetition that never falls inside the period is refused.',
            ex: ['/away -r weekdays 19h 8h Out of office hours, I reply tomorrow from 8h.', '/away -r weekend 0h 0h Weekend, I reply on Monday.', '/away -r off']
        },
        { opts: ['inbox'], values: ['[no.]'], desc: 'What arrived in the period, one line per conversation (numbered); with the number, the messages of that conversation.', ex: ['/away -inbox', '/away -inbox 2'] },
        { opts: ['test'], values: ['<person|group>'], desc: 'Shows what this person would get (or why not), sending nothing.', ex: ['/away -test /Ana/'] },
        { opts: ['history'], values: [], desc: 'The past periods, with how many messages, replies, forwards and urgent ones.' }
    ],
    role: ADMIN // answers on behalf of your account
};

/* ZapBot web: the history of the database in the style of WhatsApp Web. No framework, no innerHTML with data. */
'use strict';

const TEXTS = {
    en: {
        contact: {
            title: 'Contact details', phone: 'Phone', about: 'About', profileName: 'Profile name',
            businessName: 'Business name', business: 'Business account', description: 'Business description',
            saved: 'Saved in contacts', blocked: 'Blocked', verified: 'Verification badge',
            yes: 'Yes', no: 'No', unknown: 'Unavailable', close: 'Close',
            lastStatus: 'Latest saved Status', lastSeen: 'Last seen by the monitor',
            failed: 'Could not load contact details.'
        },
        user: 'Login', password: 'Password', enter: 'Sign in', signingIn: 'Signing in…', loginFailed: 'Could not reach the bot: check the connection and try again.', wrong: 'Wrong login or password.', blocked: (m) => `Too many attempts: try again in ${m} min.`,
        chats: 'Chats', search: 'Search a chat or a number', logout: 'Sign out', pick: 'Pick a chat on the left to see its history.',
        deleted: 'deleted', edited: 'edited', deletedAt: (d) => `deleted at ${d}`, editedAt: (d) => `edited at ${d}`,
        before: 'before', after: 'after', noMessages: 'No messages in this period.', loading: 'Loading…',
        history: (name, from, to) => `History of ${name}: ${from} → ${to}`,
        counts: (n, d, e) => `${n} messages · ${d} deleted · ${e} edited`,
        period: 'Period', from: 'From', to: 'To', apply: 'Apply', all: 'All', today: 'Today', days7: '7 days', days30: '30 days',
        order: 'Order', newestBottom: 'Newest at the bottom', oldestFirst: 'Oldest first', searchMsgs: 'Search the messages',
        download: 'Download', missing: 'media no longer in the cache', location: 'Location', you: 'You', status: 'Status',
        unknownStatusAuthor: 'Unknown author',
        showing: (a, b) => `Showing ${a} → ${b}`, more: 'Load more', end: 'No more messages.', back: 'Back', messages: 'messages',
        newestFirst: 'Newest first', select: 'Select', exportSelected: (n) => `Export selected (${n})`, theme: 'Theme', language: 'Language', themeAuto: 'Theme: automatic', themeLight: 'Theme: light', themeDark: 'Theme: dark',
        add: 'Add', edit: 'Edit', duplicate: 'Duplicate', remove: 'Delete', reset: 'Reset to default', save: 'Save', cancel: 'Cancel', cancelled: 'Cancelled', confirmDelete: 'Delete it?', confirmReset: 'Back to the default value?', saved: 'Saved.', actions: 'Actions', protectedSetting: 'change it with /set in WhatsApp', secretHint: 'secret: the current value is never shown',
        fwd: { tab: 'Message Routing', title: '↪️ Message Routing', hint: 'What /bot +f forwarded: every message the bot receives goes to the destinations, and a reply to it comes back to who sent it. Click a message to open it in its chat.',
            today: 'Today', week: '7 days', month: '30 days', back: 'Replies sent back (30d)', dropped: 'Over the limit (30d)', failed: 'Failures (30d)', queue: 'Email queue',
            destinations: 'Destinations', privates: 'private chats', none: 'Nobody yet: /bot +f /Contact/ in WhatsApp, or the button.', add: '+ Destination',
            destField: 'Contact, group or email', destPlaceholder: '+5521999990000, someone@example.com or a chat id', scope: 'Messages of', remove: 'Stop forwarding to {name} ({scope})?',
            perDay: 'Per day', senders: 'Who the most', origins: 'Where from', list: 'History', all: 'All', allKinds: 'Every status', allDest: 'Every destination', allTypes: 'Every type',
            empty: 'Nothing forwarded in this period.', prev: '‹ Newer', next: 'Older ›', pageOf: (p, n, total) => `page ${p} of ${n} · ${total}`, last: 'last', nextEmail: 'next email',
            kinds: { out: '↪️ forwarded', back: '↩️ reply sent back', dropped: '✂️ over the limit', failed: '❌ failed', queued: '⏳ email queue', emailed: '📧 emailed' },
            col: { when: 'When', status: 'Status', from: 'From', to: 'To', type: 'Type', text: 'Message' } },
        statsTitle: 'Statistics', kMessages: 'Messages', kMedia: 'With media', kDeleted: 'Deleted', kEdited: 'Edits', kActive: 'Active days', kAverage: 'Average per day', kBusiest: 'Busiest day', kPeak: 'Peak hour',
        vsPrevious: 'vs the previous period', noData: 'No data in this period yet.', cPerDay: 'Messages per day', cDeletedEdited: 'Deleted and edited per day', cHours: 'Messages by hour of the day',
        cHeat: 'When the chat is busy (weekday x hour)', cTypes: 'What the messages are', cChats: 'Chats with the most messages', cPeople: 'People who talk the most',
        text: 'text', mediaWord: 'media', weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], msgsWord: 'messages', share: 'of the total',
        cannotShow: 'this message could not be shown', phTag: 'travel', phTagDesc: 'places to visit', phNoteTag: 'ideas', envForced: (env) => `Decided by the ${env} variable (config/default.env), which has priority over this setting`, noticeOn: 'Off: click to turn it on', noticeOff: 'On: click to turn it off', flag: { quiet: ['Quiet (-q): click to answer normally', 'Answers normally: click to make it quiet (-q)'], ownerOnly: ['Only you (-p): click to open it to everyone', 'Everyone can use it: click to make it only yours (-p)'] }, runOn: 'Running: click to pause', runOff: 'Paused: click to resume', clearHistory: 'Clear the history of this chat', clearBtn: 'Clear', clearTitle: (name) => `Clear the history · ${name}`, clearInfo: (r) => `${r.removed} messages will be deleted (with their media). ${r.kept} stay: the deleted, the edited and the ones with reactions, with what they had before.`, clearNothing: 'Nothing to delete: every message here is a deleted, edited or reacted one.', clearEmpty: 'This chat has no messages in the database.', cacheBtn: 'Clean', deleteNote: 'Delete the note', selectAll: 'Select all', deleteSelected: (n) => `Delete selected (${n})`, confirmDeleteMany: (n) => `Delete the ${n} selected note(s)? This cannot be undone.`, selectNote: 'Select for deleting', notice: 'Notice', spy: { nav: 'Show', subtitle: 'What /show keeps: the deleted, the edited, the reactions, the statuses and the channels', kinds: { deleted: 'Deleted', edited: 'Edited', reactions: 'Reactions', status: 'Statuses', channels: 'Channels' }, alerts: 'Notices in your private chat', alertOn: 'On: click to turn it off', alertOff: 'Off: click to turn it on', people: 'Who deletes, edits and reacts the most', nobody: 'Nobody yet.', search: 'Search the text, the chat or the person', empty: 'Nothing here.', mute: 'Mute this person (/mute)', unmute: 'Unmute (/unmute)', muted: 'muted', removeTitle: 'Take it out of the cache', removeText: 'The bot forgets this item (and its media); WhatsApp is not touched.', removed: 'removed', media: 'Open the media', openChat: 'Open the chat at this message', mutedCount: (n) => `${n} muted`, selectAll: 'All', selectOne: 'Select', selectHint: 'Click the items to select them (Shift+click: a range)', selected: (n) => `${n} selected`, removeSelected: (n) => `Take ${n} item${n === 1 ? '' : 's'} out of the cache` }, cacheClean: 'Clean the cache (/cache)', cacheRetention: 'What is past the retention windows (/cache -clean)', cachePick: 'Pick at least one.', cacheAll: 'Everything (/cache -all): every message (deleted, edited and reacted included), media, temporary files and backups', cacheAllWarning: '⚠️ Everything takes the whole history of every chat and the backups too: there is no undo. The notes always stay.', flushAll: 'Clear the history of every chat', flushBtn: 'Clear every chat', flushEmpty: 'There are no messages in the database.', flushWarning: (n) => `⚠️ This clears the history of all the ${n} chats at once, not only this one. There is no undo (only a /backup).`, clearAll: (n) => `Delete everything (${n}), including the deleted, the edited and the reacted ones, with their media`, webPanel: 'Web interface', webAt: 'Open at', webAccess: 'Access', webLogin: 'Login and session', webScreen: 'Screen', webAlerts: 'Warnings', notSet: 'not set', needsRestart: 'Takes effect when the bot restarts', restSettings: 'All the other settings', protectedHere: 'Change it with /set in WhatsApp',  meBtn: 'Me (my private chat)', watchedBy: '/watch', openInHistory: 'Open in the history, at this message', presenceSource: 'WhatsApp presence · time not confirmed', newTag: 'New tag', newNote: 'New note', editTagBtn: 'Edit the tag', copyTag: 'Duplicate the tag', copyTagInfo: (n) => `Its ${n} note${n === 1 ? '' : 's'} (and files) go as copies to the new tag, without the alerts.`, moveNote: 'Move to another tag', copyNote: 'Copy to another tag', duplicateNote: 'Duplicate the note', moveTag: 'Move every note to another tag', moveTagInfo: (n) => `The ${n} note${n === 1 ? '' : 's'} go to the tag you pick (if it has notes, the two merge).`, copyNoteInfo: 'The copy keeps the text and the file, without the alert.', pickTag: 'Tag', orNewTag: 'or a new tag', removeTag: 'Remove the tag', confirmRemoveTag: 'Remove this tag (it has no notes)?', removeTagWithNotes: 'Remove the tag and everything in it', removeTagInfo: (n) => `${n} note${n === 1 ? '' : 's'} (and their media) will be deleted, along with the tag's description and lock, if any.`, historyBtn: 'History', loadingHistory: 'Loading the history…', searchContact: 'Search a contact or group (name or number) or type an email', pickContact: 'Search the contact (name or number)', noMatches: 'No contact found', privateChat: 'Empty: it goes to your private chat', useEmail: (email) => `✉️ Use ${email}`, updatedAt: (time) => `updated at ${time}`, noHistory: 'Nothing recorded yet.', removeReading: 'Remove this reading', historyOf: (name, total) => `${name} · ${total}`, securityChanged: (who) => `🔒 ${who ? `${who}'s` : 'a participant\'s'} security code changed`, systemNotice: (text) => `ℹ️ ${text ?? 'WhatsApp notice'}`, loadMore: 'Load more', noMore: 'No more messages.', loadingFor: (name) => `Loading ${name}…`, loadingStats: 'Loading the statistics…', loadingHome: 'Loading…', statsOverview: 'Statistics', last30: 'last 30 days', seeAllStats: 'See all the statistics',
        code: '6-digit code', quotedGone: 'message not in the database', searchAll: 'Search all the messages', searchResults: (n) => `${n} results`, exportChat: 'Export PDF', reacted: 'reaction', removedReaction: 'removed', reactionHistory: 'Reaction history',
        reactionChanged: 'Changed reaction', reactionRemoved: 'Removed reaction', autoRefresh: 'New messages',
        setup: { title: 'Welcome to ZapBot', intro: 'Choose the login and the password of this web page. It takes a minute, and the rest is in First steps.', steps: ['Your access', 'Email', 'WhatsApp', 'The rest'], login: 'Login', password: 'Password', passwordHint: 'at least 12 characters', repeat: 'Repeat the password', show: 'Show the password', create: 'Create my access', mismatch: 'The two passwords are different.', linkExpired: 'This link was already used or expired. Ask for a new one: /web -setup in your private chat, or restart the bot.', note: 'The link of the log works once: after this, it is gone. The password is kept only as a hash.', missing: 'This ZapBot has no login yet. Open the link the bot showed in the log at startup: it works once, for 24 h.', missingWhatsApp: 'Already paired? /web -setup in your private chat on WhatsApp sends a new link.', strength: ['too short', 'weak', 'fair', 'good', 'strong'] },
        onboarding: { title: 'First steps', progress: (done, total) => `${done} of ${total} done`, hide: 'Hide (it comes back after a new setup)', addressNow: (url) => `Now it shows ${url}: in Docker, set ZAPBOT_WEB_URL (or zapbot.web.url) so the links (the QR Code included) open from other devices.`, steps: { login: ['Your access', 'Login and password created.', ''], whatsapp: ['Pair WhatsApp', 'Read the QR Code with the phone of the bot number, right here in Health.', 'Open the QR Code'], address: ['The address of the web', 'The address the links point to.', 'Check'], email: ['Email (optional)', 'The QR Code, the alerts and the backups by email: SMTP and IMAP, saved here (no file to edit).', 'Set up the email'], twoFactor: ['Two-step verification', 'A 6-digit code of an authenticator app at the login.', 'Turn it on'], push: ['Notices on this device', 'An online contact, a /watch match, a price alert, WhatsApp asking to be paired: even with the page closed.', 'Turn them on'], users: ['Who can use the bot', 'For now, only you: add people or groups (bot.users).', 'Choose'] } },
        stabs: { general: 'General', ai: 'AI', voice: 'Voice', finance: 'Finance', data: 'Data', away: 'Away', flows: 'Flows', web: 'Web', email: 'Email', integrations: 'Integrations', users: 'Users and permissions', debug: 'Debug', changed: 'Changed',
            elsewhere: 'Each subject has its tab above, with its tools (try the AI key, hear the voice, test the RPCs, what a retention frees...):', matches: (n) => `${n} found` },
        accBot: 'The bot', accDenied: 'Denied notice', accFlood: 'Flood protection',
        acc: { ignored: 'Ignored', ignoredHint: 'Groups where other bots already answer, or another bot\'s number: their commands get no answer at all (no reply, no "unknown command"). Yours neither, there (only /bot -i, and !/command or @bot /command force one).', ignoredUntil: 'until', ignoredKind: { group: 'the whole group', chat: 'this chat', person: 'in any chat' }, unignore: 'Listen again', unignoreAsk: 'Listen again to', noIgnored: 'Nothing ignored: the bot listens to every chat.', addIgnore: 'Ignore', pickIgnore: 'Pick a group or a person.',  botTitle: 'The bot (/bot -on, -off, -denied, -flood)', admins: 'Admins (/bot +a)', adminsHint: 'They use every command, except the ones only for you (the owner).', noAdmins: 'No extra admin: only you.', addAdmin: 'Add admin', removeAdmin: 'Remove admin', removeAdminAsk: 'Remove the admin', pickPerson: 'Pick a person (not a group).',
            users: 'Users (/bot +u)', usersHint: 'Who uses the common commands, in any chat, a whole group or a person only in a group; each with its own rule of commands (+cmd) and usage limits (+limit).', everyone: 'Everyone uses the common commands (no list)', everyoneTitle: 'Who uses the bot', everyoneOnAsk: 'Everyone (in any chat) will use the common commands. Turn it on?', everyoneOffAsk: 'Only the list below will use the common commands (it starts empty). Turn it off?', everyoneOn: '🌍 Everyone uses the common commands: the list, the rules and the limits only apply with this off.',
            yes: 'Yes', no: 'No', addUser: 'Add user', editUser: 'Edit user', removeUser: 'Remove user', removeUserAsk: 'Remove the user', noUsers: 'No user: only you and the admins use the commands.', unknownGroup: 'group',
            reset: 'Reset', resetAsk: (n) => `Remove the ${n} user(s) and their limits (/bot -reset)? The admins and the on/off stay.`,
            colWho: 'Who', colWhere: 'Where', colRule: 'Commands', colLimits: 'Limits', colCan: 'Can use', anyChat: 'any chat', wholeGroup: 'the whole group', onlyIn: 'only in',
            ruleAll: 'All the common ones', ruleOnly: 'Only these', ruleExcept: 'All except these', nCommands: (n) => `${n} command(s)`, canUseTitle: (who) => `✅ What ${who} can use`,
            per: { day: 'per day', week: 'per week', month: 'per month' }, periods: { total: 'in total', day: 'per day', week: 'per week', month: 'per month' },
            who: 'Person or group', onlyInGroup: 'Only in this group (optional, a person)', onlyInHint: 'Empty: the person uses it in any chat.', pickWho: 'Pick a person or a group.', pickGroup: 'Pick a group here.',
            onlyHint: 'Only the ones checked. 🔓 are admin commands you can delegate (only with "Only these").', exceptHint: 'Every common command except the ones checked.', delegableHint: 'An admin command you can give to a user', addLimit: 'Add limit',
            levels: 'Commands by level (/bot -lc)', levelUser: 'User: the common ones, for whoever is in +u', levelDelegable: 'Admin, delegable: only admins, or a user with "Only these"', levelAdmin: 'Admin', levelOwner: 'Owner (you)' },
        access: { title: 'Access', password: 'Password', passwordNow: (login) => `Login ${login || '—'}`, change: 'Change the password', current: 'Current password', newPassword: 'New password', changeNote: 'The other sessions are closed, and your private chat and email are told.', wrongCurrent: 'The current password is not right.', changed: '✅ Password changed. The other sessions were closed.', totpTitle: 'Two-step verification', totpIsOn: 'On: the login asks for the 6-digit code of the app.', totpIsOff: 'Off: only the password. /web -2fa off in WhatsApp turns it off.', totpTurnOn: 'Turn it on', totpSteps: ['Open an authenticator app (Google Authenticator, Authy, 1Password...)', 'Add an account by reading this QR Code (or typing the key)', 'Type the 6 digits it shows'], totpSecret: 'Key:', totpCode: 'Code of the app', totpConfirm: 'Turn on', wrongCode: 'That code is not right (or it expired): try the next one.', totpOn: '✅ Two-step verification is on: the next login asks for the code.' },
        mail: { title: 'Email', intro: 'The SMTP that sends the QR Code, the alerts and the backups, and the IMAP of /bot -flush-email. Saved here, in the database: no file to edit. Use an app password; port 465 (SSL) or 587 (STARTTLS).', presets: 'Fill in:', test: '🔌 Test the connection', send: '✉️ Send a test email', testing: 'Testing…', works: '✅ The SMTP accepted the login (nothing was sent).', sent: '✅ Sent: check the inbox of the recipient.', envNote: 'A QRCODE_EMAIL_* in config/default.env wins over these (🔧): the boot says which.' },
        mailSmtp: 'SMTP', mailWho: 'Sender, recipient and IMAP', mailUse: 'What goes by email',
        setupMail: { title: 'Email', intro: 'The bot emails you the WhatsApp QR Code when it needs pairing again, the alerts (crash, outage) and the backups. Pick your provider, use an app password, and test it.', host: 'SMTP server', port: 'Port', user: 'Login (your email)', pass: 'App password', to: 'Who receives', from: 'Sender (optional: the SMTP login)', imap: 'IMAP server (optional: /bot -flush-email)', qr: 'Send the WhatsApp QR Code by email', more: 'More: the sender and the IMAP', save: 'Save and continue', skip: 'Skip for now', saving: 'Saving…', envIntro: (names) => `config/default.env already sets ${names}: it wins over what you type here.`, useDatabase: 'Use the ones of this page (ignore config/default.env)', envIgnored: 'config/default.env is ignored: what is here wins (zapbot.email.overrideEnv).' },
        setupWhatsApp: { title: 'WhatsApp', ready: '🟢 WhatsApp is already paired: nothing to do here.', pairing: 'Read the QR Code with the phone of the bot number: Health shows it and follows it.', open: 'Open the QR Code', next: 'Continue' },
        mailEnv: { title: 'config/default.env', intro: (names) => `Set in config/default.env: ${names}. They win over this page (🔧).`, ignored: 'config/default.env is ignored: this page wins.', toggle: 'Use the ones of this page (ignore config/default.env)' },
        updated: (v) => `🔄 ZapBot was updated (${v}): reload`,
        sched: { run: 'Test now: build it as it will go out (nothing is sent)', title: (text) => `🧪 Test · ${text}`, running: 'Running its {/commands}, as at the scheduled time…', goesTo: 'Goes to', when: 'Next', message: 'What goes out', onlyMedia: 'Only the media of its {/commands}', nothingSent: (ms) => `Nothing was sent: the {/commands} ran for real (${ms} ms), as at the scheduled time, and their replies were kept.`, failures: 'Commands that failed', slashText: (braces) => `It starts with /: it goes out as text and does not run (the bot never runs what it sends itself). To run a command, put it in braces: ${braces}`, again: '↻ Run again', formTest: '🧪 Test' },
        soundSticker: 'A sticker with sound: click to play it',
        gal: { nav: 'Media', colChat: 'chat', colSize: 'size', colFiles: 'files', subtitle: 'Every picture, video, audio, sticker and document the bot kept', kinds: { image: 'Photos', video: 'Videos', audio: 'Audios', sticker: 'Stickers', document: 'Documents' }, all: 'All', allChats: 'Every chat', period: { 7: '7 days', 30: '30 days', 90: '90 days', 0: 'Always' }, total: (n, size) => `${n} files · ${size}`, chats: 'The chats that take the most space', empty: 'No media here.', open: 'Open in the chat', download: 'Download', remove: 'Delete', removeText: 'The file leaves the disk; the message stays in the history, with its media missing.', removeSelected: (n) => `Delete ${n} file${n === 1 ? '' : 's'}`, selectAll: (n) => `Select all (${n})`, deleteAll: (n) => `Delete all (${n})`, deleteAllText: (n) => `The ${n} file${n === 1 ? '' : 's'} of this filter (not only the ones on the screen) leave the disk; the messages stay in the history, with their media missing.`, freed: (size) => `${size} freed`, select: 'Select', selected: (n) => `${n} selected`, deleted: 'deleted', prev: 'Previous (←)', next: 'Next (→)', fromMe: 'you', grid: 'Grid', list: 'List', search: 'Search the name, the caption or the chat', same: '🧬 The same', sameTitle: 'Group the files that are the same (same content)', cols: { name: 'Name', size: 'Size', mime: 'Type', date: 'Date', chat: 'Chat', expires: 'Leaves' }, sortHint: 'Click to sort', expiresIn: (ago) => `leaves ${ago}`, expiresNext: 'in the next cleanup', expiresTitle: (when) => `The cleanup takes it on ${when} (cache.messageMediaRetentionDays; a deleted one: cache.revokedRetentionDays)`, linked: 'A joined copy: the same file as others (hard link)', dupes: (n, copies, size) => `${n} file${n === 1 ? '' : 's'} with copies · ${copies} messages · ${size} to free`, noDupes: 'No two files are the same here. 🎉', join: (size) => `🔗 Join the copies (frees ${size})`, joinAll: (size) => `🔗 Join them all (frees ${size})`, joinText: 'Each copy becomes a hard link of the oldest one: the space is freed and every message keeps its media (the cleanup still takes each one on its own date).', joined: (n, size) => `${n} copies joined, ${size} freed.`, alreadyJoined: '✅ already one file', copies: (n) => `× ${n}`, disk: (size) => `${size} on disk (the joined copies count once)`, shown: (n, total) => `${n} of ${total}`, mime: 'Type', withSound: 'With sound', withoutSound: 'Without sound' },
        snd: { tab: 'Sounds', title: 'Sounds of /sound', subtitle: 'The sound library of the /sound command: the sound of the stickers (/sticker -a <name>). What changes here, WhatsApp sees at once.', count: (n) => `${n} sound${n === 1 ? '' : 's'}`, empty: 'No sound yet. Add a file, record one here, or reply to an audio in WhatsApp with /sound -a <name>.', upload: 'Add a file', uploadTitle: 'Any audio or video: the sound keeps at most 30 s of it, cut as you choose', record: 'Record', recording: (s) => `Stop (${s} s)`, recordNeedsHttps: 'Recording needs the page on HTTPS (or localhost) and the microphone allowed', search: 'Search the name or the description', play: 'Play', pause: 'Pause', edit: 'Edit', editTitle: (name) => `Edit · ${name}`, addTitle: 'New sound', name: 'Name', nameHint: 'letters, digits, _ and - (a space becomes -)', desc: 'Description', cut: 'Cut', cutHint: 'Drag on the wave to pick the piece; click to hear from there', start: 'Start (s)', end: 'End (s)', whole: 'Whole', volume: 'Volume', fadeIn: 'Fade in', fadeOut: 'Fade out', speed: 'Speed', reverse: 'Backwards', preview: 'Hear the preview', stop: 'Stop', over30: 'Only the first 30 s go in the sticker', noWave: 'The browser could not draw the wave of this file: type the cut in seconds.', copy: 'Copy the command', copied: (cmd) => `Copied: ${cmd}`, duplicate: 'Duplicate', duplicateTitle: (name) => `Duplicate · ${name}`, newName: 'New name', remove: 'Remove', removeText: (name) => `The sound "${name}" (and its original) is deleted. A sticker already sent keeps its sound.`, restore: 'Restore the original', restoreText: (name) => `Undoes every edit of "${name}": the audio goes back to how it was saved.`, edited: 'edited', editedTitle: 'Edited here: the original is kept, and "Restore" brings it back', sendMe: 'Send to me', sendMeTitle: 'As a voice note, in your private chat', sticker: 'Test as a sticker', stickerTitle: 'A sticker with its name and this sound, in your private chat', sent: 'Sent to your private chat.', stickerFallback: 'Sent: your WhatsApp does not take sound stickers yet, so the audio went right after it.', download: 'Download', saving: 'Saving…', backToMedia: 'All media', usage: 'In WhatsApp' },
        health: { nav: 'Health', subtitle: 'How the bot is doing right now', verdict: { ok: '✅ All good', warn: '⚠️ Worth a look', bad: '🚨 Something is wrong' }, problems: { whatsapp: 'WhatsApp is not connected', loops: 'a periodic check is stuck', eventLoop: 'the bot is slow to answer (event loop)', errors: 'errors in the last 15 minutes' }, whatsapp: 'WhatsApp', wa: { ready: '🟢 Connected', connecting: '⏳ Connecting', down: '🔴 Down', restarting: '🔄 Restarting', pairing: '📲 Waiting to be paired' }, pair: { title: '📲 Pair WhatsApp', steps: ['On the phone with the bot number, open WhatsApp', 'Settings (⋮ on Android) › Linked devices', 'Link a device, and point the camera at this code'], code: (n, time) => `Code #${n} · ${time}`, renews: 'WhatsApp renews the code about every 20 s: this page follows it. Once read, this card turns into 🟢 Connected.', warning: '🔒 This code links a device to the account: whoever reads it gets the account. Each one shown here goes to the log, with the address that opened it.', bar: '📲 WhatsApp needs to be paired: read the QR Code in Health', open: 'Open', logout: '🔌 Disconnect (logout)', logoutTitle: '🔌 Disconnect WhatsApp', logoutText: 'The bot leaves the linked devices of the account and a new QR Code shows up here, to pair again (the same number or another one). Until it is read, the bot does not answer, nor sends the schedule, the alerts or the monitor.', logoutAsk: 'Disconnect now?', logoutDone: 'Disconnecting… the new QR Code shows up here in a few seconds.' }, since: (ago) => `since ${ago}`, outage: 'Last drop', attempts: 'Failed attempts', paused: '⏸️ the bot is paused (/bot -pause)', process: 'Process', uptime: 'Up since', memory: 'Memory (RSS)', heap: 'JS heap', load: 'Load (1, 5, 15 min)', host: 'Free memory of the host', eventLoop: 'Event loop delay', mean: 'mean', p99: 'p99', max: 'max', loops: 'Periodic checks', loopIdle: 'idle', loopRunning: (ago) => `running ${ago}`, loopStuck: (ago) => `🚨 stuck, running ${ago}`, runs: (n) => `${n} round${n === 1 ? '' : 's'}`, lastRound: (ms, ago) => `last: ${ms} ms, ${ago}`, never: 'not run yet', regex: 'Regex worker (/watch, searches)', queueLabel: 'Waiting', missedLabel: 'Answered "no match"', queue: (n, max) => `${n} waiting (limit ${max})`, urgent: (n) => `${n} urgent`, regexRun: (n) => `${n} batches run`, regexMissed: (full, slow) => `${full} refused (queue full) · ${slow} past the deadline`, models: { title: 'Local models (/stt, /tts)', downloading: 'downloading in the background', failed: 'the download failed (see the log)', unknown: 'does not exist (see the log)', image: 'in the image', summary: (c) => `The others: ✅ ${c.ready} ready · ⬇️ ${c.downloading} downloading · ⏳ ${c.waiting} waiting${c.failed ? ` · ⚠️ ${c.failed} failed` : ''}`, available: (n) => `${n} available: the log lists them at startup` }, errors: 'Last errors of the log', noErrors: 'No error since the start. 🎉', auto: 'Updates every 10 s', version: 'Version' },
        cmdlog: { tab: 'Commands', keep: 'Keep for', keepDays: (n) => (n ? `${n} days` : 'forever'), keepHint: 'commandLog.days: the daily cleanup takes what is older (0: keep forever)', keepSave: 'Save', keepSaved: (n) => (n ? `Kept for ${n} days.` : 'Kept forever.'), clear: 'Clear', clearTitle: 'Clear the log of the commands', clearWhat: 'What', clearShown: (n) => `What this screen shows (${n})`, clearOlder: 'Older than', clearAll: (n) => `Everything (${n})`, clearDays: 'days', clearText: (n) => `${n} row${n === 1 ? '' : 's'} will be deleted. There is no undo; the commands themselves and the messages are not touched.`, clearNone: 'Nothing to delete.', cleared: (n) => `${n} row${n === 1 ? '' : 's'} deleted.`, stored: (n) => `${n} in the database`,  status: 'Status', title: 'Commands', subtitle: 'Every command that reached the bot: who, where, when, how long it took, and whether it ran, failed or was refused', period: { 1: 'Today', 7: '7 days', 30: '30 days', 90: '90 days' }, statuses: { ok: '✅ Ran', error: '❌ Failed', denied: '🚫 Denied', ignored: '🙈 Ignored', invalid: '❓ Invalid', flood: '🌊 Flood', limit: '⛔ Limit', help: '❔ Help' }, statusHint: { ok: 'Ran to the end', error: 'Ran and answered an error (❌, ⚠️, the usage) or threw', denied: 'Above the level of who typed, out of their commands (/bot +cmd) or an option they cannot use', ignored: 'Someone outside bot.users: the bot stayed quiet', invalid: 'An unknown option, a broken pipe or a command not implemented', flood: 'The same command repeated too fast (bot.flood)', limit: 'The usage limit was over (/bot +limit)', help: 'Asked for the help (-h)' }, all: 'All', allCommands: 'Every command', search: 'Search the text, the chat or the person', total: (n) => `${n} command${n === 1 ? '' : 's'}`, cards: { total: 'Commands', ok: 'Ran', refused: 'Refused', errors: 'Failed', avg: 'Average time', people: 'People' }, top: 'Most used', topHint: 'Count · ✅ ran · 🚫 refused · ❌ failed · average and slowest time', people: 'Who uses the most', chats: 'Where', hours: 'By hour of the day', days: 'By day', slowest: 'The slowest', cols: { when: 'When', who: 'Who', where: 'Where', command: 'Command', status: 'Status', time: 'Time' }, group: 'group', private: 'private', you: 'you', empty: 'No command in this period.', retention: (days) => `Kept for ${days} days (commandLog.days)`, filterBy: 'Click to filter by it' },
        push: { title: '📲 This device', install: '⬇️ Install the app', installed: 'Installed as an app', installHint: 'In Safari: Share → Add to Home Screen', on: '🔔 Notify me here', off: '🔕 Stop notifying here', test: 'Send a test', enabled: '✅ Done: the notices of the bot come to this device too (Settings → 📲 picks which).', testSent: 'Sent: it shows up in a few seconds.', kinds: { monitor: '👀 a monitored contact came online', watch: '🔎 a /watch match', price: '📈 a price alert', web: '🌐 an access to this page', connection: '📲 WhatsApp needs to be paired (the QR Code)', away: '🚨 an URGENT message while you are away (/away)' }, devices: (n) => `${n} device${n === 1 ? '' : 's'} get the notices`, needsHttps: 'The notices need the page on https (Tailscale serve, a proxy with a certificate) or on localhost.', unsupported: 'This browser has no push notices.', denied: 'The notices are blocked for this site in the browser: allow them in its settings.', offline: '📴 Offline: the notes you opened are here; the rest comes back with the network.', offlineReady: 'The notes you open stay available offline (never a protected tag).' },
        tryCmd: { check: 'Check', run: '▶️ Test', running: 'Running…', ok: 'ok', unknown: 'does not exist', options: 'options', noInput: 'does not read a pipe', option: (o) => `${o} is not tested here (it changes something)`, command: 'is not tested here (it may change something)', text: 'A text shortcut: its {/commands} run when it is used.', result: (ms) => `What it would answer (${ms} ms), nothing was sent`, nothing: 'It answered nothing.', notRunnable: 'Checked: it is not run here.', voice: 'voice', sticker: 'sticker' },
        ptest: { try: 'Try it with the price now', nextStep: (v) => `The next step: ${v}. Its notice:`, allMet: 'Every step already crossed: no notice left.', nothingSent: 'A try: nothing was sent.', title: 'Preview with the price now', now: 'Now', met: 'already crossed: left out', firstStep: 'The notice of the first step', noMessage: 'No -msg: only the standard notice.', vars: 'Variables', gen: 'Generate steps', from: 'from', to: 'to', every: 'every', fill: 'Fill in the rule', merge: 'Group alike', mergeTitle: 'Group alike alerts', mergeNone: 'No alerts alike: each one has its own coin, direction, message or recipients.', mergeIntro: 'Alerts with the same coin, direction, message and recipients become one ladder (the oldest stays, with every step):', mergeLine: (n, sym, op, steps) => `${n} alerts → ${sym} ${op} ${steps}`, mergeYes: 'Yes, group', fired: 'fired', last: 'last check' },
        wtest: { title: 'Try it on the last messages', none: 'No match in the last messages.', matches: (n, total, since) => `Would match ${n} of the last ${total} messages received${since ? ` (since ${since})` : ''}`, many: 'Many matches: a notice for each one. A narrower rule may be better.', chats: 'Where', cheats: 'Insert', regexHint: 'A text matches anywhere, without case and accents. /regex/i for more.' },
        mon: { nav: 'Monitor', subtitle: 'The contacts of /monitor: when each one was seen, and when they usually are', state: { active: '🟢 Checking', paused: '⏸️ Paused', waiting: '⏳ Waiting for WhatsApp', disabled: '🚫 /monitor is disabled' }, every: (t) => `each contact every ${t}`, count: (n, max) => `${n}/${max} contacts`, alerts: (n) => `${n} with 🔔`, pause: '⏸️ Pause', resume: '▶️ Resume', pauseTitle: 'Pause every check (monitor.enabled), keeping the contacts and the history', resumeTitle: 'Turn the checks back on (monitor.enabled)', add: 'Monitor a contact', contact: 'contact', name: 'name (optional)', alertField: '🔔 notify me when it comes online', filter: 'Filter by name or number', empty: 'Nobody monitored yet. ＋ Add picks a contact of your address book.', none: 'No contact matches.', onlineNow: 'online now', seen: (ago) => `seen ${ago}`, notSeen: 'last seen not known', checked: (ago) => `checked ${ago}`, notChecked: 'not checked yet', next: (when) => `next ${when}`, nextRound: 'next in the coming round', peak: (hours) => `usually seen around ${hours.join(' and ')}`, readings: (n) => `${n} reading${n === 1 ? '' : 's'}`, week: 'Last 7 days', habits: 'When it is seen (weekday × hour)', timesWord: 'times', checkNow: 'Check now (in the next round, ~10 s)', queued: 'Queued: it is checked in the next round.', openChat: 'Open the chat', alertOn: 'Notifies you when it comes online: click to turn off', alertOff: 'Does not notify: click to be told when it comes online', removeTitle: 'Stop monitoring', removeText: (name) => `${name} leaves the monitor, with the history of what was read.`, risk: '⚠️ More contacts and short intervals may contribute to a WhatsApp block; no interval guarantees safety.', presence: { 1: 'online', 0: 'offline', null: 'online hidden or not read yet' }, now: 'now', weekAgo: '7 days ago', online: '⏱️ Online (last 7 days)', onlineToday: (t) => `${t} today`, onlineWeek: (t) => `${t} in 7 days`, onlineAvg: (t) => `${t} per visit`, noSessions: 'No online time seen yet: it shows the contacts that do not hide it, from the checks of now on.', sessionTip: (from, to, open) => `${from} → ${open ? 'still online' : to}`, together: '🤝 Online together', togetherHint: 'Both online at the same time in the last 7 days (a coincidence of times, not proof that they talked)', togetherNone: 'No two monitored contacts were online at the same time in the last 7 days.', togetherNow: '🟢 together now', times: (n) => `${n} time${n === 1 ? '' : 's'}`, lastTogether: (ago) => `last ${ago}`, notifyHere: '📲 Notify on this device' },
        home: 'Home', awayNav: 'Away', forwardNav: 'Forwarding', groupsNav: 'Groups', flowsNav: 'Flows', cryptoNav: 'Crypto', financeNav: 'Finance', watchNav: 'Watch', watch: 'Watch',
        hl: { unknownCommand: 'unknown command', unknownOption: 'this command has no such option', unclosedQuote: 'quote not closed', unclosedBrace: '{ not closed', unopened: '} without {', shortcut: 'a shortcut (/alias)', disabled: 'command turned off' },
        docsOf: (cmd) => `${cmd} in the documentation`,
        chatsFailed: 'The chats could not be loaded.',
        notRobot: "I'm not a robot", notRobotFirst: 'Check "I\'m not a robot".', notRobotFailed: 'The robot check failed: try again.',
        captchaFirst: 'Type the characters of the image.', captchaFailed: 'The characters did not match: try the new image.',
        captchaType: 'The characters of the image', captchaNew: 'Another image',
        pageHint: {
            history: '💬 Every conversation the bot saw, like WhatsApp Web, with the deleted and edited messages marked. Search a chat on the left, or every chat at once.',
            notes: '📝 The notes saved with /notes, by #tag, for any chat; a tag can have a password, and a note can have a reminder (-alert).',
            aliases: '⚡ Shortcuts: a short /name for a command with its arguments, or for a text with several {/commands}. Whoever runs one needs the permission of the commands it calls. In WhatsApp: /alias.',
            schedule: '⏰ What the bot does at the time set: sends a message (here, to a contact, a group or a number) or runs a command, once or repeating. In WhatsApp: /cron.',
            stats: '📊 Who talks the most in each chat, who deletes and edits the most, the busiest hours and days, in the period picked. In WhatsApp: /stats.',
            watch: '🔎 Watches the messages the bot receives (groups, private chats and channels) for the text or /regex/ of each rule. A match warns you in your private chat, or the people of the rule, and shows up in the latest hits below. In WhatsApp: /watch.' }, navHistory: 'Messages', notes: 'Notes', alerts: 'Alerts', aliases: 'Shortcuts', schedule: 'Schedule', stats: 'Stats', settings: 'Settings',
        filter: 'Filter', rows: (n) => `${n} ${n === 1 ? 'row' : 'rows'}`, empty: 'Nothing here.', readOnly: 'Changes here use the same checks as the commands.', periodLabel: 'Period',
        sec: { price: 'Price alerts (/stocks, /crypto)', watch: 'Watch rules (/watch)', watchRecent: 'Latest hits', monitor: 'Monitored contacts (/monitor)', aliases: 'Shortcuts (/alias)', schedule: 'Scheduled (/cron)', days: 'Messages per day', hours: 'Messages per hour', chats: 'Chats with the most messages', people: 'People who talk the most', settings: 'Settings (/set)' },
        sortHint: 'Click to sort (again: the other way; a third time: the original order)',
        col: { when: 'when', chat: 'chat', who: 'who', 'read at': 'read at', source: 'source', name: 'name', contact: 'contact' }, refresh: 'Refresh', working: 'Working… wait until it finishes',
        storage: 'Storage', total: 'Total', database: 'Database', media: 'Media', notesFiles: 'Notes', contacts: 'Contact photos', backups: 'Backups', temporary: 'Temporary', models: 'STT/TTS models', modelsApart: (size, all) => `STT/TTS models: ${size}, out of the bar and of the total (fixed files, they do not grow with use) · ${all} on disk in all ·`, modelsSee: 'see in Health',
        files: (n) => `${n} file${n === 1 ? '' : 's'}`, backupsCount: (n) => `${n} backup${n === 1 ? '' : 's'}`,
        counts2: 'What the bot keeps', chatsCount: 'Chats', messagesCount: 'Messages', deletedCount: 'Deleted', editedCount: 'Edits', reactionsCount: 'Reaction changes', withMedia: 'With media', notesCount: 'Notes', tagsCount: 'Tags', protectedCount: 'Protected tags',
        span: 'History span', retention: 'Retention', retText: 'Text of common messages', retMedia: 'Media of common messages', retDeleted: 'Deleted', retEdited: 'Edited', retReactions: 'Reactions',
        days: (n) => `${n} days`, topChats: 'Chats with the most messages',
        notesTitle: 'Notes', allNotes: 'All notes', noTag: '(no tag)', searchNotes: 'Search the notes', exportPdf: 'Export PDF', exportAll: 'Export all (PDF)',
        locked: 'Protected tag (encrypted)', lockedHint: 'Type the password of this tag to read it here. The key stays only in this login, and it locks again after a while without use.',
        unlock: 'Unlock', lockNow: 'Lock now', wrongTag: 'Wrong password.', tagBlocked: (m) => `Too many attempts: try again in ${m} min.`,
        noNotes: 'No notes here.', alertAt: 'alert', openImage: 'Open', lockedNote: 'locked', tagsCount2: (n) => `${n} notes`, pdfSkipped: (list) => `Not included (locked): ${list}`, pdfNone: 'Nothing to export (the tag is locked or empty).'
    },
    pt: {
        contact: {
            title: 'Dados do contato', phone: 'Telefone', about: 'Recado', profileName: 'Nome de perfil',
            businessName: 'Nome comercial', business: 'Conta comercial', description: 'Descrição comercial',
            saved: 'Salvo nos contatos', blocked: 'Bloqueado', verified: 'Selo de verificação',
            yes: 'Sim', no: 'Não', unknown: 'Indisponível', close: 'Fechar',
            lastStatus: 'Último Status salvo', lastSeen: 'Visto por último pelo monitor',
            failed: 'Não foi possível carregar os dados do contato.'
        },
        user: 'Login', password: 'Senha', enter: 'Entrar', signingIn: 'Entrando…', loginFailed: 'Não foi possível falar com o bot: confira a conexão e tente de novo.', wrong: 'Login ou senha incorretos.', blocked: (m) => `Tentativas demais: tente de novo em ${m} min.`,
        chats: 'Conversas', search: 'Buscar uma conversa ou número', logout: 'Sair', pick: 'Escolha uma conversa à esquerda para ver o histórico.',
        deleted: 'apagada', edited: 'editada', deletedAt: (d) => `apagada em ${d}`, editedAt: (d) => `editada em ${d}`,
        before: 'antes', after: 'depois', noMessages: 'Nenhuma mensagem neste período.', loading: 'Carregando…',
        history: (name, from, to) => `Histórico de ${name}: ${from} → ${to}`,
        counts: (n, d, e) => `${n} mensagens · ${d} apagadas · ${e} editadas`,
        period: 'Período', from: 'De', to: 'Até', apply: 'Aplicar', all: 'Tudo', today: 'Hoje', days7: '7 dias', days30: '30 dias',
        order: 'Ordem', newestBottom: 'Mais nova embaixo', oldestFirst: 'Mais antiga primeiro', searchMsgs: 'Buscar nas mensagens',
        download: 'Baixar', missing: 'mídia que já saiu do cache', location: 'Localização', you: 'Você', status: 'Status',
        unknownStatusAuthor: 'Autor desconhecido',
        showing: (a, b) => `Mostrando ${a} → ${b}`, more: 'Carregar mais', end: 'Não há mais mensagens.', back: 'Voltar', messages: 'mensagens',
        newestFirst: 'Mais nova primeiro', select: 'Selecionar', exportSelected: (n) => `Exportar selecionadas (${n})`, theme: 'Tema', language: 'Idioma', themeAuto: 'Tema: automático', themeLight: 'Tema: claro', themeDark: 'Tema: escuro',
        add: 'Adicionar', edit: 'Editar', duplicate: 'Duplicar', remove: 'Apagar', reset: 'Voltar ao padrão', save: 'Salvar', cancelled: 'Cancelado', cancel: 'Cancelar', confirmDelete: 'Apagar?', confirmReset: 'Voltar ao valor padrão?', saved: 'Salvo.', actions: 'Ações', protectedSetting: 'mude pelo /set no WhatsApp', secretHint: 'secreto: o valor atual nunca é mostrado',
        fwd: { tab: 'Roteamento de mensagens', title: '↪️ Roteamento de mensagens', hint: 'O que o /bot +f encaminhou: toda mensagem que o bot recebe vai para os destinos, e um reply a ela volta para quem mandou. Clique numa mensagem para abri-la na conversa.',
            today: 'Hoje', week: '7 dias', month: '30 dias', back: 'Respostas devolvidas (30d)', dropped: 'Cortadas pelo limite (30d)', failed: 'Falhas (30d)', queue: 'Fila de e-mail',
            destinations: 'Destinos', privates: 'privados', none: 'Ninguém ainda: /bot +f /Contato/ no WhatsApp, ou o botão.', add: '+ Destino',
            destField: 'Contato, grupo ou e-mail', destPlaceholder: '+5521999990000, alguem@exemplo.com ou o id de um chat', scope: 'Mensagens de', remove: 'Parar de encaminhar para {name} ({scope})?',
            perDay: 'Por dia', senders: 'Quem mais', origins: 'De onde', list: 'Histórico', all: 'Todos', allKinds: 'Todos os status', allDest: 'Todos os destinos', allTypes: 'Todos os tipos',
            empty: 'Nada encaminhado neste período.', prev: '‹ Mais novas', next: 'Mais antigas ›', pageOf: (p, n, total) => `página ${p} de ${n} · ${total}`, last: 'último', nextEmail: 'próximo e-mail',
            kinds: { out: '↪️ encaminhada', back: '↩️ resposta devolvida', dropped: '✂️ cortada pelo limite', failed: '❌ falhou', queued: '⏳ na fila de e-mail', emailed: '📧 enviada por e-mail' },
            col: { when: 'Quando', status: 'Status', from: 'De', to: 'Para', type: 'Tipo', text: 'Mensagem' } },
        statsTitle: 'Estatísticas', kMessages: 'Mensagens', kMedia: 'Com mídia', kDeleted: 'Apagadas', kEdited: 'Edições', kActive: 'Dias com conversa', kAverage: 'Média por dia', kBusiest: 'Dia mais movimentado', kPeak: 'Hora de pico',
        vsPrevious: 'em relação ao período anterior', noData: 'Ainda não há dados neste período.', cPerDay: 'Mensagens por dia', cDeletedEdited: 'Apagadas e editadas por dia', cHours: 'Mensagens por hora do dia',
        cHeat: 'Quando o movimento é maior (dia da semana x hora)', cTypes: 'O que são as mensagens', cChats: 'Conversas com mais mensagens', cPeople: 'Quem mais fala',
        text: 'texto', mediaWord: 'mídia', weekdays: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], msgsWord: 'mensagens', share: 'do total',
        cannotShow: 'não foi possível mostrar esta mensagem', phTag: 'viagens', phTagDesc: 'lugares para conhecer', phNoteTag: 'ideias', envForced: (env) => `Decidido pela variável ${env} (config/default.env), que tem prioridade sobre este setting`, noticeOn: 'Desligado: clique para ligar', noticeOff: 'Ligado: clique para desligar', flag: { quiet: ['Silencioso (-q): clique para responder normalmente', 'Responde normalmente: clique para silenciar (-q)'], ownerOnly: ['Só você (-p): clique para liberar a todos', 'Todos podem usar: clique para deixar só para você (-p)'] }, runOn: 'Ativo: clique para pausar', runOff: 'Pausado: clique para retomar', clearHistory: 'Limpar o histórico desta conversa', clearBtn: 'Limpar', clearTitle: (name) => `Limpar o histórico · ${name}`, clearInfo: (r) => `${r.removed} mensagens serão apagadas (com a mídia). ${r.kept} ficam: as apagadas, as editadas e as com reações, com o que tinham antes.`, clearNothing: 'Nada a apagar: toda mensagem daqui é apagada, editada ou tem reação.', clearEmpty: 'Esta conversa não tem mensagens no banco.', cacheBtn: 'Limpar', deleteNote: 'Apagar a nota', selectAll: 'Selecionar todas', deleteSelected: (n) => `Apagar selecionadas (${n})`, confirmDeleteMany: (n) => `Apagar as ${n} nota(s) selecionada(s)? Não dá para desfazer.`, selectNote: 'Selecionar para apagar', notice: 'Aviso', spy: { nav: 'Show', subtitle: 'O que o /show guarda: as apagadas, as editadas, as reações, os status e os canais', kinds: { deleted: 'Apagadas', edited: 'Editadas', reactions: 'Reações', status: 'Status', channels: 'Canais' }, alerts: 'Avisos no seu privado', alertOn: 'Ligado: clique para desligar', alertOff: 'Desligado: clique para ligar', people: 'Quem mais apaga, edita e reage', nobody: 'Ninguém ainda.', search: 'Busque no texto, na conversa ou na pessoa', empty: 'Nada aqui.', mute: 'Silenciar esta pessoa (/mute)', unmute: 'Tirar o silêncio (/unmute)', muted: 'silenciada', removeTitle: 'Tirar do cache', removeText: 'O bot esquece este item (e a mídia dele); o WhatsApp não é tocado.', removed: 'tirou', media: 'Abrir a mídia', openChat: 'Abrir a conversa nesta mensagem', mutedCount: (n) => `${n} silenciadas`, selectAll: 'Todas', selectOne: 'Selecionar', selectHint: 'Clique nos itens para selecioná-los (Shift+clique: um intervalo)', selected: (n) => `${n} selecionado${n === 1 ? '' : 's'}`, removeSelected: (n) => `Tirar ${n} ${n === 1 ? 'item' : 'itens'} do cache` }, cacheClean: 'Limpar o cache (/cache)', cacheRetention: 'O que passou da retenção (/cache -clean)', cachePick: 'Marque pelo menos um.', cacheAll: 'Tudo (/cache -all): todas as mensagens (inclusive apagadas, editadas e com reações), mídias, temporários e backups', cacheAllWarning: '⚠️ Tudo leva o histórico inteiro de todas as conversas e os backups também: não tem como desfazer. As notas ficam sempre.', flushAll: 'Limpar o histórico de todas as conversas', flushBtn: 'Limpar todas as conversas', flushEmpty: 'Não há mensagens no banco.', flushWarning: (n) => `⚠️ Isto limpa o histórico de todas as ${n} conversas de uma vez, não só de uma. Não tem como desfazer (só por um /backup).`, clearAll: (n) => `Apagar tudo (${n}), inclusive as apagadas, as editadas e as com reações, com a mídia delas`, webPanel: 'Interface web', webAt: 'Abra em', webAccess: 'Acesso', webLogin: 'Login e sessão', webScreen: 'Tela', webAlerts: 'Avisos', notSet: 'não definido', needsRestart: 'Vale quando o bot reiniciar', restSettings: 'Todos os outros settings', protectedHere: 'Mude com o /set no WhatsApp',  meBtn: 'Eu (meu privado)', watchedBy: '/watch', openInHistory: 'Abrir no histórico, nesta mensagem', presenceSource: 'presença do WhatsApp · horário não confirmado', newTag: 'Nova tag', newNote: 'Nova nota', editTagBtn: 'Editar a tag', copyTag: 'Duplicar a tag', copyTagInfo: (n) => `As ${n} nota${n === 1 ? '' : 's'} (e os arquivos) vão como cópia para a nova tag, sem os alertas.`, moveNote: 'Mover para outra tag', copyNote: 'Copiar para outra tag', duplicateNote: 'Duplicar a nota', moveTag: 'Mover todas as notas para outra tag', moveTagInfo: (n) => `As ${n} nota${n === 1 ? '' : 's'} vão para a tag que você escolher (se ela já tem notas, as duas se juntam).`, copyNoteInfo: 'A cópia leva o texto e o arquivo, sem o alerta.', pickTag: 'Tag', orNewTag: 'ou uma tag nova', removeTag: 'Remover a tag', confirmRemoveTag: 'Remover esta tag (ela não tem notas)?', removeTagWithNotes: 'Remover a tag e tudo dentro dela', removeTagInfo: (n) => `${n} nota${n === 1 ? '' : 's'} (e a mídia delas) serão apagadas, junto com a descrição e o cadeado da tag, se houver.`, historyBtn: 'Histórico', loadingHistory: 'Carregando o histórico…', searchContact: 'Busque um contato ou grupo (nome ou número) ou digite um e-mail', pickContact: 'Busque o contato (nome ou número)', noMatches: 'Nenhum contato encontrado', privateChat: 'Vazio: vai para o seu privado', useEmail: (email) => `✉️ Usar ${email}`, updatedAt: (time) => `atualizado às ${time}`, noHistory: 'Nada registrado ainda.', removeReading: 'Remover esta leitura', historyOf: (name, total) => `${name} · ${total}`, securityChanged: (who) => `🔒 o código de segurança de ${who ?? 'um participante'} mudou`, systemNotice: (text) => `ℹ️ ${text ?? 'aviso do WhatsApp'}`, loadMore: 'Carregar mais', noMore: 'Não há mais mensagens.', loadingFor: (name) => `Carregando ${name}…`, loadingStats: 'Carregando as estatísticas…', loadingHome: 'Carregando…', statsOverview: 'Estatísticas', last30: 'últimos 30 dias', seeAllStats: 'Ver todas as estatísticas',
        code: 'Código de 6 dígitos', quotedGone: 'mensagem fora do banco', searchAll: 'Buscar em todas as mensagens', searchResults: (n) => `${n} resultados`, exportChat: 'Exportar PDF', reacted: 'reação', removedReaction: 'removida', reactionHistory: 'Histórico de reações',
        reactionChanged: 'Alterou a reação', reactionRemoved: 'Removeu a reação', autoRefresh: 'Mensagens novas',
        setup: { title: 'Bem-vindo ao ZapBot', intro: 'Escolha o login e a senha desta página. Leva um minuto, e o resto está nos Primeiros passos.', steps: ['Seu acesso', 'E-mail', 'WhatsApp', 'O resto'], login: 'Login', password: 'Senha', passwordHint: 'mínimo 12 caracteres', repeat: 'Repita a senha', show: 'Mostrar a senha', create: 'Criar meu acesso', mismatch: 'As duas senhas estão diferentes.', linkExpired: 'Este link já foi usado ou expirou. Peça um novo: /web -setup no seu privado, ou reinicie o bot.', note: 'O link do log vale uma vez: depois disto, ele não existe mais. A senha fica guardada só como hash.', missing: 'Este ZapBot ainda não tem login. Abra o link que o bot mostrou no log ao iniciar: ele vale uma vez, por 24 h.', missingWhatsApp: 'Já pareado? /web -setup no seu privado do WhatsApp manda um link novo.', strength: ['curta demais', 'fraca', 'razoável', 'boa', 'forte'] },
        onboarding: { title: 'Primeiros passos', progress: (done, total) => `${done} de ${total} feitos`, hide: 'Esconder (volta depois de uma nova configuração)', addressNow: (url) => `Agora aparece ${url}: no Docker, preencha o ZAPBOT_WEB_URL (ou o zapbot.web.url) para os links (o do QR Code também) abrirem de outros aparelhos.`, steps: { login: ['Seu acesso', 'Login e senha criados.', ''], whatsapp: ['Parear o WhatsApp', 'Leia o QR Code com o celular do número do bot, aqui mesmo na Saúde.', 'Abrir o QR Code'], address: ['O endereço da web', 'O endereço para onde os links apontam.', 'Conferir'], email: ['E-mail (opcional)', 'O QR Code, os alertas e os backups por e-mail: SMTP e IMAP, salvos aqui (sem arquivo para editar).', 'Configurar o e-mail'], twoFactor: ['Verificação em duas etapas', 'Um código de 6 dígitos de um app autenticador no login.', 'Ligar'], push: ['Avisos neste aparelho', 'Um contato online, uma ocorrência do /watch, um alerta de preço, o WhatsApp pedindo pareamento: mesmo com a página fechada.', 'Ligar'], users: ['Quem pode usar o bot', 'Por enquanto, só você: libere pessoas ou grupos (bot.users).', 'Escolher'] } },
        stabs: { general: 'Geral', ai: 'IA', voice: 'Voz', finance: 'Finanças', data: 'Dados', away: 'Ausência', flows: 'Fluxos', web: 'Web', email: 'E-mail', integrations: 'Integrações', users: 'Usuários e permissões', debug: 'Debug', changed: 'Alterados',
            elsewhere: 'Cada assunto tem sua aba acima, com ferramentas (testar a chave da IA, ouvir a voz, testar os RPCs, quanto uma retenção libera...):', matches: (n) => `${n} encontrado(s)` },
        accBot: 'O bot', accDenied: 'Aviso de negado', accFlood: 'Proteção contra flood',
        acc: { ignored: 'Ignorados', ignoredHint: 'Grupos onde outros bots já respondem, ou o número de outro bot: os comandos deles ficam sem resposta nenhuma (nem "comando desconhecido"). Nem os seus, ali (só o /bot -i, e o !/comando ou @bot /comando força um).', ignoredUntil: 'até', ignoredKind: { group: 'o grupo inteiro', chat: 'este chat', person: 'em qualquer chat' }, unignore: 'Voltar a escutar', unignoreAsk: 'Voltar a escutar', noIgnored: 'Nada ignorado: o bot escuta todos os chats.', addIgnore: 'Ignorar', pickIgnore: 'Escolha um grupo ou uma pessoa.',  botTitle: 'O bot (/bot -on, -off, -denied, -flood)', admins: 'Admins (/bot +a)', adminsHint: 'Usam todos os comandos, menos os que são só seus (o dono).', noAdmins: 'Nenhum admin extra: só você.', addAdmin: 'Adicionar admin', removeAdmin: 'Tirar admin', removeAdminAsk: 'Tirar o admin', pickPerson: 'Escolha uma pessoa (não um grupo).',
            users: 'Usuários (/bot +u)', usersHint: 'Quem usa os comandos comuns, em qualquer chat, um grupo inteiro ou uma pessoa só num grupo; cada um com a sua regra de comandos (+cmd) e limites de uso (+limit).', everyone: 'Todos usam os comandos comuns (sem lista)', everyoneTitle: 'Quem usa o bot', everyoneOnAsk: 'Todo mundo (em qualquer chat) vai usar os comandos comuns. Ligar?', everyoneOffAsk: 'Só a lista abaixo vai usar os comandos comuns (ela começa vazia). Desligar?', everyoneOn: '🌍 Todos usam os comandos comuns: a lista, as regras e os limites só valem com isto desligado.',
            yes: 'Sim', no: 'Não', addUser: 'Adicionar usuário', editUser: 'Editar usuário', removeUser: 'Tirar usuário', removeUserAsk: 'Tirar o usuário', noUsers: 'Nenhum usuário: só você e os admins usam os comandos.', unknownGroup: 'grupo',
            reset: 'Zerar', resetAsk: (n) => `Tirar os ${n} usuário(s) e os limites deles (/bot -reset)? Os admins e o liga/desliga ficam.`,
            colWho: 'Quem', colWhere: 'Onde', colRule: 'Comandos', colLimits: 'Limites', colCan: 'Pode usar', anyChat: 'qualquer chat', wholeGroup: 'o grupo inteiro', onlyIn: 'só em',
            ruleAll: 'Todos os comuns', ruleOnly: 'Apenas estes', ruleExcept: 'Todos, menos estes', nCommands: (n) => `${n} comando(s)`, canUseTitle: (who) => `✅ O que ${who} pode usar`,
            per: { day: 'por dia', week: 'por semana', month: 'por mês' }, periods: { total: 'no total', day: 'por dia', week: 'por semana', month: 'por mês' },
            who: 'Pessoa ou grupo', onlyInGroup: 'Só neste grupo (opcional, para uma pessoa)', onlyInHint: 'Vazio: a pessoa usa em qualquer chat.', pickWho: 'Escolha uma pessoa ou um grupo.', pickGroup: 'Escolha um grupo aqui.',
            onlyHint: 'Só os marcados. 🔓 são comandos de admin que você pode delegar (só com "Apenas estes").', exceptHint: 'Todos os comandos comuns, menos os marcados.', delegableHint: 'Um comando de admin que você pode dar a um usuário', addLimit: 'Adicionar limite',
            levels: 'Comandos por nível (/bot -lc)', levelUser: 'Usuário: os comuns, para quem está em +u', levelDelegable: 'Admin, delegáveis: só admins, ou um usuário com "Apenas estes"', levelAdmin: 'Admin', levelOwner: 'Dono (você)' },
        access: { title: 'Acesso', password: 'Senha', passwordNow: (login) => `Login ${login || '—'}`, change: 'Trocar a senha', current: 'Senha atual', newPassword: 'Nova senha', changeNote: 'As outras sessões são encerradas, e o seu privado e o e-mail são avisados.', wrongCurrent: 'A senha atual não confere.', changed: '✅ Senha trocada. As outras sessões foram encerradas.', totpTitle: 'Verificação em duas etapas', totpIsOn: 'Ligada: o login pede o código de 6 dígitos do app.', totpIsOff: 'Desligada: só a senha. /web -2fa off no WhatsApp desliga.', totpTurnOn: 'Ligar', totpSteps: ['Abra um app autenticador (Google Authenticator, Authy, 1Password...)', 'Adicione uma conta lendo este QR Code (ou digitando a chave)', 'Digite os 6 dígitos que ele mostrar'], totpSecret: 'Chave:', totpCode: 'Código do app', totpConfirm: 'Ligar', wrongCode: 'Esse código não confere (ou expirou): tente o próximo.', totpOn: '✅ Verificação em duas etapas ligada: o próximo login pede o código.' },
        mail: { title: 'E-mail', intro: 'O SMTP que manda o QR Code, os alertas e os backups, e o IMAP do /bot -flush-email. Salvos aqui, no banco: sem arquivo para editar. Use uma senha de app; porta 465 (SSL) ou 587 (STARTTLS).', presets: 'Preencher:', test: '🔌 Testar a conexão', send: '✉️ Mandar um e-mail de teste', testing: 'Testando…', works: '✅ O SMTP aceitou o login (nada foi enviado).', sent: '✅ Enviado: confira a caixa de entrada do destinatário.', envNote: 'Um QRCODE_EMAIL_* no config/default.env tem prioridade sobre estes (🔧): o início do bot diz quais.' },
        mailSmtp: 'SMTP', mailWho: 'Remetente, destinatário e IMAP', mailUse: 'O que vai por e-mail',
        setupMail: { title: 'E-mail', intro: 'O bot manda por e-mail o QR Code do WhatsApp quando precisar parear de novo, os alertas (crash, queda) e os backups. Escolha o seu provedor, use uma senha de app e teste.', host: 'Servidor SMTP', port: 'Porta', user: 'Login (o seu e-mail)', pass: 'Senha de app', to: 'Quem recebe', from: 'Remetente (opcional: o login do SMTP)', imap: 'Servidor IMAP (opcional: /bot -flush-email)', qr: 'Mandar o QR Code do WhatsApp por e-mail', more: 'Mais: o remetente e o IMAP', save: 'Salvar e continuar', skip: 'Pular por agora', saving: 'Salvando…', envIntro: (names) => `O config/default.env já define ${names}: ele tem prioridade sobre o que você digitar aqui.`, useDatabase: 'Usar os desta página (ignorar o config/default.env)', envIgnored: 'O config/default.env é ignorado: vale o que está aqui (zapbot.email.overrideEnv).' },
        setupWhatsApp: { title: 'WhatsApp', ready: '🟢 O WhatsApp já está pareado: nada a fazer aqui.', pairing: 'Leia o QR Code com o celular do número do bot: a Saúde mostra e acompanha.', open: 'Abrir o QR Code', next: 'Continuar' },
        mailEnv: { title: 'config/default.env', intro: (names) => `Definidas no config/default.env: ${names}. Elas têm prioridade sobre esta página (🔧).`, ignored: 'O config/default.env é ignorado: vale esta página.', toggle: 'Usar os desta página (ignorar o config/default.env)' },
        updated: (v) => `🔄 O ZapBot foi atualizado (${v}): recarregar`,
        sched: { run: 'Testar agora: montar como vai sair (nada é enviado)', title: (text) => `🧪 Teste · ${text}`, running: 'Rodando os {/comandos} dela, como na hora agendada…', goesTo: 'Vai para', when: 'Próxima', message: 'O que sai', onlyMedia: 'Só a mídia dos {/comandos}', nothingSent: (ms) => `Nada foi enviado: os {/comandos} rodaram de verdade (${ms} ms), como na hora agendada, e as respostas ficaram guardadas.`, failures: 'Comandos que falharam', slashText: (braces) => `Começa com /: sai como texto e não roda (o bot nunca executa o que ele mesmo envia). Para rodar um comando, ponha entre chaves: ${braces}`, again: '↻ Rodar de novo', formTest: '🧪 Testar' },
        soundSticker: 'Figurinha com som: clique para tocar',
        gal: { nav: 'Mídias', colChat: 'conversa', colSize: 'tamanho', colFiles: 'arquivos', subtitle: 'Toda foto, vídeo, áudio, figurinha e documento que o bot guardou', kinds: { image: 'Fotos', video: 'Vídeos', audio: 'Áudios', sticker: 'Figurinhas', document: 'Documentos' }, all: 'Tudo', allChats: 'Todas as conversas', period: { 7: '7 dias', 30: '30 dias', 90: '90 dias', 0: 'Sempre' }, total: (n, size) => `${n} arquivos · ${size}`, chats: 'As conversas que mais ocupam espaço', empty: 'Nenhuma mídia aqui.', open: 'Abrir na conversa', download: 'Baixar', remove: 'Apagar', removeText: 'O arquivo sai do disco; a mensagem fica no histórico, com a mídia faltando.', removeSelected: (n) => `Apagar ${n} arquivo${n === 1 ? '' : 's'}`, selectAll: (n) => `Selecionar todos (${n})`, deleteAll: (n) => `Apagar todos (${n})`, deleteAllText: (n) => `Os ${n} arquivo${n === 1 ? '' : 's'} deste filtro (não só os da tela) saem do disco; as mensagens ficam no histórico, com a mídia faltando.`, freed: (size) => `${size} liberados`, select: 'Selecionar', selected: (n) => `${n} selecionado${n === 1 ? '' : 's'}`, deleted: 'apagada', prev: 'Anterior (←)', next: 'Próxima (→)', fromMe: 'você', grid: 'Grade', list: 'Lista', search: 'Busque no nome, na legenda ou na conversa', same: '🧬 Iguais', sameTitle: 'Agrupar os arquivos iguais (mesmo conteúdo)', cols: { name: 'Nome', size: 'Tamanho', mime: 'Tipo', date: 'Data', chat: 'Conversa', expires: 'Sai' }, sortHint: 'Clique para ordenar', expiresIn: (ago) => `sai ${ago}`, expiresNext: 'na próxima limpeza', expiresTitle: (when) => `A limpeza tira em ${when} (cache.messageMediaRetentionDays; uma apagada: cache.revokedRetentionDays)`, linked: 'Uma cópia unida: o mesmo arquivo que outras (hard link)', dupes: (n, copies, size) => `${n} arquivo${n === 1 ? '' : 's'} com cópias · ${copies} mensagens · ${size} para liberar`, noDupes: 'Nenhum arquivo igual a outro aqui. 🎉', join: (size) => `🔗 Unir as cópias (libera ${size})`, joinAll: (size) => `🔗 Unir todas (libera ${size})`, joinText: 'Cada cópia vira um hard link da mais antiga: o espaço é liberado e toda mensagem continua com a mídia (a limpeza ainda tira cada uma na sua data).', joined: (n, size) => `${n} cópias unidas, ${size} liberados.`, alreadyJoined: '✅ já são um arquivo só', copies: (n) => `× ${n}`, disk: (size) => `${size} no disco (as cópias unidas contam uma vez)`, shown: (n, total) => `${n} de ${total}`, mime: 'Tipo', withSound: 'Com som', withoutSound: 'Sem som' },
        snd: { tab: 'Sons', title: 'Sons do /sound', subtitle: 'A biblioteca de sons do comando /sound: o som das figurinhas (/sticker -a <nome>). O que muda aqui, o WhatsApp vê na hora.', count: (n) => `${n} som${n === 1 ? '' : 's'}`, empty: 'Nenhum som ainda. Adicione um arquivo, grave aqui, ou responda a um áudio no WhatsApp com /sound -a <nome>.', upload: 'Adicionar arquivo', uploadTitle: 'Qualquer áudio ou vídeo: o som guarda até 30 s dele, cortado como você escolher', record: 'Gravar', recording: (s) => `Parar (${s} s)`, recordNeedsHttps: 'Gravar precisa da página em HTTPS (ou localhost) e do microfone liberado', search: 'Busque no nome ou na descrição', play: 'Tocar', pause: 'Pausar', edit: 'Editar', editTitle: (name) => `Editar · ${name}`, addTitle: 'Novo som', name: 'Nome', nameHint: 'letras, números, _ e - (um espaço vira -)', desc: 'Descrição', cut: 'Corte', cutHint: 'Arraste na onda para escolher o trecho; clique para ouvir dali', start: 'Início (s)', end: 'Fim (s)', whole: 'Inteiro', volume: 'Volume', fadeIn: 'Entrada suave', fadeOut: 'Saída suave', speed: 'Velocidade', reverse: 'De trás para frente', preview: 'Ouvir a prévia', stop: 'Parar', over30: 'Só os primeiros 30 s vão na figurinha', noWave: 'O navegador não conseguiu desenhar a onda deste arquivo: digite o corte em segundos.', copy: 'Copiar o comando', copied: (cmd) => `Copiado: ${cmd}`, duplicate: 'Duplicar', duplicateTitle: (name) => `Duplicar · ${name}`, newName: 'Novo nome', remove: 'Remover', removeText: (name) => `O som "${name}" (e o original dele) é apagado. Uma figurinha já enviada continua com o som.`, restore: 'Restaurar o original', restoreText: (name) => `Desfaz todas as edições de "${name}": o áudio volta a ser o que foi salvo.`, edited: 'editado', editedTitle: 'Editado aqui: o original fica guardado, e "Restaurar" o traz de volta', sendMe: 'Mandar para mim', sendMeTitle: 'Como áudio de voz, no seu privado', sticker: 'Testar como figurinha', stickerTitle: 'Uma figurinha com o nome e este som, no seu privado', sent: 'Enviado para o seu privado.', stickerFallback: 'Enviado: o seu WhatsApp ainda não aceita figurinha com som, então o áudio foi logo depois dela.', download: 'Baixar', saving: 'Salvando…', backToMedia: 'Todas as mídias', usage: 'No WhatsApp' },
        health: { nav: 'Saúde', subtitle: 'Como o bot está agora', verdict: { ok: '✅ Tudo certo', warn: '⚠️ Vale uma olhada', bad: '🚨 Algo está errado' }, problems: { whatsapp: 'o WhatsApp não está conectado', loops: 'uma checagem periódica travou', eventLoop: 'o bot está lento para responder (event loop)', errors: 'erros nos últimos 15 minutos' }, whatsapp: 'WhatsApp', wa: { ready: '🟢 Conectado', connecting: '⏳ Conectando', down: '🔴 Fora do ar', restarting: '🔄 Reiniciando', pairing: '📲 Esperando o pareamento' }, pair: { title: '📲 Parear o WhatsApp', steps: ['No celular com o número do bot, abra o WhatsApp', 'Configurações (⋮ no Android) › Aparelhos conectados', 'Conectar um aparelho, e aponte a câmera para este código'], code: (n, time) => `Código #${n} · ${time}`, renews: 'O WhatsApp troca o código a cada ~20 s: esta página acompanha. Depois de lido, este card vira 🟢 Conectado.', warning: '🔒 Este código conecta um aparelho à conta: quem ler fica com a conta. Cada um exibido aqui vai para o log, com o endereço que abriu.', bar: '📲 O WhatsApp precisa ser pareado: leia o QR Code na Saúde', open: 'Abrir', logout: '🔌 Desconectar (logout)', logoutTitle: '🔌 Desconectar o WhatsApp', logoutText: 'O bot sai dos aparelhos conectados da conta e um QR Code novo aparece aqui, para parear de novo (o mesmo número ou outro). Até ser lido, o bot não responde, nem manda a agenda, os alertas ou o monitor.', logoutAsk: 'Desconectar agora?', logoutDone: 'Desconectando… o QR Code novo aparece aqui em alguns segundos.' }, since: (ago) => `desde ${ago}`, outage: 'Última queda', attempts: 'Tentativas falhas', paused: '⏸️ o bot está pausado (/bot -pause)', process: 'Processo', uptime: 'No ar desde', memory: 'Memória (RSS)', heap: 'Heap do JS', load: 'Carga (1, 5, 15 min)', host: 'Memória livre do servidor', eventLoop: 'Atraso do event loop', mean: 'média', p99: 'p99', max: 'máx', loops: 'Checagens periódicas', loopIdle: 'parada', loopRunning: (ago) => `rodando ${ago}`, loopStuck: (ago) => `🚨 travada, rodando ${ago}`, runs: (n) => `${n} rodada${n === 1 ? '' : 's'}`, lastRound: (ms, ago) => `última: ${ms} ms, ${ago}`, never: 'ainda não rodou', regex: 'Worker de regex (/watch, buscas)', queueLabel: 'Na fila', missedLabel: 'Respondidos "sem match"', queue: (n, max) => `${n} na fila (limite ${max})`, urgent: (n) => `${n} urgentes`, regexRun: (n) => `${n} lotes rodados`, regexMissed: (full, slow) => `${full} recusados (fila cheia) · ${slow} passaram do prazo`, models: { title: 'Modelos locais (/stt, /tts)', downloading: 'baixando em segundo plano', failed: 'o download falhou (veja o log)', unknown: 'não existe (veja o log)', image: 'na imagem', summary: (c) => `Os outros: ✅ ${c.ready} prontos · ⬇️ ${c.downloading} baixando · ⏳ ${c.waiting} na fila${c.failed ? ` · ⚠️ ${c.failed} com falha` : ''}`, available: (n) => `${n} disponíveis: o log lista no início` }, errors: 'Últimos erros do log', noErrors: 'Nenhum erro desde o início. 🎉', auto: 'Atualiza a cada 10 s', version: 'Versão' },
        cmdlog: { tab: 'Comandos', keep: 'Guardar por', keepDays: (n) => (n ? `${n} dias` : 'para sempre'), keepHint: 'commandLog.days: a limpeza diária tira o mais antigo (0: guarda para sempre)', keepSave: 'Salvar', keepSaved: (n) => (n ? `Guardado por ${n} dias.` : 'Guardado para sempre.'), clear: 'Limpar', clearTitle: 'Limpar o registro dos comandos', clearWhat: 'O quê', clearShown: (n) => `O que esta tela mostra (${n})`, clearOlder: 'Mais antigo que', clearAll: (n) => `Tudo (${n})`, clearDays: 'dias', clearText: (n) => `${n} linha${n === 1 ? '' : 's'} ser${n === 1 ? 'á apagada' : 'ão apagadas'}. Não tem como desfazer; os comandos e as mensagens não são tocados.`, clearNone: 'Nada a apagar.', cleared: (n) => `${n} linha${n === 1 ? '' : 's'} apagada${n === 1 ? '' : 's'}.`, stored: (n) => `${n} no banco`,  status: 'Estado', title: 'Comandos', subtitle: 'Todo comando que chegou ao bot: quem, onde, quando, quanto tempo levou, e se rodou, falhou ou foi recusado', period: { 1: 'Hoje', 7: '7 dias', 30: '30 dias', 90: '90 dias' }, statuses: { ok: '✅ Rodou', error: '❌ Falhou', denied: '🚫 Negado', ignored: '🙈 Ignorado', invalid: '❓ Inválido', flood: '🌊 Flood', limit: '⛔ Limite', help: '❔ Ajuda' }, statusHint: { ok: 'Rodou até o fim', error: 'Rodou e respondeu um erro (❌, ⚠️, o uso) ou deu exceção', denied: 'Acima do nível de quem digitou, fora dos comandos dele (/bot +cmd) ou uma opção que ele não pode usar', ignored: 'Alguém fora do bot.users: o bot ficou quieto', invalid: 'Uma opção desconhecida, um pipe quebrado ou um comando não implementado', flood: 'O mesmo comando repetido rápido demais (bot.flood)', limit: 'O limite de uso acabou (/bot +limit)', help: 'Pediu a ajuda (-h)' }, all: 'Todos', allCommands: 'Todos os comandos', search: 'Busque no texto, na conversa ou na pessoa', total: (n) => `${n} comando${n === 1 ? '' : 's'}`, cards: { total: 'Comandos', ok: 'Rodaram', refused: 'Recusados', errors: 'Falharam', avg: 'Tempo médio', people: 'Pessoas' }, top: 'Mais usados', topHint: 'Vezes · ✅ rodou · 🚫 recusado · ❌ falhou · tempo médio e o mais lento', people: 'Quem mais usa', chats: 'Onde', hours: 'Por hora do dia', days: 'Por dia', slowest: 'Os mais lentos', cols: { when: 'Quando', who: 'Quem', where: 'Onde', command: 'Comando', status: 'Situação', time: 'Tempo' }, group: 'grupo', private: 'privado', you: 'você', empty: 'Nenhum comando neste período.', retention: (days) => `Guardados por ${days} dias (commandLog.days)`, filterBy: 'Clique para filtrar por ele' },
        push: { title: '📲 Este aparelho', install: '⬇️ Instalar o app', installed: 'Instalado como app', installHint: 'No Safari: Compartilhar → Adicionar à Tela de Início', on: '🔔 Me avisar aqui', off: '🔕 Parar de avisar aqui', test: 'Mandar um teste', enabled: '✅ Pronto: os avisos do bot chegam também neste aparelho (Settings → 📲 escolhe quais).', testSent: 'Enviado: aparece em alguns segundos.', kinds: { monitor: '👀 um contato monitorado ficou online', watch: '🔎 uma ocorrência do /watch', price: '📈 um alerta de preço', web: '🌐 um acesso a esta página', connection: '📲 o WhatsApp precisa ser pareado (o QR Code)', away: '🚨 uma mensagem URGENTE na sua ausência (/away)' }, devices: (n) => `${n} aparelho${n === 1 ? '' : 's'} recebe${n === 1 ? '' : 'm'} os avisos`, needsHttps: 'Os avisos precisam da página em https (Tailscale serve, um proxy com certificado) ou em localhost.', unsupported: 'Este navegador não tem avisos push.', denied: 'Os avisos estão bloqueados para este site no navegador: libere nas configurações dele.', offline: '📴 Sem rede: as notas que você abriu estão aqui; o resto volta com a rede.', offlineReady: 'As notas que você abre ficam disponíveis sem rede (nunca as de tag protegida).' },
        tryCmd: { check: 'Checagem', run: '▶️ Testar', running: 'Rodando…', ok: 'ok', unknown: 'não existe', options: 'opções', noInput: 'não lê um pipe', option: (o) => `o ${o} não é testado aqui (muda alguma coisa)`, command: 'não é testado aqui (pode mudar alguma coisa)', text: 'Um atalho de texto: os {/comandos} dele rodam quando ele é usado.', result: (ms) => `O que ele responderia (${ms} ms), nada foi enviado`, nothing: 'Não respondeu nada.', notRunnable: 'Checado: não roda aqui.', voice: 'voz', sticker: 'figurinha' },
        ptest: { try: 'Testar com o preço de agora', nextStep: (v) => `O próximo degrau: ${v}. O aviso dele:`, allMet: 'Todos os degraus já cruzados: nenhum aviso pendente.', nothingSent: 'Um teste: nada foi enviado.', title: 'Prévia com o preço de agora', now: 'Agora', met: 'já cruzado: fica de fora', firstStep: 'O aviso do primeiro degrau', noMessage: 'Sem -msg: só o aviso padrão.', vars: 'Variáveis', gen: 'Gerar degraus', from: 'de', to: 'até', every: 'a cada', fill: 'Preencher a regra', merge: 'Agrupar parecidos', mergeTitle: 'Agrupar alertas parecidos', mergeNone: 'Nenhum alerta parecido: cada um tem moeda, direção, mensagem ou destino diferente.', mergeIntro: 'Alertas com a mesma moeda, direção, mensagem e destino viram uma escada (fica o mais antigo, com todos os degraus):', mergeLine: (n, sym, op, steps) => `${n} alertas → ${sym} ${op} ${steps}`, mergeYes: 'Sim, agrupar', fired: 'disparado', last: 'última verificação' },
        wtest: { title: 'Teste nas últimas mensagens', none: 'Nenhuma ocorrência nas últimas mensagens.', matches: (n, total, since) => `Casaria com ${n} das últimas ${total} mensagens recebidas${since ? ` (desde ${since})` : ''}`, many: 'Muitas ocorrências: um aviso para cada uma. Uma regra mais estreita pode ser melhor.', chats: 'Onde', cheats: 'Inserir', regexHint: 'Um texto casa em qualquer lugar, sem maiúsculas e acentos. /regex/i para mais.' },
        mon: { nav: 'Monitor', subtitle: 'Os contatos do /monitor: quando cada um foi visto e quando costuma aparecer', state: { active: '🟢 Verificando', paused: '⏸️ Pausado', waiting: '⏳ Esperando o WhatsApp', disabled: '🚫 /monitor desativado' }, every: (t) => `cada contato a cada ${t}`, count: (n, max) => `${n}/${max} contatos`, alerts: (n) => `${n} com 🔔`, pause: '⏸️ Pausar', resume: '▶️ Retomar', pauseTitle: 'Pausa todas as consultas (monitor.enabled), sem apagar contatos nem histórico', resumeTitle: 'Liga as consultas de novo (monitor.enabled)', add: 'Monitorar um contato', contact: 'contato', name: 'nome (opcional)', alertField: '🔔 me avisar quando ficar online', filter: 'Filtrar por nome ou número', empty: 'Ninguém monitorado ainda. ＋ Adicionar escolhe um contato da sua agenda.', none: 'Nenhum contato combina.', onlineNow: 'online agora', seen: (ago) => `visto ${ago}`, notSeen: 'visto por último desconhecido', checked: (ago) => `checado ${ago}`, notChecked: 'ainda não checado', next: (when) => `próxima ${when}`, nextRound: 'próxima na rodada que vem', peak: (hours) => `costuma aparecer por volta das ${hours.join(' e das ')}`, readings: (n) => `${n} leitura${n === 1 ? '' : 's'}`, week: 'Últimos 7 dias', habits: 'Quando aparece (dia × hora)', timesWord: 'vezes', checkNow: 'Checar agora (na próxima rodada, ~10 s)', queued: 'Na fila: é checado na próxima rodada.', openChat: 'Abrir a conversa', alertOn: 'Avisa quando ficar online: clique para desligar', alertOff: 'Não avisa: clique para ser avisado quando ficar online', removeTitle: 'Parar de monitorar', removeText: (name) => `${name} sai do monitor, com o histórico do que foi lido.`, risk: '⚠️ Mais contatos e intervalos curtos podem contribuir para um bloqueio do WhatsApp; nenhum intervalo garante segurança.', presence: { 1: 'online', 0: 'offline', null: 'online oculto ou ainda não lido' }, now: 'agora', weekAgo: 'há 7 dias', online: '⏱️ Online (últimos 7 dias)', onlineToday: (t) => `${t} hoje`, onlineWeek: (t) => `${t} em 7 dias`, onlineAvg: (t) => `${t} por visita`, noSessions: 'Nenhum tempo online visto ainda: aparece para os contatos que não escondem, das checagens de agora em diante.', sessionTip: (from, to, open) => `${from} → ${open ? 'ainda online' : to}`, together: '🤝 Online juntos', togetherHint: 'Os dois online ao mesmo tempo nos últimos 7 dias (uma coincidência de horários, não prova de que conversaram)', togetherNone: 'Nenhum par de contatos monitorados ficou online ao mesmo tempo nos últimos 7 dias.', togetherNow: '🟢 juntos agora', times: (n) => `${n} vez${n === 1 ? '' : 'es'}`, lastTogether: (ago) => `última ${ago}`, notifyHere: '📲 Avisar neste aparelho' },
        home: 'Início', awayNav: 'Ausência', forwardNav: 'Encaminhar', groupsNav: 'Grupos', flowsNav: 'Fluxos', cryptoNav: 'Cripto', financeNav: 'Finanças', watchNav: 'Watch', watch: 'Watch',
        hl: { unknownCommand: 'comando desconhecido', unknownOption: 'este comando não tem esta opção', unclosedQuote: 'aspas sem fechar', unclosedBrace: '{ sem fechar', unopened: '} sem {', shortcut: 'um atalho (/alias)', disabled: 'comando desligado' },
        docsOf: (cmd) => `${cmd} na documentação`,
        chatsFailed: 'Não foi possível carregar as conversas.',
        notRobot: 'Não sou um robô', notRobotFirst: 'Marque "Não sou um robô".', notRobotFailed: 'A verificação de robô falhou: tente de novo.',
        captchaFirst: 'Digite os caracteres da imagem.', captchaFailed: 'Os caracteres não conferem: tente a nova imagem.',
        captchaType: 'Os caracteres da imagem', captchaNew: 'Outra imagem',
        pageHint: {
            history: '💬 Todas as conversas que o bot viu, como no WhatsApp Web, com as mensagens apagadas e editadas em destaque. Busque um chat à esquerda, ou em todos de uma vez.',
            notes: '📝 As anotações salvas com /notes, por #tag, para qualquer chat; uma tag pode ter senha, e uma nota pode ter lembrete (-alert).',
            aliases: '⚡ Atalhos: um /nome curto para um comando com os argumentos, ou para um texto com vários {/comandos}. Quem usa precisa ter permissão para os comandos de destino. No WhatsApp: /alias.',
            schedule: '⏰ O que o bot faz na hora marcada: envia uma mensagem (aqui, a um contato, grupo ou número) ou roda um comando, uma vez ou repetindo. No WhatsApp: /cron.',
            stats: '📊 Quem mais fala em cada chat, quem mais apaga e edita, os horários e os dias de pico, no período escolhido. No WhatsApp: /stats.',
            watch: '🔎 Vigia as mensagens que o bot recebe (grupos, conversas e canais) atrás do texto ou /regex/ de cada regra. Quando uma casa, avisa no seu privado, ou as pessoas da regra, e aparece nas últimas ocorrências abaixo. No WhatsApp: /watch.' }, navHistory: 'Mensagens', notes: 'Notas', alerts: 'Alertas', aliases: 'Atalhos', schedule: 'Agenda', stats: 'Estatísticas', settings: 'Settings',
        filter: 'Filtrar', rows: (n) => `${n} ${n === 1 ? 'linha' : 'linhas'}`, empty: 'Nada aqui.', readOnly: 'As mudanças aqui passam pelas mesmas checagens dos comandos.', periodLabel: 'Período',
        sec: { price: 'Alertas de preço (/stocks, /crypto)', watch: 'Regras do /watch', watchRecent: 'Últimas ocorrências', monitor: 'Contatos monitorados (/monitor)', aliases: 'Atalhos (/alias)', schedule: 'Agendados (/cron)', days: 'Mensagens por dia', hours: 'Mensagens por hora', chats: 'Conversas com mais mensagens', people: 'Quem mais fala', settings: 'Settings (/set)' },
        sortHint: 'Clique para ordenar (de novo: ao contrário; na terceira: a ordem original)',
        col: { who: 'quem', 'read at': 'lido em', source: 'origem', name: 'nome', '🔔 alert when it comes online': '🔔 avisar quando ficar online', kind: 'tipo', symbol: 'símbolo', rule: 'regra', progress: 'progresso', 'rearm %': 'rearmar %', created: 'criado', notifies: 'avisa', message: 'mensagem', hits: 'ocorrências', 'last hit': 'última', contact: 'contato', status: 'situação', 'last seen': 'visto por último', 'last checked': 'última checagem', alert: 'alerta', error: 'erro', shortcut: 'atalho', command: 'comando', description: 'descrição', flags: 'marcas', when: 'quando', repeat: 'repete', chat: 'conversa', text: 'texto', state: 'estado', 'alert at': 'alerta', day: 'dia', messages: 'mensagens', media: 'mídia', deleted: 'apagadas', edited: 'editadas', hour: 'hora', person: 'pessoa', setting: 'setting', value: 'valor', default: 'padrão', 'what it does': 'o que faz' }, refresh: 'Atualizar', working: 'Processando… aguarde terminar',
        storage: 'Armazenamento', total: 'Total', database: 'Banco de dados', media: 'Mídias', notesFiles: 'Notas', contacts: 'Fotos de contatos', backups: 'Backups', temporary: 'Temporários', models: 'Modelos de STT/TTS', modelsApart: (size, all) => `Modelos de STT/TTS: ${size}, fora da barra e do total (arquivos fixos, não crescem com o uso) · ${all} no disco ao todo ·`, modelsSee: 'ver na Saúde',
        files: (n) => `${n} arquivo${n === 1 ? '' : 's'}`, backupsCount: (n) => `${n} backup${n === 1 ? '' : 's'}`,
        counts2: 'O que o bot guarda', chatsCount: 'Conversas', messagesCount: 'Mensagens', deletedCount: 'Apagadas', editedCount: 'Edições', reactionsCount: 'Mudanças de reação', withMedia: 'Com mídia', notesCount: 'Notas', tagsCount: 'Tags', protectedCount: 'Tags protegidas',
        span: 'Período do histórico', retention: 'Retenção', retText: 'Texto das mensagens comuns', retMedia: 'Mídia das mensagens comuns', retDeleted: 'Apagadas', retEdited: 'Editadas', retReactions: 'Reações',
        days: (n) => `${n} dias`, topChats: 'Conversas com mais mensagens',
        notesTitle: 'Notas', allNotes: 'Todas as notas', noTag: '(sem tag)', searchNotes: 'Buscar nas notas', exportPdf: 'Exportar PDF', exportAll: 'Exportar tudo (PDF)',
        locked: 'Tag protegida (criptografada)', lockedHint: 'Digite a senha desta tag para ler aqui. A chave fica só neste login e a tag trava de novo depois de um tempo sem uso.',
        unlock: 'Destravar', lockNow: 'Travar agora', wrongTag: 'Senha incorreta.', tagBlocked: (m) => `Tentativas demais: tente de novo em ${m} min.`,
        noNotes: 'Nenhuma nota aqui.', alertAt: 'alerta', openImage: 'Abrir', lockedNote: 'travada', tagsCount2: (n) => `${n} notas`, pdfSkipped: (list) => `Fora do PDF (travadas): ${list}`, pdfNone: 'Nada para exportar (a tag está travada ou vazia).'
    }
};

const state = { version: '', needsCode: false, refreshSeconds: 15, view: 'home', notesTag: '', notesQuery: '', lang: 'en', pageSize: 100, chats: [], chat: null, info: null, mode: localStorage.getItem('zb_order') || 'newest', selecting: false, selected: new Set(), from: null, to: null, q: '', next: null, loading: false, atEnd: false };
let T = TEXTS.en;
let locale = 'en-US';

/* theme (auto follows the system) and language, kept in this browser */
const THEMES = ['auto', 'light', 'dark'];
let theme = localStorage.getItem('zb_theme') || 'auto';
function applyTheme() {
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
}
applyTheme();
const themeIcon = () => ({ auto: '🌓', light: '☀️', dark: '🌙' }[theme]);
const themeLabel = () => T[{ auto: 'themeAuto', light: 'themeLight', dark: 'themeDark' }[theme]];

function setLanguage(lang, remember = false) {
    state.lang = lang;
    if (remember) localStorage.setItem('zb_lang', lang);
    T = TEXTS[lang];
    locale = lang === 'pt' ? 'pt-BR' : 'en-US';
    document.documentElement.lang = lang;
}
// Every dialog (a picture opened big, a form, a confirmation...) has an ✕ at the top right that closes it, besides its
// own Close/Cancel button; the "wait" one (busy-modal) has none: it closes by itself
const showModalOf = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function showModalWithClose(...args) {
    if (this.classList.contains('modal') && !this.classList.contains('busy-modal') && !this.querySelector(':scope > .modal-x')) {
        this.prepend(el('button', { type: 'button', class: 'modal-x', title: T.close ?? '✕', 'aria-label': T.close ?? 'close', onclick: () => this.close() }, '✕'));
    }
    return showModalOf.apply(this, args);
};
/*
 * The command of each page beside its title, a link to its page in the documentation (in the page's language):
 * "Notes (/notes)". Finance by its tab (DeFi: /defi). Any page drawn (or drawn again) gets it, whoever draws it.
 */
const PAGE_COMMANDS = { show: 'show', monitor: 'monitor', watch: 'watch', forward: 'forward', away: 'away', groups: 'group', aliases: 'alias', notes: 'notes', schedule: 'cron',
    settings: 'set', flows: 'flow', stats: 'stats', finance: { report: ['wallet', 'defi'], wallets: 'wallet', defi: 'defi', alerts: ['crypto', 'stocks'] } };
const DOCS_URL = 'https://jpereira.github.io/zapbot/';
function pageCommand() {
    const entry = PAGE_COMMANDS[state.view];
    // one command or a few (the price alerts are /crypto & /stocks)
    const cmds = entry && !Array.isArray(entry) && typeof entry === 'object' ? entry[typeof cryptoUi === 'undefined' ? 'report' : cryptoUi.tab] : entry;
    return cmds == null ? null : [cmds].flat();
}
new MutationObserver(() => {
    const title = document.querySelector('#content .page-head > h2:not([data-cmd])');
    if (!title) return;
    const cmds = pageCommand();
    title.dataset.cmd = cmds?.join(' ') ?? '';
    if (!cmds) {
        const gear = pageGear(state.view);
        if (gear) title.append(' ', gear);
        return;
    }
    const link = (cmd) => el('a', { href: `${DOCS_URL}${state.lang === 'pt' ? 'pt-BR/' : ''}commands/${cmd}/`, target: '_blank', rel: 'noopener', title: T.docsOf(`/${cmd}`) }, `/${cmd}`);
    title.append(' ', el('span', { class: 'page-cmd' }, '(', cmds.flatMap((cmd, i) => (i ? [' & ', link(cmd)] : [link(cmd)])), ')'));
    const gear = pageGear(state.view); // src/web/public/settings.js: the settings of this page
    if (gear) title.append(' ', gear);
}).observe(document.body, { childList: true, subtree: true });

const root = document.getElementById('root');

const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key === 'class') node.className = value;
        else if (key === 'style') {
            // style="..." is blocked by the CSP (no inline style): the properties are set through the DOM
            for (const declaration of String(value).split(';')) {
                const [name, ...rest] = declaration.split(':');
                if (name?.trim() && rest.length) node.style.setProperty(name.trim(), rest.join(':').trim());
            }
        }
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child);
    return node;
};

async function api(path, options = {}) {
    // A request that hangs (the browser holds only 6 connections per server) must not freeze the page
    // the server answers in the language of the page (the PT/EN button), not only the bot's
    const headers = { ...(options.headers ?? {}), 'X-Zapbot-Lang': state.lang ?? 'en' };
    const response = await fetch(path, { credentials: 'same-origin', signal: AbortSignal.timeout(60_000), ...options, headers });
    if (response.status === 401 && !path.startsWith('/api/login')) {
        showLogin();
        throw new Error('login');
    }
    checkVersion(response.headers.get('X-ZapBot-Version'));
    return response;
}

// A page opened before a deploy keeps the old app.js (the screens refresh only their data): when the bot answers with
// another version, it reloads by itself, unless something is being typed (then a bar asks for it)
function checkVersion(header) {
    if (!header || !state.version) return;
    const now = decodeURIComponent(header);
    if (now === state.version || document.querySelector('.update-bar')) return;
    const typing = document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
    if (!typing) return location.reload();
    document.body.append(el('button', { class: 'pair-bar update-bar', onclick: () => location.reload() }, T.updated(now.split(' ')[0])));
}

// Every time the API gives is in milliseconds (as the database keeps them)
const fmtDate = (ms) => new Date(ms).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
const fmtFull = (ms) => `${fmtDate(ms)} ${fmtTime(ms)}`;
const dayKey = (ms) => new Date(ms).toDateString();

function initials(name) {
    const words = String(name).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean);
    return ((words[0]?.[0] ?? '#') + (words[1]?.[0] ?? '')).toUpperCase();
}

// The chats with no photo: the list is drawn again on every click, and a 404 is not cached by the browser
const noPhoto = new Set();
/*
 * The photos load two at a time and only when on the screen: the browser holds 6 connections per server, and a photo
 * not cached yet (after a restart) takes up to 15 s in WhatsApp. Hundreds of them at once held every connection, and
 * the click on a chat (or the Show) waited behind them
 */
const PHOTO_SLOTS = 2;
const photoQueue = [];
let photoBusy = 0;
function nextPhoto() {
    while (photoBusy < PHOTO_SLOTS && photoQueue.length) {
        const { box, chat } = photoQueue.shift();
        if (!box.isConnected || noPhoto.has(chat.id)) continue;
        photoBusy++;
        const img = el('img', { src: `/api/photo?chat=${encodeURIComponent(chat.id)}`, alt: chat.name });
        const done = () => { photoBusy--; nextPhoto(); };
        img.addEventListener('load', () => { box.replaceChildren(img); done(); }, { once: true });
        img.addEventListener('error', () => { noPhoto.add(chat.id); done(); }, { once: true });
    }
}
const photoWatch = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        photoWatch.unobserve(entry.target);
        photoQueue.push(entry.target.photoOf);
    }
    nextPhoto();
}, { rootMargin: '200px' }) : null;

function avatar(chat, onClick = () => showContact(chat)) {
    const box = el('div', { class: 'avatar' }, initials(chat.name));
    if (!noPhoto.has(chat.id)) {
        box.photoOf = { box, chat };
        if (photoWatch) photoWatch.observe(box);
        else { photoQueue.push(box.photoOf); queueMicrotask(nextPhoto); }
    }
    if (onClick) {
        box.tabIndex = 0;
        box.setAttribute('role', 'button');
        box.setAttribute('aria-label', chat.name);
        box.addEventListener('click', event => {
            event.stopPropagation();
            onClick();
        });
    }
    return box;
}

/* a centered progress bar (0 to 100%) while a screen loads */
// One bar at a time: a screen that loads and the requests it makes share the same one
let activeBar = null;
// The ✕ of a bar: it goes away at once (onCancel says what else stops); what it waited for is let go
const cancelButton = (onclick) => el('button', { type: 'button', class: 'bar-cancel', title: T.cancel, 'aria-label': T.cancel, onclick: (event) => { event.stopPropagation(); onclick(); } }, '✕');
function progressBar(label, onCancel = null) {
    if (activeBar) {
        const shared = activeBar;
        shared.refs++;
        if (onCancel) shared.onCancel.push(onCancel);
        return { set: shared.set, creep() {}, done: () => shared.release(), get cancelled() { return shared.cancelled; } };
    }
    const fill = el('span', { class: 'progress-fill' });
    const percent = el('div', { class: 'progress-percent' }, '0%');
    const overlay = el('div', { class: 'progress-overlay' }, el('div', { class: 'progress-box' }, cancelButton(() => bar.cancel()),
        el('div', { class: 'progress-label' }, label), el('div', { class: 'progress-track' }, fill), percent));
    document.body.append(overlay);
    let timer = null;
    let current = 0;
    const bar = {
        refs: 1,
        cancelled: false,
        onCancel: onCancel ? [onCancel] : [],
        cancel() {
            if (bar.cancelled) return;
            bar.cancelled = true;
            clearInterval(timer);
            if (activeBar === bar) activeBar = null;
            overlay.remove();
            for (const f of bar.onCancel) f();
        },
        // it only goes forward
        set(value) {
            current = Math.max(current, Math.min(100, Math.round(value)));
            fill.style.width = `${current}%`;
            percent.textContent = `${current}%`;
        },
        release() {
            if (--bar.refs > 0 || bar.cancelled) return;
            clearInterval(timer);
            if (activeBar === bar) activeBar = null;
            bar.set(100);
            // it fades for a moment at 100%, but no longer takes the clicks
            overlay.style.pointerEvents = 'none';
            setTimeout(() => overlay.remove(), 180);
        }
    };
    activeBar = bar;
    return {
        set: bar.set,
        // without a size to measure, it creeps up to 90%
        creep() { let n = 5; timer = setInterval(() => bar.set(n += (90 - n) * 0.12), 120); },
        done: () => bar.release(),
        get cancelled() { return bar.cancelled; }
    };
}

// GET a JSON showing the progress of the download (by the Content-Length of the answer). With `shared`
// ({ bar, from, to }) it only moves the bar of a bigger job inside that range
async function apiProgress(path, label, shared = null) {
    const bar = shared?.bar ?? progressBar(label);
    const [from, to] = [shared?.from ?? 0, shared?.to ?? 90];
    const at = (fraction) => bar.set(from + (to - from) * fraction);
    at(0.02);
    try {
        const response = await api(path);
        const total = Number(response.headers.get('content-length')) || 0;
        if (!response.body || !total) {
            if (!shared) bar.creep();
            return await response.json();
        }
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;
            at(received / total * 0.95);
        }
        at(1);
        return JSON.parse(await new Blob(chunks).text());
    } finally {
        if (!shared) bar.done();
    }
}

/* login */
/*
 * "I'm not a robot" (zapbot.web.humanCheck): a challenge of the server solved here, sha256(salt:nonce) with its first
 * bits zero (about a second). A sha256 of its own: crypto.subtle only exists over https or localhost.
 */
function sha256Bytes(text) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
        0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
        0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
        0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const bytes = new TextEncoder().encode(text);
    const length = ((bytes.length + 9 + 63) >> 6) << 6;
    const data = new Uint8Array(length);
    data.set(bytes);
    data[bytes.length] = 0x80;
    new DataView(data.buffer).setUint32(length - 4, bytes.length * 8);
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Uint32Array(64);
    const view = new DataView(data.buffer);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < length; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i++) {
            const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
            const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        [a, b, c, d, e, f, g, hh].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
    }
    const out = new Uint8Array(32);
    h.forEach((x, i) => new DataView(out.buffer).setUint32(i * 4, x >>> 0));
    return out;
}
// The work of a challenge (it runs while the person types the image); a newer image stops the older one
async function solveHuman(challenge, stale = () => false) {
    const full = Math.floor(challenge.bits / 8);
    const rest = challenge.bits % 8;
    for (let nonce = 0; ; nonce++) {
        const hash = sha256Bytes(`${challenge.salt}:${nonce}`);
        let ok = true;
        for (let i = 0; i < full && ok; i++) ok = hash[i] === 0;
        if (ok && (rest === 0 || (hash[full] >> (8 - rest)) === 0)) return { id: challenge.id, nonce: String(nonce) };
        if (nonce % 5000 === 4999) {
            await new Promise(r => setTimeout(r, 0)); // the page keeps answering
            if (stale()) return null;
        }
    }
}

function showLogin(message = '') {
    forgetOffline();
    // a new session starts as the first: what a page keeps in memory (crypto.js: the values hidden) goes back
    window.dispatchEvent(new Event('zapbot:login'));
    document.querySelector('.contact-dialog')?.close();
    clearInterval(sessionTimer);
    sessionTimer = null;
    clearInterval(refreshTimer);
    const userInput = el('input', { type: 'text', placeholder: T.user, autocomplete: 'username', autofocus: true, required: true });
    const input = el('input', { type: 'password', placeholder: T.password, autocomplete: 'current-password', required: true });
    const codeInput = el('input', { type: 'text', inputmode: 'numeric', maxlength: '7', placeholder: T.code, autocomplete: 'one-time-code', class: state.needsCode ? '' : 'hidden' });
    const error = el('div', { class: 'error' }, message);
    const submit = el('button', { type: 'submit' }, T.enter);
    /*
     * Before each attempt, a challenge of the server (it works once, so each attempt takes a new one):
     * "I'm not a robot" (zapbot.web.humanCheck): a box to tick, and a small work the browser does meanwhile;
     * the captcha (zapbot.web.captcha): the characters of an image made by the server, typed (with the work too
     * when both are on). The work starts as soon as the challenge arrives, while the person types.
     */
    const guarded = state.humanCheck || state.captcha;
    const robot = state.captcha
        ? el('input', { type: 'text', class: 'captcha-input', placeholder: T.captchaType, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '8', 'aria-label': T.captchaType })
        : el('input', { type: 'checkbox' });
    const picture = el('img', { class: 'captcha-img', alt: T.notRobot, width: '220', height: '70' });
    let challenge = null;
    const newChallenge = async () => {
        const mine = challenge = { id: null, pow: null };
        if (state.captcha) { robot.value = ''; picture.removeAttribute('src'); }
        const fresh = await fetch('/api/challenge', { credentials: 'same-origin' }).then(r => r.json()).catch(() => null);
        if (challenge !== mine) return;
        if (!fresh || fresh.off) { challenge = null; return; }
        mine.id = fresh.id;
        if (fresh.image) picture.src = fresh.image;
        if (fresh.bits) mine.pow = solveHuman(fresh, () => challenge !== mine);
    };
    const another = el('button', { type: 'button', class: 'captcha-new', title: T.captchaNew, 'aria-label': T.captchaNew, onclick: () => { newChallenge(); robot.focus(); } }, '🔄');
    const robotBox = state.captcha
        ? el('div', { class: 'not-robot captcha' }, el('div', { class: 'captcha-title' }, `🤖 ${T.notRobot}`), el('div', { class: 'captcha-row' }, picture, another), robot)
        : state.humanCheck ? el('label', { class: 'not-robot not-robot-check' }, robot, el('span', {}, `🤖 ${T.notRobot}`)) : null;
    if (guarded) newChallenge();
    // One attempt at a time (Enter or the button): the fields and the button locked, a progress bar until the bot
    // answers and the screen is loaded; a failure (wrong password, no connection) unlocks it with the reason
    let busy = false;
    const lock = (on) => {
        busy = on;
        for (const x of [userInput, input, codeInput, submit, robot, another]) x.disabled = on;
        submit.classList.toggle('busy', on);
        submit.textContent = on ? T.signingIn : T.enter;
    };
    const form = el('form', { onsubmit: async (event) => {
        event.preventDefault();
        if (busy) return;
        if (state.captcha && !robot.value.trim()) { error.textContent = T.captchaFirst; robot.focus(); return; }
        if (!state.captcha && state.humanCheck && !robot.checked) { error.textContent = T.notRobotFirst; return; }
        lock(true);
        error.textContent = '';
        const bar = progressBar(T.signingIn, () => { lock(false); error.textContent = T.cancelled; });
        bar.creep();
        let ok = false;
        try {
            // each attempt its own proof (a challenge works once)
            const proof = challenge?.pow ? await challenge.pow : null;
            const human = guarded ? { id: challenge?.id, ...proof, ...(state.captcha ? { answer: robot.value } : {}) } : null;
            const body = JSON.stringify({ login: userInput.value, password: input.value, code: codeInput.value, human });
            const response = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
            if (bar.cancelled) { ok = true; return; }
            if (response.ok) {
                await start();
                ok = true;
                return;
            }
            const answer = await response.json().catch(() => ({}));
            error.textContent = response.status === 429 ? T.blocked(answer.minutes ?? 15) : answer.error === 'human' ? (state.captcha ? T.captchaFailed : T.notRobotFailed) : T.wrong;
            if (answer.needsCode) { state.needsCode = true; codeInput.classList.remove('hidden'); }
        } catch {
            error.textContent = T.loginFailed;
        } finally {
            bar.done();
            if (!ok) {
                lock(false);
                // the challenge was used: a new one (a new image); a wrong image, the cursor in it
                if (guarded) newChallenge();
                if (state.captcha && error.textContent === T.captchaFailed) robot.focus();
                else input.select();
            }
        }
    } }, el('div', { class: 'brand' }, el('h1', {}, el('img', { src: '/logo.png', alt: 'ZapBot', class: 'login-logo' })), state.label ? el('div', { class: 'instance-label' }, state.label) : null,
        state.version ? el('div', { class: 'version' }, state.version) : null), userInput, input, codeInput, robotBox, submit, error);
    root.replaceChildren(el('div', { class: 'login' }, form));
    userInput.focus();
}

/* the diff of an edit (words) */
function diffWords(before, after) {
    const a = before.split(/(\s+)/).filter(Boolean);
    const b = after.split(/(\s+)/).filter(Boolean);
    if (a.length * b.length > 4_000_000) return [{ op: 'del', text: before }, { op: 'add', text: after }];
    const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
    const out = [];
    const push = (op, text) => (out.at(-1)?.op === op ? (out.at(-1).text += text) : out.push({ op, text }));
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { push('eq', a[i]); i++; j++; } else if (table[i + 1][j] >= table[i][j + 1]) push('del', a[i++]); else push('add', b[j++]);
    }
    while (i < a.length) push('del', a[i++]);
    while (j < b.length) push('add', b[j++]);
    return out;
}

function diffBlock(edit) {
    const parts = diffWords(edit.old, edit.new);
    const before = el('div', { class: 'line' }, parts.filter(p => p.op !== 'add').map(p => (p.op === 'del' ? el('del', {}, p.text) : p.text)));
    const after = el('div', { class: 'line' }, parts.filter(p => p.op !== 'del').map(p => (p.op === 'add' ? el('ins', {}, p.text) : p.text)));
    return el('div', { class: 'diff' }, el('div', { class: 'cap' }, `${T.editedAt(fmtFull(edit.at))}`),
        el('div', { class: 'cap' }, T.before), before, el('div', { class: 'cap' }, T.after), after);
}

/* a body with its links */
function linkify(text) {
    const out = [];
    let last = 0;
    for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/g)) {
        if (m.index > last) out.push(text.slice(last, m.index));
        out.push(el('a', { href: m[0], target: '_blank', rel: 'noopener noreferrer' }, m[0]));
        last = m.index + m[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

const onlyEmoji = (text) => text.length <= 24 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(text) && /\p{Extended_Pictographic}/u.test(text);

// A sound sticker: the sticker with 🔊, and a click plays its audio (again: stops), like a tap on the phone
let stickerAudio = null;
function soundSticker(image, soundUrl) {
    const badge = el('span', { class: 'sticker-sound-badge', title: T.soundSticker }, '🔊');
    const box = el('span', { class: 'sticker-sound', title: T.soundSticker }, image, badge);
    box.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const same = stickerAudio?.dataset.src === soundUrl && !stickerAudio.paused;
        stickerAudio?.pause();
        document.querySelectorAll('.sticker-sound.playing').forEach(b => { b.classList.remove('playing'); b.querySelector('.sticker-sound-badge').textContent = '🔊'; });
        if (same) return;
        stickerAudio = new Audio(soundUrl);
        stickerAudio.dataset.src = soundUrl;
        box.classList.add('playing');
        badge.textContent = '⏸';
        const done = () => { box.classList.remove('playing'); badge.textContent = '🔊'; };
        stickerAudio.addEventListener('ended', done);
        stickerAudio.addEventListener('pause', done);
        stickerAudio.play().catch(done);
    });
    return box;
}

function mediaNode(message) {
    const media = message.media;
    if (!media) return null;
    if (media.missing) return el('div', { class: 'media' }, el('div', { class: 'missing' }, `📎 ${T.missing}`));
    const download = el('a', { class: 'dl', href: `${media.url}&download=1` }, `⬇ ${T.download}`);
    let view;
    if (message.type === 'sticker' || media.mime === 'image/webp') {
        view = el('img', { class: message.type === 'sticker' ? 'sticker' : '', src: media.url, alt: '', loading: 'lazy' });
        if (media.sound) view = soundSticker(view, media.sound);
    }
    else if (media.mime.startsWith('image/')) view = el('a', { href: media.url, target: '_blank', rel: 'noopener' }, el('img', { src: media.url, alt: '', loading: 'lazy' }));
    else if (media.mime.startsWith('video/')) view = el('video', { src: media.url, controls: true, preload: 'none', playsinline: true });
    else if (media.mime.startsWith('audio/')) view = el('audio', { src: media.url, controls: true, preload: 'none' });
    else view = el('div', { class: 'file' }, `📄 ${media.name}`);
    return el('div', { class: 'media' }, view, el('div', {}, download));
}

function renderReactions(panel, { reactions = [], reactionChanges = [] }) {
    const signature = JSON.stringify([reactions, reactionChanges]);
    if (panel.dataset.signature === signature) return;
    panel.dataset.signature = signature;
    const history = reactionChanges.length ? el('div', { class: 'rchanges' },
        el('strong', {}, T.reactionHistory),
        ...reactionChanges.map(change => el('div', { class: 'reaction-change' },
            el('span', {}, [
                change.by ? `${change.by} · ` : '',
                change.new ? T.reactionChanged : T.reactionRemoved,
                ` ${change.old}${change.new ? ` → ${change.new}` : ''}`
            ]),
            change.at ? el('time', {}, fmtFull(change.at)) : null))) : null;
    panel.replaceChildren(...[
        reactions.length ? el('div', { class: 'reactions' }, reactions.join(' ')) : null,
        history
    ].filter(Boolean));
}

function messageNode(message) {
    try {
        return messageNodeUnsafe(message);
    } catch (err) {
        console.error('message', message?.id, err);
        return el('div', { class: 'msg in', 'data-at': message?.at ?? 0, 'data-id': message?.id ?? '' }, el('div', { class: 'bubble' }, el('i', {}, `⚠ ${T.cannotShow}`)));
    }
}

// The name of who sent (a status, a group message): a click opens their contact, like the avatar of a chat
function senderLink(message, label) {
    if (message.fromMe || !message.senderNumber) return label;
    const info = { id: `${message.senderNumber}@c.us`, name: message.sender || `+${message.senderNumber}` };
    return el('button', { type: 'button', class: 'sender-link', title: T.contact.title, onclick: (event) => { event.stopPropagation(); showContact(info); } }, label);
}

function messageNodeUnsafe(message) {
    // "X's security code changed": a centered notice, not a bubble
    if (message.notice) {
        return el('div', { class: 'msg sys', 'data-at': message.at, 'data-id': message.id },
            el('div', { class: 'notice' }, message.notice.kind === 'security' ? T.securityChanged(message.notice.who) : T.systemNotice(message.notice.text), ` · ${fmtTime(message.at)}`));
    }
    const isSticker = message.type === 'sticker';
    const isStatus = state.chat === 'status@broadcast';
    const author = isStatus ? (message.fromMe ? T.you : message.sender || T.unknownStatusAuthor) : null;
    const text = message.body ?? '';
    const watched = message.watch?.length ? message.watch : null;
    const mark = watched?.find(h => h.start != null);
    const bubble = el('div', { class: `bubble${watched ? ' watched' : ''}` },
        isStatus ? el('header', { class: 'status-meta' },
            el('strong', { class: 'status-author' }, senderLink(message, author)),
            el('time', { datetime: new Date(message.at).toISOString() }, fmtFull(message.at)))
            : state.info?.isGroup && !message.fromMe && message.sender
                ? el('div', { class: 'sender' }, senderLink(message, message.sender)) : null,
        message.quoted ? el('div', { class: 'quote' }, message.quoted.missing
            ? el('i', {}, T.quotedGone)
            : [el('div', { class: 'qwho' }, message.quoted.fromMe ? T.you : (message.quoted.sender ?? '')), el('div', { class: 'qtext' }, `${message.quoted.deleted ? '🗑️ ' : ''}${message.quoted.body || `[${message.quoted.type}]`}`)]) : null,
        mediaNode(message),
        message.location ? el('div', { class: 'text' }, `📍 ${T.location}: `, el('a', { href: `https://www.openstreetmap.org/?mlat=${message.location.lat}&mlon=${message.location.lng}`, target: '_blank', rel: 'noopener noreferrer' }, `${message.location.lat}, ${message.location.lng}`)) : null,
        text && message.type !== 'location' ? el('div', { class: `text${onlyEmoji(text) ? ' big' : ''}` }, mark
            ? [...linkify(text.slice(0, mark.start)), el('mark', { class: 'watch-mark', title: `${T.watchedBy}: ${mark.rule}` }, text.slice(mark.start, mark.end)), ...linkify(text.slice(mark.end))]
            : linkify(text)) : null,
        watched ? el('div', { class: 'watch-label' }, `🔎 ${T.watchedBy}: ${watched.map(h => h.rule).join(', ')}`) : null,
        message.transcription ? el('div', { class: 'transcription' }, `📝 ${message.transcription}`) : null,
        isStatus ? null : el('div', { class: 'meta' }, fmtTime(message.at)));

    const flagged = message.deleted || message.edits.length;
    const labels = [];
    if (message.deleted) labels.push(el('span', { class: 'deleted' }, `🗑️ ${message.deletedAt ? T.deletedAt(fmtFull(message.deletedAt)) : T.deleted}`));
    if (message.edits.length) labels.push(el('span', { class: 'edited' }, `✏️ ${T.edited}${message.edits.length > 1 ? ` ×${message.edits.length}` : ''}`));
    const inner = flagged
        ? el('div', { class: `flag ${message.deleted ? 'deleted' : ''} ${message.edits.length ? 'edited' : ''}` },
            bubble, el('div', { class: 'label' }, labels), message.edits.map(diffBlock))
        : bubble;
    const selected = state.selected.has(message.id);
    const presentation = isStatus ? 'status-post' : (message.fromMe ? 'out' : 'in');
    const classes = ['msg', presentation, isSticker && 'sticker',
        state.selecting && 'selectable', selected && 'selected'].filter(Boolean).join(' ');
    const reactions = el('div', { class: 'message-reactions' });
    renderReactions(reactions, message);
    const node = el(isStatus ? 'article' : 'div', {
        class: classes, 'data-at': message.at, 'data-id': message.id
    }, inner, reactions);
    if (state.selecting) {
        node.addEventListener('click', (event) => {
            if (event.target.closest('a, video, audio')) return;
            if (state.selected.has(message.id)) state.selected.delete(message.id); else state.selected.add(message.id);
            node.classList.toggle('selected', state.selected.has(message.id));
            const button = document.getElementById('export-selected');
            if (button) { button.disabled = !state.selected.size; button.textContent = `⬇ ${T.exportSelected(state.selected.size)}`; }
        });
    }
    return node;
}

/* the list of chats */
// The whole list once; the search box filters it here (it used to ask the server again on every key)
// The chats of History: "loading" while they come; a first ask that fails (the bot still starting, a request that hung)
// is asked again once, then an error with "Try again" in place of an empty list
async function loadChats() {
    const list = document.getElementById('chats');
    if (list && !state.chats?.length) list.replaceChildren(el('div', { class: 'empty' }, T.loading));
    let chats = null;
    for (let attempt = 0; attempt < 2 && !chats; attempt++) {
        if (attempt) await new Promise(r => setTimeout(r, 1500));
        try {
            const response = await api('/api/chats');
            if (response.ok) chats = (await response.json()).chats ?? null;
        } catch (error) {
            if (error.message === 'login') throw error;
        }
    }
    if (!chats) {
        document.getElementById('chats')?.replaceChildren(el('div', { class: 'empty' }, el('p', {}, T.chatsFailed),
            el('button', { class: 'btn', onclick: () => loadChats() }, `↻ ${T.retry ?? T.refresh}`)));
        return;
    }
    state.chats = chats;
    renderChats();
}

function chatMatches(chat, q) {
    if (!q) return true;
    const number = q.replace(/\D/g, '');
    return chat.name.toLowerCase().includes(q) || (number !== '' && chat.id.split('@')[0].replace(/\D/g, '').includes(number));
}

function renderChats() {
    const list = document.getElementById('chats');
    if (!list) return;
    const q = (document.getElementById('chat-search')?.value ?? '').trim().toLowerCase();
    list.replaceChildren(...state.chats.filter(chat => chatMatches(chat, q)).slice(0, 300).map(chat => el('button', { class: `chat${chat.id === 'status@broadcast' ? ' status-chat' : ''}${state.chat === chat.id ? ' active' : ''}`, onclick: () => openChat(chat.id) },
        avatar(chat),
        el('div', { class: 'info' },
            el('div', { class: 'row' }, el('span', { class: 'name' }, chat.name), el('span', { class: 'when' }, chat.lastAt ? fmtDate(chat.lastAt) : '')),
            el('div', { class: 'row' },
                el('span', { class: 'last' }, chat.last ? `${chat.last.fromMe ? `${T.you}: ` : ''}${chat.last.deleted ? '🗑️ ' : ''}${chat.last.media && !chat.last.body ? '📎' : chat.last.body}` : ''),
                chat.deleted ? el('span', { class: 'badge', title: T.deleted }, chat.deleted) : null)))));
}

/* a chat */
// From a /watch match: the chat opens (oldest first) a little before the message, which is brought to the screen and flashes
async function jumpToMessage({ chat, id, at }) {
    document.querySelectorAll('.overlay').forEach(node => node.remove());
    state.historyTab = 'chats';
    await show('history');
    await openChat(chat, '', { id, at });
}

async function openChat(id, q = '', focus = null) {
    // from another page (Monitor, Show, Stats...) with History last left on Forwards: the chats tab first, or there
    // is no panel to draw the chat in
    if (!document.getElementById('main')) {
        state.historyTab = 'chats';
        await show('history');
        if (!document.getElementById('main')) return;
    }
    state.chat = id;
    state.from = focus ? Math.max(0, focus.at - 3600_000) : null;
    if (focus) state.mode = 'start';
    state.to = null;
    state.q = q;
    state.next = null;
    state.atEnd = false;
    document.querySelector('.app')?.classList.add('chat-open');
    renderChats();
    // Without the chat (a network failure on the phone), back to the list instead of an empty panel
    const info = await api(`/api/chat?chat=${encodeURIComponent(id)}`).then(r => r.json()).catch(() => null);
    if (!info?.id) { state.chat = null; state.info = null; closeChat(); renderChats(); return; }
    state.info = info;
    renderMain();
    await loadMessages(true);
    if (focus) {
        const find = () => [...document.querySelectorAll('.msg')].find(node => node.dataset.id === focus.id);
        for (let i = 0; i < 10 && !find() && state.next; i++) await loadMessages(false);
        const node = find();
        node?.scrollIntoView({ block: 'center' });
        node?.classList.add('flash');
    }
}

const startOfDay = (days) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days); return d.getTime(); };
const inputToMs = (value) => (value ? new Date(value).getTime() : null);
const msToInput = (ms) => (ms ? new Date(ms - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');

async function showContact(info) {
    if (document.querySelector('.contact-dialog')) return;
    const labels = T.contact;
    const details = el('div', { 'aria-live': 'polite' }, T.loading);
    const dialog = el('dialog', { class: 'modal contact-dialog', 'aria-label': labels.title },
        el('div', { class: 'contact-heading' },
            el('button', { class: 'contact-photo', type: 'button', title: labels.photo ?? info.name,
                'aria-label': labels.photo ?? info.name, onclick: () => showPhoto(info) }, avatar(info, null)),
            el('h3', {}, info.name)),
        details,
        el('div', { class: 'modal-actions' },
            el('button', { class: 'btn', onclick: () => dialog.close() }, labels.close)));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();

    try {
        const response = await api(`/api/contact?chat=${encodeURIComponent(info.id)}`);
        if (!response.ok) throw new Error('contact');
        const profile = await response.json();
        if (!dialog.open) return;
        dialog.querySelector('h3').textContent = profile.name;
        const yesNo = value => value == null ? labels.unknown : (value ? labels.yes : labels.no);
        const fields = [
            [labels.phone, profile.phone || labels.unknown],
            [labels.profileName, profile.profileName !== profile.name ? profile.profileName : null],
            [labels.about, profile.about || labels.unknown],
            [labels.verified, profile.verified === true ? `🔵 ${labels.yes}` : yesNo(profile.verified)],
            [labels.business, profile.business == null ? null : yesNo(profile.business)],
            [labels.businessName, profile.businessName],
            [labels.description, profile.description],
            [labels.saved, profile.saved == null ? null : yesNo(profile.saved)],
            [labels.blocked, profile.blocked == null ? null : yesNo(profile.blocked)],
            [labels.lastSeen, profile.lastSeen ? fmtFull(profile.lastSeen) : null],
            [labels.lastStatus, profile.lastStatus ? el('button', {
                class: 'btn', onclick: () => { dialog.close(); jumpToMessage(profile.lastStatus); }
            }, fmtFull(profile.lastStatus.at)) : null]
        ];
        details.replaceChildren(el('dl', { class: 'contact-details' },
            fields.filter(([, value]) => value).flatMap(([label, value]) => [
                el('dt', {}, label), el('dd', {}, value)
            ])));
    } catch {
        if (dialog.open) details.textContent = labels.failed;
    }
}

function showPhoto(info) {
    const dialog = el('dialog', { class: 'modal contact-photo-dialog', 'aria-label': info.name },
        el('img', { src: `/api/photo?chat=${encodeURIComponent(info.id)}`, alt: info.name }),
        el('button', { class: 'btn', onclick: () => dialog.close() }, T.contact.close));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
}

function renderMain() {
    const info = state.info;
    const main = document.getElementById('main');
    const fromInput = el('input', { type: 'datetime-local', id: 'from', value: msToInput(state.from) });
    const toInput = el('input', { type: 'datetime-local', id: 'to', value: msToInput(state.to) });
    const apply = () => { state.from = inputToMs(fromInput.value); state.to = inputToMs(toInput.value); loadMessages(true); };
    const quick = (label, from) => el('button', { class: 'btn', onclick: () => { state.from = from; state.to = null; renderMain(); loadMessages(true); } }, label);
    const search = el('input', { type: 'search', placeholder: T.searchMsgs, value: state.q, onkeydown: (event) => { if (event.key === 'Enter') { state.q = event.target.value.trim(); loadMessages(true); } } });
    main.replaceChildren(
        el('div', { class: 'main-head' },
            el('button', { class: 'btn back', onclick: closeChat }, `← ${T.back}`),
            el('div', { class: 'grow' },
                el('button', { class: 'contact-trigger', title: T.contact.title, onclick: () => showContact(info) },
                    avatar(info), el('span', { class: 'name' }, info.name)),
                el('div', { class: 'sub', id: 'showing' }, '')),
            el('button', { class: 'btn', title: T.clearHistory, onclick: clearHistory }, '🧹')),
        el('div', { class: 'toolbar' },
            el('label', {}, T.from, fromInput), el('label', {}, T.to, toInput),
            el('button', { class: 'btn', onclick: apply }, T.apply),
            quick(T.all, null), quick(T.today, startOfDay(0)), quick(T.days7, startOfDay(7)), quick(T.days30, startOfDay(30)),
            el('span', { class: 'grow' }),
            search,
            el('a', { class: 'btn', href: exportUrl() }, `⬇ ${T.exportChat}`),
            el('label', {}, `↕ ${T.order}`, el('select', { onchange: (event) => { state.mode = event.target.value; localStorage.setItem('zb_order', state.mode); renderMain(); loadMessages(true); } },
                [['newest', T.newestFirst], ['recent', T.newestBottom], ['start', T.oldestFirst]].map(([value, label]) => el('option', { value, selected: state.mode === value }, label)))),
            el('button', { class: `btn${state.selecting ? ' on' : ''}`, onclick: () => { state.selecting = !state.selecting; state.selected = new Set(); renderMain(); loadMessages(true); } }, `☑ ${T.select}`),
            state.selecting ? el('button', { class: 'btn on', disabled: !state.selected.size, id: 'export-selected', onclick: exportSelected }, `⬇ ${T.exportSelected(state.selected.size)}`) : null),
        el('div', { class: 'messages', id: 'messages', onscroll: onScroll }));
}

/* delete the history of the open chat, keeping the deleted, the edited and the reacted messages */
async function clearHistory() {
    const chat = state.chat;
    const preview = await manage({ section: 'chat', op: 'preview', chat });
    if (preview.error) { messageBox(preview.error); return; }
    if (!preview.total) { messageBox(T.clearEmpty); return; }
    // By default the deleted, edited and reacted messages stay; the box deletes everything
    openForm({
        title: T.clearTitle(preview.name),
        fields: [{ type: 'note', name: 'info', text: T.clearInfo(preview) }, { type: 'checkbox', name: 'all', label: T.clearAll(preview.total) }],
        submitLabel: `🧹 ${T.clearBtn}`,
        onSubmit: async (body) => {
            if (!body.all && !preview.removed) return { error: T.clearNothing };
            const result = await manage({ section: 'chat', op: 'clear', chat, confirm: preview.name, all: body.all });
            if (result.error) return result;
            await loadChats();
            const info = await (await api(`/api/chat?chat=${encodeURIComponent(chat)}`)).json().catch(() => null);
            if (info?.id) { state.info = info; renderMain(); await loadMessages(true); }
            else { state.chat = null; showHistory(document.getElementById('content')); }
            return result;
        }
    });
}

// The big flush: the history of every chat, with the same box that also takes the deleted, edited and reacted ones
async function clearEverything() {
    const preview = await manage({ section: 'chat', op: 'previewAll' });
    if (preview.error) { messageBox(preview.error); return; }
    if (!preview.total) { messageBox(T.flushEmpty); return; }
    openForm({
        title: T.flushAll,
        fields: [
            { type: 'note', name: 'warning', text: T.flushWarning(preview.chats), warn: true },
            { type: 'note', name: 'info', text: T.clearInfo(preview) },
            { type: 'checkbox', name: 'all', label: T.clearAll(preview.total) }
        ],
        submitLabel: `🧹 ${T.flushBtn}`,
        onSubmit: async (body) => {
            if (!body.all && !preview.removed) return { error: T.clearNothing };
            const result = await manage({ section: 'chat', op: 'clearAll', confirm: preview.confirm, all: body.all });
            if (result.error) return result;
            state.chat = null;
            showHistory(document.getElementById('content'));
            return result;
        }
    });
}

async function exportSelected() {
    const response = await api('/api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat: state.chat, ids: [...state.selected] }) });
    if (!response.ok) return;
    const blob = await response.blob();
    const link = el('a', { href: URL.createObjectURL(blob), download: /filename\*=UTF-8''([^;]+)/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'chat.pdf' });
    document.body.append(link);
    link.click();
    link.remove();
}

const exportUrl = () => {
    const params = new URLSearchParams({ chat: state.chat });
    if (state.from) params.set('from', state.from);
    if (state.to) params.set('to', state.to);
    if (state.q) params.set('q', state.q);
    return `/api/export?${params}`;
};

function historyNotice() {
    const info = state.info;
    const from = state.from ?? info.firstAt;
    const to = state.to ?? info.lastAt;
    return el('div', { class: 'notice' },
        el('b', {}, T.history(info.name, fmtFull(from), fmtFull(to))), el('br'),
        T.counts(info.total, info.deleted, info.edited));
}

async function loadMessages(reset) {
    if (state.loading || (!reset && (state.atEnd || !state.next))) return;
    state.loading = true;
    const box = document.getElementById('messages');
    const params = new URLSearchParams({ chat: state.chat, order: state.mode === 'start' ? 'asc' : 'desc', limit: state.pageSize });
    if (state.from) params.set('from', state.from);
    if (state.to) params.set('to', state.to);
    if (state.q) params.set('q', state.q);
    if (!reset && state.next) params.set('cursor', state.next);
    try {
        const data = reset ? await apiProgress(`/api/messages?${params}`, T.loadingFor(state.info?.name ?? '')) : await (await api(`/api/messages?${params}`)).json();
        if (!Array.isArray(data.messages)) throw new Error('bad answer');
        const list = state.mode === 'recent' ? data.messages.slice().reverse() : data.messages;
        state.next = data.next;
        state.atEnd = !data.next;
        if (reset) {
            box.replaceChildren(historyNotice());
            if (!list.length) box.append(el('div', { class: 'empty' }, T.noMessages));
        }
        const nodes = withDays(list);
        if (state.mode === 'recent' && !reset) {
            const before = box.scrollHeight;
            const anchor = box.querySelector('.notice').nextSibling;
            nodes.forEach(node => box.insertBefore(node, anchor));
            box.scrollTop = box.scrollHeight - before;
        } else {
            box.append(...nodes);
            if (reset) box.scrollTop = state.mode === 'recent' ? box.scrollHeight : 0;
        }
        if (reset && state.mode === 'recent') box.scrollTop = box.scrollHeight;
        box.querySelector('.more')?.remove();
        if (state.mode === 'recent') {
            // (older ones come when you scroll up)
        } else if (state.next) {
            box.append(el('button', { class: 'btn more', onclick: () => loadMessages(false) }, T.loadMore));
        } else if (list.length || !reset) {
            box.append(el('div', { class: 'notice more' }, T.noMore));
        }
        const shown = box.querySelectorAll('.msg');
        document.getElementById('showing').textContent = shown.length ? T.showing(fmtFull(Number(shown[0].dataset.at)), fmtFull(Number(shown[shown.length - 1].dataset.at))) : '';
    } catch (err) {
        console.error('messages', err);
        box.querySelector('.more')?.remove();
        box.append(el('button', { class: 'btn more', onclick: () => loadMessages(reset) }, `⚠ ${T.loadMore}`));
    } finally {
        state.loading = false;
    }
}

// A day chip before the first message of each day
function withDays(messages) {
    const nodes = [];
    let day = null;
    for (const message of messages) {
        const key = dayKey(message.at);
        if (key !== day) {
            nodes.push(el('div', { class: 'day' }, fmtDate(message.at)));
            day = key;
        }
        nodes.push(messageNode(message));
    }
    return nodes;
}

function onScroll(event) {
    const box = event.target;
    if (state.mode === 'recent' && box.scrollTop < 120) loadMessages(false);
    if (state.mode !== 'recent' && box.scrollHeight - box.scrollTop - box.clientHeight < 300) loadMessages(false);
}

/* start */
async function start() {
    const session = await (await fetch('/api/session', { credentials: 'same-origin' })).json();
    // The language is the bot's (zapbot.lang). What you pick with the button wins until the bot's language changes
    const botLang = String(session.lang ?? 'en').startsWith('pt') ? 'pt' : 'en';
    if (localStorage.getItem('zb_bot_lang') !== botLang) {
        localStorage.setItem('zb_bot_lang', botLang);
        localStorage.removeItem('zb_lang');
    }
    setLanguage(localStorage.getItem('zb_lang') || botLang);
    state.pageSize = session.pageSize ?? 100;
    state.refreshSeconds = session.refreshSeconds ?? 15;
    state.needsCode = Boolean(session.needsCode);
    state.humanCheck = Boolean(session.humanCheck);
    state.captcha = Boolean(session.captcha);
    state.version = session.version ?? '';
    // the label of this instance (zapbot.web.label; another Docker instance: its name), to tell the bots apart
    state.label = session.label ?? '';
    // the version too (as the login shows it), to tell a deploy reached the server: "ZapBot 1.0.29 (devel) (git+abc1234/HEAD)"
    const titled = `ZapBot${state.version ? ` ${state.version}` : ''}`;
    document.title = state.label ? `${state.label} · ${titled}` : titled;
    // The first setup (or a recovery): the single-use link of the log brings its token after the #
    const setupToken = location.pathname === '/setup' ? location.hash.slice(1) : '';
    if (setupToken) return showSetup(setupToken);
    if (session.setup) return showSetupMissing();
    if (!session.authenticated) return showLogin();
    startSessionChecks();
    startRefresh();

    const rail = el('nav', { class: 'rail' },
        state.label ? el('div', { class: 'rail-label', title: state.label }, state.label) : null,
        ...[['home', '🏠', T.home], ['history', '💬', T.navHistory], ['show', '🏴‍☠️', T.spy.nav], ['gallery', '🖼️', T.gal.nav], ['monitor', '👀', T.mon.nav], ['watch', '🔎', T.watchNav], ['forward', '📨', T.forwardNav], ['away', '🏖️', T.awayNav], ['groups', '👥', T.groupsNav], ['aliases', '⚡', T.aliases], ['notes', '📝', T.notes], ['schedule', '⏰', T.schedule],
            ['finance', '📈', T.financeNav], ['health', '🩺', T.health.nav], ['flows', '🤖', T.flowsNav], ['stats', '📊', T.stats], ['settings', '⚙️', T.settings]].map(([name, icon, label]) =>
            el('button', { class: `rail-btn${state.view === name ? ' active' : ''}`, 'data-view': name, title: label, 'aria-label': label, onclick: () => show(name) },
                el('span', { class: 'icon' }, icon), el('span', { class: 'cap' }, label))),
        el('span', { class: 'grow' }),
        el('button', { class: 'rail-btn', title: themeLabel(), 'aria-label': T.theme, onclick: () => { theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]; localStorage.setItem('zb_theme', theme); applyTheme(); start(); } },
            el('span', { class: 'icon' }, themeIcon()), el('span', { class: 'cap' }, T.theme)),
        el('button', { class: 'rail-btn', title: T.language, 'aria-label': T.language, onclick: () => { setLanguage(state.lang === 'pt' ? 'en' : 'pt', true); start(); } },
            el('span', { class: 'icon' }, state.lang === 'pt' ? 'PT' : 'EN'), el('span', { class: 'cap' }, T.language)),
        el('button', { class: 'rail-btn', title: T.logout, 'aria-label': T.logout, onclick: async () => { await fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); forgetOffline(); showLogin(); } },
            el('span', { class: 'icon' }, '⏻'), el('span', { class: 'cap' }, T.logout)));
    root.replaceChildren(el('div', { class: 'shell' }, rail, el('div', { class: 'view', id: 'content' })));
    registerWorker();
    if (!document.querySelector('.offline-bar')) watchConnection();
    document.querySelector('.pair-bar')?.remove();
    watchPairing();
    // A link into the page (a notice clicked, a shortcut of the installed app): it opens there, once
    const link = new URLSearchParams(location.search);
    if ([...link].length) {
        history.replaceState(null, '', '/');
        if (await openLink(link) !== null) return;
    }
    await show(state.view);
}

/* the sections (the icons on the left) */
async function show(view, tab = null) {
    // Alerts and Crypto are tabs of Finance: the old links (?view=alerts, a price notice) open it on their tab
    if (view === 'alerts' || view === 'crypto') return show('finance', view === 'alerts' ? 'alerts' : tab);
    state.view = view;
    document.querySelectorAll('.rail-btn[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    if (view === 'health') document.querySelector('.pair-bar')?.setAttribute('hidden', '');
    // Each visit draws in a pane of its own: a screen still loading when you go to another one ends in a pane that
    // is no longer on the page, instead of drawing over the new one
    const content = el('div', { class: 'pane' });
    document.getElementById('content').replaceChildren(content);
    // A screen is never "Loading...": the bar in the middle goes from 0 to 100% while it loads
    // cancelled: an empty pane in its place (the screen still loading ends in the one no longer on the page)
    const bar = progressBar(T.loading, () => {
        if (content.isConnected) document.getElementById('content').replaceChildren(el('div', { class: 'pane' }, el('div', { class: 'empty' }, T.cancelled)));
    });
    bar.creep();
    try {
        if (view === 'home') await showHome(content);
        else if (view === 'notes') await showNotes(content);
        else if (view === 'stats') await showStats(content);
        else if (view === 'show') await showSpy(content);
        else if (view === 'monitor') await showMonitor(content);
        else if (view === 'flows') await lazyScript('/flows.js').then(() => showFlows(content)); // src/web/public/flows.js
        else if (view === 'forward') await showForward(content); // src/web/public/forward.js
        else if (view === 'groups') await showGroups(content); // src/web/public/groups.js
        else if (view === 'away') await showAway(content); // src/web/public/away.js
        else if (view === 'finance') await lazyScript('/crypto.js').then(() => showCrypto(content, tab)); // src/web/public/crypto.js: DeFi, Wallets, Report, Alerts
        else if (view === 'gallery') await showGallery(content);
        else if (view === 'health') await showHealth(content);
        else if (['watch', 'aliases', 'schedule', 'settings'].includes(view)) await showList(content, view);
        else await showHistory(content);
    } finally {
        bar.done();
    }
}

// A message search in every chat: the results replace the list; a click opens that chat with the same search
async function searchEverywhere(q) {
    if (!q) return loadChats();
    const { results } = await (await api(`/api/search?q=${encodeURIComponent(q)}`)).json();
    const list = document.getElementById('chats');
    list.replaceChildren(el('div', { class: 'notice' }, T.searchResults(results.length)), ...results.map(r => el('button', { class: 'chat', onclick: () => { state.q = q; openChat(r.chat, q); } },
        avatar({ id: r.chat, name: r.chatName }),
        el('div', { class: 'info' }, el('div', { class: 'row' }, el('span', { class: 'name' }, r.chatName), el('span', { class: 'when' }, fmtDate(r.at))),
            el('div', { class: 'last' }, `${r.fromMe ? `${T.you}: ` : (r.sender ? `${r.sender}: ` : '')}${r.deleted ? '🗑️ ' : ''}${r.body}`)))));
}

// The panel with no chat: on the phone it also has ← back, so it never hides the list without a way out
const closeChat = () => document.querySelector('.app')?.classList.remove('chat-open');
const emptyMain = () => [el('div', { class: 'main-head phone-only' }, el('button', { class: 'btn back', onclick: closeChat }, `← ${T.back}`)),
    el('div', { class: 'empty-main' }, T.pick)];

/* History: the chats, or (the tab) the forwards of /bot +f */
function historyTabs(content) {
    const tab = state.historyTab ?? 'chats';
    return el('div', { class: 'settings-tabs history-tabs', role: 'tablist' }, [['chats', '💬', T.chats], ['forwards', '↪️', T.fwd.tab]].map(([name, icon, label]) =>
        el('button', { class: `settings-tab${tab === name ? ' on' : ''}`, role: 'tab', 'aria-selected': String(tab === name), onclick: () => {
            if (state.historyTab === name) return;
            state.historyTab = name;
            showHistory(content);
        } }, el('span', { class: 'settings-tab-icon' }, icon), el('span', {}, label))));
}

async function showHistory(content) {
    if (state.historyTab === 'forwards') {
        const page = el('div', { class: 'history-forwards' });
        content.replaceChildren(el('div', { class: 'history-wrap' }, historyTabs(content), page));
        return showForwards(page);
    }
    const searchBox = el('input', { id: 'chat-search', type: 'search', placeholder: T.search, oninput: renderChats });
    const globalBox = el('input', { id: 'global-search', type: 'search', placeholder: T.searchAll, onkeydown: (event) => { if (event.key === 'Enter') searchEverywhere(event.target.value.trim()); } });
    content.replaceChildren(el('div', { class: 'history-wrap' }, historyTabs(content), el('div', { class: `app${state.chat && state.info ? ' chat-open' : ''}` },
        el('div', { class: 'side' },
            el('div', { class: 'side-head' }, el('span', { class: 'title' }, T.chats), el('button', { class: 'btn', title: T.flushAll, onclick: clearEverything }, '🧹')),
            el('p', { class: 'side-hint muted' }, T.pageHint.history),
            el('div', { class: 'search' }, searchBox, globalBox),
            el('div', { class: 'chats', id: 'chats' })),
        el('div', { class: 'main', id: 'main' }, ...emptyMain()))));
    await loadChats();
    if (state.chat && state.info) { renderMain(); await loadMessages(true); }
    else state.chat = null;
}

/*
 * Messages › Message Routing (/bot +f): the cards, the destinations (+ and the 🗑️), the forwards per day, who and where from
 * the most, and the list with its filters (a message opens in its chat)
 */
async function showForwards(page, days = state.fwdDays ?? 30) {
    const F = T.fwd;
    state.fwdDays = days;
    const data = await apiProgress(`/api/forwards?days=${days}`, T.loading);
    if (!page.isConnected) return;
    const again = () => showForwards(page, days);
    const c = data.cards;
    const queued = data.queue.reduce((a, q) => a + q.n, 0);
    const period = el('select', { onchange: (event) => showForwards(page, Number(event.target.value)) }, [7, 30, 90, 365].map(n => el('option', { value: n, selected: n === days }, T.days(n))));
    const head = el('div', { class: 'page-head' }, el('h2', {}, F.title), el('div', { class: 'toolbar-inline' }, el('label', {}, T.periodLabel, period),
        el('button', { class: 'btn', onclick: again }, '↻')));
    const cards = el('div', { class: 'cards kpis' }, kpi(F.today, num(c.today)), kpi(F.week, num(c.week)), kpi(F.month, num(c.month)), kpi(F.back, num(c.back)),
        kpi(F.dropped, num(c.dropped)), kpi(F.failed, num(c.failed)), kpi(F.queue, num(queued)));

    const addDest = async () => {
        const chats = await api('/api/chats').then(r => r.json()).catch(() => ({ chats: [] }));
        const groups = (chats.chats ?? []).filter(x => String(x.id).endsWith('@g.us'));
        openForm({ title: F.add, submitLabel: F.add, fields: [
            { name: 'dest', label: F.destField, placeholder: F.destPlaceholder },
            { name: 'group', label: F.scope, type: 'select', options: [['', F.privates], ...groups.map(g => [g.id, `👥 ${g.name}`])] }
        ], onSubmit: async (body) => {
            const r = await manage({ section: 'forward', op: 'add', dest: body.dest, group: body.group || null });
            if (r.error) return r;
            again();
            return null;
        } });
    };
    const destRows = data.destinations.map(d => el('tr', {},
        el('td', {}, d.name), el('td', {}, d.scope ?? F.privates), el('td', { class: 'nowrap' }, num(d.week)),
        el('td', { class: 'nowrap' }, d.last ? fmtFull(d.last) : '—'),
        el('td', { class: 'nowrap' }, d.queue ? `📧 ${d.queue.n} · ${F.nextEmail} ${fmtTime(d.queue.at)}` : ''),
        el('td', { class: 'row-actions' }, el('button', { class: 'icon-btn', title: T.remove, onclick: () => confirmBox({ title: F.destinations,
            text: F.remove.replace('{name}', d.name).replace('{scope}', d.scope ?? F.privates), action: async () => {
                const r = await manage({ section: 'forward', op: 'delete', dest: d.dest, group: d.group });
                if (r.error) return r;
                again();
                return null;
            } }) }, '🗑️'))));
    const destinations = el('div', { class: 'chartcard wide' }, el('div', { class: 'page-head' }, el('h3', {}, F.destinations), el('button', { class: 'btn', onclick: addDest }, F.add)),
        destRows.length ? el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, [F.destinations, F.scope, F.week, F.last, F.queue, ''].map(h => el('th', {}, h)))), el('tbody', {}, destRows)))
            : el('div', { class: 'empty' }, F.none));

    const labels = data.perDay.map(d => shortDay(d.day));
    const chart = el('div', { class: 'chartcard wide' }, el('h3', {}, F.perDay),
        barChart({ labels, width: 1120, height: 180, tipText: (i) => { const d = data.perDay[i]; return `${shortDay(d.day)}: ↪️ ${d.out} · ↩️ ${d.back} · ✂️ ${d.dropped} · ❌ ${d.failed}`; },
            series: [{ values: data.perDay.map(d => d.out), class: 'bar-text' }, { values: data.perDay.map(d => d.back), class: 'bar-media' }] }),
        el('div', { class: 'legend' }, el('span', {}, el('i', { class: 'swatch bar-text' }), F.kinds.out), el('span', {}, el('i', { class: 'swatch bar-media' }), F.kinds.back)));
    const ranks = (items) => items.length ? rankList(items.map(x => ({ name: x.name, msgs: x.n, media: 0 })), items.reduce((a, x) => a + x.n, 0), { kind: 'person' }) : el('div', { class: 'empty' }, '—');
    const tops = el('div', { class: 'charts' }, el('div', { class: 'chartcard' }, el('h3', {}, F.senders), ranks(data.topSenders)),
        el('div', { class: 'chartcard' }, el('h3', {}, F.origins), ranks(data.topOrigins)));

    const list = el('div', { class: 'chartcard wide' });
    page.replaceChildren(el('div', { class: 'page' }, head, el('p', { class: 'muted' }, F.hint), cards, destinations, el('div', { class: 'charts' }, chart), tops, list));
    await forwardsList(list, data, days);
}

// The list of the forwards: the filters in one row, pages of 50, the message opens in its chat
async function forwardsList(box, overview, days, filters = state.fwdFilters ?? {}, pageN = 0) {
    const F = T.fwd;
    state.fwdFilters = filters;
    const query = new URLSearchParams({ days, page: pageN, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
    const data = await api(`/api/forwards/history?${query}`).then(r => r.json()).catch(() => ({ rows: [], total: 0, page: 0, pages: 1, types: [] }));
    const set = (key) => (event) => forwardsList(box, overview, days, { ...filters, [key]: event.target.value }, 0);
    const select = (key, first, options) => el('select', { onchange: set(key) }, el('option', { value: '' }, first),
        options.map(([v, label]) => el('option', { value: v, selected: filters[key] === v }, label)));
    const search = el('input', { type: 'search', placeholder: T.filter, value: filters.q ?? '', onkeydown: (event) => { if (event.key === 'Enter') set('q')(event); } });
    const bar = el('div', { class: 'toolbar-inline fwd-filters' },
        select('kind', F.allKinds, Object.entries(F.kinds)),
        select('dest', F.allDest, overview.destinations.map(d => [d.dest, d.name]).filter((x, i, all) => all.findIndex(y => y[0] === x[0]) === i)),
        select('type', F.allTypes, data.types.map(t => [t, t])), search);
    const rows = data.rows.map(r => el('tr', { title: r.error ?? '' },
        el('td', { class: 'nowrap' }, fmtFull(r.at)),
        el('td', { class: 'nowrap' }, F.kinds[r.kind] ?? r.kind),
        el('td', {}, [r.senderName, r.originName && r.originName !== r.senderName ? `· ${r.originName}` : null].filter(Boolean).join(' ')),
        el('td', {}, r.destName ?? r.dest ?? '—'),
        el('td', { class: 'nowrap' }, r.type ?? ''),
        el('td', {}, r.link ? el('a', { href: '#', class: 'link', title: T.openInHistory, onclick: (event) => { event.preventDefault(); jumpToMessage(r.link); } }, r.preview || `(${r.type})`)
            : (r.preview || (r.error ? `⚠ ${r.error}` : '')))));
    const pager = el('div', { class: 'toolbar-inline' },
        el('button', { class: 'btn', disabled: data.page <= 0, onclick: () => forwardsList(box, overview, days, filters, data.page - 1) }, F.prev),
        el('span', { class: 'muted' }, F.pageOf(data.page + 1, data.pages, num(data.total))),
        el('button', { class: 'btn', disabled: data.page + 1 >= data.pages, onclick: () => forwardsList(box, overview, days, filters, data.page + 1) }, F.next));
    box.replaceChildren(el('h3', {}, F.list), bar,
        rows.length ? el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['when', 'status', 'from', 'to', 'type', 'text'].map(k => el('th', {}, F.col[k])))), el('tbody', {}, rows))) : el('div', { class: 'empty' }, F.empty),
        ...(data.pages > 1 ? [pager] : []));
}

/* home: what the bot keeps */
const humanSize = (bytes) => {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let n = bytes;
    let i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
};

async function showHome(content) {
    const bar = progressBar(T.loadingHome);
    let data;
    let stats;
    try {
        data = await apiProgress('/api/overview', '', { bar, from: 0, to: 40 });
        stats = await apiProgress('/api/stats?days=30', '', { bar, from: 40, to: 95 });
    } finally {
        bar.done();
    }
    const { counts, storage, retention } = data;
    const parts = [
        ['database', T.database, storage.database, humanSize(storage.database)],
        ['media', T.media, storage.media.bytes, `${humanSize(storage.media.bytes)} · ${T.files(storage.media.files)}`],
        ['notes', T.notesFiles, storage.notes.bytes, `${humanSize(storage.notes.bytes)} · ${T.files(storage.notes.files)}`],
        ['contacts', T.contacts, storage.contacts.bytes, `${humanSize(storage.contacts.bytes)} · ${T.files(storage.contacts.files)}`],
        ['backups', T.backups, storage.backups.bytes, `${humanSize(storage.backups.bytes)} · ${T.backupsCount(storage.backups.count)}`],
        ['temporary', T.temporary, storage.temporary.bytes, `${humanSize(storage.temporary.bytes)} · ${T.files(storage.temporary.files)}`]
    ];
    // the /stt and /tts models downloaded after the image (STT_MODELS, TTS_VOICES): out of the bar and of the total
    // (fixed files, many times what the bot keeps, they would make the rest a sliver); a line of their own
    const models = storage.models?.bytes || 0;
    const sum = parts.reduce((n, p) => n + p[2], 0) || 1;
    const card = (label, value) => el('div', { class: 'card' }, el('div', { class: 'card-value' }, String(value)), el('div', { class: 'card-label' }, label));
    // Like the storage screen of a phone: the total, one segmented bar and, below, each kind with its color
    const storageCard = el('div', { class: 'storage' },
        el('div', { class: 'storage-head' }, el('span', { class: 'storage-total' }, humanSize(storage.total)), el('span', { class: 'muted grow' }, T.storage),
            el('button', { class: 'btn', title: T.cacheClean, onclick: () => cleanCache(storage) }, `🧹 ${T.cacheBtn}`)),
        el('div', { class: 'stack' }, parts.filter(([, , bytes]) => bytes > 0).map(([key, label, bytes]) => el('span', { class: `seg seg-${key}`, style: `width:${bytes / sum * 100}%`, title: `${label}: ${humanSize(bytes)}` }))),
        el('div', { class: 'storage-legend' }, parts.map(([key, label, bytes, text]) => el('div', { class: 'storage-item' },
            el('span', { class: `dot seg-${key}` }), el('div', {}, el('div', { class: 'storage-name' }, label), el('div', { class: 'muted' }, `${text} · ${Math.round(bytes / sum * 100)}%`))))),
        models ? el('div', { class: 'storage-models muted' }, `🧠 ${T.modelsApart(humanSize(models), humanSize(storage.total + models))} `,
            el('a', { href: '#', class: 'link', onclick: (e) => { e.preventDefault(); show('health'); } }, T.modelsSee)) : null);
    // The first steps (after the first setup), on top until they are done or hidden
    const firstSteps = await onboardingCard();
    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, T.home), el('button', { class: 'btn', onclick: () => show('home') }, `↻ ${T.refresh}`)),
        firstSteps,
        storageCard,
        el('h3', {}, T.counts2),
        el('div', { class: 'cards' },
            card(T.chatsCount, counts.chats), card(T.messagesCount, counts.messages), card(T.deletedCount, counts.deleted), card(T.editedCount, counts.edited),
            card(T.reactionsCount, counts.reactions), card(T.withMedia, counts.withMedia), card(T.notesCount, counts.notes), card(T.tagsCount, counts.tags), card(T.protectedCount, counts.protectedTags)),
        data.span.firstAt ? el('p', { class: 'muted' }, `${T.span}: ${fmtFull(data.span.firstAt)} → ${fmtFull(data.span.lastAt)}`) : null,
        el('h3', {}, T.retention),
        el('div', { class: 'cards' },
            card(T.retText, T.days(retention.messageDays)), card(T.retMedia, T.days(retention.mediaDays)), card(T.retDeleted, T.days(retention.deletedDays)),
            card(T.retEdited, T.days(retention.editedDays)), card(T.retReactions, T.days(retention.reactionDays))),
        el('div', { class: 'section-head' }, el('h3', {}, `${T.statsOverview} · ${T.last30}`), el('button', { class: 'btn', onclick: () => show('stats') }, T.seeAllStats)),
        stats.totals.msgs ? statsBody(stats, { compact: true }) : el('div', { class: 'empty' }, T.noData)));
}

// The /cache of the home: each part with its size, or everything (with the warning); the notes are never in it
function cleanCache(storage) {
    const sized = (label, bytes) => `${label} · ${humanSize(bytes)}`;
    openForm({
        title: T.cacheClean,
        fields: [
            { type: 'checkbox', name: 'retention', label: T.cacheRetention },
            { type: 'checkbox', name: 'media', label: sized(T.media, storage.media.bytes) },
            { type: 'checkbox', name: 'temporary', label: sized(T.temporary, storage.temporary.bytes) },
            { type: 'checkbox', name: 'contacts', label: sized(T.contacts, storage.contacts.bytes) },
            { type: 'checkbox', name: 'backups', label: `${sized(T.backups, storage.backups.bytes)} · ${T.backupsCount(storage.backups.count)}` },
            { type: 'note', name: 'warning', text: T.cacheAllWarning, warn: true },
            { type: 'checkbox', name: 'all', label: T.cacheAll }
        ],
        submitLabel: `🧹 ${T.cacheBtn}`,
        onSubmit: async (body) => {
            if (!Object.values(body).some(Boolean)) return { error: T.cachePick };
            const result = await manage({ section: 'cache', op: 'clean', ...body, confirm: body.all ? 'everything' : undefined });
            if (result.error) return result;
            show('home');
            return result;
        }
    });
}

/* Show: what /show keeps (the deleted, the edited, the reactions, the statuses, the channels) and who is muted */
const SPY_KINDS = { deleted: '🗑️', edited: '✏️', reactions: '😀', status: '📸', channels: '📰' };
const SPY_ALERTS = [['show.alert.deleted', 'deleted'], ['show.alert.edited', 'edited'], ['show.alert.reaction', 'reactions'], ['show.alert.status', 'status']];

function showImage(src, alt) {
    const dialog = el('dialog', { class: 'modal contact-photo-dialog', 'aria-label': alt },
        el('img', { src, alt }), el('button', { class: 'btn', onclick: () => dialog.close() }, T.contact.close));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
}

async function showSpy(content) {
    const S = T.spy;
    state.spy ??= { kind: 'deleted', q: '', person: null };
    const summary = await (await api('/api/show')).json();
    const feed = el('div', { class: 'spy-feed' });
    const more = el('button', { class: 'btn' }, T.loadMore);
    const tabs = el('div', { class: 'spy-tabs' });
    const people = el('div', { class: 'spy-people' });
    // The selection: the cards picked (by click) to take out of the cache at once
    const picked = new Map();
    const pickAll = el('input', { type: 'checkbox', title: S.selectAll, onchange: (event) => {
        // Read once: each setPicked redraws the bar, which recomputes this checkbox
        const on = event.target.checked;
        for (const box of feed.querySelectorAll('.spy-card')) setPicked(box, on);
    } });
    const pickInfo = el('span', { class: 'muted grow' });
    const sweep = el('button', { class: 'btn', onclick: () => sweepPicked() }, '🧹');
    const bar = el('div', { class: 'spy-bar' }, el('label', { class: 'spy-all' }, pickAll, S.selectAll), pickInfo, sweep);
    let next = null;

    function setPicked(box, on) {
        box.classList.toggle('picked', on);
        box.querySelector('.spy-pick').checked = on;
        if (on) picked.set(box.dataset.id, box); else picked.delete(box.dataset.id);
        renderBar();
    }
    // Shift+click: from the last card clicked to this one, all take the state of this one
    let anchor = null;
    function clickCard(box, range) {
        const on = !box.classList.contains('picked');
        const cards = [...feed.querySelectorAll('.spy-card')];
        if (range && anchor?.isConnected) {
            window.getSelection()?.removeAllRanges();
            const [from, to] = [cards.indexOf(anchor), cards.indexOf(box)].sort((a, b) => a - b);
            for (const one of cards.slice(from, to + 1)) setPicked(one, on);
        } else setPicked(box, on);
        anchor = box;
    }
    function renderBar() {
        const total = feed.querySelectorAll('.spy-card').length;
        pickInfo.textContent = picked.size ? S.selected(picked.size) : S.selectHint;
        sweep.disabled = !picked.size;
        sweep.title = S.removeSelected(picked.size);
        pickAll.checked = Boolean(total) && picked.size === total;
        pickAll.indeterminate = picked.size > 0 && picked.size < total;
        bar.hidden = !total;
    }
    function sweepPicked() {
        if (!picked.size) return;
        const ids = [...picked.keys()];
        confirmBox({
            title: S.removeSelected(ids.length), text: S.removeText, submitLabel: `🧹 ${T.remove}`,
            action: async () => { const result = await manage({ section: 'show', op: 'delete', kind: state.spy.kind, ids }); if (!result.error) show('show'); return result; }
        });
    }

    const toggleMute = async (who) => {
        const result = await manage({ section: 'show', op: 'mute', number: who.number, name: who.name });
        if (result.error) messageBox(result.error); else show('show');
    };
    const pickPerson = (who) => { state.spy.person = who.number ? { number: who.number, name: who.name } : null; renderTabs(); renderPeople(); load(true); };

    function card(item) {
        const who = item.person;
        const body = item.kind === 'edited'
            ? [el('div', { class: 'spy-before' }, item.before ?? ''), el('div', { class: 'muted' }, '↓'), el('div', {}, item.after ?? '')]
            : item.kind === 'reactions'
                ? [el('div', { class: 'spy-reaction' }, `${item.reaction.from || '∅'} → ${item.reaction.to || S.removed}`), item.text ? el('div', { class: 'muted' }, item.text) : null]
                : [item.text ? el('div', {}, item.text) : null, item.media ? media(item) : null];
        const box = el('div', { class: 'spy-card', 'data-id': String(item.id), onclick: (event) => {
            // A click on the card (the checkbox included) picks it; the buttons, links and media keep their own
            if (event.target.closest('button, a, img')) return;
            clickCard(box, event.shiftKey);
        } },
            el('input', { type: 'checkbox', class: 'spy-pick', tabindex: '-1', title: S.selectOne }),
            avatar({ id: who.id ?? item.chat, name: who.name }),
            el('div', { class: 'spy-body' },
                el('div', { class: 'spy-head' },
                    el('button', { class: 'link', onclick: () => pickPerson(who) }, who.name),
                    who.muted ? el('span', { title: S.muted }, '🔇') : null,
                    el('span', { class: 'muted' }, fmtFull(item.at))),
                el('button', { class: 'link muted', title: S.openChat, onclick: () => jumpToMessage({ chat: item.chat, id: item.messageId, at: item.sentAt ?? item.at }) }, `💬 ${item.chatName}`),
                el('div', { class: 'spy-text' }, body)),
            el('div', { class: 'row-actions' },
                who.number ? el('button', { class: 'icon-btn', title: who.muted ? S.unmute : S.mute, onclick: () => toggleMute(who) }, who.muted ? '🔊' : '🔇') : null,
                el('button', { class: 'icon-btn', title: S.removeTitle, onclick: () => confirmBox({
                    title: S.removeTitle, text: S.removeText,
                    action: async () => { const result = await manage({ section: 'show', op: 'delete', kind: item.kind, id: item.id }); if (!result.error) show('show'); return result; }
                }) }, '🗑️')));
        return box;
    }

    function media(item) {
        const src = `/api/media?id=${encodeURIComponent(item.messageId)}`;
        if (item.type === 'sticker' && item.sound) return soundSticker(el('img', { class: 'spy-media', src, alt: S.media, loading: 'lazy' }), item.sound);
        return ['image', 'sticker'].includes(item.type)
            ? el('img', { class: 'spy-media', src, alt: S.media, loading: 'lazy', onclick: () => showImage(src, S.media) })
            : el('a', { class: 'btn', href: src, target: '_blank', rel: 'noopener' }, `📎 ${S.media}`);
    }

    async function load(reset) {
        const s = state.spy;
        const params = new URLSearchParams({ kind: s.kind, q: s.q });
        if (s.person) params.set('person', s.person.number);
        if (!reset && next) params.set('before', String(next));
        const page = await (await api(`/api/show/items?${params}`)).json();
        next = page.next;
        if (reset) { feed.replaceChildren(); picked.clear(); anchor = null; }
        if (reset && !page.items.length) feed.append(el('div', { class: 'empty' }, S.empty));
        feed.append(...page.items.map(card));
        more.hidden = !next;
        renderBar();
    }
    more.addEventListener('click', () => load(false));

    function renderTabs() {
        tabs.replaceChildren(...Object.entries(SPY_KINDS).map(([kind, icon]) => el('button', {
            class: `btn${state.spy.kind === kind ? ' on' : ''}`, onclick: () => { state.spy.kind = kind; renderTabs(); load(true); }
        }, `${icon} ${S.kinds[kind]} · ${summary.counts[kind]}`)),
        state.spy.person ? el('button', { class: 'btn chip', onclick: () => pickPerson({}) }, `👤 ${state.spy.person.name} ✕`) : el('span'));
    }

    const search = el('input', { type: 'search', placeholder: S.search, value: state.spy.q,
        onkeydown: (event) => { if (event.key === 'Enter') { state.spy.q = event.target.value.trim(); load(true); } } });
    const alerts = el('div', { class: 'spy-alerts' }, el('span', { class: 'muted' }, S.alerts),
        SPY_ALERTS.map(([key, kind]) => {
            const on = summary.alerts[key];
            return el('button', { class: `btn${on ? ' on' : ''}`, title: on ? S.alertOn : S.alertOff, onclick: async () => {
                const result = await manage({ section: 'setting', op: 'edit', id: key, value: on ? 'off' : 'on' });
                if (result.error) messageBox(result.error); else show('show');
            } }, `${on ? '🔔' : '🔕'} ${S.kinds[kind]}`);
        }));
    // The person picked gets the highlight; a click on it again (or on the ✕ of the chip) shows everyone
    function renderPeople() {
        people.replaceChildren(el('h3', {}, S.people),
            ...(summary.people.length ? summary.people.map(p => {
                const active = state.spy.person?.number === p.number;
                return el('div', { class: `spy-person${active ? ' active' : ''}`, onclick: (event) => {
                    if (!event.target.closest('.icon-btn')) pickPerson(active ? {} : p);
                } },
                avatar({ id: p.id, name: p.name }),
                el('div', { class: 'grow' }, el('span', { class: 'spy-name' }, p.name), p.muted ? el('span', { title: S.muted }, ' 🔇') : null,
                    el('div', { class: 'muted' }, `🗑️ ${p.deleted} · ✏️ ${p.edited} · 😀 ${p.reactions}`)),
                el('button', { class: 'icon-btn', title: p.muted ? S.unmute : S.mute, onclick: () => toggleMute(p) }, p.muted ? '🔊' : '🔇'));
            }) : [el('div', { class: 'muted' }, S.nobody)]));
    }

    renderTabs();
    renderPeople();
    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🏴‍☠️ ${S.nav}`), el('span', { class: 'muted grow' }, `${S.subtitle} · ${S.mutedCount(summary.mutedCount)}`),
            el('button', { class: 'btn', onclick: () => show('show') }, `↻ ${T.refresh}`)),
        alerts, tabs, el('div', { class: 'search spy-search' }, search),
        el('div', { class: 'spy-layout' }, el('div', {}, bar, feed, more), people)));
    await load(true);
}

/* the monitor: the /monitor contacts as cards, with when each one is usually seen */
const relTime = (ms) => {
    const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    const diff = (ms - Date.now()) / 1000;
    for (const [unit, seconds] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
        if (Math.abs(diff) >= seconds) return format.format(Math.round(diff / seconds), unit);
    }
    return format.format(0, 'second');
};
// A relative time that keeps itself fresh (the page redraws them every 30 s), with the full date on hover
const agoNode = (ms, text) => el('span', { class: 'ago', 'data-at': String(ms), title: fmtFull(ms) }, text(relTime(ms)));
const poolText = (s) => (s % 60 === 0 ? `${s / 60} min` : `${s} s`);
let monitorTimer = null;

async function showMonitor(content, data = null) {
    const M = T.mon;
    state.mon ??= { q: '', open: new Set(), online: new Set(), pair: null };
    data ??= await (await api('/api/monitor')).json();
    const refresh = async () => { if (state.view === 'monitor') await showMonitor(content, await (await api('/api/monitor')).json()); };
    const run = async (body) => { const result = await manage({ section: 'monitor', ...body }); if (result.error) messageBox(result.error); else await refresh(); return result; };

    const addForm = () => openForm({
        title: M.add,
        fields: [{ name: 'contact', label: M.contact, type: 'people', single: true }, { name: 'name', label: M.name, type: 'text' }, { name: 'alert', label: M.alertField, type: 'checkbox' }],
        onSubmit: async (body) => {
            const result = await manage({ section: 'monitor', op: 'add', ...body });
            // a photo that failed before (in this page) is tried again for the new contact
            if (!result.error) { noPhoto.delete(result.id); noPhoto.delete(body.contact?.id); await refresh(); }
            return result;
        }
    });
    const editForm = (c) => openForm({
        title: `${T.edit} · ${c.name}`, values: { name: c.name, alert: c.alert },
        fields: [{ name: 'name', label: M.name.replace(/ \(.*\)$/, ''), type: 'text' }, { name: 'alert', label: M.alertField, type: 'checkbox' }],
        onSubmit: async (body) => { const result = await manage({ section: 'monitor', op: 'edit', id: c.id, ...body }); if (!result.error) await refresh(); return result; }
    });

    // The last 7 days as a strip: a tick for each time it was seen
    const week = (c) => {
        const now = Date.now();
        const from = now - 7 * 86400_000;
        const ticks = c.seen.filter(ms => ms >= from).map(ms => el('span', { class: 'mon-tick', style: `left:${((ms - from) / (now - from) * 100).toFixed(2)}%`, title: fmtFull(ms) }));
        return el('div', { class: 'mon-week-wrap', title: M.week },
            el('div', { class: 'mon-week' }, ticks),
            el('div', { class: 'mon-week-axis muted' }, el('span', {}, M.weekAgo), el('span', {}, M.now)));
    };

    function card(c) {
        const presence = c.online === 1 ? 'on' : c.online === 0 ? 'off' : 'unknown';
        const open = state.mon.open.has(c.id);
        const lines = [
            c.online === 1 ? el('span', { class: 'mon-online' }, `🟢 ${M.onlineNow}`) : c.lastSeen ? agoNode(c.lastSeen, M.seen) : el('span', { class: 'muted' }, M.notSeen),
            c.status && c.online !== 1 ? el('div', { class: 'muted' }, c.status) : null,
            el('div', { class: 'muted mon-checks' },
                c.lastCheckedAt ? agoNode(c.lastCheckedAt, M.checked) : M.notChecked, ' · ',
                c.nextAt && c.nextAt > Date.now() ? agoNode(c.nextAt, M.next) : M.nextRound),
            c.error ? el('div', { class: 'warning' }, `⚠️ ${c.error}`) : null
        ];
        const actions = el('div', { class: 'row-actions' },
            el('button', { class: `bell${c.alert ? '' : ' flag-off'}`, title: c.alert ? M.alertOn : M.alertOff, onclick: () => run({ op: 'toggle', id: c.id }) }, c.alert ? '🔔' : '🔕'),
            el('button', { class: 'icon-btn', title: M.checkNow, onclick: async () => { const result = await run({ op: 'check', id: c.id }); if (!result.error) messageBox(M.queued); } }, '🔄'),
            el('button', { class: 'icon-btn', title: T.historyBtn, onclick: () => openHistory('monitor', c.id) }, '📜'),
            c.hasChat ? el('button', { class: 'icon-btn', title: M.openChat, onclick: async () => { await show('history'); await openChat(c.contactId); } }, '💬') : null,
            el('button', { class: 'icon-btn', title: T.edit, onclick: () => editForm(c) }, '✏️'),
            el('button', { class: 'icon-btn', title: M.removeTitle, onclick: () => confirmBox({ title: M.removeTitle, text: M.removeText(c.name), action: () => run({ op: 'delete', id: c.id }) }) }, '🗑️'));
        const activity = c.activity;
        const online = el('details', { class: 'mon-habits', open: state.mon.online.has(c.id), ontoggle: (event) => { if (event.target.open) state.mon.online.add(c.id); else state.mon.online.delete(c.id); } },
            el('summary', {}, [M.online, activity.sessions.length ? [M.onlineToday(durationText(activity.today)), M.onlineWeek(durationText(activity.week)), activity.average ? M.onlineAvg(durationText(activity.average)) : null].filter(Boolean).join(' · ') : null].filter(Boolean).join(' · ')),
            activity.sessions.length ? gantt([{ sessions: activity.sessions, cls: 'g-a' }]) : el('p', { class: 'muted' }, M.noSessions));
        const habits = el('details', { class: 'mon-habits', open, ontoggle: (event) => { if (event.target.open) state.mon.open.add(c.id); else state.mon.open.delete(c.id); } },
            el('summary', {}, `🔥 ${M.habits} · ${M.readings(c.readings)}`), heatmap(c.heatmap, M.timesWord));
        return el('div', { class: `mon-card${c.alert ? '' : ' alert-off'}`, 'data-q': `${c.name} ${c.number ?? ''}`.toLowerCase() },
            el('div', { class: 'mon-top' },
                el('div', { class: `mon-avatar presence-${presence}`, title: M.presence[c.online] }, avatar({ id: c.contactId, name: c.name })),
                el('div', { class: 'mon-who' }, el('div', { class: 'spy-name' }, c.name), c.number ? el('div', { class: 'muted' }, `+${c.number}`) : null),
                actions),
            el('div', { class: 'mon-lines' }, lines),
            c.peaks.length ? el('div', { class: 'mon-peak' }, `⏰ ${M.peak(c.peaks.map(h => `${String(h).padStart(2, '0')}h`))}`) : null,
            week(c), online, c.readings ? habits : null);
    }

    // Online first, then the most recently seen
    const sorted = [...data.contacts].sort((a, b) => (b.online === 1) - (a.online === 1) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
    const grid = el('div', { class: 'mon-grid' });
    const filterCards = () => {
        const q = state.mon.q.toLowerCase();
        let shown = 0;
        for (const node of grid.querySelectorAll('.mon-card')) { node.hidden = Boolean(q) && !node.dataset.q.includes(q); shown += !node.hidden; }
        grid.querySelector('.mon-none')?.toggleAttribute('hidden', Boolean(shown) || !data.contacts.length);
    };
    grid.append(...(sorted.length ? sorted.map(card) : [el('div', { class: 'empty' }, M.empty)]), el('div', { class: 'empty mon-none', hidden: true }, M.none));

    const paused = data.state === 'paused' || data.state === 'disabled';
    const alerts = data.contacts.filter(c => c.alert).length;
    const strip = el('div', { class: 'mon-strip' },
        el('span', { class: `mon-state mon-${data.state}` }, M.state[data.state]),
        el('span', { class: 'muted' }, M.every(poolText(data.pool))),
        el('span', { class: 'mon-meter', title: M.count(data.contacts.length, data.max) },
            el('span', { class: 'fill', style: `width:${Math.min(100, data.contacts.length / Math.max(1, data.max) * 100)}%` }),
            el('span', { class: 'num' }, M.count(data.contacts.length, data.max))),
        alerts ? el('span', { class: 'muted' }, M.alerts(alerts)) : null,
        el('span', { class: 'grow' }),
        data.state === 'disabled' ? null : el('button', { class: `btn${paused ? ' on' : ''}`, title: data.enabled ? M.pauseTitle : M.resumeTitle, onclick: async () => {
            const result = await manage({ section: 'setting', op: 'edit', id: 'monitor.enabled', value: data.enabled ? 'false' : 'true' });
            if (result.error) messageBox(result.error); else await refresh();
        } }, data.enabled ? M.pause : M.resume),
        pushSupported() && Notification.permission !== 'granted' ? el('button', { class: 'btn', title: T.push.kinds.monitor, onclick: async () => {
            const result = await enablePush(['monitor', 'watch', 'price', 'web']);
            messageBox(result.error ?? T.push.enabled);
            if (!result.error) refresh();
        } }, M.notifyHere) : null,
        el('button', { class: 'btn on', disabled: data.contacts.length >= data.max, onclick: addForm }, `＋ ${T.add}`));
    // 🤝 The pairs that were online at the same time; a click shows the two on the same 7 days (the overlap marked)
    const byId = new Map(data.contacts.map(c => [c.id, c]));
    const pairs = data.together ?? [];
    const pairDetail = el('div', { class: 'mon-pair' });
    const pairList = el('div', { class: 'ranking' });
    const pickPair = (pair) => {
        state.mon.pair = `${pair.a}-${pair.b}`;
        const [a, b] = [byId.get(pair.a), byId.get(pair.b)];
        pairList.querySelectorAll('.rank').forEach(node => node.classList.toggle('active', node.dataset.pair === state.mon.pair));
        pairDetail.replaceChildren(
            el('div', { class: 'gantt-legend' }, el('span', { class: 'g-key g-a' }), a.name, el('span', { class: 'g-key g-b' }), b.name, el('span', { class: 'g-key g-both' }), M.together.replace(/^\S+\s/, '')),
            gantt([{ sessions: a.activity.sessions, cls: 'g-a' }, { sessions: b.activity.sessions, cls: 'g-b' }], pair.intervals.map(([start, end]) => ({ start, end }))));
    };
    const top = Math.max(1, ...pairs.map(x => x.total));
    pairList.append(...pairs.map(pair => el('button', { class: 'rank', 'data-pair': `${pair.a}-${pair.b}`, onclick: () => pickPair(pair) },
        el('div', { class: 'rank-body' },
            el('div', { class: 'rank-line' }, el('span', { class: 'rank-name' }, `${byId.get(pair.a)?.name} × ${byId.get(pair.b)?.name}`),
                el('span', { class: 'rank-val' }, [pair.ongoing ? M.togetherNow : null, durationText(pair.total), M.times(pair.times), M.lastTogether(relTime(pair.last))].filter(Boolean).join(' · '))),
            el('div', { class: 'rank-track' }, el('span', { class: 'rank-text', style: `width:${pair.total / top * 100}%` }))))));
    const togetherBox = data.contacts.length < 2 ? null : el('details', { class: 'mon-together', open: true },
        el('summary', {}, `${M.together} · ${pairs.length}`), el('p', { class: 'muted' }, M.togetherHint),
        pairs.length ? el('div', { class: 'mon-together-body' }, pairList, pairDetail) : el('p', { class: 'muted' }, M.togetherNone));
    if (pairs.length) pickPair(pairs.find(x => `${x.a}-${x.b}` === state.mon.pair) ?? pairs[0]);

    const filter = el('input', { type: 'search', placeholder: M.filter, value: state.mon.q, oninput: (event) => { state.mon.q = event.target.value.trim(); filterCards(); } });

    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `👀 ${M.nav}`), el('span', { class: 'muted grow' }, M.subtitle),
            el('span', { class: 'muted' }, T.updatedAt(fmtTime(Date.now()))), el('button', { class: 'btn', onclick: () => show('monitor') }, `↻ ${T.refresh}`)),
        strip, togetherBox, data.contacts.length > 3 ? el('div', { class: 'search spy-search' }, filter) : null, grid,
        el('p', { class: 'muted mon-risk' }, M.risk)));
    filterCards();

    // Every 30 s the "seen 5 min ago" move on; every minute (with no window open) the cards come again
    clearInterval(monitorTimer);
    let ticks = 0;
    monitorTimer = setInterval(async () => {
        if (state.view !== 'monitor' || !content.isConnected) { clearInterval(monitorTimer); return; }
        if (document.hidden) return;
        if (++ticks % 2 === 0 && !document.querySelector('.overlay, dialog[open]') && document.activeElement?.type !== 'search') {
            const fresh = await api('/api/monitor').then(r => r.json()).catch(() => null);
            if (fresh && state.view === 'monitor') showMonitor(content, fresh);
            return;
        }
        for (const node of content.querySelectorAll('.ago')) {
            const at = Number(node.dataset.at);
            const text = node.closest('.mon-checks') ? (at > Date.now() ? M.next : M.checked) : M.seen;
            node.textContent = text(relTime(at));
        }
    }, 30_000);
}

// A bar that runs while something is being done inside a window (the page's progress bar stays behind a <dialog>),
// with the seconds it has taken; it stops by itself when it leaves the page
// The ✕: the bar gives way to "Cancelled", its box is marked (barCancelled: what comes later is not drawn there) and
// onCancel runs. Each fill of the box starts it over.
function loadBar(label, onCancel = null) {
    const seconds = el('span', { class: 'loadbar-time' }, '0 s');
    const node = el('div', { class: 'loadbar', role: 'progressbar', 'aria-label': label },
        el('div', { class: 'loadbar-label' }, el('span', {}, label), el('span', { class: 'loadbar-right' }, seconds, cancelButton(() => {
            const box = node.parentElement;
            if (box) box.dataset.cancelled = '1';
            node.replaceWith(el('div', { class: 'muted loadbar-cancelled' }, T.cancelled));
            onCancel?.();
        }))), el('div', { class: 'loadbar-track' }, el('span', { class: 'loadbar-fill' })));
    const started = Date.now();
    const timer = setInterval(() => {
        if (!node.isConnected && Date.now() - started > 1000) { clearInterval(timer); return; }
        seconds.textContent = `${Math.round((Date.now() - started) / 1000)} s`;
    }, 500);
    return node;
}

// replaceChildren with the empty parts left out (a null child would show as the text "null")
const fill = (node, ...children) => { delete node.dataset.cancelled; node.replaceChildren(...children.flat(Infinity).filter(child => child != null && child !== false)); };
// Whether the ✕ of the bar in a box was clicked (what was being loaded for it is not drawn)
const barCancelled = (box) => box?.dataset?.cancelled === '1';

/* the WhatsApp marks of a bot reply (*bold*, _italic_, ~struck~, `code`, ```block```) as nodes, never as HTML */
function waText(text) {
    const out = [];
    const marks = { '*': 'strong', _: 'em', '~': 'del', '`': 'code' };
    const pattern = /```([\s\S]+?)```|(^|[\s(])([*_~`])(?=\S)([^\n]*?\S)\3(?=[\s).,!?:;]|$)/gm;
    let last = 0;
    for (const m of String(text).matchAll(pattern)) {
        const start = m.index + (m[2]?.length ?? 0);
        if (start > last) out.push(...linkify(text.slice(last, start)));
        out.push(m[1] !== undefined ? el('pre', {}, m[1]) : el(marks[m[3]], {}, m[4]));
        last = m.index + m[0].length;
    }
    if (last < text.length) out.push(...linkify(text.slice(last)));
    return out;
}

// 95 → "1h35"; 4 → "4 min"
const durationText = (ms) => {
    const minutes = Math.max(1, Math.round(ms / 60000));
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
};

/*
 * The last 7 days, a row per day (today on top) and 24 h wide: a bar for each online time of each layer
 * (layers: [{ sessions: [{ start, end, open }], cls }]) and, over them, where they overlap (both)
 */
function gantt(layers, both = []) {
    const M = T.mon;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const now = Date.now();
    const axis = el('div', { class: 'gantt-row gantt-axis' }, el('span', { class: 'gantt-day' }),
        el('div', { class: 'gantt-track' }, [0, 6, 12, 18].map(h => el('span', { class: 'gantt-hour', style: `left:${h / 24 * 100}%` }, `${h}h`))));
    const rows = Array.from({ length: 7 }, (_, i) => {
        const start = new Date(today);
        start.setDate(today.getDate() - i);
        const from = start.getTime();
        const to = from + 86_400_000;
        const bars = [];
        const add = (list, cls) => {
            for (const s of list) {
                const [a, b] = [Math.max(s.start, from), Math.min(s.end, to)];
                if (b <= a) continue;
                bars.push(el('span', { class: `gantt-bar ${cls}${s.open ? ' open' : ''}`, style: `left:${((a - from) / 864000).toFixed(3)}%;width:${Math.max(0.4, (b - a) / 864000).toFixed(3)}%`,
                    title: `${M.sessionTip(fmtTime(s.start), fmtTime(s.end), s.open)} · ${durationText(s.end - s.start)}` }));
            }
        };
        layers.forEach(layer => add(layer.sessions, layer.cls));
        add(both, 'g-both');
        if (i === 0) bars.push(el('span', { class: 'gantt-now', style: `left:${((now - from) / 864000).toFixed(3)}%`, title: M.now }));
        return el('div', { class: 'gantt-row' }, el('span', { class: 'gantt-day' }, `${T.weekdays[start.getDay()]} ${String(start.getDate()).padStart(2, '0')}`), el('div', { class: 'gantt-track' }, bars));
    });
    return el('div', { class: 'gantt' }, axis, rows);
}

/* the device: the push notices and the installable app (Settings, and a shortcut in the Monitor) */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); installPrompt = event; });

const pushSupported = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '=')), c => c.charCodeAt(0));

// The service worker: once, on a page that can have one (https or localhost)
let workerReady = null;
function registerWorker() {
    if (workerReady || !window.isSecureContext || !('serviceWorker' in navigator)) return workerReady;
    workerReady = navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null);
    // A click on a notice with the page already open: it goes where the notice points
    navigator.serviceWorker.addEventListener('message', (event) => { if (event.data?.type === 'open') openLink(new URL(event.data.url).searchParams); });
    return workerReady;
}

async function currentPush() {
    const registration = await registerWorker();
    return registration ? { registration, subscription: await registration.pushManager.getSubscription() } : { registration: null, subscription: null };
}

async function enablePush(kinds) {
    const P = T.push;
    if (!pushSupported()) return { error: window.isSecureContext ? P.unsupported : P.needsHttps };
    if (Notification.permission === 'denied' || await Notification.requestPermission() !== 'granted') return { error: P.denied };
    const { registration, subscription: old } = await currentPush();
    if (!registration) return { error: P.unsupported };
    const { publicKey } = await (await api('/api/push')).json();
    let subscription = old;
    try {
        subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    } catch {
        // made with other keys of the server (a reinstalled bot): a new one
        await old?.unsubscribe();
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    }
    const json = subscription.toJSON();
    return manage({ section: 'push', op: 'subscribe', endpoint: json.endpoint, keys: json.keys, kinds });
}

async function disablePush() {
    const { subscription } = await currentPush();
    if (!subscription) return { ok: true };
    const result = await manage({ section: 'push', op: 'unsubscribe', endpoint: subscription.endpoint });
    await subscription.unsubscribe().catch(() => {});
    return result;
}

async function devicePanel() {
    const P = T.push;
    const box = el('div', { class: 'device-panel' }, el('h3', {}, P.title));
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    box.append(el('div', { class: 'device-row' },
        standalone ? el('span', { class: 'muted' }, `✅ ${P.installed}`)
            : installPrompt ? el('button', { class: 'btn on', onclick: async () => { installPrompt.prompt(); await installPrompt.userChoice.catch(() => null); installPrompt = null; show('settings'); } }, P.install)
                : ios ? el('span', { class: 'muted' }, P.installHint) : null,
        el('span', { class: 'muted' }, P.offlineReady)));
    if (!pushSupported()) {
        box.append(el('p', { class: 'muted' }, window.isSecureContext ? P.unsupported : P.needsHttps));
        return box;
    }
    const { subscription } = await currentPush();
    const info = await (await api(`/api/push${subscription ? `?endpoint=${encodeURIComponent(subscription.endpoint)}` : ''}`)).json();
    const on = Boolean(subscription && info.subscription);
    const chosen = new Set(info.subscription?.kinds ?? info.kinds);
    const kinds = el('div', { class: 'device-kinds' }, info.kinds.map(kind => el('label', { class: 'check' },
        el('input', { type: 'checkbox', checked: chosen.has(kind), onchange: async (event) => {
            if (event.target.checked) chosen.add(kind); else chosen.delete(kind);
            if (on) { const result = await enablePush([...chosen]); if (result.error) messageBox(result.error); }
        } }), P.kinds[kind])));
    const status = el('span', { class: 'muted' }, P.devices(info.devices));
    box.append(kinds, el('div', { class: 'device-row' },
        el('button', { class: `btn${on ? '' : ' on'}`, onclick: async () => {
            const result = on ? await disablePush() : await enablePush([...chosen]);
            if (result.error) messageBox(result.error); else show(state.view);
        } }, on ? P.off : P.on),
        on ? el('button', { class: 'btn', onclick: async () => {
            const result = await manage({ section: 'push', op: 'test', endpoint: subscription.endpoint, title: '🔔 ZapBot', text: P.testSent });
            messageBox(result.error ?? P.testSent);
        } }, P.test) : null,
        status));
    if (Notification.permission === 'denied') box.append(el('p', { class: 'warning' }, P.denied));
    return box;
}

/* a link into the page: ?view=monitor, or ?chat=…&msg=…&at=… (a /watch notice) */
const VIEWS = ['home', 'history', 'forward', 'away', 'groups', 'notes', 'finance', 'watch', 'alerts', 'monitor', 'flows', 'crypto', 'aliases', 'schedule', 'stats', 'show', 'gallery', 'health', 'settings'];
async function openLink(params) {
    if (params.get('chat')) {
        const at = Number(params.get('at'));
        if (params.get('msg') && at) return jumpToMessage({ chat: params.get('chat'), id: params.get('msg'), at });
        await show('history');
        return openChat(params.get('chat'));
    }
    if (VIEWS.includes(params.get('view'))) return show(params.get('view'));
    return null;
}

// WhatsApp waiting for the QR Code: a bar on every page (but Health, where the code is), checked every 15 s
let pairTimer = null;
function watchPairing() {
    const bar = el('button', { class: 'pair-bar', hidden: true, onclick: () => show('health') }, T.health.pair.bar);
    document.body.append(bar);
    const check = async () => {
        if (document.hidden) return;
        const r = await api('/api/whatsapp').then(x => x.json()).catch(() => null);
        bar.hidden = !r?.pairing || state.view === 'health';
    };
    clearInterval(pairTimer);
    pairTimer = setInterval(check, 15_000);
    check();
}

// Offline (the installed app with no network): a bar on top; the notes kept come from the service worker
function watchConnection() {
    const bar = el('div', { class: 'offline-bar', hidden: navigator.onLine }, T.push.offline);
    document.body.append(bar);
    window.addEventListener('offline', () => { bar.hidden = false; });
    window.addEventListener('online', () => { bar.hidden = true; });
}
function forgetOffline() {
    navigator.serviceWorker?.controller?.postMessage({ type: 'forget' });
    window.caches?.delete('zb-data').catch(() => {});
}

/* the tries of the forms: a shortcut's command (checked while typed, run on ▶️) and a /watch rule */
function mediaPreview(media) {
    if (!media?.data) return null;
    const blob = new Blob([Uint8Array.from(atob(media.data), c => c.charCodeAt(0))], { type: media.mimetype });
    const url = URL.createObjectURL(blob);
    const mime = String(media.mimetype);
    if (mime.startsWith('image/')) return el('img', { class: 'try-media', src: url, alt: media.filename ?? '' });
    if (mime.startsWith('audio/')) return el('audio', { controls: true, src: url });
    if (mime.startsWith('video/')) return el('video', { class: 'try-media', controls: true, src: url });
    return el('a', { class: 'btn', href: url, download: media.filename ?? 'file' }, `📎 ${media.filename ?? mime}`);
}

function commandTester(input) {
    const C = T.tryCmd;
    const stages = el('span', { class: 'try-stages' });
    const out = el('div', { class: 'try-out' });
    const note = el('div', { class: 'muted' });
    const runButton = el('button', { type: 'button', class: 'btn', disabled: true }, C.run);
    const problem = (s) => (s.problem === 'unknown' ? C.unknown : s.problem === 'options' ? (s.message ?? C.options) : s.problem === 'noInput' ? C.noInput
        : s.problem === 'option' ? C.option(s.message) : s.problem === 'command' ? C.command : C.ok);
    const check = debounce(async () => {
        const result = await manage({ section: 'try', op: 'check', command: input.value });
        runButton.disabled = !result.runnable;
        note.textContent = result.text ? C.text : (result.error && result.error !== 'empty' ? result.error : '');
        fill(stages, ...(result.stages ?? []).flatMap((s, i) => [i ? el('span', { class: 'muted' }, ' | ') : null,
            el('span', { class: `try-stage ${!s.ok ? 'bad' : s.problem ? 'warn' : 'good'}`, title: problem(s) }, `${!s.ok ? '❌' : s.problem ? '⚠️' : '✅'} ${s.cmd}`)]));
    }, 400);
    input.addEventListener('input', check);
    runButton.addEventListener('click', async () => {
        runButton.disabled = true;
        fill(out, loadBar(C.running, () => { runButton.disabled = false; }));
        const result = await manage({ section: 'try', op: 'command', command: input.value });
        if (barCancelled(out)) return;
        runButton.disabled = false;
        if (result.error) { fill(out, el('div', { class: 'error' }, result.error === 'not runnable' ? C.notRunnable : result.error)); return; }
        fill(out, el('div', { class: 'muted' }, C.result(result.ms)),
            ...(result.replies.length ? result.replies.map(r => el('div', { class: 'try-bubble' },
                r.text !== undefined ? waText(r.text) : [mediaPreview(r.media), r.caption ? el('div', {}, waText(r.caption)) : null,
                    el('div', { class: 'muted' }, [humanSize(r.size), r.voice ? C.voice : null, r.sticker ? C.sticker : null].filter(Boolean).join(' · '))]))
                : [el('div', { class: 'muted' }, C.nothing)]));
    });
    check();
    return el('div', { class: 'try-box' }, el('div', { class: 'try-head' }, el('span', { class: 'muted' }, `${C.check}:`), stages, el('span', { class: 'grow' }), runButton), note, out);
}

function watchTester(input) {
    const W = T.wtest;
    const out = el('div', { class: 'try-out' });
    const insert = (text) => {
        const [a, b] = [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length];
        input.value = input.value.slice(0, a) + text + input.value.slice(b);
        input.focus();
        input.setSelectionRange(a + text.length, a + text.length);
        input.dispatchEvent(new Event('input'));
    };
    const cheats = [
        ['/…/i', () => { if (!/^\/.+\/[a-z]*$/s.test(input.value)) { input.value = `/${input.value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/i`; input.dispatchEvent(new Event('input')); } }],
        ['\\b', () => insert('\\b')], ['a|b', () => insert('|')], ['\\d+', () => insert('\\d+')], ['.*', () => insert('.*')], ['(?:…)', () => insert('(?:)')]
    ];
    const marked = (s) => (s.match ? [s.body.slice(0, s.match.start), el('mark', {}, s.body.slice(s.match.start, s.match.end)), s.body.slice(s.match.end)] : [s.body]);
    const run = debounce(async () => {
        if (!input.value.trim()) { fill(out, el('div', { class: 'muted' }, W.regexHint)); return; }
        const r = await manage({ section: 'try', op: 'watch', rule: input.value });
        if (!r.ok) { fill(out, el('div', { class: 'error' }, r.error)); return; }
        const summary = r.matches ? W.matches(r.matches, r.tested, r.since ? fmtDate(r.since) : '') : W.none;
        fill(out, 
            el('div', { class: r.matches ? '' : 'muted' }, `${r.matches ? '🎯' : '∅'} ${summary}`),
            r.matches > Math.max(30, r.tested * 0.05) ? el('div', { class: 'warning-text' }, `⚠️ ${W.many}`) : null,
            r.chats.length ? el('div', { class: 'chips' }, el('span', { class: 'muted' }, `${W.chats}:`), r.chats.map(c => el('span', { class: 'chip' }, `${c.name} · ${c.count}`))) : null,
            el('div', { class: 'try-samples' }, r.samples.map(s => el('button', { type: 'button', class: 'try-sample', title: T.openInHistory, onclick: () => jumpToMessage({ chat: s.chat, id: s.id, at: s.at }) },
                el('div', { class: 'muted' }, `${fmtFull(s.at)} · ${s.chatName}${s.sender ? ` · ${s.sender}` : ''}`), el('div', {}, marked(s))))));
    }, 600);
    input.addEventListener('input', run);
    run();
    return el('div', { class: 'try-box' },
        el('div', { class: 'try-head' }, el('span', { class: 'muted' }, `${W.title} · ${W.cheats}:`), cheats.map(([label, action]) => el('button', { type: 'button', class: 'btn chip-btn', onclick: action }, label))),
        out);
}

// The forms of the lists that get a try under their fields
const FORM_TRIES = { alias: (inputs) => commandTester(inputs.command), watch: (inputs) => watchTester(inputs.rule), schedule: (inputs) => scheduleTester(inputs), price: (inputs, values) => priceTester(inputs, values) };

/*
 * The form of a price alert: the steps with the price now (the ones already crossed are left out), the notice
 * of the first step with the $VARIABLES filled in, and a generator of steps (from / to / every)
 */
function priceTester(inputs, values = {}) {
    const P = T.ptest;
    const out = el('div', { class: 'try-out' });
    const kind = () => inputs.kind?.value ?? values.kind ?? 'crypto';
    const run = debounce(async () => {
        if (!inputs.rule.value.trim()) { fill(out, el('div', { class: 'muted' }, 'BTC < 30000, 28000, 26000 · ETH > 5%, 10% · USD > 5..6/0.25')); return; }
        const r = await manage({ section: 'price', op: 'preview', kind: kind(), rule: inputs.rule.value, message: inputs.message?.value ?? '' });
        if (!r.ok) { fill(out, el('div', { class: 'error' }, r.error)); return; }
        fill(out,
            el('div', {}, el('span', { class: 'muted' }, `${P.now}: `), el('b', {}, r.price)),
            el('div', { class: 'ladder-steps' }, r.steps.map(s => el('span', { class: `chip${s.met ? ' step-met' : ''}`, title: s.met ? P.met : '' }, s.value))),
            el('div', { class: 'muted' }, inputs.message?.value.trim() ? P.firstStep : P.noMessage),
            r.message ? el('div', { class: 'try-bubble' }, waText(r.message)) : null);
    }, 600);
    for (const name of ['rule', 'message', 'kind']) inputs[name]?.addEventListener(name === 'kind' ? 'change' : 'input', run);
    run();

    // de / até / a cada → "SYM OP v1, v2, ..." (the coin and the direction of what is typed; otherwise from the order)
    const from = el('input', { type: 'text', inputmode: 'decimal', placeholder: '30000' });
    const to = el('input', { type: 'text', inputmode: 'decimal', placeholder: '26000' });
    const every = el('input', { type: 'text', inputmode: 'decimal', placeholder: '1000' });
    const generate = () => {
        const [a, b, step] = [from, to, every].map(i => Number(i.value.replace(',', '.')));
        if (!(a > 0 && b > 0 && step > 0)) return;
        const count = Math.min(50, Math.floor(Math.abs(b - a) / step + 1e-9) + 1);
        const decimals = Math.max(...[from, to, every].map(i => (i.value.replace(',', '.').split('.')[1] ?? '').length));
        const steps = Array.from({ length: count }, (_, i) => (a + (b > a ? 1 : -1) * step * i).toFixed(decimals));
        const typed = inputs.rule.value.match(/^\s*([a-z0-9.^=-]+)\s*([<>])?/i);
        const sym = typed?.[1]?.toUpperCase() ?? (kind() === 'stocks' ? 'USD' : 'BTC');
        const op = typed?.[2] ?? (b < a ? '<' : '>');
        inputs.rule.value = `${sym} ${op} ${steps.join(', ')}`;
        inputs.rule.dispatchEvent(new Event('input'));
    };
    const vars = ['$COIN', '$RULE', '$RULETEXT', '$VALUE', '$PRICE', '$CHANGE', '$STEP', '$NEXT', '$LEFT', '$DATE'];
    const insert = (text) => {
        const input = inputs.message;
        if (!input) return;
        const at = input.selectionStart ?? input.value.length;
        input.value = input.value.slice(0, at) + text + input.value.slice(input.selectionEnd ?? at);
        input.focus();
        input.setSelectionRange(at + text.length, at + text.length);
        input.dispatchEvent(new Event('input'));
    };
    return el('div', { class: 'try-box' },
        el('div', { class: 'try-head' }, el('span', { class: 'muted' }, `🪜 ${P.gen}:`), el('span', { class: 'ladder-gen' },
            el('span', { class: 'muted' }, P.from), from, el('span', { class: 'muted' }, P.to), to, el('span', { class: 'muted' }, P.every), every,
            el('button', { type: 'button', class: 'btn chip-btn', onclick: generate }, P.fill))),
        inputs.message ? el('div', { class: 'try-head' }, el('span', { class: 'muted' }, `${P.vars}:`), vars.map(v => el('button', { type: 'button', class: 'btn chip-btn', onclick: () => insert(v) }, v))) : null,
        el('div', { class: 'muted' }, `🔎 ${P.title}`),
        out);
}

// "Group alike": the plan first (nothing changes), then the Yes
async function mergePriceAlerts(refresh) {
    const P = T.ptest;
    const plan = await manage({ section: 'price', op: 'merge', dry: true });
    if (plan.error) { messageBox(plan.error); return; }
    if (!plan.groups.length) { messageBox(P.mergeNone, P.mergeTitle); return; }
    confirmBox({
        title: `🧩 ${P.mergeTitle}`,
        text: [el('div', {}, P.mergeIntro), el('ul', {}, plan.groups.map(g => el('li', {}, P.mergeLine(g.count, g.symbol, g.op, g.steps.join(', ')),
            g.message ? el('div', { class: 'muted' }, g.message.length > 80 ? `${g.message.slice(0, 80)}…` : g.message) : null)))],
        submitLabel: `🧩 ${P.mergeYes}`,
        action: async () => { const r = await manage({ section: 'price', op: 'merge' }); if (!r.error) refresh(); return r; }
    });
}

/* 🧪 the test of a scheduled message: what it would send now, its {/commands} run, nothing sent */
function scheduleResult(r) {
    const S = T.sched;
    const bubble = (text, media = []) => el('div', { class: 'try-bubble' }, text ? waText(text) : el('span', { class: 'muted' }, S.onlyMedia),
        media.map(m => el('div', {}, mediaPreview(m), m.caption ? el('div', {}, waText(m.caption)) : null)));
    return [
        el('div', { class: 'sched-meta' },
            el('span', {}, el('span', { class: 'muted' }, `${S.goesTo}: `), r.destinations.map(d => d.where).join(', ')),
            r.dueAt ? el('span', {}, el('span', { class: 'muted' }, `${S.when}: `), `${fmtFull(r.dueAt)} (${relTime(r.dueAt)})`) : null),
        el('div', { class: 'muted' }, S.message), bubble(r.text, r.media),
        r.failures.length ? el('div', { class: 'warning-text' }, `${S.failures}: `, r.failures.map(f => el('div', {}, f))) : null,
        r.slashText ? el('div', { class: 'warning-text' }, `⚠️ ${S.slashText(r.slashText)}`) : null,
        el('div', { class: 'muted sched-note' }, S.nothingSent(r.ms))
    ];
}

// A saved price alert tried with the price now (🧪, like the Schedule's): its steps (the ones already crossed apart) and
// the notice of the next one as it would go out; nothing is sent
function openPriceTest(values, label) {
    const P = T.ptest;
    const out = el('div', { class: 'try-out sched-out' });
    const again = el('button', { type: 'button', class: 'btn' }, T.sched.again);
    const run = async () => {
        again.disabled = true;
        fill(out, loadBar(T.loading, () => { again.disabled = false; }));
        const r = await manage({ section: 'price', op: 'preview', kind: values.kind, rule: values.rule, message: values.message ?? '' });
        if (barCancelled(out)) return;
        again.disabled = false;
        if (r.error || !r.ok) { fill(out, el('div', { class: 'error' }, r.error ?? 'error')); return; }
        const pending = r.steps.filter(x => !x.met);
        fill(out,
            el('div', {}, el('span', { class: 'muted' }, `${P.now}: `), el('b', {}, r.price)),
            el('div', { class: 'ladder-steps' }, r.steps.map(x => el('span', { class: `chip${x.met ? ' step-met' : ''}`, title: x.met ? P.met : '' }, x.value))),
            el('div', { class: 'muted' }, pending.length ? P.nextStep(pending[0].value) : P.allMet),
            r.message ? el('div', { class: 'try-bubble' }, waText(r.message)) : el('div', { class: 'muted' }, P.noMessage),
            el('div', { class: 'muted' }, P.nothingSent));
    };
    again.addEventListener('click', run);
    const dialog = el('dialog', { class: 'modal wide' }, el('h3', {}, `🧪 ${P.title} · ${String(label ?? '').slice(0, 60)}`), out,
        el('div', { class: 'modal-actions' }, again, el('button', { type: 'button', class: 'btn on', onclick: () => dialog.close() }, T.contact.close)));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    run();
}

function openScheduleTest(body, label) {
    const S = T.sched;
    const out = el('div', { class: 'try-out sched-out' });
    const again = el('button', { type: 'button', class: 'btn' }, S.again);
    const run = async () => {
        again.disabled = true;
        fill(out, loadBar(S.running, () => { again.disabled = false; }));
        const r = await manage({ section: 'try', op: 'schedule', ...body });
        if (barCancelled(out)) return;
        again.disabled = false;
        fill(out, r.error ? el('div', { class: 'error' }, r.error) : scheduleResult(r));
    };
    again.addEventListener('click', run);
    const dialog = el('dialog', { class: 'modal wide' }, el('h3', {}, S.title(String(label ?? '').slice(0, 60))), out,
        el('div', { class: 'modal-actions' }, again, el('button', { type: 'button', class: 'btn on', onclick: () => dialog.close() }, T.contact.close)));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    run();
}

// In the form: the same test with what is typed (not saved yet)
function scheduleTester(inputs) {
    const S = T.sched;
    const out = el('div', { class: 'try-out' });
    const button = el('button', { type: 'button', class: 'btn', onclick: async () => {
        button.disabled = true;
        fill(out, loadBar(S.running, () => { button.disabled = false; }));
        const r = await manage({ section: 'try', op: 'schedule', kind: inputs.kind.value, text: inputs.text.value,
            recipients: inputs.recipients.pickerValue(), dueAt: inputToMs(inputs.dueAt.value), repeat: inputs.repeat?.value || null });
        if (barCancelled(out)) return;
        button.disabled = false;
        fill(out, r.error ? el('div', { class: 'error' }, r.error) : scheduleResult(r));
    } }, S.formTest);
    return el('div', { class: 'try-box' }, el('div', { class: 'try-head' }, el('span', { class: 'muted grow' }, S.message), button), out);
}

/* health: what the bot is doing right now */
let healthTimer = null;
// The local models of /stt and /tts (src/models.js): each wanted one ready, downloading or failed, with the size
function modelsSection(models, H) {
    const kinds = [['stt', '🎙️ STT', 'model', 'STT_MODELS'], ['tts', '🗣️ TTS', 'voice', 'TTS_VOICES']].filter(([kind]) => models?.[kind]);
    if (!kinds.length) return null;
    return el('div', {}, el('h3', {}, H.models.title), el('div', { class: 'cards' }, kinds.map(([kind, label, key, env]) => {
        const m = models[kind];
        const size = (name) => m.installed?.find(item => item[key] === name);
        const line = (name) => {
            if (m.downloading.includes(name)) return `⬇️ ${name} · ${H.models.downloading}`;
            if (m.failed.includes(name)) return `⚠️ ${name} · ${H.models.failed}`;
            if (m.unknown.includes(name)) return `❓ ${name} · ${H.models.unknown}`;
            const item = size(name);
            return `✅ ${name}${item ? ` · ${humanSize(item.bytes)}${item.where === 'image' ? ` · ${H.models.image}` : ''}` : ''}`;
        };
        // the ones the settings use, one per line; the rest (STT_MODELS=all: 183 voices) as a count
        const shown = m.wanted.length > 8 ? (m.first ?? []) : m.wanted;
        const others = m.wanted.filter(name => !shown.includes(name));
        const count = (list) => others.filter(name => list.includes(name)).length;
        const summary = others.length ? H.models.summary({ ready: count(m.ready), downloading: count(m.downloading), failed: count(m.failed), waiting: count(m.missing) - count(m.downloading) }) : null;
        return el('div', { class: 'card' }, el('div', { class: 'card-label' }, `${label} · ${env}`),
            el('div', { class: 'models-list' }, shown.map(name => el('div', {}, line(name))), summary ? el('div', { class: 'muted' }, summary) : null),
            el('div', { class: 'card-label' }, H.models.available(m.available?.length ?? 0)));
    })));
}

// 🔌 Disconnect: the bot leaves the linked devices; the new QR Code comes in this same page (it checks every 3 s).
// A Yes/No question, as everywhere else
function logoutWhatsApp(content) {
    const P = T.health.pair;
    confirmBox({
        title: P.logoutTitle, text: `${P.logoutText}\n\n${P.logoutAsk}`,
        submitLabel: T.contact.yes, cancelLabel: T.contact.no,
        action: async () => {
            const result = await manage({ section: 'whatsapp', op: 'logout', confirm: true });
            if (result.error) return result;
            messageBox(P.logoutDone);
            setTimeout(() => { if (state.view === 'health') showHealth(content); }, 4000);
            return result;
        }
    });
}

// WhatsApp waiting to be paired: the QR Code (only behind the login), the steps on the phone and its number
function pairCard(qr) {
    const P = T.health.pair;
    return el('div', { class: 'pair-card' },
        el('img', { class: 'pair-qr', src: `/api/whatsapp/qr?n=${qr.count}`, alt: P.title, width: '280', height: '280' }),
        el('div', { class: 'pair-body' },
            el('h3', {}, P.title),
            el('ol', {}, P.steps.map(step => el('li', {}, step))),
            el('div', { class: 'muted' }, P.code(qr.count, fmtTime(qr.at))),
            el('div', { class: 'muted' }, P.renews),
            el('div', { class: 'warning-text pair-warning' }, P.warning)));
}

/*
 * Health → Commands: the log of the commands (src/commandLog.js). The filters (period, status, command, chat, a search)
 * go to the server, and the statistics follow them: the most used (with how many ran, were refused and failed, and
 * the times), who uses the most, where, by hour and by day, and the slowest. A click on a command, a person or a chat
 * filters by it.
 */
async function showCommandLog(content) {
    const C = T.cmdlog;
    state.cmdlog ??= { days: 7, status: '', cmd: '', chat: '', q: '' };
    const f = state.cmdlog;
    const redraw = () => showCommandLog(content);
    const params = (extra = {}) => {
        const p = new URLSearchParams({ status: f.status, cmd: f.cmd, chat: f.chat, q: f.q, ...extra });
        p.set('from', String(f.days === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - f.days * 86_400_000));
        return p;
    };
    const data = await (await api(`/api/commands?${params()}`)).json();
    const rows = [...data.rows];
    const st = data.stats;
    const count = (status) => st.byStatus.find(x => x.status === status)?.n ?? 0;
    const refused = ['denied', 'ignored', 'flood', 'limit'].reduce((sum, s) => sum + count(s), 0);
    const okCmds = st.byCmd.filter(c => c.avgMs != null);
    const avg = okCmds.length ? Math.round(okCmds.reduce((sum, c) => sum + c.avgMs * c.ok, 0) / Math.max(1, okCmds.reduce((sum, c) => sum + c.ok, 0))) : null;
    const ms = (n) => (n == null ? '—' : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} s`);
    const set = (key, value) => { f[key] = f[key] === value ? '' : value; redraw(); };
    const card = (label, value, extra = null) => el('div', { class: 'card' }, el('div', { class: 'card-label' }, label), el('div', { class: 'card-value' }, value), extra ? el('div', { class: 'card-label' }, extra) : null);
    const badge = (status) => el('span', { class: `cmd-status s-${status}`, title: C.statusHint[status] }, C.statuses[status] ?? status);
    const where = (r) => `${r.isGroup ? '👥' : '💬'} ${r.chatName ?? r.chatId ?? '?'}`;
    const who = (r) => (r.fromMe ? C.you : r.senderName ?? r.sender ?? '?');

    // The rankings: a bar per item, a click filters by it
    const ranking = (items, label, value, key, pick, extraOf = null) => {
        const top = Math.max(1, ...items.map(value));
        return items.length ? el('div', { class: 'ranking' }, items.map((item, n) => el('button', { class: `rank${pick && f[key] === pick(item) ? ' active' : ''}`, title: C.filterBy, onclick: pick ? () => set(key, pick(item)) : null },
            el('span', { class: 'rank-n' }, String(n + 1)),
            el('div', { class: 'rank-body' }, el('div', { class: 'rank-line' }, el('span', { class: 'rank-name' }, label(item)), el('span', { class: 'rank-val' }, extraOf ? extraOf(item) : String(value(item)))),
                el('div', { class: 'rank-track' }, el('span', { class: 'rank-text', style: `width:${value(item) / top * 100}%` }))))))
            : el('div', { class: 'muted' }, C.empty);
    };
    // A label every few bars (00, 03, 06... of the 24 hours), so they never run into each other; each bar says its own on hover
    const bars = (values, labelOf) => {
        const top = Math.max(1, ...values);
        const every = Math.max(1, Math.ceil(values.length / 8));
        return el('div', { class: 'cmd-bars' }, values.map((v, i) => el('div', { class: 'cmd-bar', title: `${labelOf(i)} · ${v}` },
            el('span', { class: 'cmd-bar-fill', style: `height:${v / top * 100}%` }), i % every ? null : el('span', { class: 'cmd-bar-label' }, labelOf(i)))));
    };

    function row(r) {
        return el('tr', { class: `cmd-row s-${r.status}` },
            el('td', { class: 'nowrap', title: fmtFull(r.at) }, shortDate(r.at)),
            el('td', { class: 'cmd-who' }, el('button', { class: 'link', title: C.filterBy, onclick: () => { f.q = r.fromMe ? '' : (r.senderName ?? r.sender ?? ''); redraw(); } }, who(r))),
            el('td', { class: 'cmd-where' }, el('button', { class: 'link', title: C.filterBy, onclick: () => set('chat', r.chatId) }, where(r))),
            el('td', { class: 'cmd-text' }, el('code', {}, r.text || r.cmd), r.reason ? el('div', { class: 'muted cmd-reason' }, r.reason) : null),
            el('td', {}, badge(r.status)),
            el('td', { class: 'nowrap num' }, ms(r.ms)));
    }
    const more = el('button', { class: 'btn', hidden: rows.length >= data.total }, T.loadMore);
    const tbody = el('tbody', {}, rows.map(row));
    more.addEventListener('click', async () => {
        const next = await (await api(`/api/commands?${params({ offset: String(rows.length) })}`)).json();
        rows.push(...next.rows);
        tbody.append(...next.rows.map(row));
        tbody.parentElement?.resort?.();
        more.hidden = rows.length >= next.total;
    });

    const search = el('input', { type: 'search', placeholder: C.search, value: f.q, oninput: debounce((event) => { f.q = event.target.value.trim(); redraw(); }, 500) });
    const commandPick = el('select', { onchange: () => { f.cmd = commandPick.value; redraw(); } },
        el('option', { value: '' }, C.allCommands), data.commands.map(c => el('option', { value: c, selected: f.cmd === c }, c)));
    const filters = el('div', { class: 'spy-tabs gal-tools' },
        [1, 7, 30, 90].map(days => el('button', { class: `btn${f.days === days ? ' on' : ''}`, onclick: () => { f.days = days; redraw(); } }, C.period[days])),
        el('span', { class: 'cmd-sep' }),
        el('button', { class: `btn${f.status ? '' : ' on'}`, onclick: () => { f.status = ''; redraw(); } }, C.all),
        Object.keys(C.statuses).map(s => el('button', { class: `btn${f.status === s ? ' on' : ''}`, title: C.statusHint[s], disabled: !count(s) && f.status !== s, onclick: () => set('status', s) }, `${C.statuses[s]} · ${count(s)}`)),
        commandPick,
        f.chat ? el('button', { class: 'btn chip', onclick: () => { f.chat = ''; redraw(); } }, `${st.byChat.find(c => c.id === f.chat)?.name ?? f.chat} ✕`) : null);

    const body = data.total ? [
        el('div', { class: 'cards' },
            card(C.cards.total, String(data.total)),
            card(C.cards.ok, String(count('ok')), data.total ? `${Math.round(count('ok') / data.total * 100)}%` : null),
            card(C.cards.refused, String(refused)),
            card(C.cards.errors, String(count('error'))),
            card(C.cards.avg, ms(avg)),
            card(C.cards.people, String(st.byPerson.length))),
        el('div', { class: 'cmd-grid' },
            el('div', { class: 'cmd-panel' }, el('h3', {}, C.top), el('p', { class: 'muted' }, C.topHint),
                ranking(st.byCmd.slice(0, 15), c => c.cmd, c => c.n, 'cmd', c => c.cmd, c => `${c.n} · ✅${c.ok} · 🚫${c.refused} · ❌${c.errors} · ${ms(c.avgMs)} / ${ms(c.maxMs)}`)),
            el('div', { class: 'cmd-panel' }, el('h3', {}, C.people), ranking(st.byPerson, p => (p.fromMe ? C.you : p.name), p => p.n, null, null, p => `${p.n} · ✅${p.ok}`)),
            el('div', { class: 'cmd-panel' }, el('h3', {}, C.chats), ranking(st.byChat, c => `${c.isGroup ? '👥' : '💬'} ${c.name}`, c => c.n, 'chat', c => c.id)),
            el('div', { class: 'cmd-panel' }, el('h3', {}, C.hours), bars(st.byHour, i => String(i).padStart(2, '0')),
                st.byDay.length > 1 ? [el('h3', {}, C.days), bars(st.byDay.map(d => d.n), i => st.byDay[i].day.slice(5).split('-').reverse().join('/'))] : null),
            st.slowest.length ? el('div', { class: 'cmd-panel' }, el('h3', {}, C.slowest),
                el('div', { class: 'ranking' }, st.slowest.map(s => el('div', { class: 'cmd-slow', title: fmtFull(s.at) }, el('strong', {}, ms(s.ms)), el('code', {}, s.text || s.cmd), el('span', { class: 'muted' }, `${s.senderName ?? ''} · ${s.chatName ?? ''}`))))) : null),
        el('div', { class: 'tablewrap' }, sortableTable(el('table', { class: 'cmd-table' },
            el('thead', {}, el('tr', {}, ['when', 'who', 'where', 'command', 'status', 'time'].map(c => el('th', {}, C.cols[c])))), tbody), 'commands')),
        el('div', { class: 'gal-more' }, more)
    ] : [el('div', { class: 'empty' }, C.empty)];

    // How long it is kept (commandLog.days, the same check of /set) and clearing it, with a Yes/No and the count first
    const keepInput = el('input', { type: 'number', min: '0', max: '3650', step: '1', value: String(data.keepDays), class: 'cmd-keep-input', title: C.keepHint });
    const keepBox = el('span', { class: 'cmd-keep', title: C.keepHint }, `🗄️ ${C.keep}`, keepInput, el('span', { class: 'muted' }, C.clearDays),
        el('button', { class: 'btn', onclick: async () => {
            const result = await manage({ section: 'setting', op: 'edit', id: 'commandLog.days', value: keepInput.value });
            messageBox(result.error ?? C.keepSaved(Number(keepInput.value)));
            if (!result.error) redraw();
        } }, C.keepSave));
    const filterNow = { from: params().get('from'), status: f.status, chat: f.chat, cmd: f.cmd, q: f.q };
    const clearButton = el('button', { class: 'btn', disabled: !data.stored, onclick: () => openForm({
        title: `🧹 ${C.clearTitle}`,
        fields: [
            { type: 'select', name: 'what', label: C.clearWhat, options: [['shown', C.clearShown(data.total)], ['older', C.clearOlder], ['all', C.clearAll(data.stored)]] },
            { name: 'days', label: `${C.clearOlder} (${C.clearDays})`, placeholder: '30' }
        ],
        values: { what: 'shown', days: '30' },
        submitLabel: `🧹 ${C.clear}`,
        onSubmit: async (body) => {
            const what = body.what === 'all' ? { all: true } : body.what === 'older' ? { olderThanDays: Number(body.days) } : { filter: filterNow };
            if (body.what === 'older' && !(Number(body.days) > 0)) return { error: `${C.clearOlder}: 1+ ${C.clearDays}` };
            const count = await manage({ section: 'commandLog', op: 'clear', ...what, preview: true });
            if (count.error) return count;
            if (!count.removed) { messageBox(C.clearNone); return null; }
            confirmBox({
                title: `🧹 ${C.clearTitle}`, text: C.clearText(count.removed), submitLabel: `🧹 ${C.clear}`,
                action: async () => { const result = await manage({ section: 'commandLog', op: 'clear', ...what }); if (!result.error) { messageBox(C.cleared(result.removed)); redraw(); } return result; }
            });
            return null;
        }
    }) }, `🧹 ${C.clear}`);

    fill(content, el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🩺 ${T.health.nav}`), el('span', { class: 'muted grow' }, `${C.subtitle} · ${C.total(data.total)}`),
            el('button', { class: 'btn', onclick: redraw }, `↻ ${T.refresh}`)),
        healthTabs(content),
        el('div', { class: 'spy-tabs cmd-admin' }, keepBox, el('span', { class: 'muted grow' }, `${C.stored(data.stored)} · ${C.keepDays(data.keepDays)}`), clearButton),
        filters, el('div', { class: 'search spy-search' }, search), body));
    if (document.activeElement !== search && f.q && content.contains(search)) { search.focus(); search.setSelectionRange(f.q.length, f.q.length); }
}

// The two tabs of Health: the state of the bot (refreshed by itself) and the log of the commands
const healthTabs = (content) => el('div', { class: 'spy-tabs' },
    el('button', { class: `btn${state.healthTab !== 'commands' ? ' on' : ''}`, onclick: () => { state.healthTab = 'status'; showHealth(content); } }, `🩺 ${T.cmdlog.status}`),
    el('button', { class: `btn${state.healthTab === 'commands' ? ' on' : ''}`, onclick: () => { state.healthTab = 'commands'; showHealth(content); } }, `🧾 ${T.cmdlog.tab}`));

async function showHealth(content, data = null) {
    const H = T.health;
    if (state.healthTab === 'commands') {
        clearInterval(healthTimer);
        return showCommandLog(content);
    }
    data ??= await (await api('/api/health')).json();
    data.at ??= Date.now();
    const card = (label, value, extra = null, action = null) => el('div', { class: 'card' }, el('div', { class: 'card-label' }, label), el('div', { class: 'card-value' }, value), extra ? el('div', { class: 'card-label' }, extra) : null, action);
    const w = data.whatsapp;
    const p = data.process;
    const loops = el('div', { class: 'health-loops' }, data.loops.map(l => el('div', { class: `health-loop${l.stuck ? ' stuck' : l.since ? ' running' : ''}` },
        el('span', { class: 'health-dot' }), el('strong', {}, l.name),
        el('span', { class: 'muted' }, l.since ? (l.stuck ? H.loopStuck(relTime(l.since)) : H.loopRunning(relTime(l.since))) : H.loopIdle),
        el('span', { class: 'muted grow' }, l.lastEnd ? H.lastRound(l.lastMs, relTime(l.lastEnd)) : H.never),
        el('span', { class: 'muted' }, H.runs(l.runs)))));
    const r = data.regex;
    const errors = data.errors.length
        ? el('div', { class: 'health-errors' }, data.errors.map(e => el('details', { class: 'health-error' },
            el('summary', {}, el('span', { class: 'muted' }, `${fmtFull(e.at)} · `), e.text.split('\n')[0].slice(0, 160)),
            el('pre', {}, `${e.where ?? ''}\n${e.text}`))))
        : el('p', { class: 'muted' }, H.noErrors);
    fill(content, el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🩺 ${H.nav}`), el('span', { class: 'muted' }, `${H.subtitle} · ${H.auto}`),
            el('button', { class: 'btn', onclick: () => show('health') }, `↻ ${T.refresh}`)),
        healthTabs(content),
        el('div', { class: `health-verdict v-${data.verdict}` }, el('strong', {}, H.verdict[data.verdict]),
            data.problems.length ? el('span', {}, ` · ${data.problems.map(x => H.problems[x]).join(' · ')}`) : null),
        el('h3', {}, H.whatsapp),
        w.qr ? pairCard(w.qr) : null,
        el('div', { class: 'cards' },
            w.qr ? null : card(H.whatsapp, H.wa[w.status], w.since ? H.since(relTime(w.since)) : null,
                w.status === 'ready' ? el('button', { class: 'btn danger-btn', onclick: () => logoutWhatsApp(content) }, H.pair.logout) : null),
            w.lastOutage ? card(H.outage, String(w.lastOutage)) : null,
            w.attempts ? card(H.attempts, String(w.attempts)) : null,
            w.paused ? card('⏸️', H.paused) : null),
        el('h3', {}, H.process),
        el('div', { class: 'cards' },
            card(H.uptime, relTime(data.startedAt), fmtFull(data.startedAt)),
            card(H.memory, humanSize(p.rss), `${H.heap}: ${humanSize(p.heapUsed)} / ${humanSize(p.heapTotal)}`),
            card(H.eventLoop, `${data.eventLoop.p99} ms`, `${H.mean} ${data.eventLoop.mean} ms · ${H.max} ${data.eventLoop.max} ms`),
            card(H.load, p.load.join(' · '), `${p.cpus} CPU · ${p.node}`),
            card(H.host, humanSize(p.freeMemory), `/ ${humanSize(p.totalMemory)}`),
            card(H.version, data.version.split(' ')[0], data.version.split(' ').slice(1).join(' '))),
        el('h3', {}, H.loops), loops,
        el('h3', {}, H.regex),
        el('div', { class: 'cards' },
            card(H.queueLabel, String(r.queued), [H.queue(r.queued, r.maxQueue), r.urgent ? H.urgent(r.urgent) : null, H.regexRun(r.run)].filter(Boolean).join(' · ')),
            card(H.missedLabel, String(r.full + r.slow), H.regexMissed(r.full, r.slow))),
        modelsSection(data.models, H),
        el('h3', {}, H.errors), errors));
    // Every 10 s; every 3 s while WhatsApp waits for the QR Code (redrawn only when the code or the state changes)
    clearInterval(healthTimer);
    const shown = data.whatsapp.qr?.count ?? null;
    healthTimer = setInterval(async () => {
        if (state.view !== 'health' || !content.isConnected) { clearInterval(healthTimer); return; }
        if (document.hidden || content.querySelector('.health-error[open]')) return;
        const fresh = await api('/api/health').then(x => x.json()).catch(() => null);
        if (!fresh || state.view !== 'health') return;
        if (shown !== null && fresh.whatsapp.qr?.count === shown && Date.now() - data.at < 10_000) return;
        fresh.at = Date.now();
        showHealth(content, fresh);
    }, data.whatsapp.qr ? 3000 : 10_000);
}

/* the media gallery */
// A document by its extension: a sheet with a folded corner and the extension on a colored band (PDF red, DOC blue...)
const FILE_FAMILIES = {
    pdf: ['pdf'], doc: ['doc', 'docx', 'odt', 'rtf', 'pages'], sheet: ['xls', 'xlsx', 'ods', 'csv', 'numbers'], slide: ['ppt', 'pptx', 'odp', 'key'],
    archive: ['zip', 'rar', '7z', 'gz', 'tar', 'bz2', 'xz'], text: ['txt', 'md', 'log'], code: ['json', 'xml', 'html', 'js', 'py', 'sql', 'yml', 'yaml'],
    apk: ['apk'], contact: ['vcf'], calendar: ['ics'], book: ['epub', 'mobi'],
    audio: ['ogg', 'oga', 'opus', 'mp3', 'm4a', 'aac', 'wav', 'amr'], video: ['mp4', 'mov', 'webm', '3gp', 'mkv'], image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic']
};
function fileBadge(name, big = false) {
    const ext = (String(name).match(/\.([a-z0-9]{1,6})$/i)?.[1] ?? '').toLowerCase();
    const family = Object.keys(FILE_FAMILIES).find(f => FILE_FAMILIES[f].includes(ext)) ?? 'other';
    const glyph = { audio: '♪', video: '▶', image: '▣', contact: '👤', calendar: '📅', archive: '🗜', apk: '🤖', book: '📖' }[family] ?? '';
    return el('span', { class: `file-badge fb-${family}${big ? ' big' : ''}`, title: ext ? `.${ext}` : '' },
        glyph ? el('span', { class: 'fb-glyph' }, glyph) : null, el('span', { class: 'fb-ext' }, (ext || '?').toUpperCase().slice(0, 4)));
}

// 75 → "1:15", 3725 → "1:02:05": the duration of a video
const clockText = (seconds) => {
    const [h, m, sec] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.round(seconds) % 60];
    return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(sec).padStart(2, '0')}`;
};

// 23/11 19:54 (the year only when it is not this one): the date column of the list
const shortDate = (ms) => new Date(ms).toLocaleString(locale, { day: '2-digit', month: '2-digit', ...(new Date(ms).getFullYear() !== new Date().getFullYear() ? { year: '2-digit' } : {}), hour: '2-digit', minute: '2-digit' });

// When the cleanup takes it: "leaves in 2 days" (red under a day); past the date, in the next cleanup
function expiryNode(item, short = false) {
    const G = T.gal;
    const left = item.expiresAt - Date.now();
    return el('span', { class: `gal-expiry${left < 86_400_000 ? ' soon' : ''}`, title: G.expiresTitle(fmtFull(item.expiresAt)) },
        left <= 0 ? G.expiresNext : short ? relTime(item.expiresAt) : G.expiresIn(relTime(item.expiresAt)));
}

/*
 * Media → Sounds: the /sound library. Each sound with its wave (drawn here, from its audio), play, and the actions;
 * the editor cuts on the wave and previews the volume, fades, speed and reverse here (Web Audio) before the bot
 * makes them (ffmpeg, always from the original: "Restore" undoes them). A new sound: a file or a recording.
 */
const soundWaves = new Map(); // url → AudioBuffer (decoded once per version of the file)
let soundPlayer = null;       // the one playing: { audio, stop }

async function decodeSound(source) {
    const key = typeof source === 'string' ? source : null;
    if (key && soundWaves.has(key)) return soundWaves.get(key);
    const bytes = typeof source === 'string' ? await (await api(source)).arrayBuffer() : await source.arrayBuffer();
    const context = new (window.AudioContext || window.webkitAudioContext)();
    try {
        const buffer = await context.decodeAudioData(bytes);
        if (key) soundWaves.set(key, buffer);
        return buffer;
    } finally {
        context.close().catch(() => {});
    }
}

// The wave on a canvas: the peaks of each column, the picked piece lit, and where it is playing
function drawWave(canvas, buffer, { start = 0, end = null, at = null } = {}) {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 300;
    const height = canvas.clientHeight || 56;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#00a884';
    const muted = css.getPropertyValue('--muted').trim() || '#8696a0';
    if (!buffer) return;
    const data = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / width));
    const [from, to] = [start / buffer.duration * width, (end ?? buffer.duration) / buffer.duration * width];
    for (let x = 0; x < width; x++) {
        let peak = 0;
        for (let i = x * step, n = Math.min(data.length, i + step); i < n; i += 4) peak = Math.max(peak, Math.abs(data[i]));
        const h = Math.max(1, peak * (height - 4));
        g.fillStyle = x >= from && x <= to ? accent : muted;
        g.globalAlpha = x >= from && x <= to ? 1 : 0.35;
        g.fillRect(x, (height - h) / 2, 1, h);
    }
    if (at != null) {
        g.globalAlpha = 1;
        g.fillStyle = css.getPropertyValue('--text').trim() || '#fff';
        g.fillRect(at / buffer.duration * width, 0, 2, height);
    }
}

function stopSound() {
    soundPlayer?.stop();
    soundPlayer = null;
}

// Plays a buffer with the edit applied (the preview of the editor): piece, volume, fades, speed, backwards
function playEdited(buffer, edit, onTick, onEnd) {
    stopSound();
    const context = new (window.AudioContext || window.webkitAudioContext)();
    let source = buffer;
    if (edit.reverse) {
        source = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
        for (let c = 0; c < buffer.numberOfChannels; c++) source.getChannelData(c).set(Array.from(buffer.getChannelData(c)).reverse());
    }
    const start = Math.max(0, Number(edit.start) || 0);
    const end = Math.min(buffer.duration, Number(edit.end) || buffer.duration, start + 30);
    const offset = edit.reverse ? buffer.duration - end : start;
    const speed = Number(edit.speed) || 1;
    const length = (end - start) / speed;
    const node = context.createBufferSource();
    node.buffer = source;
    node.playbackRate.value = speed;
    const gain = context.createGain();
    const volume = (Number(edit.volume) || 100) / 100;
    const now = context.currentTime;
    gain.gain.setValueAtTime(Number(edit.fadeIn) > 0 ? 0 : volume, now);
    if (Number(edit.fadeIn) > 0) gain.gain.linearRampToValueAtTime(volume, now + Number(edit.fadeIn));
    if (Number(edit.fadeOut) > 0) {
        gain.gain.setValueAtTime(volume, now + Math.max(0, length - Number(edit.fadeOut)));
        gain.gain.linearRampToValueAtTime(0, now + length);
    }
    node.connect(gain).connect(context.destination);
    node.start(0, offset, end - start);
    let frame = 0;
    const tick = () => {
        const played = (context.currentTime - now) * speed;
        onTick?.(edit.reverse ? end - played : start + played);
        frame = requestAnimationFrame(tick);
    };
    tick();
    const stop = () => { cancelAnimationFrame(frame); try { node.stop(); } catch { /* already stopped */ } context.close().catch(() => {}); onEnd?.(); };
    node.onended = () => { if (soundPlayer?.stop === stop) soundPlayer = null; stop(); };
    soundPlayer = { stop };
}

async function showSounds(content) {
    const S = T.snd;
    const g = state.gal;
    const redraw = () => show('gallery');
    const { sounds } = await (await api('/api/sounds')).json();
    const run = async (body, done = redraw) => {
        const result = await manage({ section: 'sound', ...body });
        if (result.error) { messageBox(result.error); return result; }
        done?.(result);
        return result;
    };
    const copyCommand = async (name) => {
        const command = `/sticker -a ${name}`;
        try { await navigator.clipboard.writeText(command); messageBox(S.copied(command)); } catch { messageBox(command, S.copy); }
    };

    function card(sound) {
        const canvas = el('canvas', { class: 'snd-wave', title: S.play });
        let buffer = null;
        const playButton = el('button', { class: 'btn', title: S.play }, '▶');
        const toggle = async (from = 0) => {
            if (soundPlayer && playButton.textContent === '⏸') { stopSound(); return; }
            buffer ??= await decodeSound(sound.url).catch(() => null);
            if (!buffer) { const audio = new Audio(sound.url); audio.play(); return; }
            playButton.textContent = '⏸';
            playEdited(buffer, { start: from }, (at) => drawWave(canvas, buffer, { at }), () => { playButton.textContent = '▶'; drawWave(canvas, buffer); });
        };
        playButton.addEventListener('click', () => toggle());
        canvas.addEventListener('click', (event) => {
            if (!buffer) return toggle();
            stopSound();
            toggle(event.offsetX / canvas.clientWidth * buffer.duration);
        });
        decodeSound(sound.url).then((b) => { buffer = b; drawWave(canvas, b); }).catch(() => canvas.classList.add('snd-nowave'));
        const meta = [sound.seconds != null ? `${sound.seconds} s` : null, humanSize(sound.size), sound.at ? shortDate(sound.at) : null].filter(Boolean).join(' · ');
        return el('div', { class: 'snd-card' },
            el('div', { class: 'snd-head' },
                el('span', { class: 'snd-n' }, String(sound.n)),
                el('strong', { class: 'snd-name' }, sound.name),
                sound.edited ? el('span', { class: 'chip snd-edited', title: S.editedTitle }, `✂️ ${S.edited}`) : null,
                el('span', { class: 'muted grow' }, meta)),
            sound.desc ? el('div', { class: 'snd-desc' }, sound.desc) : null,
            el('div', { class: 'snd-player' }, playButton, canvas),
            el('code', { class: 'snd-cmd', title: S.usage }, `/sticker -a ${sound.name}`),
            el('div', { class: 'snd-actions' },
                el('button', { class: 'btn', onclick: () => openSoundEditor({ sound }) }, `✏️ ${S.edit}`),
                el('button', { class: 'btn', onclick: () => copyCommand(sound.name) }, `📋 ${S.copy}`),
                el('button', { class: 'btn', title: S.sendMeTitle, onclick: () => run({ op: 'send', name: sound.name, as: 'voice' }, () => messageBox(S.sent)) }, `📤 ${S.sendMe}`),
                el('button', { class: 'btn', title: S.stickerTitle, onclick: () => run({ op: 'send', name: sound.name, as: 'sticker' }, (r) => messageBox(r.sound === false ? S.stickerFallback : S.sent)) }, `🌟 ${S.sticker}`),
                el('button', { class: 'btn', onclick: () => openForm({
                    title: S.duplicateTitle(sound.name), fields: [{ name: 'newName', label: S.newName, placeholder: `${sound.name}-2` }], values: { newName: `${sound.name}-2` }, submitLabel: `⧉ ${S.duplicate}`,
                    onSubmit: (body) => run({ op: 'duplicate', name: sound.name, newName: body.newName })
                }) }, `⧉ ${S.duplicate}`),
                el('a', { class: 'btn', href: `${sound.url}&download=1`, download: `${sound.name}.ogg` }, `⬇️ ${S.download}`),
                sound.edited ? el('button', { class: 'btn', onclick: () => confirmBox({ title: S.restore, text: S.restoreText(sound.name), submitLabel: `↩️ ${S.restore}`, action: () => run({ op: 'restore', name: sound.name }) }) }, `↩️ ${S.restore}`) : null,
                el('button', { class: 'btn', onclick: () => confirmBox({ title: `${S.remove} · ${sound.name}`, text: S.removeText(sound.name), action: () => run({ op: 'delete', name: sound.name }) }) }, `🗑️ ${S.remove}`)));
    }

    // A new one: a file (any audio or video) or a recording, then the editor to name and cut it
    const fileInput = el('input', { type: 'file', accept: 'audio/*,video/*', hidden: true, onchange: () => { const file = fileInput.files[0]; fileInput.value = ''; if (file) openSoundEditor({ blob: file, suggested: file.name.replace(/\.[^.]+$/, '') }); } });
    const canRecord = Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
    const recordButton = el('button', { class: 'btn', disabled: !canRecord, title: canRecord ? '' : S.recordNeedsHttps }, `🎙️ ${S.record}`);
    let recorder = null;
    recordButton.addEventListener('click', async () => {
        if (recorder) { recorder.stop(); return; }
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (err) { messageBox(`${S.recordNeedsHttps} (${err.message})`); return; }
        const chunks = [];
        recorder = new MediaRecorder(stream);
        const began = Date.now();
        const timer = setInterval(() => { recordButton.textContent = `⏹️ ${S.recording(Math.round((Date.now() - began) / 1000))}`; }, 250);
        recordButton.classList.add('on');
        recorder.ondataavailable = (event) => chunks.push(event.data);
        recorder.onstop = () => {
            clearInterval(timer);
            stream.getTracks().forEach(track => track.stop());
            recordButton.classList.remove('on');
            recordButton.textContent = `🎙️ ${S.record}`;
            const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            recorder = null;
            openSoundEditor({ blob, suggested: '' });
        };
        recorder.start();
    });

    const search = el('input', { type: 'search', placeholder: S.search, value: g.soundQ ?? '' });
    const grid = el('div', { class: 'snd-grid' });
    const drawList = () => {
        const q = (g.soundQ ?? '').toLowerCase();
        const shown = sounds.filter(s => !q || s.name.includes(q) || (s.desc ?? '').toLowerCase().includes(q));
        fill(grid, shown.length ? shown.map(card) : el('div', { class: 'empty' }, sounds.length ? T.gal.empty : S.empty));
    };
    search.addEventListener('input', debounce(() => { g.soundQ = search.value.trim(); drawList(); }, 250));
    drawList();

    const tabs = el('div', { class: 'spy-tabs' },
        el('button', { class: 'btn', onclick: () => { stopSound(); g.kind = ''; redraw(); } }, `🖼️ ${S.backToMedia}`),
        el('button', { class: 'btn on snd-tab' }, `🔊 ${S.tab} · ${sounds.length}`));
    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🔊 ${S.title}`), el('span', { class: 'muted grow' }, `${S.subtitle} · ${S.count(sounds.length)}`),
            el('button', { class: 'btn', onclick: redraw }, `↻ ${T.refresh}`)),
        tabs,
        el('div', { class: 'spy-tabs gal-tools' }, el('button', { class: 'btn on', title: S.uploadTitle, onclick: () => fileInput.click() }, `➕ ${S.upload}`), recordButton, fileInput),
        el('div', { class: 'search spy-search gal-search' }, search),
        grid));

    /*
     * The editor: name, description and the audio (cut on the wave, volume, fades, speed, backwards), heard here
     * before saving. Editing an existing one cuts its original (the edits never pile up); a new one (blob) is sent
     * with the cut and then gets the effects.
     */
    async function openSoundEditor({ sound = null, blob = null, suggested = '' }) {
        stopSound();
        const isNew = !sound;
        const previous = sound?.edit ?? {};
        const values = { start: previous.start ?? 0, end: previous.end ?? null, volume: previous.volume ?? 100, fadeIn: previous.fadeIn ?? 0, fadeOut: previous.fadeOut ?? 0, speed: previous.speed ?? 1, reverse: Boolean(previous.reverse) };
        const nameInput = el('input', { type: 'text', value: sound?.name ?? suggested.toLowerCase().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 32), placeholder: S.nameHint });
        const descInput = el('input', { type: 'text', value: sound?.desc ?? '', maxlength: '300' });
        const canvas = el('canvas', { class: 'snd-wave big' });
        const startInput = el('input', { type: 'number', min: '0', step: '0.1', value: String(values.start) });
        const endInput = el('input', { type: 'number', min: '0', step: '0.1', value: values.end == null ? '' : String(values.end) });
        const slider = (key, min, max, step, show) => {
            const out = el('span', { class: 'muted snd-val' }, show(values[key]));
            const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(values[key]) });
            input.addEventListener('input', () => { values[key] = Number(input.value); out.textContent = show(values[key]); });
            return el('label', { class: 'field snd-slider' }, el('span', {}, S[key]), input, out);
        };
        const reverseBox = el('input', { type: 'checkbox', checked: values.reverse, onchange: () => { values.reverse = reverseBox.checked; } });
        const hint = el('div', { class: 'muted' }, S.cutHint);
        const error = el('div', { class: 'error' });
        const previewButton = el('button', { type: 'button', class: 'btn' }, `▶ ${S.preview}`);
        let buffer = null;
        const redrawWave = (at = null) => drawWave(canvas, buffer, { start: values.start, end: values.end, at });
        const syncInputs = () => {
            startInput.value = values.start.toFixed(1);
            endInput.value = values.end == null ? '' : values.end.toFixed(1);
            hint.textContent = (values.end ?? buffer?.duration ?? 0) - values.start > 30 ? `⚠️ ${S.over30}` : S.cutHint;
            redrawWave();
        };
        startInput.addEventListener('input', () => { values.start = Math.max(0, Number(startInput.value) || 0); syncInputs(); });
        endInput.addEventListener('input', () => { values.end = endInput.value === '' ? null : Number(endInput.value); syncInputs(); });

        // Drag on the wave: the piece; a click: hear from there
        let dragFrom = null;
        const secondsAt = (event) => Math.max(0, Math.min(buffer.duration, (event.offsetX / canvas.clientWidth) * buffer.duration));
        canvas.addEventListener('pointerdown', (event) => { if (!buffer) return; dragFrom = secondsAt(event); canvas.setPointerCapture(event.pointerId); });
        canvas.addEventListener('pointermove', (event) => {
            if (dragFrom == null || !buffer) return;
            const now = secondsAt(event);
            if (Math.abs(now - dragFrom) < 0.05) return;
            [values.start, values.end] = [Math.min(dragFrom, now), Math.max(dragFrom, now)];
            syncInputs();
        });
        canvas.addEventListener('pointerup', (event) => {
            if (dragFrom == null || !buffer) return;
            const now = secondsAt(event);
            const click = Math.abs(now - dragFrom) < 0.05;
            dragFrom = null;
            if (click) playEdited(buffer, { ...values, start: now, end: values.end && values.end > now ? values.end : null }, redrawWave, () => redrawWave());
        });
        previewButton.addEventListener('click', () => {
            if (!buffer) return;
            if (soundPlayer) { stopSound(); return; }
            previewButton.textContent = `⏹️ ${S.stop}`;
            playEdited(buffer, values, redrawWave, () => { previewButton.textContent = `▶ ${S.preview}`; redrawWave(); });
        });

        const save = el('button', { type: 'submit', class: 'btn on' }, T.save);
        const form = el('form', { class: 'modal wide snd-editor', onsubmit: async (event) => {
            event.preventDefault();
            stopSound();
            error.textContent = '';
            save.disabled = true;
            save.textContent = S.saving;
            const effects = values.volume !== 100 || values.fadeIn || values.fadeOut || values.speed !== 1 || values.reverse;
            let result;
            if (isNew) {
                const p = new URLSearchParams({ name: nameInput.value, desc: descInput.value, start: String(values.start), ...(values.end != null ? { end: String(values.end) } : {}) });
                const response = await api(`/api/sounds/upload?${p}`, { method: 'POST', headers: { 'X-Zapbot-Upload': '1', 'Content-Type': 'application/octet-stream' }, body: blob });
                result = await response.json().catch(() => ({ error: 'error' }));
                if (response.ok && effects) result = await manage({ section: 'sound', op: 'edit', name: result.name, edit: { ...values, start: 0, end: null } });
            } else {
                result = await manage({ section: 'sound', op: 'save', name: sound.name, newName: nameInput.value, desc: descInput.value });
                const cutChanged = ['start', 'end'].some(k => (values[k] ?? null) !== (previous[k] ?? (k === 'start' ? 0 : null)));
                if (!result.error && (effects || cutChanged || sound.edited)) result = await manage({ section: 'sound', op: 'edit', name: result.name, edit: values });
            }
            save.disabled = false;
            save.textContent = T.save;
            if (result.error || result.ok === false) { error.textContent = result.error; return; }
            dialog.close();
            redraw();
        } },
        el('h3', {}, isNew ? `🎙️ ${S.addTitle}` : `✏️ ${S.editTitle(sound.name)}`),
        el('label', { class: 'field' }, el('span', {}, S.name), nameInput),
        el('label', { class: 'field' }, el('span', {}, S.desc), descInput),
        el('div', { class: 'field' }, el('span', {}, `✂️ ${S.cut}`), canvas, hint,
            el('div', { class: 'snd-cut' }, el('label', {}, S.start, startInput), el('label', {}, S.end, endInput),
                el('button', { type: 'button', class: 'btn', onclick: () => { values.start = 0; values.end = null; syncInputs(); } }, S.whole), previewButton)),
        el('div', { class: 'snd-effects' },
            slider('volume', 0, 300, 5, (v) => `${v}%`),
            slider('fadeIn', 0, 3, 0.1, (v) => `${Number(v).toFixed(1)} s`),
            slider('fadeOut', 0, 3, 0.1, (v) => `${Number(v).toFixed(1)} s`),
            slider('speed', 0.5, 2, 0.05, (v) => `${Number(v).toFixed(2)}×`),
            el('label', { class: 'check' }, reverseBox, el('span', {}, `🔁 ${S.reverse}`))),
        error,
        el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, T.cancel), save));
        const dialog = el('dialog', { class: 'snd-dialog' }, form);
        dialog.addEventListener('close', () => { stopSound(); dialog.remove(); }, { once: true });
        document.body.append(dialog);
        dialog.showModal();
        // The wave: of the original (an edit always starts from it), or of the new file
        const source = isNew ? blob : (sound.edited ? `/api/sounds/file?name=${encodeURIComponent(sound.name)}&original=1&v=${sound.at}` : sound.url);
        try {
            buffer = await decodeSound(source);
            syncInputs();
        } catch {
            canvas.hidden = true;
            hint.textContent = S.noWave;
            previewButton.disabled = true;
        }
    }
}

async function showGallery(content) {
    const G = T.gal;
    state.gal ??= { kind: '', chat: '', days: 30, q: '', sort: 'date', desc: true, same: false, view: (() => { try { return localStorage.getItem('zb_gal_view') || 'grid'; } catch { return 'grid'; } })() };
    const g = state.gal;
    if (g.kind === 'sounds') return showSounds(content);
    const params = (extra = {}) => {
        const p = new URLSearchParams({ kind: g.kind, chat: g.chat, q: g.q, sort: g.sort, desc: g.desc ? '1' : '0', ...(g.kind === 'sticker' && g.sound ? { sound: g.sound } : {}), ...extra });
        if (g.days) p.set('from', String(Date.now() - g.days * 86_400_000));
        return p;
    };
    let data = await (await api(`/api/gallery?${params()}`)).json();
    const items = [...data.items];
    const body = el('div', {});
    const more = el('button', { class: 'btn', hidden: !data.next }, T.loadMore);
    const picked = new Set();
    // Picking: Shift/Ctrl+click, or ☑️ (on the phone, where there is no Shift) and then a tap on each one
    let picking = false;
    const bar = el('div', { class: 'gal-bar', hidden: true });
    const redraw = () => show('gallery');

    const renderBar = () => {
        bar.hidden = !picked.size && !picking;
        fill(bar, el('span', { class: 'grow' }, G.selected(picked.size)),
            el('button', { class: 'btn', onclick: () => { picked.clear(); picking = false; selectButton.classList.remove('on'); content.querySelectorAll('.picked').forEach(t => t.classList.remove('picked')); content.querySelectorAll('.gal-pick').forEach(c => { c.checked = false; }); renderBar(); } }, '✕'),
            el('button', { class: 'btn', disabled: !data.matched || picked.size >= data.matched, onclick: selectAll }, `☑️ ${G.selectAll(data.matched)}`),
            el('button', { class: 'btn', disabled: !data.matched, onclick: deleteAll }, `🗑️ ${G.deleteAll(data.matched)}`),
            el('button', { class: 'btn on', disabled: !picked.size, onclick: () => removeFiles([...picked]) }, `🗑️ ${G.removeSelected(picked.size)}`));
    };
    // Every file of the filter, also the pages not loaded yet (the server gives their ids)
    const filterIds = async () => (await (await api(`/api/gallery?${params({ ids: '1' })}`)).json()).ids ?? [];
    const selectAll = async () => {
        for (const id of await filterIds()) picked.add(id);
        picking = true;
        selectButton.classList.add('on');
        content.querySelectorAll('[data-id]').forEach(node => { if (picked.has(node.dataset.id)) { node.classList.add('picked'); const box = node.querySelector('.gal-pick'); if (box) box.checked = true; } });
        renderBar();
    };
    const deleteAll = () => confirmBox({
        title: G.deleteAll(data.matched), text: G.deleteAllText(data.matched), submitLabel: `🗑️ ${T.remove}`,
        action: async () => {
            const ids = await filterIds();
            const result = await manage({ section: 'gallery', op: 'delete', ids });
            if (!result.error) { messageBox(G.freed(humanSize(result.freed ?? 0))); redraw(); }
            return result;
        }
    });
    const togglePick = (item, node) => {
        if (picked.has(item.id)) picked.delete(item.id); else picked.add(item.id);
        node.classList.toggle('picked', picked.has(item.id));
        const box = node.querySelector('.gal-pick');
        if (box) box.checked = picked.has(item.id);
        renderBar();
    };
    const removeFiles = (ids) => confirmBox({
        title: G.removeSelected(ids.length), text: G.removeText, submitLabel: `🗑️ ${T.remove}`,
        action: async () => { const result = await manage({ section: 'gallery', op: 'delete', ids }); if (!result.error) { messageBox(G.freed(humanSize(result.freed ?? 0))); redraw(); } return result; }
    });
    const clickItem = (item, node, event, list) => {
        if (picking || event.shiftKey || event.metaKey || event.ctrlKey || picked.size) {
            event.preventDefault();
            togglePick(item, node);
            return;
        }
        lightbox(list, list.indexOf(item));
    };
    const iconOf = (item) => el('div', { class: 'gal-icon' }, fileBadge(item.name), el('span', {}, item.name));
    // A picture: its thumbnail (the file itself if it fails); a video: its frame with ▶ and the duration (the icon if
    // no frame could be read); the rest: the sheet of its extension
    const thumbOf = (item) => {
        if (item.kind === 'sticker') return item.sound ? el('div', { class: 'gal-sticker' }, el('img', { src: item.url, alt: item.name, loading: 'lazy' }), el('span', { class: 'gal-play', title: T.soundSticker }, '🔊')) : el('img', { src: item.url, alt: item.name, loading: 'lazy' });
        if (item.kind === 'image') {
            const img = el('img', { src: item.thumb ?? item.url, alt: item.name, loading: 'lazy' });
            img.addEventListener('error', () => { if (img.src !== new URL(item.url, location.href).href) img.src = item.url; }, { once: true });
            return img;
        }
        if (item.kind === 'video' && item.thumb) {
            const box = el('div', { class: 'gal-video' }, el('img', { src: item.thumb, alt: item.name, loading: 'lazy' }),
                el('span', { class: 'gal-play' }, '▶'), item.duration ? el('span', { class: 'gal-duration' }, clockText(item.duration)) : null);
            box.querySelector('img').addEventListener('error', () => box.replaceWith(iconOf(item)), { once: true });
            return box;
        }
        return iconOf(item);
    };

    function tile(item) {
        const box = el('div', { class: `gal-tile k-${item.kind}${item.deleted ? ' deleted' : ''}`, 'data-id': item.id, title: `${item.name} · ${item.chatName} · ${fmtFull(item.at)} · ${humanSize(item.size)}`, onclick: (event) => clickItem(item, box, event, items) },
            thumbOf(item), el('span', { class: 'gal-size' }, humanSize(item.size)),
            el('button', { class: 'gal-del', title: G.remove, 'aria-label': G.remove, onclick: (event) => { event.stopPropagation(); removeFiles([item.id]); } }, '🗑️'),
            item.deleted ? el('span', { class: 'gal-flag', title: G.deleted }, '🗑️') : null,
            item.linked ? el('span', { class: 'gal-link', title: G.linked }, '🔗') : null,
            item.expiresAt - Date.now() < 86_400_000 ? el('span', { class: 'gal-soon', title: G.expiresTitle(fmtFull(item.expiresAt)) }, '⏳') : null);
        return box;
    }

    // The list: a row per file, the columns sortable (by the server: the sort goes over every page)
    const COLS = [['name', 'name'], ['size', 'size'], ['mime', null], ['date', 'date'], ['chat', 'chat'], ['expires', 'expires']];
    function row(item) {
        const tr = el('tr', { class: `gal-row${item.deleted ? ' deleted' : ''}`, 'data-id': item.id, onclick: (event) => { if (!event.target.closest('input')) clickItem(item, tr, event, items); } },
            el('td', {}, el('input', { type: 'checkbox', class: 'gal-pick', onchange: () => togglePick(item, tr) })),
            el('td', { class: 'gal-name' }, item.kind === 'sticker' || item.thumb ? el('span', { class: `gal-mini-box${item.kind === 'video' ? ' video' : ''}` }, el('img', { class: 'gal-mini', src: item.thumb ?? item.url, alt: '', loading: 'lazy' })) : fileBadge(item.name),
                el('span', {}, item.name), item.sound ? el('span', { title: T.soundSticker }, ' 🔊') : null, item.linked ? el('span', { title: G.linked }, ' 🔗') : null, item.deleted ? el('span', { title: G.deleted }, ' 🗑️') : null),
            el('td', { class: 'nowrap num' }, humanSize(item.size)),
            el('td', { class: 'muted gal-mime' }, item.mime),
            el('td', { class: 'nowrap', title: fmtFull(item.at) }, shortDate(item.at)),
            el('td', { class: 'gal-chat' }, item.chatName),
            el('td', { class: 'nowrap' }, expiryNode(item, true)));
        return tr;
    }
    const sortBy = (key) => { if (g.sort === key) g.desc = !g.desc; else { g.sort = key; g.desc = key === 'date' || key === 'size'; } redraw(); };
    const table = () => el('div', { class: 'tablewrap' }, el('table', { class: 'gal-table' },
        el('thead', {}, el('tr', {}, el('th', {}), COLS.map(([col, key]) => el('th', { class: key ? 'sortable' : '', title: key ? G.sortHint : '', onclick: key ? () => sortBy(key) : null },
            G.cols[col], g.sort === key ? (g.desc ? ' ▼' : ' ▲') : '')))),
        el('tbody', { id: 'gal-rows' }, items.map(row))));

    // The same files: one card per content, with every message that has it, and "join the copies"
    async function sameFiles() {
        const dupes = await apiProgress(`/api/gallery/duplicates?${params()}`, T.loading);
        if (!dupes.groups.length) return el('div', { class: 'empty' }, G.noDupes);
        const join = (hashes, size) => confirmBox({
            title: G.joinAll(humanSize(size)), text: G.joinText, submitLabel: '🔗 OK',
            action: async () => { const r = await manage({ section: 'gallery', op: 'join', hashes }); if (!r.error) { messageBox(G.joined(r.joined, humanSize(r.freed))); redraw(); } return r; }
        });
        const all = dupes.groups.flatMap(x => x.items);
        return el('div', { class: 'gal-same' },
            el('div', { class: 'gal-same-head' }, el('span', { class: 'grow' }, G.dupes(dupes.groups.length, dupes.copies, humanSize(dupes.wasted))),
                dupes.wasted ? el('button', { class: 'btn on', onclick: () => join(dupes.groups.filter(x => x.wasted).map(x => x.hash), dupes.wasted) }, G.joinAll(humanSize(dupes.wasted))) : null),
            dupes.groups.map(group => el('div', { class: 'gal-group' },
                el('div', { class: 'gal-group-thumb', onclick: () => lightbox(all, all.indexOf(group.items[0])) }, thumbOf(group.items[0])),
                el('div', { class: 'gal-group-body' },
                    el('div', {}, el('strong', {}, group.items[0].name), el('span', { class: 'muted' }, ` · ${humanSize(group.size)} ${G.copies(group.count)}`)),
                    el('div', { class: 'chips' }, group.items.map(it => el('button', { class: 'chip', title: fmtFull(it.at), onclick: () => lightbox(all, all.indexOf(it)) }, `${it.chatName} · ${fmtDate(it.at)}`))),
                    group.wasted ? el('button', { class: 'btn', onclick: () => join([group.hash], group.wasted) }, G.join(humanSize(group.wasted))) : el('span', { class: 'muted' }, G.alreadyJoined)))));
    }

    // The viewer: ← → go through the list it came from, Delete frees, Esc closes
    function lightbox(list, index) {
        let i = Math.max(0, index);
        const stage = el('div', { class: 'gal-stage' });
        const info = el('div', { class: 'gal-info' });
        const draw = () => {
            const item = list[i];
            fill(stage, item.kind === 'sticker' && item.sound ? el('div', { class: 'gal-icon big' }, el('img', { src: item.url, alt: item.name }), el('audio', { src: item.sound, controls: true, autoplay: true }))
                : item.kind === 'image' || item.kind === 'sticker' ? el('img', { src: item.url, alt: item.name })
                : item.kind === 'video' ? el('video', { src: item.url, controls: true, autoplay: true, ...(item.thumb ? { poster: item.thumb } : {}) })
                    : item.kind === 'audio' ? el('div', { class: 'gal-icon big' }, fileBadge(item.name, true), el('audio', { src: item.url, controls: true, autoplay: true }))
                        : el('div', { class: 'gal-icon big' }, fileBadge(item.name, true), el('span', {}, item.name)));
            fill(info,
                el('div', {}, el('strong', {}, item.chatName), item.fromMe || (item.sender && item.sender !== item.chatName) ? el('span', { class: 'muted' }, ` · ${item.fromMe ? G.fromMe : item.sender}`) : null),
                el('div', { class: 'muted' }, `${item.name} · ${item.mime} · ${humanSize(item.size)} · ${fmtFull(item.at)} · ${i + 1}/${list.length}${item.deleted ? ` · 🗑️ ${G.deleted}` : ''}${item.linked ? ' · 🔗' : ''}`),
                el('div', {}, expiryNode(item)),
                item.caption ? el('div', {}, item.caption) : null,
                el('div', { class: 'gal-actions' },
                    el('button', { class: 'btn', title: G.prev, disabled: i === 0, onclick: () => { i--; draw(); } }, '←'),
                    el('button', { class: 'btn', title: G.next, disabled: i === list.length - 1, onclick: () => { i++; draw(); } }, '→'),
                    el('button', { class: 'btn', onclick: () => { dialog.close(); jumpToMessage({ chat: item.chat, id: item.id, at: item.at }); } }, `💬 ${G.open}`),
                    el('a', { class: 'btn', href: `${item.url}&download=1`, download: item.name }, `⬇️ ${G.download}`),
                    el('button', { class: 'btn', onclick: () => { dialog.close(); removeFiles([item.id]); } }, `🗑️ ${G.remove}`),
                    el('button', { class: 'btn', onclick: () => dialog.close() }, T.contact.close)));
        };
        const dialog = el('dialog', { class: 'modal gal-viewer' }, stage, info);
        dialog.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowLeft' && i > 0) { i--; draw(); }
            if (event.key === 'ArrowRight' && i < list.length - 1) { i++; draw(); }
            if (event.key === 'Delete') { dialog.close(); removeFiles([list[i].id]); }
        });
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        document.body.append(dialog);
        draw();
        dialog.showModal();
    }

    more.addEventListener('click', async () => {
        data = await (await api(`/api/gallery?${params({ offset: String(data.next) })}`)).json();
        items.push(...data.items);
        if (g.view === 'list') content.querySelector('#gal-rows').append(...data.items.map(row));
        else content.querySelector('.gal-grid').append(...data.items.map(tile));
        more.hidden = !data.next;
        count.textContent = G.shown(items.length, data.matched);
    });

    if (g.same) fill(body, await sameFiles());
    else if (!items.length) fill(body, el('div', { class: 'empty' }, G.empty));
    else fill(body, g.view === 'list' ? table() : el('div', { class: 'gal-grid' }, items.map(tile)), el('div', { class: 'gal-more' }, more));
    const count = el('span', { class: 'muted' }, g.same ? '' : G.shown(items.length, data.matched));

    const kinds = el('div', { class: 'spy-tabs' },
        el('button', { class: `btn${g.kind ? '' : ' on'}`, onclick: () => { g.kind = ''; redraw(); } }, `${G.all} · ${humanSize(data.totals.size)}`),
        Object.entries(data.totals.byKind).map(([kind, t]) => el('button', { class: `btn${g.kind === kind ? ' on' : ''}`, disabled: !t.count, title: G.total(t.count, humanSize(t.size)), onclick: () => { g.kind = kind; redraw(); } },
            `${{ image: '🖼️', video: '🎬', audio: '🎧', sticker: '🌟', document: '📄' }[kind]} ${G.kinds[kind]} · ${t.count}`)),
        el('button', { class: 'btn snd-tab', title: T.snd.subtitle, onclick: () => { g.kind = 'sounds'; redraw(); } }, `🔊 ${T.snd.tab}`));
    // The stickers: all of them, only the ones with sound, or only the silent ones
    const soundChips = g.kind === 'sticker' ? el('div', { class: 'spy-tabs' },
        [['', `${G.all} · ${data.stickers.all}`], ['with', `🔊 ${G.withSound} · ${data.stickers.withSound}`], ['without', `🔇 ${G.withoutSound} · ${data.stickers.withoutSound}`]]
            .map(([value, label]) => el('button', { class: `btn${(g.sound ?? '') === value ? ' on' : ''}`, onclick: () => { g.sound = value; redraw(); } }, label))) : null;
    const selectButton = el('button', { class: 'btn', title: G.select, onclick: () => { picking = !picking; selectButton.classList.toggle('on', picking); renderBar(); } }, `☑️ ${G.select}`);
    const setView = (view) => { g.view = view; g.same = false; try { localStorage.setItem('zb_gal_view', view); } catch { /* only a convenience */ } redraw(); };
    const search = el('input', { type: 'search', placeholder: G.search, value: g.q, oninput: debounce((event) => { g.q = event.target.value.trim(); redraw(); }, 500) });
    const tools = el('div', { class: 'spy-tabs gal-tools' },
        el('span', { class: 'gal-switch' },
            el('button', { class: `btn${!g.same && g.view === 'grid' ? ' on' : ''}`, title: G.grid, onclick: () => setView('grid') }, `▦ ${G.grid}`),
            el('button', { class: `btn${!g.same && g.view === 'list' ? ' on' : ''}`, title: G.list, onclick: () => setView('list') }, `☰ ${G.list}`),
            el('button', { class: `btn${g.same ? ' on' : ''}`, title: G.sameTitle, onclick: () => { g.same = !g.same; redraw(); } }, G.same)),
        g.same ? null : selectButton,
        [7, 30, 90, 0].map(days => el('button', { class: `btn${g.days === days ? ' on' : ''}`, onclick: () => { g.days = days; redraw(); } }, G.period[days])),
        g.chat ? el('button', { class: 'btn chip', onclick: () => { g.chat = ''; redraw(); } }, `💬 ${data.chats.find(c => c.id === g.chat)?.name ?? g.chat} ✕`) : null);
    const top = Math.max(1, ...data.chats.map(c => c.size));
    // a table like the others: the position, the chat, the size (with its bar) and how many files; a click filters
    const chats = el('div', { class: 'spy-people gal-chats' }, el('h3', {}, G.chats),
        data.chats.length ? sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, el('th', {}, '#'), el('th', {}, G.colChat), el('th', {}, G.colSize), el('th', {}, G.colFiles))),
            el('tbody', {}, data.chats.map((c, n) => el('tr', { class: `gal-chat-row${g.chat === c.id ? ' active' : ''}`, title: c.name, onclick: () => { g.chat = g.chat === c.id ? '' : c.id; redraw(); } },
                el('td', { class: 'muted nowrap', 'data-sort': n + 1 }, String(n + 1)),
                el('td', { class: 'gal-chat-name', 'data-sort': c.name }, c.name),
                el('td', { class: 'nowrap', 'data-sort': c.size }, el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(c.size / top * 100)}%` }), el('span', { class: 'num' }, humanSize(c.size)))),
                el('td', { class: 'nowrap', 'data-sort': c.count }, String(c.count)))))), 'gallery-chats')
            : el('div', { class: 'muted' }, G.empty),
        data.totals.disk < data.totals.size ? el('p', { class: 'muted' }, `🔗 ${G.disk(humanSize(data.totals.disk))}`) : null);

    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🖼️ ${G.nav}`), el('span', { class: 'muted grow' }, `${G.subtitle} · ${G.total(data.totals.count, humanSize(data.totals.size))}`),
            el('button', { class: 'btn', onclick: redraw }, `↻ ${T.refresh}`)),
        kinds, soundChips, tools, el('div', { class: 'search spy-search gal-search' }, search, count), bar,
        // the list takes the whole width (the chats go under it)
        el('div', { class: `spy-layout gal-layout${!g.same && g.view === 'list' ? ' gal-wide' : ''}` }, body, chats)));
    if (document.activeElement !== search && g.q) { search.focus(); search.setSelectionRange(g.q.length, g.q.length); }
}


/* statistics: charts drawn as SVG (no library: the page has a strict CSP) */
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...children) => {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    for (const child of children.flat()) if (child != null && child !== false) node.append(child);
    return node;
};
const tip = (text) => svg('title', {}, document.createTextNode(text));
const num = (n) => Number(n).toLocaleString(locale);
const niceMax = (max) => { if (max <= 5) return Math.max(1, max); const p = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / p) * p; };
const shortDay = (day) => { const [, m, d] = day.split('-'); return `${d}/${m}`; };

/* bars (optionally stacked): series = [{ values, class, label }], labels = the x axis */
function barChart({ labels, series, height = 190, tipText, width = 560 }) {
    const W = width;
    const pad = { left: 38, right: 8, top: 10, bottom: 22 };
    const stacked = labels.map((_, i) => series.reduce((n, s) => n + s.values[i], 0));
    const max = niceMax(Math.max(0, ...stacked));
    const innerW = W - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const step = innerW / labels.length;
    const barW = Math.max(1, step * 0.72);
    const node = svg('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img' });
    // the middle line only when it is a whole number (max 1: 0 and 1, not 0, 1, 1)
    for (const f of [0, 0.5, 1].filter(x => Number.isInteger(max * x))) {
        const y = pad.top + innerH - innerH * f;
        node.append(svg('line', { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: 'grid' }), svg('text', { x: pad.left - 6, y: y + 4, class: 'axis', 'text-anchor': 'end' }, document.createTextNode(num(Math.round(max * f)))));
    }
    labels.forEach((label, i) => {
        let y = pad.top + innerH;
        const x = pad.left + step * i + (step - barW) / 2;
        const group = svg('g', {}, tip(tipText(i)));
        for (const s of series) {
            const h = max ? innerH * s.values[i] / max : 0;
            y -= h;
            if (h > 0) group.append(svg('rect', { x, y, width: barW, height: h, class: s.class, rx: barW > 6 ? 2 : 0 }));
        }
        group.append(svg('rect', { x: pad.left + step * i, y: pad.top, width: step, height: innerH, class: 'hit' }));
        node.append(group);
        const every = Math.ceil(labels.length / 8);
        if ((i % every === 0 && labels.length - 1 - i >= Math.ceil(every / 2)) || i === labels.length - 1) node.append(svg('text', { x: x + barW / 2, y: height - 6, class: 'axis', 'text-anchor': 'middle' }, document.createTextNode(label)));
    });
    return node;
}

/* lines: series = [{ values, class, label }] */
function lineChart({ labels, series, height = 150, tipText, width = 560 }) {
    const W = width;
    const pad = { left: 38, right: 8, top: 10, bottom: 22 };
    const max = niceMax(Math.max(0, ...series.flatMap(s => s.values)));
    const innerW = W - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const x = (i) => pad.left + (labels.length === 1 ? innerW / 2 : innerW * i / (labels.length - 1));
    const y = (v) => pad.top + innerH - (max ? innerH * v / max : 0);
    const node = svg('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img' });
    for (const f of [0, 0.5, 1]) {
        const gy = pad.top + innerH - innerH * f;
        node.append(svg('line', { x1: pad.left, x2: W - pad.right, y1: gy, y2: gy, class: 'grid' }), svg('text', { x: pad.left - 6, y: gy + 4, class: 'axis', 'text-anchor': 'end' }, document.createTextNode(num(Math.round(max * f)))));
    }
    for (const s of series) node.append(svg('polyline', { points: s.values.map((v, i) => `${x(i)},${y(v)}`).join(' '), class: `line ${s.class}` }));
    labels.forEach((label, i) => {
        node.append(svg('rect', { x: x(i) - innerW / labels.length / 2, y: pad.top, width: innerW / labels.length, height: innerH, class: 'hit' }, tip(tipText(i))));
        const every = Math.ceil(labels.length / 8);
        if ((i % every === 0 && labels.length - 1 - i >= Math.ceil(every / 2)) || i === labels.length - 1) node.append(svg('text', { x: x(i), y: height - 6, class: 'axis', 'text-anchor': 'middle' }, document.createTextNode(label)));
    });
    return node;
}

function donut(parts) {
    const total = parts.reduce((n, p) => n + p.value, 0);
    const node = svg('svg', { viewBox: '0 0 120 120', class: 'donut', role: 'img' });
    const radius = 46;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    node.append(svg('circle', { cx: 60, cy: 60, r: radius, class: 'donut-bg' }));
    for (const part of parts) {
        const length = total ? circumference * part.value / total : 0;
        node.append(svg('circle', { cx: 60, cy: 60, r: radius, class: `donut-part ${part.class}`, 'stroke-dasharray': `${length} ${circumference - length}`, 'stroke-dashoffset': -offset, transform: 'rotate(-90 60 60)' }, tip(`${part.label}: ${num(part.value)}`)));
        offset += length;
    }
    node.append(svg('text', { x: 60, y: 64, 'text-anchor': 'middle', class: 'donut-num' }, document.createTextNode(num(total))));
    return node;
}

function heatmap(grid, unit = T.msgsWord) {
    const max = Math.max(1, ...grid.flat());
    const cells = [el('span', { class: 'hm-corner' })];
    for (let h = 0; h < 24; h++) cells.push(el('span', { class: 'hm-hour' }, h % 3 === 0 ? String(h) : ''));
    grid.forEach((row, day) => {
        cells.push(el('span', { class: 'hm-day' }, T.weekdays[day]));
        row.forEach((value, hour) => cells.push(el('span', { class: 'hm-cell', style: `opacity:${value ? 0.12 + 0.88 * value / max : 0.05}`, title: `${T.weekdays[day]} ${String(hour).padStart(2, '0')}h: ${num(value)} ${unit}` })));
    });
    return el('div', { class: 'heatmap' }, cells);
}

function rankList(items, total, { onClick, kind }) {
    const max = Math.max(1, ...items.map(i => i.msgs));
    return el('div', { class: 'ranking' }, items.map((item, i) => el(onClick ? 'button' : 'div', { class: 'rank', onclick: onClick ? () => onClick(item) : null },
        el('span', { class: 'rank-n' }, String(i + 1)),
        el('div', { class: 'rank-body' },
            el('div', { class: 'rank-line' }, el('span', { class: 'rank-name' }, item.name), el('span', { class: 'rank-val' }, `${num(item.msgs)} · ${total ? Math.round(item.msgs / total * 100) : 0}%`)),
            el('div', { class: 'rank-track', title: `${num(item.msgs)} ${T.msgsWord}, ${num(item.media)} ${T.mediaWord}` },
                el('span', { class: 'rank-text', style: `width:${(item.msgs - item.media) / max * 100}%` }), el('span', { class: 'rank-media', style: `width:${item.media / max * 100}%` }))),
        kind === 'chat' && (item.deleted || item.edited) ? el('span', { class: 'rank-flags', title: `${T.kDeleted}: ${item.deleted} · ${T.kEdited}: ${item.edited}` }, `${item.deleted ? `🗑️${item.deleted}` : ''}${item.edited ? ` ✏️${item.edited}` : ''}`) : null)));
}

function kpi(label, value, current, previous, extra = '') {
    let delta = null;
    if (typeof current === 'number' && typeof previous === 'number') {
        if (previous === 0 && current === 0) delta = null;
        else if (previous === 0) delta = { text: '▲ new', up: true };
        else {
            const pct = Math.round((current - previous) / previous * 100);
            delta = { text: `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}%`, up: pct >= 0 };
        }
    }
    return el('div', { class: 'card kpi' }, el('div', { class: 'card-label' }, label), el('div', { class: 'card-value' }, value),
        delta ? el('div', { class: `delta ${delta.up ? 'up' : 'down'}`, title: T.vsPrevious }, delta.text) : el('div', { class: 'delta' }, extra));
}

/* the cards and the charts of a period (the page of the statistics and the home share them) */
function statsBody(data, { compact = false } = {}) {
    const { totals: now, previous } = data;
    const labels = data.perDay.map(d => shortDay(d.day));
    const dayTip = (i) => { const d = data.perDay[i]; return `${shortDay(d.day)}: ${num(d.msgs)} ${T.msgsWord} (${num(d.media)} ${T.mediaWord}) · 🗑️ ${d.deleted} · ✏️ ${d.edited}`; };
    const card = (title, body, wide = false) => el('div', { class: `chartcard${wide ? ' wide' : ''}` }, el('h3', {}, title), body);
    const busiest = now.busiestDay ? `${shortDay(now.busiestDay.day)} · ${num(now.busiestDay.msgs)}` : '—';

    return el('div', {},
        el('div', { class: 'cards kpis' },
            kpi(T.kMessages, num(now.msgs), now.msgs, previous.msgs), kpi(T.kMedia, num(now.media), now.media, previous.media),
            kpi(T.kDeleted, num(now.deleted), now.deleted, previous.deleted), kpi(T.kEdited, num(now.edited), now.edited, previous.edited),
            kpi(T.kActive, `${now.activeDays}/${data.days}`, now.activeDays, previous.activeDays), kpi(T.kAverage, num(now.perDay), now.perDay, previous.perDay),
            kpi(T.kBusiest, busiest, null, null), kpi(T.kPeak, now.peakHour == null ? '—' : `${String(now.peakHour).padStart(2, '0')}h`, null, null)),
        el('div', { class: 'charts' },
            card(T.cPerDay, el('div', {}, barChart({ labels, tipText: dayTip, width: 1120, height: 220, series: [{ values: data.perDay.map(d => d.msgs - d.media), class: 'bar-text' }, { values: data.perDay.map(d => d.media), class: 'bar-media' }] }),
                el('div', { class: 'legend' }, el('span', {}, el('i', { class: 'swatch bar-text' }), T.text), el('span', {}, el('i', { class: 'swatch bar-media' }), T.mediaWord))), true),
            card(T.cDeletedEdited, el('div', {}, lineChart({ labels, tipText: dayTip, series: [{ values: data.perDay.map(d => d.deleted), class: 'line-deleted' }, { values: data.perDay.map(d => d.edited), class: 'line-edited' }] }),
                el('div', { class: 'legend' }, el('span', {}, el('i', { class: 'swatch line-deleted' }), T.kDeleted), el('span', {}, el('i', { class: 'swatch line-edited' }), T.kEdited)))),
            card(T.cTypes, el('div', { class: 'donut-wrap' }, donut([{ value: now.msgs - now.media, class: 'bar-text', label: T.text }, { value: now.media, class: 'bar-media', label: T.mediaWord }]),
                el('div', { class: 'legend column' }, el('span', {}, el('i', { class: 'swatch bar-text' }), `${T.text}: ${num(now.msgs - now.media)}`), el('span', {}, el('i', { class: 'swatch bar-media' }), `${T.mediaWord}: ${num(now.media)}`)))),
            card(T.cHours, barChart({ labels: data.perHour.map((_, h) => `${String(h).padStart(2, '0')}h`), height: 160, tipText: (i) => `${String(i).padStart(2, '0')}h: ${num(data.perHour[i])} ${T.msgsWord}`, series: [{ values: data.perHour, class: 'bar-text' }] })),
            card(T.cHeat, heatmap(data.heatmap)),
            ...(compact ? [] : [card(T.cChats, rankList(data.chats, now.msgs, { kind: 'chat', onClick: (chat) => { state.chat = chat.id; show('history').then(() => openChat(chat.id)); } }), true),
            card(T.cPeople, rankList(data.people, now.msgs, { kind: 'person' }), true)])));
}

async function showStats(content, days = 30) {
    const data = await apiProgress(`/api/stats?days=${days}`, T.loadingStats);
    const { totals: now } = data;
    const period = el('select', { onchange: (event) => showStats(content, Number(event.target.value)) }, [7, 30, 90, 365].map(n => el('option', { value: n, selected: n === days }, T.days(n))));
    const head = el('div', { class: 'page-head' }, el('h2', {}, T.statsTitle), el('div', { class: 'toolbar-inline' }, el('label', {}, T.periodLabel, period), el('button', { class: 'btn', onclick: () => showStats(content, days) }, `↻ ${T.refresh}`)));
    const range = el('p', { class: 'muted' }, `${fmtDate(Date.parse(`${data.since}T12:00:00`))} → ${fmtDate(Date.parse(`${data.until}T12:00:00`))} · ${T.days(data.days)}`);
    content.replaceChildren(el('div', { class: 'page' }, head, el('p', { class: 'muted' }, T.pageHint.stats), range, now.msgs ? statsBody(data) : el('div', { class: 'empty' }, T.noData)));
}

/*
 * The settings of the web interface, on top of the Settings page: switches for the on/off ones, a box for numbers and
 * text, the login ones (only /set in WhatsApp changes them) as read-only, and a mark on the ones that need a restart.
 */
const WEB_GROUPS = [
    ['🔌', 'webAccess', ['zapbot.web.enabled', 'zapbot.web.host', 'zapbot.web.port', 'zapbot.web.url', 'zapbot.web.trustProxy']],
    ['🔐', 'webLogin', ['zapbot.web.login', 'zapbot.web.password', 'zapbot.web.totp', 'zapbot.web.humanCheck', 'zapbot.web.captcha', 'zapbot.web.sessionHours', 'zapbot.web.sessionTimeout']],
    ['🖥️', 'webScreen', ['zapbot.web.label', 'zapbot.web.pageSize', 'zapbot.web.refreshSeconds']],
    ['🔔', 'webAlerts', ['zapbot.web.warnAccess', 'zapbot.web.warnChangedPhone', 'zapbot.web.alertsLogOnly']]
];

// One setting, editable in place: a switch, a number or a text (a secret one as a password field, empty: unchanged);
// the ones config/default.env decides show as 🔧 (read-only), the protected ones as 🔒
function settingRow(data, refresh, key, prefix) {
    const section = data.sections[0];
    const i = section.ids.indexOf(key);
    if (i < 0) return null;
    const restart = new Set(data.web?.restartKeys ?? []);
    const [, current, fallback, desc] = section.rows[i];
    const meta = section.values[i];
    const status = el('span', { class: 'muted wp-status' });
    const save = async (value) => {
        const result = await manage({ section: 'setting', op: 'edit', id: key, value: String(value) });
        if (result.error) { status.textContent = `⚠ ${result.error}`; status.classList.add('error'); return; }
        status.classList.remove('error');
        status.textContent = `✔ ${T.saved}`;
        setTimeout(refresh, 700);
    };
    let control;
    const forced = data.web?.overridden?.[key];
    const env = forced?.env;
    if (env) control = el('span', { class: 'muted', title: T.envForced(env) }, `🔧 ${forced.value} · ${env}`);
    else if (meta.protected) control = el('span', { class: 'muted', title: T.protectedHere }, `🔒 ${meta.secret ? (current ? '••••••••' : T.notSet) : (current || T.notSet)}`);
    else if (meta.type === 'boolean') control = el('input', { type: 'checkbox', class: 'switch', checked: meta.value === 'true', onchange: (event) => save(event.target.checked) });
    else if (meta.people) control = phonesPicker(meta.value, save);
    else if (Array.isArray(meta.options) && meta.type === 'list') {
        // several at once: a box per known value, saved as the list
        const picked = new Set(String(meta.value ?? '').split(/[,\s]+/).filter(Boolean));
        control = el('div', { class: 'wp-multi' }, meta.options.map(o => el('label', { class: 'wp-check' },
            el('input', { type: 'checkbox', checked: picked.has(String(o)), onchange: (event) => {
                if (event.target.checked) picked.add(String(o)); else picked.delete(String(o));
                save([...picked].join(', '));
            } }), ` ${meta.labels?.[o] ? `${meta.labels[o]} (${o})` : o}`)));
    } else if (Array.isArray(meta.options)) {
        control = el('select', { onchange: (event) => save(event.target.value) },
            meta.options.map(o => el('option', { value: o, selected: String(meta.value) === String(o) }, meta.labels?.[o] ? `${meta.labels[o]} (${o})` : String(o))));
    } else if (meta.type === 'number' && meta.min != null && meta.max - meta.min <= 24 && Number.isInteger(meta.min) && Number.isInteger(meta.max)) {
        // a short range (debug.level 0-3, backup.hour 0-23): a select of each value
        control = el('select', { onchange: (event) => save(event.target.value) },
            Array.from({ length: meta.max - meta.min + 1 }, (_, i) => meta.min + i).map(v => el('option', { value: v, selected: Number(meta.value) === v }, String(v))));
    } else if (meta.type === 'number') control = el('input', { type: 'number', value: meta.value, min: meta.min, max: meta.max, onchange: (event) => save(event.target.value) });
    else if (meta.secret) control = el('input', { type: 'password', autocomplete: 'new-password', placeholder: current ? '••••••••' : T.notSet, onchange: (event) => { if (event.target.value) save(event.target.value); } });
    else control = el('input', { type: 'text', value: meta.value, onchange: (event) => save(event.target.value) });
    const changed = !meta.protected && (meta.secret ? Boolean(current) : String(meta.value) !== String(fallback));
    return el('div', { class: 'wp-row' },
        el('div', { class: 'wp-name' }, el('code', {}, key.replace(prefix, '')), restart.has(key) ? el('span', { class: 'badge', title: T.needsRestart }, '⟳') : null),
        el('div', { class: 'wp-control' }, control,
            changed && !env ? el('button', { type: 'button', class: 'icon-btn', title: T.reset, onclick: async () => { await manage({ section: 'setting', op: 'delete', id: key }); refresh(); } }, '↺') : null, status),
        el('div', { class: 'wp-desc muted' }, desc));
}
const settingGroups = (data, refresh, groups, prefix) => el('div', { class: 'wp-groups' }, groups.map(([icon, name, keys]) =>
    el('div', { class: 'wp-group' }, el('h4', {}, `${icon} ${T[name]}`), keys.map(key => settingRow(data, refresh, key, prefix)))));

/*
 * Settings in tabs, with icons: ⚙️ General (the rest of the settings), 🌐 Web (the device, the access and the web
 * interface), ✉️ Email, 👥 Users and permissions (src/web/access.js). The filter searches the general table and says
 * how many it finds in the other tabs (a click opens it).
 */
const SETTINGS_TABS = [['general', '⚙️'], ['ai', '🧠'], ['voice', '🎙️'], ['finance', '💰'], ['data', '🗄️'], ['away', '🏖️'], ['flows', '🤖'], ['web', '🌐'], ['email', '✉️'],
    ['integrations', '🔌'], ['users', '👥'], ['debug', '🐞'], ['changed', '✏️']];
function settingsTabOf(key) {
    if (key.startsWith('zapbot.web.')) return 'web';
    if (key.startsWith('zapbot.email.')) return 'email';
    if (ACCESS_KEYS.includes(key)) return 'users';
    return extraTabOf(key) ?? 'general'; // src/web/public/settings.js
}
function settingsTabs(sections, data, q, again) {
    const S = T.stabs;
    const tab = q ? 'general' : (state.settingsTab ?? 'general'); // filtering: the general table, with counts for the others
    const go = (name) => { state.settingsTab = name; again(); };
    // what the filter finds in each tab (the settings table has every key)
    const found = Object.fromEntries(SETTINGS_TABS.map(([name]) => [name, 0]));
    if (q) {
        for (const section of data.sections) {
            section.rows.forEach((row, i) => { if (row.some(cell => cellText(cell).includes(q))) found[settingsTabOf(String(section.ids[i]))]++; });
        }
    }
    const bar = el('div', { class: 'settings-tabs', role: 'tablist' }, SETTINGS_TABS.map(([name, icon]) =>
        el('button', { class: `settings-tab${tab === name ? ' on' : ''}`, role: 'tab', 'aria-selected': String(tab === name), onclick: () => go(name) },
            el('span', { class: 'settings-tab-icon' }, icon), el('span', {}, S[name]), q && found[name] ? el('span', { class: 'badge' }, String(found[name]))
                : name === 'changed' && changedKeys(data).length ? el('span', { class: 'badge' }, String(changedKeys(data).length)) : null)));
    if (tab === 'general') {
        const elsewhere = el('div', { class: 'settings-elsewhere muted' }, `💡 ${S.elsewhere} `,
            SETTINGS_TABS.filter(([name]) => name !== 'general' && (!q || found[name])).map(([name, icon]) => el('button', { class: 'chip-link', onclick: () => go(name) },
                `${icon} ${S[name]}${q && found[name] ? ` · ${S.matches(found[name])}` : ''}`)));
        sections.prepend(bar, elsewhere);
        return;
    }
    if (tab === 'web') {
        const device = el('div');
        sections.replaceChildren(bar, device, accessPanel(data), webSettingsPanel(data, again));
        devicePanel().then(node => device.replaceWith(node)).catch(() => device.remove());
        return;
    }
    if (tab === 'email') {
        sections.replaceChildren(bar, mailPanel(data, again));
        return;
    }
    if (settingsExtraTab(tab, sections, bar, data, again)) return; // src/web/public/settings.js
    const box = el('div');
    sections.replaceChildren(bar, box);
    accessTab(box, data, again);
}

function webSettingsPanel(data, refresh) {
    return el('div', { class: 'section webpanel', id: 'webpanel' },
        el('div', { class: 'section-head' }, el('h3', {}, `🌐 ${T.webPanel}`), data.web?.url ? el('span', { class: 'muted' }, `${T.webAt} `, el('a', { class: 'link', href: data.web.url, target: '_blank', rel: 'noopener' }, data.web.url)) : null),
        settingGroups(data, refresh, WEB_GROUPS, 'zapbot.web.'));
}

/*
 * Settings › 👥 Users and permissions: what /bot manages (+a/-a, +u/-u, +cmd/-cmd, +limit, -lc, -reset), saved in the
 * same settings with the same checks (src/web/access.js). The bot on/off, the denied notice and the flood protection
 * are the settings rows themselves.
 */
const ACCESS_SETTINGS = [
    ['⏯️', 'accBot', ['bot.paused']],
    ['🚫', 'accDenied', ['bot.denied.enabled', 'bot.denied.interval', 'bot.denied.message']],
    ['🌊', 'accFlood', ['bot.flood.maxCommandRepeated', 'bot.flood.intervalCommand']]
];
const ACCESS_KEYS = ['bot.admins', 'bot.users', 'bot.users.cmds', 'bot.users.limits', ...ACCESS_SETTINGS.flatMap(g => g[2])];

async function accessTab(box, data, refreshAll) {
    const A = T.acc;
    fill(box, loadBar(T.loading));
    const response = await api('/api/access');
    if (barCancelled(box)) return;
    if (!response.ok) { box.replaceChildren(el('div', { class: 'empty' }, T.noData)); return; }
    const o = await response.json();
    const redraw = () => accessTab(box, data, refreshAll);
    const run = async (body) => {
        const r = await manage({ section: 'access', ...body });
        if (r.error) { messageBox(r.error); return r; }
        redraw();
        return r;
    };
    const who = (name, id, icon) => el('span', { class: 'acc-who' }, `${icon} `, el('b', {}, name || (id.endsWith('@g.us') ? A.unknownGroup : `+${id}`)),
        name && !id.endsWith('@g.us') ? el('span', { class: 'muted' }, ` · +${id}`) : null);

    // 👑 the admins
    const adminPick = peoplePicker({ single: true }, []);
    const admins = el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `👑 ${A.admins} · ${o.admins.length}`)),
        el('p', { class: 'muted' }, A.adminsHint),
        o.admins.length ? el('div', { class: 'acc-list' }, o.admins.map(a => el('div', { class: 'acc-row' }, who(a.name, a.phone, '👤'), el('span', { class: 'grow' }),
            el('button', { class: 'icon-btn', title: T.remove, onclick: () => confirmBox({ title: A.removeAdmin, text: `${A.removeAdminAsk} ${a.name ?? `+${a.phone}`}`, action: () => run({ op: 'removeAdmin', phone: a.phone }) }) }, '🗑️'))))
            : el('div', { class: 'muted' }, A.noAdmins),
        el('div', { class: 'acc-add' }, adminPick, el('button', { class: 'btn on', onclick: () => {
            const p = adminPick.pickerValue();
            if (!p || p.group) { messageBox(A.pickPerson); return; }
            run({ op: 'addAdmin', target: p.number ?? p.id });
        } }, `+ ${A.addAdmin}`)));

    // 🗣️ the users
    const limitText = (l) => `${l.cmd} ${l.used}/${l.max}${l.period === 'total' ? '' : ` ${A.per[l.period]}`}`;
    const ruleText = (u) => (u.rule.mode === 'all' ? A.ruleAll : `${u.rule.mode === 'only' ? A.ruleOnly : A.ruleExcept}: ${u.rule.commands.join(', ')}`);
    const where = (u) => (u.kind === 'group' ? A.wholeGroup : u.kind === 'personInGroup' ? `${A.onlyIn} 👥 ${u.groupName ?? A.unknownGroup}` : A.anyChat);
    const rows = o.users.map(u => el('tr', {},
        el('td', { 'data-sort': u.name ?? u.item }, who(u.name, u.phone ?? u.group, u.kind === 'group' ? '👥' : '👤')),
        el('td', {}, where(u)),
        el('td', {}, ruleText(u)),
        el('td', {}, u.limits.length ? u.limits.map(l => el('div', { class: l.used >= l.max ? 'warning-text' : '' }, limitText(l))) : el('span', { class: 'muted' }, '—')),
        el('td', { 'data-sort': u.canUse.length }, el('button', { class: 'link-btn', title: u.canUse.join(', '), onclick: () => messageBox(`${A.canUseTitle(u.name ?? u.item)}\n\n${u.canUse.join(', ') || '—'}${u.limits.length ? `\n\n⏱️ ${u.limits.map(limitText).join(' · ')}` : ''}`) }, A.nCommands(u.canUse.length))),
        el('td', { class: 'row-actions' },
            el('button', { class: 'icon-btn', title: T.edit, onclick: () => userDialog(o, u, redraw) }, '✏️'),
            el('button', { class: 'icon-btn', title: T.remove, onclick: () => confirmBox({ title: A.removeUser, text: `${A.removeUserAsk} ${u.name ?? u.item}`, action: () => run({ op: 'removeUser', item: u.item }) }) }, '🗑️'))));
    const everyone = el('label', { class: 'acc-everyone' }, el('input', { type: 'checkbox', class: 'switch', checked: o.everyone,
        // the switch goes back at once: only the "Yes" changes it (the page is drawn again with the new state)
        onchange: (e) => {
            const on = e.target.checked;
            e.target.checked = !on;
            confirmBox({ title: A.everyoneTitle, text: on ? A.everyoneOnAsk : A.everyoneOffAsk, submitLabel: A.yes, cancelLabel: A.no,
                action: () => run({ op: 'everyone', on }) });
        } }), ` ${A.everyone}`);
    const users = el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `🗣️ ${A.users} · ${o.users.length}`),
            el('span', { class: 'toolbar-inline' },
                el('button', { class: 'btn on', disabled: o.everyone, onclick: () => userDialog(o, null, redraw) }, `+ ${A.addUser}`),
                el('button', { class: 'btn', disabled: !o.users.length, onclick: () => confirmBox({ title: A.reset, text: A.resetAsk(o.users.length), submitLabel: `↺ ${A.reset}`, cancelLabel: A.no,
                    action: () => run({ op: 'reset' }) }) }, `↺ ${A.reset}`))),
        el('p', { class: 'muted' }, A.usersHint), everyone,
        o.everyone ? el('div', { class: 'warning-text' }, A.everyoneOn)
            : rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
                el('thead', {}, el('tr', {}, [A.colWho, A.colWhere, A.colRule, A.colLimits, A.colCan].map(h => el('th', {}, h)), el('th', { 'data-nosort': '' }, T.actions))),
                el('tbody', {}, rows)), 'access-users'))
                : el('div', { class: 'empty' }, A.noUsers));

    // 📚 the commands by level (/bot -lc)
    const level = (icon, title, list) => el('details', { class: 'acc-level' }, el('summary', {}, `${icon} ${title} · ${list.length}`), el('div', { class: 'muted acc-cmds' }, list.join(', ') || '—'));
    const levels = el('div', { class: 'section' }, el('div', { class: 'section-head' }, el('h3', {}, `📚 ${A.levels}`)),
        level('🗣️', A.levelUser, o.levels.user), level('🔓', A.levelDelegable, o.levels.delegable), level('👑', A.levelAdmin, o.levels.admin), level('🤖', A.levelOwner, o.levels.owner));

    box.replaceChildren(
        el('div', { class: 'section webpanel' }, el('div', { class: 'section-head' }, el('h3', {}, `🤖 ${A.botTitle}`)), settingGroups(data, refreshAll, ACCESS_SETTINGS, 'bot.')),
        admins, users, ignoredSection(o, run, who), levels);
}

// 🙉 where the bot does not listen (bot.ignore, /bot +i): a group or a person (another bot) in any chat
function ignoredSection(o, run, who) {
    const A = T.acc;
    const pick = peoplePicker({ single: true }, []);
    const list = o.ignored ?? [];
    return el('div', { class: 'section' },
        el('div', { class: 'section-head' }, el('h3', {}, `🙉 ${A.ignored} (/bot +i) · ${list.length}`)),
        el('p', { class: 'muted' }, A.ignoredHint),
        list.length ? el('div', { class: 'acc-list' }, list.map(x => el('div', { class: 'acc-row' },
            who(x.name, x.entry.includes('@') ? x.entry : x.entry, x.kind === 'group' ? '👥' : x.kind === 'chat' ? '💬' : '👤'),
            el('span', { class: 'muted' }, ` · ${A.ignoredKind[x.kind]}${x.until ? ` · ${A.ignoredUntil} ${new Date(x.until).toLocaleString()}` : ''}`), el('span', { class: 'grow' }),
            el('button', { class: 'icon-btn', title: A.unignore, onclick: () => confirmBox({ title: A.unignore, text: `${A.unignoreAsk} ${x.name ?? x.entry}`, submitLabel: T.acc.yes ?? 'Sim', cancelLabel: T.acc.no,
                action: () => run({ op: 'unignore', entry: x.entry }) }) }, '👂'))))
            : el('div', { class: 'muted' }, A.noIgnored),
        el('div', { class: 'acc-add' }, pick, el('button', { class: 'btn on', onclick: () => {
            const p = pick.pickerValue();
            if (!p) { messageBox(A.pickIgnore); return; }
            run({ op: 'ignore', target: p.group ? p.id : (p.number ?? p.id), person: !p.group });
        } }, `+ ${A.addIgnore}`)));
}

// Adding or editing a user: who (a person, a group, or a person only in a group), the rule of commands and the limits
function userDialog(o, user, done) {
    const A = T.acc;
    const error = el('div', { class: 'error' });
    const target = peoplePicker({ single: true }, user ? [{ id: user.kind === 'group' ? user.group : `${user.phone}@c.us`, name: user.name ?? (user.phone ? `+${user.phone}` : user.group), group: user.kind === 'group' }] : []);
    const onlyIn = peoplePicker({ single: true }, user?.kind === 'personInGroup' ? [{ id: user.group, name: user.groupName ?? user.group, group: true }] : []);
    const mode = el('select', {}, [['all', A.ruleAll], ['only', A.ruleOnly], ['except', A.ruleExcept]].map(([v, l]) => el('option', { value: v, selected: (user?.rule.mode ?? 'all') === v }, l)));
    const chosen = new Set(user?.rule.commands ?? []);
    const check = (cmd, delegable) => el('label', { class: `acc-check${delegable ? ' acc-delegable' : ''}`, title: delegable ? A.delegableHint : '' },
        el('input', { type: 'checkbox', checked: chosen.has(cmd), onchange: (e) => { if (e.target.checked) chosen.add(cmd); else chosen.delete(cmd); } }), ` ${cmd}${delegable ? ' 🔓' : ''}`);
    const commandsBox = el('div', { class: 'acc-commands' });
    const drawCommands = () => {
        const m = mode.value;
        commandsBox.hidden = m === 'all';
        commandsBox.replaceChildren(
            el('div', { class: 'muted' }, m === 'only' ? A.onlyHint : A.exceptHint),
            el('div', { class: 'acc-checks' }, o.levels.user.map(c => check(c, false)), m === 'only' ? o.levels.delegable.map(c => check(c, true)) : null));
    };
    mode.addEventListener('change', drawCommands);
    drawCommands();
    // the limits: a row per command (N per period)
    const limitable = [...o.levels.user, ...o.levels.delegable].sort();
    const limits = el('div', { class: 'acc-limits' });
    const limitRow = (l = {}) => {
        const row = el('div', { class: 'acc-limit' },
            el('select', { class: 'acc-limit-cmd' }, limitable.map(c => el('option', { value: c, selected: l.cmd === c }, c))),
            el('input', { type: 'number', min: 1, max: 100000, value: l.max ?? 5, class: 'acc-limit-max' }),
            el('select', { class: 'acc-limit-period' }, o.periods.map(p => el('option', { value: p, selected: (l.period ?? 'day') === p }, A.periods[p]))),
            el('button', { type: 'button', class: 'icon-btn', title: T.remove, onclick: () => row.remove() }, '×'));
        limits.append(row);
    };
    for (const l of user?.limits ?? []) limitRow(l);
    const close = () => dialog.close();
    const dialog = el('dialog', { class: 'modal acc-dialog' }, el('form', { onsubmit: async (event) => {
        event.preventDefault();
        const t = target.pickerValue();
        if (!t) { error.textContent = A.pickWho; return; }
        const group = onlyIn.pickerValue();
        if (group && !group.group) { error.textContent = A.pickGroup; return; }
        const body = {
            op: 'saveUser', previous: user?.item ?? null, target: t.group ? t.id : (t.number ?? t.id), onlyIn: !t.group && group ? group.id : null, mode: mode.value,
            commands: mode.value === 'all' ? [] : [...chosen].filter(c => mode.value === 'only' || o.levels.user.includes(c)),
            limits: [...limits.querySelectorAll('.acc-limit')].map(r => ({ cmd: r.querySelector('.acc-limit-cmd').value, max: Number(r.querySelector('.acc-limit-max').value), period: r.querySelector('.acc-limit-period').value }))
        };
        const r = await manage({ section: 'access', ...body });
        if (r.error) { error.textContent = r.error; return; }
        close();
        done();
    } },
    el('h3', {}, user ? `✏️ ${A.editUser}` : `+ ${A.addUser}`),
    el('div', { class: 'field' }, el('span', {}, A.who), target),
    el('div', { class: 'field' }, el('span', {}, A.onlyInGroup), onlyIn, el('div', { class: 'muted' }, A.onlyInHint)),
    el('label', { class: 'field' }, el('span', {}, A.colRule), mode), commandsBox,
    el('div', { class: 'field' }, el('span', {}, A.colLimits), limits, el('button', { type: 'button', class: 'btn', onclick: () => limitRow() }, `+ ${A.addLimit}`)),
    error,
    el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, T.cancel), el('button', { type: 'submit', class: 'btn on' }, T.save))));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
}

/* the first setup: the single-use link of the log opens this page; the login and the password are chosen here */
// How strong a password is: 0 to 4 (length and the kinds of characters), with its label
function passwordStrength(text) {
    const value = String(text ?? '');
    let score = 0;
    if (value.length >= 12) score++;
    if (value.length >= 16) score++;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
    if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
    return value.length < 12 ? 0 : Math.min(4, score);
}
function strengthMeter(input) {
    const S = T.setup;
    const fill = el('span', { class: 'strength-fill' });
    const label = el('span', { class: 'muted strength-label' }, S.strength[0]);
    const update = () => {
        const score = passwordStrength(input.value);
        fill.style.width = `${score * 25}%`;
        fill.dataset.score = String(score);
        label.textContent = S.strength[score];
    };
    input.addEventListener('input', update);
    update();
    return el('div', { class: 'strength' }, el('span', { class: 'strength-track' }, fill), label);
}

function showSetup(token) {
    const S = T.setup;
    const error = el('div', { class: 'error' });
    const login = el('input', { type: 'text', value: 'admin', autocomplete: 'username', required: true });
    const password = el('input', { type: 'password', autocomplete: 'new-password', required: true, placeholder: S.passwordHint });
    const repeat = el('input', { type: 'password', autocomplete: 'new-password', required: true });
    const show = el('label', { class: 'check' }, el('input', { type: 'checkbox', onchange: (event) => { password.type = repeat.type = event.target.checked ? 'text' : 'password'; } }), S.show);
    const form = el('form', { class: 'setup-card', onsubmit: async (event) => {
        event.preventDefault();
        error.textContent = '';
        if (password.value !== repeat.value) { error.textContent = S.mismatch; return; }
        const response = await fetch('/api/setup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, login: login.value.trim(), password: password.value }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) { error.textContent = data.error === 'link' ? S.linkExpired : (data.error ?? 'error'); return; }
        history.replaceState(null, '', '/');
        state.view = 'home';
        try { localStorage.removeItem('zb_onboarding_hidden'); } catch { /* only a convenience */ }
        setupMailStep();
    } },
    el('div', { class: 'setup-logo' }, el('img', { src: '/logo.png', alt: 'ZapBot' })),
    el('h1', {}, S.title),
    el('p', { class: 'muted' }, S.intro),
    setupSteps(0),
    el('label', { class: 'field' }, el('span', {}, S.login), login),
    el('label', { class: 'field' }, el('span', {}, S.password), password),
    strengthMeter(password),
    el('label', { class: 'field' }, el('span', {}, S.repeat), repeat),
    show, error,
    el('button', { type: 'submit', class: 'btn on setup-go' }, S.create),
    el('p', { class: 'muted setup-note' }, S.note));
    root.replaceChildren(el('div', { class: 'setup' }, form));
    password.focus();
}

const setupSteps = (current) => el('ol', { class: 'setup-steps' }, T.setup.steps.map((step, i) => el('li', { class: i < current ? 'done' : i === current ? 'on' : '' }, step)));
const setupCard = (...children) => root.replaceChildren(el('div', { class: 'setup' }, el('div', { class: 'setup-card' },
    el('div', { class: 'setup-logo' }, el('img', { src: '/logo.png', alt: 'ZapBot' })), ...children)));

// Step 2: the email (SMTP and IMAP), right after the access; saved as zapbot.email.* (skippable: First steps remind it)
async function setupMailStep() {
    const S = T.setupMail;
    const data = await (await api('/api/lists/settings')).json().catch(() => null);
    if (!data) return setupWhatsAppStep();
    const { ids, values } = data.sections[0];
    const value = (key) => values[ids.indexOf(key)]?.value ?? '';
    const forced = (key) => data.web?.overridden?.[key];
    const env = data.web?.mailEnv ?? [];
    const dbWins = value('zapbot.email.overrideEnv') === 'true';
    const status = el('span', { class: 'muted' });
    const fields = {};
    const input = (key, label, attrs = {}) => {
        const meta = values[ids.indexOf(key)] ?? {};
        const lock = forced(key);
        const node = lock ? el('input', { type: 'text', value: `🔧 ${lock.value} · ${lock.env}`, disabled: true })
            : el('input', { type: meta.secret ? 'password' : 'text', value: meta.secret ? '' : value(key), placeholder: meta.secret && value(key) ? '••••••••' : '', ...attrs });
        if (!lock) fields[key] = node;
        return el('label', { class: 'field' }, el('span', {}, label), node);
    };
    const save = async () => {
        for (const [key, node] of Object.entries(fields)) {
            const meta = values[ids.indexOf(key)] ?? {};
            const next = node.type === 'checkbox' ? String(node.checked) : node.value.trim();
            if (meta.secret ? !next : next === String(value(key))) continue;
            const result = await manage({ section: 'setting', op: 'edit', id: key, value: next });
            if (result.error) { status.textContent = `⚠️ ${key}: ${result.error}`; return false; }
        }
        return true;
    };
    const run = async (button, action) => {
        button.disabled = true;
        try { await action(); } finally { button.disabled = false; }
    };
    const qr = el('input', { type: 'checkbox', checked: value('zapbot.email.qr') === 'true' });
    if (!forced('zapbot.email.qr')) fields['zapbot.email.qr'] = qr;
    const presets = el('div', { class: 'mail-presets' }, el('span', { class: 'muted' }, T.mail.presets), Object.keys(MAIL_PRESETS).map(name =>
        el('button', { type: 'button', class: 'btn chip-btn', onclick: () => {
            for (const [key, preset] of Object.entries(MAIL_PRESETS[name])) if (fields[key]) fields[key].value = String(preset);
            (fields['zapbot.email.smtp.user'] ?? fields['zapbot.email.smtp.pass'])?.focus();
        } }, name)));
    const envBox = env.length ? el('div', { class: 'setup-env' },
        el('p', { class: 'muted' }, dbWins ? S.envIgnored : S.envIntro(env.join(', '))),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: dbWins, onchange: async (event) => {
            await manage({ section: 'setting', op: 'edit', id: 'zapbot.email.overrideEnv', value: String(event.target.checked) });
            setupMailStep();
        } }), S.useDatabase)) : null;
    const test = (send) => async (event) => run(event.target, async () => {
        status.textContent = T.mail.testing;
        if (!await save()) return;
        const result = await manage({ section: 'mail', op: 'test', send });
        status.textContent = result.error ? `⚠️ ${result.error}` : (send ? T.mail.sent : T.mail.works);
    });
    setupCard(
        el('h1', {}, `✉️ ${S.title}`), el('p', { class: 'muted' }, S.intro), setupSteps(1), envBox, presets,
        input('zapbot.email.smtp.host', S.host, { placeholder: 'smtp.gmail.com' }),
        el('div', { class: 'setup-row' }, input('zapbot.email.smtp.port', S.port, { inputmode: 'numeric' }), input('zapbot.email.smtp.user', S.user, { autocomplete: 'email' })),
        input('zapbot.email.smtp.pass', S.pass, { autocomplete: 'new-password' }),
        input('zapbot.email.to', S.to, { placeholder: 'voce@exemplo.com' }),
        el('details', { class: 'setup-more' }, el('summary', {}, S.more),
            input('zapbot.email.from', S.from, { placeholder: 'ZapBot <bot@exemplo.com>' }),
            input('zapbot.email.imap.host', S.imap, { placeholder: 'imap.gmail.com' })),
        el('label', { class: 'check' }, qr, S.qr),
        el('div', { class: 'mail-test' }, el('button', { type: 'button', class: 'btn', onclick: test(false) }, T.mail.test), el('button', { type: 'button', class: 'btn', onclick: test(true) }, T.mail.send)),
        status,
        el('button', { type: 'button', class: 'btn on setup-go', onclick: (event) => run(event.target, async () => { status.textContent = S.saving; if (await save()) setupWhatsAppStep(); }) }, S.save),
        el('button', { type: 'button', class: 'btn setup-skip', onclick: () => setupWhatsAppStep() }, S.skip));
}

// Step 3: WhatsApp; already paired, it says so (a bot that paired before the setup); else the QR Code in Health
async function setupWhatsAppStep() {
    const W = T.setupWhatsApp;
    const health = await api('/api/health').then(r => r.json()).catch(() => null);
    const ready = health?.whatsapp?.status === 'ready';
    const done = () => { state.view = ready ? 'home' : 'health'; start(); };
    setupCard(
        el('h1', {}, `📲 ${W.title}`), setupSteps(2),
        el('p', {}, ready ? W.ready : W.pairing),
        el('button', { type: 'button', class: 'btn on setup-go', onclick: done }, ready ? W.next : W.open));
}

// No link in the address: where to get one
function showSetupMissing() {
    const S = T.setup;
    root.replaceChildren(el('div', { class: 'setup' }, el('div', { class: 'setup-card' },
        el('div', { class: 'setup-logo' }, el('img', { src: '/logo.png', alt: 'ZapBot' })),
        el('h1', {}, S.title), el('p', {}, S.missing), el('pre', { class: 'setup-cmd' }, 'docker logs zapbot | grep -A2 "configure the access"'),
        el('p', { class: 'muted' }, S.missingWhatsApp))));
}

/* first steps (Home): what is left after the setup, a button for each */
async function onboardingCard() {
    const O = T.onboarding;
    try { if (localStorage.getItem('zb_onboarding_hidden') === '1') return null; } catch { /* shows it */ }
    const data = await api('/api/onboarding').then(r => r.json()).catch(() => null);
    if (!data) return null;
    let pushOn = false;
    try { pushOn = pushSupported() && Notification.permission === 'granted' && Boolean((await currentPush()).subscription); } catch { /* not on this browser */ }
    const steps = [
        ['login', true, null],
        ['whatsapp', data.steps.whatsapp, () => show('health')],
        ['address', data.steps.address, () => openSettingsAt('webpanel')],
        ['email', data.steps.email, () => openSettingsAt('mailpanel')],
        ['twoFactor', data.steps.twoFactor, () => totpDialog()],
        ['push', pushOn, async () => { const r = await enablePush(['monitor', 'watch', 'price', 'web', 'connection']); messageBox(r.error ?? T.push.enabled); }],
        ['users', data.steps.users, () => openSettingsAt('bot.users')]
    ];
    const done = steps.filter(s => s[1]).length;
    if (done === steps.length) return null;
    const hide = () => { try { localStorage.setItem('zb_onboarding_hidden', '1'); } catch { /* only a convenience */ } card.remove(); };
    const card = el('div', { class: 'onboarding' },
        el('div', { class: 'onboarding-head' }, el('h3', {}, `🚀 ${O.title}`), el('span', { class: 'muted grow' }, O.progress(done, steps.length)),
            el('button', { class: 'icon-btn', title: O.hide, onclick: hide }, '✕')),
        el('div', { class: 'onboarding-track' }, el('span', { style: `width:${done / steps.length * 100}%` })),
        el('ol', { class: 'onboarding-steps' }, steps.map(([key, ok, action]) => el('li', { class: ok ? 'done' : '' },
            el('span', { class: 'onboarding-mark' }, ok ? '✓' : ''),
            el('div', { class: 'grow' }, el('strong', {}, O.steps[key][0]), el('div', { class: 'muted' }, key === 'address' && !ok ? O.addressNow(data.url) : O.steps[key][1])),
            ok || !action ? null : el('button', { class: 'btn', onclick: action }, O.steps[key][2])))));
    return card;
}

// Settings at one panel (or one setting, by its key in the filter)
async function openSettingsAt(target) {
    await show('settings');
    const panel = document.getElementById(target);
    if (panel) { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); panel.classList.add('flash'); return; }
    const filter = document.querySelector('.toolbar-inline input[type=search]');
    if (filter) { filter.value = target; filter.dispatchEvent(new Event('input')); }
}

/* access: the password and the 2FA (Settings) */
function passwordDialog(login) {
    const S = T.setup;
    const A = T.access;
    const error = el('div', { class: 'error' });
    const current = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const name = el('input', { type: 'text', value: login ?? '', autocomplete: 'username' });
    const password = el('input', { type: 'password', autocomplete: 'new-password', required: true, placeholder: S.passwordHint });
    const repeat = el('input', { type: 'password', autocomplete: 'new-password', required: true });
    const close = () => dialog.close();
    const dialog = el('dialog', { class: 'modal' }, el('form', { class: 'access-form', onsubmit: async (event) => {
        event.preventDefault();
        if (password.value !== repeat.value) { error.textContent = S.mismatch; return; }
        const response = await api('/api/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current: current.value, login: name.value.trim(), password: password.value }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) { error.textContent = data.error === 'current password' ? A.wrongCurrent : (data.error ?? 'error'); return; }
        close();
        messageBox(A.changed);
    } },
    el('h3', {}, `🔑 ${A.change}`),
    el('label', { class: 'field' }, el('span', {}, A.current), current),
    el('label', { class: 'field' }, el('span', {}, S.login), name),
    el('label', { class: 'field' }, el('span', {}, A.newPassword), password), strengthMeter(password),
    el('label', { class: 'field' }, el('span', {}, S.repeat), repeat),
    el('p', { class: 'muted' }, A.changeNote), error,
    el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, T.cancel), el('button', { type: 'submit', class: 'btn on' }, A.change))));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    current.focus();
}

// The 2FA from the page: the QR Code of a new secret, and the code of the app to turn it on
async function totpDialog() {
    const A = T.access;
    const response = await api('/api/totp/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { messageBox(data.error ?? 'error'); return; }
    const code = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '\\d{6}', required: true, placeholder: '123456' });
    const error = el('div', { class: 'error' });
    const current = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const close = () => dialog.close();
    const dialog = el('dialog', { class: 'modal' }, el('form', { onsubmit: async (event) => {
        event.preventDefault();
        const r = await api('/api/totp/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code.value.trim(), current: current.value }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { error.textContent = d.error === 'code' ? A.wrongCode : d.error === 'current password' ? A.wrongCurrent : (d.error ?? 'error'); return; }
        close();
        messageBox(A.totpOn);
        if (state.view === 'settings' || state.view === 'home') show(state.view);
    } },
    el('h3', {}, `🔒 ${A.totpTitle}`),
    el('ol', {}, A.totpSteps.map(s => el('li', {}, s))),
    el('img', { class: 'totp-qr', src: data.qr, alt: 'QR' }),
    el('div', { class: 'muted' }, A.totpSecret, ' ', el('code', {}, data.secret)),
    el('label', { class: 'field' }, el('span', {}, A.totpCode), code),
    el('label', { class: 'field' }, el('span', {}, A.current), current), error,
    el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, T.cancel), el('button', { type: 'submit', class: 'btn on' }, A.totpConfirm))));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    code.focus();
}

function accessPanel(data) {
    const A = T.access;
    const web = data.web ?? {};
    return el('div', { class: 'section webpanel', id: 'accesspanel' },
        el('div', { class: 'section-head' }, el('h3', {}, `🔑 ${A.title}`)),
        el('div', { class: 'access-rows' },
            el('div', { class: 'access-row' }, el('div', { class: 'grow' }, el('strong', {}, A.password), el('div', { class: 'muted' }, A.passwordNow(web.login))),
                el('button', { class: 'btn', onclick: () => passwordDialog(web.login) }, A.change)),
            el('div', { class: 'access-row' }, el('div', { class: 'grow' }, el('strong', {}, A.totpTitle), el('div', { class: 'muted' }, web.totp ? A.totpIsOn : A.totpIsOff)),
                web.totp ? el('span', { class: 'muted' }, '✅') : el('button', { class: 'btn on', onclick: totpDialog }, A.totpTurnOn))));
}

/* the email (Settings): SMTP and IMAP saved in the database (/set zapbot.email.*); config/default.env wins (🔧) */
const MAIL_PRESETS = {
    Gmail: { 'zapbot.email.smtp.host': 'smtp.gmail.com', 'zapbot.email.smtp.port': 465, 'zapbot.email.imap.host': 'imap.gmail.com' },
    Yahoo: { 'zapbot.email.smtp.host': 'smtp.mail.yahoo.com', 'zapbot.email.smtp.port': 465, 'zapbot.email.imap.host': 'imap.mail.yahoo.com' },
    iCloud: { 'zapbot.email.smtp.host': 'smtp.mail.me.com', 'zapbot.email.smtp.port': 587, 'zapbot.email.imap.host': 'imap.mail.me.com' },
    Zoho: { 'zapbot.email.smtp.host': 'smtp.zoho.com', 'zapbot.email.smtp.port': 465, 'zapbot.email.imap.host': 'imap.zoho.com' }
};
const MAIL_GROUPS = [
    ['📤', 'mailSmtp', ['zapbot.email.smtp.host', 'zapbot.email.smtp.port', 'zapbot.email.smtp.user', 'zapbot.email.smtp.pass']],
    ['✉️', 'mailWho', ['zapbot.email.from', 'zapbot.email.to', 'zapbot.email.antiphishing', 'zapbot.email.imap.host']],
    ['📲', 'mailUse', ['zapbot.email.qr', 'zapbot.email.qrReminders', 'zapbot.email.qrReplyControl', 'zapbot.email.qrPaused', 'zapbot.email.qrPausedReminder', 'zapbot.email.qrFallbackTerminal', 'zapbot.email.alerts']]
];
// The QRCODE_EMAIL_* of config/default.env win over this page, unless zapbot.email.overrideEnv says the opposite: the switch
function mailEnvSwitch(data, refresh) {
    const env = data.web?.mailEnv ?? [];
    if (!env.length) return null;
    const E = T.mailEnv;
    const ids = data.sections[0].ids;
    const on = data.sections[0].values[ids.indexOf('zapbot.email.overrideEnv')]?.value === 'true';
    return el('div', { class: 'setup-env' },
        el('p', { class: 'muted' }, on ? E.ignored : E.intro(env.join(', '))),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', class: 'switch', checked: on, onchange: async (event) => {
            await manage({ section: 'setting', op: 'edit', id: 'zapbot.email.overrideEnv', value: String(event.target.checked) });
            refresh();
        } }), E.toggle));
}
function mailPanel(data, refresh) {
    const M = T.mail;
    const status = el('span', { class: 'muted' });
    const test = async (send) => {
        status.textContent = M.testing;
        const result = await manage({ section: 'mail', op: 'test', send });
        status.textContent = result.error ? `⚠️ ${result.error}` : (send ? M.sent : M.works);
    };
    const preset = async (name) => {
        for (const [key, value] of Object.entries(MAIL_PRESETS[name])) {
            if (data.web?.overridden?.[key]) continue;
            await manage({ section: 'setting', op: 'edit', id: key, value: String(value) });
        }
        refresh();
    };
    return el('div', { class: 'section webpanel', id: 'mailpanel' },
        el('div', { class: 'section-head' }, el('h3', {}, `✉️ ${M.title}`)),
        el('p', { class: 'muted' }, M.intro),
        mailEnvSwitch(data, refresh),
        el('div', { class: 'mail-presets' }, el('span', { class: 'muted' }, M.presets), Object.keys(MAIL_PRESETS).map(name => el('button', { class: 'btn chip-btn', onclick: () => preset(name) }, name))),
        settingGroups(data, refresh, MAIL_GROUPS, 'zapbot.email.'),
        el('div', { class: 'mail-test' }, el('button', { class: 'btn', onclick: () => test(false) }, M.test), el('button', { class: 'btn', onclick: () => test(true) }, M.send), status),
        el('p', { class: 'muted' }, M.envNote));
}

/* the read-only lists: alerts, shortcuts, schedule, stats and settings */
/*
 * Syntax highlight of a command line (/sticker -tts "oi" | /gpt), for anywhere a command is shown: the command (known,
 * a shortcut, or ❌ unknown), its options (checked against the command: ❌ one it does not have), quoted texts,
 * /regex/, #tags, $VARIABLES, numbers, | and {/command} of a text. A quote or a { left open is marked as an error.
 * The vocabulary comes from /api/syntax once (src/web/syntax.js); until it arrives, nothing is marked as wrong.
 */
let syntaxVocab = null;
let syntaxLoading = null;
function loadSyntax() {
    syntaxLoading ??= api('/api/syntax').then(r => r.json()).then(v => { syntaxVocab = v; return v; }).catch(() => { syntaxLoading = null; return null; });
    return syntaxLoading;
}
// A quote opens a string only at the start of a word: inside one (Devil's) it is a letter
const HL_TOKEN = /("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|\{|\}|\||\s+|[^\s"'{}|][^\s{}|]*)/g;
function cmdHighlight(text, vocab = syntaxVocab) {
    const H = T.hl;
    const box = el('code', { class: 'hl' });
    const tokens = String(text ?? '').match(HL_TOKEN) ?? [];
    let expectCommand = true;
    let current = null;
    let depth = 0;
    const span = (cls, value, title = '') => box.append(el('span', { class: cls, title }, value));
    for (const tok of tokens) {
        if (/^\s+$/.test(tok)) { box.append(tok); if (tok.includes('\n')) expectCommand = true; continue; }
        if (tok === '|') { span('hl-pipe', tok); expectCommand = true; current = null; continue; }
        if (tok === '{') { depth++; span('hl-brace', tok); expectCommand = true; continue; }
        if (tok === '}') { if (depth) { depth--; span('hl-brace', tok); } else span('hl-bad', tok, H.unopened); current = null; continue; }
        if (tok[0] === '"' || tok[0] === "'") {
            const closed = tok.length > 1 && tok.endsWith(tok[0]) && !tok.endsWith(`\\${tok[0]}`);
            span(closed ? 'hl-str' : 'hl-bad', tok, closed ? '' : H.unclosedQuote);
            expectCommand = false;
            continue;
        }
        if (expectCommand && /^\/[\w.:-]+$/i.test(tok)) {
            expectCommand = false;
            const name = tok.toLowerCase();
            const canonical = vocab ? (vocab.commands[name] ? name : vocab.aliases[name]) : name;
            current = vocab && canonical ? vocab.commands[canonical] : null;
            if (!vocab) span('hl-cmd', tok);
            else if (!current) span('hl-bad', tok, H.unknownCommand);
            else span(current.shortcut ? 'hl-cmd hl-shortcut' : current.disabled ? 'hl-cmd hl-off' : 'hl-cmd', tok,
                current.shortcut ? H.shortcut : current.disabled ? H.disabled : (canonical !== name ? `= ${canonical}` : ''));
            continue;
        }
        expectCommand = false;
        if (/^--?[a-z][\w-]*$/i.test(tok)) {
            const name = tok.replace(/^--?/, '').toLowerCase();
            const known = !current || current.anyOption || current.opts.includes(name);
            span(known ? 'hl-opt' : 'hl-bad', tok, known ? '' : H.unknownOption);
            continue;
        }
        if (/^\/.+\/[a-z]*$/i.test(tok) && tok.length > 2) { span('hl-re', tok); continue; }
        if (/^[-+]?\d[\d.,:/]*[a-z%]*$/i.test(tok)) { span('hl-num', tok); continue; }
        if (/^#[\w-]+$/.test(tok)) { span('hl-tag', tok); continue; }
        if (/^\$[A-Z_]+$/.test(tok)) { span('hl-var', tok); continue; }
        box.append(tok);
    }
    if (depth) box.append(el('span', { class: 'hl-bad', title: H.unclosedBrace }, ' {…'));
    return box;
}

function cellNode(cell, row = {}) {
    if (cell && typeof cell === 'object' && cell.code) return cmdHighlight(cell.text);
    if (cell && typeof cell === 'object' && 'bell' in cell) {
        const title = cell.play ? (cell.bell ? T.runOn : T.runOff) : (cell.bell ? T.noticeOff : T.noticeOn);
        return el('button', { class: 'bell', title, onclick: row.toggle }, cell.icon ?? (cell.bell ? '🔔' : '🔕'));
    }
    if (cell && typeof cell === 'object' && 'flags' in cell) {
        return el('span', { class: 'flagcell' }, cell.flags.map(flag => el('button', {
            class: `bell${flag.on ? '' : ' flag-off'}`, title: T.flag[flag.name][flag.on ? 0 : 1], onclick: () => row.toggle?.({ flag: flag.name })
        }, flag.on ? flag.icons[0] : flag.icons[1])));
    }
    if (cell && typeof cell === 'object' && 'ladder' in cell) return ladderNode(cell.ladder);
    if (cell && typeof cell === 'object' && 'bar' in cell) {
        return el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(cell.bar * 100)}%` }), el('span', { class: 'num' }, cell.text));
    }
    if (cell && typeof cell === 'object' && 'date' in cell) return document.createTextNode(fmtFull(cell.date));
    if (cell && typeof cell === 'object' && 'link' in cell) return el('a', { href: '#', class: 'link', title: T.openInHistory, onclick: (event) => { event.preventDefault(); jumpToMessage(cell.link); } }, cell.text);
    if (cell && typeof cell === 'object' && 'title' in cell) return el('span', { class: 'hint', title: cell.title }, cell.text === 'presence' ? T.presenceSource : cell.text);
    return document.createTextNode(cell == null ? '' : String(cell));
}

// The rule of a price alert: "<" and its steps, and, in a ladder, a track from the first to the last step with a
// mark on each one (✅ when fired) and the price of the last check
function ladderNode(l) {
    const P = T.ptest;
    const chips = l.steps.map(s => el('span', { class: `chip${s.fired ? ' step-fired' : ''}`, title: s.fired ? P.fired : '' }, s.fired ? `✅ ${s.text}` : s.text));
    const head = el('span', { class: 'ladder-steps' }, el('b', {}, l.op), chips, l.rearm ? el('span', { class: 'muted', title: 'rearm' }, `🔁 ${l.rearm}%`) : null);
    if (l.steps.length < 2 || l.price == null) return head;
    const values = l.steps.map(s => s.value);
    const [min, max] = [Math.min(...values, l.price), Math.max(...values, l.price)];
    const at = (v) => (max === min ? 50 : ((v - min) / (max - min)) * 100);
    return el('span', { class: 'ladder' }, head,
        el('span', { class: 'ladder-track', title: `${P.last}: ${l.priceText}` },
            l.steps.map(s => el('span', { class: `ladder-tick${s.fired ? ' fired' : ''}`, style: `left:${at(s.value)}%` })),
            el('span', { class: 'ladder-price', style: `left:${at(l.price)}%` })),
        el('span', { class: 'muted ladder-now' }, `${P.now}: ${l.priceText}`));
}

// A short cell (a number, a date, a symbol) is never broken into pieces; a long text wraps
const isShort = (cell) => (cell && typeof cell === 'object' ? ('date' in cell || 'bar' in cell) : String(cell ?? '').length <= 28);

// What a cell sorts by: a date by its time, a bar by its value, a bell by on/off; the rest by its text
function sortValue(cell) {
    if (cell && typeof cell === 'object') {
        if ('date' in cell) return cell.date ?? '';
        if ('bar' in cell) return cell.bar;
        if ('bell' in cell) return cell.bell ? 1 : 0;
        return cell.text ?? '';
    }
    return cell ?? '';
}

/*
 * Any table with a header: a click on a column sorts by it, again the other way, a third time back to the order it came
 * in. ▲/▼ mark it; each table (key) remembers its order in this browser. A cell sorts by its data-sort (a date's time)
 * or its text; numbers as numbers; the empty and the "—" always last. A header without text (the actions) does not sort.
 */
const SORT_STORE = 'zb_sort';
const readSorts = () => { try { return JSON.parse(localStorage.getItem(SORT_STORE) || '{}'); } catch { return {}; } };
function cellSortKey(td) {
    const raw = (td?.dataset.sort ?? td?.textContent ?? '').trim();
    if (!raw || raw === '—') return null;
    const n = /^-?[\d.,]+%?$/.test(raw) ? Number((raw.includes(',') && raw.includes('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.')).replace('%', '')) : NaN;
    return Number.isFinite(n) ? n : raw.toLowerCase();
}
function compareCells(a, b) {
    const x = cellSortKey(a), y = cellSortKey(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    return String(x).localeCompare(String(y), locale, { numeric: true, sensitivity: 'base' });
}
function sortableTable(table, key) {
    const head = table.tHead?.rows[0];
    const body = table.tBodies[0];
    if (!head || !body) return table;
    const original = [...body.rows];
    const ths = [...head.cells];
    let current = null;
    const apply = (col, dir) => {
        current = dir ? { col, dir } : null;
        // the rows added after (a "load more"): in the original order, after the others
        for (const row of body.rows) if (!original.includes(row)) original.push(row);
        ths.forEach((th, i) => {
            th.classList.toggle('sorted-asc', i === col && dir === 1);
            th.classList.toggle('sorted-desc', i === col && dir === -1);
            if (th.classList.contains('sortable')) th.setAttribute('aria-sort', i === col && dir ? (dir === 1 ? 'ascending' : 'descending') : 'none');
        });
        // empty cells stay last both ways
        const rows = dir ? [...original].sort((a, b) => {
            const x = cellSortKey(a.cells[col]), y = cellSortKey(b.cells[col]);
            if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
            return compareCells(a.cells[col], b.cells[col]) * dir;
        }) : original;
        body.append(...rows);
    };
    ths.forEach((th, i) => {
        if (!th.textContent.trim() || 'nosort' in th.dataset) return;
        th.classList.add('sortable');
        th.tabIndex = 0;
        th.title = T.sortHint;
        const click = () => {
            const all = readSorts();
            const now = all[key];
            const dir = now?.col === i ? (now.dir === 1 ? -1 : 0) : 1;
            if (dir) all[key] = { col: i, dir }; else delete all[key];
            try { localStorage.setItem(SORT_STORE, JSON.stringify(all)); } catch { /* private mode: only this time */ }
            apply(i, dir);
        };
        th.addEventListener('click', click);
        th.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); click(); } });
    });
    const saved = readSorts()[key];
    if (saved && ths[saved.col]?.classList.contains('sortable')) apply(saved.col, saved.dir);
    table.resort = () => { if (current) apply(current.col, current.dir); else for (const row of body.rows) if (!original.includes(row)) original.push(row); };
    return table;
}

const cellText = (cell) => (cell && typeof cell === 'object' ? (cell.text ?? '') : String(cell ?? '')).toLowerCase();

/*
 * A contact picker: it searches the address book (and the groups) while you type and keeps the picked ones as chips.
 * field.single: only one. The value (pickerValue) is [{ id, name, group } | { email }], or the one (null: none).
 */
/*
 * A setting that is a list of phones (flows.direct) as people: the contact picker (a name of the address book or a phone
 * typed; no groups) and Save. The phones saved show with their name in the address book.
 */
function phonesPicker(value, save) {
    const phones = String(value ?? '').split(/[\s,]+/).map(p => p.replace(/\D/g, '')).filter(Boolean);
    const box = el('div', { class: 'phones-picker' });
    const draw = (names = {}) => {
        const picker = peoplePicker({ noGroups: true }, phones.map(p => ({ id: `${p}@c.us`, name: names[p] ? `${names[p]} (+${p})` : `+${p}`, number: p })));
        const store = el('button', { type: 'button', class: 'btn', onclick: () => save(picker.pickerValue().map(p => p.number ?? String(p.id ?? '').split('@')[0]).filter(Boolean).join(', ')) }, `💾 ${T.save}`);
        fill(box, picker, store);
    };
    draw();
    if (phones.length) api(`/api/contacts/names?phones=${phones.join(',')}`).then(r => r.json()).then(r => draw(r.names ?? {})).catch(() => {});
    return box;
}

function peoplePicker(field, initial) {
    let chosen = Array.isArray(initial) ? [...initial] : [];
    const chips = el('div', { class: 'chips' });
    const results = el('div', { class: 'results' });
    const label = (p) => p.email ?? p.name ?? p.id;
    const draw = () => chips.replaceChildren(...chosen.map((p, i) => el('span', { class: 'chip', title: p.id ?? p.email }, `${p.email ? '✉️' : p.group ? '👥' : '👤'} ${label(p)}`,
        el('button', { type: 'button', class: 'chip-x', onclick: () => { chosen.splice(i, 1); draw(); } }, '×'))));
    const pick = (p) => {
        if (field.single) chosen = [p];
        else if (!chosen.some(c => (c.id && c.id === p.id) || (c.email && c.email === p.email))) chosen.push(p);
        input.value = '';
        results.replaceChildren();
        draw();
    };
    const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
    let found = [];
    const search = debounce(async () => {
        const q = input.value.trim();
        results.replaceChildren();
        found = [];
        if (q.length < 2) return;
        if (!field.single && EMAIL.test(q)) found.push({ email: q });
        try {
            found.push(...(await (await api(`/api/contacts?q=${encodeURIComponent(q)}`)).json()).people.filter(p => !field.noGroups || !p.group));
        } catch { /* the list stays with what it has */ }
        if (input.value.trim() !== q) return;
        results.replaceChildren(...(found.length ? found.map(p => el('button', { type: 'button', class: 'result', onclick: () => pick(p) },
            p.email ? T.useEmail(p.email) : `${p.group ? '👥' : '👤'} ${p.name}`, p.number ? el('span', { class: 'muted' }, ` +${p.number}`) : null))
            : [el('div', { class: 'muted' }, T.noMatches)]));
    }, 300);
    const input = el('input', { type: 'text', placeholder: field.single || field.noGroups ? T.pickContact : T.searchContact, autocomplete: 'off',
        oninput: search,
        onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); if (found[0]) pick(found[0]); } } });
    // (a list of people the bot leaves alone, flows.direct: neither you nor "empty is your private chat")
    const me = field.single || field.noGroups ? null : el('button', { type: 'button', class: 'btn', onclick: async () => {
        try {
            const [self] = (await (await api('/api/contacts?q=eu')).json()).people;
            if (self) pick(self);
        } catch { /* not connected yet */ }
    } }, `👤 ${T.meBtn}`);
    const node = el('div', { class: 'people' }, chips, me, input, results, field.single || field.noGroups ? null : el('div', { class: 'muted' }, T.privateChat));
    draw();
    node.pickerValue = () => (field.single ? (chosen[0] ?? null) : chosen);
    return node;
}

/* a table in a window (the history of a /watch rule or of a monitored contact) */
async function openHistory(kind, id) {
    const path = `/api/history/${kind}?${kind === 'watch' ? 'rule' : 'id'}=${encodeURIComponent(id)}`;
    let data;
    try {
        data = await apiProgress(path, T.loadingHistory);
    } catch (err) {
        messageBox(String(err.message ?? err));
        return;
    }
    const close = () => overlay.remove();
    const body = data.rows.length
        ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {}, el('thead', {}, el('tr', {}, data.columns.map(c => el('th', {}, T.col[c] ?? c)), kind === 'monitor' ? el('th', {}) : null)),
            el('tbody', {}, data.rows.map((row, i) => el('tr', {}, row.map(cell => el('td', { class: isShort(cell) ? 'nowrap' : '', 'data-sort': sortValue(cell) }, cellNode(cell))),
                kind === 'monitor' ? el('td', { class: 'row-actions' }, el('button', { class: 'icon-btn', title: T.removeReading, onclick: async () => {
                    const result = await manage({ section: 'monitorReading', op: 'delete', id: data.ids[i] });
                    if (result.error) { messageBox(result.error); return; }
                    close();
                    openHistory(kind, id);
                } }, '🗑️')) : null)))), `history:${kind}`))
        : el('div', { class: 'empty' }, T.noHistory);
    const overlay = el('div', { class: 'overlay', onclick: (event) => { if (event.target === overlay) close(); } },
        el('div', { class: 'modal wide' }, el('h3', {}, `📜 ${T.historyOf(data.title, data.total)}`), body,
            el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, T.cancel))));
    document.body.append(overlay);
}

/* a form in a window, from the field definitions of the section */
function openForm({ title, fields, values = {}, onSubmit, submitLabel = null, cancelLabel = null, noCancel = false, addOn = null }) {
    const inputs = fields.map((field) => {
        const value = values[field.name] ?? '';
        let input;
        if (field.type === 'textarea') {
            // it grows with the text (up to the max-height of the CSS), so a long message is seen whole
            input = el('textarea', { rows: '6', placeholder: field.placeholder ?? '' }, String(value));
            const grow = (area) => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
            input.addEventListener('input', () => grow(input));
            requestAnimationFrame(() => grow(input));
        }
        else if (field.type === 'select') input = el('select', {}, field.options.map(([v, label]) => el('option', { value: v, selected: String(value) === String(v) }, label)));
        else if (field.type === 'checkbox') input = el('input', { type: 'checkbox', checked: Boolean(value) });
        else if (field.type === 'people') input = peoplePicker(field, value);
        else if (field.type === 'note') input = el('p', { class: field.warn ? 'warning' : 'muted' }, field.text);
        else if (field.type === 'datetime') input = el('input', { type: 'datetime-local', value: msToInput(Number(value) || (field.optional ? 0 : Date.now() + 3600_000)) });
        else input = el('input', { type: 'text', value: String(value), placeholder: field.placeholder ?? '' });
        return [field, input];
    });
    const error = el('div', { class: 'error' });
    // Something under the fields that reads them (the tries of the shortcut and /watch forms)
    const extra = addOn ? addOn(Object.fromEntries(inputs.map(([field, input]) => [field.name, input])), values) : null;
    // While the save runs: the form darkened under a progress bar, nothing clickable (a second click would send it
    // again: "already exists"), and it does not close until the answer comes
    let busy = null;
    const close = () => { if (!busy) overlay.remove(); };
    const form = el('form', { class: `modal${extra ? ' wide' : ''}`, onsubmit: async (event) => {
        event.preventDefault();
        if (busy) return;
        const body = {};
        for (const [field, input] of inputs) {
            if (field.type === 'note') continue;
            body[field.name] = field.type === 'checkbox' ? input.checked : field.type === 'datetime' ? inputToMs(input.value) : field.type === 'people' ? input.pickerValue() : input.value;
        }
        error.textContent = '';
        // ✕: the form free again (the answer, when it comes, is let go)
        const mine = el('div', { class: 'modal-busy' }, loadBar(T.working, () => {
            mine.remove();
            busy = null;
            form.classList.remove('is-busy');
        }));
        busy = mine;
        form.append(mine);
        form.classList.add('is-busy');
        let result;
        try {
            result = await onSubmit(body);
        } catch (err) {
            result = { error: String(err?.message ?? err) };
        }
        if (busy !== mine) return;
        mine.remove();
        busy = null;
        form.classList.remove('is-busy');
        if (result?.error) { error.textContent = result.error; return; }
        close();
    } },
    el('h3', {}, title),
    inputs.map(([field, input]) => field.type === 'note' ? input : el(field.type === 'people' ? 'div' : 'label', { class: field.type === 'checkbox' ? 'check' : 'field' }, el('span', {}, T.col[field.label] ?? field.label), input)),
    extra,
    error,
    el('div', { class: 'modal-actions' }, noCancel ? null : el('button', { type: 'button', class: 'btn', onclick: close }, cancelLabel ?? T.cancel), el('button', { type: 'submit', class: 'btn on' }, submitLabel ?? T.save)));
    const overlay = el('div', { class: 'overlay', onclick: (event) => { if (event.target === overlay) close(); } }, form);
    document.body.append(overlay);
    (form.querySelector('input:not([type=checkbox]), textarea') ?? form).focus();
}

/*
 * While a slow action of a button runs (it reads a blockchain, an API): the page darkened under a progress bar, nothing
 * clickable, so a second click does not run it again. Gives back what the action gives. (Used by crypto.js.)
 */
async function busyWhile(label, action) {
    // ✕: the page free at once; the action goes on on the server, and what it gives is let go (nothing after it runs)
    let cancelled = false;
    const overlay = el('div', { class: 'overlay busy-overlay' }, el('div', { class: 'modal busy-modal' }, loadBar(label ?? T.working, () => { cancelled = true; overlay.remove(); })));
    document.body.append(overlay);
    try {
        const result = await action();
        return cancelled ? new Promise(() => {}) : result;
    } finally {
        overlay.remove();
    }
}

// The page's own popups, never the browser's confirm() and alert(): a question whose action runs on the confirm (its
// error shows in the window), and a notice with only OK
function confirmBox({ title, text, submitLabel = `🗑️ ${T.remove}`, cancelLabel = null, action }) {
    openForm({ title, fields: [{ type: 'note', name: 'info', text }], submitLabel, cancelLabel, onSubmit: action });
}
function messageBox(text, title = T.notice) {
    openForm({ title, fields: [{ type: 'note', name: 'info', text }], submitLabel: 'OK', noCancel: true, onSubmit: async () => null });
}

async function manage(body) {
    const response = await api('/api/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    return response.ok ? data : { error: data.error ?? 'error' };
}

async function showList(content, view, days = 30) {
    const path = `/api/lists/${view}`;
    // the commands of the shortcuts are highlighted: the vocabulary first, so a wrong one shows as wrong
    const [data] = await Promise.all([api(path).then(r => r.json()), view === 'aliases' ? loadSyntax() : null]);
    const filter = el('input', { type: 'search', placeholder: T.filter });
    const sections = el('div', { class: 'sections' });

    const draw = () => {
        const q = filter.value.trim().toLowerCase();
        sections.replaceChildren(...data.sections.map(section => {
            const rest = (i) => view !== 'settings' || settingsTabOf(String(section.ids[i])) === 'general'; // the others are in their tabs
            const indexes = section.rows.map((row, i) => i).filter(i => rest(i) && (!q || section.rows[i].some(cell => cellText(cell).includes(q))));
            const m = section.manage;
            const refresh = () => showList(content, view, days);
            const run = async (body) => { const result = await manage({ section: m.kind, ...body }); if (!result.error) refresh(); return result; };
            const buttons = (i) => el('td', { class: 'row-actions' },
                m.history ? el('button', { class: 'icon-btn', title: T.historyBtn, onclick: () => openHistory(m.history, section.ids[i]) }, '📜') : null,
                m.kind === 'price' ? el('button', { class: 'icon-btn', title: T.ptest.try, onclick: () => openPriceTest(section.values[i], section.values[i].rule) }, '🧪') : null,
                m.canTry ? el('button', { class: 'icon-btn', title: T.sched.run, onclick: () => openScheduleTest({ id: section.ids[i] }, section.values[i].text) }, '🧪') : null,
                m.canEdit && !section.values[i].protected ? el('button', { class: 'icon-btn', title: T.edit, onclick: () => openForm({
                    title: `${T.edit} · ${section.ids[i]}`, fields: (m.editFields ? m.fields.filter(f => m.editFields.includes(f.name)) : m.fields).filter(f => !f.addOnly), values: section.values[i], addOn: FORM_TRIES[m.kind],
                    onSubmit: (body) => run({ op: 'edit', ...(m.idField ? { [m.idField]: section.ids[i] } : { id: section.ids[i] }), ...body })
                }) }, '✏️') : null,
                // A copy: the add form, filled with this row (change what differs and save)
                m.canAdd && m.canEdit && !section.values[i].protected ? el('button', { class: 'icon-btn', title: T.duplicate, onclick: () => openForm({
                    title: `${T.duplicate} · ${section.ids[i]}`, fields: m.fields, values: section.values[i], addOn: FORM_TRIES[m.kind], submitLabel: `⧉ ${T.duplicate}`,
                    onSubmit: (body) => run({ op: 'add', ...body })
                }) }, '⧉') : null,
                m.canDelete && !section.values[i].protected ? el('button', { class: 'icon-btn', title: m.deleteLabel ? T.reset : T.remove, onclick: async () => {
                    confirmBox({
                        title: m.deleteLabel ? T.reset : T.remove,
                        text: `${m.deleteLabel ? T.confirmReset : T.confirmDelete} ${section.rows[i].map(cell => (cell && typeof cell === 'object' ? cell.text ?? '' : String(cell ?? ''))).filter(Boolean).slice(0, 3).join(' · ')}`,
                        submitLabel: m.deleteLabel ? `↺ ${T.reset}` : `🗑️ ${T.remove}`,
                        action: () => run({ op: 'delete', id: section.ids[i] })
                    });
                } }, m.deleteLabel ? '↺' : '🗑️') : (section.values[i].protected ? el('span', { class: 'muted', title: T.protectedSetting }, '🔒') : null));
            const hasActions = m.canEdit || m.canDelete || m.history;
            const table = indexes.length
                ? sortableTable(el('table', {}, el('thead', {}, el('tr', {}, section.columns.map(c => el('th', {}, T.col[c] ?? c)), hasActions ? el('th', { 'data-nosort': '' }, T.actions) : null)),
                    el('tbody', {}, indexes.map((i) => {
                        // The same "off" look for every row that can be paused/muted (the one cell with a bell/play state)
                        const stateCell = section.rows[i].find(cell => cell && typeof cell === 'object' && 'bell' in cell);
                        return el('tr', { class: stateCell && !stateCell.bell ? 'row-off' : '' }, section.rows[i].map(cell => el('td', { class: isShort(cell) ? 'nowrap' : '', 'data-sort': sortValue(cell) }, cellNode(cell, { toggle: (extra = {}) => busyWhile(null, () => run({ op: 'toggle', id: section.ids[i], ...extra })) }))), hasActions ? buttons(i) : null);
                    }))), `${view}:${section.title}`)
                : el('div', { class: 'empty' }, T.empty);
            const add = m.canAdd ? el('button', { class: 'btn on', onclick: () => openForm({ title: `${T.add} · ${T.sec[section.title] ?? section.title}`, fields: m.fields, values: {}, addOn: FORM_TRIES[m.kind], onSubmit: (body) => run({ op: 'add', ...body }) }) }, `＋ ${T.add}`) : null;
            const merge = m.merge && section.rows.length > 1 ? el('button', { class: 'btn', onclick: () => mergePriceAlerts(refresh) }, `🧩 ${T.ptest.merge}`) : null;
            return el('div', { class: 'section' }, el('div', { class: 'section-head' }, el('h3', {}, `${view === 'settings' ? T.restSettings : (T.sec[section.title] ?? section.title)} · ${T.rows(indexes.length)}`), el('span', { class: 'toolbar-inline' }, merge, add)), el('div', { class: 'tablewrap' }, table));
        }));
        if (view === 'settings') settingsTabs(sections, data, q, () => showList(content, view, days));
    };
    filter.addEventListener('input', debounce(draw, 150));
    draw();

    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, T[view]), el('div', { class: 'toolbar-inline' }, filter, el('span', { class: 'muted' }, T.updatedAt(fmtTime(Date.now()))), el('button', { class: 'btn', onclick: () => show(view) }, `↻ ${T.refresh}`))),
        view === 'settings' ? el('p', { class: 'muted' }, T.readOnly) : null,
        T.pageHint[view] ? el('p', { class: 'muted' }, T.pageHint[view]) : null,
        sections));
}

/* notes */
async function showNotes(content) {
    const { tags } = await (await api('/api/notes/tags')).json();
    const list = el('div', { class: 'chats' });
    const total = tags.reduce((n, x) => n + x.total, 0);
    const item = (id, icon, name, count, description) => el('button', { class: `chat${state.notesTag === id ? ' active' : ''}`, onclick: () => { state.notesTag = id; showNotes(content); } },
        el('div', { class: 'avatar tag' }, icon),
        el('div', { class: 'info' }, el('div', { class: 'row' }, el('span', { class: 'name' }, name), el('span', { class: 'when' }, count)), description ? el('div', { class: 'last' }, description) : null));
    list.append(item('', '📚', T.allNotes, total, ''));
    for (const x of tags) list.append(item(x.id, x.protected ? (x.unlocked ? '🔓' : '🔒') : '🏷️', x.tag ? `#${x.tag}` : T.noTag, x.total, x.description));

    const side = el('div', { class: 'side' },
        el('div', { class: 'side-head' }, el('span', { class: 'title' }, T.notesTitle), el('span', { class: 'toolbar-inline' }, el('button', { class: 'btn on', title: T.newTag, onclick: () => openForm({
            title: T.newTag, fields: [{ name: 'tag', label: 'tag', type: 'text', placeholder: T.phTag, required: true }, { name: 'description', label: 'description', type: 'text', placeholder: T.phTagDesc, required: true }], values: {},
            onSubmit: async (body) => { const result = await manage({ section: 'tag', op: 'add', ...body }); if (!result.error) { state.notesTag = result.tag ?? body.tag.replace(/^#/, '').toLowerCase(); showNotes(content); } return result; }
        }) }, `＋ ${T.newTag}`), el('a', { class: 'btn', href: '/api/notes/pdf', title: T.exportAll }, `⬇ PDF`))),
        el('p', { class: 'side-hint muted' }, T.pageHint.notes),
        el('div', { class: 'search' }, el('input', { type: 'search', placeholder: T.searchNotes, value: state.notesQuery, onkeydown: (event) => { if (event.key === 'Enter') { state.notesQuery = event.target.value.trim(); showNotes(content); } } })),
        list);
    const main = el('div', { class: 'main' });
    content.replaceChildren(el('div', { class: `app${state.notesTag !== null ? ' chat-open' : ''}` }, side, main));
    await renderNotes(main, tags, content);
}

async function renderNotes(main, tags, content) {
    const current = tags.find(x => x.id === state.notesTag);
    const tag = current?.tag ?? '';
    const params = new URLSearchParams({ tag: state.notesTag });
    if (state.notesQuery) params.set('q', state.notesQuery);
    const { notes } = await (await api(`/api/notes?${params}`)).json();

    const head = el('div', { class: 'main-head' },
        el('button', { class: 'btn back', onclick: () => document.querySelector('.app').classList.remove('chat-open') }, `← ${T.back}`),
        el('div', { class: 'grow' }, el('div', { class: 'name' }, current ? (current.tag ? `#${current.tag}` : T.noTag) : T.allNotes), el('div', { class: 'sub' }, `${current?.description ? `${current.description} · ` : ''}${T.tagsCount2(current ? current.total : notes.length)}`)),
        current?.protected && !current.unlocked ? null : el('button', { class: 'btn on', onclick: () => openForm({
            title: `${T.newNote}${tag ? ` · #${tag}` : ''}`,
            fields: [{ name: 'text', label: 'text', type: 'textarea', required: true }, { name: 'tag', label: 'tag', type: 'text', placeholder: T.phNoteTag }, { name: 'alertAt', label: 'alert at', type: 'datetime', optional: true }],
            values: { tag, alertAt: 0 },
            onSubmit: async (body) => { const result = await manage({ section: 'note', op: 'add', ...body }); if (!result.error) { if (body.tag) state.notesTag = body.tag.replace(/^#/, '').toLowerCase(); showNotes(content); } return result; }
        }) }, `＋ ${T.newNote}`),
        tag ? el('button', { class: 'btn', title: T.editTagBtn, onclick: () => openForm({
            title: `${T.editTagBtn} · #${tag}`,
            fields: [{ name: 'tag', label: 'tag', type: 'text', required: true }, { name: 'description', label: 'description', type: 'text' }],
            values: { tag, description: current.description },
            onSubmit: async (body) => { const result = await manage({ section: 'tag', op: 'edit', id: tag, ...body }); if (!result.error) { state.notesTag = result.tag ?? tag; showNotes(content); } return result; }
        }) }, '✏️') : null,
        tag && current && !current.protected ? el('button', { class: 'btn', title: T.copyTag, onclick: () => openForm({
            title: `${T.copyTag} · #${tag}`,
            fields: [{ type: 'note', name: 'info', text: T.copyTagInfo(current.total) }, { name: 'tag', label: 'tag', type: 'text', required: true, placeholder: `${tag}-2` }],
            values: {},
            submitLabel: `📋 ${T.copyTag}`,
            onSubmit: async (body) => { const result = await manage({ section: 'tag', op: 'copy', id: tag, tag: body.tag }); if (!result.error) { state.notesTag = result.tag ?? tag; showNotes(content); } return result; }
        }) }, '📋') : null,
        tag && current && current.total && !current.protected ? el('button', { class: 'btn', title: T.moveTag, onclick: () => openForm({
            title: `${T.moveTag} · #${tag}`,
            fields: [{ type: 'note', name: 'info', text: T.moveTagInfo(current.total) }, ...tagPicker(tags, { except: tag, noTag: false })],
            values: {},
            submitLabel: `↪️ ${T.moveTag}`,
            onSubmit: async (body) => { const result = await manage({ section: 'tag', op: 'move', id: tag, tag: pickedTag(body) }); if (!result.error) { state.notesTag = result.tag ?? tag; showNotes(content); } return result; }
        }) }, '↪️') : null,
        tag && current ? el('button', { class: 'btn', title: current.total ? T.removeTagWithNotes : T.removeTag, onclick: async () => {
            if (!current.total) {
                confirmBox({
                    title: `${T.removeTag} · #${tag}`,
                    text: T.confirmRemoveTag,
                    submitLabel: `🗑️ ${T.removeTag}`,
                    action: async () => {
                        const result = await manage({ section: 'tag', op: 'delete', id: tag });
                        if (!result.error) { state.notesTag = ''; showNotes(content); }
                        return result;
                    }
                });
                return;
            }
            openForm({
                title: `${T.removeTagWithNotes} · #${tag}`,
                fields: [{ type: 'note', name: 'info', text: T.removeTagInfo(current.total) }],
                submitLabel: `🗑️ ${T.removeTag}`,
                onSubmit: async () => {
                    const result = await manage({ section: 'tag', op: 'delete', id: tag, confirm: tag });
                    if (result.error) return result;
                    state.notesTag = '';
                    showNotes(content);
                    return result;
                }
            });
        } }, '🗑️') : null,
        el('a', { class: 'btn', href: `/api/notes/pdf?tag=${encodeURIComponent(state.notesTag)}` }, `⬇ ${T.exportPdf}`),
        el('button', { class: 'btn', title: T.refresh, onclick: () => showNotes(content) }, `↻ ${T.refresh}`),
        current?.protected && current.unlocked ? el('button', { class: 'btn', onclick: async () => { await postJson('/api/notes/lock', { tag }); showNotes(content); } }, `🔒 ${T.lockNow}`) : null);

    const body = el('div', { class: 'messages notes' });
    // many at once: a box on each note, and "Delete selected" above the list (only the ones shown here)
    const selectable = notes.filter(n => !n.locked).map(n => n.id);
    state.notesSelected = new Set([...(state.notesSelected ?? [])].filter(id => selectable.includes(id)));
    const deleteMany = el('button', { class: 'btn', disabled: true, onclick: () => {
        const ids = [...state.notesSelected];
        confirmBox({
            title: T.deleteSelected(ids.length), text: T.confirmDeleteMany(ids.length), submitLabel: `🗑️ ${T.deleteSelected(ids.length)}`, cancelLabel: T.acc.no,
            action: async () => {
                const result = await manage({ section: 'note', op: 'deleteMany', ids });
                if (!result.error) { state.notesSelected.clear(); showNotes(content); }
                return result;
            }
        });
    } });
    const all = el('input', { type: 'checkbox', onchange: (e) => {
        state.notesSelected = new Set(e.target.checked ? selectable : []);
        body.querySelectorAll('.note-select').forEach(box => { box.checked = e.target.checked; });
        sync();
    } });
    const sync = () => {
        const n = state.notesSelected.size;
        deleteMany.disabled = !n;
        deleteMany.textContent = `🗑️ ${T.deleteSelected(n)}`;
        all.checked = n > 0 && n === selectable.length;
        all.indeterminate = n > 0 && n < selectable.length;
    };
    const bar = selectable.length > 1 ? el('div', { class: 'notes-bulk' }, el('label', {}, all, ` ${T.selectAll}`), deleteMany) : null;
    if (current?.protected && !current.unlocked) body.append(lockPanel(tag, content));
    else if (!notes.length) body.append(el('div', { class: 'empty' }, T.noNotes));
    else for (const note of notes) body.append(noteCard(note, !state.notesTag, content, tags, sync));
    sync();
    main.replaceChildren(head, ...(bar && !(current?.protected && !current.unlocked) ? [bar] : []), body);
}

const postJson = (path, body) => fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function lockPanel(tag, content) {
    const input = el('input', { type: 'password', placeholder: T.password, autocomplete: 'off' });
    const error = el('div', { class: 'error' });
    const submit = async (event) => {
        event.preventDefault();
        const response = await postJson('/api/notes/unlock', { tag, password: input.value });
        input.value = '';
        if (response.ok) return showNotes(content);
        const body = await response.json().catch(() => ({}));
        error.textContent = response.status === 429 ? T.tagBlocked(body.minutes ?? 15) : T.wrongTag;
    };
    return el('form', { class: 'lockpanel', onsubmit: submit }, el('div', { class: 'lock-icon' }, '🔒'), el('h3', {}, `#${tag} · ${T.locked}`), el('p', { class: 'muted' }, T.lockedHint), input, el('button', { class: 'btn on', type: 'submit' }, T.unlock), error);
}

// Fields that pick a tag from the list (the protected ones and `except` stay out) or take a new name
function tagPicker(tags, { except = null, noTag = true } = {}) {
    const options = tags.filter(x => !x.protected && x.tag && x.tag !== except).map(x => [x.tag, `#${x.tag}`]);
    if (noTag && except !== '') options.unshift(['', T.noTag]);
    return [{ name: 'tag', label: T.pickTag, type: 'select', options }, { name: 'newTag', label: T.orNewTag, type: 'text', placeholder: T.phNoteTag }];
}
const pickedTag = (body) => (body.newTag ?? '').trim() || body.tag;

function noteCard(note, showTag, content, tags = [], onSelect = null) {
    if (note.locked) {
        return el('div', { class: 'note locked' }, el('div', { class: 'note-head' }, `#${note.id} · 🔒 #${note.tag} · ${T.lockedNote}`),
            el('button', { class: 'btn', onclick: () => { state.notesTag = note.tag; showNotes(content); } }, T.unlock));
    }
    const [title, ...rest] = note.text.split('\n');
    // Pictures open big, videos and audio play right here (the download link is below); the rest is a file
    const media = note.media
        ? (note.media.mime.startsWith('image/')
            ? el('a', { href: note.media.url, target: '_blank', rel: 'noopener' }, el('img', { class: 'note-img', src: note.media.url, alt: note.media.name, loading: 'lazy' }))
            : note.media.mime.startsWith('video/')
                ? el('video', { class: 'note-video', src: note.media.url, controls: true, preload: 'metadata', playsinline: true })
                : note.media.mime.startsWith('audio/')
                    ? el('audio', { src: note.media.url, controls: true, preload: 'none' })
                    : el('div', { class: 'file' }, `📄 ${note.media.name}`))
        : null;
    const edit = () => openForm({
        title: `${T.edit} · #${note.id}`,
        fields: [{ name: 'text', label: 'text', type: 'textarea', required: true }, { name: 'tag', label: 'tag', type: 'text', placeholder: T.phNoteTag }, { name: 'alertAt', label: 'alert at', type: 'datetime', optional: true }],
        values: { text: note.text, tag: note.tag, alertAt: note.alertAt },
        onSubmit: async (body) => { const result = await manage({ section: 'note', op: 'edit', id: note.id, ...body }); if (!result.error) showNotes(content); return result; }
    });
    const move = () => openForm({
        title: `${T.moveNote} · #${note.id}`,
        fields: tagPicker(tags, { except: note.tag ?? '' }),
        values: {},
        submitLabel: `↪️ ${T.moveNote}`,
        onSubmit: async (body) => { const result = await manage({ section: 'note', op: 'move', id: note.id, tag: pickedTag(body) }); if (!result.error) showNotes(content); return result; }
    });
    const copy = () => openForm({
        title: `${T.copyNote} · #${note.id}`,
        fields: [{ type: 'note', name: 'info', text: T.copyNoteInfo }, ...tagPicker(tags)],
        values: { tag: note.tag ?? '' },
        submitLabel: `📋 ${T.copyNote}`,
        onSubmit: async (body) => { const result = await manage({ section: 'note', op: 'copy', id: note.id, tag: pickedTag(body) }); if (!result.error) showNotes(content); return result; }
    });
    const duplicate = async () => { const result = await manage({ section: 'note', op: 'copy', id: note.id }); if (!result.error) showNotes(content); };
    const remove = () => confirmBox({
        title: T.deleteNote,
        text: note.text ? (note.text.length > 160 ? `${note.text.slice(0, 160)}…` : note.text) : T.confirmDelete,
        action: async () => {
            const result = await manage({ section: 'note', op: 'delete', id: note.id });
            if (!result.error) showNotes(content);
            return result;
        }
    });
    // a click anywhere on the note (not on a button, a link, a field or a text being selected) ticks its box
    const pick = (event) => {
        if (!onSelect || event.target.closest('button, a, input, textarea, select, label, img, video, audio, .tagchip')) return;
        if (String(window.getSelection?.() ?? '').length) return;
        const box = event.currentTarget.querySelector('.note-select');
        box.checked = !box.checked;
        box.dispatchEvent(new Event('change'));
    };
    return el('div', { class: `note${note.protected ? ' protected' : ''}${onSelect ? ' selectable' : ''}`, onclick: pick },
        el('div', { class: 'note-head' },
            onSelect ? el('input', { type: 'checkbox', class: 'note-select', title: T.selectNote, checked: state.notesSelected?.has(note.id) ?? false,
                onchange: (e) => { if (e.target.checked) state.notesSelected.add(note.id); else state.notesSelected.delete(note.id); onSelect(); } }) : null,
            el('span', {}, `#${note.id} · ${fmtFull(note.createdAt)}`),
            showTag && note.tag ? el('span', { class: 'tagchip' }, `#${note.tag}${note.protected ? ' 🔓' : ''}`) : null,
            note.alertAt ? el('span', { class: 'alertchip' }, `⏰ ${T.alertAt}: ${fmtFull(note.alertAt)}`) : null,
            el('span', { class: 'grow' }),
            el('button', { class: 'icon-btn', title: T.edit, onclick: edit }, '✏️'), ...(note.protected ? [] : [el('button', { class: 'icon-btn', title: T.duplicateNote, onclick: duplicate }, '📑'), el('button', { class: 'icon-btn', title: T.copyNote, onclick: copy }, '📋'), el('button', { class: 'icon-btn', title: T.moveNote, onclick: move }, '↪️')]), el('button', { class: 'icon-btn', title: T.remove, onclick: remove }, '🗑️')),
        media,
        el('div', { class: 'note-title' }, linkify(title)),
        rest.length ? el('div', { class: 'text' }, linkify(rest.join('\n'))) : null,
        note.media ? el('a', { class: 'dl', href: `${note.media.url}&download=1` }, `⬇ ${T.download}`) : null);
}

/* Session checks never count as activity. Only input from the user renews the idle deadline. */
let sessionTimer = null;
let lastActivity = 0;

function startSessionChecks() {
    if (sessionTimer) return;
    lastActivity = 0;
    sessionTimer = setInterval(() => api('/api/activity').catch(() => {}), 15_000);
}

function reportActivity(event) {
    const now = Date.now();
    if (!sessionTimer || !event.isTrusted || document.hidden || now - lastActivity < 5000) return;
    lastActivity = now;
    api('/api/activity', { method: 'POST', headers: { 'X-Zapbot-Activity': '1' } }).catch(() => {});
}

for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
    document.addEventListener(event, reportActivity, { capture: true, passive: true });
}

async function refreshReactions(box, chat) {
    const { top, bottom } = box.getBoundingClientRect();
    const visible = new Map();
    for (const node of box.querySelectorAll('.msg[data-id]')) {
        const position = node.getBoundingClientRect();
        if (position.bottom < top || position.top > bottom) continue;
        const panel = node.querySelector('.message-reactions');
        if (panel) visible.set(node.dataset.id, panel);
        if (visible.size === 200) break;
    }
    if (!visible.size) return;
    const data = await api('/api/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat, ids: [...visible.keys()] })
    }).then(response => response.json()).catch(() => null);
    if (state.chat !== chat || !box.isConnected) return;
    for (const message of data?.messages ?? []) {
        const panel = visible.get(message.id);
        if (panel?.isConnected) renderReactions(panel, message);
    }
}

/* new messages of the open chat (newest at the bottom, scrolled to the end): every zapbot.web.refreshSeconds */
let refreshTimer = null;
let refreshingHistory = false;
function startRefresh() {
    clearInterval(refreshTimer);
    if (!state.refreshSeconds) return;
    refreshTimer = setInterval(async () => {
        const box = document.getElementById('messages');
        // A tab in the background (the phone in the pocket) does not poll: on return the next tick catches up
        if (document.hidden || state.view !== 'history' || !state.chat || !box || state.loading || refreshingHistory) return;
        refreshingHistory = true;
        try {
            await refreshReactions(box, state.chat);
            if (!box.isConnected || state.mode === 'start' || state.q || state.selecting) return;
            const atEdge = state.mode === 'recent' ? box.scrollHeight - box.scrollTop - box.clientHeight <= 200 : box.scrollTop <= 200;
            if (!atEdge) return; // reading older ones: do not move the page
            const all = [...box.querySelectorAll('.msg')];
            const newest = state.mode === 'recent' ? all.at(-1) : all[0];
            const since = newest ? Number(newest.dataset.at) : state.info?.lastAt;
            if (!since) return;
            const params = new URLSearchParams({ chat: state.chat, order: 'asc', from: since, limit: 100 });
            if (state.to) return; // a closed period does not grow
            const data = await api(`/api/messages?${params}`).then(response => response.json()).catch(() => null);
            const seen = new Set([...box.querySelectorAll('.msg')].map(n => n.dataset.id));
            const fresh = (data?.messages ?? []).filter(m => !seen.has(m.id));
            if (!fresh.length) return;
            if (state.mode === 'recent') {
                box.append(...withDays(fresh));
                box.scrollTop = box.scrollHeight;
            } else {
                box.querySelector('.notice').after(...withDays(fresh.slice().reverse()));
            }
        } finally {
            refreshingHistory = false;
        }
    }, state.refreshSeconds * 1000);
}

function debounce(fn, ms) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

start().catch(() => showLogin());

/*
 * 👁 Every password field (the login, the account, the secrets in the Settings, also the ones drawn later): an eye
 * at its right shows the text and hides it again. A MutationObserver catches the fields as the pages draw them.
 */
const PW_EYE_OPEN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const PW_EYE_SHUT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

function revealablePasswords(root = document) {
    for (const input of root.querySelectorAll('input[type=password]:not([data-pw])')) {
        input.dataset.pw = '1';
        const pt = state.lang === 'pt';
        const label = (shown) => (shown ? (pt ? 'Esconder a senha' : 'Hide the password') : (pt ? 'Mostrar a senha' : 'Show the password'));
        const eye = el('button', { type: 'button', class: 'pw-eye', title: label(false), 'aria-label': label(false), tabindex: '-1' });
        eye.innerHTML = PW_EYE_OPEN;
        eye.addEventListener('click', () => {
            const shown = input.type === 'password';
            input.type = shown ? 'text' : 'password';
            eye.innerHTML = shown ? PW_EYE_SHUT : PW_EYE_OPEN;
            eye.title = label(shown);
            eye.setAttribute('aria-label', label(shown));
            input.focus();
        });
        const wrap = el('span', { class: 'pw-wrap' });
        input.replaceWith(wrap);
        wrap.append(input, eye);
    }
}
new MutationObserver(() => revealablePasswords()).observe(document.documentElement, { childList: true, subtree: true });
revealablePasswords();

/*
 * The two biggest screens (Finance, ~140 KB; Flows, ~60 KB) are not run on opening the page: index.html only
 * prefetches them (in the background, with their version), and they run the first time their screen opens.
 */
const lazyLoads = new Map();
function lazyScript(path) {
    if (!lazyLoads.has(path)) {
        lazyLoads.set(path, new Promise((resolve, reject) => {
            const hint = document.querySelector(`link[rel=prefetch][href^="${path}"]`);
            const script = el('script', { src: hint?.getAttribute('href') ?? path });
            script.onload = resolve;
            script.onerror = () => { lazyLoads.delete(path); script.remove(); reject(new Error(`${path}: not loaded`)); };
            document.body.append(script);
        }));
    }
    return lazyLoads.get(path);
}

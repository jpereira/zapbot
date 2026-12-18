# `/bot` · admin

Turns the bot on and off, says who can use it, and shows its status (the report for the last 24 h, the
users and the daily delivery), the versions of what it uses
([System information](#system-information)) and a general test with ✅/❌
([Bot test](#bot-test)). Everything survives restarts:

- **On/off** (default on): when off, the bot ignores **all** commands, including yours, except `/bot`
  itself. The admins and the users stay on the lists.
- **Who uses the commands**:
    - **You** (the owner) use everything.
    - The **admins** ([`+a`](#extra-admins)) also use everything.
    - The **users** ([`+u`](#users)) use the commands with the `user` role (see the Role column of
      the [command table](index.md#summary): `/get`, `/weather`...): in any chat, only in one group (the
      whole group) or only one person in a group. An `admin` command (`/gpt`, `/show`...) only with
      the [delegation](index.md#delegating-an-admin-command) of `+cmd`.
    - Everyone else gets the [denied-command notice](#notice-for-denied-commands) (or silence, if you turn it
      off). By default there are no users: only you (and the admins) use commands.

| Option | Description |
|---|---|
| *(none)* | The status: same as `-status`. See [Bot status](#bot-status) |
| `-on` | Turns the bot on |
| `-off` | Turns off all the bot's commands, except `/bot` (the admins and the users stay on the lists) |
| `+a`, `-a` | `[person...]`: adds (`+a`) and removes (`-a`) admins. With nobody, the person in the private chat where you typed it. See [Extra admins](#extra-admins) |
| `+u`, `-u` | `[person\|group...]`: adds (`+u`) and removes (`-u`) users. Typed in a group, the `+u` of a person only applies in that group. With nobody, the current chat: the group or the person in the private chat. See [Users](#users) |
| `+cmd`, `-cmd` | `<commands>`: a user's commands. With `+u`, sets them (`+cmd`: only these; `-cmd`: all, except these); alone, `+cmd` grants and `-cmd` removes. See [Each user's commands](#each-users-commands) |
| `+limit`, `-limit`, `+lim`, `-lim` | `<N[/period]>` (with `+cmd`) or `<commands>`: the usage limit of a user per command (`+cmd /gpt +limit 5/day`); `-limit /gpt` or `all` removes it. See [Usage limits per user](#usage-limits-per-user-limit) |
| `-list-users`, `-lu` | `[all]`: the users of this chat; with `all`, everyone, in any chat (in a group, the phone of those from outside is hidden). Accepts `-mask`. See [User list](#user-list) |
| `-list-commands`, `-lc` | The commands by level: user, admin delegable (with `+cmd`), admin and owner; with a person (`-lc /Fulano/`), everything they can use and their limits. See [Commands by level](#commands-by-level) |
| `-reset`, `-r` | `[force]`: removes all users and their limits (the extra admins and the on/off stay). With `force`, everything goes back to the default: it also removes the extra admins and turns the bot on. Both ask first (with `-yes` or `-y`, they run at once). With `+u` and a person (`-r +u /Fulano/`), it resets only them: the common commands, with no rule, no limit and nothing left only in a group (no question). Accepts `-mask`; the other options are refused. Owner only. See [Back to the default](#back-to-the-default) |
| `-status`, `-s` | The status now and its daily delivery (`[<time>\|off]`). Accepts `-to` and `-mask`; the other options are refused. See [Bot status](#bot-status) |
| `-to` | `<destination>`: together with `-status`, where the report goes (person, group or email; repeat for several). See [Bot status](#bot-status) |
| `-yes`, `-y` | With `-reset`: confirms right away, without the question (it runs at once). With `-flush-email`: deletes the messages (without it, only counts). Only valid with those two |
| `-info` | Versions of the bot and of what it uses, and the system. Accepts `-mask`; the other options are refused. See [System information](#system-information) |
| `-test`, `-t` | Tests everything (cache, disk, database, WhatsApp, internet, speed, SMTP, IMAP and programs), with ✅ or ❌ on each item. The other options are refused. See [Bot test](#bot-test) |
| `-denied`, `-d` | `[on\|off\|reset\|<text>]`: the notice for whoever types a command they can't use, instead of silence. Without a value, shows it; `on`/`off` turn it on and off; `reset` brings back the default text; any other text becomes the message (`$cmd` is the typed command and `$admin`, the bot owner). See [Notice for denied commands](#notice-for-denied-commands) |
| `+i`, `-i` | `[who...]`: ignores (`+i`) and listens again to (`-i`) a group or a chat where other bots already answer, or a person (another bot) in any chat: `/group/`, `/name/`, @mention or `+number`; with nobody, this chat. `+i list` shows them (setting `bot.ignore`). The commands there are ignored in silence, yours too (no ping-pong between two bots); a person, their commands anywhere and yours in the private chat with them; only /bot +i and -i pass (yours and the ones of the admins). +i 2h (30m, 1d): only for that long. An admin in their private chat with the bot is asked first (-y skips it), and !/command (yours, always run; the other bots do not see a command); @bot /command (anyone, mentioning this bot) runs here too. |
| `+f`, `-f` | `<who...\|list\|stats [days]\|all> [-in <group>]`: forwards (`+f`) every message the bot receives (the private chats; `-in /Group/` or `#N` adds a group) to `/contact/`, `/group/`, @mention, `+number`, an email or `$me`, with the prefix of `bot.forward.prefix`. `-f` stops (`all`: everything), `+f list` shows (with the counts), `+f stats [7d]` the totals; the history is in the web (Messages › Message Routing). To an email, the messages go together every `bot.forward.emailMinutes`. |
| `-flood` | `[off\|on\|<N>[/<seconds>]]`: the [flood protection](#flood-protection). Without a value, shows it; `off` turns it off; `on` brings back the defaults (3 times in 2 seconds); `N` changes the maximum and `N/S` also the interval in seconds |
| `-notify` | `[on\|off\|<categories>]`: the bot's notices the admins get too (`startup`, `denied`, `models`, `crash`, `login`, `web`). An admin picks their own; you pick for every admin and see who turned what off. Without a value, shows. See [What the admins get too](#what-the-admins-get-too) |
| `-passwd`, `-pw` | `<password\|off>`: owner only. Sets the password for `-login` (min. 8 characters; only the scrypt hash is stored in the database, in the `bot.login` setting). With `off`, turns login off |
| `-login`, `-lo` | `<password>`: for outsiders, in private only. With the right password, the person goes into `bot.admins` and the owner is notified by WhatsApp and email (and the other admins, `bot.admins.notify login`). 5 wrong tries, 15 min blocked. The password is deleted from the message database. To revoke: `/bot -a +number` |
| `-flush-email`, `-fe` | connects to the email IMAP (needs `QRCODE_EMAIL_IMAP_HOST`) and shows how many bot messages (`[ZapBot]` in the subject) are in the Inbox, Sent, Drafts and Trash; with `-yes` (or `-y`), deletes only those. Only the owner deletes. The other options are refused. See [Cleaning the email](#cleaning-the-email) |
| `-mask`, `-m` | Obfuscates phone numbers in the output of this run. E.g.: `+55219****44` |

Use `/bot -list-users -mask` to show names with obfuscated phone numbers. The mask keeps the first
five and the last two digits, also applies to the report sent with `-to`, and is not enabled for the
daily deliveries. Permissions and destinations use the full numbers.

`-on`/ `-off` combines with `-list-users [all]` (`/bot -on -list-users` turns it on and shows the
users); `-on` with `-off` in the same command is refused. `+a`/ `-a`/ `+u`/ `-u` go one at a time;
together with them, `+cmd`/ `-cmd` (only with users) and `-list-users all` (the reply with everyone).

## Commands by level

`/bot -lc` lists which commands each level uses: the **user** ones (the common ones, for whoever is in `+u`), the
**admin, delegable** ones (admin only, unless you give one to a user with `+cmd`), the **admin** ones (not
delegable) and the **owner** ones. The admins (`+a`) use everything except the owner's.

```text
/bot -lc /Sofia Izabel/
👤 Sofia Izabel · +5521944444444
🗣️ +u · Only: /tts, /joke
✅ Can use (2): /joke, /tts
⏱️ Limits: /tts 3/day

/bot -lc
🗣️ User (29): the common ones, for whoever is in +u
/ascii, /bills, /calc, ...
🔓 Admin, delegable (20): only admins, or a user with +cmd
/gpt, /tts, ...
```

## User list

The list shows up in the status (`/bot` with no option), in `-list-users [all]` and in the reply of
`+a`/ `-a`/ `+u`/ `-u`. It joins the admins and the users, the way the rest of the bot shows a
destination: `👤 Name · +number` (or just `👤 +number`, without the contact in the address book) and
`👥 Group`; whoever only uses it in a group, with `only in 👥 Group` (or `only in this group`).
Someone who is both admin and user appears once, with both marks; you, if you are on it, with
`🤖 owner`. Below, the **Permissions** explain what each mark means.

```text
/bot -lu               (in your private chat)
Users (4)
• 👑 +a · 👤 Jorge Pereira · +5521999999999
• 👑 +a 🗣️ +u · 👤 Ana Souza · +5511988887777
• 🗣️ +u · 👤 Maria Lucia · +5521999982222
• 🗣️ +u · 👤 Maria Lucia · +5521999986666 · only in 👥 College Friends

Permissions
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands
```

### Who shows up in the list

The list is the one for the chat where you typed it:

| Where | Who shows up |
|---|---|
| In your private chat | Everyone |
| In a group | Those who are in it, the group itself and those who only use it there |
| In someone's private chat | Only that person |
| Anywhere, with `-list-users all` (`-lu all`) | Everyone |

When someone is left out, the list says how many and how to see everyone, being careful not to expose
in the group who isn't from there:

```text
/bot -lu               (in the group College Friends)
Users (2) in this group
• 🗣️ +u · 👤 Jorge Chip L200 · +5521999983333
• 🗣️ +u · 👤 Sofia Izabel · +5521•••••7777 · only in this group

Permissions
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands

💡 Only those from this group; 1 more outside.
⚠️ To list everyone: /bot -lu all. Careful: it also shows those who are not from this group.
```

In a group, the phone of someone who isn't in it is hidden (the country code, the area code and the
last 4 digits), also with `-list-users all`. In your private chat (or the person's), it shows in full.

With everyone allowed (`/bot +u all`), the list shows only the admins, and `/bot` warns that
anyone is using the commands:

```text
▶️ Bot: on
🔓 Commands: everyone uses the regular ones
⚠️ Warning: anyone can run the bot's regular commands, in any chat. To restrict: /bot -u all (and then /bot +u to allow a few).
```

When to use each option:

| Situation | Command |
|---|---|
| Someone is abusing the commands in a group | `/bot -u`, typed in the group (or `/bot -u /Grupo/`) |
| Allow the bot for the family, only in their group | `/bot +u`, typed in the group (or `/bot +u /Family Group/` from any chat) |
| Allow it for one person, in any chat | `/bot +u /Maria Lucia/` |
| Allow only some commands for someone | `/bot +u +cmd /stocks,/crypto /Sofia Izabel/` |
| Allow only `/gpt` for the Familia group | `/bot +u +cmd /gpt`, typed in the group (or `/bot +u +cmd /gpt /Familia/`) |
| Give someone the admin commands | `/bot +a /Jorge Pereira/` |
| Stop the bot completely for a while, without taking down the container | `/bot -off` |
| Remove all users at once (the admins stay) | `/bot -reset` |
| Undo everything: only you again, no admins or users | `/bot -reset force` |

Details:

- With the bot off, `/set` is also ignored: to turn it on, always use `/bot -on`.
- If the bot restarts off, or with only you using commands, the startup message in your private chat
  warns you.
- Only the **commands** are affected: recovery of deleted and edited messages, `/watch` and the price
  alerts keep working.
- Ignored commands show up in the log: `Comando '/ping' ignorado: bot desligado` (always) and
  `Comando '/ping' de Fulano ignorado: fora do bot.users` (only with [debug](debug.md) on). The log
  stays in Portuguese.
- "You" is the account paired with the bot, from any device. To turn off only some commands, for
  everyone, use the `commands.disabled` setting.

## Extra admins

Other people can use the **admin** commands (the ones with that role in the
[command table](index.md#summary)), and also the common ones, in any chat, if you make them admins:

```text
/bot +a /Jorge Pereira/               → adds, by contact name
/bot +a +5521999999999                → or by number
/bot +a @Fulano Da Silva              → or, in a group, by mentioning the person
/bot +a                               → in someone's private chat: that person
/bot -a /Jorge Pereira/               → removes
/bot -lu                      → the list: 👑 +a · 👤 Jorge Pereira · +5521999999999
```

The name is searched like in `-to` ([Destinations](index.md#destinations-contact-group-number-or-email)):
a contact from your address book, and if more than one fits, the list for you to reply with the no.
Names with spaces go between `/.../` or quotes; several at once, separated by space
(`/bot +a /Jorge Pereira/ "Ana Souza" +5511988887777`). What's stored is the **phone** (that's what
the bot compares with whoever sends the command), and the list shows the name next to it. Email is
refused, and so is a contact whose phone WhatsApp doesn't give, only the internal id (LID): use the
number.

- **A group can't be admin**: everyone in it would control the bot (`/set`, `/backup -send` with the
  whole database...). `/bot +a /Grupo/` (or `/bot +a` typed in a group) is refused and suggests
  `/bot +u`, which allows only the common commands.
- You and the extra admins add and remove admins and users (`+a`, `-a`, `+u`, `-u`, `+u all`, `+cmd`,
  `+limit`): an admin can't take **themselves** out of the admins, and nobody removes the owner (the
  paired account is in no list). `-reset`, `-passwd` and deleting the email stay yours.
- The number is compared with the phone of whoever sent the message. If WhatsApp only gives the
  person's LID (the internal id) and the bot can't get the phone, they aren't recognized as admin.
- An extra admin's commands act like yours: the notices that go "to your private chat" (alerts,
  `-private`, `/watch`...) go to **your** private chat, not theirs. Admins also manage the currencies of
  `/stocks` and `/crypto`, the price alerts and the `/show -f` cleanup.
- In a choice list (several contacts with the name), only whoever gave the command replies with the
  no.
- Give this access only to whoever you trust: an admin can, for example, delete the cache
  (`/cache -a`) or restore a backup.

### What the admins get too

Besides you, the admins get some of the bot's notices in their private chat, each in their language (by
the country code of the phone). Which ones is up to you, in `bot.admins.notify` (all of them by default, new ones too):

| Category | The notice |
|---|---|
| `startup` | The bot started or reconnected, with the version (and the web address, if it is on) |
| `denied` | Someone tried a command without permission (who, which one, in which chat); only in debug mode (`debug.enabled`), like yours |
| `models` | The download of a `/stt` or `/tts` model started, ended or failed |
| `crash` | It came back after a crash, with the reason (you get it by email too) |
| `login` | `/bot -login`: someone became admin with the password (not told to the new one), or a number got blocked |
| `web` | The [web interface](../web.md): someone opened the login page, logged in, got a password wrong (the login or a protected tag) or was blocked; the access was configured, the password changed or the 2FA turned on. Never the setup link, and nothing with `zapbot.web.alertsLogOnly` |

```text
/bot -notify                              → what the admins get and who turned what off
/bot -notify startup crash                → only these two, for every admin
/bot -notify on                           → every one (the default)
/bot -notify off                          → none: only you
```

`/bot -notify` is the shortcut of `/set bot.admins.notify`.

**Each admin picks their own.** The same `/bot -notify`, typed by an admin, changes only for them: they
turn off what they don't want, but never get what you don't send.

```text
/bot -notify
📣 The bot's notices you get: startup, denied, models, crash, login, web

/bot -notify startup crash
📣 The bot's notices you get: startup, crash
🔕 Turned off by you: denied, models, login, web

/bot -notify off                          → none
/bot -notify on                           → back to everything the owner sends
```

What each admin turned off is kept in `bot.admins.mute` (`<phone>=<categories>`) and shows in `/bot -lu`,
under the admin (`🔕 denied, models, login, web`), and in your `/bot -notify`.

What is about **your** life never goes to them: the [away](away.md) (the messages people sent to you),
[`/monitor`](monitor.md), reminders, schedules, price, wallet and DeFi alerts, and the QR Code and session
emails. `/bot -status`, in your private chat, shows the categories on under the list of users.

## Users

Users use the commands with the **`user`** role (see the Role column of the
[command table](index.md#summary)). The `admin` ones stay only yours and the admins', unless you
[delegate](index.md#delegating-an-admin-command) them with `+cmd` (only the ones marked as
delegable).

| Who | Where they use it |
|---|---|
| A person, added in your private chat or theirs (`/bot +u /Maria Lucia/`) | In any chat |
| A person, added in a group (`/bot +u /Maria Lucia/`, typed in the group) | Only in that group. In private, the bot replies where they can |
| A group (`/bot +u`, typed in the group, or `/bot +u /College Friends/`) | Anyone, inside the group (not in each one's private chat) |
| Nobody, the default (`/bot -u all`) | Only you and the admins use commands |
| Everyone (`/bot +u all`, or `any`; with users on the list, it asks first) | Anyone, in any chat (`/bot` warns) |

```text
/bot +u /Maria Lucia/                      → in your private chat: Maria, in any chat
/bot +u /Maria Lucia/                      → in the group College Friends: Maria, only there
/bot +u                                    → typed in a group: the group; in someone's private chat: the person
/bot +u /College Friends/ @Fulano +5521999999999  → several at once
/bot -u /Maria Lucia/                      → in the group: removes the permission there
/bot -u /Maria Lucia/                      → in your private chat: removes all of Maria's
/bot -u                                    → removes the current chat
```

Someone who only has permission in groups and sends a command in private gets:

```text
🚫 No permission for commands in private. Allowed only in: 👥 College Friends.
```

The reply of `+a`/ `-a`/ `+u`/ `-u` is the chat's [user list](#user-list), with ✅ on whoever
just came in; whoever left comes in a 🗑️ line on top. With nobody on the list, it shows the line
about who uses the commands (`🔒 Commands: owner only`):

```text
/bot +u /Sofia Izabel/    (in the group College Friends)
Users (2) in this group
• 🗣️ +u · 👤 Jorge Chip L200 · +5521999983333
• 🗣️ +u · 👤 Sofia Izabel · +5521•••••7777 · only in this group ✅

Permissions
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands

💡 Only those from this group; 1 more outside.
List users: /bot -list-users
```

```text
/bot -u /Sofia Izabel/    (in the group College Friends)
🗑️ 👤 Sofia Izabel · +5521•••••7777 · only in this group

Users (1) in this group
• 🗣️ +u · 👤 Jorge Chip L200 · +5521999983333
...
```

- People are searched like admins (name, mention or number), and groups by name, like in `-to`. What's
  stored is the person's phone and the group's id; the list shows the names.
- In the group, `-u` removes that group's permission (or, if the person only has the any-chat one,
  that one); in your private chat, it removes all of the person's.
- Someone who already uses it in any chat gains nothing from `+u` in a group: the bot replies that
  they are already a user.
- With everyone allowed (`/bot +u all`), `/bot +u /Fulano/` is refused: to allow only some,
  `/bot -u all` first.
- `/bot +u` with nobody in **your** private chat is refused (you already use everything); so is one in
  the private chat of someone whose phone WhatsApp doesn't give, only the internal id (LID): use the
  number.
- Only **you** add and remove users, like the admins.

### Each user's commands

A user (a person or a group) can be limited to some common commands, or receive a command with the
`admin` role (`/gpt`, `/show`...). `/help`, `/whois` and `/usage` always go through (`/help` shows only theirs). To limit how many times a user can call one, see [Usage limits per user](#usage-limits-per-user-limit).

```text
/bot +cmd /stocks,/crypto,/meme +u /Sofia Izabel/  → Sofia gets in with only these
/bot +u +cmd /stocks                               → typed in a group: the whole group, only /stocks
/bot +u -cmd /meme /Fulano/                       → Fulano uses all, except /meme
/bot +cmd /weather /Sofia Izabel/                 → adds /weather to hers
/bot -cmd /stocks /Fulano Pereira/                 → removes /stocks from his
/bot -cmd /meme /Family Group/ /Fulano da Silva/ → several at once
/bot -cmd /meme                                   → from the current chat (the group, or the person in private)
/bot +cmd all /Sofia Izabel/                      → Sofia goes back to using all the regular ones
/bot +u +cmd all /Sofia Izabel/                   → the same, on the whole person (see below)
/bot -r +u /Sofia Izabel/                        → resets her: the common ones only, no rule, no limit, nothing left in a group
/bot +u +cmd /gpt                                 → typed in a group: everyone there uses only /gpt
/bot -off                      → turns off all the commands (except /bot)
/bot -on                       → turns it back on
/bot -passwd MyPass1234        → sets the password for -login (owner)
/bot -login MyPass1234         → in private: becomes an admin with the password
/bot -lu -m                    → the users, with the numbers obfuscated
```

- `+cmd` on someone who isn't a user yet already adds the person (or the group), with only those
  commands. On someone who uses all, it changes nothing; on someone with "All but", it allows
  those again.
- **Where you type it matters.** In **your own private chat** the reply is the list of users, for you. In **any other
  chat** (the person's private, or a group) the reply is a notice for whoever is there, with no list and no phone:
  `✅ You are now a user of the bot, with these commands: /joke, /noffa.`, the limits (`⏱️ Limits: ...`) and
  `Type /whois to see what you can use, or /help for the list of commands.` In a group it says it about the group or
  about the person ("✅ Fulano is now a user of the bot in this group."). `-u` becomes `🗑️ Fulano is no longer a user of
  the bot.`, and changing the rule or the limits, `🔄 Your commands in the bot changed.` With a long rule (more than 10
  commands) it only says to type `/whois`. With `-lu` or `-mask` in the command, you get the list anyway.
- `+cmd all` on a person, typed in a private chat, resets them: all the regular ones **everywhere**, so what they had
  only in a group (the entry, its rule and its limits) goes too. Typed in a group, it only touches that group.
- `-cmd` on someone who uses all leaves "All but" those. Removing the last command of a list is
  refused: to remove the person, `/bot -u`; to allow all, `/bot +cmd all`.
- Commands go by name (with or without the `/`), separated by commas. A
  command that isn't delegable (`/set`, `/bot`...) doesn't go in: the bot refuses. A delegable
  `admin` one (`/gpt`, `/show`...) goes in only in an "Only" list: `-cmd` ("All but") and `bot.users = true` don't allow it, and someone
  who already uses all the common ones doesn't get it with `+cmd` (the bot refuses and asks for
  the "Only" list). To add a delegable `admin` one to someone who uses the common ones, list their
  commands: `+u +cmd /stocks,/gpt`.
- The name of a shortcut from [`/alias`](alias.md) doesn't go in `+cmd`: the shortcut inherits the
  permission of the target command (whoever can use `/gpt` uses the shortcuts for it).
- In a group, the person is the one from there (like in `+u`); if they are a user in any chat, that's
  the permission that changes.
- In the list, under the person, `→ Only: /stocks, /crypto, /meme` or `→ All but: /meme`:

```text
Users (2)
• 🗣️ +u · 👤 Jorge Chip L200 · +5521999983333
• 🗣️ +u · 👤 Sofia Izabel · +5521999987777 ✅
 → Only: /stocks, /crypto, /meme

Permissions
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands
```

- Outside the list, the bot replies `🚫 Limited to the commands: /stocks, /crypto, /meme.` (or
  `🚫 /meme is not enabled for you.`).
- If more than one permission applies there (the person and the group, for example), the broadest
  one wins: one with no limit allows all the common ones.
- `-u` and `-reset` (with or without `force`) remove the limits too.

### Usage limits per user (`+limit`)

Some commands are very wanted in groups and among friends, `/gpt` first of all, and each call costs
you money. `+limit` gives a user a **limit of successful calls** per command, together with `+cmd`:

```text
/bot +u /Rafael Silva/ +cmd /gpt +limit 5               → 5 calls of /gpt in total (does not renew)
/bot +u /Rafael Silva/ +cmd /gpt +limit 5/day           → 5 per day (renews at 00:00, Brasília)
/bot +u +cmd /gpt +limit 10/week                        → typed in a group: 10 per week, for the whole group
/bot +cmd /gpt,/tldr +limit 20/month /Rafael Silva/     → 20 per month, in each one
/bot -limit /gpt /Rafael Silva/                         → removes the limit (he keeps the command)
/bot -limit all /Rafael Silva/                          → removes all of his limits
```

```text
/bot +u /Fulano/ +cmd /gpt,/tldr +limit 3/day
*Users* (1)
• 🗣️ +u · 👤 Fulano · +5521911111111 ✅
 → Only: /gpt, /tldr
 ⏱️ /gpt 3 per day, /tldr 3 per day

*Permissions*
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands
```

- **Periods:** `day`, `week` (starts on Monday) or `month`, in Brasília time; without a period, it is
  the total and it does not renew (send a new `+limit` to give more). In Portuguese, `dia`, `sem` and `mês` work too.
- **Only what worked counts:** `-h`, the usage shown when you forget the text, refusals (`🚫`), errors (`❌`)
  and failures of the provider give the call back. Queries like `/gpt -usage` are free.
- **Who has a limit:** users (`bot.users`) and groups. The limit of a group is shared by everyone in it;
  one set for the person in that group (`telefone:grupo`) wins over the person's, which wins over the group's.
  The owner and the admins never have one.
- **Which commands:** the ones users can use and the delegable `admin` ones (`/gpt`, `/tldr`, `/draw`...).
- **Not counted:** commands run by [`/cron`](cron.md), [`/batch`](batch.md) and shortcuts of the owner.
  A shortcut of [`/alias`](alias.md) used by someone with a limit counts on each `{/command}` it runs.
- The user checks theirs with [`/usage`](usage.md); the owner sees them in `/whois` and in the list:

```text
/bot -list-users
*Users* (1)
• 🗣️ +u · 👤 Fulano · +5521911111111
 → Only: /gpt, /tldr
 ⏱️ /gpt 3 per day, /tldr 3 per day

*Permissions*
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands
```

The limits are in the setting `bot.users.limits` (`item=/gpt:5/day,/tldr:3`); `-u` and `-reset`
remove them too. The footer ("📊 /gpt: ... left") is `usage.footer`.

### Flood protection

Whoever isn't an admin (the users and, with `/bot +u all`, everyone) can repeat the same
command at most 3 times in 2 seconds. Past that, the bot warns once and ignores all of the person's
commands until the interval ends:

```text
⚠️ Running the same command more than 3 in a row is not allowed. Wait 2 seconds.
```

- Different commands count separately.
- You and the admins have no limit.
- Change it with `/bot -flood` (or `-f`):

```text
/bot -flood            → shows it: on or off, the maximum and the interval
/bot -flood 5              → at most 5 repetitions (the interval stays)
/bot -flood 5/10           → at most 5 repetitions in 10 seconds
/bot -flood off            → turns it off (no limit)
/bot -flood on             → back to the defaults (3 times in 2 seconds)
```

- The same limits are the settings `bot.flood.maxCommandRepeated` (`0` turns it off) and `bot.flood.intervalCommand` (in
  seconds). See [Settings](../settings.md).

## Several bots in one chat (`+i`)

Two bots in a group (or your bot in the private chat with another one) answer each other's commands. `+i` makes
this one quiet there; the other one keeps answering.

```text
/bot +i                              → this group (or chat): no command runs here, yours neither
/bot +i 2h                           → the same, for 2 hours (30m, 1d...)
/bot +i +5521999990000               → a person (another bot): their commands anywhere, and yours in the chat with them
/bot +i /Dev Group/                  → a group, from anywhere
/bot +i list                         → who is ignored, and until when
/bot -i                              → listens again (in a private chat: the chat or the person of it)
```

In an ignored chat only `/bot +i`, `-i` and `+i list` pass (yours and the admins'), so you can always undo it.
Two ways to still reach a bot there:

```text
!/ping                               → yours, always runs (the other bots do not take "!/" as a command)
@ZapBot /help                        → runs only on the bot you mention
```

An admin ignoring their own private chat with the bot is asked first (Yes/No, `-y` skips it). The page
**Settings › Users and permissions** shows the 🙉 ignored ones.

## Forward everything (`+f`)

Every message the bot receives also goes to someone, with who sent it on top. A **reply** to a forwarded message
goes back to the sender, plain (text, audio, a document, anything): you answer from wherever you are.

```text
/bot +f /Maria Silva/                → the private chats, to Maria
/bot +f $me                          → to you
/bot +f /Maria/ -in /Family/         → that group too
/bot +f me@example.com               → by email, in batches
/bot +f list                         → to whom, with the counts of 7 days and the email queue
/bot +f stats 30d                    → forwarded, replies sent back, over the limit, failures; who and where from
/bot -f /Maria Silva/                → stops (-f all stops everything)
```

```text
↪️ *Ana Souza* (+5521999990011) · private
Are we still on for Saturday?
```

- Never forwarded: yours, the bot's own, the destination's own (no loop), statuses, channels and the chats of `+i`.
- `bot.forward.prefix` is the line on top (`{name}`, `{number}`, `{chat}`, `{time}`; `off`: none).
- `bot.forward.maxPerMinute` (10) per chat and destination; the rest becomes one "+N messages" line.
- To an email nothing goes one by one (the SMTP server would block it): one email every `bot.forward.emailMinutes` (15).
- The history (and the destinations, from the page) is in **Messages › Message Routing** of the [web interface](../web.md#message-routing).

## Rejecting calls

The bot's account rings like any other. With `call.reject` on, the bot **rejects** incoming voice and video
calls and replies once with `call.message` (at most one message every 10 minutes per person, so someone who
calls ten times doesn't get ten texts). It is off by default.

With the [`/call`](call.md) command:

```text
/call -on
/call -msg I don't take calls here, send a message or an audio 🙏
/call -allow /Maria Lucia/            → Maria's calls always ring
/call -deny /Fulano/ -msg "Not now!"   → Fulano's calls are always rejected, with this message
/call -msg off                        → rejects in silence
```

Or with `/set`:

```text
/set call.reject on
/set call.message I don't take calls here, send a message or an audio 🙏
/set -a call.allow +5521999999999
/set call.message off                 → rejects in silence
```

- Whoever is in `call.allow` and the `bot.admins` always get through.
- It rejects calls from groups too.
- Nobody sees the rejection as a block: for the caller it looks like a missed call.

## Notice for denied commands

Whoever types a command they can't use (outside [`bot.users`](#users), or above their level) gets a notice, the
`bot.denied.message`. It comes **on**, and the bot stays on the whole
time. With `bot.denied.enabled` off, the bot goes back to ignoring in silence.

```text
/bot -denied                  → shows the notice (on/off and the text)
/bot -denied on               → same as /set bot.denied.enabled on
/bot -denied You can't use $cmd here. Ask $admin!   → changes the text
/bot -denied reset            → back to the default text
/bot -denied off
/bot -d off                    → the short form works too
```

Or with `/set`:

```text
/set bot.denied.enabled on
/set bot.denied.message                                  → empty: the default text of the bot's language
/set bot.denied.message You can't use $cmd here. Ask $admin!
/set bot.denied.enabled off                                                  → back to silence
```

The default text (`🚫 No permission to run $cmd, talk to $admin`) follows the bot's language (`zapbot.lang`). In the text, `$cmd` is the typed command (`/backup`) and `$admin` is the bot's owner (name and phone):

```text
(someone types /backup)
🚫 No permission to run /backup, talk to Jorge (+5521999999999)
```

- **No flood:** whoever was notified, or tried another command, in the last `bot.denied.interval` minutes
  (default 10) in that chat gets nothing, and each new attempt renews the wait. Someone who keeps insisting
  is not answered again until they stop for the whole interval (`/set bot.denied.interval 30`; `0` notifies on
  every attempt).
- The owner and the admins never get the notice: they run the commands.
- A command the person was allowed but can't use (outside their `/bot +cmd` rule) keeps its own notice with the limit.
- With several bots in the same group, turn it on in only one, or every bot answers.

## Back to the default

Two levels, both owner-only and both ask for confirmation: reply **yes** within 10 seconds, in the
same chat (**no**, or nothing, leaves everything as is; with no reply, the question becomes
`⌛ Nothing changed: no *yes* within 10 s.`). The bot also accepts **sim** and **não**. With `-yes` (or `-y`) it doesn't
ask: `/bot -reset -yes` and `/bot -reset force -y` run at once.

| | `/bot -reset` (`-r`) | `/bot -reset force` |
|---|---|---|
| Users (`bot.users`) and their limits (`+cmd`/ `-cmd`) | Removes all | Removes all |
| Extra admins (`bot.admins`) | Stay | Removes |
| On/off (`bot.paused`) | Stays as is | Back to the default (on) |
| Daily delivery of [`-status`](#bot-status) | Stays | Stays |

They accept `-mask`, but don't combine with the other options.

```text
/bot -r
⚠️ Remove all users? Only you and the extra admins will keep using commands.
💡 Reply yes within 10 s to confirm (or /bot -r force, to reset everything to the default).

yes
🧹 Users removed (4): only you and the extra admins remain.

▶️ Bot: on
🔒 Commands: owner only and admins
```

```text
/bot -r force
⚠️ Reset everything to the default? It removes the users and the extra admins and turns the bot on: only you use commands.
💡 Reply yes within 10 s to confirm.

yes
♻️ Default restored: bot on, no extra admins and no users.

▶️ Bot: on
🔒 Commands: owner only
```

## Bot status

`/bot` with no option (or `/bot -status`) shows the status: the bot's state, the report for the last
24 h, [the users](#user-list) (this chat's list) and, at the end, the daily delivery. With a
time, the report goes out every day at that time, to your private chat or to the `-to` destinations.

| Form | Description |
|---|---|
| `/bot` or `/bot -status` | The status now |
| `/bot -status <time>` | Time of the daily delivery, in Brasília time: `06h`, `6h30`, `06:00` or `at 18h`. Changing the time replaces the previous one (the destinations stay) |
| `/bot -status <time> -to <destination>` | The daily delivery to a person, a group or by email (`email` = the `QRCODE_EMAIL_SMTP_TO`), instead of your private chat; repeat `-to` for several |
| `/bot -status -to <destination>` | The report now, to the destinations |
| `/bot -status off` | Turns off the daily delivery |

```text
/bot                                     → the status now
/bot -s                                  → the same
/bot -s 06h                         → every day at 06:00, in your private chat
/bot -s 06h -to you@example.com         → every day at 06:00, by email
/bot -s 7h -to /Family Group/ -to email → in the group and by email
/bot -s at 18h30                         → every day at 18:30 (to the same destinations)
/bot -s -to /Jorge Pereira/              → the report now, in the contact's private chat
/bot -s off                              → stops sending
```

```text
📊 ZapBot Status 1.0.31 (devel) · last 24 h
Thu 01/10 06:00

▶️ Bot: on
👥 Commands: the owner and those in the list below

🤖 Up: 2 days, 3 hours · connected: 2 days, 2 hours
🗄️ Cache: 45.20 MB (database 4.20 MB · media 40.10 MB) · 1,234 messages
👀 Watch: 5 hits (#1 refund: 3, #2 invoice: 2)
🗑️ Deleted: 12
✏️ Edited: 4
📸 Deleted statuses: 2
😶 Reactions removed or changed: 1
🔇 Ignored (/mute): 8 (deleted 5, edited 2, watch 1) · 3 muted
💾 Last backup: Thu 01/10 03:00 (automatic)

Users (2)
• 🗣️ +u · 👤 Maria Lucia · +5521999982222
• 🗣️ +u · 👥 Family Group

Permissions
👑 +a: admin, uses everything
🗣️ +u: user, uses the regular commands

⏰ Daily status: every day at 06:00 → 📧 you@example.com, 👥 Family Group
📅 Next: Fri 02/10 06:00
💡 Change it with /bot -s <time> or turn it off with /bot -s off.

ℹ️ More information in /bot -h
```

What goes in:

- **Up**: how long the process has been running and how long it has been connected to WhatsApp
  (same as [`/uptime`](uptime.md)).
- **Cache**: the size of `cache/` (database, media, backups and temporary files) and how many
  messages are stored.
- **Watch**: occurrences of the [`/watch`](watch.md) rules, with each rule's no. (the 5 that matched
  the most).
- **Deleted**, **Edited**, **Deleted statuses** and **Reactions removed or changed**: what was
  recovered in the last 24 h, including what [`/mute`](mute.md) silenced. With the alert turned off
  (`show.alert.deleted`, `show.alert.edited`, `show.alert.status` or `show.alert.reaction` set to
  `off`), the line says how to turn it back on:
  `✏️ Edited: 4 (alert off; turn it back on with /set show.alert.edited on)`.
- **Ignored (/mute)**: the alerts `/mute` cut in the last 24 h, by type (deleted, edited, status,
  reactions and `watch`, the ones from [`/watch`](watch.md)), and how many are silenced right now.
  With someone silenced, the 0 only means that none of their alerts came in the 24 h.
- **Last backup**: the most recent one from [`/backup`](backup.md).
- **Users**: this chat's list ([Who shows up in the list](#who-shows-up-in-the-list)). The report
  sent by `-to` or by the daily delivery goes without it.
- **Daily status**: the time, the destinations (👤 person, 👥 group or 📧 email; without `-to`, your
  private chat) and the next delivery, or `🔕 Daily status is off.`.

The daily delivery stays in the bot's schedule (`schedules` table), but doesn't show up in
[`/cron`](cron.md) nor count toward its limit. If the bot is down at that time, the report goes out
when it comes back.

## Bot test

`/bot -test` (or `-t`) runs a battery of tests and shows ✅ or ❌ on each item. It's for finding out,
right then, what's wrong: full disk, slow internet, wrong SMTP password, WhatsApp disconnected...

```text
/bot -t
🧪 BOT TEST

✅ Cache — wrote and read 256 KB (3 ms)
✅ Disk — 48.2 GB free (62%)
✅ SQLite database — intact (2 ms)
✅ WhatsApp — CONNECTED (180 ms)
✅ DNS — web.whatsapp.com → 157.240.0.60 (14 ms)
✅ Internet — HTTP 200 (96 ms)
❌ E-mail (SMTP) — Invalid login: 535 5.7.0 (#AUTH005) Too many bad auth attempts.
➖ E-mail (IMAP) — not configured (QRCODE_EMAIL_IMAP_HOST)
✅ Chromium — Chromium 131.0.6778.204
✅ yt-dlp — 2026.10.01
✅ ffmpeg — 7.1.1
✅ Speed — ↓ 92.4 Mbps · ↑ 21.8 Mbps

❌ 1 of 11 failed
```

- **Cache**: writes, reads and deletes a 256 KB file in the cache directory. **Disk**: ❌ with less
  than 500 MB free.
- **WhatsApp**: the connection state (`CONNECTED`). **DNS** and **Internet**: resolve and open
  `web.whatsapp.com`.
- **Speed**: downloads 8 MB and uploads 1 MB on `speed.cloudflare.com`; ❌ on error or below
  1 Mbps. It runs last, alone, and the first reply (`🧪 Testing... (the internet speed test takes a few seconds)`) warns that it takes a while.
- **E-mail (SMTP)**: only logs in, sends nothing; ➖ if SMTP isn't configured. If the login failed
  recently (`EAUTH`), the test doesn't try again during the 30-minute pause, so it doesn't extend the
  provider's block.
- **E-mail (IMAP)**: connects and logs in, touches nothing; ➖ if there's no `QRCODE_EMAIL_IMAP_HOST`.
- **Chromium**, **yt-dlp**, **ffmpeg** and **faster-whisper**: run `--version` (faster-whisper: loads the module); ❌ if the program doesn't respond.
- A test that hangs (20 s) or throws an error becomes ❌ with the reason, without taking down the
  others.

## Cleaning the email

The bot sends emails (QR Code, alerts, `/cron`...) and they pile up in the mailbox. `-flush-email`
counts and deletes **only the bot's**: `[ZapBot]` in the subject (the replies to them too), in the
Inbox, Sent, Drafts and Trash. The rest of the mailbox stays.

```text
/bot -fe
📧 Mailbox: 205 [ZapBot] messages (Inbox 3 · Sent 128 · Draft 74 · Trash 0)
💡 /bot -fe -yes deletes them (only them: the rest of the mailbox stays)

/bot -fe -yes
⏳ Cleaning the mailbox, please wait.        (edited when done)
🧹 Mailbox cleaned: 205 [ZapBot] messages deleted (Inbox 3 · Sent 128 · Draft 74 · Trash 0)
```

- Without `-yes`, it only counts (read-only); with `-yes`, it deletes them for good. Only the owner
  deletes.
- It only works with `QRCODE_EMAIL_IMAP_HOST` in `config/default.env` (e.g.: `imap.mail.yahoo.com`); without
  it the bot warns that it isn't configured. The login is the SMTP one (`QRCODE_EMAIL_SMTP_USER` and
  `_PASS`). The connection is IMAP with SSL (port 993). It's IMAP because POP3 only sees the inbox,
  with no Sent or Trash.
- The folders are found by the server's `\Sent`/`\Trash` attribute or, without it, by the common name
  (`Sent`, `Sent Items`, `[Gmail]/Trash`, `Lixeira`...).

## System information

`/bot -info` (or `-i`) shows the versions of what the bot uses and where it's running: useful to know
if the image needs to be rebuilt (`yt-dlp`, for example, changes often) and to report a problem. It
also warns when there's a new version of `yt-dlp` and `whatsapp-web.js`.

```text
/bot -i
ℹ️ ZapBot 1.0.31 (devel) · system information

🤖 Bot
• ZapBot: 1.0.31 (devel) (git+7a89b92/HEAD)
• Node.js: v24.9.0 (V8 13.6.233.10-node.27)
• whatsapp-web.js: 1.34.7 (commit 58ddf15) · ✅ the latest · ⬆️ 1 new commit on main
• WhatsApp Web: 2.3000.1027123456
• SQLite: 3.50.4

🧰 Programs
• Chromium: Chromium 141.0.7390.54
• yt-dlp: 2026.09.21 · ⬆️ new: 2026.9.30
• ffmpeg: 7.1.1
• ffprobe: 7.1.1
• Python: 3.13.5
• faster-whisper: 1.0.2 (model large-v3) · stt.py 2.0.0
• Piper: 1.8.0 (voices pt_PT-tugão-medium, en_US-lessac-high) · tts.py 2.0.0
• Tesseract: 5.5.0 (por+eng)
• pdftotext: 25.03.0

🖥️ System
• Linux 9f2c1a7d3e4b 6.8.0-85-generic #85-Ubuntu SMP x86_64 Linux
• Host: 9f2c1a7d3e4b (Docker)
• CPU: 4× Intel(R) Core(TM) i5-8500T CPU @ 2.10GHz · load 0.32 · 0.41 · 0.38
• Memory: 2.10 GB of 7.66 GB in use · the bot uses 412.30 MB
• Uptime: system for 12 days, 3 hours · bot for 2 days, 1 hour (PID 1)
```

- **ZapBot** shows the commit and the tag that are running (`git+4465374/vX.Y.Z`; outside a release,
  `(devel)` and `/HEAD`), recorded in the image on every `docker compose build` (see
  [`/version`](version.md)).
- **WhatsApp Web** is the version WhatsApp is serving to the bot (only shows when connected);
  **Chromium** comes from Puppeteer's browser, or from the binary when it hasn't connected yet.
- **New versions**: `yt-dlp` is compared with the latest on
  [PyPI](https://pypi.org/project/yt-dlp/), and `whatsapp-web.js` with the latest release on
  [GitHub](https://github.com/wwebjs/whatsapp-web.js/releases). Since the bot uses a pinned commit of
  `main` (in `package.json`), the new commits on `main` after it also show up. The lookups are cached
  for 6 h; without internet (or with the API down), the line comes out without the note. To update
  `yt-dlp`, change `YT_DLP_VERSION` in `docker/app/Dockerfile` and rebuild the image.
- A program that doesn't respond in 5 s (or doesn't exist, like `yt-dlp` outside Docker) shows up as
  _not found_.
- **Load** is the average number of processes in the system queue over 1, 5 and 15 minutes.

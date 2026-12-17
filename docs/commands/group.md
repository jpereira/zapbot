# `/group` · admin

## Group namespace

Use `/g <action>`, `/g.<action>` or `/group <action>`. Run `/g -h` to see the actions available
to you, or `/g members -h` for help with one action. A unique prefix of at least two characters
works with either spelling. If several actions match, the bot lists the ones you can use.

```text
/g members
/g.members
/g.mem
/g invite -revoke
/g.warn spam
```

- Current group settings: `info`, `name`, `desc`, `photo`, `remove-photo`, `admins`, `send`,
  `edit` and `add`. Example: `/g send admins -for 30m`.
- Members and moderation: `members`, `invite`, `promote`, `demote`, `warn`, `antilink`,
  `antibadword`, `antitag`, `welcome`, `goodbye` and `mention-all`.
- Account participation: `join`, `leave` and `list`.

Each action keeps the permissions of the corresponding command. Use the full name when
delegating an action, for example `/bot +u +cmd /g.members`. Replying to a message still selects
its author for actions that accept replies, such as `/g.warn spam`. The `/group` option syntax
and standalone commands remain available.

Role `admin`: only you and the extra admins. You or an admin can grant it to a person or group with
`/bot +u +cmd /group` ([Delegating](index.md#delegating-an-admin-command)).

In a group, or in your private chat with the group first (`/group /Family/ ...`, as in the section below).
**Shows and changes the group** where you typed it: name, description, photo and who can send messages, edit
the info and add people. To change anything, **your account has to be an admin of the group**. The invite link
is in [`/invite`](invite.md).

| Option | Value | Description |
|---|---|---|
| `-info`, `-i` | | The info of the group (the same as `/group` with nothing) |
| `-admins`, `-a` | | Lists the admins (👑 creator, ⭐ admin) |
| `-name` | `<text>` | Changes the group name. It runs to the end of the command (may have spaces) |
| `-desc` | `[text]` | Changes the description. With no text, clears it |
| `-pic` | `[url]` | Sets the group photo from the image you reply to, the one sent with `/group -pic` as the caption, or an image URL (jpg, png or webp, up to 5 MB) |
| `-rmpic`, `-rp` | | Removes the group photo |
| `-send` | `<admins\|all>` | Who can send messages: `admins` closes the group for the others |
| `-edit` | `<admins\|all>` | Who can change the name, description and photo |
| `-add` | `<admins\|all\|people...>` | admins or all: who can add people to the group. Anything else: the people to add; whoever does not allow it gets the invite |
| `-kick` | `<people...>` | Removes people from the group (replying: whoever wrote it); the creator and the bot stay |
| `-for` | `<time>` | With `-send admins`: closes only for that time (`30m`, `2h`, `1d`, `1h30m`) |

```text
/group
/group -admins
/group -name L200 Friends
/group -desc Rules: be nice, no spam
/group -desc                              → clears the description
(replying to a photo)  /group -pic
/group -rmpic
/group -send admins                       → only admins talk
/group -send admins -for 30m              → closes and reopens by itself in 30 minutes
/group -send all                          → everyone talks again
/group -edit admins -add admins           → several at once
```

## From the private chat

Every group action also works in your private chat with the bot: the group goes first, as `/Name/`, `"Name"`,
its id (`...@g.us`) or `#N` of `/g.list`. The permissions are the ones of that group: someone who is not an admin of
the bot must be a member of it.

```text
/g.list                                    → your groups, numbered (👑: the bot is an admin there)
/g.list admin                              → only the ones where the bot is an admin
/g.promote /Family/ $ME                    → you, admin of Family ($ME, @ME, me: whoever typed)
/g.add #2 +5521999990000 /Maria Silva/     → adds people (a 403 sends them the invite instead)
/g.kick #2 /Carlos Lima/                   → removes (never the creator or the bot)
/g.photo #2 https://example.com/logo.png   → the photo from a link (jpg, png or webp, up to 5 MB)
/g.welcome #2 -t                           → the welcome as the group would get it, with you in {name}
/leave #3                                  → leaves group 3 of the list
```

Inside a group the `#N` is not needed (and is refused): `/g.desc New rules`. `/join` and `/leave` take no group
first (`/leave #N` is its own). The numbers of `/g.list` are kept per person, so two admins do not mix them.

## The info

```text
/group
👥 L200 Friends
👤 24 members · ⭐ 3 admins
👑 Creator: +5521999999999 - Jorge Pereira
📅 Created on 03/15/2024 10:30

📝 Rules: be nice, no spam

💬 Send messages: everyone
✏️ Edit the group info: only admins
➕ Add people: only admins
🤖 Your account is an admin
```

## Closing for a while

`/group -send admins -for 30m` closes the group (only admins send) and **reopens it by itself**, saying
`🔓 The group is open again`. The time is saved in the database, so it works even if the bot restarts in the
middle: on the next check (every 30 seconds) it reopens whatever is overdue. `/group -send all` before
that cancels the schedule.

```text
/group -send admins -for 1h
🔒 Only admins can send messages. It reopens by itself on 11/17 16:30.
```

## Notes

- `-name` and `-desc` take the rest of the command as the text, so use one at a time.
- If WhatsApp refuses a change, the reply says which one (`❌ WhatsApp refused -name (is your account an
  admin?)`) and the others still run.
- Showing the info or the admins (`-info`, `-admins`) doesn't need your account to be an admin.
- Disappearing messages (24 h, 7 d) are not in the list: `whatsapp-web.js` has no call for them.

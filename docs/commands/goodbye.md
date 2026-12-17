# `/goodbye` · admin

Role `admin`: only you and the extra admins. You or an admin can grant it to a person or group with
`/bot +u +cmd /goodbye` ([Delegating](index.md#delegating-an-admin-command)).

In a group, or in your private chat with the group first (`/goodbye /Family/ ...`, as in
[`/group`](group.md#from-the-private-chat)). The message the bot sends in private to whoever leaves the group
(or is removed): it doesn't go to the group, the person is no longer there. It is **per group**, and it only
exists where you turned it on. See also [`/welcome`](welcome.md).

```text
/goodbye [-on|-off|-test|-t] [<text>]
```

| Option | Value | Description |
|---|---|---|
| *(none)* | `[<text>]` | The message (up to 1000 characters, it can have several lines). With it, turns the message on in this group. Without it, shows the current one |
| `-on` | | Turns it on with the default text |
| `-off` | | Turns it off in this group |
| `-test`, `-t` | | Sends the message as it would look, with you in place of whoever leaves, using the text you gave or the current one |

```text
/goodbye                         → shows this group's message
/goodbye Bye {name}, thanks for being in {group}! 👋
/goodbye -on                     → the default text
/goodbye -t                   → preview
/goodbye -off                    → turns it off
```

- `{name}` is the person and `{group}`, the group name. In the message, `{name}` becomes the person's name in your address book (or the number).
- The default text is `👋 {name}, you left {group}. Come back anytime!` (in the language of `zapbot.lang`).
- The bot's own account entering a group doesn't trigger it.
- It depends on the WhatsApp events of the account, so it works in the groups where your account
  is a member.

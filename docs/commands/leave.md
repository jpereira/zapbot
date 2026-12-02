# `/leave` · admin

Leaves one or more WhatsApp groups. With nothing, lists the groups you're in, numbered. To come back,
you need a new invite ([`/join`](join.md)).

![Demo of /leave](../assets/demo/04-join-leave.gif)

```text
/leave <group|no.>... or  /leave -l  or  /leave -d [-yes]
```

| Option | Value | Description |
|---|---|---|
| *(none)* | `<group\|no.>...` | The groups, separated by space or comma, by name or part of it, like in `-to` ([Destinations](index.md#destinations-contact-group-number-or-email); if several fit: you choose from the list), or by the no. from the last `-l` list (name with spaces between `/.../` or quotes; loose words, with no no., slashes or quotes, are a single name) |
| `-list`, `-l` | | Lists the groups you're in (same as `/leave` with nothing) |
| `-delete`, `-d` | | Lists the groups you already left, which stay in the chat list, read-only |
| `-yes`, `-y` | | With `-d`, deletes the chats of all those groups (the history goes away, no way back) |
| `-verbose`, `-v` | | With `-d`, every group with what WhatsApp says of it (read-only, still a member, participants, ended): 🚪 left, 👥 still yours |

```text
/leave -l
👥 *GROUPS* (7)

1. 🍕 Friday night pizza · 9 participants
2. 📚 Book club · 14 participants
3. 🏔️ Trail crew 2026 · 38 participants
4. Neighborhood association · 212 participants
5. Surprise party for Ana · 1 participant
6. Old friends
7. Work · 40 participants

💡 *Tips*
/join <link> joins
/leave <no.|name> leaves

/leave 7
👋 Left 👥 Work

/leave 2 1 /Group L200/  → several at once
```

- The numbers are from the last list you saw. A number outside it:
  `❌ No. 9 is out of the list; see the groups with /leave -l.`
- A failure doesn't hold up the others: each one that fails gets its own line
  (`❌ I could not leave 👥 <group>: <reason>.`).
- Leaving several, the confirmation lists the groups (`👋 Left 2 groups:`).

When leaving the very group where the command was given, the confirmation may not arrive (you're no
longer there).

## Groups you already left

Whoever leaves a group (with `/leave`, on the phone, or is removed) keeps its chat in the list,
read-only. They don't show in `/leave -l`. `-d` lists those groups, and `-d -yes` deletes all those
chats:

```text
/leave -d
👥 *GROUPS YOU LEFT* (2)

1. Old friends
2. Ana's surprise party

💡 *Tips*
/leave -d -yes deletes all these chats (no way back)

/leave -d -yes
🗑️ Deleted 2 group chats:
👥 Old friends
👥 Ana's surprise party
```

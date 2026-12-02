# `/for` · admin

Runs **one command for each person of a list**, one after the other: each command answers as if you had typed it.
With `-status`, it first shows what will run and, at the end, a summary (✅/❌ per person).
In a group, `$MEMBERS` is everyone; a list of @mentions, `/names/` and +numbers works anywhere.

```text
/for [-status|-s] [-dry|-d] [-stop] $u in <people> [-skip <people>]; do <command with $u>; done
/for [-status|-s] [-dry|-d] [-stop] <people> do <command with $u>
/for [-status|-s] [-dry|-d] [-stop] <command with $u>     (in a group: everyone in it)
```

| Option | Value | Description |
|---|---|---|
| `-status`, `-s` | | Shows what will run (one command per person) and, at the end, the ✅/❌ of each person |
| `-dry`, `-d` | | Only shows the commands, one per person, without running them |
| `-stop` | | Stops at the first person whose command fails (by default it carries on) |
| `-skip` | people | At the end of the list: who is left out (`$ADMINS`, `@mention`, `+number`, `"Name"`, `/regex/`) |

```text
/for /profile $u                                       → no list: $u is everyone in the group
/for /profile $a                                       → no list: $a is only the admins
/for @ana /Beto Silva/ +5521922222222 do /whois $u     → a list: $u is each person of it
/for $p in $USERS; do /profile $p; done                → like bash: the variable is named
/for -dry $ADMINS do /demote $u                        → shows what it would do, runs nothing
/for $A do /whois $u                                   → $A is $ADMINS ($M, $MEN and $R too)
/for /me Hi $u                                         → in the group, mentioning each one (the blue link)
/for /me Hi $u.name ($u.num)                           → the name and the number, as plain text
/for $MENTIONED do /profile $u | /sticker -tts hi      → each round can be a pipe
```

Like bash, a line break works as `;`, so it can go on several lines (the `;` before `done` is optional):

```text
/for $t in $USERS; do
  /me Hi $t
done
```

**Several commands for each person**, in order: one per line, or separated by `;` on the same line. A `;` inside a
text (`/me Hi; all good?`) stays text. Every command is checked before anything runs.

```text
/for $t in $USERS; do
  /profile $t
  /me Hi $t, welcome!
done

/for $A do /profile $u; /me Hi $u
```

## Conditions: `if`, `else` and `-skip`, like bash

The body of `/for` works **like bash**: `if $u <operator> <what>; then … else … fi`. The `else` is optional; without
it, who does not fall in the `if` gets nothing (and is not in the round).

| Operator | Example | Who is in |
|---|---|---|
| `=~` | `if $u =~ carlos\|maria; then` | the **name** matches the regex (no case or accents) |
| `!~` | `if $u !~ ^jo; then` | the name does **not** match the regex |
| `==` | `if $u == @ana "Beto" +5521…; then` | the person is **one of these** |
| `!=` | `if $u != $ADMINS; then` | the person is **none** of these |

- With `=~`/`!~`, the regex goes like in bash, without slashes (`=~ ^jo`); `/slashes/` work too. `~=` is taken as `=~`.
- With `==`/`!=`, the list takes `$ADMINS` (and the other lists), `@mention`, `+number`, `"Name"` (the exact name)
  and a `/regex/` on the name. Unlike the list of `/for`, here a `/regex/` does not ask "which?": it takes all that match.
- **`-skip <people>`** at the end of the list leaves people out with no `if` (the same items as `==`).

The examples are on several lines to read better. **All of it also works on a single line**, separated by `;` like
in bash: `/for $u in $USERS; do if $u =~ ana; then /me hi $u; else /me bye $u; fi; done`.

**Everyone but Carlos and Maria:**

```text
/for $cu in $USERS; do
  if $cu =~ carlos|maria; then
    /me Not you two
  else
    /me screw you $cu
  fi
done
```

**Good morning only to the family, by the name:**

```text
/for $p in $USERS; do
  if $p =~ ^(mom|dad|grandma|aunt) ; then
    /me Good morning, $p.name ❤️
  fi
done
```

**The kitty: who paid gets a ✅, the rest is charged with a talking sticker:**

```text
/for $p in $USERS; do
  if $p == @beto "Ana" +5521977776666; then
    /me $p already paid ✅
  else
    /sticker -tts -gpt -v onyx $p.name, where are my 20 bucks?
  fi
done
```

**Birthday: congratulations for one, a heads-up for the rest:**

```text
/for $p in $USERS; do
  if $p == +5521999998888; then
    /me Happy birthday, $p! 🎂
    /sticker -tts happy birthday to you
  else
    /me $p, say happy birthday to our friend
  fi
done
```

**Only the regular members (not admins) get told off:**

```text
/for $p in $USERS; do
  if $p != $ADMINS; then
    /me $p, only admins may rename the group 😤
  fi
done
```

**Whoever is not the author of the replied message is called to read it:**

```text
/for $p in $USERS; do
  if $p != $REPLY; then
    /me $p, read the message above 👆
  fi
done
```

**Two `if`s in a row (an `if` inside another does not work):**

```text
/for $p in $USERS; do
  /me Roll call: $p
  if $p == $ADMINS; then
    /me 🫡 admin here
  fi
  if $p =~ smith$; then
    /me 👨‍👩‍👧 one more Smith
  fi
done
```

**`-skip`: everyone but a few, with no `if`:**

```text
/for $p in $USERS -skip /carlos|maria/ @beto; do
  /me screw you $p
done

/for $p in $USERS -skip $ADMINS; do
  /me $p, last chance to pay for the kitty
done

/for /profile $u -skip "Jorge" +5521911112222
```

**`-skip` and `if` together, tested first with `-dry`:**

```text
/for -dry $p in $USERS -skip $ADMINS; do
  if $p =~ carlos|maria; then
    /me Not you two
  else
    /me screw you $p
  fi
done
```

`-dry` shows the commands of each person, with the `if` already decided, without running anything.

## The people

| In the list | Who |
|---|---|
| `$USERS`, `$U`, `$MEMBERS`, `$M` | Everyone in the group, **without the bot and you** (`$MEMBERS[*]` works too) |
| `$ADMINS`, `$A` | The group's admins, without the bot and you |
| `$MENTIONED`, `$MEN` | The @ marked in the message itself |
| `$REPLY`, `$R` | The people of the replied message: who wrote it, its @ and the +numbers in its text |
| `@mention`, `/name/`, `+number` | Like in the other commands; a `/name/` that matches several contacts asks which |

Each person comes once, in the order of the list. `$MEMBERS` and `$ADMINS` only exist in a group.

**With no list** (`/for /profile $u`: straight a command, no `do`), in a group, **the variable says who**:
`$u` (or `$user`) is everyone in it, `$a` (or `$admin`) only the admins. In a private chat there is no implicit list; `/for -dry /profile $u` shows who would be in it.

## In the command

| In the command | Becomes |
|---|---|
| `$u` | The **@mention** of the person: in a message (`/me Hi $u`) it is the blue link WhatsApp makes, and a command that takes a person (`/profile $u`) finds them by it |
| `$u.name` | The **name**, as plain text |
| `$u.num` | The **+number**, as plain text |

- `$user`, `$a` and `$admin` work as `$u` (with no list, `$a` and `$admin` also pick only the admins), and
  `${u}` too. The bash form picks the variable name: `/for $p in ...; do /whois $p; done`.
- A command without the variable is refused: every round would be the same.
- Each round can be a **pipe** (`/profile $u | /sticker -tts hi`), and it runs like a [`/batch`](batch.md)
  block: an alias works, and what the command sends besides text (a photo, a sticker) goes to the chat.

## Safety

- The admins and the owner use it, and **it can be given to a user** with `/bot +cmd /for`. Each round (and each
  stage of a pipe) is checked like a typed command: a user only runs the commands they can use, and an
  owner-only command stays yours. The check happens **once, before any round**: if a command (or a stage of
  the pipe) is missing, one warning (`🔒 No permission for /x. /for did not run for anyone.`) and nothing runs, not
  even for the first person. `-dry` tells it too.
- **It runs with no question.** To see who is in it before, `-dry`; to see the plan and the result, `-status`.
- At most `for.maxPeople` people (default 50), with `for.pauseSeconds` between the rounds (default 2 s), so
  WhatsApp isn't flooded. See [settings](../settings.md).
- A `/for` or `/batch` inside another one is refused, also in a branch of an `if`, a stage of a pipe or an alias.
- **Against floods and abuse**, before any round: at most 10 commands per person, 10 `if`s, 500 commands in all and
  4000 characters in the body. A long regex (over 200 characters) or one with catastrophic backtracking (`(a+)+`) is
  refused, and the others run in a worker with a deadline, without freezing the bot. **Every branch** is checked,
  even an `else` nobody takes: a permission missing in one of them, and nothing runs.

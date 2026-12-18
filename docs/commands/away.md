# `/away` · admin

The automatic reply while you are away, like the vacation reply of an email client. From the start
(none: now) to the end (none: until `-off`), whoever writes to you in private, or mentions you in a
group, gets your text. **Every message of the period is kept**, answered or not: the web page
🏖️ Away and `/away -inbox` show them all.

```text
/away [start] [end] [text]
/away -off|-edit|-every|-skip|-groups|-contacts|-forward|-forward-only|-forward-reply|-digest|-digest-to|-urgent|-about|-header|-repeat|-inbox|-test|-history <...>
```

```text
/away 20/12 05/01 I am on vacation, back {return}. Urgent? Reply URGENT.
/away 05/01 18h Traveling, I will reply when I am back.   → no start: from now
/away +2h In a meeting, back {return}.
/away                                                     → the status
/away -off                                                → ends now
```

Two dates are the start and the end, one is the end, none starts now with no end. A date without a
time is the start of that day: as the end, it is the day you are back. The text takes `{name}` (the
first name of who wrote), `{return}` (`on 05/01 (in 3 days)`) and `{until}` (the date and time it
ends). Without a text, a default one.

| Option | Value | Description |
|---|---|---|
| `-off` | | Ends now: the about comes back, the summary comes to your private chat and the final digest goes by email |
| `-edit` | `<text>` | Changes the text, keeping the period |
| `-every` | `<time\|once>` | At most one reply per person (per chat) every `30m`, `1h`, `4h`, `1d`; `once`: one in the whole period. Default: `away.everyMinutes` (1 h) |
| `-skip` | `<people/groups...\|-rm ...\|off>` | Never answers nor forwards these; their messages are only kept |
| `-groups` | `<groups...\|all>` | In a group only a mention of you is answered: with a list, only in these groups |
| `-contacts` | `<on\|off>` | `on`: in private, only your saved contacts get the reply |
| `-forward` | `<people/groups/emails...\|off>` | Who covers for you: what arrives also goes to them (an email gathers the messages) |
| `-forward-only` | `<all\|private\|mentions\|groups\|urgent>` | What is forwarded, several with commas. Default: `private,mentions`; an urgent one always goes |
| `-forward-reply` | `<on\|off>` | `on` (default): a reply on a forwarded message goes to the person, from your account |
| `-digest` | `<daily\|end\|off\|now>` | The digest by email: every day at `away.digestHour` and at the end, only at the end, none; `now` sends one now |
| `-digest-to` | `<email\|off>` | Where the digest goes (default: `QRCODE_EMAIL_SMTP_TO`) |
| `-urgent` | `<word\|off>` | The urgent word (default: `away.urgentWord`, or `URGENT`/`URGENTE`) |
| `-about` | `<text\|off>` | Your WhatsApp about while the reply is on; it comes back at the end |
| `-header` | `<on\|text\|off>` | A line on top of the reply telling it is automatic (on: "🤖 *AUTOMATIC MESSAGE*") |
| `-repeat`, `-r` | `<days> <from> <to> [text]` | Repeats every listed day (`daily`, `weekdays`, `weekend`, `mon,wed`), from one time to the other; the same time twice (`0h 0h`) is the whole day |
| `-inbox` | `[no.]` | What arrived, one line per conversation; with the number, its messages |
| `-test` | `<person\|group>` | What this person would get (or why not), sending nothing |
| `-history` | | The past periods, with their numbers |

## No flood: one reply per person per hour

The reply to a person comes back only an hour after the last one (`-every`, setting
`away.everyMinutes`):

```text
01:00  Ana: hi             → 🤖 answered
01:05  Ana: there?         → ⏭️ kept, no reply
 ...   (+98 messages)      → ⏭️ kept, no reply
02:00  Ana: good morning   → 🤖 answered again
```

In a group, it counts per person and per group. Besides, at most `away.maxPerMinute` sends a
minute. Only the reply is silenced: the messages are kept and still forwarded.

## Who gets the reply

| Where | Answered | Never |
|---|---|---|
| Private | any message, respecting `-every` | `-skip`, the status, channels, broadcasts, commands (`/...`) |
| Group | only a mention (`@` or a reply to your message), in the `-groups` ones | `-skip`, messages without a mention |

## Urgent

Whoever writes the urgent word (`URGENTE`, `URGENT`... the words of every language count) in private,
or in a mention, reaches you even with the reply silenced: the message comes to your private chat,
by email ([email alerts](../emails.md)) and to the phone (web push, 🚨 kind), goes to whoever covers
for you, and the person gets `✅ I told them now`.

## Forwarding and digests

`-forward` sends what arrives to whoever covers for you, with the origin
(`↪️ *Ana* (private) · 14:32`). An email destination gathers the messages like
[`/bot +f`](bot.md). When the substitute replies on a forwarded message, the reply goes to the
person.

The digest is one email, a single card: the counts, the urgent ones first, then each conversation
(private, mentions, groups only counted), with one line of AI summary when `away.digestAi` is on and
there is an OpenAI key. It goes every day at `away.digestHour` and at the end (`-digest`), and a day
without news sends nothing. When the away ends, the summary also comes to your private chat.

## Out of office hours

```text
/away -r weekdays 19h 8h Out of office hours, I reply tomorrow from 8h.
/away -r weekend 0h 0h Weekend, I reply on Monday.       → the whole Saturday and Sunday
/away -r off
```

`19h 8h` crosses the night: Monday 19:00 to Tuesday 08:00. With an end, the reply only goes inside
both the period and the hours; a repetition that never falls inside the period (an away from 08:35
to 08:40 repeating 19h → 8h) is refused, on the web too.

## The automatic message notice

```text
/away -header on                       → 🤖 *AUTOMATIC MESSAGE* on top of the reply
/away -header ⚠️ Automatic reply       → a text of yours
/away -header off
```

```text
🤖 *AUTOMATIC MESSAGE*

Hi Ana! I am on vacation and back on 05/01 (in 3 days). I will answer as soon as I can.
```

The urgent ack (`✅ I told them now`) carries it too, and `/away -test` shows it.

## On the web

The 🏖️ Away page has the status (with the counts and the rules), the inbox with every message of the
period (🤖 answered, ⏭️ no reply and why, ↪️ forwarded, 🚨 urgent; filters, open the chat,
🧠 summarize, ✅ seen) and the past periods. See [the web interface](../web.md#away).

![The Away page](../assets/web/away.png)

The form is in sections, with one line on top telling in plain words what the away will do:

- **⏰ When**: ⚡ *Always* (from now until you turn it off), 🗓️ *Until a date* (with quick ends:
  today 18:00, tomorrow 08:00, Monday 08:00, +3 days, +1 week) or 🌙 *Out of hours* (the days as
  buttons, the hours or the whole day, and an optional end);
- **💬 Message**: ready texts (vacation, after hours, traveling, focus), the automatic message notice,
  the variables a click away and the bubble as Ana gets it;
- **👥 Who gets it**, **↪️ Forward**, **📬 Digest by email** and **⚙️ More** (urgent word, about).

![The Away form](../assets/web/away-form.png)

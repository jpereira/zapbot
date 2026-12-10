# `/flow` · admin

🤖 The automatic service: flows answer whoever writes to the bot like the service of a company ("Type 1 for
Sales"), with questions, a human agent (the conversation mirrored to them), forwards, tags, leads, a webhook and
statistics. They are made, tested and measured in the [web interface](../flows.md) (**Flows**); here you list
them, turn them on and off, test one in your private chat, see the numbers and the queue of a human.

| Option | Description |
|---|---|
| *(none)* | The same as `-list` |
| `-list`, `-l` | The flows: on (🟢) or off, the trigger, the conversations of today, open now and with a human |
| `-on` | Turns a flow on, by its name or `#id`. Only one is on at a time: the others go off, and the reply says which |
| `-off` | Turns a flow off: the open conversations of it go on until they end |
| `-test`, `-t` | Runs the flow in your private chat as if you were a customer (even off); never counted in the statistics. `exit` ends it |
| `-stats`, `-s` | The numbers of the last days (default 7): conversations, ended, expired, to a human, the options chosen, how far people went, the rating, the agents |
| `-queue`, `-q` | The conversations with a human now and the open bridges: who, since when, who took it |
| `-close`, `-c` | Ends the conversation of a contact (with a human or not) and closes its bridge |
| `-reset`, `-r` | The same, and undoes the "stop" (opt-out) of the contact |
| `+direct`, `-direct`, `+d`, `-d` | The direct contacts, people the flows never answer: `+direct` adds, `-direct` takes out, alone (or `list`) shows them |

```text
/flow -l
/flow -on Sales
/flow -off #2
/flow -test Support
/flow -stats Sales 30
/flow -q
/flow -close +5521999999999
/flow -reset @Fulano
/flow +direct /Maria Silva/
/flow -direct +5521999990000
```

In a conversation, the customer types `0` for the menu again, `#` for a human, `exit` to end it, and `stop` to
opt out for good (the words are set per flow and in `flows.optOutWords`). You and the admins never fall into a
flow by chance: only `-test` puts you in one.

The admins use `/flow` too. An admin's `-test` runs in their own private chat with the bot (never in a group nor
in yours), and `-reset` stays with the owner: whoever asked to stop is not written to again because of an admin.

Everything about how a flow works is in [Automatic service](../flows.md).

**Direct contacts** (`flows.direct`): a supplier, the family, a friend who writes to the business number. Their
messages go on as if there were no flow (the commands too), and the log says which flow was skipped, once every
10 minutes per chat:

```text
📵 Your contact Maria Silva (+55219****0000) is on the direct contact list. Ignoring the flow "Sales".
```

The same list is in the web, at the bottom of **Flows**, and in `/set flows.direct`.

```text
/flow -stats Sales
📊 *Sales* · last 7 days

💬 42 conversations · ✅ 30 ended (71%) · ⏳ 6 expired · 🚪 2 left · 🙋 4 to a human · 🟢 1 open
⏱️ average 3 min · 📇 18 leads
⭐ 4.6 (12 ratings)
```

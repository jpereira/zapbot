# Automatic service

🤖 **Flows** answer whoever writes to the bot like the service of a company: a menu ("Type 1 for Sales"),
questions with the answer checked, files, a human agent with the conversation mirrored to them, forwards, tags,
leads, a webhook, an AI that answers from your FAQ, and statistics of all of it. They are made and tested in the
[web interface](web.md) (🤖 **Flows**) and followed in WhatsApp with [`/flow`](commands/flow.md).

A flow has a **trigger** (when it starts), **steps** (what it sends, asks and does) and **settings** (business
hours, shortcuts, expiry). Each conversation going through a flow is a **session**: the step it waits at, the
**variables** it collected and its status. Every step is recorded, and that is where the statistics come from.

## How a message goes

A message that is not a command goes, in this order:

1. A **reply of an agent** to a mirrored message (the bridge) goes to the customer.
2. The open **bridges** of the chat get a copy of the customer's message.
3. A chat with an **open session** answers the step it waits at (with a human: the bot stays quiet).
4. The **rule** flows that match run (forward, mirror, tag, notify…), without a session.
5. The first **conversation** flow whose trigger matches (the lower priority first) opens a session.

You (the owner) and the admins never fall into a flow by chance: only [`/flow -test`](commands/flow.md) puts you
in one (or the flow setting *Also for the admins*). The bot's own commands are never answered by a flow.

## Kinds of flow

| Kind | What it does |
|---|---|
| 💬 Conversation | Opens a session: sends, asks and **waits** for the answers, until it ends, expires or the customer leaves |
| ⚡ Rule | Runs **at once** on each matching message and never waits: forward photos to a group, mirror the VIPs to you, tag who wrote "invoice". A step that would ask something ends it |

## The trigger

| Field | What |
|---|---|
| Any message | Every message of the chats below starts it |
| The first message | The first message a contact ever sends to the bot |
| Words | One of the words in the message (accents and case do not matter); *the whole message* makes it exact |
| Regex | `/pre(ç\|c)o/i`; a risky one (catastrophic backtracking) is refused |
| Kind of message | Photo, video, audio, voice note, document, sticker, location (with no words, any message of that kind) |
| From | Anyone, who is not in your contacts, your contacts, or these people |
| Where | Private chats, groups (only with *Also in groups* in the settings) or both; only some groups |
| When | Always, in the business hours or out of them (the settings say the hours, Brasília time) |
| Tags | Only contacts with one of the tags (the 🏷️ action puts them) |

Who typed one of `flows.optOutWords` (`parar`, `stop`…) in a conversation is opted out: no flow starts for them again
until [`/flow -reset`](commands/flow.md).

## The steps

| Step | What it does |
|---|---|
| 💬 Message | Text and files (image, video, audio, PDF…), then the next step. **A/B variants**: one is picked at random and the statistics compare how many ended with each |
| 📋 Menu | The text and the options: `1, 2, 3` or `A, B, C` typed, or a **WhatsApp poll** (a tap). Each option goes to a step; *also accepts* takes synonyms ("sales", "buy"). The answer can go to a variable |
| ❓ Question | Asks and checks the answer (any text, a number, an email, a phone, a CEP, a CPF, a date, yes or no, a regex); the answer goes to a variable |
| ⭐ Rating | 1 to 5; the statistics show the average and the distribution |
| 🧠 AI | ChatGPT answers from your instructions and FAQ (the [`/gpt`](commands/gpt.md) key); the exit words (`#`) leave, and after N answers it goes on |
| 🔀 Condition | The first true rule wins: a variable (is, is not, contains, regex, greater, less, empty, filled), who sent, the hour, already came before, has a tag, at random (A/B) |
| ⚡ Action | See below |
| 🏁 End | The last message (and files); the session ends |

A menu, a question and a rating take **invalid answers**: the message of *when the answer is not valid* (and the menu
again); after N (3) of them it goes to the step of *then go to*, or to a human.

### The actions

| Action | What it does |
|---|---|
| 👤 Hand to a human | Tells the agents (or you) with a summary of the variables, and the bot stays quiet in the chat for `flows.humanHours`. **Mirror the conversation**: the customer's messages go to the agents, and what they reply goes back through the bot |
| ↪️ Forward | To people, groups or emails: a summary (the variables), a copy of the message (without "forwarded") or the message itself |
| 🔁 Mirror the conversation | Opens a bridge to the agents without handing over: 🔁 bridge (they answer through the bot) or 👁️ only a copy |
| 🔔 Notify | A text (with variables) to people, groups or emails |
| 🏷️ Tag / remove a tag | Tags of the contact, read by the triggers and the conditions |
| 📇 Save the lead | The variables of the session, exported as CSV in the web |
| ⏰ Remind me later | A [`/cron`](commands/cron.md) reminder in N minutes, with the summary |
| 🌐 Call a webhook | A `POST` with the session (see below); its answer can set variables and send a reply |
| ⚙️ Run a command | A command of the bot, as you (`/stocks USD`); its reply can go to the customer |
| ✏️ Set a variable | A value (with variables) in a variable |

## Variables

Every text takes `{name}`, `{first_name}`, `{number}`, `{flow}`, `{date}`, `{time}` and `{var.x}` (what a question,
a menu or the webhook saved). A `{/command}` in a text you wrote runs the command (the same as in
[`/cron`](commands/cron.md)); what the customer typed never runs anything (the braces are taken out of it).

## The customer's shortcuts

In a conversation: `0` shows the menu again (the first step), `#` calls a human (the first 👤 action of the flow,
with its agents and bridge), `exit` (`sair` in Portuguese) ends it. Each flow can change them. A session without an
answer for `flows.expireMinutes` (or the flow's own) closes, with a message.

## A human and the bridge

With *mirror the conversation*, each message of the customer arrives to the agents as `💬 *Name* (+number):`. An
agent **replies (reply)** to one of them and the text (or the file) goes to the customer through the bot: the
customer never sees the number of the agent. The first who replies takes it; the others are told
("✅ Ana took the conversation with Carlos") and a reply of theirs gets "🔒 Ana already took it". In a reply,
`#end` (`#fim`) closes the service (the customer is told) and `#bot` gives the conversation back to the bot.
You can be the agent: the messages come to your private chat. The queue is in the web and in `/flow -q`;
`/flow -close` ends one.

## The web

**🤖 Flows** lists them (on/off, the trigger, today, open, with a human, problems) with ＋ **New flow** from a
model (🛒 Sales, 🛠️ Support, ❓ FAQ with AI, 🌙 Out of hours, ↪️ Forward photos, 👁️ Mirror VIPs) or blank,
⬆ import, ⧉ duplicate, ⬇ export (`.json`), and the queue of a human. The editor has:

- **Steps** as **cards** (each one with its fields, the files attached, where each answer goes) or on a **canvas**:
  drag the steps; each arrow is a way out (an option, a rule, the invalid, the exit); *Arrange* lays them out.
- **Trigger** and **Settings** (business hours, shortcuts, expiry, admins, groups).
- The **simulator** beside it: the draft (even not saved) runs on the bot's engine and nothing is sent; what would
  happen outside (a forward, the webhook, a human) shows as a note. A poll shows as buttons.
- **Statistics**: conversations, ended, expired, left, to a human, the average time, the leads, the rating; per day
  and per hour; **how far they went** (each step, with its invalid answers: where people give up); the options
  chosen; the A/B variants; the agents (services, first reply, until closed).
- **Conversations** (each one with its steps and variables) and **Leads** (CSV).

🔎 *Check* and 💾 *Save* show the problems (a step that goes to one that does not exist, a menu without options…).

## The webhook

The 🌐 action sends a `POST` with `Content-Type: application/json`:

```json
{ "flow": { "id": 3, "name": "Sales" }, "session": 81, "chat": "5521999999999@c.us", "name": "Carlos",
  "number": "5521999999999", "vars": { "name": "Carlos", "email": "carlos@example.com" }, "at": 1764850000000 }
```

With `flows.webhookSecret`, it carries `X-ZapBot-Signature: sha256=<HMAC-SHA256 of the body>`. The answer can be
`{ "vars": { "status": "paid" }, "reply": "Your order is paid ✅" }`. The URL never reaches an internal address
(localhost, the LAN), and a redirect is not followed.

```js
const crypto = require('crypto');
const ok = (body, header, secret) => header === `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
```

## Care

- Flows only answer who wrote first; the bot does not start conversations.
- `flows.maxPerMinute` messages per chat each minute, `flows.typingMs` of "typing...", a chat that floods (another
  bot) is ignored for a while, a flow with more than 50 steps without waiting stops (a loop).
- Groups only with *Also in groups*; a mirror never mirrors the agents themselves.
- `flows.enabled false` turns everything off at once (the open conversations wait).

The flows, the sessions, the steps and the leads live in the database (the backup takes them); the files of the
steps, in `cache/flows` (the backup takes them too).

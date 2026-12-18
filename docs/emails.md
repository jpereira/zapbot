# Bot emails (QR Code and alerts)

The bot uses the same SMTP (`QRCODE_EMAIL_SMTP_*`) for:

- QR Code, when `QRCODE_EMAIL_ENABLE="true"` (if sending fails, the QR shows up in the terminal;
  see `QRCODE_EMAIL_FALLBACK_TERMINAL`);
- [operational alerts](#email-alerts), like crash, outage and reconnection;
- backups sent with [`/backup -s -to`](commands/backup.md#send-the-file) or through the
  destination set in `backup.to` for the daily backup;
- price alerts from `/stocks` and `/crypto`, position and fee alerts from `/defi`, and note alerts
  from [`/notes -alert`](commands/notes.md#alerts);
- `/watch` hits and `/bot -status` reports with an email destination.

The `email` destination uses `QRCODE_EMAIL_SMTP_TO`; `-to you@example.com` picks another address.

## Email from the web

The easiest way: **Settings › ✉️ Email** on the [web interface](web.md) (or *Set up the email* in the
[First steps](web.md#first-setup-in-a-few-clicks)). A button fills in the server of **Gmail, Yahoo, iCloud
or Zoho**; you type the login, the app password, the sender and who receives, and **🔌 Test the connection** checks
the SMTP login without sending anything (**✉️ Send a test email** sends one). It is saved in the database, as
the `zapbot.email.*` settings: **no file to edit, and it applies at once** (the SMTP is made again, no restart).

![The email on the web: a button per provider, the SMTP and the IMAP, and the test](assets/web/settings-mail.png)

| Setting | Variable in `config/default.env` |
|---|---|
| `zapbot.email.smtp.host`, `.smtp.port`, `.smtp.user`, `.smtp.pass` | `QRCODE_EMAIL_SMTP_HOST`, `_PORT`, `_USER`, `_PASS` |
| `zapbot.email.from`, `zapbot.email.to` | `QRCODE_EMAIL_SMTP_FROM`, `QRCODE_EMAIL_SMTP_TO` |
| `zapbot.email.antiphishing` | `QRCODE_EMAIL_SMTP_ANTIPHISHING` |
| `zapbot.email.imap.host` | `QRCODE_EMAIL_IMAP_HOST` |
| `zapbot.email.qr`, `zapbot.email.qrFallbackTerminal` | `QRCODE_EMAIL_ENABLE`, `QRCODE_EMAIL_FALLBACK_TERMINAL` |

**`config/default.env` wins.** A variable set there overrides its setting: on the web it shows as 🔧 (read-only), and the
start says which ones:

```text
[2026-11-26 19:40:12] [!] Overriding db mail settings by local env: QRCODE_EMAIL_SMTP_HOST, QRCODE_EMAIL_SMTP_USER (config/default.env wins over /set zapbot.email.*)
```

**Or let the database win:** the switch *Use the ones of this page (ignore config/default.env)*, in the email step of the
setup and in Settings › Email, turns on `zapbot.email.overrideEnv`; it applies at once, and the start says it:

```text
[2026-11-26 19:40:12] [!] Overriding local env mail settings by db: QRCODE_EMAIL_SMTP_HOST, QRCODE_EMAIL_SMTP_USER ignored (zapbot.email.overrideEnv is on)
```

Or comment the `QRCODE_EMAIL_*` lines in `config/default.env` and restart. The SMTP password
stays in the database (masked in every list, never in the JSON of the page): a [backup](commands/backup.md) carries
it, as `config/default.env` carries it in the other way.

## QR Code email

Subject: **`[ZapBot] WhatsApp QR Code Authentication`**

Example of the email fields:

| Field | Illustrative content |
|---|---|
| 🔢 QR Code | `#1` |
| 📱 Phone Number | `5521XXXX9999` |
| 🛡️ Anti-Phishing Code | `TroqueEstaFrase-7f3a` |
| 📅 Generated At | `2026-09-29 14:32:07 BRT` |

The QR shows up as a 300×300 pixel PNG image in the body and as an attachment (`qrcode-1.png`). The
email says this QR replaces the ones sent before.

- **QR Code #N**: counter of QRs sent since the container started. Always use the highest number.
- **Phone Number**: the `PHONE_NUMBER` with the middle digits masked.
- **Generated At**: generation time (`America/Sao_Paulo` timezone).

**One email per wait, not one per code.** WhatsApp renews the QR about every 20 s (the first lasts
~60 s): one email per code would be ~180 an hour while nobody pairs (a trip, a session lost at
night). So the first email goes at once, and then only the reminders, after each time of
`zapbot.email.qrReminders` (default `10m, 30m, 1h, 2h, 6h`; the last one repeats): about 10 emails
a day at most. Each email says when the next one comes. The code of an email may have expired by
the time you read it: the link of the web in it (`<web>/qr`) always has the current one. Pairing
starts the count over; the terminal and the web still get every code.

```text
/set zapbot.email.qrReminders 15m 1h 6h     → the 1st at once, then after 15 min, 1 h and every 6 h
/set zapbot.email.qrReminders off           → only the 1st email of each wait
```

### Pause them by replying

Away from home and no time to pair? **Reply to a QR email with `stop`**: the bot reads the replies by
IMAP (`QRCODE_EMAIL_IMAP_HOST`, the same login as the SMTP), stops the QR emails and answers, in the same
conversation, `⏸️ QR Code emails are paused`, with the link of the web to pair when you can. **Reply
`continue`** (to that one or to a QR email of this wait) and the QR comes again at once.

- The QR emails carry `Reply-To` with the SMTP login (`QRCODE_EMAIL_SMTP_USER`), the mailbox the bot
  reads: so a Gmail that has the bot's address as an alias ("Send mail as") does not answer itself.
- Each QR email reminds you of it: `⏸️ Travelling or no time to pair? Reply to this email with: stop,
  pause, enough`.
- The words of every language count, without case or accents: `stop`, `pause`, `enough`, `cancel`,
  `parar`, `chega`, `basta`... and `continue`, `start`, `resume`, `continuar`, `voltar`, `retomar`... The
  email suggests the ones of the bot's language (`zapbot.lang`).
- Only replies (`Re:`) **from the address that receives the QR** (`QRCODE_EMAIL_SMTP_TO`), **to an
  email of the current wait** (a reply to an old QR email does not count) and only the new text: the
  quoted email below does not count. Restarted while paused, it takes a reply to any QR email. A reply with both kinds of word is ignored.
- The pause survives a restart: a wait that starts paused (the bot restarted, the session dropped) says
  so once, in the log and by email (`⚠️ QR Code emails are still paused`, with the web and the words to
  resume). Then a `continue` to any QR email counts.
- While paused and waiting, a numbered reminder every 12 hours (`⏸️ Reminder #1: QR Code emails are
  still paused`, with how long it has been waiting), in the same conversation:
  `/set zapbot.email.qrPausedReminder 1d` spaces them out, `off` turns them off.
- A `stop` or `continue` to an old QR email (of a wait that already ended) is ignored, and the bot
  answers it in the same conversation: `⚠️ Old QR Code email: command ignored`, pointing to the latest
  QR email or the web. So nobody waits for a pause that never comes.
- The Inbox is read at most once a minute while the QR is waiting (every 2 minutes while paused), in
  read-only mode. If the IMAP fails, the QR emails go on as usual (the log says why).
- Pairing ends the pause. `zapbot.email.qrPaused` is the pause itself (`/set zapbot.email.qrPaused off`
  or the web also end it); `zapbot.email.qrReplyControl off` stops reading the replies.

## Change the anti-phishing code

The `QRCODE_EMAIL_SMTP_ANTIPHISHING` field is a secret phrase that **only you know**. It comes in
every legitimate bot email. If an email "from ZapBot" asks you to scan a QR and the phrase is
missing or different, **it's a scam**: scanning someone else's QR connects *your* account to
*their* device.

- **Don't use the `config/example.env` value**: it's public in the repository.
- Pick something personal and hard to guess, and change it if you suspect a leak.

## Email alerts

When WhatsApp goes down, the alert in your private chat doesn't arrive. That's why the important
events also go by email, through the same SMTP as the QR Code (`QRCODE_EMAIL_SMTP_*`, independent of
`QRCODE_EMAIL_ENABLE`). Enabled by default; turn it off with `/set zapbot.email.alerts off`. Without
`QRCODE_EMAIL_SMTP_HOST`, `_USER` and `_TO` filled in, nothing is sent.

| Subject | When |
|---|---|
| `[ZapBot] 🟢 Bot started` | The bot connected to WhatsApp after starting (it also says if it's turned off or only you can use commands, `bot.users` set to `false`) |
| `[ZapBot] 🔄 Reconnected` | Connected again after an outage (with the reason for the outage and, if it couldn't connect for a while, for how long and how many attempts failed) |
| `[ZapBot] 🔴 Disconnected` | WhatsApp disconnected; the client restarts by itself |
| `[ZapBot] 🔴 Disconnected (manual action)` | Disconnected due to `LOGOUT`, `CONFLICT`, `UNPAIRED`...: the bot does **not** restart by itself |
| `[ZapBot] ⚠️ WhatsApp state: <state>` | WhatsApp Web entered a problem state (`CONFLICT`, `UNPAIRED`, `TOS_BLOCK`...) |
| `[ZapBot] ⛔ Authentication failure` | The saved session failed to authenticate |
| `[ZapBot] 🔑 Session lost: new QR Code` | It asked for a QR Code again after having authenticated |
| `[ZapBot] ♻️ Browser crashed` | Chromium died and the watchdog is restarting the client |
| `[ZapBot] 🩺 WhatsApp not responding` | Connected, but WhatsApp Web didn't answer `CONNECTED` in 3 consecutive [heartbeat](operation.md#container-health-heartbeat) checks; the client restarts |
| `[ZapBot] ❌ Restart failed` | The client restart failed (e.g. no internet); the bot tries again by itself, with increasing wait. Only one email, on the first failure ([Internet outage](operation.md#internet-outage)) |
| `[ZapBot] 💾 Backup failed` | The database [daily backup](commands/backup.md#automatic-backup) failed (e.g. disk full) |
| `[ZapBot] 💾 Backup sending failed` | The daily file was saved locally, but sending it to `backup.to` failed |
| `[ZapBot] 💥 Crash` | Unhandled exception or rejected promise (with the stack). The process exits and Docker brings it back up. The same crash in a loop sends one email per hour (the next one says how many it skipped); another crash emails at once |
| `[ZapBot] 🛑 Bot stopped` | `docker stop`/`restart` or Ctrl+C (SIGTERM/SIGINT) |
| `[ZapBot] 🔑 New admin by password` | Someone became admin with [`/bot -login`](commands/bot.md) (the owner is also warned on WhatsApp). Not subject to the 5-minute rule |
| `[ZapBot] 🚨 Login blocked` | Someone got the `/bot -login` password wrong too many times and was blocked. Not subject to the 5-minute rule |

The subjects follow the bot's language (`zapbot.lang`, English by default; the table shows the
English ones). Crash and shutdown are the exception: `💥 Crash` and `🛑 Bot stopped` always go like
that.

Each email carries the time, the masked number, the version with the commit that's running
(`X.Y.Z (git+4465374/vX.Y.Z)`, see [`/version`](commands/version.md)), the host, how long the
process has been up, and the anti-phishing code. The same event doesn't repeat within 5 minutes
(except crash, shutdown and the `/bot -login` ones), so it doesn't flood the inbox during a
reconnection loop.

## Pause after a login failure

If the provider refuses the login (`EAUTH`, for example Gmail with
`535 5.7.0 Too many bad auth attempts`), the bot stops using SMTP for **30 minutes**: any send in
that period fails right away, with `SMTP paused after an earlier authentication failure (N more min)`, without
opening a connection. Each wrong attempt counts toward the provider's block, and insisting (a new
QR, an alert, a reconnection) only makes it longer. Once the time is up, the bot tries again; if the
password is still wrong, the pause starts over.

To get out of it: check the app password in `QRCODE_EMAIL_SMTP_PASS`, wait for the block to pass,
and run [`/bot -test`](commands/bot.md#bot-test), which only does the login (sends nothing) and
also respects the pause. Meanwhile, the QR keeps showing up in the logs, if
`QRCODE_EMAIL_FALLBACK_TERMINAL` is on.

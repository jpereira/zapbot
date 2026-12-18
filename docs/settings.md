# Settings

General bot settings stored in the SQLite `settings` table. They change right away, with no restart,
and survive restarts. To view and change them, use [`/set`](commands/set.md) (it shows the same
descriptions, in the bot's language).

| Key | Type | Default | Description |
|---|---|---|---|
| `alias.examples` | list | *(empty)* | The `examples/*.zb` files the bot already loaded (once each, on the first boot after they appear: an alias you removed doesn't come back). Remove a name to load it again, or use `/alias -examples <name>` (it shows what the file creates) and `/alias -yes -examples <name>` (it loads) |
| `ascii.defaultChar` | 1 character | `#` | Character used for the strokes of [`/ascii`](commands/ascii.md) letters when `-char` is not given |
| `away.digest` | text | `daily` | Digest email of a new [`/away`](commands/away.md): `daily` (every day at `away.digestHour`, and the final one), `end` (only when it ends) or `off` |
| `away.digestAi` | on/off | `on` | The `/away` digest gets one line of AI summary per conversation (needs the OpenAI key) |
| `away.digestHour` | 0–23 | `19` | Hour of the day (Brasília) of the daily `/away` digest |
| `away.everyMinutes` | 0–43200 | `60` | A new `/away` answers each person (per chat) at most once every this many minutes; `0`: once in the whole period |
| `away.keepDays` | 1–3650 | `365` | How many days the messages of the `/away` periods stay (the inbox, the history) |
| `away.maxPerMinute` | 1–600 | `20` | At most this many `/away` sends (replies and forwards) a minute |
| `away.urgentWord` | text | `auto` | Urgent word suggested by `/away` (`auto`: `URGENT`/`URGENTE` by the language; the words of every language are accepted) |
| `backup.enabled` | on/off | `on` | [Automatic backup](commands/backup.md#automatic-backup) of the database, once a day |
| `backup.hour` | 0–23 | `3` | Hour (Brasília time) of the automatic backup |
| `backup.keep` | 1–90 | `7` | How many automatic backups (and pre-restore ones) to keep; manual ones stay until a `/backup -rm` |
| `backup.to` | text (can be empty) | `""` | [Destination of the daily backup](commands/backup.md#automatic-backup), besides the local copy: contact, group, number or email, like `-to`. Empty: local only. For several, use `-to <destination> -to <destination>`. Sent automatically, without asking for `-yes` |
| `bot.admins` | list | *(empty)* | Other people who can also use the `admin` commands: number with country code (`5521999999999`) or, through `/set`, the contact name (`/Jorge Pereira/`) or the mention. You and the extra admins change it (an admin cannot take themselves out); `/bot +a`/`-a` is the shortcut. See [Extra admins](commands/bot.md#extra-admins) |
| `bot.admins.mute` | list | *(empty)* | What each admin turned off for themselves with `/bot -notify`: `<phone>=<categories>` (`5521999999999=startup,models`). See [What the admins get too](commands/bot.md#what-the-admins-get-too). |
| `bot.admins.notify` | list | `startup, denied, models, crash, login, web` | The bot's notices that also go to the admins, in their private chat and in their language: `startup`, `denied`, `models`, `crash`, `login`, `web`; `all` or `off` (shortcut: `/bot -notify`); each admin turns off theirs with `/bot -notify`. Your away, `/monitor`, reminders, prices and wallets never go to them. See [What the admins get too](commands/bot.md#what-the-admins-get-too). |
| `bot.denied.enabled` | on/off | `on` | Whoever types a command they can't use gets the `bot.denied.message` instead of silence (without repeating while the person insists, see `bot.denied.interval`). Off: the bot ignores in silence. It comes on. See [Notice for denied commands](commands/bot.md#notice-for-denied-commands) |
| `bot.denied.interval` | 0–1440 | `10` | Minutes of calm for the `bot.denied.enabled` notice: if the person was already notified (or tried some command) in this chat in the last X minutes, the bot stays quiet, and each new attempt renews the wait. `0`: notifies on every attempt |
| `bot.denied.message` | text (can be empty) | `""` | Text of the `bot.denied.enabled` notice. `$cmd` is the typed command and `$admin`, the bot's owner (name and phone). Empty: the default text of the bot's language (`zapbot.lang`): `🚫 No permission to run $cmd, talk to $admin` |
| `bot.flood.intervalCommand` | 1–3600 | `2` | Flood protection: the window, in seconds, in which `bot.flood.maxCommandRepeated` is counted, and how long the bot ignores whoever went over the limit. See [Flood protection](commands/bot.md#flood-protection). Same as `/bot -flood`. |
| `bot.flood.maxCommandRepeated` | 0–100 | `3` | How many times a non-admin can repeat the same command within `bot.flood.intervalCommand` seconds; past that, the bot warns once and ignores the person until the interval ends. `0` turns it off. Same as `/bot -flood`. |
| `bot.forward` | list | *(empty)* | Where [`/bot +f`](commands/bot.md) forwards every message the bot receives: contacts, groups or emails; `dest\|group` adds that group. |
| `bot.forward.emailMinutes` | 1–1440 | `15` | To an email, `/bot +f` gathers the messages and sends one email every this many minutes. |
| `bot.forward.keepDays` | 1–3650 | `90` | Days the history of `/bot +f` (Messages › Message Routing in the web, `/bot +f stats`) is kept. |
| `bot.forward.maxPerMinute` | 1–600 | `10` | Messages from one chat to one destination a minute; the rest becomes one "+N messages" line. |
| `bot.forward.prefix` | text | `↪️ *{name}* (+{number}) · {chat}` | Before each forwarded message: `{name}`, `{number}`, `{chat}`, `{time}`; `off`: nothing. |
| `bot.ignore` | list | *(empty)* | Where the bot does not listen ([`/bot +i`](commands/bot.md)): groups or chats where other bots answer, or phones of people in any chat; the commands there are ignored in silence, yours too (no ping-pong between two bots); a person, their commands anywhere and yours in the private chat with them; only /bot +i and -i pass (yours and the ones of the admins). +i 2h (30m, 1d): only for that long. An admin in their private chat with the bot is asked first (-y skips it), and !/command (yours, always run; the other bots do not see a command); @bot /command (anyone, mentioning this bot) runs here too |
| `bot.login` | text (can be empty) | `""` | Hash (scrypt) of the `/bot -login` password, which turns an outsider into an admin. Empty: login disabled. Set it with `/bot -passwd`, not `/set`. Secret |
| `bot.paused` | on/off | `off` | Bot turned off: all commands ignored, except `/bot` (same as `/bot -on`/`-off`) |
| `bot.users` | list | `false` | Who uses the regular (non-admin) commands, besides you and `bot.admins`: `false` (nobody), `true` (everybody) or people and groups (for a group, everyone in it can use them, but only inside it); a person in just one group is stored as `phone:group-id`. You and the extra admins change it; `/bot +u`/`-u` is the shortcut. See [Users](commands/bot.md#users) |
| `bot.users.cmds` | list | *(empty)* | Each user's commands (`/bot +cmd`/`-cmd`): `item=/a,/b` (only those) or `item=!/a,/b` (all regular ones, except those), with the `bot.users` item. An `admin` command (`/gpt`...) only works in the "only those" list. No line: all regular commands. See [Each user's commands](commands/bot.md#each-users-commands) |
| `bot.users.limits` | list | *(empty)* | Usage limit of each user per command (`/bot +cmd /gpt +limit 5/day`): `item=/gpt:5/day,/tldr:3`. See [Usage limits per user](commands/bot.md#usage-limits-per-user-limit) |
| `cache.editedRetentionDays` | 1–365 | `30` | Days edited messages are kept for `/show -e` |
| `cache.messageMediaRetentionDays` | 3–90 | `3` | Days the media of regular messages (photos, videos, audios, documents) stays on disk. Never longer than `cache.messageRetentionDays`: the media goes away with the message. It takes space in `cache/media`; `/cache -media` frees only it |
| `cache.messageRetentionDays` | 3–90 | `3` | Days the text of regular messages stays in the database (3 covers the delete-for-everyone window): the more, the further back `/tldr` reaches. Media has its own limit, `cache.messageMediaRetentionDays` |
| `cache.reactionRetentionDays` | 1–365 | `30` | Days removed or changed reactions are kept for `/show -r` |
| `cache.revokedRetentionDays` | 1–365 | `30` | Days deleted messages are kept for `/show` |
| `calendar.addEmoji` | on/off | `on` | Starts the `/calendar` event title with an emoji of its kind (`🩺 Consulta`, `🧗 Escalada`, `🏋🏽‍♂️ Treino`...). With `-gpt`, ChatGPT picks it. `off` turns it off |
| `calendar.duration` | 5–1440 | `60` | Minutes of the [`/calendar`](commands/calendar.md) event when the text does not say. `-duration` changes it per call |
| `calendar.engine` | text | `local` | Engine of `/calendar`: `local` (labels and shape of the dates, no key) or `gpt` (ChatGPT answers with the Google Calendar JSON). `-gpt` and `-local` choose per call |
| `calendar.footer` | on/off | `on` | Ends the `/calendar` reply with the `💡 Processed by <engine>` tip. `-quiet` hides it per call |
| `calendar.googleLink` | on/off | `on` | `/calendar` sends the "➕ Add to Google Calendar" link. `-quiet` already hides it per call; this setting turns it off always. The `.ics` still goes (opens in Apple Calendar and Outlook) |
| `calendar.outputToPrivate` | on/off | `on` | Sends notices and the event privately when `/calendar` replies to a message. Use `-d` to send to the current chat |
| `calendar.timezone` | text | `America/Sao_Paulo` | Time zone in which `/calendar` reads the dates and times of the text (IANA name) |
| `call.allow` | list | *(empty)* | Numbers (with country code) whose calls are never rejected, even with `call.reject` on. `bot.admins` always get through too. Same as `/call -allow`. |
| `call.message` | text (can be empty) | `""` | Message sent to whoever had the call rejected (at most one every 10 minutes per person). Empty: the default text of the bot's language (`zapbot.lang`). `off`: rejects in silence. Same as `/call -msg`: see [`/call`](commands/call.md) |
| `call.reject` | on/off | `off` | Rejects incoming voice and video calls (except `call.allow` and `bot.admins`) and replies with `call.message`. See [Rejecting calls](commands/bot.md#rejecting-calls). Same as `/call -on\|-off`. |
| `commandLog.days` | 0–3650 | `90` | Days the log of the commands is kept (the web: Health → Commands, where it can be changed and cleared); `0` keeps it forever |
| `commands.disabled` | list | `/cve`, `/kernel`, `/news`, `/walissu` | Commands disabled at runtime: the bot ignores them and they disappear from `/help`. **`/cve`, `/kernel`, `/news` and `/walissu` come disabled**: `/set -rm commands.disabled kernel` turns one on (see [`/set`](commands/set.md)). `/set` cannot be disabled. Unknown names are ignored with a warning in the log; valid aliases are normalized |
| `commands.seen` | on/off | `on` | Marks the chat as read (blue ✓✓) when a command is typed in it, before replying, as a person would. The "typing..." also shows while the command runs |
| `contacts.cache` | on/off | `on` | Keeps the profile photos downloaded by `/contacts` in `cache/contacts` (also in the backup). Off: downloads on every export and saves nothing |
| `contacts.cacheDays` | 1–365 | `30` | Days a photo in `cache/contacts` stays valid before being downloaded again (`/contacts -r` forces it) |
| `contacts.delayMs` | 0–5000 | `300` | Pause, in milliseconds, between photos in `/contacts`, to avoid hitting WhatsApp in a burst |
| `cron.max` | 1–500 | `50` | Max items in [`/cron`](commands/cron.md), counting reminders and messages together |
| `cron.msgPrepend` | text | `⏰ ` | Literal text before `/cron` messages in the list, Web and notifications; leading/trailing spaces are kept (`/set cron.msgPrepend " ⏰ ~> "`). Empty: no prefix |
| `crypto.alert.intervalMin` | 1–60 | `5` | Interval, in minutes, between [price alert](commands/stocks.md#price-alerts) checks of `/crypto` |
| `crypto.alert.max` | 1–100 | `20` | Max price alerts of `/crypto` |
| `crypto.alert.msgPrepend` | text | `🔔 ` | Literal text before `/crypto -alert` event messages in the list, Web and notifications; leading/trailing spaces are kept |
| `crypto.brl` | on/off | `on` | [`/crypto`](commands/crypto.md) also shows the price of each coin in reais (the Binance pair against the real, or the dollar price × USDTBRL) |
| `crypto.coins` | list | `BTC, ETH, SOL, HYPE` | Coins in `/crypto` (supported ones only); usually changed with `/crypto -a`/`-d` |
| `cve.max` | 1–20 | `10` | Number of CVEs shown by `/cve` (`/cve <max>` overrides it) |
| `cve.maxDays` | 1–120 | `7` | Window, in days, of `/cve -highscore` |
| `debug.copyTo` | text (can be empty) | *(empty)* | Chat that receives a copy of the logs; set it with [`/debug -copy-to`](commands/debug.md). Empty: console only |
| `debug.enabled` | on/off | `off` | Debug mode (same as `/debug -on`/`-off`) |
| `debug.filter` | text (can be empty) | *(empty)* | `/regex/flags` filter for the logs during debug. Empty: no filter; `/debug -off` clears it. The filter applies after startup; matches are highlighted in the console with colors |
| `debug.level` | 0–3 | `0` | Debug level: 0 basic, 1 what the bot is calling (commands, database, requests, processes, email, WhatsApp), one line each, 2 the same calls with their arguments and every function of the modules, 3 results and Chromium. See [`/debug`](commands/debug.md) |
| `defi.aave.chains` | list | `1 8453` | Networks (chain id) where [`/defi aave`](commands/defi.md#aave-v3) looks for positions: `1` (Ethereum), `8453` (Base) |
| `defi.alert.intervalMin` | 1–1440 | `10` | Interval (minutes) between [`/defi -alert`](commands/defi.md#out-of-range-alert) checks; it queries the positions on Solana and HyperEVM, depending on the protocol |
| `defi.aptos.apikey` | text (can be empty) | *(empty)* | Aptos API key ([Geomi](https://geomi.dev/docs/start)) used by [`/defi liquidswap`](commands/defi.md#liquidswap), when `APTOS_API_KEY` is not in `config/default.env`. Optional: without it, the anonymous per-IP limit applies, which is enough for the bot. Shown masked |
| `defi.aptos.indexer` | URL | `https://api.mainnet.aptoslabs.com/v1/graphql` | Aptos GraphQL indexer used by [`/defi liquidswap`](commands/defi.md#liquidswap) to find the wallet's positions |
| `defi.aptos.rpc` | URL | `https://api.mainnet.aptoslabs.com/v1` | Aptos fullnode REST API used by [`/defi liquidswap`](commands/defi.md#liquidswap) to read pools and tokens. Shown masked |
| `defi.base.rpc` | URL | `https://mainnet.base.org` | Base RPC used by [`/defi aave`](commands/defi.md#aave-v3), when `BASE_RPC_URL` is not in `config/default.env`. The public one limits queries. Shown masked |
| `defi.ethereum.rpc` | URL | `https://ethereum-rpc.publicnode.com` | Ethereum RPC used by [`/defi aave`](commands/defi.md#aave-v3), when `ETHEREUM_RPC_URL` is not in `config/default.env`. The public one limits queries. Shown masked |
| `defi.hyperevm.rpc` | URL | `https://rpc.hyperliquid.xyz/evm` | HyperEVM RPC used by [`/defi`](commands/defi.md) on Project X. The public one limits queries; a private RPC usually has the key in the URL. Shown masked |
| `defi.morpho.api` | URL | `https://api.morpho.org/graphql` | Official Morpho GraphQL API, used by [`/defi morpho`](commands/defi.md#morpho) |
| `defi.morpho.chains` | list | `8453` | Networks (chain id) where [`/defi morpho`](commands/defi.md#morpho) looks for positions: `8453` (Base), `1` (Ethereum)... |
| `defi.solana.rpc` | URL | `https://api.mainnet-beta.solana.com` | Solana RPC used by [`/defi`](commands/defi.md#solana-rpc). Shown masked (the URL usually carries the key) |
| `draw.footer` | on/off | `on` | Adds the tip "💡 Drawn by ChatGPT" to the "image generated below" notice of /draw and /gpt -img and -gif. -quiet (-q) hides it on the call. |
| `flows.direct` | list | *(empty)* | The direct contacts: phones the [flows](flows.md) never answer (a supplier, family); the log says which flow was skipped. [`/flow +direct`](commands/flow.md) adds, `-direct` removes |
| `flows.enabled` | on/off | `on` | The [automatic service](flows.md) ([`/flow`](commands/flow.md)): off, no flow starts nor answers (the open conversations wait) |
| `flows.examples` | list | *(empty)* | The Flows examples the bot already created (off, with "🧪 Example" in the name; once each: one you removed doesn't come back). Remove a name to create it again, on the next boot. |
| `flows.expireMinutes` | 1–1440 | `30` | Minutes without an answer to close a conversation of a flow (each flow can have its own) |
| `flows.humanHours` | 1–168 | `4` | Hours the bot stays quiet in a conversation handed to a human (each new reply of the agent counts again) |
| `flows.maxPerMinute` | 1–60 | `12` | At most this many messages of a flow per chat each minute (against a loop and a WhatsApp block) |
| `flows.optOutWords` | list | `parar, stop, descadastrar, unsubscribe` | Words that, typed in a conversation of a flow, opt the contact out for good (`/flow -reset` undoes it) |
| `flows.typingMs` | 0–5000 | `800` | "Typing..." before each message of a flow, in milliseconds (`0`: none) |
| `flows.webhookSecret` | text (can be empty) | *(empty)* | The secret of the HMAC-SHA256 signature of the webhooks of `/flow` (the `X-ZapBot-Signature` header) |
| `for.maxPeople` | 1–500 | `50` | Most people in a [`/for`](commands/for.md) (the command runs once for each one) |
| `for.pauseSeconds` | 0–60 | `2` | Pause (seconds) between the rounds of [`/for`](commands/for.md), so WhatsApp isn't flooded |
| `forward.delayMs` | 0–10000 | `1000` | Pause (ms) between messages when [`/forward`](commands/forward.md) forwards several, so WhatsApp isn't flooded |
| `forward.header` | on/off | `on` | Header "Message forwarded by ZapBot!" at the start of what [`/forward`](commands/forward.md) sends; off, only the message goes. `-status` forces it, `-quiet` and `-nohdr` drop it. See [Header](commands/forward.md#header) |
| `forward.keepDays` | 1–3650 | `90` | Days the history of [`/forward`](commands/forward.md) (Message Forwarding › Sent in the [web](web.md#message-forwarding)) is kept |
| `forward.max` | 1–50 | `10` | Most messages [`/forward -N`](commands/forward.md#several-messages--n) forwards at once |
| `forward.maxRecipients` | 1–200 | `30` | Most recipients of one [`/forward`](commands/forward.md#recipient-lists) (lists and single recipients together) and of each list |
| `forward.status` | on/off | `on` | [`/forward`](commands/forward.md) shows the status: the notice while it sends and, at the end, `✉️ ... successfully!` with the list of who received it; off, only failures show up. `-status` forces it, `-quiet` drops it |
| `get.cache.maxDays` | 1–365 | `2` | Days cached downloads (`get.cache.tmp`) stay in `cache/tmp` before the periodic cleanup deletes them |
| `get.cache.tmp` | on/off | `on` | Keeps in `cache/tmp` what yt-dlp downloads in `/get` and `/sticker`: the same link (and the same clip) is not downloaded again. See [Download cache](commands/get.md#download-cache). `off` deletes the original on every run |
| `get.maxDownloadMB` | 10–2000 | `200` | Max size downloaded by yt-dlp in `/get` and `/sticker`, before conversion |
| `get.maxInlineSizeMB` | 1–100 | `16` | Max size for sending `/get` media inline; larger files are sent as documents |
| `get.maxSizeMB` | 1–100 | `20` | Max size of the file converted by ffmpeg in `/get` and `/sticker` |
| `get.showAsMedia` | on/off | `on` | Sends `/get` media inline so it opens in WhatsApp, instead of as documents to download |
| `giphy.api.key` | text (can be empty) | *(empty)* | GIPHY key, used when `GIPHY_API_KEY` is not in `config/default.env`. Shown masked (`••••1234`); `/set -reset giphy.api.key` clears it |
| `giphy.tag` | text | `fail` | Default tag for `/giphy` |
| `gpt.admin.key` | text (can be empty) | *(empty)* | OpenAI admin key (`sk-admin-...`) for `/gpt -usage`, used when `OPENAI_ADMIN_KEY` is not in `config/default.env`. Shown masked; `/set -reset gpt.admin.key` clears it |
| `gpt.api.key` | text (can be empty) | *(empty)* | OpenAI key, used when `OPENAI_API_KEY` is not in `config/default.env`. Shown masked (`••••1234`); `/set -reset gpt.api.key` clears it |
| `gpt.api.model` | text (from the list) | `gpt-4o-mini` | `/gpt` model, used when `OPENAI_MODEL` is not in `config/default.env`. Accepted: the ones listed by `/gpt -m` |
| `gpt.credit.since` | text (YYYY-MM-DD, can be empty) | *(empty)* | Purchase date of the OpenAI credits: `/gpt -usage` adds up the spending since then to show `$used/$total` (empty: the last 180 days) |
| `gpt.credit.total` | 0–100000 | `0` | Total OpenAI credits purchased, in dollars (the API doesn't report the balance): `/gpt -usage` shows `$used/$total`. `0`: doesn't show it |
| `gpt.footer` | on/off | `on` | Ends the /gpt replies with the tip "💡 Answered by ChatGPT". -quiet (-q) hides it on the call. |
| `gpt.gif.frameMs` | 20–2000 | `200` | How long each frame of the `/draw -gif` and `/gpt -gif` GIF lasts, in ms (the total is frames x ms) |
| `gpt.gif.frames` | 2–16 | `9` | How many frames the `/draw -gif` and `/gpt -gif` GIF has (the more frames, the more expensive) |
| `gpt.image.gifModel` | text | `gpt-image-2.6-flare` | Model that generates the `/draw -gif` and `/gpt -gif` GIF (only the `gpt-image-2.6-*` ones make GIFs and require preview access): the id your account has (if it doesn't exist, the bot lists the ones the key sees) |
| `gpt.image.model` | text | `gpt-image-2` | Model that generates and edits the image for `/draw` and `/gpt -img`: the id your account has (if it doesn't exist, the bot lists the ones the key sees). The GIF has its own, `gpt.image.gifModel` |
| `gpt.image.quality` | text | `auto` | Image quality of [`/draw`](commands/draw.md#quality-and-size) and `/gpt -img`: `low`, `medium`, `high` or `auto` (OpenAI chooses). The higher, the more expensive. `-quality` changes it per call (owner and admins) |
| `gpt.image.size` | text | `auto` | Image size of `/draw` and `/gpt -img`: `auto` (OpenAI chooses), `square` (1024x1024), `landscape` (1536x1024), `portrait` (1024x1536) or `WxH`. The bigger, the more expensive. `-size` changes it per call (owner and admins) |
| `gpt.pricing` | list `model=input/output` | *(empty)* (`/gpt -prices` or the automatic update fills it in) | Price per 1M tokens, in dollars, for the estimated cost in the status footer of `/gpt` and `/tldr` (model without a price: `custo n/d`). The exact name or the longest prefix applies |
| `gpt.pricing.auto` | on/off | `on` | Updates `gpt.pricing` by itself every 15 days, reading the OpenAI website (like `/gpt -prices`); only runs with the OpenAI key configured. Off: manual only |
| `gpt.pricing.updated` | `YYYY-MM-DD` | *(empty)* | Date of the last `gpt.pricing` update (written by the bot): empty: not updated yet |
| `gpt.status` | on/off | `on` | Status footer in `/gpt` and `/tldr` replies: bytes sent (TX) and received (RX), tokens spent, estimated cost and balance (with it off, `-status` turns it on just that once) |
| `gpt.timeout.ms` | 5000–300000 | `60000` | `/gpt` timeout, used when `OPENAI_TIMEOUT_MS` is not in `config/default.env` |
| `gpt.transcribe.model` | text | `gpt-transcribe` | Model that transcribes the audio replied to with `/gpt`: the id your account has (`whisper-1` goes offline in Feb/2027) |
| `gpt.tts.instructions` | text | `Fale como um robô: voz metálica, monótona e pausada, sem emoção.` | Voice style for `/gpt -voice` (only `gpt-4o-mini-tts` uses it) |
| `gpt.tts.model` | text | `gpt-4o-mini-tts` | Model that generates the voice for `/gpt -voice`: the id your account has (only the `gpt-4o-*` ones follow the style) |
| `gpt.tts.speed` | 50–200 | `100` | Speed of the ChatGPT voice in `/gpt -voice` and `/tts -gpt`, in % (`100` normal, `150` faster). `-speed` (`-sp`) changes it per call; the local voice uses `tts.speed` |
| `gpt.tts.voice` | text (from the list) | `onyx` | Voice for `/gpt -voice`: `alloy`, `ash`, `ballad`, `coral`, `echo`, `fable`, `nova`, `onyx`, `sage`, `shimmer` or `verse` |
| `me.maxRepeat` | 1–1000 | `500` | Max repetitions of [`/me -repeat`](commands/me.md) (`-r <n>`) |
| `monitor.enabled` | on/off | `on` | Periodic checks of [`/monitor`](commands/monitor.md); `off` pauses without deleting contacts or history |
| `monitor.max` | 1–5 | `5` | Max monitored contacts. More contacts mean more queries and a higher risk of being blocked; hard limit of 5. Remove contacts before lowering it below the number registered |
| `monitor.maxRecords` | 1–1000 | `30` | Max timestamps kept per contact and shown in `/monitor` and `/monitor -l`. Lowering it immediately removes the oldest excess timestamps |
| `monitor.pool` | 120–86400 | `300` | Minimum interval in seconds per contact: default 5 min, minimum 2 min. Short intervals may contribute to WhatsApp blocking; no interval is guaranteed to be safe |
| `news.brazil` | list | 15 blogs from [feedspot](https://rss.feedspot.com/brazil_rss_feeds/) | RSS feeds for `/news -brazil` |
| `news.g1` | list | `https://g1.globo.com/dynamo/rss2.xml` | RSS feeds for `/news -g1` |
| `news.gazeta` | list | `https://www.gazetadopovo.com.br/feed/rss/brasil.xml` | RSS feeds for `/news -gazeta` |
| `news.hack` | list | The Hacker News, BleepingComputer, Krebs on Security | RSS feeds for `/news -hack` |
| `news.max` | 1–10 | `5` | Headlines shown by `/news` (`/news <count>` overrides it) |
| `notes.lockMinutes` | 1–120 | `5` | Minutes without using a protected tag ([`/notes -lock`](commands/notes.md#protected-tags--lock)) until it locks by itself |
| `notes.lockPrivateOnly` | on/off | `on` | A protected tag ([`/notes -lock`](commands/notes.md#protected-tags--lock)) only opens in your own private chat. `off`: it opens in any chat (never with `-to`; the password is still typed only in your private chat) |
| `ocr.engine` | `local`, `gpt` | `local` | Engine of [`/ocr`](commands/ocr.md): `local` (Tesseract, no key) or `gpt` (ChatGPT, OpenAI vision). `-gpt` and `-local` pick it per call |
| `ocr.footer` | on/off | `on` | Ends the /ocr reply with the tip "💡 Read by <engine>". -quiet (-q) hides it on the call. |
| `ocr.language` | text | `por+eng` | Languages of the local [`/ocr`](commands/ocr.md) (Tesseract), joined by `+`: `por+eng`, `por`, `eng`, `spa`... One that is not in the Docker image is not read |
| `pixelart.maxParts` | 1–10 | `3` | Max parts of [`/pixelart`](commands/pixelart.md) when the art is taller than 4096 px |
| `pixelart.packs` | list | `chuck-norris-lvl` | 16colo.rs packs picked at random by [`/pixelart`](commands/pixelart.md) with no arguments |
| `poll.retentionDays` | 1–365 | `90` | Days polls and votes are kept for [`/poll -r`](commands/poll.md#result) |
| `screenshot.timeout` | 5–120 | `30` | Seconds [`/screenshot`](commands/screenshot.md) waits for the page to load (a page that never settles is shot with what it has) |
| `show.alert.deleted` | on/off | `on` | Alerts you in your private chat when someone deletes a message; `off` only stores it for `/show` |
| `show.alert.edited` | on/off | `on` | Alerts you in your private chat when someone edits a message; `off` only stores it for `/show -e` |
| `show.alert.reaction` | on/off | `on` | Alerts you in your private chat when someone removes or changes a reaction; `off` only stores it for `/show -r` |
| `show.alert.status` | on/off | `on` | Recovers deleted statuses; `off` ignores them (no alert, no `/show`) |
| `show.delayMs` | 0–10000 | `700` | Interval between `/show` sends |
| `show.max` | 1–100 | `20` | Max messages per `/show -N` |
| `stats.enable` | on/off | `on` | Counts each chat's messages for `/stats`; `off` stops counting (the history stays) |
| `stats.retentionDays` | 7–365 | `90` | Days the `/stats` counters are kept (and the max period of `/stats -N`) |
| `status.warnAfter` | 1–50 | `3` | From how many Status posts in 24 hours `/status` warns about the risk of a ban (it doesn't block) |
| `sticker.author` | text | `https://github.com/jpereira/zapbot/` | Sticker author |
| `sticker.name` | text | `ZapBot` | Sticker pack name |
| `stocks.alert.intervalMin` | 1–60 | `5` | Interval, in minutes, between [price alert](commands/stocks.md#price-alerts) checks of `/stocks` |
| `stocks.alert.max` | 1–100 | `20` | Max price alerts of `/stocks` |
| `stocks.alert.msgPrepend` | text | `🔔 ` | Literal text before `/stocks -alert` event messages in the list, Web and notifications; leading/trailing spaces are kept |
| `stocks.symbols` | list | `USD, EUR, USDT, MSTR` | Symbols shown by [`/stocks`](commands/stocks.md) : currencies against the real (`USD`, `EUR`, `GBP`, `USDT`) and Yahoo Finance tickers (`MSTR`, `NVDA`, `PETR4.SA`, `BRK-B`, `^GSPC`); usually changed with `/stocks -a`/`-d` |
| `stt.beam` | 1–10 | `1` | Beam size of the faster-whisper search in [`/stt`](commands/stt.md) (`1` is the fastest; more can get a little more right and takes longer). `-beam` changes it per call |
| `stt.engine` | `local`, `gpt` | `local` | Engine of [`/stt`](commands/stt.md) and `/get -stt`: `local` (faster-whisper, no key) or `gpt` (ChatGPT, OpenAI API). `-gpt` and `-local` pick it per call |
| `stt.footer` | on/off | `on` | Ends the /stt and /get -stt transcription with the tip "💡 Transcribed by <engine>". -quiet (-q) hides it on the call. |
| `stt.language` | text | `auto` | Language of the speech in [`/stt`](commands/stt.md) (`pt`, `en`, `es`...). `auto`: whisper detects it. `-lang` changes it per call |
| `stt.maxMinutes` | 1–180 | `20` | Longest audio (minutes) `/get -stt` transcribes: it uses the server CPU |
| `stt.model` | text | `large-v3` | faster-whisper model of [`/stt`](commands/stt.md): `large-v3` (the default: the best), `large-v3-turbo` (close to it, much faster), `medium`, `small`, `base`, `tiny`... The default ([`STT_MODEL`](configuration.md#local-models-of-stt-and-tts)) comes in the image; another one is downloaded the first time (or at the start, with `STT_MODELS=all`). A name faster-whisper does not know is refused. `-model` changes it per call |
| `stt.vad` | on/off | `on` | Skips the silence and the music before transcribing in [`/stt`](commands/stt.md) (where whisper invents text). `-vad on\|off` changes it per call |
| `tldr.footer` | on/off | `on` | Ends the /tldr summary with the tip "💡 Summarized by ChatGPT". -quiet (-q) hides it on the call. |
| `tldr.maxMsgs` | 10–2000 | `500` | Max messages sent to OpenAI per [`/tldr`](commands/tldr.md) |
| `translate.lang` | text | `pt` | Default target language of [`/translate`](commands/translate.md) (code: `pt`, `en`, `es`...) |
| `tts.engine` | `local`, `gpt` | `local` | Engine of [`/tts`](commands/tts.md): `local` (Piper voice, no key) or `gpt` (ChatGPT, OpenAI speech API). `-gpt` and `-local` pick it per call |
| `tts.footer` | on/off | `on` | Adds the tip "💡 Generated by <engine>" to the "audio generated below" notice of /tts and /gpt -voice. -quiet (-q) hides it on the call. |
| `tts.maxChars` | 100–100000 | `32000` | Max characters of the text of [`/tts`](commands/tts.md) and `/gpt -voice`. The local voice (Piper) speaks it all; ChatGPT gets it in parts of 4096 (the API limit) and the audio is joined (the longer the text, the more it costs) |
| `tts.pause` | 0–3000 | `300` | Silence (ms) between the lines of a `/tts` with several lines ([one audio](commands/tts.md#several-lines-and-a-beat)). A blank line doubles it. `-pause` changes it per call |
| `tts.pitch` | -12–12 | `0` | Pitch of the [`/tts`](commands/tts.md) and `/gpt -voice` voice, in semitones (`0` normal, `3` higher, `-3` lower). `-pitch` (`-pi`) changes it per call |
| `tts.speed` | 50–200 | `50` | Speed of the local (Piper) voice of [`/tts`](commands/tts.md), in % (`100` is the engine's original speed, `150` faster; the default `50` speaks slower, which is nicer to hear). With `-gpt`, `gpt.tts.speed` applies. `-speed` (`-sp`) changes it per call |
| `tts.voice.en` | text | `en_US-lessac-high` | Local (Piper) voice of [`/tts`](commands/tts.md) for English text: `en_US-lessac-high` (the default, high quality), `en_US-ryan-high`, `en_US-lessac-medium`, `en_US-amy-medium`, `en_GB-alan-medium`... One that is not in the image is downloaded the first time |
| `tts.voice.pt` | text | `pt_PT-tugão-medium` | Local (Piper) voice of [`/tts`](commands/tts.md) for Portuguese text: `pt_PT-tugão-medium` (the default, the tuga one), `pt_BR-faber-medium`, `pt_BR-cadu-medium`, `pt_BR-jeff-medium`, `pt_BR-edresson-low`. The default ([`TTS_VOICE_PT`](configuration.md#local-models-of-stt-and-tts)) comes in the image; another one is downloaded the first time |
| `tts.volume` | 20–300 | `100` | Volume of the [`/tts`](commands/tts.md) and `/gpt -voice` voice, in % (`100` normal, `200` twice as loud). `-volume` (`-vol`) changes it per call |
| `usage.footer` | on/off | `on` | After a command with a usage limit, says how many calls are left (`📊 /gpt: 1 of 3 per day left`) |
| `usage.logDays` | 1–365 | `90` | Days the history of limited calls (`/usage -l`) is kept |
| `wallets.blockscout.key` | text (can be empty) | `""` | Blockscout's key (free at [dev.blockscout.com](https://dev.blockscout.com), `proapi_…`) for the EVM wallets of `/wallet`: with it, every EVM chain by its API; without it, the chains whose explorer refuses (Base, Arbitrum, Polygon) get only the balance. Shown masked |
| `wallets.enabled` | on/off | `on` | The watched wallets ([`/wallet`](commands/wallet.md)): off, none is read (the movements kept stay) |
| `wallets.etherscan.key` | text (can be empty) | `""` | The Etherscan key (free at [etherscan.io/apis](https://etherscan.io/apis)) for the EVM wallets of `/wallet`: with it, Ethereum, Arbitrum and Polygon are read by Etherscan (100 thousand calls a day on the free plan), saving Blockscout's credits for Base and Optimism. Shown masked |
| `wallets.intervalMin` | 1–1440 | `5` | Minutes between the reads of each wallet of `/wallet` (the public APIs have limits: 5 is a good default) |
| `wallets.max` | 1–100 | `20` | At most this many wallets in `/wallet` (an address on many chains counts as one) |
| `wallets.retentionDays` | 1–3650 | `365` | Days the movements of the wallets of `/wallet` are kept in the database |
| `warn.max` | 0–20 | `3` | How many [`/warn`](commands/warn.md) warnings remove someone from the group (the bot has to be an admin of it). `0`: only counts, never removes |
| `watch.hitsRetentionDays` | 1–365 | `30` | Days `/watch` hits are kept |
| `watch.max` | 1–100 | `20` | Max `/watch` rules |
| `watch.rules` | list (one per line) | *(empty)* | `/watch` rules: text or `/regex/flags`. Created with `/watch <rule>` and removed with `/watch -rm N` |
| `watch.showMax` | 1–100 | `20` | Max hits shown by `/watch`, including with `-N` and `-show` |
| `weather.city` | text | `Niteroi, Rio de Janeiro, Brazil` | `/weather` city when none is given |
| `weather.maxDays` | 1–16 | `16` | Max days of `/weather N` (or `Nd`), counting today; 16 is the Open-Meteo limit |
| `weather.sources` | list | `met`, `cptec` | Extra sources of [`/weather`](commands/weather.md#other-sources), besides Open-Meteo: `met` (MET Norway) and `cptec` (CPTEC/INPE, Brazil only). Empty: Open-Meteo only |
| `zapbot.api.enabled` | on/off | `off` | Turns on the local HTTP API ([API and MCP](api.md)): `/health`, `/status`, `/notes` and `/send`, with `zapbot.api.key`. Takes effect after restarting the bot |
| `zapbot.api.host` | text | `127.0.0.1` | Address the API listens on. The default only serves the machine itself; elsewhere, put an HTTPS proxy in front. Takes effect after restarting |
| `zapbot.api.key` | text (can be empty) | *(empty)* | The API key (`Authorization: Bearer <key>` or `X-API-Key` header), at least 20 characters. Empty: the API does not start. Shown masked; use a long random key |
| `zapbot.api.port` | 1024–65535 | `3100` | Port of the HTTP API. Takes effect after restarting |
| `zapbot.api.sendTo` | list | *(empty)* | Where `POST /send` and the MCP `send_message` may send besides your own chat: phone numbers with country code, group ids (`…@g.us`) or `all` (any destination: only if you trust whoever has the key) |
| `zapbot.client.userAgent` | text | `ZapBot/$version ($build) ($revision)` | User-Agent template for external HTTP requests and `/screenshot`; expands `$version`, `$build` and `$revision` for the installed build |
| `zapbot.email.alerts` | on/off | `on` | Email alerts (crash, outage, reconnection...) through the QR Code SMTP. See [Email alerts](emails.md#email-alerts) |
| `zapbot.email.antiphishing` | text (can be empty) | *(empty)* | The anti-phishing code shown in every email of the bot. `QRCODE_EMAIL_SMTP_ANTIPHISHING` in `config/default.env` wins over it. See [Email from the web](emails.md#email-from-the-web) |
| `zapbot.email.from` | text (can be empty) | *(empty)* | The sender of the bot's emails (`ZapBot <account@yahoo.com>`); the address must be the SMTP account's. `QRCODE_EMAIL_SMTP_FROM` wins over it |
| `zapbot.email.imap.host` | text (can be empty) | *(empty)* | IMAP server (port 993, SSL), optional: turns on `/bot -flush-email`, with the SMTP login. `QRCODE_EMAIL_IMAP_HOST` wins over it |
| `zapbot.email.overrideEnv` | on/off | `off` | The `zapbot.email.*` of the database win over the `QRCODE_EMAIL_*` of `config/default.env`, which are then ignored (the start says so). Off: `config/default.env` wins. The switch is in the web, in the email step of the [first setup](web.md#first-setup-in-a-few-clicks) and in Settings › Email |
| `zapbot.email.qr` | on/off | `off` | Sends the WhatsApp QR Code by email. `QRCODE_EMAIL_ENABLE` wins over it |
| `zapbot.email.qrFallbackTerminal` | on/off | `on` | If sending the QR Code by email fails, shows it in the terminal. `QRCODE_EMAIL_FALLBACK_TERMINAL` wins over it |
| `zapbot.email.qrPaused` | on/off | `off` | The QR Code emails are paused: a reply `stop` to a QR email turns it on, a reply `continue` or pairing turns it off. See [Pause them by replying](emails.md#pause-them-by-replying) |
| `zapbot.email.qrPausedReminder` | text | `12h` | While the QR Code emails are paused and the bot waits: one numbered reminder (`#1`, `#2`...) per this time, in the conversation of the pause notice (`12h`, `1d`; `off`: none). See [Pause them by replying](emails.md#pause-them-by-replying) |
| `zapbot.email.qrReminders` | list of times | `10m, 30m, 1h, 2h, 6h` | The QR Code emails of one wait for pairing: the first at once, then one after each time (the last repeats); `off`: only the first. At least `5m` each. See [QR Code email](emails.md#qr-code-email) |
| `zapbot.email.qrReplyControl` | on/off | `on` | Reads (by IMAP) the replies to the QR Code emails: `stop` pauses them, `continue` brings them back. Only from the address that receives the QR |
| `zapbot.email.smtp.host` | text (can be empty) | *(empty)* | SMTP server with implicit SSL (`smtp.gmail.com`). `QRCODE_EMAIL_SMTP_HOST` wins over it |
| `zapbot.email.smtp.pass` | text (can be empty) | *(empty)* | The SMTP password (an app password); kept in the database, masked in the lists. `QRCODE_EMAIL_SMTP_PASS` wins over it |
| `zapbot.email.smtp.port` | 1–65535 | `465` | SMTP port: 465 (implicit SSL) or 587 (STARTTLS, with TLS required). `QRCODE_EMAIL_SMTP_PORT` wins over it |
| `zapbot.email.smtp.user` | text (can be empty) | *(empty)* | The SMTP login, also used by IMAP. `QRCODE_EMAIL_SMTP_USER` wins over it |
| `zapbot.email.to` | text (can be empty) | *(empty)* | Who gets the QR Code and the email alerts; also the `email` destination of `-to`. `QRCODE_EMAIL_SMTP_TO` wins over it |
| `zapbot.lang` | `en_US`, `pt_BR` | `en_US` | Language of the bot: the help (`-h`, `/help`) and all the replies, alerts, errors, dates, and numbers are shown in it. `/set zapbot.lang pt_BR` (or `/set zapbot.lang=pt_BR`) switches to Portuguese; `pt-BR`, `pt` and `en` are accepted too. The descriptions that `/set` shows for each setting stay in Portuguese |
| `zapbot.lang.byCountry` | on/off | `on` | Answers each person in their language, by the country code of their phone: `+55` (Brazil) and the other Portuguese-speaking countries (`+351`, `+244`, `+258`, `+238`, `+245`, `+239`, `+670`, `+853`) get Portuguese, any other gets English, and someone whose phone WhatsApp does not give (only its id, a `@lid`) gets `zapbot.lang`. You (the owner) always get `zapbot.lang`, whatever your number: your commands, your private chat, your email and what has no one behind it (schedules, alerts, the monitor). In groups, the language of whoever sent the command. A notice to another chat goes in the language of whoever receives it: a contact in theirs, a group in `zapbot.lang`; so does the welcome of whoever joins. The web: the page's. Off: everything in `zapbot.lang` |
| `zapbot.mcp.enabled` | on/off | `off` | **Experimental.** Turns on the API's MCP server (`POST /mcp`), so an AI client can send messages (to `zapbot.api.sendTo`) and read your `/notes`. Needs `zapbot.api.enabled` and `zapbot.api.key` |
| `zapbot.web.alertsLogOnly` | on/off | `off` | The notices of the [web interface](web.md) (accesses, a wrong password, a block, a changed password, 2FA, the setup link) go only to the log: nothing in your private chat, email or push. `ZAPBOT_WEB_ALERTS_LOG_ONLY` wins over it |
| `zapbot.web.captcha` | on/off | `off` | A captcha on the web login: an image with 5 characters to type, made by the bot itself (nothing external, works offline); a wrong answer brings a new image |
| `zapbot.web.enabled` | on/off | `on` | Turns on the [web interface](web.md): the history, the notes, the alerts, the monitor and the QR Code to pair WhatsApp, behind a login. On by default: the first start shows a single-use link to choose the login and the password ([first setup](web.md#first-setup-in-a-few-clicks)). Takes effect after restarting the bot |
| `zapbot.web.host` | text | `127.0.0.1` | Address the web interface listens on. The default only serves the machine itself; elsewhere, put an HTTPS proxy in front. In Docker the `ZAPBOT_WEB_HOST` variable (`0.0.0.0` in the image) wins. Takes effect after restarting |
| `zapbot.web.humanCheck` | on/off | `on` | The "I'm not a robot" of the web login: the browser solves a small proof of work (about a second) before each attempt, so a script trying passwords pays for each one; nothing external |
| `zapbot.web.label` | text (can be empty) | `""` | A label of this instance in the web (at most 40 characters): on the login screen, in the browser tab, and at the top of the side menu, to tell one bot from another (an admin one, say). Also `ZAPBOT_WEB_LABEL` in the `.env` of the instance (this setting wins). Empty: the default bot shows none; any other Docker instance shows its name (`zapbot-admin`) |
| `zapbot.web.login` | text (can be empty) | *(empty)* | The login name of the [web interface](web.md), chosen by you (3 to 40 characters: letters, digits, `.`, `-`, `_`, `@`): `/set zapbot.web.login <name>`. Together with `zapbot.web.password`; empty: the interface does not start |
| `zapbot.web.pageSize` | 20–500 | `100` | How many messages the web interface loads at a time (the older ones come as you scroll) |
| `zapbot.web.password` | text (can be empty) | *(empty)* | The web interface password: `/set zapbot.web.password <password>` (at least 12 characters); the bot stores only the scrypt hash. Empty: the interface does not start |
| `zapbot.web.port` | 1024–65535 | `3200` | Port of the web interface. Takes effect after restarting |
| `zapbot.web.refreshSeconds` | 0–300 | `15` | How often (seconds) the web interface looks for new messages in the open chat (`0` turns it off) |
| `zapbot.web.sessionHours` | 1–720 | `12` | Hours a web login lasts (then it asks for the password again). Restarting the bot ends every login |
| `zapbot.web.sessionTimeout` | 0–1440 | `30` | Idle minutes before a web session expires. `0` disables this limit |
| `zapbot.web.totp` | text (can be empty) | *(empty)* | Base32 secret of the 6-digit code (Google Authenticator, Authy...) asked at the web login **besides the password**. Empty: only the password. `/set zapbot.web.totp new` makes it and sends the QR code in your private chat; it turns on when you type the code of the app. See [Web interface](web.md#two-step-login-2fa) |
| `zapbot.web.trustProxy` | on/off | `off` | Reads `X-Forwarded-For` and `X-Forwarded-Proto` from the proxies listed in `ZAPBOT_WEB_TRUSTED_PROXIES`. `ZAPBOT_WEB_TRUST_PROXY` wins over it (the Docker image's nginx turns it on) |
| `zapbot.web.url` | text (can be empty) | *(empty)* | The address you open the [web interface](web.md) at (`http://192.168.1.253:3200`, `https://zap.example.com`), shown by the bot in the startup message. Empty: the bot finds the machine's IP (in Docker, set it: the container does not know the server IP; `ZAPBOT_WEB_URL` in `config/default.env`) |
| `zapbot.web.warnAccess` | on/off | `on` | Warns you (⚠️) in your private chat when someone who is not logged in opens the login page of the web interface: one notice per address every 10 minutes, at most 5 in 10 minutes. `off` turns it off |
| `zapbot.web.warnChangedPhone` | on/off | `on` | The web interface shows the WhatsApp notices that someone's security code changed (`🔒 <name>'s security code changed`). Off: they leave the history and the counts |

A new key is declared in `SETTINGS_SCHEMA` (`src/settings.js`), **in alphabetical order**, with
default, type, description and limits (`allowEmpty` for text that can be empty, `secret` to mask
the value in `/set` and in the logs), and read with `getSetting('<key>')`. Invalid values in the
database are ignored at boot (the default applies, with a warning in the logs).

A text setting accepts 1 to 100 characters; `secret` ones (API keys, like `gpt.api.key`)
accept up to 500, because OpenAI's `sk-proj-` keys go past 160.

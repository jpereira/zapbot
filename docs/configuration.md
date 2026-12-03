# `config/default.env` configuration

Compose reads the file on your machine (`env_file: ../config/default.env`) and passes the variables to the
container when it creates it: the file doesn't go into the image. Never commit it (it's already in
`.gitignore`). To check the values the bot is using, send `/set` in your private chat (see
[`config/default.env` variables](commands/set.md#configdefaultenv-variables)).

Running outside Docker (`node app.js`), the bot reads the same file Compose uses: `config/default.env`.
Variables already defined in the environment take priority over the ones in the file. Outside
Docker the bot still expects the programs at the image paths (Debian): Chromium at
`/usr/bin/chromium` (or at `PUPPETEER_EXECUTABLE_PATH`), `ffmpeg` at `/usr/bin/ffmpeg` and `yt-dlp`
at `/venv/bin/yt-dlp`; the supported way to run it is the
[Docker container](development.md#docker-makefile).

## Docker Compose

| Variable | Example | Description |
|---|---|---|
| `COMPOSE_PROJECT_NAME` | `zapbot` | Compose project name. Defines the volume prefix (`zapbot_wwebjs_auth`, `zapbot_app_cache`). |
| `COMPOSE_FILE` | `docker/docker-compose.yml` | Path to the compose file. Useful if you export/use this file as the Compose `.env`. |

## WhatsApp

| Variable | Example | Description |
|---|---|---|
| `PHONE_NUMBER` | `5521999999999` | **Required.** Number of the account to be paired, in the format `country code + area code + number`, without `+`, spaces or dashes. The bot sends the startup notice to it and, with debug on, the command misuse warnings. It also shows up (masked) in the QR email. |

## Advanced

| Variable | Example | Description |
|---|---|---|
| `ZAPBOT_CACHE_DIR` | `/tmp/zapbot-cache` | Directory of the database (`zapbot.db`) and the media. Default: `cache/` in the project root. The [tests](development.md#tests) use a temporary folder. **On Docker, don't set it**: the `app_cache` volume is mounted at `/app/cache`. |
| `ZAPBOT_COMMIT` | `4465374/vX.Y.Z` | Commit (and, after the `/`, the tag) shown in [`/version`](commands/version.md) and in `/bot -info` (`X.Y.Z (git+4465374/vX.Y.Z)`); without the tag, it shows `X.Y.Z (devel) (git+7a89b92/HEAD)`. Usually empty: the bot reads both from `.git`, which goes into the image on every build. Only set it if you build the image without `.git`. |
| `ZAPBOT_HEARTBEAT_FILE` | `/tmp/zapbot-heartbeat.json` | [Heartbeat](operation.md#container-health-heartbeat) file. Default: `zapbot-heartbeat.json` in the temporary directory. Read by `docker/app/healthcheck.js`. |
| `ZAPBOT_HEARTBEAT_MAX_AGE_S` | `90` | Maximum age, in seconds, of the heartbeat for the healthcheck to consider the bot healthy. |
| `ZAPBOT_EGRESS_FIREWALL` | `1` | Egress firewall (blocks access to the internal network, closing the SSRF in `/get`). Set in `docker/docker-compose.yml`, not in `config/default.env`; needs `cap_add: NET_ADMIN`. Use `0` to turn it off. |

## Language

The bot's language is the `zapbot.lang` setting: `en_US` (default) or `pt_BR`
(`/set zapbot.lang pt_BR`). It translates the help (`-h` and `/help`) and also the replies,
alerts, errors, dates, and numbers of the bot (`11/12/2026` and `1,234` in `en_US`; `12/11/2026` and `1.234` in
`pt_BR`). The descriptions that `/set` shows for each setting are still in Portuguese.

## External services

Commands that query services on the internet. Only two need a key (OpenAI and GIPHY; the Aptos
one is optional); the others work without any configuration.

| Command | Service | Key |
|---|---|---|
| `/gpt`, `/tldr`, `/draw` | [OpenAI](https://platform.openai.com/) (pay per use) | `OPENAI_API_KEY` or setting `gpt.api.key` |
| `/giphy` | [GIPHY](https://developers.giphy.com/) (beta key: 100 calls/hour) | `GIPHY_API_KEY` or setting `giphy.api.key` |
| `/translate` | [Google Translate](https://translate.google.com/) (free, unofficial access, no key; may be rate limited by IP) | — |
| `/weather` | [Open-Meteo](https://open-meteo.com/) | — |
| `/cve`, `/walissu` | [NVD](https://nvd.nist.gov/) (~5 queries every 30 s) | — |
| `/news` | RSS feeds (g1, Gazeta do Povo, The Hacker News...) | — |
| `/stocks` | [Yahoo Finance](https://finance.yahoo.com/) (currencies and stocks; fallback for currencies: [AwesomeAPI](https://docs.awesomeapi.com.br/)) and [Binance](https://www.binance.com/) for USDT | — |
| `/crypto` | [Binance](https://www.binance.com/) | — |
| `/defi` | Solana RPC (setting `defi.solana.rpc`), the [Orca API](https://www.orca.so/), the HyperEVM RPC (setting `defi.hyperevm.rpc`, for Project X), the Aptos API (settings `defi.aptos.rpc` and `defi.aptos.indexer`, for Liquidswap), the [Morpho API](https://docs.morpho.org/) (setting `defi.morpho.api`) and the [Aave V3](https://aave.com/docs) contracts through the Ethereum and Base RPCs (`ETHEREUM_RPC_URL`, `BASE_RPC_URL`) | — |
| `/kernel` | [kernel.org](https://www.kernel.org/) | — |
| `/meme` | [imgflip](https://imgflip.com/) | — |
| `/pixelart` | [16colo.rs](https://16colo.rs/) | — |

For the keys, the `config/default.env` variable takes priority; if it's empty, the setting is used, and you
can change it from WhatsApp with `/set` without restarting.

## OpenAI (optional)

| Variable | Example | Description |
|---|---|---|
| `OPENAI_ADMIN_KEY` | `sk-admin-...` | OpenAI **admin** key, only for `/gpt -usage` (the Usage API doesn't accept the regular key). If empty, the bot uses the `gpt.admin.key` setting; with neither, `-usage` shows only the limits. Create it at platform.openai.com › Organization › Admin keys. |
| `OPENAI_API_KEY` | `sk-proj-...` | OpenAI key used by `/gpt` and `/tldr`. If empty, the bot uses the `gpt.api.key` setting; with neither, questions and summaries are refused. Viewing and setting the model with `/gpt -m` remain available. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model for `/gpt` and `/tldr`. If empty, the bot uses the `gpt.api.model` setting (default `gpt-4o-mini`), which you can change from WhatsApp with `/gpt -m`. When set, it takes priority over the setting. |
| `OPENAI_TIMEOUT_MS` | `60000` | Maximum time to wait for the response, in ms. If empty, the bot uses the `gpt.timeout.ms` setting (60000). |

The cost estimate in the `-status` footer of `/gpt`, `/tldr` and `/draw` uses the `gpt.pricing`
setting, which `gpt.pricing.auto` keeps up to date (see [Settings](settings.md)).

## Web interface (optional)

| Variable | Example | Description |
|---|---|---|
| `ZAPBOT_WEB_ALERTS_LOG_ONLY` | `false` | `true` keeps every notice of the [web interface](web.md) (accesses, a wrong password, 2FA, the setup link...) only in the log: nothing in your private chat, email or push. **Over** the `zapbot.web.alertsLogOnly` setting; if empty, the setting decides (off by default). |
| `ZAPBOT_WEB_ENABLED` | `true` | `true` or `false` turns the [web interface](web.md) on or off, **over** the `zapbot.web.enabled` setting. If empty, the setting decides (on by default). With no login yet, the first start shows a single-use link to choose it on the web ([first setup](web.md#first-setup-in-a-few-clicks)); the WhatsApp QR Code is there too, at `http://<ip>:3200/qr`. Read when the bot starts. |
| `ZAPBOT_WEB_URL` | `http://192.168.1.253:3200` | The address you open the interface at, which the startup message shows. In Docker the container does not know the IP of the server, so fill it in. The `zapbot.web.url` setting, when filled in, has priority over it. |
| `ZAPBOT_WEB_HOST` | `0.0.0.0` | The address it listens on, **over** the `zapbot.web.host` setting. The Docker image already sets `0.0.0.0`. |
| `ZAPBOT_WEB_PORT` | `3200` | The port it listens on, **over** the `zapbot.web.port` setting (3200 by default). In Docker Compose the published port follows it. |
| `ZAPBOT_WEB_BIND` | `127.0.0.1` | Docker Compose only: where the host publishes the port. `127.0.0.1` (default) only serves the host itself; `0.0.0.0` opens it to the network (prefer an HTTPS proxy in front). |
| `ZAPBOT_WEB_TLS` | `true` | Docker only: nginx answers HTTPS on `ZAPBOT_WEB_PORT` (3200), with a self-signed certificate in `cache/nginx/certs/` (put yours there for a valid one), and Node moves to `127.0.0.1:ZAPBOT_WEB_BACKEND_PORT`. Logs in `cache/nginx/logs/`. `false`: plain HTTP, as before. See [HTTPS in Docker](web.md). |
| `ZAPBOT_WEB_BACKEND_PORT` | `3000` | Docker with `ZAPBOT_WEB_TLS`: the port of Node inside the container, only on `127.0.0.1`. |
| `ZAPBOT_WEB_TRUST_PROXY` | | `true` or `false`, **over** the `zapbot.web.trustProxy` setting. The image's nginx turns it on (and adds `127.0.0.1` to `ZAPBOT_WEB_TRUSTED_PROXIES`). |
| `ZAPBOT_WEB_TRUSTED_PROXIES` | `192.0.2.10` | Comma-separated IPs of reverse proxies that connect directly to the web interface. Used when `zapbot.web.trustProxy` is on. |

In Docker the variables of `config/default.env` reach the container, and so do the ones of `docker/default.env`
(which wins). Compose reads `ZAPBOT_WEB_BIND` and `ZAPBOT_WEB_PORT`, to publish the port, only from
`docker/default.env`: put them there. `make` hands it to Compose (`--env-file docker/default.env`); running
`docker compose` by hand, pass that option too. These variables are read when the bot starts: after changing one,
`make deploy` again.

The page of Settings of the interface shows, as read-only, the settings that one of these variables decides.

## Aave V3 (optional)

| Variable | Example | Description |
|---|---|---|
| `AAVE_WALLET_ADDRESS` | `0x1234...abcd` | Wallet (public address, `0x` plus 40 hexadecimal characters) queried by [`/defi aave`](commands/defi.md#aave-v3) when no wallet is registered (`/defi aave -wallet`). If empty, the bot uses the `defi.aave.wallet` setting. Never put a private key or seed here: the query is read-only. |
| `ETHEREUM_RPC_URL` | `https://eth-mainnet.g.alchemy.com/v2/<key>` | Ethereum RPC for `/defi aave`. If empty, the `defi.ethereum.rpc` setting is used (the public one, which rate limits queries). |
| `BASE_RPC_URL` | `https://base-mainnet.g.alchemy.com/v2/<key>` | Base RPC for `/defi aave`. If empty, the `defi.base.rpc` setting is used (the public one, which rate limits queries). |

## Aptos (optional)

| Variable | Example | Description |
|---|---|---|
| `APTOS_API_KEY` | `aptoslabs_...` | Aptos API key ([Geomi](https://geomi.dev/docs/start)) used by [`/defi liquidswap`](commands/defi.md#aptos-api). Optional: without it, the anonymous per-IP limit applies. If empty, the bot uses the `defi.aptos.apikey` setting. |

## Morpho (optional)

| Variable | Example | Description |
|---|---|---|
| `MORPHO_WALLET_ADDRESS` | `0x1234...abcd` | Wallet (public address, `0x` plus 40 hexadecimal characters) queried by [`/defi morpho`](commands/defi.md#morpho) when no wallet is registered (`/defi morpho -wallet`). If empty, the bot uses the `defi.morpho.wallet` setting. Never put a private key or seed here: the query is read-only. |

## GIPHY (optional)

| Variable | Example | Description |
|---|---|---|
| `GIPHY_API_KEY` | | GIPHY key used by `/giphy` ([developers.giphy.com](https://developers.giphy.com/)). If empty, the bot uses the `giphy.api.key` setting (`/set giphy.api.key <key>`). |

### How to generate the GIPHY key

1. Create an account (or sign in) at [developers.giphy.com](https://developers.giphy.com/) and open
   the **Dashboard**.
2. Click **Create an API Key** and choose the **API** option (the SDK option is for mobile apps).
3. Give the app a name (e.g., `zapbot`) and a short description, accept the terms and confirm.
4. The key shows up in the Dashboard. Copy it and set it up in one of these ways:
   - in `config/default.env`: `GIPHY_API_KEY=suachave` (takes effect on the next start), or
   - from WhatsApp, without restarting: `/set giphy.api.key suachave` (the `.env`
     `GIPHY_API_KEY`, if present, takes priority).

The **beta** key allows **100 calls per hour**, according to the
[GIPHY documentation](https://developers.giphy.com/docs/api/). When the query fails, the command
says it couldn't fetch the GIF. For a bigger quota, request approval for the app in the Dashboard
and check the service's production terms.

## Google Translate (optional)

No variable needed: `/translate` uses Google Translate with no key. The only cost is the possible
rate limit by IP.

## Local models of /stt and /tts

| Variable | Example | Description |
|---|---|---|
| `STT_MODELS` | `all` | Off by default: only the default models (the image ones). `all` downloads the 15 [`/stt`](commands/stt.md) models (faster-whisper, ~20 GB) in the background, so `-model` and a `/set stt.model` never wait for a download; or a list, like `large-v3-turbo,medium` |
| `TTS_VOICES` | `all` | Off by default. `all` downloads the 183 [`/tts`](commands/tts.md) voices (Piper, ~11 GB); or ids, like `pt_BR-cadu-medium,en_US-ryan-high` |
| `STT_MODEL` | `large-v3` | The model `/stt` uses by default (the default of `stt.model`; a `/set` still changes it). Default `large-v3`, the best, in the image; `large-v3-turbo` is close to it and much faster. **Changed and the bot restarted, the setting takes the new one and it is downloaded at the start**; an unchanged `.env` never undoes a `/set` |
| `TTS_VOICE_PT` | `pt_PT-tugão-medium` | The voice `/tts` uses for Portuguese by default (the default of `tts.voice.pt`): the tuga one, in the image. Changed and restarted, the same as `STT_MODEL` |
| `TTS_VOICE_EN` | `en_US-lessac-high` | The voice `/tts` uses for English by default (the default of `tts.voice.en`). Changed and restarted, the same as `STT_MODEL` |
| `ZAPBOT_MODELS_PREFETCH` | `false` | `false`: no list and no download at the start (the first use of a model still downloads it) |

**The best ones are the defaults, and they come in the image**: `large-v3` for `/stt`, and `pt_PT-tugão-medium` (the
tuga voice) and `en_US-lessac-high` for `/tts`, so both answer from the first minute with nothing to download. Any
other model or voice is downloaded the first time it is used, to the `zapbot_models` volume (`/app/models`: it
survives a new image, and every [instance](operation.md) shares it, so a model is downloaded once; while one instance
downloads it, the others wait). **With `all`**, the bot downloads every one of them **in the background** after the start, one at a time (the
smallest first): ~31 GB, about 2 h, and then no `-model` or voice ever waits. A download never leaves the disk with
less than 5 GB free (the log says which one it skipped), and Health shows the ones of the settings and a count of the
others. The start lists every model that exists, with ✅ on the ones that are here:

```text
[!] 🎙️ STT STT_MODELS=all: ready large-v3 (image, 2.88 GB); downloading 14 models (≈ 17.19 GB) in the background
[!] 🎙️ STT available: tiny.en, tiny, base.en, base, small.en, small ✅, medium.en, medium, large-v1, large-v2, large-v3, large, distil-large-v2, distil-medium.en, distil-small.en, distil-large-v3, distil-large-v3.5, large-v3-turbo ⬇️, turbo
[!] 🎙️ STT: downloading large-v3-turbo (≈ 1.6 GB) to /app/models/whisper...
[+] 🎙️ STT: large-v3-turbo ready (1.5 GB) in 2 min
```

A name that does not exist is told with the close ones (`'pt_BR-fabe-medium' does not exist; close ones: …`).
Then `/set stt.model large-v3-turbo` uses it. **Changing the setting to a model that is not here starts the
download at once**, with a notice in your private chat (`⬇️ Updating /stt: downloading large-v3-turbo (≈ 1.6 GB) in
the background. Please wait…`) and another when it is ready; a `/stt` meanwhile asks you to wait instead of
downloading it twice. The same for `tts.voice.pt` and `tts.voice.en`. And `/stt model` (without the dash) asks
"did you mean `-model`?".

## Email (QR Code and alerts)

| Variable | Example | Description |
|---|---|---|
| `QRCODE_WEB_ONLY` | `"true"` / `"false"` | With the [web interface](web.md#pairing-from-the-web) on, the QR Code goes only to it (Health): neither the terminal nor the email; the terminal says `QR Code #1: sent only to the web (QRCODE_WEB_ONLY): <web>/qr`. With the web off, it is ignored. Default: `"false"`. See [where the QR shows up](installation.md#authentication-qr-code-in-the-terminal-or-by-email). |
| `QRCODE_EMAIL_ENABLE` | `"true"` / `"false"` | Turns on sending the QR Code by email. With `false`, it shows up in the terminal (and on the web, when it is on, with its address in the terminal and in the email). [Email alerts](emails.md#email-alerts) don't depend on it. |
| `QRCODE_EMAIL_FALLBACK_TERMINAL` | `"true"` / `"false"` | If sending the QR by email fails, shows the QR in the terminal. Default: `"true"`. |
| `QRCODE_EMAIL_SMTP_HOST` | `smtp.mail.yahoo.com` | SMTP server. |
| `QRCODE_EMAIL_SMTP_PORT` | `465` | SMTP port. **465** (implicit SSL) or **587** (STARTTLS, with TLS required: the password never goes in clear text); any other port is taken as implicit SSL. The server certificate is validated: servers with a self-signed/invalid certificate are refused, because a MITM would capture the password and the QR Code (which gives access to the account). |
| `QRCODE_EMAIL_IMAP_HOST` | `imap.mail.yahoo.com` | IMAP server (port 993, SSL). Optional: without it `/bot -flush-email` is disabled. Uses the SMTP login (`_USER` and `_PASS`). See [Clearing the email](commands/bot.md#cleaning-the-email). |
| `QRCODE_EMAIL_SMTP_USER` | `minhaconta@yahoo.com.br` | SMTP login user. |
| `QRCODE_EMAIL_SMTP_PASS` | `abcd efgh ijkl mnop` | SMTP password. Use the SMTP credential the provider requires; on accounts with an app password, set that password instead of the login password. |
| `QRCODE_EMAIL_SMTP_FROM` | `ZapBot <minhaconta@yahoo.com.br>` | Sender. The address must be the same as the SMTP account, otherwise the provider rejects it or the email lands in spam. |
| `QRCODE_EMAIL_SMTP_TO` | `Fulano <fulano@gmail.com>` | Recipient that will get the QR (and the [email alerts](emails.md#email-alerts)). It's also the `email` destination of `-to`, used in alerts, backups, `/watch` and `/bot -status`. |
| `QRCODE_EMAIL_SMTP_ANTIPHISHING` | `MinhaFraseSecreta42` | Anti-phishing code shown in every email from the bot. See [Change the anti-phishing code](emails.md#change-the-anti-phishing-code). |

### Why you should set up email carefully

When `QRCODE_EMAIL_ENABLE="true"`, **email is where the QR shows up**: it isn't drawn in the
terminal, unless sending fails. If the host, port, user or password are wrong, sending fails (the
error shows up in the logs as `Error sending QR by e-mail`) and, with
`QRCODE_EMAIL_FALLBACK_TERMINAL="true"` (the default), the QR goes to the logs so you can pair
anyway. With `"false"`, the bot sits waiting for a pairing you'll never be able to do.

Before enabling:

1. Check your provider's SSL host/port (e.g., Gmail `smtp.gmail.com:465`, Yahoo
   `smtp.mail.yahoo.com:465`).
2. Generate an app password and use it in `QRCODE_EMAIL_SMTP_PASS`.
3. Start the bot and check the logs for the line
   `QR Code #1 received at (...) and sent to '...' (messageId=...)`.
4. If something goes wrong, set `QRCODE_EMAIL_ENABLE="false"` and read the QR from the logs.

Also keep in mind that **whoever has access to this QR can hijack your WhatsApp account**: only send
it to an email that only you read.

## Full example

```dotenv
COMPOSE_PROJECT_NAME="zapbot"
COMPOSE_FILE=docker/docker-compose.yml

PHONE_NUMBER=5521999999999

QRCODE_EMAIL_ENABLE="true"
QRCODE_EMAIL_SMTP_HOST="smtp.gmail.com"
QRCODE_EMAIL_SMTP_PORT="465"
QRCODE_EMAIL_SMTP_USER="meubot@gmail.com"
QRCODE_EMAIL_SMTP_PASS="abcd efgh ijkl mnop"
QRCODE_EMAIL_SMTP_FROM="ZapBot <meubot@gmail.com>"
QRCODE_EMAIL_SMTP_TO="Me <me@example.com>"
QRCODE_EMAIL_SMTP_ANTIPHISHING="TroqueEstaFrase-7f3a"
```

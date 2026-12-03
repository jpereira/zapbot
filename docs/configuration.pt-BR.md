# Configuração do `config/default.env`

O Compose lê o arquivo na sua máquina (`env_file: ../config/default.env`) e passa as variáveis para o
container ao criá-lo: o arquivo não vai para dentro da imagem. Nunca faça commit dele (já está no
`.gitignore`). Para conferir os valores que o bot está usando, mande `/set` no seu privado (veja
[Variáveis do `config/default.env`](commands/set.md#variáveis-do-configdefaultenv)).

Rodando fora do Docker (`node app.js`), o bot lê o mesmo arquivo que o Compose usa: `config/default.env`.
Variáveis já definidas no ambiente têm prioridade sobre as do arquivo. Fora do Docker o bot ainda espera os programas nos caminhos da
imagem (Debian): Chromium em `/usr/bin/chromium` (ou no `PUPPETEER_EXECUTABLE_PATH`), `ffmpeg` em
`/usr/bin/ffmpeg` e `yt-dlp` em `/venv/bin/yt-dlp`; o jeito suportado de rodar é o
[container Docker](development.md#docker-makefile).

## Docker Compose

| Variável | Exemplo | Descrição |
|---|---|---|
| `COMPOSE_PROJECT_NAME` | `zapbot` | Nome do projeto no Compose. Define o prefixo dos volumes (`zapbot_wwebjs_auth`, `zapbot_app_cache`). |
| `COMPOSE_FILE` | `docker/docker-compose.yml` | Caminho do compose. Útil se você exportar/usar este arquivo como `.env` do Compose. |

## WhatsApp

| Variável | Exemplo | Descrição |
|---|---|---|
| `PHONE_NUMBER` | `5521999999999` | **Obrigatório.** Número da conta que será pareada, no formato `DDI + DDD + número`, sem `+`, espaços ou traços. É para ele que o bot manda o aviso de inicialização e, com o debug ligado, os avisos de uso indevido de comandos. Também aparece (mascarado) no e-mail do QR. |

## Avançado

| Variável | Exemplo | Descrição |
|---|---|---|
| `ZAPBOT_CACHE_DIR` | `/tmp/zapbot-cache` | Diretório do banco (`zapbot.db`) e das mídias. Padrão: `cache/` na raiz do projeto. Os [testes](development.md#testes) usam uma pasta temporária. **No Docker, não defina**: o volume `app_cache` é montado em `/app/cache`. |
| `ZAPBOT_COMMIT` | `4465374/vX.Y.Z` | Commit (e, depois da `/`, a tag) mostrados no [`/version`](commands/version.md) e no `/bot -info` (`X.Y.Z (git+4465374/vX.Y.Z)`); sem a tag, aparece `X.Y.Z (devel) (git+7a89b92/HEAD)`. Normalmente fica vazio: o bot lê os dois do `.git`, que vai para a imagem a cada build. Defina só se montar a imagem sem o `.git`. |
| `ZAPBOT_HEARTBEAT_FILE` | `/tmp/zapbot-heartbeat.json` | Arquivo do [heartbeat](operation.md#saúde-do-container-heartbeat). Padrão: `zapbot-heartbeat.json` no diretório temporário. Lido pelo `docker/app/healthcheck.js`. |
| `ZAPBOT_HEARTBEAT_MAX_AGE_S` | `90` | Idade máxima, em segundos, do heartbeat para o healthcheck considerar o bot saudável. |
| `ZAPBOT_EGRESS_FIREWALL` | `1` | Firewall de egresso (bloqueia o acesso à rede interna e fecha o SSRF do `/get`). Fica no `docker/docker-compose.yml`, não no `config/default.env`; precisa do `cap_add: NET_ADMIN`. Use `0` para desligar. |

## Idioma

O idioma do bot é o setting `zapbot.lang`: `en_US` (padrão) ou `pt_BR` (`/set zapbot.lang pt_BR`).
Ele traduz a ajuda (`-h` e `/help`) e também as respostas, os avisos, os erros, as datas e os
números do bot (`11/12/2026` e `1,234` em `en_US`; `12/11/2026` e `1.234` em `pt_BR`). As
descrições que o `/set` mostra de cada setting ainda estão em português.

## Serviços externos

Comandos que consultam serviços na internet. Só duas precisam de chave (OpenAI e GIPHY; a da Aptos é opcional); os outros funcionam
sem configuração.

| Comando | Serviço | Chave |
|---|---|---|
| `/gpt`, `/tldr`, `/draw` | [OpenAI](https://platform.openai.com/) (pago por uso) | `OPENAI_API_KEY` ou setting `gpt.api.key` |
| `/giphy` | [GIPHY](https://developers.giphy.com/) (chave beta: 100 chamadas/hora) | `GIPHY_API_KEY` ou setting `giphy.api.key` |
| `/translate` | [Google Translate](https://translate.google.com/) (acesso gratuito, não oficial, sem chave; pode ser limitado por IP) | — |
| `/weather` | [Open-Meteo](https://open-meteo.com/) | — |
| `/cve`, `/walissu` | [NVD](https://nvd.nist.gov/) (~5 consultas a cada 30 s) | — |
| `/news` | Feeds RSS (g1, Gazeta do Povo, The Hacker News...) | — |
| `/stocks` | [Yahoo Finance](https://finance.yahoo.com/) (moedas e ações; reserva das moedas: [AwesomeAPI](https://docs.awesomeapi.com.br/)) e [Binance](https://www.binance.com/) para o USDT | — |
| `/crypto` | [Binance](https://www.binance.com/) | — |
| `/defi` | RPC da Solana (setting `defi.solana.rpc`), a [API da Orca](https://www.orca.so/), o RPC da HyperEVM (setting `defi.hyperevm.rpc`, para o Project X), a API da Aptos (settings `defi.aptos.rpc` e `defi.aptos.indexer`, para a Liquidswap), a [API do Morpho](https://docs.morpho.org/) (setting `defi.morpho.api`) e os contratos do [Aave V3](https://aave.com/docs) pelos RPCs da Ethereum e da Base (`ETHEREUM_RPC_URL`, `BASE_RPC_URL`) | — |
| `/kernel` | [kernel.org](https://www.kernel.org/) | — |
| `/meme` | [imgflip](https://imgflip.com/) | — |
| `/pixelart` | [16colo.rs](https://16colo.rs/) | — |

Para as chaves, a variável do `config/default.env` tem prioridade; se estiver vazia, vale o setting, que dá
para trocar pelo WhatsApp com `/set` sem reiniciar.

## OpenAI (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `OPENAI_ADMIN_KEY` | `sk-admin-...` | Chave de **admin** da OpenAI, só do `/gpt -usage` (a Usage API não aceita a chave normal). Se estiver vazia, o bot usa o setting `gpt.admin.key`; sem nenhuma das duas, o `-usage` mostra só os limites. Crie em platform.openai.com › Organization › Admin keys. |
| `OPENAI_API_KEY` | `sk-proj-...` | Chave da OpenAI usada pelo `/gpt` e pelo `/tldr`. Se estiver vazia, o bot usa o setting `gpt.api.key`; sem nenhuma das duas, perguntas e resumos são recusados. A consulta e a configuração do modelo pelo `/gpt -m` continuam disponíveis. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Modelo do `/gpt` e do `/tldr`. Se estiver vazio, o bot usa o setting `gpt.api.model` (padrão `gpt-4o-mini`), que dá para trocar pelo WhatsApp com `/gpt -m`. Preenchido, tem prioridade sobre o setting. |
| `OPENAI_TIMEOUT_MS` | `60000` | Tempo máximo de espera pela resposta, em ms. Se estiver vazio, o bot usa o setting `gpt.timeout.ms` (60000). |

A estimativa de custo do rodapé `-status` do `/gpt`, do `/tldr` e do `/draw` usa o setting
`gpt.pricing`, que o `gpt.pricing.auto` mantém atualizado (veja [Settings](settings.md)).

## Interface web (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `ZAPBOT_WEB_ALERTS_LOG_ONLY` | `false` | `true` deixa todos os avisos da [interface web](web.md) (acessos, senha errada, 2FA, o link de configuração...) só no log: nada no seu privado, no e-mail nem no push. **Por cima** do setting `zapbot.web.alertsLogOnly`; se estiver vazia, vale o setting (desligado por padrão). |
| `ZAPBOT_WEB_ENABLED` | `true` | `true` ou `false` liga ou desliga a [interface web](web.md), **por cima** do setting `zapbot.web.enabled`. Se estiver vazia, vale o setting (ligado por padrão). Sem login ainda, o primeiro início mostra um link de uso único para escolher pela web ([primeira configuração](web.md#primeira-configuração-em-poucos-cliques)); o QR Code do WhatsApp também fica lá, em `http://<ip>:3200/qr`. É lida quando o bot inicia. |
| `ZAPBOT_WEB_URL` | `http://192.168.1.253:3200` | O endereço pelo qual você abre a interface, que a mensagem de inicialização mostra. No Docker o container não sabe o IP do servidor, então preencha. O setting `zapbot.web.url`, quando preenchido, tem prioridade sobre ela. |
| `ZAPBOT_WEB_HOST` | `0.0.0.0` | O endereço em que ela escuta, **por cima** do setting `zapbot.web.host`. A imagem do Docker já define `0.0.0.0`. |
| `ZAPBOT_WEB_PORT` | `3200` | A porta em que ela escuta, **por cima** do setting `zapbot.web.port` (3200 por padrão). No Docker Compose a porta publicada acompanha. |
| `ZAPBOT_WEB_BIND` | `127.0.0.1` | Só no Docker Compose: onde o host publica a porta. `127.0.0.1` (padrão) só atende o próprio host; `0.0.0.0` abre para a rede (prefira um proxy HTTPS na frente). |
| `ZAPBOT_WEB_TLS` | `true` | Só no Docker: o nginx responde HTTPS na `ZAPBOT_WEB_PORT` (3200), com um certificado autoassinado em `cache/nginx/certs/` (coloque o seu lá para um válido), e o Node vai para `127.0.0.1:ZAPBOT_WEB_BACKEND_PORT`. Logs em `cache/nginx/logs/`. `false`: HTTP puro, como antes. Veja [HTTPS no Docker](web.md). |
| `ZAPBOT_WEB_BACKEND_PORT` | `3000` | Docker com `ZAPBOT_WEB_TLS`: a porta do Node dentro do container, só em `127.0.0.1`. |
| `ZAPBOT_WEB_TRUST_PROXY` | | `true` ou `false`, **por cima** do setting `zapbot.web.trustProxy`. O nginx da imagem a liga (e acrescenta `127.0.0.1` ao `ZAPBOT_WEB_TRUSTED_PROXIES`). |
| `ZAPBOT_WEB_TRUSTED_PROXIES` | `192.0.2.10` | IPs dos proxies reversos que se conectam diretamente à interface web, separados por vírgula. Usada quando `zapbot.web.trustProxy` está ligado. |

No Docker as variáveis do `config/default.env` chegam ao container, e as do `docker/default.env` também (e
ganham). O Compose lê `ZAPBOT_WEB_BIND` e `ZAPBOT_WEB_PORT`, para publicar a porta, só do `docker/default.env`:
coloque-as lá. O `make` passa o arquivo ao Compose (`--env-file docker/default.env`); rodando o `docker compose` na
mão, passe essa opção também. Essas variáveis são lidas quando o bot inicia: depois de mudar uma, `make deploy` de
novo.

A página de Settings da interface mostra, só para leitura, os settings que uma dessas variáveis decide.

## Aave V3 (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `AAVE_WALLET_ADDRESS` | `0x1234...abcd` | Carteira (endereço público, `0x` e 40 caracteres hexadecimais) consultada pelo [`/defi aave`](commands/defi.md#aave-v3) quando não há carteira cadastrada (`/defi aave -wallet`). Se estiver vazia, o bot usa o setting `defi.aave.wallet`. Nunca coloque aqui chave privada nem seed: a consulta é só de leitura. |
| `ETHEREUM_RPC_URL` | `https://eth-mainnet.g.alchemy.com/v2/<chave>` | RPC da Ethereum do `/defi aave`. Se estiver vazio, vale o setting `defi.ethereum.rpc` (o público, que limita as consultas). |
| `BASE_RPC_URL` | `https://base-mainnet.g.alchemy.com/v2/<chave>` | RPC da Base do `/defi aave`. Se estiver vazio, vale o setting `defi.base.rpc` (o público, que limita as consultas). |

## Aptos (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `APTOS_API_KEY` | `aptoslabs_...` | Chave da API da Aptos ([Geomi](https://geomi.dev/docs/start)) usada pelo [`/defi liquidswap`](commands/defi.md#api-da-aptos). Opcional: sem ela, vale o limite anônimo por IP. Se estiver vazia, o bot usa o setting `defi.aptos.apikey`. |

## Morpho (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `MORPHO_WALLET_ADDRESS` | `0x1234...abcd` | Carteira (endereço público, `0x` e 40 caracteres hexadecimais) consultada pelo [`/defi morpho`](commands/defi.md#morpho) quando não há carteira cadastrada (`/defi morpho -wallet`). Se estiver vazia, o bot usa o setting `defi.morpho.wallet`. Nunca coloque aqui chave privada nem seed: a consulta é só de leitura. |

## GIPHY (opcional)

| Variável | Exemplo | Descrição |
|---|---|---|
| `GIPHY_API_KEY` | | Chave do GIPHY usada pelo `/giphy` ([developers.giphy.com](https://developers.giphy.com/)). Se estiver vazia, o bot usa o setting `giphy.api.key` (`/set giphy.api.key <chave>`). |

### Como gerar a chave do GIPHY

1. Crie uma conta (ou entre) em [developers.giphy.com](https://developers.giphy.com/) e abra o
   **Dashboard**.
2. Clique em **Create an API Key** e escolha a opção **API** (a opção SDK é para apps mobile).
3. Dê um nome ao app (ex.: `zapbot`) e uma descrição curta, aceite os termos e confirme.
4. A chave aparece no Dashboard. Copie e configure de um dos jeitos:
   - no `config/default.env`: `GIPHY_API_KEY=suachave` (vale no próximo start), ou
   - pelo WhatsApp, sem reiniciar: `/set giphy.api.key suachave` (o `GIPHY_API_KEY` do `.env`, se
     existir, tem prioridade).

A chave **beta** permite **100 chamadas por hora**, conforme a
[documentação do GIPHY](https://developers.giphy.com/docs/api/). Quando a consulta falha, o comando
avisa que não conseguiu buscar o GIF. Para uma cota maior, solicite a aprovação do app no Dashboard
e consulte as condições de produção do serviço.

## Google Translate (opcional)

Nenhuma variável necessária: o `/translate` usa o Google Translate sem chave. O único custo é o
possível limite por IP.

## Modelos locais do /stt e do /tts

| Variável | Exemplo | Descrição |
|---|---|---|
| `STT_MODELS` | `all` | Desligado por padrão: só os modelos padrão (os da imagem). `all` baixa os 15 modelos do [`/stt`](commands/stt.md) (faster-whisper, ~20 GB) em segundo plano, então o `-model` e um `/set stt.model` nunca esperam download; ou uma lista, como `large-v3-turbo,medium` |
| `TTS_VOICES` | `all` | Desligado por padrão. `all` baixa as 183 vozes do [`/tts`](commands/tts.md) (Piper, ~11 GB); ou ids, como `pt_BR-cadu-medium,en_US-ryan-high` |
| `STT_MODEL` | `large-v3` | O modelo que o `/stt` usa por padrão (o padrão do `stt.model`; um `/set` continua mudando). Padrão `large-v3`, o melhor, na imagem; o `large-v3-turbo` chega perto e é bem mais rápido. **Mudou e reiniciou o bot: o setting passa para o novo, e ele é baixado no início**; um `.env` sem mudança nunca desfaz um `/set` |
| `TTS_VOICE_PT` | `pt_PT-tugão-medium` | A voz que o `/tts` usa em português por padrão (o padrão do `tts.voice.pt`): a tuga, na imagem. Mudou e reiniciou: o mesmo do `STT_MODEL` |
| `TTS_VOICE_EN` | `en_US-lessac-high` | A voz que o `/tts` usa em inglês por padrão (o padrão do `tts.voice.en`). Mudou e reiniciou: o mesmo do `STT_MODEL` |
| `ZAPBOT_MODELS_PREFETCH` | `false` | `false`: sem lista e sem download no início (o primeiro uso de um modelo continua baixando) |

**Os melhores são os padrões, e vêm na imagem**: o `large-v3` no `/stt`, e a `pt_PT-tugão-medium` (a voz tuga) e a
`en_US-lessac-high` no `/tts`, então os dois respondem desde o primeiro minuto, sem download. Outro modelo ou voz é
baixado na primeira vez que for usado, para o volume `zapbot_models` (`/app/models`: sobrevive a uma imagem nova, e
toda [instância](operation.md) usa o mesmo, então um modelo é baixado uma vez só; enquanto uma instância baixa, as
outras esperam). **Com
`all`**, o bot baixa todos eles **em segundo plano** depois do início, um de cada vez (os menores primeiro): ~31 GB,
cerca de 2 h, e daí nenhum `-model` ou voz espera. Um download nunca deixa o disco com menos de 5 GB livres (o log diz
qual pulou), e a Saúde mostra os dos settings e uma contagem dos outros. O início lista todos os modelos que existem,
com ✅ nos que já estão aqui:

```text
[!] 🎙️ STT STT_MODELS=all: ready large-v3 (image, 2.88 GB); downloading 14 models (≈ 17.19 GB) in the background
[!] 🎙️ STT available: tiny.en, tiny, base.en, base, small.en, small ✅, medium.en, medium, large-v1, large-v2, large-v3, large, distil-large-v2, distil-medium.en, distil-small.en, distil-large-v3, distil-large-v3.5, large-v3-turbo ⬇️, turbo
[!] 🎙️ STT: downloading large-v3-turbo (≈ 1.6 GB) to /app/models/whisper...
[+] 🎙️ STT: large-v3-turbo ready (1.5 GB) in 2 min
```

Um nome que não existe é avisado com os parecidos (`'pt_BR-fabe-medium' does not exist; close ones: …`). Depois,
`/set stt.model large-v3-turbo` passa a usá-lo. **Trocar o setting para um modelo que não está aqui já começa o
download**, com um aviso no seu privado (`⬇️ Atualizando o /stt: baixando large-v3-turbo (≈ 1.6 GB) em segundo
plano. Aguarde…`) e outro quando estiver pronto; um `/stt` nesse meio-tempo pede para aguardar em vez de baixar duas
vezes. O mesmo vale para `tts.voice.pt` e `tts.voice.en`. E `/stt model` (sem o traço) pergunta "você quis dizer
`-model`?".

## E-mail (QR Code e alertas)

| Variável | Exemplo | Descrição |
|---|---|---|
| `QRCODE_WEB_ONLY` | `"true"` / `"false"` | Com a [interface web](web.md#parear-pela-web) ligada, o QR Code vai só para ela (a Saúde): nem o terminal, nem o e-mail; o terminal diz `QR Code #1: sent only to the web (QRCODE_WEB_ONLY): <web>/qr`. Com a web desligada, é ignorado. Padrão: `"false"`. Veja [onde o QR aparece](installation.md#autenticação-qr-code-no-terminal-ou-por-e-mail). |
| `QRCODE_EMAIL_ENABLE` | `"true"` / `"false"` | Liga o envio do QR Code por e-mail. Com `false`, ele aparece no terminal (e na web, quando ela está ligada, com o endereço dela no terminal e no e-mail). Os [alertas por e-mail](emails.md#alertas-por-e-mail) não dependem dele. |
| `QRCODE_EMAIL_FALLBACK_TERMINAL` | `"true"` / `"false"` | Se o envio do QR por e-mail falhar, mostra o QR no terminal. Padrão: `"true"`. |
| `QRCODE_EMAIL_SMTP_HOST` | `smtp.mail.yahoo.com` | Servidor SMTP. |
| `QRCODE_EMAIL_SMTP_PORT` | `465` | Porta SMTP. **465** (SSL implícito) ou **587** (STARTTLS, com TLS obrigatório: a senha nunca vai em texto puro); qualquer outra porta é tratada como SSL implícito. O certificado do servidor é validado: servidores com certificado autoassinado/inválido são recusados, porque um MITM capturaria a senha e o QR Code (que dá acesso à conta). |
| `QRCODE_EMAIL_IMAP_HOST` | `imap.mail.yahoo.com` | Servidor IMAP (porta 993, SSL). Opcional: sem ele o `/bot -flush-email` fica desativado. Usa o login do SMTP (`_USER` e `_PASS`). Veja [Limpar o e-mail](commands/bot.md#limpar-o-e-mail). |
| `QRCODE_EMAIL_SMTP_USER` | `minhaconta@yahoo.com.br` | Usuário de login no SMTP. |
| `QRCODE_EMAIL_SMTP_PASS` | `abcd efgh ijkl mnop` | Senha do SMTP. Use a credencial SMTP exigida pelo provedor; em contas com senha de app, configure essa senha em vez da senha de login. |
| `QRCODE_EMAIL_SMTP_FROM` | `ZapBot <minhaconta@yahoo.com.br>` | Remetente. O endereço deve ser o mesmo da conta SMTP, senão o provedor rejeita ou o e-mail cai no spam. |
| `QRCODE_EMAIL_SMTP_TO` | `Fulano <fulano@gmail.com>` | Destinatário que vai receber o QR (e os [alertas por e-mail](emails.md#alertas-por-e-mail)). É também o destino `email` do `-to`, usado em alertas, backups, `/watch` e `/bot -status`. |
| `QRCODE_EMAIL_SMTP_ANTIPHISHING` | `MinhaFraseSecreta42` | Código anti-phishing exibido em todo e-mail do bot. Veja [Troque o código anti-phishing](emails.md#troque-o-código-anti-phishing). |

### Por que configurar o e-mail com cuidado

Quando `QRCODE_EMAIL_ENABLE="true"`, **o e-mail é o lugar onde o QR aparece**: ele não é desenhado
no terminal, a não ser que o envio falhe. Se host, porta, usuário ou senha estiverem errados, o
envio falha (o erro aparece nos logs como `Erro ao enviar QR por email`) e, com
`QRCODE_EMAIL_FALLBACK_TERMINAL="true"` (o padrão), o QR sai nos logs para você parear do mesmo
jeito. Com `"false"`, o bot fica esperando um pareamento que você nunca vai conseguir fazer.

Antes de habilitar:

1. Confira host/porta SSL do seu provedor (ex.: Gmail `smtp.gmail.com:465`, Yahoo
   `smtp.mail.yahoo.com:465`).
2. Gere uma senha de app e use-a em `QRCODE_EMAIL_SMTP_PASS`.
3. Suba o bot e verifique nos logs a linha
   `QR Code #1 received at (...) and sent to '...' (messageId=...)`.
4. Se algo der errado, coloque `QRCODE_EMAIL_ENABLE="false"` e leia o QR pelos logs.

Lembre também que **quem tiver acesso a esse QR pode sequestrar sua conta de WhatsApp**: mande-o
apenas para um e-mail que só você lê.

## Exemplo completo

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
QRCODE_EMAIL_SMTP_TO="Eu <eu@exemplo.com>"
QRCODE_EMAIL_SMTP_ANTIPHISHING="TroqueEstaFrase-7f3a"
```

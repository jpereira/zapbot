# Desenvolvimento

## Docker (Makefile)

Existe um só serviço, o `zapbot` do `docker/docker-compose.yml`, que usa o `config/default.env`. O
`Makefile` tem atalhos para ele:

```bash
make help    # lista todos os alvos
make build   # build da imagem zapbot
make deploy  # build + (re)cria o container
make shell   # shell dentro do container
make stop    # para o container que estiver rodando (fica parado até o make deploy)
make clean   # remove o container e a imagem zapbot
make recreate # clean + build sem cache + sobe uma instância nova (volumes intactos)
make destroy # clean + apaga os volumes (sessão do WhatsApp e cache!)
make docs    # site da documentação local (veja Documentação)
```

Os alvos não mostram os comandos que executam. Para depurar, `Q=` (ou `V=1`) mostra todos, inclusive
os das chamadas internas de outros alvos:

```bash
make Q= DOCK_REMOTE=1 deploy   # mostra cada comando docker executado
make V=1 check               # o mesmo, com V=1
```

O destino das operações Docker e dos testes é selecionado por `DOCK_REMOTE`: `0` (padrão) usa o
Docker desta máquina; `1` usa o do servidor remoto. O serviço é sempre o `zapbot`. O endereço e o contexto aceitam valores do ambiente ou da linha de comando:

```bash
make test                    # testes do checkout local
make DOCK_REMOTE=1 test      # testes da imagem em execução no homelab
make DOCK_REMOTE=1 deploy      # build + recria o bot remoto, e roda o smoke test
make DOCK_REMOTE=1 smoke     # só o smoke test: o bot subiu?
make DOCK_REMOTE=1 recreate  # o mesmo, mas com a imagem refeita do zero (sem cache)
make DOCK_REMOTE=1 logs      # logs do bot remoto (segue depois de um deploy; Ctrl+C sai)
make DOCK_REMOTE=1 shell     # shell dentro do bot remoto
make DOCK_REMOTE=1 DOCKER_REMOTE_SERVER=ssh://root@homelab.local REMOTE_CONTEXT=homelab test

export DOCK_REMOTE=1
export DOCKER_REMOTE_SERVER=ssh://root@homelab.local
export REMOTE_CONTEXT=homelab
make test                    # remoto, usando as variáveis exportadas
make DOCK_REMOTE=0 test      # local, mesmo com DOCK_REMOTE=1 no ambiente
```

**Smoke test depois do deploy.** O `make deploy` termina com o `make smoke` (`scripts/smoke.sh`), que
espera o container novo subir e confere que ele está rodando, que carregou os comandos e que o
WhatsApp conectou. Ele falha (saída 1) se o container parou ou se os comandos não carregaram a tempo;
se o WhatsApp não conectou a tempo (esperando o QR code, por exemplo) ou o log tem linhas de erro
`[*]`, só avisa. A espera é de 120 s, e dá para mudar com `SMOKE_PRAZO=300`:

```text
$ make DOCK_REMOTE=1 deploy
...
smoke: ok, 65 comandos carregados

$ make DOCK_REMOTE=1 smoke SMOKE_PRAZO=30
smoke: FALHOU, o container zapbot não está rodando
```

`DOCKER_REMOTE_SERVER` tem como padrão `ssh://root@homelab.local`; `REMOTE_CONTEXT`, `homelab`;
e `LOCAL_CONTEXT`, `default`. O nome do contexto não faz parte do endereço SSH. Definir apenas o
endereço ou o contexto não ativa o modo remoto: use `DOCK_REMOTE=1`. Cada comando Docker passa o
contexto explicitamente, sem trocar o contexto global. O alvo `context` cria o contexto remoto ou
atualiza seu endereço quando ele difere de `DOCKER_REMOTE_SERVER`.

No modo remoto, `test` e `test.coverage` usam o código da imagem implantada, sem enviar o checkout
local, fazer build ou reiniciar o bot. Banco, rede e WhatsApp são simulados; a sessão e o cache do
bot não são usados pelos testes. `TEST_ARGS` e `DEBUG_TESTES` também são enviados aos testes no
container remoto.

`deps`, `lint`, `check` e `docs*` trabalham sempre no checkout local. `check` valida lint, testes
locais e documentação, independentemente do destino. `clean` remove o container e a imagem do
ambiente selecionado, preservando os volumes, e apaga o cache de build do contexto Docker
selecionado. `destroy` remove também os volumes: a sessão e o cache se perdem, e um novo `deploy` pede
o QR Code. `prune` limpa mídia e mensagens.

## Estrutura do código

O `app.js` só faz o bootstrap (carrega o `.env`, prepara o banco, cria o cliente, registra os
eventos e inicia as tarefas periódicas). O código fica em `src/`:

```text
app.js                  bootstrap, na ordem de inicialização
src/
  constants.js         diretórios, janelas de tempo, binários externos
  botPhone.js        número configurado e identificação do bot no WhatsApp
  version.js             a versão com o commit e a tag (ou HEAD e o (devel)) que estão rodando, lidos do .git
  state.js             estado da conexão, compartilhado entre os módulos
  log.js                print* coloridos (e a linha dos comandos desconhecidos)
  debug*.js             contexto, instrumentação, regex, dados dos logs e cópia para chats
  db.js                 SQLite (dbGet/dbAll/dbRun) e o sinal dbPronto
  initialization.js      tabelas + carga dos settings
  settings.js           SETTINGS_SCHEMA, getSetting/setSetting e a validação dos valores persistidos
  botConfig.js          os comandos (src/commands/commands.js) carregados e conferidos no boot
  roles.js              os roles dos comandos (USER, ADMIN, OWNER) e o mais restrito de vários
  execute.js           o que todo comando faz antes do handler: ler as opções, o que cada um pode (role e outrosChats) e o contexto
  client.js            cliente do whatsapp-web.js, a marca dos envios do bot e o concluirAviso (o "Processando…" ou a pergunta viram a conclusão)
  connection.js            QR Code, eventos de conexão, reinício e watchdog
  backup.js             backup do banco (/backup): criação, diário, retenção e restauração
  email.js              SMTP e alertas por e-mail
  polls.js           votos das enquetes (vote_update) e o placar do /poll -r
  heartbeat.js          prova de vida para o HEALTHCHECK do Docker
  api.js                a API HTTP local opcional (/health, /status, /notes, /send) e o servidor MCP experimental (zapbot.api.enabled, zapbot.mcp.enabled)
  usageLimit.js          o limite de uso por pessoa (/bot +limit, /usage): reserva, devolução e a janela de cada período
  usageCollector.js         coleta o que um comando responde (AsyncLocalStorage), para só as chamadas bem-sucedidas contarem
  contactPhotos.js, vcard.js   /contacts: as fotos (cache/contacts) e o vCard 3.0
  process.js           crash e sinais (docker stop)
  cleanup.js            retenção e limpeza periódica
  stats.js              contadores do /stats
  status.js             relatório do /bot -status e o envio diário (pela agenda)
  system.js            /bot -info: versões (Node.js, whatsapp-web.js, Chromium, yt-dlp, ffmpeg...), as novas e o sistema
  currencies.js, quotes.js, priceAlerts.js   /crypto, /stocks e alertas de preço
  aliases.js            resolução, listagem e execução (as de texto) dos atalhos persistidos no banco
  schedule.js             /cron: leitura, lista e envio na hora
  notes.js              /notes: anotações, #tags (e a descrição), imagens, o PDF do -export e o -alert (aviso numa data/hora, uma vez)
  diagnostics.js        /bot -test: a bateria de testes (cache, disco, banco, WhatsApp, internet, velocidade, SMTP...)
  imap.js               /bot -flush-email: cliente IMAP mínimo (conta e esvazia Sent e Trash)
  textCommands.js    os {/comando} e o \n no texto (o /cron e o /alias): conferidos ao criar e rodados no envio
  media.js              /get e /sticker: os argumentos do ffmpeg, o recorte da figurinha (sharp) e a prévia do link
  stickerText.js       /sticker -txt: os quadros em PNG (sharp) e o WebP animado (ffmpeg)
  greetings.js          /welcome e /goodbye: a mensagem de cada grupo (tabela `group_greetings`) e os eventos group_join/group_leave
  screenshot.js         /screenshot: a imagem de uma página (contexto isolado, anti-SSRF em cada requisição)
  calendar.js           /calendar: o evento de um texto (leitor local, JSON do ChatGPT), o .ics, o link e o JSON do Google Calendar
  web/                  a interface web: server.js (login, sessões), data.js, notes.js, lists.js, stats.js, manage.js, export.js, public/ (a página)
  carbon.js             /carbon: o código como imagem de janela de editor (SVG transformado em PNG pelo sharp)
  openai.js             modelos aceitos pelo /gpt
  openaiChat.js         chamada ao chat da OpenAI (/gpt e /tldr) e o rodapé de status (bytes, tokens, custo)
  i18n.js               t('chave', {vars}) e o idioma do bot (o setting zapbot.lang)
  locales/              os catálogos: <lang>.js (a ajuda) e <lang>/*.js (um arquivo por assunto), e
                        pt_BR/definitions/ (o texto em português de cada comando)
  login.js              /bot -login: a senha (scrypt) que transforma quem é de fora em admin
  monitor.js, monitorHistory.js, presence.js   /monitor: contatos, histórico e uma consulta de presença por vez
  contacts.js, options.js                    contatos/@lid e o parser de opções
  destinations.js           o -to/alvo: contato ou grupo pelo nome, menção (@), número ou e-mail, e o envio ao destino
  choices.js           a lista numerada para escolher (vários contatos/grupos) e a confirmação sim/não (só de quem deu o comando)
  flood.js              proteção contra flood (o mesmo comando além do limite: um aviso e silêncio)
  permissions.js         quem usa os comandos (user, admin delegado), e quais (bot.users, +cmd|-cmd)
  mute.js               /mute: quem está silenciado, os avisos cortados e a origem de cada aviso
  defi/                 Solana, HyperEVM, Aptos e EVM (RPC, indexador, Multicall3), a Orca, o Project X, a Liquidswap, o Morpho e o Aave V3 (/defi) e o -alert de saída da faixa
  watch/                regras e verificação do /watch
  events/              message_create, apagadas, editadas, reações
  commands/             commands.js (carrega definitions/), um arquivo por comando,
                        index.js (HANDLERS) e base.js (ajuda e utilitários)
  commands/definicoes/  a definição de cada comando (cmd, opções, role...), um arquivo por comando, com o texto em inglês
  commands/localize.js o texto do comando no idioma do bot (junta o locales/pt_BR/definitions/<cmd>.json)
  commands/openaiCommon.js  o que o /gpt e o /draw repartem: o aviso "Processando", o rodapé de status e a troca de modelo
  commands/draw.js      /draw (e a imagem/GIF do /gpt -img, -gif)
  util/                 arquivos, formatação, datas digitadas (when.js), PDF (pdf.js), processos externos, URLs
tests/                  testes automatizados (veja Testes)
```

A instrumentação do [`/debug`](commands/debug.md) é instalada depois do `.env`, antes dos módulos do
bot. Ela envolve as funções exportadas de `src/` durante o carregamento pelo CommonJS, preservando
retornos síncronos, promises e o `this`. Os rastros de funções começam no nível `1`; Axios, SMTP,
processos e métodos do WhatsApp ficam no `2`; consultas ao banco e resultados, no `3`. O contexto
por execução usa `AsyncLocalStorage` para manter chat e profundidade das chamadas. O módulo de log
aplica o filtro e a ocultação de credenciais antes do console e da fila de cópia.

## Testes

Os testes usam o test runner do próprio Node (`node:test`), sem dependência extra. Fora do Docker
precisam do **Node 22.13 ou mais novo** (por causa do `node:sqlite`) e das dependências instaladas
(`make deps`); no container (`make shell`) é só rodar `make test`.

```bash
make deps                                  # instala as dependências do package-lock.json
make test                                  # toda a suíte
make lint                                  # ESLint (eslint.config.js)
make test TEST_ARGS=--test-name-pattern=mask  # filtra pelo nome dos testes
DEBUG_TESTES=1 make test                    # mostra o log do bot durante os testes
make test.coverage                          # cobertura de src/
make docs.build                            # documentação em modo estrito
make check                                 # lint + testes + documentação
make hooks                                 # lint + testes antes de cada commit (.githooks/pre-commit)
make DOCK_REMOTE=1 test                     # testes da imagem em execução no servidor
```

Rode `make hooks` uma vez por clone: ele aponta o `core.hooksPath` para `.githooks/`, e o hook `pre-commit`
roda o ESLint e a suíte inteira (uns 30 s) e barra o commit se algum falhar. Ele confere o working tree,
staged ou não; `git commit --no-verify` pula uma vez.

No GitHub, o workflow **Tests** (`.github/workflows/ci.yml`) roda o `make lint`, o `make test` e o
`make docs.build` a cada push no `main` e em cada pull request; o selo no topo do README e da página
inicial mostra o resultado do último run.

Dois avisos de versão nova ficam no GitHub:

- **Dependabot** (`.github/dependabot.yml`): toda segunda de manhã, abre PRs com as versões novas
  das dependências npm (as de desenvolvimento num PR só) e da imagem base do Docker (`docker/app`).
  Ficam de fora o `whatsapp-web.js`, que é um commit fixado do `main` (o
  [`/bot -info`](commands/bot.md#informações-do-sistema) avisa as novidades dele), e a troca de
  major do Node, que é manual.
- **yt-dlp** (`.github/workflows/yt-dlp.yml`): todo dia às 09:00, confere a última versão no PyPI e,
  se for nova, abre a issue "yt-dlp X disponível", com os comandos para refazer a imagem, e fecha a
  da versão anterior. A imagem instala a última a cada build: o aviso é para saber quando refazer.

Quando um alerta de segurança é numa dependência indireta que ainda pede a versão vulnerável, a
correção vai no `overrides` do `package.json`, que força a versão no lock. Hoje há um:

- `basic-ftp` `^6.2.1` ([GHSA-c475-qrg2-pj4r](https://github.com/advisories/GHSA-c475-qrg2-pj4r)):
  vem de `whatsapp-web.js → puppeteer → … → get-uri`, que ainda pede `^5.3.1`. Tire o override
  quando o `get-uri` passar a aceitar a 6 (`npm ls basic-ftp` mostra quem pede o quê).

Nada sai da máquina: o `tests/helpers/environment.js` troca, antes de carregar o bot, o WhatsApp (um
cliente falso que guarda o que o bot enviou), o SQLite (em memória), a rede (`axios` com respostas
registradas por URL; uma URL sem resposta falha o teste), o SMTP, o `yt-dlp`/ `ffmpeg` e o `sharp`.
O banco e as mídias ficam numa pasta temporária (`ZAPBOT_CACHE_DIR`), nunca no `cache/`.

As mensagens passam pelo `message_create` de verdade (gravação, `/stats`, `/watch`, permissões e o
parser de opções), e o teste falha se o bot registrar um erro inesperado no log. O
`tests/helpers/bot.js` tem os atalhos: `bot.responder('/show -2')` devolve o que o bot respondeu,
`bot.apagar(msg)` e `bot.editar(msg, 'novo')` disparam os eventos, `bot.reiniciar()` limpa tudo
entre os casos. As mensagens que o bot envia têm o `edit()` do whatsapp-web.js: troca o texto no
lugar (com `editada: true`) e dispara o `message_edit`; com `bot.client.recusarEdicao = true`, ele
devolve `null`, como quando o WhatsApp não deixa editar.

| Arquivo | O que cobre |
|---|---|
| `schedule.test.js` | Datas digitadas (`6h`, `+2h`, `às 18h`, `sexta`...) e o `/cron`, nos modos mensagem e lembrete, com vários `-to` num item só, `-edit`, `-pause`/`-resume` e os `{/comando}` e o `\n` no texto (e o `-test`) |
| `alias.test.js` | Cadastro persistente, descrições com aspas retas e curvas, listagem, remoção individual e total, nomes reservados, argumentos adicionais, permissões do destino e os aliases de texto (`{/comando}`, `\n` e as permissões de cada comando) |
| `deleted-edited.test.js` | Eventos de apagar/editar (o Nome do aviso vem da agenda) (e os avisos `show.alert.*`) e o `/show` (apagadas, editadas e status, o chat pedido e a busca `-q`) |
| `show-history.test.js` | `/show -a`: o histórico geral por mês, dia e hora, o período, as partes, as últimas N, a busca e o `-f -a -yes` |
| `ascii.test.js` | O `/ascii`: as 5 linhas dentro do bloco de código, a quebra pela largura (`-w`), o `-c`, o texto da mensagem respondida, acentos e erros |
| `backup.test.js` | `/backup` (criação, lista, restauração, envio no privado, por e-mail e com um ou vários `-to`) e o backup diário |
| `batch.test.js` | O `/batch`: a separação em blocos (linhas em branco, URLs e `/` que não é comando), o resumo, o `-dry`, o `-stop`, a recusa de `/batch` dentro de `/batch` e o uso só pelo dono |
| `block.test.js` | `/block` e `/unblock`: pelo nome, pelo número, respondendo, a lista (com os `@lid` convertidos para o telefone) e o nº dela, e o `/unblock -all` |
| `bump.test.js` | Release e bump em repositórios temporários, versões dos exemplos, tags existentes e prévia sem alterações |
| `channels.test.js` | Identificação de canais `@newsletter` nos avisos e no `/show` |
| `commands.test.js` | `/help` (só com os comandos de quem pediu), `/debug`, `/uptime`, `/version`, `/ping`, `/noffa`, `/bot` (o `-h` em blocos, o status sem opção, o `-on`/`-off`, o `-list-users`, e o `-info`, com as versões novas do yt-dlp e do whatsapp-web.js), `/set` (e o `-append`/`-rm`) |
| `connection-email.test.js` | Eventos de conexão, reinício (e as novas tentativas sem internet, no boot e no reinício, e o vigia do `ready`), watchdog, alertas por e-mail, crash e `docker stop` |
| `configuration.test.js` | `commands.js`, settings (e a validação dos valores persistidos), parser de opções, ajuda (uma forma do uso e um exemplo por linha) e a coerência entre config, código, README e `docs/` (inclusive a ordem alfabética, os links e a versão estável da instalação) |
| `quotes.test.js` | `/stocks`, `/crypto` (e o filtro por moeda) e os alertas de preço (com um ou vários `-to`, o `-msg` e o `-rm` de vários) |
| `debug.test.js` | Níveis, parser dos comandos, filtro com destaque, logs de inicialização, cópia para chats e ocultação de credenciais |
| `defi.test.js` | Solana (base58, PDA), contas da Orca (conferidas com o SDK oficial), o Project X (HyperEVM simulada), a Liquidswap (Aptos simulada: indexador e fullnode, com o preço das pools estáveis e a chave da API), o Morpho (API simulada, com as contas conferidas com as da API), o Aave V3 (blockchain simulada, com o Multicall3 de verdade) e o `/defi`: o filtro por protocolo, o `-rm` de vários, os endereços (inteiros só no privado), a lista (com o 🔔 e o limite), o resumo do `-fees` (com o total e o `-alert`) e o `-alert` (saída e volta da faixa, o `-fees`, o `-alert` no cadastro e vários `-to`) |
| `dependencies.test.js` | Carregamento das dependências sem aviso do módulo `punycode` |
| `diagnostics.test.js` | O `/bot -test`: os itens com ✅/❌/➖ (rede simulada), a falha de um teste na contagem e a recusa junto de outras opções; o `-flush-email` (sem SMTP, recusa) e a busca das pastas Sent e Trash |
| `external.test.js` | `/cve`, `/weather`, `/news`, `/gpt`, `/tldr`, `/draw`, `/translate`, `/giphy`, `/meme`, `/joke`, `/kernel`, `/pixelart` |
| `forward.test.js` | O `/forward`: vários destinatários (nome, `/Nome/`, menção, número, `-to` e-mail), só enviar se todos casarem, o cabeçalho do `forward.header`, mídia (legenda, áudio, anexo), localização, o status ✅/❌ e o uso só do dono e admins |
| `get-cache.test.js` | `/get` (a URL, o link e a mídia respondida, e o anti-SSRF), `/cache` e a limpeza periódica |
| `groupMedia.test.js` | `/everybody`, `/bills`, `/members`, `/walissu`, `/poll` (e o `-r`), `/sticker` (e o `-txt`) |
| `admins-invite.test.js` | `/promote` e `/demote` (por nome, menção, número e respondendo; já é admin, fora do grupo, o criador, o participante `@lid`, o bot sem ser admin e a recusa) e `/invite` (e `-revoke`) |
| `groups.test.js` | `/join` (link, código, `-info`, convite inválido e recusa) e `/leave` (pelo nome, pelo nº, a lista) |
| `i18n.test.js` | O setting `zapbot.lang` (padrão `en_US`, aceita `pt-BR`/`pt`/`en`), os catálogos (mesmas chaves e `{placeholders}`), o texto das definições em inglês com a tradução em português de cada uma, e o `-h`/`/help` nos dois idiomas |
| `i18n-adm.test.js`, `i18n-ai.test.js`, `i18n-core.test.js`, `i18n-data.test.js`, `i18n-grp.test.js`, `i18n-info.test.js`, `i18n-notes.test.js`, `i18n-new.test.js` | As respostas em `en_US` (os outros testes rodam em `pt_BR`), um arquivo por assunto do catálogo: administração (`/bot`, `/set`, `/backup`, `/alias`, `/batch`, `/debug`, `/cron`), IA e mídia (`/gpt`, `/tldr`, `/draw`...), núcleo (login, opção e comando desconhecidos, avisos), dados (`/get`, `/show`, `/stats`, `/watch`, `/cache`), grupos (`/mute`, `/block`, `/poll`, `/leave`...), informação (`/stocks`, `/crypto`, `/bills`, `/whois`, `/me`, `/bot -status`, `/uptime`) e notas (`/notes`, `/monitor`) e os comandos novos (`/welcome`, `/promote`, `/invite`, `/ocr`, `/qr`, `/carbon`...) |
| `heartbeat.test.js` | Heartbeat e o `docker/app/healthcheck.js` (executado de verdade) |
| `mask-phones.test.js` | Ofuscação de telefones no `/show`, `/watch` e `/bot` |
| `messages.test.js` | Gravação (com o nome da sua agenda, não o pushname) e de localizações sem interpretar a miniatura como texto ou comando, roteamento, permissões (`role`, o `bot.users` com pessoas, grupos, `true`/`false` e as permissões persistidas, bot desligado, admins extras do `bot.admins`, os atalhos `/bot +a`/`+u`, as listas do `-list-users`/`-list-users all`, os comandos de cada usuário (`+cmd`/`-cmd`), o `-reset` com a confirmação, o `/whois` e a proteção contra flood), o log dos comandos desconhecidos e a contagem do `/stats` (sem os avisos do sistema) |
| `monitor.test.js` | Cadastro, filtro e remoção com o resolvedor compartilhado, alertas online persistentes, migração do banco, `-rm all`, consultas sequenciais, pausas, histórico por contato, limite de entradas, persistência e listagem em texto ou documento |
| `notes.test.js` | O `/notes`: `-add`, `-list` e `-rm` (vários IDs, `all`, ID inexistente), as `#tags` (a parcial: `#idei` acha `#ideias`), `-tags`, `-desc`, `-move`, `-view` (com imagem), `-export` (PDF, com as imagens), `-search`, imagens e o `-alert` (no `-add` e por ID ou tag, quando inválido, `-to`, disparo único e `-alert -rm`) |
| `mute.test.js` | `/mute` e `/unmute`: avisos silenciados por pessoa, grupo ou comunidade (só o alvo é o `-a`), a busca do alvo (nomes exatos, contato, grupo, menção e lista para escolher pelo nº) e a resposta a um aviso (de onde ele veio) |
| `presence.test.js` | Leitura de presença por LID, assinatura compartilhada, cache e ausência de horários válidos sem fabricar dados |
| `greetings.test.js` | `/welcome` e `/goodbye`: o texto por grupo (`{name}`, `{group}`, menção), `-on`, `-off`, `-test`, os eventos `group_join`/`group_leave` e quem não dispara |
| `ocr-qr-carbon.test.js` | `/ocr` (a foto para o ChatGPT), `/tts`, `/qr` (`-d`, leitura dos pixels com o jsqr), `/carbon` (SVG, temas, limites) e `/profile -set` (grupo, conta, recusa) |
| `calendar.test.js` | `/calendar`: o leitor local nas duas mensagens de confirmação, datas e horas, o .ics, o link e o JSON do Google Calendar, o leitor do ChatGPT |
| `web.test.js` | A interface web: login, sessões, TOTP, conversas e mensagens (edições, apagadas, respostas), mídia com Range, notas (tags travadas), listas, mudanças, estatísticas, exportar e os avisos de senha errada |
| `screenshot.test.js` | `/screenshot` (contexto isolado, User-Agent, `-full`, `-mobile`, `-pdf`, anti-SSRF em cada requisição) com um navegador falso |
| `api.test.js` | A API HTTP local (chave, regras do `/send` e o limite de 10 por minuto) e o servidor MCP experimental (`initialize`, `tools/list`, `tools/call`) |
| `contacts.test.js` | O `/contacts`: o vCard com fotos, os filtros, a exportação só no privado e o cache |
| `games.test.js` | O `/games`: bola 8, verdade, desafio, trivia, e jogar só respondendo a mensagem do bot |
| `profile-ai.test.js` | O `-profile` do `/draw` e do `/gpt`: as fotos de perfil junto das imagens |
| `profile-about.test.js` | O `/profile -about` (pessoas, privado, respondendo, descrição do grupo) e o `-set <texto>` (139 caracteres, caracteres proibidos) |
| `status-whatsapp.test.js` | O `/status` (texto, foto, tamanho, aviso de banimento) e o `/cron -status` |
| `usage.test.js` | O limite de uso (`/bot +limit`, `/usage`, `/whois`): períodos, devolução na falha e a reserva |
| `whois-id.test.js` | O `/whois -id`: os ids do chat e da pessoa |
| `profile.test.js` | O `/profile`: a foto com a legenda `Contato: nome da agenda <telefone>` (por nome, menção e número), o nome da agenda no lugar do pushname, o seu perfil e o de quem escreveu a mensagem respondida, várias pessoas, sem foto, o download que falha, o `@lid`, `-mask`, grupo recusado e o uso só pelo dono |
| `reactions.test.js` | Reações removidas ou trocadas: o evento `message_reaction` (e o que não gera aviso), o aviso `show.alert.reaction`, o `/show -r`, o `/mute -r`, o `/bot -status` e a limpeza |
| `search.test.js` | `/search`: neste chat, em todos no seu privado, o `-N` e o limite, mídias e textos longos |
| `sticker-pos.test.js` | `/sticker -pos`: o recorte quadrado no topo, no meio (padrão) ou embaixo |
| `stats.test.js`, `watch.test.js` | `/stats` (com o `/chat/`, o `-l` e o `-flush`) e `/watch` (e um ou vários `-to`) |
| `status.test.js` | `/bot -status`: o relatório (com o aviso `show.alert.*` desligado e os silenciados do `/mute`) e o envio diário (e o `-to`: pessoas, grupos e e-mails) |
| `phone-bot.test.js` | Número da conta configurada, formato esperado, avisos e destinos internos |
| `url.test.js` | Anti-SSRF do `/get` e da prévia do link: endereços internos bloqueados, respostas DNS mistas recusadas e IP fixado com revalidação dos redirects |
| `util.test.js` | Formatação, contatos/`@lid`, menções, arquivos do cache e a versão com o commit e o `(devel)` (`version.js`) |
| `alias-private.test.js` | `/alias -private`: um alias que só o dono vê e roda |
| `antilink.test.js` | `/antilink`: os modos, os domínios liberados e quem nunca é pego |
| `attempts.test.js` | Controle de tentativas (`/bot -login`, o login da web, o TOTP e as tags protegidas): o bloqueio e a memória limitada |
| `calc.test.js` | `/calc`: a soma de listas e os cálculos |
| `call.test.js`, `calls.test.js` | `/call` e as ligações recusadas: `call.reject`, `call.allow` e `call.message` |
| `choices.test.js` | Escolha numa lista e as confirmações sim/não (`0` e `cancelar` desistem) |
| `commands-disabled.test.js` | `commands.disabled`: `/cve`, `/kernel`, `/news` e `/walissu` desligados por padrão, fora do `/help`, e ligados com o `/set` |
| `group.test.js` | `/group`: as informações, as mudanças e o fechamento com hora |
| `moderation.test.js` | `/antitag` e `/antibadword`: marcar todo mundo e palavras proibidas |
| `no-permission.test.js` | O aviso de sem permissão: `bot.denied.enabled` e `bot.denied.message` |
| `notes-lock.test.js` | `/notes -lock`: tags protegidas (texto e arquivos cifrados, a senha pedida no seu privado) |
| `stocks.test.js` | `/stocks` pelo Yahoo Finance (ações, ETFs e índices), os alertas de preço e o XAUT no `/crypto` |
| `tts-segments.test.js` | `/tts` com várias linhas (uma fala por linha, uma nota de voz só) e o `-beat` |
| `warn.test.js` | `/warn`: avisos no grupo, o limite `warn.max` que remove a pessoa, `-l` e `-c` |
| `zb.test.js` | Arquivos `.zb`: o formato, a carga única no boot e o `/alias -examples` |

Um comando ou opção novos entram com os testes deles; o `configuration.test.js` falha se o comando
não tiver a página dele em `docs/commands/`, se estiver fora de ordem ou se algum link estiver
quebrado.

## Documentação

Esta documentação fica em `docs/`, em Markdown, e vira o site
[jpereira.github.io/zapbot](https://jpereira.github.io/zapbot/pt-BR/) com o
[MkDocs Material](https://squidfunk.github.io/mkdocs-material/) (`mkdocs.yml` tem o menu e o tema).
O site é publicado **só nas releases**: o workflow `.github/workflows/docs.yml` roda quando uma tag
`v*` chega ao GitHub, então ele sempre mostra a versão estável.

Para ver o site com o conteúdo atual (o HEAD, não a última release):

```bash
make docs                     # 📖 Documentação em http://127.0.0.1:8000/zapbot/
make docs DOCS_PORT=8001      # em outra porta (DOCS_HOST=0.0.0.0 abre para a rede)
```

Na primeira vez ele cria o virtualenv `.venv-docs` com o Python 3.12 (o mesmo do CI; no 3.14 o
`mkdocs serve` ainda não instala) e o recria quando o `docs/requirements.txt` muda. Outro Python:
`make docs DOCS_PYTHON=python3.13`. A página recarrega sozinha ao salvar um arquivo em `docs/` ou o
`mkdocs.yml`.

Para conferir o que o workflow gera (falha em link ou âncora quebrados):

```bash
make docs.build
```

Ao mudar um comando, mude a página dele em `docs/commands/` e as tabelas Resumo (a do
[site](commands/index.md#resumo) e as dos READMEs); um comando novo também entra no `nav` do
`mkdocs.yml`, em ordem alfabética.

A documentação é bilíngue: o inglês (en_US) é o padrão e o português (pt-BR) fica ao lado. O
`docs/pagina.md` é a página em inglês e o `docs/pagina.pt-BR.md`, a gêmea em português; o site (o
plugin `mkdocs-static-i18n`) mostra o inglês na raiz, o português em `/pt-BR/` e um seletor de idioma no
cabeçalho. Mude as duas versões juntas; os testes conferem que cada par tem os mesmos títulos, tabelas,
blocos de código e links. No `docs/commands/index.md` e no `index.pt-BR.md`, os trechos entre
`<!-- gerado:... -->` vêm do `node scripts/generate-docs.js`, nos dois idiomas. Uma página nova também precisa
da gêmea e de uma entrada no `nav` (com `nav_translations` para o título, se for novo).

O `README.md` é em inglês (en_US) e o `README.pt-BR.md`, o mesmo em português: mude os dois juntos. Eles
apontam um para o outro, e os testes conferem que têm as mesmas seções, links e blocos de código, e que as
tabelas de comandos batem com o `commands.js` (o `bump.sh` também atualiza a versão nos dois).

### Gravar a demonstração

Os GIFs da página [Demonstração](demo.md) são gravados com um roteiro de cenas, com
`screencapture` e `scripts/gif.sh`: veja [Gravar a demonstração](record-demo.md).

## Nova versão

Uma execução do `./scripts/bump.sh` **fecha** a versão atual (a do `package.json`) e **abre** a próxima:

```text
... commits da X.Y.Z ── Release X.Y.Z (tag vX.Y.Z) ── Bump to X.Y.W ── commits da X.Y.W ...
```

1. **Release X.Y.Z** (pula se a tag `vX.Y.Z` já existe): a versão estável do README e da
   instalação (o `vX.Y.Z` logo depois de uma crase, de `checkout ` ou de `versão: `, como em
   `git checkout vX.Y.Z`) passa para a atual, com a data de hoje ao lado em
   `vX.Y.Z (de DD/MM/AAAA)`. Os exemplos de saída perdem o rótulo `(devel)`:
   `X.Y.Z (devel) (git+<commit>/HEAD)` vira `X.Y.Z (git+<commit>/vX.Y.Z)`. Commit
   `Release X.Y.Z`, com a tag anotada `vX.Y.Z` nele.
2. **Bump to X.Y.W** (por padrão o patch, X.Y.Z+1; `--minor` abre X.Y+1.0, `--major` abre
   X+1.0.0, ou a versão informada: `./scripts/bump.sh 3.0.0`): o `package.json` e o `package-lock.json`
   passam para a nova, e os exemplos voltam a ser da versão em desenvolvimento, com o rótulo:
   `X.Y.Z (git+…/vX.Y.Z)` vira `X.Y.W (devel) (git+…/HEAD)` e `ZapBot X.Y.Z` vira
   `ZapBot X.Y.W (devel)`. A versão estável continua a release que acabou de sair. Commit
   `Bump to X.Y.W`, sem tag.
3. Grava as refs no `.git/packed-refs` (`git pack-refs --all`), para a imagem Docker saber o commit
   da tag (o [`/version`](commands/version.md) mostra `(git+<commit>/<tag>)`).

O bot mostra o mesmo rótulo sozinho: fora de uma tag `vX.Y.Z`, a versão vem como `X.Y.Z (devel)` no
`/version`, no `/bot -info`, no boot e nos e-mails.

Precisa do working tree limpo e não faz push. A troca fica **só** no README e no `docs/`, e pula as
linhas que citam o próprio `bump.sh` (os exemplos abaixo). As que explicam o formato usam `X.Y.Z`,
que o `bump.sh` não troca. No código e nos testes, o mesmo número pode ser outra coisa, como a
versão de uma dependência: os testes conferem as duas.

```bash
./scripts/bump.sh -n          # dry-run: mostra o que seria alterado nos dois passos
./scripts/bump.sh             # Release X.Y.Z (com a tag) + Bump to X.Y.Z+1
./scripts/bump.sh --minor     # Release X.Y.Z (com a tag) + Bump to X.Y+1.0
./scripts/bump.sh --major     # Release X.Y.Z (com a tag) + Bump to X+1.0.0
./scripts/bump.sh 3.0.0       # Release X.Y.Z (com a tag) + Bump to 3.0.0
git push && git push origin vX.Y.Z   # o push da tag publica o site
```

O push da tag dispara o workflow da [documentação](#documentação), que publica o site da release em
alguns minutos (acompanhe em **Actions › Documentation**). As notas ficam na release do GitHub
(`gh release create vX.Y.Z`), com o que mudou desde a anterior
(`git log <tag anterior>..vX.Y.Z`).

## Adicionando ou alterando comandos

Os comandos são definidos em `src/commands/definitions/`, um arquivo por comando (o nome é o do
comando, sem a barra: `gpt.js` para o `/gpt`). Cada arquivo exporta a entrada do comando; um módulo
comum, com `require`, constantes e comentários. O `commands.js` só carrega a pasta (os arquivos
que começam com `_`, como o `_options.js`, são de apoio). No boot, o `botConfig.js` confere cada
entrada (nome, role e nomes repetidos) e falha na hora se algo estiver errado. O handler fica no
`HANDLERS` do `src/commands/index.js`: a definição não importa o handler, para o `settings.js` e o
resto poderem ler os comandos sem carregar o bot inteiro (senão os `require` dariam a volta).
Cada entrada segue este formato:

```js
{
    cmd: '/get',                       // nome principal
    usage: '/get [OPTION]... <url>',   // linha "Usage:" no -help (formas com "  or  ": uma por linha)
    aliases: ['/dl'],                  // nomes alternativos
    summary: 'Downloads video or audio', // o que faz, numa linha (a lista do /help)
    help: 'Downloads video or audio...', // descrição completa (o -help)
    ex: ['/get <url>', '/get -a <url>'], // exemplos (opcional), um por linha depois do texto
    cmd_opts: [
        { opts: ['audio', 'a'], values: [], desc: '...' },                // flag
        { opts: ['startSec', 'ss'], values: ['<time>'], desc: '...' },   // opção com valor
        { argv: ['<url>'], desc: '...' },                                 // argumento posicional (só doc)
        { opts: ['a'], sinais: ['+', '-'], values: ['[x]'], desc: '...' }, // par +a/-a numa linha (só doc)
        { opts: ['add'], values: ['<x>'], desc: '...', cron: false },      // opcional; não roda num {/comando} do /cron
        { opts: ['flush'], desc: '...', role: OWNER },                     // opcional; só o dono, mesmo delegado
        { opts: ['chat'], values: ['<x>'], desc: '...', outrosChats: true } // opcional; só o chat atual para quem recebeu
    ],
    estrito: true,                     // opcional; opção desconhecida é erro (em vez de ir para o argv)
                                       // ('primeira': só a PRIMEIRA palavra desconhecida, como /gpt -price)
    mask: true,                        // opcional; aceita o -mask (telefones ofuscados na saída)
    digitando: false,                  // opcional; sem o "digitando..." (para os que respondem na hora)
    argumentosLivres: true,            // opcional; o resto é texto livre, sem ler opções (/alias, /batch)
    cron: true,                        // opcional; true = roda num {/comando} do texto do /cron
    role: USER,                        // o nível mínimo: USER, ADMIN (admins e o dono) ou OWNER (só o dono)
    delegavel: true,                   // opcional; num ADMIN, o dono pode liberar a um usuário (/bot +cmd)
    disabled: false                    // opcional; true = o bot ignora o comando
}
```

- `cron: true` deixa o comando rodar dentro do texto do
  [`/cron`](commands/cron.md#comandos-no-texto) (`{/crypto}`), na hora do envio. Só para comandos de
  consulta, que respondem com `msg.reply` (o texto entra no lugar e as mídias saem depois). Uma
  opção que muda algo (`-add`, `-alert`...) leva `cron: false` e é recusada ao criar o item. `cron: 'dono'` (no comando ou na opção) só vale
  se quem cria o item for o dono (o `/bot -flush-email`).
- `role` é o nível mínimo de quem usa, e as pessoas têm o mesmo nome (`src/roles.js`): `OWNER` (o
  dono, a conta pareada ao bot), `ADMIN` (os do `bot.admins`, `/bot +a`) e `USER` (os do
  `bot.users`, `/bot +u`). Um comando `ADMIN` com `delegavel: true` o dono ainda pode liberar a um
  usuário com o `/bot +cmd`; sem a marca, só admins e o dono usam. Um atalho do `/alias` ou o `/me`
  com vários `{/comando}` fica com o role mais alto dos alvos. Veja
  [Permissões](commands/index.md#permissões-role).
- Duas marcas no `cmd_opts` dizem o que um usuário que recebeu o comando não faz, conferidas em
  `src/execute.js` antes do handler (e também dentro de um `{/comando}`): `role: ADMIN` (a opção
  exige este nível, ou `OWNER`: trocar o modelo do `/gpt`, apagar dados...) e
  `outrosChats: true` (a opção, ou o argumento `{ argv }`, olha outros chats). A resposta é a mesma
  em todos: `⛔ Apenas o dono do bot (ou um admin) pode ...`. A tabela da doc sai dessas marcas:
  `node scripts/generate-docs.js` (o teste confere se está atualizada).
- Todo comando digitado mostra o "digitando..." enquanto roda (`comDigitando`, no
  `src/execute.js`): vários baixam, consultam ou perguntam ao ChatGPT, e sem isso o chat parece
  parado. O aviso é reenviado a cada 3 s até o comando acabar, porque uma resposta do meio (o
  "⏳ Limpando a caixa de e-mail..." do `/bot -fe true`) o apaga. `digitando: false` desliga nos que respondem na hora
  (`/ping`, `/help`...).
- `{ argv: ['-N'], numero: true }` faz o parser ler o `-10` como `opts.numero` (o 1º; um segundo é
  desconhecido), em vez de mandá-lo para o `argv`. Com `estrito: true`, uma opção desconhecida
  não chega ao handler: o `execute.js` responde `❌ Opção desconhecida: -x` com a sintaxe. Com
  `estrito: 'primeira'` (`/gpt`, `/tldr` e `/draw`), só a **primeira** palavra desconhecida que parece uma
  opção (`/gpt -price`) é recusada, com a dica de usar o `-h` em vez da sintaxe; as outras fazem parte
  do texto.
- Alterar `help`, `usage`, `aliases`, descrições, `role` ou `disabled` não exige código: basta
  refazer o build e recriar o container.
- O `-h` é lido no celular, num bloco de código de uns 46 caracteres de largura, então ele é curto de
  propósito: os detalhes ficam na página do comando no site, com o link no fim (`Detalhes: ...`). O
  formatador:
  - cada forma do `usage` separada por `"  or  "` (`"  ou  "` em português) sai numa linha (mantenha 4
    formas ou menos: agrupe as opções, como `-status|-info|-test`);
  - o comando é descrito pelo `summary`, em uma linha (o `help` não aparece no `-h`);
  - cada opção ou argumento mostra só a 1ª frase do `desc`, cortada antes do primeiro `:`, `;` ou ` (`
    e em uns 70 caracteres, então **coloque o essencial primeiro**: "Remove o alerta nº N (com
    -alert)", e não "Junto com -alert: remove o alerta nº N". Se o nome e a frase cabem numa linha,
    ficam juntos; senão, a frase vai embaixo do nome;
  - o `ex` do comando vem no fim, no máximo 3, um por linha (`Ex: /defi` e, abaixo, os outros); sem `ex`
    no comando, usa os das opções.
- `sinais: ['+', '-']` mostra o par numa linha só no `-h` (`+a, -a`), em vez do `-a` em Opções e
  do `+a` em Argumentos, longe um do outro. O parser continua lendo só o `-a`: o `+a` chega em
  `argv`, e o handler trata (como o `/bot +a`).
- `protocolos` (no comando) dá uma ajuda para cada protocolo, como no `/defi`:
  `{ orca: { nome: 'Orca', usage: '...', help: '...' } }`, e cada opção diz de quais é
  (`protocolos: ['orca']`; sem a lista, vale para todos). O `/defi orca -help` (ou
  `/help defi orca`) mostra o `usage` e o `help` do protocolo e só as opções que valem nele; o
  `/defi -help` mostra todas, agrupadas (` > Orca`, ` > Project X e Morpho`, ` > Todos`).
- Os textos (`usage`, `help` e `desc`) aceitam template string com as constantes de
  `src/constants.js` (`` `... em ${CACHE_DIR}` ``): a ajuda mostra o caminho real (ex.: o `/cache -h`).
- Uma opção igual em mais de um comando vira uma constante em `definitions/_options.js`
  (`OPCAO_ALERTA_TO`, do `/stocks` e do `/crypto`), para a descrição ficar num lugar só.
- Com `disabled: true` o comando não é carregado: o bot não responde a ele nem aos aliases, e ele
  some do `/help`. No boot aparece nos logs `Disabled N callers (...)`. Para desativar sem rebuild,
  use o setting `commands.disabled` (`/set commands.disabled noffa`).
- Um comando **novo** precisa de uma definição em `src/commands/definitions/`, do handler em
  `src/commands/` e de uma entrada no objeto `HANDLERS` de `src/commands/index.js`. No boot, o bot
  avisa nos logs se existir uma definição sem handler.
  Comandos, handlers, a tabela [Resumo](commands/index.md#resumo) e as páginas de `docs/commands/`
  ficam em **ordem alfabética** (o menu do `mkdocs.yml` também).

## Internacionalização (i18n)

O idioma do bot é o [setting](settings.md) `zapbot.lang`: `en_US` (padrão) ou `pt_BR`.
`/set zapbot.lang pt_BR` (ou `/set zapbot.lang=pt_BR`) troca na hora; `pt-BR`, `pt` e `en` são aceitos e
normalizados. Ele traduz a ajuda (`-h`, `/help`) e todas as respostas, avisos, erros, datas e números do
bot. O único texto que ficou em português é a descrição de cada setting mostrada pelo `/set`.

- O `src/i18n.js` carrega, para cada idioma, o `src/locales/<lang>.js` (a ajuda) e junta por cima todos
  os `src/locales/<lang>/*.js`, um arquivo por assunto (`core`, `adm`, `ai`, `data`, `grp`, `info`,
  `notes`, `settings`): módulos simples de chave → texto. Uma chave repetida em dois arquivos do mesmo
  idioma falha no carregamento. Um assunto novo é só um arquivo novo, com o mesmo nome nos dois idiomas.
- O que um setting faz (`/set <chave>` e os Settings da web) é o `setting.desc.<chave>` em
  `src/locales/<lang>/settings.js`, não no `SETTINGS_SCHEMA`: um setting novo precisa dos dois (um teste confere).
- O `t('chave', { vars })` procura a chave no catálogo do idioma atual, troca os `{placeholders}` e
  devolve o texto. A chave que falta no idioma cai no `en_US` e, na falta dele, na própria chave. Um
  terceiro argumento força o idioma (`t('chave', {}, 'pt_BR')`).
- **Plural**: a entrada é um objeto `{ one, other }` e o `vars.n` escolhe a forma. `1` é `one` e `0` é
  `other` (`0 votos`, também em português, onde o `Intl.PluralRules` diria singular); os outros números
  seguem o `Intl.PluralRules` do idioma.
- O texto de um comando (`summary`, `usage`, `help`, `ex` e, nas opções, `desc`, `ex`, `values` e `argv`)
  fica **em inglês** em `src/commands/definitions/`. A tradução em português vai em
  `src/locales/pt_BR/definitions/<cmd>.json`, com os mesmos campos nos mesmos lugares, e o
  `src/commands/localize.js` junta por cima da definição quando o idioma não é o padrão. O resto da
  definição (`opts`, `role`...) vale para qualquer idioma.
- **Um texto**: adicione a chave no catálogo do assunto em `en_US/` e em `pt_BR/` (com os mesmos
  `{placeholders}`) e use `t('chave', { ... })` no código.
- **O texto de um comando**: escreva em inglês na definição e a tradução no `.json`.
- **Um idioma**: crie o `src/locales/<lang>.js`, o `src/locales/<lang>/*.js` e o
  `src/locales/<lang>/definitions/`, registre o idioma em `IDIOMAS` e nos catálogos do `src/i18n.js`, e em
  `opcoes` e `normalizar` do `zapbot.lang` no `SETTINGS_SCHEMA`.

Os testes rodam em `pt_BR` (o `bot.reiniciar()` liga), porque as asserções são em português. O
`tests/i18n.test.js` troca o idioma de propósito e confere os dois: os catálogos têm as mesmas chaves e
placeholders, toda definição tem a tradução com a mesma estrutura, e a ajuda sai certa em `en_US` e em
`pt_BR`. Os `tests/i18n-*.test.js` (um por assunto) ligam o `en_US` e conferem as respostas de cada
comando em inglês.

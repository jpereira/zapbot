# Operação do dia a dia

Execute os comandos Docker na raiz do projeto:

| Ação | Comando |
|---|---|
| Ver logs | `docker logs -f zapbot` |
| Reiniciar | `docker compose -f docker/docker-compose.yml restart zapbot` |
| Parar | `docker compose -f docker/docker-compose.yml stop zapbot` |
| Shell no container | `docker exec -it zapbot bash -l` |
| Consultar o banco | `docker exec -it zapbot sqlite3 -readonly /app/cache/zapbot.db` |
| Ver configurações | `docker exec -it zapbot sqlite3 -readonly /app/cache/zapbot.db "SELECT key FROM settings ORDER BY key"` |
| Limpar mensagens/mídias | Pelo WhatsApp: `/cache -a` (tudo, inclusive os backups), `/cache -m` (só as mídias) ou `/cache -b` (só os backups). Veja [`/cache`](commands/cache.md) |
| Estado do bot (no ar, cache, apagadas...) | Pelo WhatsApp: `/bot -status` (ou `/bot -status 06h` para receber todo dia). Veja [`/bot -status`](commands/bot.md#status-do-bot) |
| Versões (Node.js, Chromium, yt-dlp, ffmpeg...) e sistema | Pelo WhatsApp: `/bot -info`. Veja [Informações do sistema](commands/bot.md#informações-do-sistema) |
| Testar tudo (cache, disco, banco, WhatsApp, internet, velocidade, SMTP, programas) | Pelo WhatsApp: `/bot -test`, com ✅ ou ❌ em cada item. Veja [Teste do bot](commands/bot.md#teste-do-bot) |
| Monitor de contatos | Pelo WhatsApp: `/monitor -l` (lista e histórico), `/set monitor.enabled false` (pausa), `/monitor -rm all` (apaga cadastros e históricos locais). Veja [`/monitor`](commands/monitor.md) |
| Backup do banco | Pelo WhatsApp: `/backup -now` (cria), `/backup -s` (envia o arquivo). Veja [`/backup`](commands/backup.md) |
| **Forçar novo QR** (apaga a sessão) | `docker compose -f docker/docker-compose.yml down && docker volume rm zapbot_wwebjs_auth && docker compose -f docker/docker-compose.yml up -d zapbot` |

O container usa `restart: unless-stopped`, então volta sozinho após reboot do host.

## Mais de uma instância (outro número)

O `INSTANCE` sobe outro bot, com outro número, ao lado do primeiro. Cada instância tem o próprio
container, os próprios volumes (`<instância>_app_cache`, `<instância>_wwebjs_auth`: sessão, banco,
mídias) e o `config/<instância>.env`, lido por cima do `config/default.env`. Sem
`INSTANCE`, tudo continua como `zapbot`. A imagem é a mesma, e o volume `zapbot_models` também (os modelos do `/stt`
e do `/tts` baixados depois da imagem): um modelo é baixado uma vez para todas as instâncias, e nenhum `destroy` o apaga.

```bash
# config/zapbot-work.env: o que muda do config/default.env (outra porta: dois bots, dois painéis web)
PHONE_NUMBER=5521900000000
QRCODE_EMAIL_SMTP_TO="Trabalho <trabalho@exemplo.com>"
QRCODE_EMAIL_SMTP_ANTIPHISHING="Paçoquita!"
ZAPBOT_WEB_PORT=3201
ZAPBOT_WEB_URL=http://homelab.local:3201   # os links (o do QR Code também) apontam para esta instância
```

```bash
make INSTANCE=zapbot-work DOCK_REMOTE=1 deploy   # volumes novos: pede o QR Code (por e-mail)
make INSTANCE=zapbot-work DOCK_REMOTE=1 logs
```

O `COMPOSE_PROJECT_NAME=zapbot-work` vale o mesmo que `INSTANCE=zapbot-work`. Todos os alvos
(`logs`, `shell`, `stop`, `destroy`...) agem na instância dada.

## Banco e backups

Use o SQLite em modo de leitura para diagnóstico. Para alterar configurações, use `/set` ou o
painel web. Faça cópias com `/backup -now`, que gera um snapshot consistente com o bot em execução.

O backup inclui o banco, os metadados e, quando presentes, arquivos de notas e fotos de contatos.
As mídias das conversas e a sessão do WhatsApp ficam fora desse backup. Para preservar também
esses dados numa migração, pare o serviço e copie os volumes `zapbot_app_cache` e
`zapbot_wwebjs_auth`. Guarde as cópias com acesso restrito.

## Saúde do container (heartbeat)

O `restart: unless-stopped` só age quando o processo **morre**. Para o caso do bot travar com o
processo vivo (Node preso, Chromium sem resposta, sessão num estado ruim), existe um heartbeat:

1. A cada 30 s o bot (`src/heartbeat.js`) confere se está funcionando e, se estiver, grava
   `/tmp/zapbot-heartbeat.json` com a hora e o estado. "Funcionando" é: conectado e o WhatsApp Web
   respondendo `CONNECTED` em até 10 s; ou ainda não conectado (boot, esperando o QR Code,
   reconectando), em que o processo vivo basta; ou reiniciando há menos de 5 minutos.
2. O `HEALTHCHECK` da imagem (`docker/app/healthcheck.js`) só olha a idade do arquivo: parado há
   mais de 90 s, o container fica `unhealthy` (há 2 min de tolerância no boot).
3. Conectado mas sem `CONNECTED` 3 vezes seguidas, o próprio bot reinicia o cliente do WhatsApp e
   avisa por e-mail (`🩺 WhatsApp sem resposta`).

No reinício (e numa falha do `initialize`), o bot fecha o cliente e, se o Chromium perdeu a conexão
mas continua vivo (ele prende o diretório da sessão e todo `initialize` seguinte falharia com
`browser is already running`), mata o processo com `SIGKILL` (`Matando o Chromium órfão (PID ...)`
no log). O container sobe com `init: true` (tini como PID 1), que recolhe os processos do Chromium
que ficam zumbis.

### Queda da internet

Sem internet, o reinício falha (`initialize falhou: net::ERR_NAME_NOT_RESOLVED`). O bot não para:
tenta de novo sozinho, com espera crescente (15 s, 30 s, 1 min, 2 min e depois a cada 5 min), até
conectar. No boot sem internet, o mesmo.

```text
♻️ Restarting client. Reason: heartbeat: OPENING
initialize failed: net::ERR_NAME_NOT_RESOLVED at https://web.whatsapp.com/
♻️ Retrying to connect in 15s (consecutive failures: 1).
♻️ Restarting client. Reason: nova tentativa nº 2 (heartbeat: OPENING)
...
🤖 ZapBot 1.0.31 (devel) ready!
```

- Um e-mail só, na primeira falha (`❌ Falha ao reiniciar`); com a internet fora, ele também falha, e
  o `🔄 Reconectado` diz quanto tempo o bot ficou sem conseguir conectar e quantas tentativas
  falharam.
- Enquanto tenta, o heartbeat continua batendo, com o estado `reconnecting (N consecutive failures)`:
  reiniciar o container não traria a internet de volta.
- Se a página abrir mas a conexão não terminar em 3 minutos (a rede caiu no meio), o bot reinicia o
  cliente. Esperando alguém ler o QR Code, não.

```bash
docker ps                                          # STATUS: Up 2 hours (healthy)
docker inspect --format '{{json .State.Health}}' zapbot
docker exec zapbot cat /tmp/zapbot-heartbeat.json
```

O Docker (fora do Swarm) **só marca** o container como `unhealthy`: não reinicia. Para reiniciar
automaticamente, rode o [autoheal](https://github.com/willfarrell/docker-autoheal) ao lado do bot e
adicione ao serviço `zapbot` o label `autoheal=true`:

```yaml
  autoheal:
    image: willfarrell/autoheal
    restart: unless-stopped
    environment:
      AUTOHEAL_CONTAINER_LABEL: autoheal
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
```

## Solução de problemas

| Sintoma | Causa provável / solução |
|---|---|
| `env file .../config/default.env not found` | Crie o arquivo a partir do exemplo: `cp config/example.env config/default.env`. |
| QR não aparece nos logs | `QRCODE_EMAIL_ENABLE` está `"true"`: o QR vai por e-mail e só cai nos logs se o envio falhar (`QRCODE_EMAIL_FALLBACK_TERMINAL`, padrão `"true"`). Veja o e-mail ou mude para `"false"`. Ou `QRCODE_WEB_ONLY` está `"true"`: ele está na web, na Saúde (o log dá o endereço, `<web>/qr`). |
| `Waiting failed: 30000ms exceeded` em todo reinício, depois de um logout | O WhatsApp Web passou o login para uma página nova (`/login/`, nov/2026) que o whatsapp-web.js 1.34.8 não conhecia; o `patches/whatsapp-web.js+1.34.8.patch` (aplicado pelo `npm install`) ensina. Refaça a imagem se ela for mais antiga. |
| `Erro ao enviar QR por email` | Host/porta/usuário/senha SMTP errados. Use porta 465 e senha de app. Com `QRCODE_EMAIL_FALLBACK_TERMINAL="true"` (padrão), o QR sai nos logs do mesmo jeito. |
| `Too many bad auth attempts` (`535 5.7.0`, `EAUTH`) ou `SMTP em pausa` | O provedor bloqueou o login por tentativas erradas (senha de app errada ou revogada). O bot para de tentar por 30 minutos para não piorar. Confira a senha, espere o bloqueio passar e teste com `/bot -test`. Veja [Pausa depois de falha de login](emails.md#pausa-depois-de-falha-de-login). |
| `Erro ao enviar QR por email: ... self-signed certificate` / `unable to verify` | O certificado do SMTP não é válido. Use o host oficial do provedor (o nome precisa bater com o certificado). |
| E-mail do QR chega no spam | `QRCODE_EMAIL_SMTP_FROM` diferente da conta SMTP. |
| Não chegam os alertas por e-mail | Confira `QRCODE_EMAIL_SMTP_HOST`, `_USER` e `_TO` (sem eles nada é enviado) e o setting `zapbot.email.alerts` (`/set zapbot.email.alerts`). Falhas do SMTP aparecem no log como `Alerta por e-mail '...' falhou`. |
| Um comando não responde | Veja nos logs se aparece `executed unknown command`: o nome está errado ou o comando está desativado (`commands.disabled`, ou `disabled: true` na definição do comando). Dos outros, só aparece com o [`/debug`](commands/debug.md) ligado. |
| `docker ps` mostra `(unhealthy)` | O bot parou de gravar o heartbeat. Veja o motivo com `docker inspect --format '{{json .State.Health}}' zapbot` e os logs; reinicie com `docker compose -f docker/docker-compose.yml restart zapbot`. Veja [Saúde do container](#saúde-do-container-heartbeat). |
| `make test`: `No such built-in module: node:sqlite` | Node antigo: os testes precisam do Node 22.13+. |
| `Reason 'LOGOUT' needs manual action` | Sessão desconectada pelo celular. Reinicie o container para gerar novo QR. |
| `Reason 'CONFLICT' needs manual action` | O WhatsApp Web foi aberto em outro lugar com a mesma sessão, ou há dois containers rodando. |
| `browser is already running` | Lock antigo do Chromium; o entrypoint limpa no boot e, num reinício, o bot mata o Chromium órfão sozinho (`Matando o Chromium órfão`). Persistindo, reinicie o container. |
| Nenhum comando responde a outra pessoa | O `bot.users` vem `false`: só você usa comandos até `/bot +u <pessoa\|grupo>` (alguns, veja [Usuários](commands/bot.md#usuários)) ou `/bot +u all` (todos). Os comandos `owner` e `admin` continuam só seus, a não ser para quem estiver no `bot.admins` (`/bot +a <pessoa>`, veja [Admins extras](commands/bot.md#admins-extras)). Veja [Permissões](commands/index.md#permissões-role). |
| Liberei o `/gpt` (ou outro `admin`) e a pessoa ou o grupo não consegue usar | O `admin` só entra numa lista "Apenas": `/bot +u +cmd /gpt` (no grupo) ou `/bot +u +cmd /gpt /Grupo/`. Quem já usa todos os comuns não ganha um `admin` com o `+cmd`; liste os comandos dele (`+cmd /stocks,/gpt`). Um `owner` (`/set`, `/bot`...) não se delega. Veja [Delegando](commands/index.md#delegando-um-comando-admin). |
| `/get` falha em algum site | O site mudou e o yt-dlp precisa de atualização. A imagem fixa a versão (`YT_DLP_VERSION` no `docker/app/Dockerfile`; uma issue abre no GitHub quando sai uma nova): troque e refaça o build. A versão em uso aparece no `/bot -info`. |

---

Feito por **Jorge Pereira**. Contribuições são bem-vindas via issues e pull requests.

Fique à vontade para postar suas dúvidas ou problemas em qualquer um dos fóruns de discussão abaixo:

[![Join WhatsApp Group](https://img.shields.io/badge/Join-WhatsApp%20Group-blue.svg?logo=WhatsApp)](https://chat.whatsapp.com/LrYlfasTbRx5lBhGdGNj4F?mode=gi_t)

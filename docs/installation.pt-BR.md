# Instalação

## Requisitos

- Docker com o plugin **Docker Compose v2** (`docker compose ...`)
- Git
- Um celular com WhatsApp para parear
- (Opcional) Uma conta SMTP, para o QR Code e os alertas por e-mail

Não é preciso ter Node, Chromium, ffmpeg ou yt-dlp instalados: tudo vai dentro da imagem.

Confira `docker compose version` antes de começar. O Compose precisa aceitar
`env_file.required` para o arquivo `config/<instância>.env` opcional.

## Instalação (Docker)

A versão estável atual é a `v1.0.29` (de 14/12/2026); os passos abaixo instalam essa versão. As
notas de cada uma ficam em [Releases](https://github.com/jpereira/zapbot/releases).

```bash
# 1. Clonar o projeto e ir para a última versão estável
git clone https://github.com/jpereira/zapbot.git
cd zapbot
git checkout v1.0.29

# 2. Crie o arquivo de configuração a partir do exemplo (PHONE_NUMBER, e ZAPBOT_WEB_URL para abrir a web de outros aparelhos)
cp config/example.env config/default.env
vim config/default.env            # o e-mail, o 2FA e o resto você faz pela web, em poucos cliques

# 3. Build da imagem
docker compose -f docker/docker-compose.yml build zapbot

# 4. Subir o container em background
docker compose -f docker/docker-compose.yml up -d zapbot

# 5. Acompanhe os logs: o link da primeira configuração (a web) e o QR Code aparecem ali
docker logs -f zapbot
```

> 🚀 **O resto é no navegador.** O log mostra `🔐 ZapBot web: configure the access … http://<ip>:3200/setup#…`:
> abra, escolha seu login e senha, e os **Primeiros passos** levam você por parear o WhatsApp (o QR Code está na
> página), o e-mail e o 2FA. Veja [Primeira configuração em poucos cliques](web.md#primeira-configuração-em-poucos-cliques).

> 💡 Para não repetir `-f docker/docker-compose.yml` em todo comando:
> `export COMPOSE_FILE=docker/docker-compose.yml`

Logo no início dos logs aparece a versão, com o commit e a tag (veja o
[`/version`](commands/version.md)), e depois de ler o QR Code você deve ver:

```text
[!] 🤖 Starting ZapBot X.Y.Z (git+4465374/vX.Y.Z)...
...
[+] 🔐 Whatsapp authentication success!
[+] 🤖 ZapBot X.Y.Z (git+4465374/vX.Y.Z) ready! Reporting to 5521999999999
```

e receber uma mensagem no seu WhatsApp (`🤖 ZapBot X.Y.Z (git+4465374/vX.Y.Z) inicializado.`). Mande `/ping` para qualquer chat: o bot deve responder
`pong`.

### Atualizar para uma nova versão

A **versão estável** é a última release, hoje a `v1.0.29` (cada uma tem as notas em
[Releases](https://github.com/jpereira/zapbot/releases)). Para ir para ela:

```bash
git fetch --tags
git checkout v1.0.29
git describe --tags        # confere a versão: v1.0.29
docker compose -f docker/docker-compose.yml build zapbot
docker compose -f docker/docker-compose.yml up -d --force-recreate zapbot
```

O `git checkout` de uma tag deixa o repositório em *detached HEAD*; o aviso do git é esperado e não
atrapalha. A sessão do WhatsApp e o banco ficam em volumes, então sobrevivem ao rebuild.

#### Versão de desenvolvimento (HEAD)

O branch `main` tem as mudanças mais recentes, que ainda não viraram release: pode ter recursos
incompletos ou quebrados. Use só para testar ou desenvolver.

```bash
git checkout main
git pull
docker compose -f docker/docker-compose.yml build zapbot
docker compose -f docker/docker-compose.yml up -d --force-recreate zapbot
```

Para voltar à estável, repita os comandos de cima (`git fetch --tags` e o `git checkout` da última
tag).

## Autenticação: QR Code no terminal ou por e-mail

Na primeira execução (ou se a sessão expirar) o WhatsApp exige a leitura de um QR Code. Ele pode
aparecer em três lugares:

| Lugar | Ligado por | Onde aparece o QR |
|------|------|------|
| Terminal | o padrão (`QRCODE_EMAIL_ENABLE="false"`) | Desenhado em ASCII nos logs do container (`docker logs -f zapbot`) |
| E-mail   | `QRCODE_EMAIL_ENABLE="true"`  | Enviado como imagem PNG para `QRCODE_EMAIL_SMTP_TO` (se o envio falhar, cai no terminal também, a menos que `QRCODE_EMAIL_FALLBACK_TERMINAL` seja `false`) |
| Web | a [interface web](web.md) ligada | Na **🩺 Saúde**, atrás do login da web, com uma faixa nas outras páginas; sempre, e o terminal e o e-mail dão o endereço direto, `<web>/qr` |

Com a web ligada, como eles se combinam:

| `config/default.env` | O QR vai para | O terminal diz |
|---|---|---|
| nada (o padrão) | o terminal e a web | o QR, e `QR Code #1: also on the web: https://zap.exemplo.com/qr` |
| `QRCODE_EMAIL_ENABLE="true"` | o e-mail e a web (o e-mail também traz o endereço) | `... sent to 'voce@...'` e `QR Code #1: also on the web: https://zap.exemplo.com/qr` |
| `QRCODE_WEB_ONLY="true"` | só a web (nem o terminal, nem o e-mail) | `QR Code #1: sent only to the web (QRCODE_WEB_ONLY): https://zap.exemplo.com/qr` |

Com a web desligada, a web simplesmente não entra: o terminal ou o e-mail, como sempre. O `QRCODE_WEB_ONLY="true"`
com a web desligada é ignorado, com um erro no log (`QRCODE_WEB_ONLY is true, but the web interface is off`): um QR
que não chega a lugar nenhum deixaria o bot esperando um pareamento que ninguém consegue fazer.

Por exemplo, um homelab em que você sempre abre a web pelo celular e nunca olha os logs:

```bash
# config/default.env
QRCODE_WEB_ONLY="true"
ZAPBOT_WEB_ENABLED="true"
```

e, nos logs, uma linha por código (o WhatsApp troca a cada ~20 s):

```text
[2026-11-26 15:28:41] [!] QR Code #1: sent only to the web (QRCODE_WEB_ONLY): https://zap.exemplo.com/qr
[2026-11-26 15:29:01] [!] QR Code #2: sent only to the web (QRCODE_WEB_ONLY): https://zap.exemplo.com/qr
```

O endereço é o `zapbot.web.url` (ou `ZAPBOT_WEB_URL`) com `/qr`: ele abre a Saúde, passando pelo login. Quando a
sessão cai, a web mostra **📲 O WhatsApp precisa ser pareado** no topo de todas as páginas, e os celulares com os
[avisos push](web.md#o-app-instalável-e-os-avisos-no-aparelho) da conexão ligados recebem uma notificação que abre
ela. Veja [Parear pela web](web.md#parear-pela-web).

O modo e-mail é o **recomendado**, principalmente quando o bot roda num servidor remoto/homelab e
você não quer ficar olhando logs: o QR chega na sua caixa de entrada, você abre no computador e lê
com o celular em **WhatsApp › Aparelhos conectados › Conectar um aparelho**. O WhatsApp renova o QR
a cada ~20 s, então o bot não manda um e-mail por código: o primeiro vai na hora e os lembretes
depois de 10 min, 30 min, 1 h, 2 h e então a cada 6 h enquanto ninguém pareia
(`zapbot.email.qrReminders`). O código de um e-mail pode ter expirado: o link da web nele mostra
sempre o atual. Veja [E-mail do QR Code](emails.md#e-mail-do-qr-code).

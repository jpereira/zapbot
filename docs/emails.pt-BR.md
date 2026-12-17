# E-mails do bot (QR Code e alertas)

O bot usa o mesmo SMTP (`QRCODE_EMAIL_SMTP_*`) para:

- QR Code, quando `QRCODE_EMAIL_ENABLE="true"` (se o envio falhar, o QR aparece no terminal;
  veja `QRCODE_EMAIL_FALLBACK_TERMINAL`);
- [alertas operacionais](#alertas-por-e-mail), como crash, queda e reconexão;
- backups enviados com [`/backup -s -to`](commands/backup.md#enviar-o-arquivo) ou pelo destino
  configurado em `backup.to` no backup diário;
- alertas de preço do `/stocks` e `/crypto`, de posições e taxas do `/defi` e das anotações do
  [`/notes -alert`](commands/notes.md#alertas);
- ocorrências do `/watch` e relatórios do `/bot -status` com destino de e-mail.

O destino `email` usa `QRCODE_EMAIL_SMTP_TO`; `-to voce@exemplo.com` escolhe outro endereço.

## E-mail pela web

O jeito mais fácil: **Settings › ✉️ E-mail** na [interface web](web.md) (ou *Configurar o e-mail* nos
[Primeiros passos](web.md#primeira-configuração-em-poucos-cliques)). Um botão preenche o servidor do **Gmail,
Yahoo, iCloud ou Zoho**; você digita o login, a senha de app, o remetente e quem recebe, e **🔌 Testar a conexão**
confere o login no SMTP sem mandar nada (**✉️ Mandar um e-mail de teste** manda um). Fica salvo no banco, como
os settings `zapbot.email.*`: **sem arquivo para editar, e vale na hora** (o SMTP é refeito, sem reiniciar).

![O e-mail pela web: um botão por provedor, o SMTP e o IMAP, e o teste](assets/web/pt-BR/settings-mail.png)

| Setting | Variável no `config/default.env` |
|---|---|
| `zapbot.email.smtp.host`, `.smtp.port`, `.smtp.user`, `.smtp.pass` | `QRCODE_EMAIL_SMTP_HOST`, `_PORT`, `_USER`, `_PASS` |
| `zapbot.email.from`, `zapbot.email.to` | `QRCODE_EMAIL_SMTP_FROM`, `QRCODE_EMAIL_SMTP_TO` |
| `zapbot.email.antiphishing` | `QRCODE_EMAIL_SMTP_ANTIPHISHING` |
| `zapbot.email.imap.host` | `QRCODE_EMAIL_IMAP_HOST` |
| `zapbot.email.qr`, `zapbot.email.qrFallbackTerminal` | `QRCODE_EMAIL_ENABLE`, `QRCODE_EMAIL_FALLBACK_TERMINAL` |

**O `config/default.env` ganha.** Uma variável definida lá sobrepõe o setting: na web ela aparece como 🔧 (só leitura), e o
início do bot diz quais:

```text
[2026-11-26 19:40:12] [!] Overriding db mail settings by local env: QRCODE_EMAIL_SMTP_HOST, QRCODE_EMAIL_SMTP_USER (config/default.env wins over /set zapbot.email.*)
```

**Ou deixe o banco ganhar:** a chave *Usar os desta página (ignorar o config/default.env)*, na etapa do e-mail da
configuração e em Settings › E-mail, liga o `zapbot.email.overrideEnv`; vale na hora, e o início do bot avisa:

```text
[2026-11-26 19:40:12] [!] Overriding local env mail settings by db: QRCODE_EMAIL_SMTP_HOST, QRCODE_EMAIL_SMTP_USER ignored (zapbot.email.overrideEnv is on)
```

Ou comente as linhas `QRCODE_EMAIL_*` do `config/default.env` e reinicie. A senha do SMTP
fica no banco (mascarada em toda lista, nunca no JSON da página): um [backup](commands/backup.md) leva ela, como o
`config/default.env` leva no outro jeito.

## E-mail do QR Code

Assunto: **`[ZapBot] Autenticação do QR Code do WhatsApp`**

Exemplo dos campos do e-mail:

| Campo | Conteúdo ilustrativo |
|---|---|
| 🔢 QR Code | `#1` |
| 📱 Número do telefone | `5521XXXX9999` |
| 🛡️ Código antiphishing | `TroqueEstaFrase-7f3a` |
| 📅 Gerado em | `2026-09-29 14:32:07 BRT` |

O QR aparece como imagem PNG de 300×300 pixels no corpo e em anexo (`qrcode-1.png`). O e-mail avisa
que esse QR substitui os enviados anteriormente.

- **QR Code #N**: contador de QRs enviados desde que o container subiu. Use sempre o de número mais
  alto.
- **Número do telefone**: o `PHONE_NUMBER` com os dígitos do meio mascarados.
- **Gerado em**: horário de geração (fuso `America/Sao_Paulo`).

**Um e-mail por espera, não um por código.** O WhatsApp renova o QR a cada ~20 s (o primeiro dura
~60 s): um e-mail por código seriam ~180 por hora enquanto ninguém pareia (uma viagem, uma sessão
perdida de madrugada). Então o primeiro e-mail vai na hora e depois só os lembretes, após cada tempo
do `zapbot.email.qrReminders` (padrão `10m, 30m, 1h, 2h, 6h`; o último se repete): uns 10 e-mails
por dia no máximo. Cada e-mail diz quando vem o próximo. O código de um e-mail pode ter expirado
quando você o lê: o link da web nele (`<web>/qr`) tem sempre o atual. Parear zera a contagem; o
terminal e a web continuam recebendo todos os códigos.

```text
/set zapbot.email.qrReminders 15m 1h 6h     → o 1º na hora, depois após 15 min, 1 h e a cada 6 h
/set zapbot.email.qrReminders off           → só o 1º e-mail de cada espera
```

## Troque o código anti-phishing

O campo `QRCODE_EMAIL_SMTP_ANTIPHISHING` é uma frase secreta que **só você conhece**. Ela vem em
todo e-mail legítimo do bot. Se chegar um e-mail "do ZapBot" pedindo para você escanear um QR e a
frase estiver ausente ou diferente, **é golpe**: escanear um QR de terceiros conecta a *sua* conta
ao aparelho *deles*.

- **Não use o valor do `config/example.env`**: ele é público no repositório.
- Escolha algo pessoal e difícil de adivinhar, e troque se suspeitar de vazamento.

## Alertas por e-mail

Quando o WhatsApp cai, o aviso no privado não chega. Por isso os eventos importantes também vão por
e-mail, pelo mesmo SMTP do QR Code (`QRCODE_EMAIL_SMTP_*`, independente do `QRCODE_EMAIL_ENABLE`).
Ligado por padrão; desligue com `/set zapbot.email.alerts off`. Sem `QRCODE_EMAIL_SMTP_HOST`, `_USER` e
`_TO` preenchidos, nada é enviado.

| Assunto | Quando |
|---|---|
| `[ZapBot] 🟢 Bot iniciado` | O bot conectou ao WhatsApp depois de subir (avisa também se está desligado ou só com você usando comandos, o `bot.users` em `false`) |
| `[ZapBot] 🔄 Reconectado` | Conectou de novo depois de uma queda (com o motivo da queda e, se ficou sem conseguir conectar, por quanto tempo e quantas tentativas falharam) |
| `[ZapBot] 🔴 Desconectado` | O WhatsApp desconectou; o cliente é reiniciado sozinho |
| `[ZapBot] 🔴 Desconectado (ação manual)` | Desconectou por `LOGOUT`, `CONFLICT`, `UNPAIRED`...: o bot **não** reinicia sozinho |
| `[ZapBot] ⚠️ Estado do WhatsApp: <estado>` | O WhatsApp Web entrou num estado de problema (`CONFLICT`, `UNPAIRED`, `TOS_BLOCK`...) |
| `[ZapBot] ⛔ Falha de autenticação` | A sessão salva não autenticou |
| `[ZapBot] 🔑 Sessão perdida: novo QR Code` | Pediu QR Code de novo depois de já ter autenticado |
| `[ZapBot] ♻️ Browser caiu` | O Chromium morreu e o watchdog está reiniciando o cliente |
| `[ZapBot] 🩺 WhatsApp sem resposta` | Conectado, mas o WhatsApp Web não respondeu `CONNECTED` em 3 verificações seguidas do [heartbeat](operation.md#saúde-do-container-heartbeat); o cliente é reiniciado |
| `[ZapBot] ❌ Falha ao reiniciar` | O reinício do cliente falhou (ex.: sem internet); o bot tenta de novo sozinho, com espera crescente. Um e-mail só, na primeira falha ([Queda da internet](operation.md#queda-da-internet)) |
| `[ZapBot] 💾 Backup falhou` | O [backup diário](commands/backup.md#backup-automático) do banco deu erro (ex.: disco cheio) |
| `[ZapBot] 💾 Envio do backup falhou` | O arquivo diário foi salvo localmente, mas o envio para `backup.to` falhou |
| `[ZapBot] 💥 Crash` | Exceção ou promise rejeitada sem tratamento (com o stack). O processo sai e o Docker sobe de novo |
| `[ZapBot] 🛑 Bot stopped` | `docker stop`/`restart` ou Ctrl+C (SIGTERM/SIGINT) |
| `[ZapBot] 🔑 Novo admin por senha` | Alguém virou admin com o [`/bot -login`](commands/bot.md) (o dono também é avisado no WhatsApp). Não segue a regra dos 5 minutos |
| `[ZapBot] 🚨 Login bloqueado` | Alguém errou demais a senha do `/bot -login` e foi bloqueado. Não segue a regra dos 5 minutos |

Os assuntos seguem o idioma do bot (`zapbot.lang`, inglês por padrão; a tabela mostra os em
português). Crash e encerramento são a exceção: `💥 Crash` e `🛑 Bot stopped` saem sempre assim.

Cada e-mail traz o horário, o número mascarado, a versão com o commit que está rodando
(`X.Y.Z (git+4465374/vX.Y.Z)`, veja o [`/version`](commands/version.md)), o host, há quanto tempo
o processo está no ar e o código anti-phishing. O mesmo evento não se repete antes de 5 minutos
(exceto crash, encerramento e os do `/bot -login`), para não lotar a caixa num loop de
reconexão.

## Pausa depois de falha de login

Se o provedor recusar o login (`EAUTH`, por exemplo o Gmail com
`535 5.7.0 Too many bad auth attempts`), o bot para de usar o SMTP por **30 minutos**:
qualquer envio nesse período falha na hora, com `SMTP em pausa por falha de autenticação anterior (mais N min)`, sem abrir
conexão. Cada tentativa errada conta para o bloqueio do provedor, e insistir (um QR novo, um alerta,
uma reconexão) só o prolonga. Passado o tempo, o bot tenta de novo; se a senha ainda estiver
errada, a pausa recomeça.

Para sair disso: confira a senha de app em `QRCODE_EMAIL_SMTP_PASS`, espere o bloqueio passar e
rode o [`/bot -test`](commands/bot.md#teste-do-bot), que só faz o login (sem enviar nada) e também
respeita a pausa. Enquanto isso, o QR continua saindo nos logs, se o
`QRCODE_EMAIL_FALLBACK_TERMINAL` estiver ligado.

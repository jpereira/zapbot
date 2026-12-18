# `/away` · admin

A resposta automática enquanto você está fora, igual à resposta de férias dos clientes de e-mail. Do
início (sem ele: agora) até o fim (sem ele: até o `-off`), quem te escreve no privado, ou te
menciona num grupo, recebe o seu texto. **Toda mensagem do período fica guardada**, respondida ou
não: a página 🏖️ Ausência da web e o `/away -inbox` mostram todas.

```text
/away [início] [fim] [texto]
/away -off|-edit|-every|-skip|-groups|-contacts|-forward|-forward-only|-forward-reply|-digest|-digest-to|-urgent|-about|-header|-repeat|-inbox|-test|-history <...>
```

```text
/away 20/12 05/01 Estou de férias, volto {return}. Urgente? Responda URGENTE.
/away 05/01 18h Em viagem, respondo quando voltar.        → sem início: a partir de agora
/away +2h Em reunião, volto {return}.
/away                                                     → o status
/away -off                                                → encerra agora
```

Duas datas são o início e o fim, uma é o fim, nenhuma começa agora sem fim. Data sem hora é o começo
do dia: no fim, é o dia em que você volta. O texto aceita `{name}` (o primeiro nome de quem
escreveu), `{return}` (`dia 05/01 (em 3 dias)`) e `{until}` (a data e a hora do fim). Sem texto, um
padrão.

| Opção | Valor | Descrição |
|---|---|---|
| `-off` | | Encerra agora: o recado volta, o resumo chega no seu privado e o resumo final vai por e-mail |
| `-edit` | `<texto>` | Troca o texto, mantendo o período |
| `-every` | `<tempo\|once>` | No máximo uma resposta por pessoa (por chat) a cada `30m`, `1h`, `4h`, `1d`; `once`: uma no período inteiro. Padrão: `away.everyMinutes` (1 h) |
| `-skip` | `<pessoas/grupos...\|-rm ...\|off>` | Nunca responde nem encaminha esses; as mensagens deles só ficam guardadas |
| `-groups` | `<grupos...\|all>` | Em grupo só uma menção a você é respondida: com uma lista, só nesses grupos |
| `-contacts` | `<on\|off>` | `on`: no privado, só os seus contatos salvos recebem a resposta |
| `-forward` | `<pessoas/grupos/e-mails...\|off>` | Quem te cobre: o que chega vai também para eles (um e-mail junta as mensagens) |
| `-forward-only` | `<all\|private\|mentions\|groups\|urgent>` | O que é encaminhado, vários com vírgula. Padrão: `private,mentions`; uma urgente sempre vai |
| `-forward-reply` | `<on\|off>` | `on` (padrão): a resposta em cima de uma encaminhada vai para a pessoa, pela sua conta |
| `-digest` | `<daily\|end\|off\|now>` | O resumo por e-mail: todo dia em `away.digestHour` e no fim, só no fim, nenhum; `now` manda um agora |
| `-digest-to` | `<e-mail\|off>` | Para onde vai o resumo (padrão: `QRCODE_EMAIL_SMTP_TO`) |
| `-urgent` | `<palavra\|off>` | A palavra de urgência (padrão: `away.urgentWord`, ou `URGENTE`/`URGENT`) |
| `-about` | `<texto\|off>` | Seu recado do WhatsApp enquanto a resposta está ligada; volta no fim |
| `-header` | `<on\|texto\|off>` | Uma linha no topo da resposta avisando que é automática (on: "🤖 *MENSAGEM AUTOMÁTICA*") |
| `-repeat`, `-r` | `<dias> <de> <até> [texto]` | Repete em todo dia da lista (`daily`, `weekdays`, `weekend`, `seg,qua`), de um horário ao outro; o mesmo horário duas vezes (`0h 0h`) é o dia todo |
| `-inbox` | `[nº]` | O que chegou, uma linha por conversa; com o número, as mensagens dela |
| `-test` | `<pessoa\|grupo>` | O que essa pessoa receberia (ou por que não), sem enviar nada |
| `-history` | | Os períodos passados, com os números de cada um |

## Sem flood: uma resposta por pessoa por hora

A resposta a uma pessoa só volta uma hora depois da última (`-every`, setting
`away.everyMinutes`):

```text
01:00  Ana: oi             → 🤖 respondida
01:05  Ana: tá aí?         → ⏭️ guardada, sem resposta
 ...   (+98 mensagens)     → ⏭️ guardada, sem resposta
02:00  Ana: bom dia        → 🤖 respondida de novo
```

Em grupo, conta por pessoa e por grupo. Além disso, no máximo `away.maxPerMinute` envios por
minuto. Só a resposta se cala: as mensagens continuam guardadas e sendo encaminhadas.

## Quem recebe resposta

| Onde | Responde | Nunca |
|---|---|---|
| Privado | qualquer mensagem, respeitando o `-every` | `-skip`, status, canais, transmissões, comandos (`/...`) |
| Grupo | só menção (`@` ou resposta a uma mensagem sua), nos grupos do `-groups` | `-skip`, mensagens sem menção |

## Urgente

Quem escreve a palavra de urgência (`URGENTE`, `URGENT`... valem as de todos os idiomas) no privado,
ou numa menção, te alcança mesmo com a resposta calada: a mensagem chega no seu privado, por e-mail
([alertas por e-mail](../emails.md)) e no celular (web push, tipo 🚨), vai para quem te cobre, e a
pessoa recebe `✅ Avisei agora`.

## Encaminhamento e resumos

O `-forward` manda o que chega para quem te cobre, com a origem (`↪️ *Ana* (privado) · 14:32`). Um
destino de e-mail junta as mensagens como o [`/bot +f`](bot.md). Quando o substituto responde em cima
de uma encaminhada, a resposta vai para a pessoa.

O resumo é um e-mail, um cartão só: os números, as urgentes primeiro, depois cada conversa (privado,
menções, grupos só com a contagem), com uma linha de resumo por IA quando o `away.digestAi` está
ligado e há chave da OpenAI. Sai todo dia em `away.digestHour` e no fim (`-digest`), e um dia sem
novidade não manda nada. Quando a ausência acaba, o resumo também chega no seu privado.

## Fora do expediente

```text
/away -r weekdays 19h 8h Fora do horário, respondo amanhã a partir das 8h.
/away -r weekend 0h 0h Fim de semana, respondo na segunda.   → o sábado e o domingo inteiros
/away -r off
```

`19h 8h` atravessa a noite: segunda 19:00 até terça 08:00. Com fim, a resposta só sai dentro do
período e dos horários ao mesmo tempo; uma repetição que nunca cai dentro do período (uma ausência das
08:35 às 08:40 repetindo 19h → 8h) é recusada, na web também.

## O aviso de mensagem automática

```text
/away -header on                       → 🤖 *MENSAGEM AUTOMÁTICA* no topo da resposta
/away -header ⚠️ Resposta automática    → um texto seu
/away -header off
```

```text
🤖 *MENSAGEM AUTOMÁTICA*

Oi Ana! Estou de férias e volto dia 05/01 (em 3 dias). Respondo assim que puder.
```

A confirmação da urgência (`✅ Avisei agora`) também leva o aviso, e o `/away -test` mostra.

## Na web

A página 🏖️ Ausência tem o status (com os números e as regras), a caixa com toda mensagem do período
(🤖 respondida, ⏭️ sem resposta e o motivo, ↪️ encaminhada, 🚨 urgente; filtros, abrir a conversa,
🧠 resumir, ✅ vista) e os períodos passados. Veja [a interface web](../web.md#ausência).

![A página Ausência](../assets/web/pt-BR/away.png)

O formulário é em seções, com uma linha no topo dizendo em palavras simples o que a ausência vai fazer:

- **⏰ Quando**: ⚡ *Sempre* (desde agora, até você desligar), 🗓️ *Até uma data* (com fins rápidos:
  hoje 18:00, amanhã 08:00, segunda 08:00, +3 dias, +1 semana) ou 🌙 *Fora do expediente* (os dias em
  botões, os horários ou o dia todo, e um fim opcional);
- **💬 Mensagem**: textos prontos (férias, fora do horário, viajando, foco), o aviso de mensagem
  automática, as variáveis a um clique e o balão como a Ana recebe;
- **👥 Quem recebe**, **↪️ Encaminhar**, **📬 Resumo por e-mail** e **⚙️ Mais** (palavra de urgência,
  recado).

![O formulário da Ausência](../assets/web/pt-BR/away-form.png)

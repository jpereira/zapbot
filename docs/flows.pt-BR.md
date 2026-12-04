# Atendimento automático

🤖 Os **fluxos** atendem quem escreve para o bot como o atendimento de uma empresa: um menu ("Digite 1 para
Vendas"), perguntas com a resposta conferida, arquivos, um atendente humano com a conversa espelhada para ele,
encaminhamentos, etiquetas, leads, um webhook, uma IA que responde a partir do seu FAQ e estatísticas de tudo isso.
Eles são montados e testados na [interface web](web.md) (🤖 **Fluxos**) e acompanhados no WhatsApp com
[`/flow`](commands/flow.md).

Um fluxo tem um **gatilho** (quando começa), **etapas** (o que manda, pergunta e faz) e **configurações** (horário
comercial, atalhos, expiração). Cada conversa que passa por um fluxo é uma **sessão**: a etapa em que espera, as
**variáveis** que coletou e a situação. Cada passo fica registrado, e é de lá que saem as estatísticas.

## O caminho de uma mensagem

Uma mensagem que não é comando passa, nesta ordem:

1. A **resposta de um atendente** a uma mensagem espelhada (a ponte) vai para o cliente.
2. As **pontes** abertas do chat recebem uma cópia da mensagem do cliente.
3. Um chat com **sessão aberta** responde a etapa em que ela espera (com um humano: o bot fica quieto).
4. Os fluxos de **regra** que casam rodam (encaminhar, espelhar, etiquetar, avisar…), sem sessão.
5. O primeiro fluxo de **conversa** cujo gatilho casa (a menor prioridade primeiro) abre uma sessão.

Você (o dono) e os admins nunca caem num fluxo sem querer: só o [`/flow -test`](commands/flow.md) coloca você em um
(ou a configuração do fluxo *Também para os admins*). Os comandos do bot nunca são respondidos por um fluxo.

## Tipos de fluxo

| Tipo | O que faz |
|---|---|
| 💬 Conversa | Abre uma sessão: manda, pergunta e **espera** as respostas, até terminar, expirar ou o cliente sair |
| ⚡ Regra | Roda **na hora** a cada mensagem que casa e nunca espera: encaminhar fotos para um grupo, espelhar os VIPs para você, etiquetar quem escreveu "boleto". Uma etapa que perguntaria algo encerra |

## O gatilho

| Campo | O quê |
|---|---|
| Qualquer mensagem | Toda mensagem dos chats abaixo começa |
| A primeira mensagem | A primeira mensagem que um contato manda para o bot |
| Palavras | Uma das palavras na mensagem (acento e maiúscula não importam); *a mensagem inteira* exige igualdade |
| Regex | `/pre(ç\|c)o/i`; uma arriscada (backtracking catastrófico) é recusada |
| Tipo de mensagem | Foto, vídeo, áudio, áudio de voz, documento, figurinha, localização (sem palavras, qualquer mensagem do tipo) |
| De | Qualquer um, quem não está nos seus contatos, os seus contatos, ou estas pessoas |
| Onde | Conversas privadas, grupos (só com *Também em grupos* nas configurações) ou os dois; só alguns grupos |
| Quando | Sempre, no horário comercial ou fora dele (as configurações dizem o horário, de Brasília) |
| Etiquetas | Só contatos com uma das etiquetas (a ação 🏷️ coloca) |

Quem digitou uma das `flows.optOutWords` (`parar`, `stop`…) numa conversa sai de vez: nenhum fluxo começa para ele
de novo até um [`/flow -reset`](commands/flow.md).

## As etapas

| Etapa | O que faz |
|---|---|
| 💬 Mensagem | Texto e arquivos (imagem, vídeo, áudio, PDF…), depois a próxima etapa. **Variantes A/B**: uma é sorteada e as estatísticas comparam quantas concluíram com cada uma |
| 📋 Menu | O texto e as opções: `1, 2, 3` ou `A, B, C` digitados, ou uma **enquete do WhatsApp** (um toque). Cada opção vai para uma etapa; *também aceita* recebe sinônimos ("vendas", "comprar"). A resposta pode ir para uma variável |
| ❓ Pergunta | Pergunta e confere a resposta (qualquer texto, um número, um e-mail, um telefone, um CEP, um CPF, uma data, sim ou não, uma regex); a resposta vai para uma variável |
| ⭐ Nota | De 1 a 5; as estatísticas mostram a média e a distribuição |
| 🧠 IA | O ChatGPT responde a partir das suas instruções e do FAQ (a chave do [`/gpt`](commands/gpt.md)); as palavras de saída (`#`) saem, e depois de N respostas segue |
| 🔀 Condição | Vale a primeira regra verdadeira: uma variável (é, não é, contém, regex, maior, menor, vazia, preenchida), quem mandou, o horário, já passou por aqui, tem uma etiqueta, sorteio (A/B) |
| ⚡ Ação | Veja abaixo |
| 🏁 Fim | A última mensagem (e arquivos); a sessão termina |

Menu, pergunta e nota aceitam **respostas inválidas**: a mensagem de *quando a resposta não vale* (e o menu de
novo); depois de N (3) delas vai para a etapa de *ir para*, ou para um humano.

### As ações

| Ação | O que faz |
|---|---|
| 👤 Passar para um humano | Avisa os atendentes (ou você) com um resumo das variáveis, e o bot fica quieto no chat por `flows.humanHours`. **Espelhar a conversa**: as mensagens do cliente vão para os atendentes, e o que eles respondem volta pelo bot |
| ↪️ Encaminhar | Para pessoas, grupos ou e-mails: um resumo (as variáveis), uma cópia da mensagem (sem o "encaminhada") ou a própria mensagem |
| 🔁 Espelhar a conversa | Abre uma ponte com os atendentes sem passar o atendimento: 🔁 ponte (eles respondem pelo bot) ou 👁️ só uma cópia |
| 🔔 Avisar | Um texto (com variáveis) para pessoas, grupos ou e-mails |
| 🏷️ Etiquetar / tirar etiqueta | Etiquetas do contato, lidas pelos gatilhos e pelas condições |
| 📇 Salvar o lead | As variáveis da sessão, exportadas em CSV na web |
| ⏰ Me lembrar depois | Um lembrete do [`/cron`](commands/cron.md) em N minutos, com o resumo |
| 🌐 Chamar um webhook | Um `POST` com a sessão (veja abaixo); a resposta pode definir variáveis e mandar uma resposta |
| ⚙️ Rodar um comando | Um comando do bot, como você (`/stocks USD`); a resposta pode ir para o cliente |
| ✏️ Definir uma variável | Um valor (com variáveis) numa variável |

## Variáveis

Todo texto aceita `{name}`, `{first_name}`, `{number}`, `{flow}`, `{date}`, `{time}` e `{var.x}` (o que uma
pergunta, um menu ou o webhook guardou). Um `{/comando}` num texto que você escreveu roda o comando (o mesmo do
[`/cron`](commands/cron.md)); o que o cliente digitou nunca roda nada (as chaves são tiradas).

## Os atalhos do cliente

Numa conversa: `0` mostra o menu de novo (a primeira etapa), `#` chama um humano (a primeira ação 👤 do fluxo, com
os atendentes e a ponte dela), `sair` encerra. Cada fluxo pode mudar. Uma sessão sem resposta por
`flows.expireMinutes` (ou o do fluxo) é encerrada, com uma mensagem.

## Um humano e a ponte

Com *espelhar a conversa*, cada mensagem do cliente chega aos atendentes como `💬 *Nome* (+número):`. Um
atendente **responde (reply)** a uma delas e o texto (ou o arquivo) vai para o cliente pelo bot: o cliente nunca vê
o número do atendente. Quem responde primeiro assume; os outros são avisados ("✅ Ana assumiu a conversa com
Carlos") e uma resposta deles recebe "🔒 Ana já assumiu". Numa resposta, `#fim` encerra o atendimento (o cliente é
avisado) e `#bot` devolve a conversa ao bot. Você pode ser o atendente: as mensagens chegam no seu privado. A fila
fica na web e no `/flow -q`; o `/flow -close` encerra uma.

## A web

**🤖 Fluxos** lista (ligado/desligado, o gatilho, hoje, abertas, com humano, problemas) com ＋ **Novo fluxo** a
partir de um modelo (🛒 Vendas, 🛠️ Suporte, ❓ FAQ com IA, 🌙 Fora do expediente, ↪️ Encaminhar fotos, 👁️ Espelhar
VIPs) ou em branco, ⬆ importar, ⧉ duplicar, ⬇ exportar (`.json`) e a fila de atendimento humano. O editor tem:

- **Etapas** em **cartões** (cada uma com os campos, os arquivos anexados, para onde cada resposta vai) ou num
  **canvas**: arraste as etapas; cada seta é uma saída (uma opção, uma regra, a inválida, a saída); *Organizar*
  arruma.
- **Gatilho** e **Configurações** (horário comercial, atalhos, expiração, admins, grupos).
- O **simulador** ao lado: o rascunho (mesmo sem salvar) roda no motor do bot e nada é enviado; o que aconteceria
  fora (um encaminhamento, o webhook, um humano) aparece como nota. Uma enquete aparece como botões.
- **Estatísticas**: conversas, concluídas, expiradas, saíram, para humano, o tempo médio, os leads, a nota; por dia
  e por hora; **até onde foram** (cada etapa, com as respostas inválidas: onde o pessoal desiste); as opções
  escolhidas; as variantes A/B; os atendentes (atendimentos, primeira resposta, até encerrar).
- **Conversas** (cada uma com as etapas e as variáveis) e **Leads** (CSV).

🔎 *Conferir* e 💾 *Salvar* mostram os problemas (uma etapa que vai para outra que não existe, um menu sem opções…).

## O webhook

A ação 🌐 manda um `POST` com `Content-Type: application/json`:

```json
{ "flow": { "id": 3, "name": "Vendas" }, "session": 81, "chat": "5521999999999@c.us", "name": "Carlos",
  "number": "5521999999999", "vars": { "name": "Carlos", "email": "carlos@exemplo.com" }, "at": 1764850000000 }
```

Com `flows.webhookSecret`, ele leva `X-ZapBot-Signature: sha256=<HMAC-SHA256 do corpo>`. A resposta pode ser
`{ "vars": { "status": "pago" }, "reply": "Seu pedido está pago ✅" }`. A URL nunca chega a um endereço interno
(localhost, a rede local), e um redirect não é seguido.

```js
const crypto = require('crypto');
const ok = (body, header, secret) => header === `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
```

## Cuidados

- Os fluxos só respondem a quem escreveu primeiro; o bot não puxa conversa.
- `flows.maxPerMinute` mensagens por chat a cada minuto, `flows.typingMs` de "digitando...", um chat que inunda
  (outro bot) é ignorado por um tempo, um fluxo com mais de 50 etapas sem esperar para (um laço).
- Grupos só com *Também em grupos*; um espelho nunca espelha os próprios atendentes.
- `flows.enabled false` desliga tudo de uma vez (as conversas abertas esperam).

Os fluxos, as sessões, os passos e os leads ficam no banco (o backup leva); os arquivos das etapas, em
`cache/flows` (o backup leva também).

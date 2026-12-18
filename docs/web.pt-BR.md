# Interface web

O bot serve uma **interface web** (ligada por padrão) para ver, e também administrar, o que ele guarda: o
histórico de todas as conversas no estilo do WhatsApp Web (com as mensagens **apagadas** e **editadas** em destaque),
as notas, os alertas, os atalhos, a agenda, gráficos das suas conversas e os settings.

!!! danger "Ela mostra todas as mensagens da sua conta"
    Quem entra lê tudo o que o bot guardou. Use uma senha longa, mantenha a interface em `127.0.0.1` (o padrão) e,
    para abri-la na rede, configure um **proxy reverso com HTTPS** na frente.

Todas as imagens desta página foram feitas com **dados inventados** (os nomes, os números e as mensagens não
existem), no tema escuro, salvo quando disser o contrário. A interface segue o setting `zapbot.lang` (inglês ou
português) e o botão embaixo da barra da esquerda troca o idioma; a página em inglês deste manual tem as mesmas imagens
em inglês.

Use [`/web`](commands/web.md) no seu privado para gerenciar o acesso, as sessões e o 2FA.

## Primeira configuração em poucos cliques

Nenhum arquivo para editar, nenhum comando para digitar: **suba o bot e abra um link**.

1. **Suba o bot.** A web sobe junto (ligada por padrão). Na primeira vez, sem login ainda, o log mostra um link que
   vale **uma vez, por 24 horas**:

   ```text
   🔐 ZapBot web: configure the access (login and password) in a few clicks:
      http://192.168.1.253:3200/setup#a8F3kQ…
      It works once, for 24 h. Lost it? /web -setup in your private chat makes a new one.
   ```

   (`docker logs zapbot | grep -A2 "configure the access"` encontra; com o SMTP configurado, ele vai por e-mail também.)

2. **Abra e escolha seu login e senha.** Um medidor de força ajuda (mínimo 12 caracteres); o link morre ali mesmo, e
   você já está dentro.

   ![A primeira configuração: o login, a senha e a força dela](assets/web/pt-BR/setup.png)

3. **Configure o e-mail, ali mesmo.** Um botão preenche o servidor do Gmail, Yahoo, iCloud ou Zoho; você digita o
   login, a senha de app e quem recebe, e **🔌 Testar a conexão** (ou **✉️ Mandar um e-mail de teste**) comprova antes
   de seguir. Daí em diante, o bot manda por e-mail o QR Code do WhatsApp quando precisar parear de novo, os alertas e
   os backups. Sem SMTP? **Pular por agora**: os Primeiros passos lembram. Se o `config/default.env` já define o e-mail, a
   etapa avisa, e *Usar os desta página* faz a página ganhar ([e-mail pela web](emails.md#e-mail-pela-web)).

   ![A etapa do e-mail: um botão por provedor, a senha de app e o teste](assets/web/pt-BR/setup-mail.png)

4. **WhatsApp.** Já pareado, a etapa só avisa; se não, ela abre a Saúde, onde está o QR Code.

5. **Siga os Primeiros passos.** O Início mostra o que falta, cada item com seu botão, até tudo estar feito (ou você
   esconder): parear o WhatsApp com o **QR Code na própria página** (Saúde), conferir o **endereço** da web,
   configurar o **e-mail** (SMTP e IMAP, com botões para Gmail, Yahoo, iCloud e Zoho), ligar a **verificação
   em duas etapas** com o QR Code de um app autenticador, os **avisos neste aparelho**, e **quem pode usar o bot**.

   ![Primeiros passos: o que já foi feito e um botão para o que falta](assets/web/pt-BR/onboarding.png)

É uma instalação inteira pelo navegador: do `docker compose up` ao bot pareado, com e-mail e 2FA, sem abrir arquivo
nem ler log de novo.

**Por que um link, e não uma senha gerada:** nenhuma senha passa pelo log. O link é aleatório, vale uma vez e expira;
só o hash dele fica guardado. **Perdeu o link, ou esqueceu a senha?** `/web -setup` no seu privado do WhatsApp manda
um novo (quem usar troca o login e a senha, e as sessões abertas são encerradas). Sem WhatsApp pareado ainda,
reiniciar o bot mostra um link novo.

**O outro jeito** continua lá: `/set zapbot.web.login <nome>` e `/set zapbot.web.password <senha>` no WhatsApp, ou
`/web -login` e `/web -p`. `ZAPBOT_WEB_ENABLED="false"` no `config/default.env` desliga a web.

O endereço dos links é o `ZAPBOT_WEB_URL` (ou o `zapbot.web.url`): **no Docker, preencha**, porque o container não
sabe o IP do servidor (os Primeiros passos avisam quando falta). Por padrão só a própria máquina acessa a web
(`127.0.0.1`); `ZAPBOT_WEB_BIND=0.0.0.0` no `config/default.env` abre para a rede, e aí prefira HTTPS
([Tailscale serve](#do-celular-pela-internet-tailscale) ou um proxy com certificado).

### Trocar a senha e ligar o 2FA pela página

**Settings › 🔑 Acesso** tem **Trocar a senha** (a atual é pedida de novo; o login também pode mudar) e **Verificação
em duas etapas › Ligar**, que mostra o QR Code para o Google Authenticator, o Authy ou o 1Password e só liga depois do
código de 6 dígitos do app e da senha atual (assim uma sessão roubada não troca o 2FA pelo dela). Uma senha atual
errada conta no bloqueio do login (5 bloqueiam o endereço por 15 minutos). Nos dois casos, as outras sessões são encerradas e o seu privado e o e-mail são avisados
(`🔐 ZapBot-Web: a senha da web foi trocada … a partir de 192.168.1.10`).

![Ligando o 2FA pela página: o QR Code do app autenticador](assets/web/pt-BR/totp.png)

![A tela de login: o nome, a senha, o "Não sou um robô" e, embaixo do "ZapBot", a versão que está rodando](assets/web/pt-BR/login.png)

No `config/default.env`, `ZAPBOT_WEB_ENABLED=true` (ou `false`) decide por cima do setting `zapbot.web.enabled`, e
`ZAPBOT_WEB_PORT` e `ZAPBOT_WEB_HOST` por cima da porta e do endereço
([as variáveis](configuration.md#interface-web-opcional)).

No Compose, a porta é publicada no loopback **do servidor Docker**. Para acessar de outro
computador sem abrir a porta na rede, crie um túnel SSH e abra `http://127.0.0.1:3200` no navegador.

```bash
ssh -N -L 3200:127.0.0.1:3200 user@docker-host
```

Depois de editar os arquivos de ambiente, aplique a configuração com
`docker compose -f docker/docker-compose.yml up -d zapbot` na raiz do projeto.

## Login em duas etapas (2FA)

Com o 2FA ligado, o login pede o **código de 6 dígitos** de um app autenticador (Google Authenticator, Authy,
1Password...) além do nome e da senha. O bot cria o segredo, mostra o **QR code** no chat e só liga o 2FA depois que você
**prova que o app funciona** com um código, então um scan que falhou nunca deixa você de fora:

```text
/set zapbot.web.totp new
/set zapbot.web.totp 123456
```

1. Digite `/set zapbot.web.totp new` no **seu privado** (as mensagens com você mesmo). O bot manda uma imagem com o
   **QR code** e, na legenda, o mesmo segredo como texto, em grupos de quatro (`ABCD EFGH ...`). Nada é ligado ainda.
2. No app, **escaneie o QR code**, ou escolha *inserir chave de configuração* e digite esse código.
3. **Confirme**: digite `/set zapbot.web.totp` seguido do código de 6 dígitos que o app mostra agora (`123456` acima).
   Se estiver certo, o bot responde `✅ 2FA ativado`, guarda o segredo e apaga a mensagem do QR code. Se estiver errado,
   ele avisa e você tenta de novo; depois de 5 códigos errados, ou de 10 minutos, o QR code é descartado e tudo
   continua como estava.
4. Abra a interface: o login agora pede o nome, a senha e o código do app. Um código errado conta como senha errada.

![O QR code que o bot manda no chat (este é um exemplo: o segredo dele é inventado)](assets/web/pt-BR/2fa-qr.png)

- Só funciona no **seu próprio privado** e só por você; em qualquer outro lugar o bot recusa e nada é criado. A
  mensagem com o código que você digitou é apagada e fica mascarada no histórico.
- O que o bot envia **nunca é guardado**: nem na tabela de mensagens, nem na pasta de mídia. Ele também **apaga a
  mensagem do QR code depois de 3 minutos** (o WhatsApp a mantém até lá): escaneie logo.
- Com o 2FA já ligado, `/set zapbot.web.totp 123456` só diz se o código está certo, o que serve para testar o app a
  qualquer hora. `/set zapbot.web.totp qr` mostra o QR code e o código de novo; `new` de novo cria outro segredo (o antigo
  continua valendo até o novo ser confirmado); `/set -reset zapbot.web.totp` desliga o 2FA.
- O código depende do relógio do servidor e do celular: uma hora errada faz todo código falhar.

## A mensagem de inicialização

Com a interface ligada, a mensagem que o bot manda para você ao iniciar (`🤖 ZapBot ... iniciado.`) termina com
`🌐 Interface web ativa em http://192.168.1.253:3200`. O endereço é o setting `zapbot.web.url`, ou a variável
`ZAPBOT_WEB_URL`, ou o IP da máquina com a porta. No Docker preencha um dos dois primeiros: o container não sabe o IP
do servidor.

O título da aba do navegador e a tela de login mostram a versão que está rodando
(`ZapBot 1.0.31 (devel) (git+abc1234/HEAD)`), o que ajuda a saber se um deploy chegou ao servidor.

## As seções de relance

Os ícones da esquerda abrem cada parte (no celular eles viram uma barra embaixo):

| Ícone | Seção | Para que serve |
|---|---|---|
| 🏠 | Início | O que o bot guarda: armazenamento, contadores, retenção e os últimos 30 dias |
| 💬 | Mensagens | As conversas e suas mensagens, com as apagadas e as editadas marcadas; a aba **Roteamento de mensagens** do [`/bot +f`](commands/bot.md) |
| 🏴‍☠️ | Show | O que o [`/show`](commands/show.md) guarda (apagadas, editadas, reações, status, canais) e quem está silenciado |
| 🖼️ | Mídias | Toda foto, vídeo, áudio, figurinha e documento guardado, por conversa, tipo e período, com o espaço |
| 👀 | Monitor | Os contatos do [`/monitor`](commands/monitor.md): presença, tempo online, quem ficou online junto e hábitos |
| 🔎 | Watch | As regras do [`/watch`](commands/watch.md), seus históricos e um teste de cada regra |
| 👥 | Grupos | Cada grupo e o que ele tem ligado; info, membros, boas-vindas, moderação e o bot nele ([`/group`](commands/group.md) e os outros `/g.*`) |
| 📨 | Encaminhar | As #listas do [`/forward`](commands/forward.md) (nova, editar, duplicar, apagar) e o que ele enviou |
| 🏖️ | Ausência | A resposta automática do [`/away`](commands/away.md) e toda mensagem que chegou enquanto você estava fora |
| ⚡ | Atalhos | A lista do [`/alias`](commands/alias.md), com os comandos realçados |
| 📝 | Notas | Tudo do [`/notes`](commands/notes.md): tags, notas, imagens, tags protegidas |
| ⏰ | Agenda | O que o [`/cron`](commands/cron.md) tem agendado |
| 📈 | Finanças | Relatório, carteiras, posições do [`/defi`](commands/defi.md) e os alertas de preço, em abas, com um PDF de tudo |
| 🩺 | Saúde | WhatsApp, memória, o event loop, as checagens periódicas, a fila de regex e os últimos erros |
| 🤖 | Fluxos | O [atendimento automático](flows.md): menus, perguntas, um humano, encaminhar e espelhar, com simulador e estatísticas |
| 📊 | Estatísticas | Gráficos dos contadores do [`/stats`](commands/stats.md) |
| ⚙️ | Settings | Todos os settings, em abas por assunto, cada uma com as suas ferramentas |

Embaixo da barra, os botões trocam o **tema** (automático, claro, escuro) e o **idioma** (inglês ou português; ele
segue o `zapbot.lang` do bot até você escolher outro), e o último sai. O navegador lembra o tema, o idioma e a ordem
das mensagens. Toda lista tem uma caixa **Filtrar** (ela busca nas linhas da tela) e um botão **↻ Atualizar**, com a hora
da última atualização, que recarrega a lista com uma barra de progresso.

## Login e sessão

A página pede o nome e a senha (e, com o `zapbot.web.totp`, o código de 6 dígitos); errar qualquer um dá a mesma
resposta, então ela não diz qual foi. A sessão é um token aleatório num cookie `HttpOnly` + `SameSite=Strict`, guardado
na memória: reiniciar o bot desloga todo mundo. Ela dura `zapbot.web.sessionHours` (12 por padrão). Mais em
[Segurança](#segurança).

Após 30 minutos sem interação, a sessão expira. A busca automática de mensagens não renova o
prazo. Altere com `/web -timeout 15` ou `/set zapbot.web.sessionTimeout 15`. Use `0` para
desativar o limite de inatividade. O limite total de `zapbot.web.sessionHours` continua valendo.

## Início

O que o bot guarda, os mesmos números do [`/cache`](commands/cache.md) e do `/status`: o **armazenamento** (uma barra
colorida e a legenda, com tamanho e número de arquivos: banco, mídia, notas, fotos dos contatos, backups e arquivos
temporários), quantas conversas, mensagens, apagadas, editadas, mudanças de reação, notas, tags e tags protegidas
existem, o intervalo do histórico, a retenção de cada tipo e as conversas com mais mensagens (clique em uma para abri-la).
As mensagens dos contadores são as de verdade: os avisos do WhatsApp não contam.

![Início: o armazenamento como o de um celular, os contadores e as estatísticas dos últimos 30 dias](assets/web/pt-BR/home.png)

O **🧹 Limpar** do armazenamento é o [`/cache`](commands/cache.md) com caixas de marcar: o que passou da retenção
(`-clean`), as mídias (`-media`), os temporários, as fotos dos contatos e os backups (`-backup`), cada um com o seu
tamanho; marque os que quiser. **Tudo** é o `/cache -all` (todas as mensagens, mídias, temporários e backups), com um
aviso em vermelho. As notas nunca entram.

![O 🧹 do armazenamento: cada parte com o seu tamanho, e o tudo com o aviso](assets/web/pt-BR/home-clean.png)

![Início no tema claro](assets/web/pt-BR/home-light.png)

## Mensagens

### As conversas

A lista da esquerda vai da conversa mais recente para trás, com a foto, a última mensagem e, num selo vermelho,
quantas mensagens foram apagadas. O nome é o da sua agenda; sem ele, o nome do perfil (pushname); sem ele, o número
(`+5521...`); um grupo mostra o nome dele. A primeira caixa busca um nome ou um número; a segunda busca um texto em
**todas** as conversas, e um clique num resultado abre aquela conversa com a mesma busca.

![A lista de conversas, com as caixas de busca](assets/web/pt-BR/history-chats.png)

A conversa **Status** fica fixada no topo da lista, com uma cor própria.
Em **Status**, cada publicação aparece em um cartão com autor, data e hora no cabeçalho. A mídia
e a legenda ficam abaixo. O histórico usa os dados disponíveis no cache. O bot registra a hora de publicação dos novos status quando
o WhatsApp fornece essa informação.

Em uma conversa individual, clique no nome ou na foto do cabeçalho para abrir os dados do
contato. O painel mostra o telefone, o recado, o selo de verificação e os dados comerciais
disponíveis. Também dá acesso ao último Status salvo do contato, quando houver.

### As mensagens

Todo o histórico que o bot tem no banco: texto, fotos, vídeos, áudios, mensagens de voz, **figurinhas**, documentos,
localizações, emojis e reações. As transcrições que o bot fez dos áudios aparecem embaixo da mensagem.

- **Apagada**: a mensagem fica dentro de um **retângulo vermelho tracejado**, com `🗑️ apagada em <data>` embaixo (a
  mídia, se ainda estiver no cache, também aparece).
- **Editada**: dentro de um **retângulo âmbar** com `✏️ editada` e, embaixo, o **diff** de cada edição: o texto
  *antes* (o que saiu, riscado em vermelho) e *depois* (o que entrou, em verde).
- **Respostas** mostram a mensagem citada acima do texto (a citação é guardada daqui para a frente: as mais antigas não
  têm). **Menções** (`@5521...`) mostram o nome do contato. Uma mensagem cuja **reação** foi trocada ou tirada mostra
  cada mudança embaixo.
- **Mídia**: imagens, vídeos e áudios tocam na página, cada um com um link **Baixar**; um documento é sempre um download.
  Uma mídia que já saiu do cache (`cache.messageMediaRetentionDays`) vem marcada.
- **Mensagens novas** chegam sozinhas a cada `zapbot.web.refreshSeconds` (15 s) quando você está no fim da conversa, e as
  mensagens carregam `zapbot.web.pageSize` por vez.

![Uma conversa: uma resposta, uma reação, uma foto, uma figurinha, uma mensagem apagada e uma editada, com o botão 🧹 no alto](assets/web/pt-BR/history.png)

![A mesma conversa no tema claro](assets/web/pt-BR/history-light.png)

Ao abrir uma conversa, um aviso começa o histórico: `Histórico de Fulano: <primeira mensagem> → <última mensagem>`,
com quantas mensagens, apagadas e editadas há.

A seção **Histórico de reações**, abaixo da mensagem original, mostra quem trocou ou removeu
a reação, os emojis e o horário. Com a atualização automática ligada, as reações das mensagens
visíveis também são atualizadas enquanto você lê mensagens antigas.

### Lendo o histórico

- **Ordem** (a lista da barra de ferramentas): *mais recente primeiro* (o padrão: a mais recente no alto, as mais antigas
  conforme você rola), *mais recente embaixo*, como o WhatsApp (as mais antigas carregam quando você rola para cima), ou
  *mais antiga primeiro*, do começo ao fim.
- **Período**: escolha `De` e `Até` (data e hora) e clique em *Aplicar*, ou use *Hoje*, *7 dias*, *30 dias* e *Tudo*. O
  aviso e o contador embaixo do nome mostram o período que está sendo lido.
- **Buscar nas mensagens**: digite um texto e aperte Enter (ele busca no texto e nas transcrições).
- **Carregar mais**: nas ordens *mais recente primeiro* e *mais antiga primeiro* o fim da página tem um botão *Carregar
  mais*, além da rolagem.

### Selecionar, exportar e limpar

- **Exportar PDF**: o botão da barra de ferramentas faz um PDF da conversa no período da tela (até 5000 mensagens):
  quem disse o quê e quando, as apagadas e as editadas marcadas, com o texto antes e depois de cada edição.
- **Selecionar mensagens**: *Selecionar* deixa você clicar nas mensagens que quer (elas ganham uma marca ●) e *Exportar
  selecionadas* faz um PDF só com elas.
- **Limpar o histórico de uma conversa**: o 🧹 no cabeçalho da conversa apaga as mensagens dela (e a mídia) do cache,
  **menos** as apagadas, as editadas (com o texto de antes) e as que têm reações. A janela diz quantas saem e quantas
  ficam; marcando **Apagar tudo**, essas saem também, com a mídia, as edições e as reações (as ocorrências do `/watch`
  ficam). Nada é apagado antes de você confirmar.
- **Limpar todas as conversas de uma vez**: o 🧹 ao lado de *Conversas*, no alto da lista, é a mesma janela para o
  histórico inteiro, com um aviso em vermelho de que leva todas as conversas (só um [`/backup`](commands/backup.md)
  traz de volta).

![Selecionar ligado: três mensagens marcadas, prontas para exportar](assets/web/pt-BR/history-select.png)

![A janela do 🧹: quantas mensagens saem, quantas ficam, e a opção de apagar tudo](assets/web/pt-BR/history-clear.png)

![O 🧹 de Conversas: a mesma janela para todas as conversas, com o aviso](assets/web/pt-BR/history-flush.png)

### Avisos do WhatsApp

Quando alguém troca de aparelho, o WhatsApp mostra um aviso no chat. O histórico o exibe como uma linha centralizada
(`🔒 o código de segurança de Maria mudou`, com o nome quando o bot sabe quem é; senão `de um participante`), e os
outros avisos do sistema (um evento de grupo, uma chamada) como `ℹ️ ...`. Eles nunca fazem uma conversa aparecer na
lista (um contato só com um código de segurança que mudou não é listado), nunca sobem uma conversa e nunca entram nos
totais. Com `zapbot.web.warnChangedPhone off` as linhas de código de segurança também ficam escondidas dentro das
conversas.

### No celular

A mesma página cabe numa tela estreita: a barra da esquerda vira uma barra embaixo, a lista de conversas e a conversa
se revezam (o botão *Voltar* volta para a lista) e a barra de ferramentas quebra em linhas.

![No celular: a lista de conversas](assets/web/pt-BR/mobile-chats.png)

![No celular: uma conversa](assets/web/pt-BR/mobile-chat.png)

As outras páginas funcionam do mesmo jeito no celular: o Monitor empilha os cards e as linhas do tempo cabem na
largura, e as Mídias mostram três por linha, com **☑️ Selecionar** no lugar do Shift.

![No celular: o Monitor](assets/web/pt-BR/mobile-monitor.png)

![No celular: as Mídias](assets/web/pt-BR/mobile-gallery.png)

Só aparece o que o bot tem no banco: o texto das mensagens comuns fica por `cache.messageRetentionDays` (3 dias por
padrão; até 90), e as apagadas, editadas e com reação pela retenção própria de cada uma
([`/cache`](commands/cache.md), [`/show`](commands/show.md)). Para guardar mais histórico, aumente esses settings.

### Roteamento de mensagens

A aba **↪️ Roteamento de mensagens**, ao lado das conversas, é o histórico do [`/bot +f`](commands/bot.md): cartões (hoje,
7 e 30 dias, respostas devolvidas, cortadas pelo limite, falhas, a fila de e-mail), os **destinos** (＋ adiciona,
🗑️ para, com Sim/Não), os encaminhamentos **por dia**, quem e de onde mais, e a **lista** com filtros (status,
destino, tipo, texto). Uma mensagem abre na conversa dela. Guarda `bot.forward.keepDays` (90).

![A aba Roteamento de mensagens: os cartões, os destinos, por dia e a lista](assets/web/pt-BR/history-forwards.png)

## Encaminhamento de mensagens

A página **📨 Encaminhar** é o [`/forward`](commands/forward.md) fora do WhatsApp (o envio continua lá: o
`/forward` precisa da mensagem que ele responde).

- **📋 Listas**: cada `#lista` com a descrição e os membros (👤 pessoas, 👥 grupos, 📧 e-mails). **➕ Nova lista**,
  ✏️ editar (o nome renomeia, os membros vêm da busca de contatos), 📄 duplicar e 🗑️ apagar (Sim/Não). As regras
  são as do `/forward -add`: nomes minúsculos com letras, dígitos, `_` e `-`, no máximo `forward.maxRecipients`
  membros. Abaixo das listas, uma dica (um [`/alias`](commands/alias.md) faz de uma lista uma palavra só:
  `/alias -q /nopt /forward #nopt`) e os atalhos que já chamam o `/forward` (um clique abre os Atalhos).
- **📤 Enviados**: todo `/forward`, uma linha por destino: quando, quem digitou, de qual chat, a `#lista`, para quem,
  o texto (ou o tipo da mídia) e ✔ ou ❌ com o erro. Filtros por período, lista, destino, status e texto. Guarda
  `forward.keepDays` (90).

## Ausência

A página **🏖️ Ausência** é o [`/away`](commands/away.md): a resposta automática enquanto você está
fora, igual à resposta de férias dos clientes de e-mail, e toda mensagem que chegou no período.

![A página Ausência](assets/web/pt-BR/away.png)

- **O status**: 🟢 ligada, 🗓️ agendada, 🌙 fora da janela ou ⏹️ encerrada, até quando, a resposta como a
  Ana receberia, os números (mensagens, conversas, 🤖 respondidas, ↪️ encaminhadas, 📣 menções,
  🚨 urgentes) e as regras. ✏️ Editar, ⏹️ Encerrar agora (Sim/Não), 📨 Mandar um resumo agora e
  🏖️ Criar ausência.
- **📥 O que chegou**: toda mensagem do período por conversa, respondida ou não, cada uma com a sua
  marca (🤖 respondida, ⏭️ sem resposta e o motivo, ↪️ encaminhada, 🚨 urgente). Filtros (privado,
  menções, grupos, urgentes) e uma busca; 💬 abre a conversa na mensagem, 🧠 resume a conversa com a IA e
  ✅ marca como vista.
- **📜 Ausências passadas**: os períodos encerrados, com os números.

O formulário é em seções, com uma linha no topo dizendo em palavras simples o que a ausência vai fazer
(`🌙 Fins de semana, o dia todo, toda semana.`):

![O formulário da Ausência](assets/web/pt-BR/away-form.png)

- **⏰ Quando**: três cartões. ⚡ *Sempre* (desde agora, até você desligar); 🗓️ *Até uma data* (férias,
  viagem: início e fim, com fins rápidos como *Amanhã 08:00*, *Segunda 08:00*, *+1 semana*); 🌙 *Fora do
  expediente* (os dias em botões, os horários, `19:00 → 08:00` atravessando a noite, ou **o dia todo**,
  e um fim opcional). Uma repetição que nunca cai dentro do período é recusada.
- **💬 Mensagem**: textos prontos (🏖️ férias, 🌙 fora do horário, ✈️ viajando, 🎯 foco), a chave
  **Começar avisando que é uma mensagem automática** (`🤖 *MENSAGEM AUTOMÁTICA*`, ligada por padrão numa
  ausência nova, com o texto editável), as variáveis `{name}`, `{return}` e `{until}` a um clique, e o
  balão como a Ana recebe.
- **👥 Quem recebe**: de quanto em quanto tempo a mesma pessoa recebe (15 min a 1 dia, ou uma vez), só
  contatos salvos no privado, menções em qualquer grupo ou só em alguns, e quem nunca é respondido.
- **↪️ Encaminhar** (uma chave: para quem, o quê, e a resposta deles voltando para a pessoa),
  **📬 Resumo por e-mail** (todo dia e no fim, só no fim, ou desligado) e **⚙️ Mais** (a palavra de
  urgência e o recado do WhatsApp durante a ausência).

Os settings dela (`away.*`) ficam na aba 🏖️ Ausência das Settings.

## Grupos

A página **👥 Grupos** é os comandos `/g.*` fora do WhatsApp. Cada ação roda o próprio comando no grupo, como você
(as mesmas checagens); a resposta aparece na página, nada vai para o grupo.

![Grupos: cada grupo com o bot admin ou não, a atividade da semana e o que está ligado](assets/web/pt-BR/groups.png)

![Um grupo aberto na aba Info: nome, descrição, foto, quem envia e edita, fechar por um tempo, o link de convite](assets/web/pt-BR/groups-detail.png)

- **A lista**: cada grupo em que o bot está, com os membros, 👑 quando o bot é admin, as mensagens dos últimos 7 dias
  (e os comandos), a última mensagem e selos do que está ligado (👋 boas-vindas, 🚪 despedida, 🔗 antilink,
  🏷️ antitag, 🤬 antibadword, ⚠️ avisos, 🔒 fechado até reabrir, 🙉 ignorado, 🗣️ usa o bot). Busca e filtros (bot é
  admin, com moderação, com boas-vindas, parados há 30 dias, ignorados).
- **ℹ️ Info**: nome, descrição e foto ([`/group`](commands/group.md) `-name`, `-desc`, `-pic`, `-rmpic`); quem envia,
  edita as informações e adiciona pessoas (`-send`, `-edit`, `-add`); fechar por um tempo (`-send admins -for 2h`); o
  link de convite ([`/invite`](commands/invite.md), e `-revoke` depois de um Sim/Não); mencionar todos
  ([`/everybody`](commands/everybody.md)).
- **👥 Membros**: criador, admins e membros com os avisos; ⭐ tornar admin, ⬇️ tirar admin, ⚠️ avisar (com motivo),
  🧽 limpar os avisos, 🚪 remover (Sim/Não) e ➕ adicionar pessoas dos contatos. Um membro que o WhatsApp mostra só
  como @lid (sem número) fica sem ações: use o comando no grupo.
- **👋 Boas-vindas**: [`/welcome`](commands/welcome.md) e `/goodbye` ligado/desligado, o texto (`{name}`, `{group}`;
  vazio: o padrão) e 🧪 uma prévia.
- **🛡️ Moderação**: o modo do [`/antilink`](commands/antilink.md), `/antitag` e `/antibadword`, os domínios
  liberados, o mínimo de menções e as palavras proibidas; a lista do `/warn` do grupo.
- **🤖 Bot**: ignorar o grupo (`/bot +i`), deixar todos dele usarem o bot (`/bot +u` no grupo) e sair dele (Sim/Não).

Sem o bot como admin, a página avisa: o WhatsApp só deixa um admin mudar o grupo.

## Notas

Todo o conteúdo do [`/notes`](commands/notes.md). A lista de **tags** da esquerda tem a descrição e quantas notas cada
uma tem (`Todas as notas` e `(sem tag)` também) e uma caixa para buscar o texto das notas. Um clique numa tag mostra as
notas dela como cartões: a data, o alerta, o texto (a primeira linha é o título, os links são clicáveis) e as
**imagens** (clique para abrir em tamanho grande), com um link **Baixar** para a imagem ou o arquivo. **⬇ PDF** exporta
a tag (ou todas) no mesmo PDF do `/notes -export`, com as imagens. Um clique numa nota a marca: **Selecionar todas** e
**Apagar selecionadas** removem várias com uma confirmação (nenhuma, se uma for de tag trancada).

![As notas de uma tag, com uma imagem, e os botões de editar e apagar](assets/web/pt-BR/notes.png)

### Novas tags e notas

- **＋ Nova tag** pede um nome e uma descrição, como o `/notes -desc #tag <texto>`, e cria uma tag que aparece na lista
  mesmo sem notas. Dentro de uma tag, ✏️ muda a descrição (vazia remove) ou o nome (as notas vão junto). O **🗑️**
  remove: uma tag vazia some na hora (pergunta antes); uma com notas abre uma janela que diz quantas
  notas saem, do mesmo jeito que o 🧹 do histórico, e, quando você confirma, apaga todas as notas, a mídia delas, a descrição da tag e o
  cadeado, se ela era protegida — o mesmo que o `/notes -rm #tag -yes` no WhatsApp, e um pouco mais (esse comando
  deixa a descrição e o cadeado para trás; aqui não).
- **📋** duplica a tag: pede o nome novo (tem que estar livre) e copia todas as notas para ela, com o arquivo e a
  descrição, mas sem os alertas (as originais já avisam). A tag original fica como estava. Tag protegida não é
  copiada.
- **↪️** move todas as notas da tag para outra, escolhida na lista de tags (ou um nome novo): se ela já tem notas, as
  duas se juntam, como o `/notes -move #tag #tag2`. A descrição vai junto quando a outra tag não tem.
- **＋ Nova nota** adiciona uma nota na tag, com um alerta numa data e hora se você quiser. Em cada cartão, ✏️ edita o
  texto, a tag e o alerta, 📑 duplica a nota na mesma tag, 📋 copia para outra tag e ↪️ move (os dois escolhem a tag
  na lista, ou aceitam um nome novo). As cópias levam o texto e o arquivo, sem o alerta; mover leva tudo. 🗑️ apaga a
  nota (e o arquivo dela). Copiar ou mover para uma tag protegida, ou tirar de uma, não é feito aqui.

![O formulário de uma nova tag](assets/web/pt-BR/notes-new-tag.png)

![O formulário de uma nova nota](assets/web/pt-BR/notes-new-note.png)

![Movendo uma nota: a tag vem da lista](assets/web/pt-BR/notes-move.png)

### Tags protegidas

Uma tag protegida pelo [`/notes -lock`](commands/notes.md#tags-protegidas--lock) vem **travada** 🔒: sem texto e sem
arquivo, só o cadeado. Digite a senha da tag para ler. A chave fica só na memória, ligada a **aquele login**, e trava de
novo depois de `notes.lockMinutes` sem uso (ou com *Travar agora*, ou ao sair). É um destravar só da página: ele não abre
a tag no chat, e vice-versa. O texto e as imagens são decifrados na memória (nada decifrado é escrito no cache), 5
senhas erradas bloqueiam a tag por 15 minutos e o PDF de uma tag travada fica de fora até você destravar. Uma tag
protegida não pode ser renomeada aqui (o `/notes -move` no WhatsApp faz isso).

![Uma tag protegida, travada até você digitar a senha](assets/web/pt-BR/notes-locked.png)

## Watch

As regras do [`/watch`](commands/watch.md) têm página própria, 🔎 **Watch** (os alertas de preço são uma aba de
[Finanças](#finanças); os contatos monitorados, [Monitor](#monitor)). **＋ Adicionar** e, em cada linha, ✏️ editar,
⧉ duplicar (o formulário de adicionar, preenchido com a linha: mude o que difere e salve) e 🗑️ apagar. Atalhos e
Agenda também têm ⧉.

![A página Watch: as regras, onde cada uma avisa e as ocorrências](assets/web/pt-BR/watch.png)

### Regras do /watch

As regras do [`/watch`](commands/watch.md) (um texto, ou `/regex/flags`; uma regex inválida ou arriscada é recusada), para
quem cada uma avisa, quantas ocorrências já teve e a data da última. O botão **📜** abre o **histórico da regra**: cada
mensagem que casou, com quando, a conversa, quem disse e o texto.

Um clique na conversa ou no texto de uma ocorrência **abre aquela conversa em Mensagens, na mensagem**: ela ganha um
**contorno laranja**, a parte que casou fica **destacada**, e uma linha `🔎 /watch: <regra>` diz qual foi a regra (mais
de uma, se várias casaram). Essas marcas aparecem sempre que você lê aquela conversa, não só quando chega por aqui.

![O histórico de uma regra: cada ocorrência, com a conversa que abre na mensagem](assets/web/pt-BR/alerts-watch-history.png)

![A conversa aberta nas ocorrências: com contorno, a regra e a parte que casou](assets/web/pt-BR/history-watch.png)

**Teste antes de salvar.** O formulário de uma regra testa ela, enquanto você digita, nas **últimas 3000 mensagens
recebidas** (as que o `/watch` teria visto: não as suas, não comandos): com quantas casaria, em quais conversas, e cada
ocorrência com a parte que casou destacada (um clique abre em Mensagens). Uma regex inválida ou arriscada mostra o
mesmo erro do comando. Acima, botões inserem as peças de sempre: **/…/i** transforma o texto numa regex (escapada),
`\b`, `a|b`, `\d+`, `.*` e `(?:…)`. Ocorrências demais avisam: cada uma é um aviso.

![Uma regra do /watch testada nas últimas mensagens, com a parte que casou](assets/web/pt-BR/alerts-watch-test.png)

### A coluna alerta e quem é avisado

Tudo que pode ser ligado e desligado tem a **mesma célula, na coluna `alerta`**, e **um clique nela alterna**:

- na tabela do `/watch`, 🔔 é o **aviso da regra** ligado e 🔕 desligado. Desligado, as ocorrências continuam sendo
  guardadas (e o histórico da regra continua crescendo), mas ninguém é avisado;
- nos alertas de preço, ▶️ é um alerta sendo verificado e ⏸️ um pausado (o mesmo que `-alert -pause` / `-resume`);
- na agenda, ▶️ é uma mensagem ativa e ⏸️ uma pausada.

Desligado ou pausado, **a linha inteira fica mais opaca, com o texto riscado** (ela continua funcionando; nada fica
escondido, só mais apagado), então uma olhada na tabela já mostra quais regras, alertas e mensagens não estão fazendo
nada no momento. O próprio botão de sino/play, e os botões 🗑️/✏️/📜 da linha, ficam como são.

Os alertas de preço e as regras do `/watch` têm um **seletor de contatos** no campo *avisa*. Digite parte de um nome (ou
um número) e aparecem os contatos e grupos da sua agenda que combinam; clique para adicionar (pode ser mais de um), ou
digite um e-mail. **👤 Eu** adiciona a sua própria conta. Vazio quer dizer o seu privado. O mesmo seletor escolhe o
contato do [Monitor](#monitor).

## Monitor

Os contatos do [`/monitor`](commands/monitor.md), um card cada, **os online primeiro** e depois os vistos mais
recentemente. Acima deles, o loop: 🟢 verificando, ⏸️ pausado (`monitor.enabled` desligado ou o bot pausado), ⏳
esperando o WhatsApp ou 🚫 `/monitor` desativado, o intervalo (`monitor.pool`), quantas das `monitor.max` vagas estão
em uso e **⏸️ Pausar** / **▶️ Retomar**, que desliga e liga o `monitor.enabled` sem apagar nada. **＋ Adicionar**
escolhe um contato da sua agenda (fica desabilitado com a lista cheia).

Cada card tem:

- a foto com um **ponto de presença**: verde é online, cinza offline e tracejado desconhecido (o contato esconde, ou
  ainda não foi lido);
- *online agora* ou *visto há 40 minutos*, a situação que o monitor leu, quando foi checado e **quando é a próxima
  checagem** (os tempos andam com a página aberta, com a data completa ao passar o mouse);
- **quando costuma aparecer**: a uma ou duas horas com mais leituras (*costuma aparecer por volta das 08h e das 19h*);
- os **últimos 7 dias** numa faixa, um traço para cada vez que foi visto;
- **⏱️ Online**: o tempo online hoje, em 7 dias e por visita, e uma **linha do tempo dos últimos 7 dias** (uma linha
  por dia, 24 h de largura, uma barra para cada vez que ficou online, listrada enquanto ainda está, com uma marca
  vermelha no agora);
- **🔥 Quando aparece**, um mapa de calor dia × hora de todas as leituras (ele lembra quais você abriu);
- o erro da última checagem, se houver.

E os botões: **🔔 / 🔕** liga e desliga o alerta de online, **🔄** checa na próxima rodada do loop (uns 10 s, passando a
espera do `monitor.pool`), **📜** abre cada leitura (com um 🗑️ para remover uma), **💬** abre a conversa com o contato
no Histórico, **✏️** edita o nome e o alerta e **🗑️** para de monitorar (com o histórico). O filtro aparece com mais
de três contatos. A página se recarrega a cada minuto enquanto nenhuma janela está aberta e você não está digitando no
filtro.

O mapa de calor só tem o que o monitor guardou: `monitor.maxRecords` leituras por contato (30 por padrão). Aumente para
ver os hábitos com mais nitidez.

### Tempo online e online juntos

Cada checagem que vê um contato **online** abre uma sessão (ou estica a aberta); a checagem que vê ele **offline**
fecha no *visto por último*, quando ele é depois do começo (mais preciso que a checagem). As sessões ficam 30 dias.
Checagens a cada `monitor.pool` segundos veem só parte: uma visita curta entre duas checagens não aparece, e um contato
que esconde o *online* não tem sessões. Sem checagem por duas rodadas (o monitor pausado, o WhatsApp fora), uma sessão
aberta termina na última checagem em vez de crescer sobre o buraco.

**🤝 Online juntos**, acima dos cards, lista os pares de contatos monitorados que ficaram online **ao mesmo tempo** nos
últimos 7 dias, os de mais tempo primeiro: quanto tempo, quantas vezes, a última, e *🟢 juntos agora* quando os dois
estão online. Um clique num par desenha os dois nos mesmos 7 dias, com **onde se sobrepõem em laranja**. É uma
coincidência de horários, não prova de que conversaram.

**📲 Avisar neste aparelho** (quando o navegador consegue, veja [O app instalável](#o-app-instalável-e-os-avisos-no-aparelho))
liga os avisos do bot neste navegador: um alerta de *online* chega como notificação, mesmo com a página fechada.

![A página do Monitor: online juntos, os cards e a linha do tempo de um](assets/web/pt-BR/monitor.png)

![Os hábitos de um contato: a linha do tempo e o mapa de calor dia × hora](assets/web/pt-BR/monitor-habits.png)

![As leituras de um contato monitorado](assets/web/pt-BR/monitor-history.png)

## Fluxos

🤖 O atendimento automático: menus ("Digite 1 para Vendas"), perguntas, arquivos, um humano com a conversa
espelhada, encaminhamentos e as estatísticas de cada fluxo. A lista, o editor (cartões ou canvas), o simulador e
todo o resto estão em [Atendimento automático](flows.md).

![Os fluxos: o switch, o tipo, o gatilho e as conversas de cada um](assets/web/pt-BR/flows.png)

![Um fluxo aberto nas etapas, com o simulador](assets/web/pt-BR/flows-editor.png)

![O gatilho de um fluxo: palavras, tipo de mensagem, de quem, onde e quando](assets/web/pt-BR/flows-trigger.png)

Cinco [exemplos](flows.md#exemplos) vêm prontos, **desligados**, com `🧪 Exemplo ·` no nome. Só um fluxo fica
ligado por vez: o switch de outro desliga o atual, e avisa. No fim, os 📵 **contatos diretos**: pessoas que nenhum
fluxo atende (＋ escolhe, × tira uma), o mesmo do [`/flow +direct`](commands/flow.md).

## Finanças

📈 Quatro abas: **Relatório** (a padrão: o que você tem, com zoom no gráfico e um ⬇ **PDF** de Finanças inteira),
**Carteiras**, **DeFi** e **🔔 Alertas** (os alertas de preço). 🙈 esconde os valores na tela e no PDF. Toda tabela
ordena com um clique no título da coluna.

- **DeFi**: duas linhas, 🏦 Empréstimos (Aave, Morpho) e 💧 Liquidez (Orca, Project X, Liquidswap), cada
  uma com os totais (líquido, fornecido, para quitar e o menor HF; na faixa e as taxas), e um cartão para
  cada cadastro do [`/defi`](commands/defi.md) com o status da última leitura: o **health
  factor** do Aave e do Morpho em cores (verde a partir de 2, amarelo a partir de 1,3, vermelho abaixo), o líquido, o
  fornecido, o emprestado e quanto falta para quitar cada token (a dívida com os juros até a leitura); da Orca, do Project X e do Liquidswap, dentro ou fora da faixa, as posições e as taxas a
  coletar. Os empréstimos mostram também os **juros**: cada ativo com a taxa e quanto rende ou custa por ano, o
  líquido por ano e por mês, o APY sobre o líquido e quanto dos juros da dívida o fornecido paga. O Aave chama as
  taxas de Supply APY e Borrow APY; o Morpho, de APY (fornecer; a de um vault já sem a taxa dele) e Rate (pegar
  emprestado): aqui, APY para todos. Um colateral no Morpho não rende; as recompensas do Morpho ficam à parte; uma
  taxa quebrada da API (acima de 1000%) é desconhecida, e as somas avisam que são parciais. ✏️ ajusta os alertas: ligado/desligado (a faixa de uma posição de liquidez), o health factor
  (`/defi -hf`), as taxas e quem é avisado; ↻ lê agora; ＋ adiciona um cadastro (as mesmas conferências do comando).
- **Carteiras**, no topo, o **📊 Resumo** da moeda de cada rede (BTC, ETH, POL, SOL) e dos tokens com preço
  conhecido (ERC-20 e SPL): o total agora, o resultado de **mercado** em 24 h e no período (7 d, 30 d, 90 d, 1 a ou
  3 a, com ▲/▼), a máxima e a mínima, um gráfico do total (o mouse mostra a data, o valor e a variação desde o início)
  e uma tabela por moeda ou token (quantidade, preço, a variação dele em 24 h e no período, valor e fatia).
  - Os tokens têm preço **pelo contrato** na DefiLlama, nunca pelo símbolo (qualquer um cria um token chamado
    "USDC"). Um ERC-20 só conta quando o explorer também o lista e os dois preços batem em até 10%. Os recibos do Aave
    (aTokens e tokens de dívida) ficam listados à parte, com o valor na aba DeFi; os tokens sem preço conhecido (em
    geral airdrops de spam) são **suspeitos**: nunca entram num total e ficam ocultos, com **Ocultar tokens suspeitos**
    marcado por padrão (a cada vez que a página é aberta); desmarcado, aparecem com a etiqueta *suspeito*. Um token com preço
    também pode ser spam (airdrops de poeira): **Ocultar** na linha dele (resumo ou os tokens de uma carteira) **marca como spam** para toda carteira da rede
    dele (pelo contrato), fora de todo total, oculto com os suspeitos, os movimentos dele fora das entradas/saídas e sem
    aviso; **Mostrar** ali desmarca, na hora. O histórico de um token vem das transferências dele
    (EVM) ou dos saldos de token de cada transação (Solana); um cujo saldo muda sem transferência (um rebase, uma taxa
    na transferência) fica fora do histórico, com o motivo.
  - Os saldos vêm **da blockchain, exatos**: Bitcoin por cada transação (mempool.space), as redes EVM pelo histórico
    de saldo do Blockscout (transações internas e taxas também), a Solana pelo saldo depois de cada transação
    (`postBalances`). O RPC público da Solana limita por IP, então o histórico dela é lido um pouco a cada minuto em
    segundo plano (15 transações, 1 s entre cada; num HTTP 429 espera de 5 min a 1 h) e guardado (`crypto_balance_points`); até chegar à primeira transação, a carteira fica fora dos períodos que
    ainda não abrange. Os preços: o fechamento diário da Binance (POL antes de existir: MATIC); agora e há 24 h, as 24 h
    móveis da Binance.
  - **Mercado** é o que o preço fez com as moedas que você tinha, sem o que entrou e saiu (entradas − saídas, taxas
    incluídas, cada uma pelo preço do dia dela), mostrado embaixo; o % é o retorno pelo método Modified Dietz.
  - Uma carteira sem saldo ou preço conhecido no início do período fica **fora** do gráfico e da variação do
    período, com o motivo na tela; nada é chutado. Uma leitura lenta das redes mostra uma barra de progresso.
  - **Histórico capturado**: a parte do valor de agora que está no gráfico (de 0% a 100%) e quanto ficou fora.
    **Reler históricos** lê de novo o histórico de cada moeda e token, com o progresso na tela; as posições fora
    ficam numa lista fechada, por carteira e motivo, com o valor de agora de cada uma.
  Abaixo, as carteiras do [`/wallet`](commands/wallet.md), como num app de carteira: uma para cada endereço (um
  `0x` em todas as redes EVM dele é uma carteira), listadas ao lado com as redes, o nome, o endereço (⧉ copia) e o
  total. A escolhida no meio: o total, a variação de 24 h (a dos preços, sem o que entrou e saiu) e o gráfico dela;
  entrou / saiu em 30 dias, o último movimento, 🔔 o alerta e o ⋯ (✏️ editar, ↻ ler agora, 🔎 todas as redes EVM,
  🗑️ apagar de todas as redes). O nome, o alerta, o mínimo e o destino são do endereço: os mesmos em toda rede. O
  total soma os tokens e o líquido dos cadastros DeFi do endereço (o detalhe passando o mouse). Quatro abas:
  - **Tokens**: cada moeda e token de cada rede, com o ícone e o da rede no canto, o preço (e a variação de 24 h),
    a quantidade e o valor; por rede (**Todas as redes** por padrão) e por uma busca, na hora. Os recibos de DeFi
    numa linha que leva à aba DeFi; os suspeitos ocultos, contados, com um link para mostrá-los;
    **Não é spam** num suspeito o exibe sempre, em todas as carteiras (o valor conta quando uma leitura achar o preço),
    e **Ocultar** marca um token como spam. Os ícones: uma
    cópia guardada pelo servidor (a DefiLlama para as moedas e redes, o do explorer para um token EVM, o da Jupiter
    para um da Solana; nunca a rede local); um que não deu para pegar mostra a primeira letra.
  - **DeFi**: os cadastros do [`/defi`](commands/defi.md) com este endereço. Um card por protocolo no topo (clique
    para ir até ele), depois cada protocolo com o ícone, o link para o app, ↻ ler, 🔔 alerta, ✏️ editar e o valor:
    num empréstimo (Aave, Morpho), o health factor, o fornecido e o emprestado (token, quantidade, valor) e os
    juros; numa pool (Orca, Project X, Liquidswap), cada posição com o par, a faixa, as quantidades, as fees a
    coletar e o valor. Sem cadastro: ＋ adiciona um com o endereço preenchido. A aba DeFi do topo continua com tudo
    (preços, liquidação, taxas).
  - **Transações**: os movimentos de todas as redes dela (por período e direção, com os totais, a rede, o outro
    lado e cada transação).
  - **Aprovações**: quem pode gastar os tokens da carteira (um `approve` ERC-20 nas redes EVM, pelos eventos
    `Approval` do Blockscout e o valor de agora pelo RPC; um delegado de uma conta de token na Solana). **Por
    contrato** ou **Por token**, por rede e por busca: o contrato (o nome que o explorer dá), o token, o valor
    aprovado (**Ilimitado** em vermelho), o que está em risco (o que a carteira tem do token, até o aprovado, ao
    preço de agora) e a data. **Revogar** abre o [revoke.cash](https://revoke.cash) na carteira e na rede, onde
    você assina com a sua carteira (o bot só lê). Lidas a cada 6 horas, ou na hora pelo botão; uma ilimitada nova
    avisa para onde vão os alertas da carteira (a primeira leitura só registra). Base, Arbitrum e Polygon
    precisam da `wallets.blockscout.key`.

  ＋ adiciona uma (a rede **Automático**: um `0x` em toda rede EVM em que ele é usado, veja o
  [`/wallet`](commands/wallet.md)). O ⋯ ao lado de **Ler todas agora**: 🔎 todas as redes EVM em todos os
  endereços de uma vez (depois de um Sim).
- **📊 Relatório**, tudo junto:
  - o **patrimônio líquido**: as carteiras + os cadastros DeFi (o fornecido ou nas pools, com as fees a coletar) −
    as dívidas deles; a alavancagem (dívidas / patrimônio) e o menor health factor;
  - **por plataforma**: cada carteira e cada cadastro, com valor, dívida, fees, líquido e fatia;
  - **exposição por ativo**: o que se tem menos o que se deve, nas carteiras e na DeFi; uma moeda embrulhada conta
    como a moeda (WETH é ETH, cbBTC e WBTC são BTC, WHYPE é HYPE) e as stablecoins juntas como US$;
  - um **gráfico do patrimônio por plataforma**, empilhado: as carteiras (exatas pela blockchain) e cada protocolo
    DeFi por cima. Não existe histórico público das posições DeFi: o bot guarda o valor de cada cadastro na última
    leitura de cada dia (`defi_daily`), então o gráfico empilhado começa no dia em que todos têm um, nunca chutado;
    até haver dois desses dias, o gráfico é o das carteiras sozinhas, na escala delas;
  - um cadastro sem valor agora (não lido, com erro) fica fora dos totais, com o aviso. ↻ lê a DeFi agora;
  - **💸 juros dos empréstimos**: quanto rendem e custam por ano nas taxas de agora, o APY líquido, cada cadastro e as
    taxas de cada dia (guardadas com o valor do dia, `defi_daily`), com os juros do período estimados: cada dia
    guardado conta 1/365 dos juros por ano dele.

🙈 **Ocultar valores** (ligado por padrão, a cada vez que a página é aberta) esconde quantidades, saldos, valores e endereços com
`*`, como o `/defi -mask`, para compartilhar a tela; o HF, o LTV, os preços do oráculo e de liquidação, a
faixa e as taxas a coletar ficam.

### Alertas de preço

Os alertas do [`/stocks`](commands/stocks.md) e do [`/crypto`](commands/crypto.md): símbolo, regra (`BTC > 90000`), para
quem avisa e a mensagem. Um preço mantém os centavos (`6.20`). Adicionar ou editar passa pelo mesmo código do comando,
então as checagens são as mesmas: um símbolo que não existe, o preço que não dá para ler e a regra "já atendida" são
recusados com o mesmo texto. Uma edição mantém a data em que o alerta foi criado.
🧪 testa um: o preço agora, os degraus (os já cruzados à parte) e o aviso do próximo degrau como sairia; nada é
enviado.

- **Escadas**: uma regra com vários valores (`ETH < 3000, 2800, 2500`, veja
  [Escadas](commands/stocks.md#escadas-vários-valores)) mostra cada degrau (✅ os disparados), a coluna **progresso**
  (`1/3` com uma barra) e uma trilha com o preço da última verificação entre os degraus. Uma edição mantém o ✅ dos
  degraus que continuam na regra.
- **O formulário** mostra, enquanto você digita, os degraus com o preço de agora (os já cruzados aparecem riscados:
  ficam de fora) e o aviso do primeiro degrau com as [variáveis](commands/stocks.md#mensagem-no-aviso) preenchidas.
  **🪜 Gerar degraus** preenche a regra a partir de *de / até / a cada* (`3000`, `2500`, `250` → `3000, 2750, 2500`),
  e os botões `$COIN`, `$VALUE`... inserem uma variável na mensagem. **rearmar %** é o `-rearm`.
- **🧩 Agrupar parecidos** junta os alertas com o mesmo tipo, símbolo, direção, mensagem e destino em uma escada
  (fica o mais antigo, com todos os degraus e o ✅ de cada um). Mostra o que vai fazer e pergunta Sim/Não antes.
- Enquanto um formulário salva, ele escurece sob uma barra de progresso e nada pode ser clicado: um segundo clique
  não envia de novo. Vale para todos os formulários da página.

![Os alertas de preço: a regra, quem é avisado, a mensagem e o pausado riscado](assets/web/pt-BR/alerts.png)

![Editando um alerta: a regra, a mensagem e quem é avisado, com a busca de contatos aberta](assets/web/pt-BR/alerts-edit.png)

![O formulário para adicionar um alerta](assets/web/pt-BR/form-add.png)

## Atalhos

A lista do [`/alias`](commands/alias.md): o atalho, o comando, a descrição e as flags (🔇 silencioso e 🔒 só você),
cada uma um botão que inverte na própria lista (🔊 responde normalmente, 🔓 todos podem usar).
Adicionar e editar usam as mesmas checagens do `/alias`: um nome que é comando é recusado e, se uma edição for
recusada, o atalho antigo fica.

![Os atalhos](assets/web/pt-BR/aliases.png)

Os comandos aparecem **realçados**: o comando, as opções, textos, `/regex/`, `#tags`, `$VARS`, `|` e
`{/comando}`; um comando ou opção que não existe, ou uma aspa aberta, em vermelho.

**▶️ Testar** no formulário: enquanto você digita, cada estágio do comando é **checado** (✅ ok, ❌ não existe, as opções
estão erradas ou não lê um pipe, ⚠️ checado mas não roda aqui), e **▶️ Testar** roda como se você digitasse no seu
privado, mostrando **o que ele responderia** (o texto com as marcas do WhatsApp, uma imagem, um áudio para ouvir), com
**nada enviado**. Só roda o que não muda nada: o que o [`/cron`](commands/cron.md) pode rodar, ou um comando que lê um
pipe (`/tts`, `/translate`, `/qr`...), e nunca com uma opção que o `/cron` recusa (`-alert`, `-rm`...).

![Testando um atalho: os estágios checados e o que ele responderia](assets/web/pt-BR/aliases-test.png)

## Agenda

O que o [`/cron`](commands/cron.md) tem agendado: o tipo (mensagem ou lembrete), quando, a repetição, a conversa, o texto
e o estado ▶️ / ⏸️. No formulário (novo ou existente) a **conversa** se escolhe com o seletor de contatos: uma conversa,
várias (a primeira é a conversa e todas recebem) ou nenhuma (o seu próprio chat). E-mails não são aceitos aqui: uma
mensagem agendada vai para o WhatsApp.

![A agenda: uma mensagem ativa e uma pausada](assets/web/pt-BR/schedule.png)

![Editando uma mensagem agendada: o texto, a data, a repetição e a conversa](assets/web/pt-BR/schedule-edit.png)

**🧪 Testar agora** (em cada linha, e **🧪 Testar** no formulário, com o que está digitado e ainda não salvo) monta a
mensagem **como ela vai sair**: os `{/comandos}` rodam de verdade, como na hora agendada e como na primeira conversa
dela (um `/stats` é o do grupo), e a janela mostra para onde vai, quando, o texto com as marcas do WhatsApp, a mídia e
os comandos que falharam. **Nada é enviado** e a agenda não muda (o mesmo que `/cron -test <nº>`). Um texto que começa
com `/` (`/stocks USD`) sai como texto e não roda (o bot nunca executa o que ele mesmo envia): a janela avisa e mostra
as chaves que fariam rodar (`{/stocks USD}`). **↻ Rodar de novo** monta de novo.

![Testando uma mensagem agendada: o que sai, com o {/comando} rodado](assets/web/pt-BR/schedule-test.png)

## Estatísticas

Gráficos dos contadores do [`/stats`](commands/stats.md) para 7, 30, 90 ou 365 dias. Cartões com mensagens, mídia,
apagadas, edições, dias com conversa, a média por dia, o dia mais movimentado e a hora de pico, cada um com a **variação
em relação ao período anterior** (▲ / ▼); mensagens por dia (texto e mídia empilhados); apagadas e editadas por dia
(linhas); a divisão entre texto e mídia (rosca); mensagens por hora; um **mapa de calor dia da semana x hora** de quando
as conversas esquentam; e o ranking das conversas (clique para abrir uma) e das pessoas. Passe o mouse numa barra ou
célula para ver o número.

![As estatísticas dos últimos 30 dias](assets/web/pt-BR/stats.png)

## Show

O que o [`/show`](commands/show.md) guarda, num lugar só. No alto, os quatro avisos do `/show` no seu privado
(apagadas, editadas, reações, status): clique para ligar ou desligar (o mesmo que o `show.alert.*`). Depois uma aba
por tipo, com a contagem: **apagadas**, **editadas** (antes e depois), **reações** (a antiga → a nova), **status**
apagados e posts de **canais** apagados, os mais recentes primeiro, com busca no texto, na conversa e na pessoa.

Cada item tem a foto (clique: a ficha do contato e, nela, a foto grande), o nome (clique: só os itens daquela pessoa),
a conversa (clique: Mensagens abre naquela mensagem), quando aconteceu e o que foi recuperado (o texto e a mídia;
clique numa imagem para ver grande). O 🔇 silencia a pessoa (o mesmo que o [`/mute`](commands/mute.md), todos os
avisos, sem prazo) e o 🔊 tira o silêncio; o 🗑️ tira o item do cache. Para tirar vários de uma vez, clique nos itens
(Shift+clique marca um intervalo; **Todas**, acima da lista, marca todos) e depois no 🧹. Ao lado, quem mais apaga, edita e reage, com as contagens e o 🔇:
clique numa pessoa para ver só os dela (o box fica destacado; clique de novo para ver todos).

![Show: os avisos, as abas, os itens recuperados e quem mais apaga](assets/web/pt-BR/show.png)

## Mídias

Toda foto, vídeo, áudio (inclusive os de voz), figurinha e documento que o bot guardou, **os mais novos primeiro**, com
o tamanho de cada um. Os chips filtram por **tipo** (cada um com quantos há), os seguintes por **período** (7, 30, 90
dias ou sempre), e o painel à direita lista **as conversas que mais ocupam espaço**: um clique mostra só aquela.

Um clique abre o **visualizador**: a foto ou o vídeo (o áudio toca), a conversa, quem mandou, a data, o tamanho e a
legenda, com **←/→** (as setas do teclado também) para as próximas, **💬 Abrir na conversa** (na mensagem),
**⬇️ Baixar** e **🗑️ Apagar**. Apagar tira o arquivo do disco; a mensagem fica no histórico, com a mídia faltando. Na
grade, o 🗑️ no canto superior esquerdo de uma miniatura (ao passar o mouse; no celular, sempre) apaga aquela.
**☑️ Selecionar** (ou Shift/Ctrl+clique) escolhe várias; a barra então tem **Selecionar todos** (todo arquivo do filtro,
também os que ainda não carregaram), **Apagar todos** (o mesmo, de uma vez) e **Apagar N arquivos**, cada um com
Sim/Não. As mensagens apagadas têm moldura vermelha tracejada e um 🗑️ no canto superior direito. Um documento aparece como uma **folha com a extensão** (PDF vermelho, DOC azul, XLS
verde, PPT laranja, ZIP marrom...), e um arquivo que a limpeza tira em menos de um dia tem um ⏳. Um **vídeo mostra um
quadro dele**, com ▶ e a duração, e uma foto uma cópia pequena (360 px) em vez do arquivo inteiro: os dois são feitos
na primeira vez que aparecem (ffmpeg e sharp, dois de cada vez) e ficam em `cache/tmp/thumbs`. A busca encontra pelo
**nome**, pela **legenda** ou pela **conversa**; no visualizador, **Delete** libera o arquivo. Uma **figurinha com som** tem um 🔊: um clique toca (no histórico
e no Show também), e o áudio dela fica guardado ao lado quando ela chega (e sai junto).

![As mídias: por tipo, período e conversa, com o espaço de cada uma](assets/web/pt-BR/gallery.png)

**☰ Lista** mostra uma linha por arquivo: o nome, o **tamanho**, o **tipo** (MIME), a data, a conversa e **quando a
limpeza tira** (`cache.messageMediaRetentionDays`; uma mensagem apagada, `cache.revokedRetentionDays`; vermelho com
menos de um dia). Um clique no título de uma coluna ordena por ela (de novo: ao contrário), em todas as páginas, então
*Tamanho ▼* traz os maiores primeiro. O navegador lembra grade ou lista.

![As mídias em lista, as maiores primeiro](assets/web/pt-BR/gallery-list.png)

**🧬 Iguais** agrupa os arquivos de **mesmo conteúdo** (a mesma foto encaminhada para três conversas, o mesmo PDF em
dois grupos): só os de mesmo tamanho são lidos, e o SHA-1 decide. Cada grupo mostra as mensagens que têm o arquivo e
quanto unir libera. **🔗 Unir as cópias** transforma cada cópia num **hard link** da mais antiga: o espaço é liberado e
**toda mensagem continua com a mídia**; a limpeza ainda tira cada uma na sua data (apagar um link não leva os outros).
Uma cópia unida tem um 🔗, e o painel das conversas diz o que os arquivos ocupam de verdade no disco.

![Os arquivos iguais, com o espaço que unir libera](assets/web/pt-BR/gallery-same.png)

![O visualizador: ← → para as próximas, abrir na conversa, baixar ou apagar](assets/web/pt-BR/gallery-viewer.png)

### Sons

**🔊 Sons** é a biblioteca do [`/sound`](commands/sound.md): os sons das figurinhas com som (`/sticker -a <nome>`),
não mídias das conversas. O que muda aqui, o `/sound` e o `/sticker -a` veem na hora, e vice-versa. Cada som tem a
sua **onda** (um clique toca dali), a duração, o tamanho e a descrição, o comando que o usa (📋 copia) e:

- **✏️ Editar**: o nome, a descrição e o áudio. **Arraste na onda** para escolher o trecho (ou digite o início e o
  fim), e ajuste o **volume**, a **entrada/saída suave**, a **velocidade** e **de trás para frente**. **▶ Ouvir a
  prévia** toca aqui, antes de salvar. Uma edição nunca se acumula com outra: a primeira guarda o original, toda
  edição parte dele, e um som editado aqui tem ✂️ e **↩️ Restaurar o original**.
- **📤 Mandar para mim** (áudio de voz) e **🌟 Testar como figurinha** (uma figurinha com o nome e este som), os dois
  no seu privado.
- **⧉ Duplicar** (uma cópia com outro nome, para editar à parte), **⬇️ Baixar** e **🗑️ Remover**.

Um novo: **➕ Adicionar arquivo** (qualquer áudio ou vídeo; guarda até 30 s, cortado como você escolher na onda) ou
**🎙️ Gravar**, pelo microfone do navegador (precisa da página em HTTPS, ou `localhost`).

## Saúde

Como o bot está **agora**, atualizada a cada 10 segundos, com um veredito no topo (✅ tudo certo, ⚠️ vale uma olhada,
🚨 algo está errado) e o porquê:

- **WhatsApp**: conectado (desde quando), conectando, fora do ar ou reiniciando, a última queda e as tentativas falhas;
- **o processo**: no ar desde, memória (RSS e o heap do JS), o **atraso do event loop** (p99, média e máximo: acima de
  500 ms o bot demora a responder), a carga e a memória livre do servidor, e a versão;
- **as checagens periódicas** (`/cron`, `/monitor`, os alertas de preço, do `/notes` e do `/defi`): parada ou rodando,
  **travada** (vermelha, depois de 10 minutos), quantas rodadas e quanto durou a última;
- **o worker de regex** do `/watch` e das buscas: quantos esperam e quantos foram respondidos "sem match" (fila cheia
  ou fora do prazo);
- **os últimos 50 erros do log**, já mascarados como o log mostra (um clique abre o texto inteiro).

![Saúde: WhatsApp, o processo, as checagens, a fila de regex e os últimos erros](assets/web/pt-BR/health.png)

### Comandos

A aba **🧾 Comandos** é o registro de **todo comando que chegou ao bot**: quando, quem, onde (👥 um grupo ou 💬 um
privado), o comando com os parâmetros (segredos mascarados, como no log), **quanto tempo levou** e o que aconteceu:
**✅ rodou**, **❌ falhou** (respondeu um erro, ou deu exceção: o motivo aparece embaixo), **🚫 negado** (acima do nível
de quem digitou, fora dos comandos dele ou uma opção que ele não pode usar), **🙈 ignorado** (alguém fora do
`bot.users`), **❓ inválido** (uma opção desconhecida, um pipe quebrado), **🌊 flood**, **⛔ limite** (`/bot +limit`) e
**❔ ajuda** (`-h`).

Em cima, as **estatísticas do mesmo filtro**: os totais, os comandos **mais usados** (quantos rodaram, foram recusados
e falharam, o tempo médio e o mais lento), **quem mais usa**, **onde**, **por hora do dia**, **por dia** e **as
execuções mais lentas**. Os filtros: o período (hoje, 7, 30, 90 dias), a situação, o comando e uma busca no texto, na
conversa ou na pessoa; um clique num comando, numa pessoa ou numa conversa filtra por ele. **🗄️ Guardar por** define
quantos dias fica guardado (`commandLog.days`, 90; `0` guarda para sempre: a limpeza diária tira o mais antigo), e
**🧹 Limpar** apaga, depois da contagem e de um Sim/Não, o que a tela mostra, o que for mais antigo que alguns dias,
ou tudo.

### Parear pela web

Quando o WhatsApp perde a sessão e pede um QR Code, a web mostra ele, **qualquer que seja o outro lugar** (o terminal,
o e-mail): uma faixa **📲 O WhatsApp precisa ser pareado** no topo de todas as páginas leva à Saúde, onde o card do
WhatsApp vira o **QR Code**, com os passos no celular (*Configurações › Aparelhos conectados › Conectar um aparelho*),
o número e a hora dele. O WhatsApp troca o código a cada ~20 segundos: a página acompanha (confere a cada 3 s
enquanto espera) e, depois de lido, o card vira 🟢 Conectado. Os celulares com o aviso **📲 o WhatsApp precisa ser
pareado** ligado (Settings › 📲 Este aparelho) recebem uma notificação no primeiro código de cada espera, que abre a
Saúde.

O QR Code **conecta um aparelho à conta**: ele só vem atrás do login da web, como uma imagem que nunca fica em cache
(o código nunca vai no JSON da página), e cada um exibido vai para o log com o endereço que abriu
(`Web: the WhatsApp QR Code #2 was shown to 192.168.1.10`). O terminal e o e-mail dão o **endereço direto** dele,
`<web>/qr` (`QR Code #2: also on the web: https://zap.exemplo.com/qr`), que abre a Saúde passando pelo login. Para ter
ele **só na web**, use `QRCODE_WEB_ONLY="true"` (veja [onde o QR aparece](installation.md#autenticação-qr-code-no-terminal-ou-por-e-mail)).

![Pareando o WhatsApp pela Saúde: o QR Code e os passos no celular](assets/web/pt-BR/health-qr.png)

**🔌 Desconectar (logout)**, no card do WhatsApp enquanto ele está conectado, desvincula o bot da conta (o mesmo que
*Aparelhos conectados › Desconectar* no celular) e o QR Code novo aparece ali mesmo, para parear de novo: o mesmo
número ou outro. Ele pergunta **Sim / Não** antes; até o código ser lido, o bot não responde, nem manda a
agenda, os alertas ou o monitor. O log e o e-mail dizem quem pediu (`WhatsApp: logout asked by the web
(192.168.1.10)`).

Um logout feito **no celular** faz o mesmo: o bot reinicia sozinho e mostra um QR Code novo (no terminal, no e-mail e
aqui), com o e-mail **📲 WhatsApp desconectado: novo QR Code**. Só outra instância abrindo a mesma sessão
(`CONFLICT`) continua esperando por você, para as duas não ficarem tomando a sessão uma da outra.

## O app instalável e os avisos no aparelho

A página pode ser **instalada como app** (Chrome, Edge, Android: **⬇️ Instalar o app** em Settings → 📲 Este aparelho;
iPhone: Safari → Compartilhar → *Adicionar à Tela de Início*): ícone e janela próprios, e atalhos para o Monitor, as
Notas e as Mensagens. Instalada ou não, as notas que você abre **ficam disponíveis sem rede** (uma barra 📴 avisa quando
não há rede); as notas de uma **tag protegida nunca** ficam, nem destrancadas, e tudo que foi guardado é esquecido no
logout.

**📲 Este aparelho** também liga os **avisos do bot neste navegador**, mesmo com a página fechada: um contato monitorado
que ficou online, uma ocorrência do `/watch` (um clique abre a mensagem), um alerta de preço e um acesso à página.
Escolha quais; **Mandar um teste** confere. Cada navegador é uma inscrição; o serviço de push do navegador só
transporta, **cifrado de ponta a ponta** (o Web Push padrão, com as chaves do próprio bot, criadas na primeira vez). Um
navegador que sai é removido sozinho.

Os avisos e o service worker precisam da página em **https** (ou em `localhost`): com o
[Tailscale serve](#do-celular-pela-internet-tailscale) ou um proxy com certificado funciona direto; no `http://<ip>:3200`
puro o painel avisa.

## Settings

Todos os settings, em **abas** por assunto: ⚙️ Geral, 🧠 IA, 🎙️ Voz, 💰 Finanças, 🗄️ Dados, 🏖️ Ausência, 🤖 Fluxos, 🌐 Web, ✉️ E-mail,
🔌 Integrações, 👥 Usuários e permissões, 🐞 Debug e ✏️ Alterados (só o que difere do padrão). O filtro procura em
todas as abas e diz quantos acha em cada uma. Cada aba tem as suas **ferramentas**: testar uma chave e listar os
modelos, o crédito, ouvir qualquer voz do motor com sliders (e copiar a linha do `/tts` que faz o mesmo áudio),
gravar e transcrever, testar os RPCs, estimar a retenção, um backup agora, o `curl` pronto e a configuração do MCP,
uma nova chave da API, os 🍪 cookies dos sites para o `/get` (enviar, juntar, tirar um site: veja
[Conteúdo com login](commands/get.md#conteúdo-com-login)), testar o `debug.filter`. O ⚙️ ao lado do título de cada página abre a aba dela.

![A aba IA: as chaves, os modelos e os testes](assets/web/pt-BR/settings-ai.png)

![A aba Voz: ouvir uma voz com os sliders, gravar e transcrever, e os settings de voz](assets/web/pt-BR/settings-voice.png)

### O painel da web

A aba 🌐 **Web** tem 📲 **Este aparelho** ([o app e os avisos](#o-app-instalável-e-os-avisos-no-aparelho)),
🔑 **Acesso** ([a senha e o 2FA](#trocar-a-senha-e-ligar-o-2fa-pela-página)) e os settings `zapbot.web.*` em cartões:
**Acesso** (`enabled`, `host`, `port`, `url`, `trustProxy`), **Login e sessão** (`login`, `password`, `totp`,
`humanCheck`, `captcha`, `sessionHours`, `sessionTimeout`), **Tela** (`label`, `pageSize`, `refreshSeconds`) e **Avisos**
(`warnAccess`, `warnChangedPhone`, `alertsLogOnly`). Ao lado do título, o endereço para abrir a interface.

- um **interruptor** para os settings liga/desliga e uma caixa para números e texto: ela salva quando você sai da
  caixa, com um `✔ salvo` (ou o erro das mesmas checagens do `/set`);
- ↺ volta ao padrão de um setting que foi mudado;
- ⟳ marca o que só vale quando o bot reinicia (`enabled`, `host`, `port`);
- 🔒 marca o que só o `/set` no WhatsApp muda: o login, a senha (mostrada como `••••••••`) e o segredo do TOTP;
- 🔧 marca um setting que uma variável do `config/default.env` decide (`ZAPBOT_WEB_ENABLED`, `ZAPBOT_WEB_HOST`,
  `ZAPBOT_WEB_PORT`): ele mostra a variável e o valor dela, só para leitura, porque a variável vence o setting.

![O painel da web: interruptores, caixas, os cadeados e o 🔧 do setting decidido por uma variável](assets/web/pt-BR/settings.png)

### Os outros settings

Todo outro setting com o valor, o padrão e o que faz. ✏️ edita (a mesma validação do `/set`: um valor errado é recusado
com o mesmo texto) e ↺ volta ao padrão. Os secretos (chaves, senhas, hashes) aparecem escondidos, e o `bot.login` não
muda aqui.

![A tabela com os outros settings](assets/web/pt-BR/settings-table.png)

## Botões e ícones

| Ícone | Onde | O que faz |
|---|---|---|
| ＋ | o título de uma lista | Adiciona uma linha (abre um formulário) |
| ✏️ | cada linha | Edita, com as mesmas checagens do comando |
| 🗑️ | cada linha | Apaga (pergunta antes); nos Settings, ↺ volta ao padrão |
| 📜 | linhas do `/watch` e cards do Monitor | Abre o histórico da regra ou do contato |
| 🔔 / 🔕 | a coluna `alerta` e os cards do Monitor | Ligado / desligado; um clique alterna |
| 🔄 | os cards do Monitor | Checa o contato na próxima rodada do loop |
| ▶️ Testar | o formulário de atalho | Roda o comando e mostra o que ele responderia, sem enviar |
| 🧪 | a agenda | Monta a mensagem como vai sair, com os {/comandos} rodados, sem enviar |
| ☑️ | as Mídias | Escolhe vários arquivos (no celular, onde não há Shift) |
| 📅 | qualquer campo de data ou hora | Um clique abre o calendário e o relógio: o mês, hora e minuto (▲▼ ou a roda do mouse), :00/:15/:30/:45 e atalhos (agora, +1 h, hoje 18:00, amanhã 09:00, segunda 09:00); digitar continua funcionando |
| 📲 | o Monitor e os Settings | Liga e desliga os avisos neste aparelho |
| ▶️ / ⏸️ | a agenda | Ativo / pausado; um clique alterna |
| 🧹 | o cabeçalho de uma conversa | Limpa o histórico, mantendo as mensagens apagadas, editadas e com reação |
| 👤 | o seletor de contatos | Um contato ou um grupo; *Eu* é a sua própria conta |
| 🔒 | tags e settings | Tag protegida; setting que só o `/set` muda |
| 🔧 | o painel da web | Um setting que uma variável de ambiente decide |
| ⟳ | o painel da web | Só vale quando o bot reinicia |

## Segurança

- **Só com a senha**: toda requisição, menos a página e o login, precisa da sessão. A sessão é um token aleatório num
  cookie `HttpOnly` + `SameSite=Strict`, guardado na memória, e dura `zapbot.web.sessionHours`.
- **"Não sou um robô"** no login (`zapbot.web.humanCheck`, ligado): antes de cada tentativa o navegador resolve uma
  pequena prova de trabalho (cerca de um segundo), então um script não testa senhas em massa. Nada externo, sem
  serviço de captcha.
- **Captcha de imagem** (`zapbot.web.captcha`, desligado): o login pede também as 5 letras de uma imagem distorcida,
  feita pelo próprio bot (offline). O 🔄 gera outra, e cada tentativa errada traz uma imagem nova.
- **5 senhas erradas bloqueiam o endereço por 15 minutos**, e toda falha e todo login ficam no log com o nome de login
  que foi tentado (nunca a senha).
- **Você é avisado no WhatsApp**: uma senha errada (do login ou de uma tag protegida) manda `⚠️ ZapBot-Web: senha errada
  vinda de <endereço> (tentativa 2 de 5)` para o chat com você mesmo, e o bloqueio manda `🚫 ZapBot-Web: ... está
  bloqueado por 15 minutos`. Uma rajada do mesmo endereço em 15 segundos vira um aviso só. A senha digitada nunca vai
  no aviso.
- **O login também avisa**: cada login que dá certo manda `🔓 ZapBot-Web: login de <login> a partir de <endereço>`, com
  o nome do navegador. Se não foi você, troque a senha (as outras sessões são encerradas).
- **Os admins também recebem esses avisos**, cada um no seu idioma (`bot.admins.notify`, a categoria `web`); cada um
  desliga os seus com o `/bot -notify`. O link de configuração nunca vai para eles. Veja
  [O que os admins também recebem](commands/bot.md#o-que-os-admins-também-recebem).
- **Abrir a página também avisa**: quando alguém que não está logado abre o endereço da interface, você recebe
  `⚠️ ZapBot-Web: alguém abriu a página de login a partir de <endereço>` com os primeiros 100 caracteres do nome do
  navegador. Os limites contra enxurrada: **um aviso por endereço a cada 10 minutos** (as outras visitas são contadas e
  ditas no próximo) e **no máximo 5 avisos em 10 minutos** de qualquer endereço (o resto só é contado). Só a página
  conta, não os arquivos nem a API, e um navegador já logado não avisa. Desligue com `zapbot.web.warnAccess off`.
- **As mudanças são só as que você vê**: a página muda atalhos, alertas, regras do `/watch`, contatos monitorados, a
  agenda, notas e settings, e libera arquivos de mídia, sempre pelo mesmo código dos comandos, e **nunca** o login, a senha e o segredo do TOTP
  (só o `/set` no WhatsApp). Ela não manda mensagens para outras pessoas. Toda mudança fica no log, sem os valores. Os
  POSTs só aceitam JSON.
- **Página isolada**: sem script inline (CSP estrita), `nosniff`, sem enquadramento, e a mídia é servida com uma CSP
  `sandbox`: um HTML guardado nunca roda, ele baixa. A mídia só vem da pasta do cache (um caminho fora dela nunca é
  servido).
- **Segundo fator (opcional)**: com o `zapbot.web.totp` preenchido, o login pede também o código de 6 dígitos de um app
  autenticador. O `/set zapbot.web.totp new` cria o segredo e mostra o QR code no seu privado, e o 2FA só liga quando você digita o código do app (veja
  [Login em duas etapas (2FA)](#login-em-duas-etapas-2fa)). Um código errado conta como senha errada.
- **Atrás de um proxy**, ligue `zapbot.web.trustProxy` e configure `ZAPBOT_WEB_TRUSTED_PROXIES`
  com os IPs dos proxies que se conectam diretamente ao ZapBot, separados por vírgula. No Docker,
  use os endereços vistos de dentro do contêiner. Configure o proxy para substituir
  `X-Forwarded-For` ou acrescentar o IP do cliente ao final, e para sobrescrever
  `X-Forwarded-Proto`. O ZapBot usa o último endereço para contar as tentativas de login e
  adiciona `Secure` ao cookie quando o proxy informa `https`.
- **HTTPS no Docker (ligado por padrão)**: a imagem roda um nginx em `0.0.0.0:3200` com TLS, e o Node só escuta em
  `127.0.0.1:3000`, fora do alcance de quem está fora. O primeiro início cria um certificado autoassinado (com o
  host do `ZAPBOT_WEB_URL`) em `cache/nginx/certs/`: o navegador avisa uma vez. Para um válido, coloque o seu
  `zapbot.crt` e o `zapbot.key` lá e reinicie. `http://` digitado na porta vai para `https://`. Os logs ficam em
  `cache/nginx/logs/` (`info.log`, `error.log`, `access.log`), com rotação de hora em hora pelo cron (com um dia ou
  mais de 10 MB, 7 guardados). O bot já confia no nginx (o endereço do cliente e o cookie `Secure`).
  `ZAPBOT_WEB_TLS=false` volta ao HTTP puro em `0.0.0.0:3200` (atrás do seu próprio proxy ou do Tailscale).
- **Os avisos push** são cifrados para cada navegador (RFC 8291) e assinados com as chaves do bot (VAPID): o serviço de
  push do navegador não consegue ler. **Sem rede**, só as notas que o servidor marca como seguras ficam no navegador
  (nunca uma tag protegida) e o logout esquece.
- **Os testes não rodam nada que muda alguma coisa**: o ▶️ de um atalho só roda o que o `/cron` poderia (sem `-alert`,
  `-rm`...) e as respostas são guardadas, nunca enviadas; o teste de uma regra do `/watch` só lê as últimas mensagens.
- **Notas protegidas** abrem na página só com a senha da tag, na memória, e o que é decifrado nunca é escrito no cache.
  **O que o bot envia nos chats com uma nota decifrada nunca é guardado** no banco (o `notes.lockPrivateOnly` diz onde
  as notas abrem no WhatsApp).

## Referência dos settings

| Setting | Padrão | O que faz |
|---|---|---|
| `zapbot.web.alertsLogOnly` | `off` | Os avisos da web só no log: nada no privado, no e-mail nem no push |
| `zapbot.web.enabled` | `off` | Liga a interface (vale depois de reiniciar) |
| `zapbot.web.login` | *(vazio)* | O nome de login que você escolhe (3 a 40 caracteres). Vazio: ela não sobe |
| `zapbot.web.password` | *(vazio)* | A senha; o bot guarda o hash dela. Vazia: ela não sobe |
| `zapbot.web.host` | `127.0.0.1` | Endereço em que ela escuta |
| `zapbot.web.port` | `3200` | Porta |
| `zapbot.web.url` | *(vazio)* | O endereço pelo qual você a abre, mostrado na mensagem de inicialização |
| `zapbot.web.sessionHours` | `12` | Quanto tempo um login dura |
| `zapbot.web.pageSize` | `100` | Mensagens carregadas por vez |
| `zapbot.web.refreshSeconds` | `15` | De quanto em quanto tempo busca mensagens novas (`0`: nunca) |
| `zapbot.web.sessionTimeout` | `30` | Minutos de inatividade antes de sair (`0` desliga) |
| `zapbot.web.totp` | *(vazio)* | Segredo em base32 do código de 6 dígitos pedido além da senha |
| `zapbot.web.trustProxy` | `off` | Lê cabeçalhos dos proxies listados em `ZAPBOT_WEB_TRUSTED_PROXIES` |
| `zapbot.web.warnAccess` | `on` | Avisa (⚠️) quando alguém abre a página de login sem estar logado (limites acima) |
| `zapbot.web.warnChangedPhone` | `on` | Mostra, dentro das conversas, os avisos de que o código de segurança de alguém mudou |

## Docker e variáveis de ambiente

No Docker a imagem já expõe a porta `3200` e escuta em todas as interfaces dentro do container
(`ZAPBOT_WEB_HOST=0.0.0.0`); o `docker/docker-compose.yml` a publica só no `127.0.0.1` do **host**
(`127.0.0.1:3200:3200`). Para alcançá-la de outra máquina, use um túnel SSH (`ssh -L 3200:127.0.0.1:3200 host`), um
proxy reverso com HTTPS na frente ou, sabendo do risco, `ZAPBOT_WEB_BIND=0.0.0.0` no `config/default.env`. Sem isso, `http://<ip-do-servidor>:3200` não responde: a porta está só no `127.0.0.1` do próprio servidor.

| Variável | Onde | O que faz |
|---|---|---|
| `ZAPBOT_WEB_ALERTS_LOG_ONLY` | `config/default.env` | `true`: os avisos da web só no log (nada no privado, no e-mail nem no push), por cima do `zapbot.web.alertsLogOnly` |
| `ZAPBOT_WEB_ENABLED` | `config/default.env` | `true` / `false`: liga ou desliga a interface, por cima do `zapbot.web.enabled` |
| `ZAPBOT_WEB_URL` | `config/default.env` ou `config/default.env` | O endereço mostrado na mensagem de inicialização (o setting `zapbot.web.url` vence) |
| `ZAPBOT_WEB_HOST` | `config/default.env` | O endereço em que escuta, por cima do `zapbot.web.host` (a imagem define `0.0.0.0`) |
| `ZAPBOT_WEB_PORT` | `config/default.env` | A porta, por cima do `zapbot.web.port`; no Compose a porta publicada acompanha |
| `ZAPBOT_WEB_BIND` | `config/default.env` | Só no Compose: onde o host publica a porta (`127.0.0.1` por padrão) |

Depois de mudar uma delas, rode o deploy de novo: as variáveis são lidas quando o bot inicia.

## Do celular, pela internet (Tailscale)

Você tá na rua, no 4G, e bateu aquela vontade de ver quem apagou mensagem no grupo da família 👀.
Só que o ZapBot tá lá no Docker do servidor de casa, e o web dele só escuta no `127.0.0.1` (de
propósito: ninguém de fora chega nele). E abrir porta no roteador pra internet inteira? Nem pensar.

A saída bacana é o [Tailscale](https://tailscale.com/download): uma VPN que liga os seus aparelhos como se estivessem todos
na mesma rede de casa. É grátis pra uso pessoal, não precisa abrir porta nenhuma, funciona até com
CGNAT da operadora e só os aparelhos logados na **sua** conta enxergam o bot. Em uns 10 minutos tá
pronto:

1. **Instale no servidor** (onde roda o Docker ou o `npm start`). Roda em tudo:
   - 🐧 **Linux:** `curl -fsSL https://tailscale.com/install.sh | sh` e `sudo tailscale up` (ele
     te dá um link pra logar).
   - 🍎 **macOS:** `brew install --cask tailscale-app` (ou pela App Store) e loga pelo ícone da
     barra de menu.
   - 🪟 **Windows:** `winget install Tailscale.Tailscale` (ou o instalador de
     [tailscale.com/download](https://tailscale.com/download)) e loga pelo ícone perto do relógio.
2. **Publique o web só pra VPN, já com HTTPS:**

   ```bash
   sudo tailscale serve --bg 3200    # no Windows, sem sudo, num terminal de administrador
   tailscale serve status            # mostra o endereço: https://<máquina>.<sua-rede>.ts.net
   ```

   O `serve` repassa pro `127.0.0.1:3200` do próprio servidor, então nada de mexer no
   `ZAPBOT_WEB_BIND` nem no compose. Na primeira vez ele pede pra ligar o HTTPS na conta: abre o
   link e confirma. No macOS, se o comando `tailscale` não existir, instale o CLI pelas
   configurações do app.
3. **Instale no celular:** app Tailscale no [iPhone](https://tailscale.com/docs/install/ios) ou no [Android](https://tailscale.com/docs/install/android), loga com a
   mesma conta e liga a VPN. Se preferir ver alguém fazendo, o vídeo oficial
   [How to get started with Tailscale](https://www.youtube.com/watch?v=sPdvyR7bLqI) (em inglês, uns 10 minutos) mostra tudo.
4. **Abra** o `https://...ts.net` no navegador do celular e entre com o login do web. Pra mensagem
   de início já mostrar esse endereço: `/set zapbot.web.url https://<máquina>.<sua-rede>.ts.net`.

Pronto: o bot no bolso, sem expor nada. Uns cuidados:

- **Não use o `tailscale funnel`**: ele abre o web pra internet inteira, justamente o que a gente
  quer evitar.
- O login, a senha e o 2FA do web continuam valendo: o Tailscale só decide quem chega na porta.
- Pelo `serve`, todo acesso chega do endereço do próprio servidor, e é ele que aparece nos avisos e
  no bloqueio de 5 senhas erradas (veja *Atrás de um proxy* em [Segurança](#segurança)).
- Cansou? `sudo tailscale serve --https=443 off` (ou `tailscale serve reset`) desliga.

### Cada instância na sua porta, com certificado de verdade

Em vez do `tailscale serve`, o nginx do próprio bot pode atender `https://<máquina>.<sua-tailnet>.ts.net:<porta>` com
o certificado do Tailscale (Let's Encrypt: sem aviso em nenhum aparelho da tailnet). Ligue o **MagicDNS** e os
**HTTPS certificates** no painel do Tailscale (página DNS) e, uma vez, no host:

```bash
sudo install -m 755 scripts/tailscale-cert.sh /usr/local/sbin/zapbot-tailscale-cert.sh
sudo /usr/local/sbin/zapbot-tailscale-cert.sh
echo '17 5 * * 1 root /usr/local/sbin/zapbot-tailscale-cert.sh >> /var/log/zapbot-tailscale-cert.log 2>&1' \
  | sudo tee /etc/cron.d/zapbot-tailscale-cert
```

O certificado vai para `/var/lib/zapbot-tailscale-cert`, que toda instância monta: uma nova já tem desde o primeiro
boot. A execução semanal só pede um novo perto do fim dos 90 dias, e recarrega o nginx de cada instância.

## Dúvidas e problemas

| O problema | O que conferir |
|---|---|
| A página não abre | O `zapbot.web.enabled`, o login e a senha precisam estar definidos (`/set`) e o bot reiniciado. O log diz o que falta |
| Abre no servidor, mas não de outra máquina | Por padrão ela só escuta em `127.0.0.1`; veja o Docker acima (`ZAPBOT_WEB_BIND`, um túnel ou um proxy); do celular, [Tailscale](#do-celular-pela-internet-tailscale) |
| `ZAPBOT_WEB_ENABLED=true` não fez nada | A variável precisa chegar ao container (o compose lê o `config/default.env`) e o bot precisa ser reimplantado; a página de Settings mostra 🔧 quando ela está sendo usada |
| *Bloqueado por 15 minutos* | 5 senhas erradas daquele endereço. Espere, ou reinicie o bot (os bloqueios ficam na memória) |
| O histórico de uma conversa é curto | Só aparece o que está no banco; veja os settings de retenção no [`/cache`](commands/cache.md) |
| Um contato não aparece na lista de conversas | Conversas só com avisos do WhatsApp (um código de segurança que mudou) não são listadas |
| Os números do Início são menores que os avisos que eu vejo | Os contadores contam mensagens de verdade; os avisos do sistema não contam |
| O seletor não acha o contato | Ele busca na agenda e nos grupos do WhatsApp conectado; digite pelo menos 2 letras ou um número completo |

# `/group` · admin

## Namespace de grupos

Use `/g <ação>`, `/g.<ação>` ou `/group <ação>`. Para descobrir as ações disponíveis,
envie `/g -h`. Para a ajuda de uma ação, use `/g members -h`. Um prefixo único com pelo menos
dois caracteres funciona nas duas grafias. Se houver mais de uma opção, o bot lista as
correspondências que você tem permissão de usar.

```text
/g members
/g.members
/g.mem
/g invite -revoke
/g.warn spam
```

- Configuração do grupo atual: `info`, `name`, `desc`, `photo`, `remove-photo`, `admins`, `send`,
  `edit` e `add`. Exemplo: `/g send admins -for 30m`.
- Participantes e moderação: `members`, `invite`, `promote`, `demote`, `warn`, `antilink`,
  `antibadword`, `antitag`, `welcome`, `goodbye` e `mention-all`.
- Participação da conta: `join`, `leave` e `list`.

Cada ação mantém as permissões do comando correspondente. Para delegar uma ação, use o
nome completo, por exemplo `/bot +u +cmd /g.members`. Responder a uma mensagem continua
selecionando o autor nas ações que aceitam reply, como `/g.warn spam`. A sintaxe com opções
de `/group` e os comandos avulsos continuam disponíveis.

Role `admin`: só você e os admins extras. Você ou um admin libera a uma pessoa ou grupo com
`/bot +u +cmd /group` ([Delegando](index.md#delegando-um-comando-admin)).

Num grupo, ou no seu privado com o grupo primeiro (`/group /Família/ ...`, como em a seção abaixo). **Mostra e
muda o grupo** onde você digitou: nome, descrição, foto e quem pode mandar mensagem, editar as informações e
adicionar pessoas. Para mudar qualquer coisa, **a sua conta precisa ser admin do grupo**. O link de convite
está no [`/invite`](invite.md).

| Opção | Valor | Descrição |
|---|---|---|
| `-info`, `-i` | | As informações do grupo (o mesmo que `/group` sem nada) |
| `-admins`, `-a` | | Lista os admins (👑 criador, ⭐ admin) |
| `-name` | `<texto>` | Muda o nome do grupo. Vai até o fim do comando (pode ter espaços) |
| `-desc` | `[texto]` | Muda a descrição. Sem texto, apaga |
| `-pic` | `[url]` | Define a foto do grupo com a imagem que você respondeu, a enviada com `/group -pic` na legenda, ou a URL de uma imagem (jpg, png ou webp, até 5 MB) |
| `-rmpic`, `-rp` | | Tira a foto do grupo |
| `-send` | `<admins\|all>` | Quem pode mandar mensagem: `admins` fecha o grupo para os outros |
| `-edit` | `<admins\|all>` | Quem pode mudar o nome, a descrição e a foto |
| `-add` | `<admins\|all\|pessoas...>` | admins ou all: quem pode adicionar pessoas ao grupo. Outra coisa: as pessoas a adicionar; quem não permite recebe o convite |
| `-kick` | `<pessoas...>` | Remove pessoas do grupo (respondendo: quem escreveu); o criador e o bot ficam |
| `-for` | `<tempo>` | Com `-send admins`: fecha só por esse tempo (`30m`, `2h`, `1d`, `1h30m`) |

```text
/group
/group -admins
/group -name Amigos da L200
/group -desc Regras: sem brigas, sem spam
/group -desc                              → apaga a descrição
(respondendo uma foto)  /group -pic
/group -rmpic
/group -send admins                       → só admins falam
/group -send admins -for 30m              → fecha e reabre sozinho em 30 minutos
/group -send all                          → todos voltam a falar
/group -edit admins -add admins           → vários de uma vez
```

## Pelo privado

Toda ação de grupo também funciona no seu privado com o bot: o grupo vem primeiro, como `/Nome/`, `"Nome"`, o id
(`...@g.us`) ou `#N` do `/g.list`. As permissões são as daquele grupo: quem não é admin do bot precisa ser membro
dele.

```text
/g.list                                    → os seus grupos, numerados (👑: o bot é admin ali)
/g.list admin                              → só os grupos em que o bot é admin
/g.promote /Família/ $ME                   → você, admin da Família ($ME, @ME, eu: quem digitou)
/g.add #2 +5521999990000 /Maria Silva/     → adiciona pessoas (um 403 manda o convite para elas)
/g.kick #2 /Carlos Lima/                   → remove (nunca o criador nem o bot)
/g.photo #2 https://exemplo.com/logo.png   → a foto de um link (jpg, png ou webp, até 5 MB)
/g.welcome #2 -t                           → as boas-vindas como o grupo receberia, com você no {name}
/leave #3                                  → sai do grupo 3 da lista
```

Dentro de um grupo o `#N` não é preciso (e é recusado): `/g.desc Regras novas`. O `/join` e o `/leave` não levam
grupo na frente (o `/leave #N` é dele mesmo). Os números do `/g.list` ficam por pessoa, então dois admins não se
misturam.

## As informações

```text
/group
👥 Amigos da L200
👤 24 membros · ⭐ 3 admins
👑 Criador: +5521999999999 - Jorge Pereira
📅 Criado em 15/03/2024 10:30

📝 Regras: sem brigas, sem spam

💬 Enviar mensagens: todos
✏️ Editar as informações do grupo: só admins
➕ Adicionar pessoas: só admins
🤖 Sua conta é admin
```

## Fechar por um tempo

O `/group -send admins -for 30m` fecha o grupo (só admin fala) e **reabre sozinho**, avisando
`🔓 O grupo está aberto de novo`. O horário fica salvo no banco, então vale mesmo se o bot reiniciar no
meio: na próxima checagem (a cada 30 segundos) ele reabre o que estiver vencido. Um `/group -send all`
antes disso cancela o agendamento.

```text
/group -send admins -for 1h
🔒 Só admins podem mandar mensagem. Reabre sozinho em 17/11 16:30.
```

## Observações

- O `-name` e o `-desc` levam o resto do comando como texto, então use um de cada vez.
- Se o WhatsApp recusar uma mudança, a resposta diz qual (`❌ O WhatsApp recusou o -name (a sua conta é
  admin?)`) e as outras continuam.
- Ver as informações ou os admins (`-info`, `-admins`) não exige que a sua conta seja admin.
- Mensagens temporárias (24 h, 7 d) ficaram de fora: o `whatsapp-web.js` não tem chamada para elas.

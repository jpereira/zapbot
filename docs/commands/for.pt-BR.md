# `/for` · admin

Roda **um comando para cada pessoa de uma lista**, uma depois da outra: cada comando responde como se você tivesse
digitado. Com `-status`, antes mostra o que vai rodar e, no fim, um resumo (✅/❌ por pessoa).
Num grupo, `$MEMBERS` é todo mundo; uma lista de @menções, `/nomes/` e +números funciona em qualquer lugar.

```text
/for [-status|-s] [-dry|-d] [-stop] $u in <pessoas>; do <comando com $u>; done
/for [-status|-s] [-dry|-d] [-stop] <pessoas> do <comando com $u>
/for [-status|-s] [-dry|-d] [-stop] <comando com $u>     (num grupo: todos dele)
```

| Opção | Valor | Descrição |
|---|---|---|
| `-status`, `-s` | | Mostra o que vai rodar (um comando por pessoa) e, no fim, o ✅/❌ de cada pessoa |
| `-dry`, `-d` | | Só mostra os comandos, um por pessoa, sem rodar |
| `-stop` | | Para na primeira pessoa cujo comando falhar (por padrão segue com as outras) |

```text
/for /profile $u                                       → sem lista: $u é todo mundo do grupo
/for /profile $a                                       → sem lista: $a é só os admins
/for @ana /Beto Silva/ +5521922222222 do /whois $u     → uma lista: $u é cada pessoa dela
/for $p in $USERS; do /profile $p; done                → estilo bash: a variável tem nome
/for -dry $ADMINS do /demote $u                        → mostra o que faria, não roda nada
/for $A do /whois $u                                   → $A é o $ADMINS ($M, $MEN e $R também)
/for /me Olá $u                                        → no grupo, mencionando cada um (o link azul)
/for /me Olá $u.name ($u.num)                          → o nome e o número, como texto
/for $MENTIONED do /profile $u | /sticker -tts oi      → cada rodada pode ser um pipe
```

Como no bash, a quebra de linha vale como `;`, então dá para escrever em várias linhas (o `;` antes do `done` é
opcional):

```text
/for $t in $USERS; do
  /me Olá $t
done
```

**Vários comandos para cada pessoa**, em ordem: um por linha, ou separados por `;` na mesma linha. Um `;` dentro de
um texto (`/me Olá; tudo bem?`) continua texto. Todos os comandos são conferidos antes de qualquer coisa rodar.

```text
/for $t in $USERS; do
  /profile $t
  /me Olá $t, bem-vindo!
done

/for $A do /profile $u; /me Olá $u
```

## As pessoas

| Na lista | Quem |
|---|---|
| `$USERS`, `$U`, `$MEMBERS`, `$M` | Todo mundo do grupo, **sem o bot e você** (`$MEMBERS[*]` também vale) |
| `$ADMINS`, `$A` | Os admins do grupo, sem o bot e você |
| `$MENTIONED`, `$MEN` | Os @ marcados na própria mensagem |
| `$REPLY`, `$R` | As pessoas da mensagem respondida: quem escreveu, os @ e os +números do texto |
| `@menção`, `/nome/`, `+número` | Como nos outros comandos; um `/nome/` que bate com vários contatos pergunta qual |

Cada pessoa vem uma vez, na ordem da lista. `$MEMBERS` e `$ADMINS` só existem num grupo.

**Sem lista** (`/for /profile $u`: direto um comando, sem `do`), num grupo, **a variável diz quem**:
`$u` (ou `$user`) é todo mundo dele, `$a` (ou `$admin`) só os admins. No privado não há lista implícita; `/for -dry /profile $u` mostra quem entraria.

## No comando

| No comando | Vira |
|---|---|
| `$u` | A **@menção** da pessoa: numa mensagem (`/me Olá $u`) é o link azul que o WhatsApp faz, e um comando que recebe uma pessoa (`/profile $u`) acha ela por ele |
| `$u.name` | O **nome**, como texto |
| `$u.num` | O **+número**, como texto |

- `$user`, `$a` e `$admin` valem como o `$u` (sem lista, `$a` e `$admin` também escolhem só os admins), e o
  `${u}` também. A forma bash escolhe o nome da variável: `/for $p in ...; do /whois $p; done`.
- Um comando sem a variável é recusado: todas as rodadas seriam iguais.
- Cada rodada pode ser um **pipe** (`/profile $u | /sticker -tts oi`) e roda como um bloco do
  [`/batch`](batch.md): um atalho funciona, e o que o comando manda além de texto (uma foto, uma figurinha) vai
  para a conversa.

## Segurança

- Os admins e o dono usam, e **pode ser liberado para um usuário** com `/bot +cmd /for`. Cada rodada (e cada
  etapa de um pipe) é conferida como um comando digitado: um usuário só roda os comandos que pode usar, e um
  comando só do dono continua seu. A conferência é **uma vez, antes de qualquer rodada**: se faltar um comando (ou uma etapa
  do pipe), um aviso só (`🔒 Sem permissão para /x. O /for não rodou para ninguém.`) e nada roda, nem para a
  primeira pessoa. O `-dry` avisa também.
- **Roda sem perguntar.** Para ver quem entra antes, `-dry`; para ver o plano e o resultado, `-status`.
- No máximo `for.maxPeople` pessoas (padrão 50), com `for.pauseSeconds` entre as rodadas (padrão 2 s), para não
  inundar o WhatsApp. Veja os [settings](../settings.md).
- Um `/for` ou `/batch` dentro de outro é recusado.

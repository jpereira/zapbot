# `/for` · admin

Roda **um comando para cada pessoa de uma lista**, uma depois da outra: cada comando responde como se você tivesse
digitado. Com `-status`, antes mostra o que vai rodar e, no fim, um resumo (✅/❌ por pessoa).
Num grupo, `$MEMBERS` é todo mundo; uma lista de @menções, `/nomes/` e +números funciona em qualquer lugar.

```text
/for [-status|-s] [-dry|-d] [-stop] $u in <pessoas> [-skip <pessoas>]; do <comando com $u>; done
/for [-status|-s] [-dry|-d] [-stop] <pessoas> do <comando com $u>
/for [-status|-s] [-dry|-d] [-stop] <comando com $u>     (num grupo: todos dele)
```

| Opção | Valor | Descrição |
|---|---|---|
| `-status`, `-s` | | Mostra o que vai rodar (um comando por pessoa) e, no fim, o ✅/❌ de cada pessoa |
| `-dry`, `-d` | | Só mostra os comandos, um por pessoa, sem rodar |
| `-stop` | | Para na primeira pessoa cujo comando falhar (por padrão segue com as outras) |
| `-skip` | pessoas | No fim da lista: quem fica de fora (`$ADMINS`, `@menção`, `+número`, `"Nome"`, `/regex/`) |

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

## Condições: `if`, `else` e `-skip`, como no bash

O corpo do `/for` funciona **como no bash**: `if $u <operador> <o quê>; then … else … fi`. O `else` é opcional; sem
ele, quem não cai no `if` não recebe nada (e nem entra na rodada).

| Operador | Exemplo | Quem entra |
|---|---|---|
| `=~` | `if $u =~ carlos\|maria; then` | o **nome** bate com a regex (sem diferenciar maiúscula nem acento) |
| `!~` | `if $u !~ ^jo; then` | o nome **não** bate com a regex |
| `==` | `if $u == @ana "Beto" +5521…; then` | a pessoa é **uma dessas** |
| `!=` | `if $u != $ADMINS; then` | a pessoa **não é nenhuma** dessas |

- No `=~`/`!~`, a regex vai como no bash, sem barras (`=~ ^jo`); com `/barras/` também vale. `~=` é aceito como `=~`.
- No `==`/`!=`, a lista aceita `$ADMINS` (e as outras listas), `@menção`, `+número`, `"Nome"` (o nome exato) e
  `/regex/` no nome. Diferente da lista do `/for`, aqui a `/regex/` não pergunta "qual?": pega todos que baterem.
- **`-skip <pessoas>`** no fim da lista tira gente sem precisar de `if` (mesmos itens do `==`).

Os exemplos estão em várias linhas para ler melhor. **Tudo também funciona numa linha só**, separando com `;` como no
bash: `/for $u in $USERS; do if $u =~ ana; then /me oi $u; else /me tchau $u; fi; done`.

**Todo mundo menos Carlos e Maria:**

```text
/for $cu in $USERS; do
  if $cu =~ carlos|maria; then
    /me Menos carlos e maria
  else
    /me fodase $cu
  fi
done
```

**Bom dia só para a família, pelo nome:**

```text
/for $p in $USERS; do
  if $p =~ ^(mãe|pai|vó|tia) ; then
    /me Bom dia, $p.name ❤️
  fi
done
```

**Vaquinha: quem pagou ganha ✅, o resto é cobrado com figurinha falada:**

```text
/for $p in $USERS; do
  if $p == @beto "Ana" +5521977776666; then
    /me $p já pagou ✅
  else
    /sticker -tts -gpt -v onyx $p.name, cadê os 20 reais?
  fi
done
```

**Aniversário: parabéns para um, aviso para o resto:**

```text
/for $p in $USERS; do
  if $p == +5521999998888; then
    /me Feliz aniversário, $p! 🎂
    /sticker -tts parabéns pra você
  else
    /me $p, dá parabéns pro aniversariante
  fi
done
```

**Só os membros comuns (não admins) levam o puxão de orelha:**

```text
/for $p in $USERS; do
  if $p != $ADMINS; then
    /me $p, só admin pode mudar o nome do grupo 😤
  fi
done
```

**Quem não é o autor da mensagem respondida é chamado para ler:**

```text
/for $p in $USERS; do
  if $p != $REPLY; then
    /me $p, leia a mensagem acima 👆
  fi
done
```

**Dois `if` seguidos (um `if` dentro de outro não vale):**

```text
/for $p in $USERS; do
  /me Chamada: $p
  if $p == $ADMINS; then
    /me 🫡 admin presente
  fi
  if $p =~ silva$; then
    /me 👨‍👩‍👧 mais um Silva
  fi
done
```

**`-skip`: todo mundo menos alguns, sem `if`:**

```text
/for $p in $USERS -skip /carlos|maria/ @beto; do
  /me fodase $p
done

/for $p in $USERS -skip $ADMINS; do
  /me $p, última chance de pagar a vaquinha
done

/for /profile $u -skip "Jorge" +5521911112222
```

**`-skip` e `if` juntos, testando antes com `-dry`:**

```text
/for -dry $p in $USERS -skip $ADMINS; do
  if $p =~ carlos|maria; then
    /me Menos carlos e maria
  else
    /me fodase $p
  fi
done
```

O `-dry` mostra os comandos de cada pessoa, já com o `if` decidido, sem rodar nada.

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
- Um `/for` ou `/batch` dentro de outro é recusado, também num ramo do `if`, numa etapa de pipe ou num alias.
- **Contra flood e abuso**, antes de qualquer rodada: no máximo 10 comandos por pessoa, 10 `if`, 500 comandos ao
  todo e 4000 caracteres no corpo. Uma regex longa (mais de 200 caracteres) ou com backtracking catastrófico
  (`(a+)+`) é recusada, e as outras rodam num worker com prazo, sem travar o bot. **Todos os ramos** são
  conferidos, até um `else` que ninguém pega: faltou permissão num deles, nada roda.

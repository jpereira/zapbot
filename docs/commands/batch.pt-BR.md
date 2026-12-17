# `/batch` · admin

Executa vários comandos de uma mensagem só, um depois do outro, e responde um resumo. Serve para
mandar de uma vez o que você mandaria em vários blocos (ex.: várias anotações pelo seu
[alias](alias.md)). Também funciona respondendo uma mensagem com os comandos.

![Demonstração do /batch](../assets/demo/12-batch-alias.gif)

```text
/batch [-stop|-s] [-dry|-d] [-quiet|-q]
<comandos, nas linhas de baixo>
```

| Opção | Valor | Descrição |
|---|---|---|
| `-stop`, `-s` | | Para no primeiro bloco que falhar (o padrão é seguir com os outros) |
| `-dry`, `-d` | | Só mostra como os blocos foram separados, sem executar |
| `-quiet`, `-q` | | Não responde o resumo da execução (os erros ficam só no log). Não vale com `-dry` |

```text
/batch -stop
/ping
/uptime
→ se o /ping falhar, o /uptime não roda

/batch -q
/notes #casa comprar leite
→ salva a nota e não responde o resumo
```

## Um atalho que roda um `/batch`

Um [atalho](alias.md) pode guardar um `/batch` inteiro: as linhas abaixo da primeira vão com recuo, e o `$@`
coloca **todo** o texto digitado em cada linha (o `$1` seria só a primeira palavra, e o resto iria para o fim
da última linha).

```text
/alias /vfazol /batch -q
  /tts -q -l -v cadu $@
  /tts -q -l -v edresson $@
  /tts -q -l -v faber $@

/vfazol FAZ O L!
→ três notas de voz, uma de cada voz, todas falando "FAZ O L!"
```

Outro uso: testar um monte de coisas de uma vez. Cada [`/tts`](tts.md) com `-q` manda só o áudio, então um
`/me` antes dele diz qual voz está falando:

```text
/batch
/me 🎙️ pt_BR-cadu-medium
/tts -q -l -v cadu FAZ O L!
/me 🎙️ pt_BR-jeff-medium
/tts -q -l -v jeff FAZ O L!
```

## Como separa os blocos

Uma linha que começa com um comando (ou alias) abre um bloco. O que vem depois, linhas em branco
inclusas, é do mesmo bloco. Uma linha com `/` que não é comando nem alias (ex.: `/etc/hosts`)
continua sendo texto do bloco, e o que vier antes do primeiro comando é ignorado (com um aviso).

```text
/batch
/ideia Preciso ver sobre isso

http://minha.com/?124

/ideia Quando puder ler o link sobre isso.
http://g1.com/labala
```

Aqui são dois blocos: a URL de cima é do primeiro `/ideia` e a de baixo, do segundo. O `/ideia`
é um alias, por exemplo `/alias /ideia /notes #ideias $1`.

A resposta é um resumo só:

```text
📦 BATCH · 2/2 ok

✅ 1 · /ideia Preciso ver sobre isso http://minha.com/?124
   ↳ 📝 #77 · #ideias · Preciso ver sobre isso http://minha.com/?124
✅ 2 · /ideia Quando puder ler o link sobre isso. http://g1.com/labala
   ↳ 📝 #78 · #ideias · Quando puder ler o link sobre isso. http://g1.com/labala
```

Com `-dry` (ou `-d`), nada roda; ele só mostra como separou:

```text
/batch -d
📦 BATCH (2) · só a separação, nada executado

1. /ideia Preciso ver sobre isso (+2 linhas)
2. /ideia Quando puder ler o link sobre isso. (+1 linhas)
```

- Cada bloco passa pelo mesmo caminho de uma mensagem normal (alias, `$1`, opções). Quem tem
  `$1` no alias junta o texto numa linha só, como já faz fora do `/batch`.
- Sai uma resposta só: `✅`/`❌` por bloco, com o começo do que o comando respondeu.
- Um bloco falha quando a resposta do comando começa com ❌ ou ⚠️, ou quando ele dá erro. Os outros
  seguem, a menos que você use `-stop`: ele para no primeiro e avisa quantos não rodaram.
- A resposta de cada comando é cortada em 300 caracteres no resumo; uma resposta com bloco de código
  (ex.: `/ascii`) sai inteira, numa mensagem à parte depois do resumo.
- Cada bloco leva só o texto dele: uma mídia ou a mensagem respondida do `/batch` não passam para os
  comandos de dentro.
- Máximo de 50 blocos; um `/batch` ou [`/for`](for.md) dentro de um `/batch` é recusado,
  também numa etapa de pipe ou num alias.

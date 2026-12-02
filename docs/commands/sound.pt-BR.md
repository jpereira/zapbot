# `/sound` · admin

Uma **biblioteca de sons** para figurinhas com som: você salva um áudio uma vez, com um nome, e depois usa
pelo nome em qualquer figurinha ([`/sticker -a <nome>`](sticker.md)). O áudio pode ser um áudio de voz que
você gravou, um áudio encaminhado, um vídeo ou um link.

```text
/sound [-l]  ou  /sound <nome|nº>  ou  /sound -show <nome|nº>  ou  /sound -add <nome> [-ss <tempo>] [-es <tempo>] [url]  ou  /sound -rm <nome>  ou  /sound -mv <nome> <novo nome>  ou  /sound -d <nome> [texto|-rm]
```

| Opção | Valor | Descrição |
|---|---|---|
| `-add`, `-a` | `<nome>` | Salva o áudio respondido ou do pipe (ou o áudio de um vídeo, ou de um link) como `<nome>`: letras, números, `_` e `-`, até 32; as palavras de um nome com espaço se juntam com `-` (`Jorge Lindo` vira `jorge-lindo`). Até 30 s, o limite do som de uma figurinha |
| *(nenhuma)* | `<nome\|nº>` | Toca o som, como áudio de voz (o nº é o da lista do `/sound -l`) |
| `-show`, `-s` | `<nome\|nº>` | Manda o arquivo de áudio do som (toca e baixa), com o nome, a duração e a descrição |
| `-list`, `-l` | | Lista os sons com a duração (o mesmo que `/sound` sem nada) |
| `-startSec`, `-ss` | `<tempo>` | Com `-add <nome>`: onde o som começa, em segundos ou `m:ss` |
| `-endSec`, `-es` | `<tempo>` | Com `-add <nome>`: onde o som termina, em segundos ou `m:ss` |
| `-rm` | `<nome>` | Remove o som |
| `-mv` | `<nome> <novo nome>` | Renomeia o som |
| `-desc`, `-d` | `<nome> [texto\|-rm]` | A descrição, que aparece na lista: sem nada depois do nome, mostra; com um texto, define; `-rm` remove. Com `-add <nome>`, a descrição do som que está sendo salvo. Vai por último: o resto da linha é o texto |

## Salvando

```text
(respondendo ao seu áudio de voz)   /sound -a risada
🔊 Som "risada" salvo. Use com /sticker -a risada

(respondendo a um vídeo)            /sound -a grito -ss 3 -es 7     → só de 3 s a 7 s
/sound -a tema https://youtu.be/... -ss 1:02 -es 1:08               → de um link, como o /get -audio
/tts -v cadu pega e mama | /sound -a mama                           → uma fala, por um pipe
```

- O áudio é convertido uma vez para o formato do som de figurinha (Ogg/Opus) e cortado em 30 s: na hora
  de usar, nada é baixado nem convertido de novo.
- Um som com o mesmo nome é substituído (`🔊 Som "risada" substituído.`).
- O `/sound` é para admins (a biblioteca é compartilhada); o `/sticker -a <nome>` usa um som salvo, para quem
  pode usar o `/sticker`.

## Usando

```text
/sticker -a risada                → respondendo a uma foto, um vídeo ou um link
/sticker -txt Fodase! -a risada   → uma figurinha de texto, com o som
/sticker -a ?                     → qualquer som da biblioteca
```

## Listando e gerenciando

```text
/sound
🔊 *SONS* (3)

1. grito · 4s
2. mama · 2s
3. risada · 4s

💡 *Dicas*
/sound <nome|nº> toca
/sound -show <nome|nº> manda o arquivo
/sticker -a <nome> usa na figurinha
/sound -add <nome> salva (respondendo a um áudio)

/sound risada                     → toca, como áudio de voz (/sound 3 também)
/sound -show risada               → o arquivo de áudio, para tocar e baixar:
🔊 *risada* · 4s
_Risada do Zé_
/sound -mv risada gargalhada
/sound -d gargalhada Risada do Zé  → a descrição, na lista: 1. gargalhada · 4s · _Risada do Zé_
/sound -a grito -d Grito de guerra   → salva já com uma
/sound -rm gargalhada
```

Os sons são notas da tag `#sound`: o [`/notes #sound`](notes.md) também lista, e o [`/backup`](backup.md)
leva junto com as outras notas.

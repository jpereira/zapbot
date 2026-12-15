# `/sticker`

O `/sticker` é o [`/get -sticker`](get.md): aceita uma URL, ou o reply numa mensagem com link, num
vídeo/GIF ou numa imagem, e devolve a figurinha. Nome e autor da figurinha vêm dos settings
`sticker.name` e `sticker.author`.

- **URL ou link respondido**: baixa o vídeo com o yt-dlp e faz a figurinha animada. Se o link não
  tiver vídeo (uma matéria), usa a miniatura da prévia do link. Um **post de fotos** (Instagram, X/Twitter)
  vira figurinha da foto; num carrossel, o `-photo N` escolhe a foto (`1` é a primeira, `-1` a última; o link
  do Instagram com `?img_index=N` também vale).
- **Vídeo ou GIF respondido**: figurinha animada pelo ffmpeg.
- **Imagem respondida**: um quadrado 512x512 **enquadrado no meio da imagem**: numa foto deitada as
  laterais são cortadas, numa em pé o topo e a base. GIFs (imagem) mantêm a animação. Figurinhas
  (WebP) vão como estão.
- **Imagem ou vídeo enviado com `/sticker` na legenda** (sem reply): igual ao acima, usando a mídia
  da própria mensagem.

O vídeo vira um quadrado 512x512 enquadrado no meio, com no máximo seis segundos: sem `-es`, os seis
segundos a partir do `-ss` (ou do início). Enquanto baixa e converte, o bot mostra
"⏳ Processando seu sticker, aguarde.", que vira "✅ Sticker criado com sucesso!" (ou o erro).
A figurinha animada precisa caber em 500 KB (limite do WhatsApp): o bot tenta de novo com menos
qualidade e, se ainda não couber, sugere um trecho menor com `-ss` e `-es`.

![Demonstração do /sticker](../assets/demo/05-sticker.gif)

```text
(reply numa foto)                /sticker
(foto com a legenda)             /sticker
(reply num link)                 /sticker
(reply num vídeo)                /sticker -ss 12            → de 0:12 a 0:18
(reply num link)                 /sticker -ss 10 -es 13     → de 0:10 a 0:13
(carrossel do Instagram)         /sticker -photo 2 https://www.instagram.com/p/...  → a 2ª foto
(reply num vídeo)                /sticker -ss 01:10 -es 01:13 → de 1:10 a 1:13
(reply num vídeo)                /sticker -ss -10           → começa 10 s antes do fim (6 s)
/sticker https://www.instagram.com/p/XXXXXXXX/
/sticker -pos top            → (reply numa foto) recorte no topo
/sticker -v https://youtu.be/XXXXXXXXXXX   → mostra também os comandos que rodaram
```

| Opção | Valor | Descrição |
|---|---|---|
| `-photo`, `-ph` | `<n>` | Post de fotos (Instagram, X/Twitter): qual foto do carrossel usar (`1` é a primeira, o padrão; com `-` na frente, conta do final: `-1` é a última) |
| `-pos` | `<top\|center\|bottom>` | Onde fica o recorte quadrado da imagem ou do vídeo (padrão `center`). Em mídia mais larga que alta, `top` é a esquerda e `bottom` a direita. Não vale com `-txt` |
| `-pb` | | O mesmo que `-pos bottom` |
| `-pc` | | O mesmo que `-pos center` |
| `-pt` | | O mesmo que `-pos top` |
| `-txt` | `<texto>` | Figurinha animada com o texto, sem precisar responder nada. Veja [Figurinha de texto](#figurinha-de-texto) |
| `-bg` | `<cor>` | Com `-txt`: a cor de fundo, em `#RRGGBB` (padrão `#FFFFFF`, branco) |
| `-fg` | `<cor>` | Com `-txt`: a cor da letra, em `#RRGGBB` (padrão `#000000`, preto) |
| `-tts` | `<texto>` | Figurinha com som: o texto falado pela voz local. Veja [Figurinha com som](#figurinha-com-som) |
| `-audio`, `-a` | `[nome]` | Figurinha com o som do próprio vídeo, do mesmo trecho `-ss`/`-es`. Com um nome, um som salvo com o [`/sound`](sound.md); `-a ?` escolhe qualquer um |
| `-startSec`, `-ss` | `<tempo>` | Vídeo: começa neste ponto (padrão 0) e pega os 6 s seguintes. Em segundos (`12`, `1.5`) ou em `min:seg` (`01:12`). Com `-` na frente, conta do final (`-10`) |
| `-endSec`, `-es` | `<tempo>` | Vídeo: termina neste ponto, no mesmo formato do `-ss` (também com `-` na frente) e maior que o início; no máximo 6 s depois do `-ss` |
| `-verbose`, `-v` | | Um resumo do que rodou: cada etapa (yt-dlp, ffmpeg...) com quanto tempo levou, e o total |
| `-vv`, `-v2` | | O relatório completo: cada comando que rodou com o tempo, as opções entendidas (JSON) e, se o download falhar, o fim do log dele |
| `[url]` | | Link do vídeo; vale mais que a mensagem respondida |

Os limites e a proteção contra URLs da rede interna são os do [`/get`](get.md). A miniatura da
prévia, quando vem de outro endereço, passa pela mesma proteção.

## Figurinha com som

O WhatsApp agora toca **figurinhas com som** (desde o fim de novembro de 2026): a figurinha mostra um alto-falante,
e um toque toca o áudio dela (três vezes, e para). O bot faz a partir de um texto falado, do som do próprio vídeo ou
de qualquer áudio:

```text
/sticker -txt Fodase! -tts pega e mama                   → uma figurinha de texto que fala
/sticker -tts pega e mama                                → o mesmo texto escrito e falado
/sticker -txt Fodase! -tts -v cadu -sp 120 pega e mama   → com as opções do /tts: voz cadu, 120% mais rápida
/profile | /sticker -tts -v cadu -sp 120 pega e mama     → a foto de perfil, falando
/sticker -txt -tts                  (respondendo um texto) → o texto respondido, escrito e falado
/sticker <url> -ss 5 -es 8 -tts olha isso                → uma figurinha de vídeo com um texto falado
/sticker -tts olha essa foto         (respondendo uma foto) → a figurinha da foto com o texto falado
/sticker <url> -ss 10 -es 13 -audio                      → a figurinha com o som do mesmo trecho
/tts -v cadu -sp 120 pega e mama | /sticker -txt Fodase! → o áudio de um pipe (qualquer opção do /tts)
/get -a <url> -ss 10 -es 14 | /sticker -txt KKK          → qualquer áudio de um pipe, não só do /tts
```

- O `-tts` vai até o fim da linha, como o `-txt`: com os dois, um termina onde o outro começa
  (`-txt Fodaseeere -tts pega e mama`). Entre aspas é texto: `-txt "use -tts aqui"`.
- **Tudo depois do `-tts` é uma linha do [`/tts`](tts.md)**, com as opções dele: `-v` (voz), `-sp`
  (velocidade), `-pi` (tom), `-vol` (volume), `-b` (beat). Ali o `-v` é a voz, não o modo detalhado do
  `/sticker`. Sem `-v`, a voz do `tts.voice.*`. Uma voz que não existe é avisada antes de gerar qualquer coisa.
- O `-tts` sem imagem (sem `-txt`, link nem mídia respondida) escreve o mesmo texto na figurinha. Respondendo
  um texto (ou depois de um pipe), um `-txt` e/ou `-tts` vazio usam esse texto: `/sticker -txt -tts`, `/sticker -txt`.
- Um áudio respondido (ou áudio de voz) também vira o som, com o `-txt` ou um link para a imagem.
- Um som por figurinha; o áudio é cortado em 30 s. O `-audio` não combina com o `-txt` (não há vídeo
  ali).
- **Onde o WhatsApp ainda não aceita** (a liberação é por conta), ou num canal ou no Status, a figurinha
  vai e o áudio logo depois dela, como áudio de voz, e o bot avisa o motivo uma vez.
- Como é enviada: a figurinha continua um WebP e o áudio (Ogg/Opus) sobe à parte, criptografado como um
  áudio de voz, e vai na mensagem da figurinha (`stickerAudio`, o `StickerMessage.audioMessage` do
  protocolo), como o próprio WhatsApp faz.

## Figurinha de texto

O `-txt` cria uma figurinha animada com o texto, que **pisca** trocando as cores a cada meio
segundo: letra `-fg` no fundo `-bg`, depois o contrário. O texto quebra em linhas sozinho, e a letra
fica do maior tamanho que cabe.

```text
/sticker -txt "Bom dia!"                                → letra preta no fundo branco
/sticker -txt "Partiu praia?" -bg "#2980B9" -fg "#FFFFFF"
/sticker -txt Feliz aniversário, vó! -bg #C0392B -fg #fff
```

- O texto vai com ou sem aspas (até 200 caracteres); as cores, em `#RRGGBB` ou `#RGB`, com ou sem o
  `#`. A mesma cor no `-bg` e no `-fg` dá erro: o texto não apareceria.
- Tudo depois do `-txt` é texto (até um `-tts`, o [som](#figurinha-com-som)). Antes dele, `-ss`, `-es`, `-v` ou uma URL dão erro: são do vídeo, e
  o `-txt` faz a figurinha só do texto. Vazio, respondendo um texto, usa esse texto.
- Como é feita: o bot desenha os dois quadros em PNG (512x512) e o `ffmpeg` junta num WebP animado,
  que o WhatsApp aceita como figurinha sem conversão. Nome e autor vêm dos mesmos settings
  `sticker.name` e `sticker.author`.

# `/sound` · admin

A **sound library** for stickers with sound: you save an audio once, with a name, and then use it by the
name in any sticker ([`/sticker -a <name>`](sticker.md)). The audio can be a voice note you recorded, a
forwarded audio, a video or a link.

```text
/sound [-l]  or  /sound <name|no.>  or  /sound -show <name|no.>  or  /sound -add <name> [-ss <time>] [-es <time>] [url]  or  /sound -rm <name>  or  /sound -mv <name> <new name>  or  /sound -d <name> [text|-rm]
```

| Option | Value | Description |
|---|---|---|
| `-add`, `-a` | `<name>` | Saves the replied or piped audio (or the audio of a video, or of a link) as `<name>`: letters, digits, `_` and `-`, up to 32; the words of a name with spaces are joined by `-` (`Jorge Lindo` is `jorge-lindo`). Up to 30 s, the limit of a sticker sound |
| *(none)* | `<name\|no.>` | Plays the sound, as a voice note (the no. is the one of the `/sound -l` list) |
| `-show`, `-s` | `<name\|no.>` | Sends the audio file of the sound (it plays and downloads), with its name, length and description |
| `-list`, `-l` | | Lists the sounds with their length (the same as `/sound` with nothing) |
| `-startSec`, `-ss` | `<time>` | With `-add <name>`: where the sound starts, in seconds or `m:ss` |
| `-endSec`, `-es` | `<time>` | With `-add <name>`: where the sound ends, in seconds or `m:ss` |
| `-rm` | `<name>` | Removes the sound |
| `-mv` | `<name> <new name>` | Renames the sound |
| `-desc`, `-d` | `<name> [text\|-rm]` | The description, shown in the list: with nothing after the name, shows it; with a text, sets it; `-rm` removes it. With `-add <name>`, the description of the sound being saved. Goes last: the rest of the line is the text |

## Saving

```text
(replying to your voice note)   /sound -a laugh
🔊 Sound "laugh" saved. Use it with /sticker -a laugh

(replying to a video)           /sound -a scream -ss 3 -es 7     → only from 3 s to 7 s
/sound -a theme https://youtu.be/... -ss 1:02 -es 1:08           → from a link, like /get -audio
/tts -v cadu pega e mama | /sound -a mama                        → a spoken line, through a pipe
```

- The audio is converted once to the format of the sticker sound (Ogg/Opus) and cut at 30 s: using it
  later downloads and converts nothing.
- A sound with the same name is replaced (`🔊 Sound "laugh" replaced.`).
- `/sound` is for admins (the library is shared); `/sticker -a <name>` uses a saved sound, for whoever can use
  `/sticker`.

## Using

```text
/sticker -a laugh                 → replying to a photo, a video or a link
/sticker -txt Fodase! -a laugh    → a text sticker, with the sound
/sticker -a ?                     → any sound of the library
```

## Listing and managing

```text
/sound
🔊 *SOUNDS* (3)

1. laugh · 4s
2. mama · 2s
3. scream · 4s

💡 *Tips*
/sound <name|no.> plays it
/sound -show <name|no.> sends the file
/sticker -a <name> uses it in a sticker
/sound -add <name> saves one (replying to an audio)

/sound laugh                      → plays it, as a voice note (/sound 1 too)
/sound -show laugh                → the audio file, to play and download:
🔊 *laugh* · 4s
_Zé's laugh_
/sound -mv laugh giggle
/sound -d giggle Zé's laugh       → the description, in the list: 1. giggle · 4s · _Zé's laugh_
/sound -a scream -d War cry         → saves it already with one
/sound -rm giggle
```

The sounds are notes of the `#sound` tag: [`/notes #sound`](notes.md) lists them too, and the
[`/backup`](backup.md) takes them with the other notes.

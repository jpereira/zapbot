# `/sticker`

`/sticker` is [`/get -sticker`](get.md): it accepts a URL, or a reply to a message with a link, a
video/GIF or an image, and returns the sticker. The sticker's name and author come from the
`sticker.name` and `sticker.author` settings.

- **URL or replied link**: downloads the video with yt-dlp and makes the animated sticker. If the link
  has no video (an article), it uses the link preview's thumbnail. A **photo post** (Instagram, X/Twitter)
  becomes a sticker of its photo; on a carousel, `-photo N` picks the photo (`1` is the first, `-1` the last;
  an Instagram `?img_index=N` link also works).
- **Replied video or GIF**: animated sticker via ffmpeg.
- **Replied image**: a 512x512 square **framed on the middle of the image**: on a landscape photo the
  sides are cropped, on a portrait one the top and bottom. GIFs (image) keep the animation. Stickers
  (WebP) go as they are.
- **Image or video sent with `/sticker` as the caption** (no reply): same as above, using the
  message's own media.

The video becomes a 512x512 square framed on the middle, at most six seconds long: without `-es`, the
six seconds from `-ss` (or from the start). While it downloads and converts, the bot shows
"⏳ Processing your sticker, please wait.", which turns into "✅ Sticker created successfully!"
(or the error). The animated sticker has to fit in 500 KB (WhatsApp's limit): the bot retries with
lower quality and, if it still doesn't fit, suggests a shorter clip with `-ss` and `-es`.

![Demo of /sticker](../assets/demo/05-sticker.gif)

```text
(reply to a photo)               /sticker
(photo with the caption)         /sticker
(reply to a link)                /sticker
(reply to a video)               /sticker -ss 12            → from 0:12 to 0:18
(reply to a link)                /sticker -ss 10 -es 13     → from 0:10 to 0:13
(Instagram carousel)             /sticker -photo 2 https://www.instagram.com/p/...  → the 2nd photo
(reply to a video)               /sticker -ss 01:10 -es 01:13 → from 1:10 to 1:13
(reply to a video)               /sticker -ss -10           → starts 10 s before the end (6 s)
/sticker https://www.instagram.com/p/XXXXXXXX/
/sticker -pos top             → (reply to a photo) the crop on the top
/sticker -v https://youtu.be/XXXXXXXXXXX   → also shows the commands that ran
```

| Option | Value | Description |
|---|---|---|
| `-photo`, `-ph` | `<n>` | Photo post (Instagram, X/Twitter): which photo of the carousel to use (`1` is the first, the default; with a leading `-`, counts from the end: `-1` is the last) |
| `-pos` | `<top\|center\|bottom>` | Where the square crop of the image or video sits (default `center`). On media wider than tall, `top` is the left and `bottom` the right. Doesn't work with `-txt` |
| `-pb` | | Same as `-pos bottom` |
| `-pc` | | Same as `-pos center` |
| `-pt` | | Same as `-pos top` |
| `-txt` | `<text>` | Animated sticker with the text, without having to reply to anything. See [Text sticker](#text-sticker) |
| `-bg` | `<color>` | With `-txt`: the background color, in `#RRGGBB` (default `#FFFFFF`, white) |
| `-fg` | `<color>` | With `-txt`: the letter color, in `#RRGGBB` (default `#000000`, black) |
| `-tts` | `<text>` | A sticker with sound: the text spoken by the local voice. See [Sticker with sound](#sticker-with-sound) |
| `-audio`, `-a` | `[name]` | A sticker with the sound of the video itself, from the same `-ss`/`-es` cut. With a name, a sound saved with [`/sound`](sound.md); `-a ?` picks any one |
| `-startSec`, `-ss` | `<time>` | Video: starts at this point (default 0) and takes the next 6 s. In seconds (`12`, `1.5`) or in `min:sec` (`01:12`). With a leading `-`, counts from the end (`-10`) |
| `-endSec`, `-es` | `<time>` | Video: ends at this point, in the same format as `-ss` (also with a leading `-`) and after the start; at most 6 s after `-ss` |
| `-verbose`, `-v` | | A summary of what ran: each step (yt-dlp, ffmpeg...) with how long it took, and the total |
| `-vv`, `-v2` | | The full report: every command that ran with its time, the options understood (JSON) and, when a download fails, the end of its log |
| `[url]` | | Video link; takes precedence over the replied message |

The limits and the protection against internal network URLs are the ones from [`/get`](get.md). The
preview thumbnail, when it comes from another address, goes through the same protection.

## Sticker with sound

WhatsApp now plays **stickers with sound** (since late November 2026): the sticker shows a speaker, and a tap
plays its audio (three times, then it stops). The bot makes them from a spoken text, from the sound of the video
itself or from any audio:

```text
/sticker -txt Fodase! -tts pega e mama                   → a text sticker that speaks
/sticker -tts pega e mama                                → the same text written and spoken
/sticker -txt Fodase! -tts -v cadu -sp 120 pega e mama   → with the /tts options: voice cadu, 120% faster
/profile | /sticker -tts -v cadu -sp 120 pega e mama     → the profile photo, speaking
/sticker -txt -tts                    (replying to a text) → the replied text, written and spoken
/sticker <url> -ss 5 -es 8 -tts look at this             → a video sticker with a spoken text
/sticker -tts look at this            (replying to a photo) → the photo's sticker with the spoken text
/sticker <url> -ss 10 -es 13 -audio                      → the sticker with the sound of the same cut
/tts -v cadu -sp 120 pega e mama | /sticker -txt Fodase! → the audio of a pipe (any /tts option)
/get -a <url> -ss 10 -es 14 | /sticker -txt LOL          → any audio of a pipe, not only /tts
```

- `-tts` goes to the end of the line, like `-txt`: with both, each one ends where the other starts
  (`-txt Fodaseeere -tts pega e mama`). Inside quotes it is text: `-txt "use -tts here"`.
- **Everything after `-tts` is a [`/tts`](tts.md) line**, with its options: `-v` (voice), `-sp` (speed),
  `-pi` (pitch), `-vol` (volume), `-b` (beat). There `-v` is the voice, not the verbose of `/sticker`. Without
  `-v`, the voice of `tts.voice.*`. A voice that does not exist is told before anything is made.
- `-tts` with no image (no `-txt`, link or replied media) writes the same text on the sticker. Replying to a
  text (or after a pipe), an empty `-txt` and/or `-tts` take that text: `/sticker -txt -tts`, `/sticker -txt`.
- A replied audio (or voice note) also becomes the sound, with `-txt` or a link for the image.
- One sound per sticker; the audio is cut at 30 s. `-audio` does not go with `-txt` (there is no
  video there).
- **Where WhatsApp does not take it yet** (it is being rolled out per account), or in a channel or the
  Status, the sticker goes and the audio right after it, as a voice note, and the bot says why once.
- How it is sent: the sticker stays a WebP and the audio (Ogg/Opus) is uploaded on its own, encrypted
  like a voice note, and goes in the sticker message (`stickerAudio`, the `StickerMessage.audioMessage`
  of the protocol), as WhatsApp itself does.

## Text sticker

`-txt` creates an animated sticker with the text, which **blinks** swapping colors every half second:
`-fg` letters on a `-bg` background, then the reverse. The text wraps into lines on its own, and the
letters are the biggest size that fits.

```text
/sticker -txt "Good morning!"                            → black letters on a white background
/sticker -txt "Beach time?" -bg "#2980B9" -fg "#FFFFFF"
/sticker -txt Happy birthday, grandma! -bg #C0392B -fg #fff
```

- The text goes with or without quotes (up to 200 characters); colors, in `#RRGGBB` or `#RGB`, with
  or without the `#`. The same color in `-bg` and `-fg` is an error: the text wouldn't show.
- Everything after `-txt` is text (up to a `-tts`, the [sound](#sticker-with-sound)). Before it, `-ss`, `-es`, `-v` or a URL are an error: they belong
  to the video, and `-txt` makes the sticker from the text only. Empty, replying to a text, it takes that text.
- How it's made: the bot draws the two frames as PNG (512x512) and `ffmpeg` joins them into an
  animated WebP, which WhatsApp accepts as a sticker without conversion. Name and author come from
  the same `sticker.name` and `sticker.author` settings.

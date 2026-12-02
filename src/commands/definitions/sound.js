/*
 * /sound: the sound library, for the sound of the stickers
 */

const { ADMIN } = require('../../roles').ROLES;

module.exports = {
    cmd: '/sound',
    usage: '/sound [-l]  or  /sound <name|no.>  or  /sound -show <name|no.>  or  /sound -add <name> [-ss <time>] [-es <time>] [url]  or  /sound -rm <name>  or  /sound -mv <name> <new name>  or  /sound -d <name> [text|-rm]',
    summary: 'Sound library for stickers with sound',
    help: 'Short sounds with a name, for the sound of a sticker (/sticker -a <name>). To save one, reply to an audio, a voice note you recorded or a video with /sound -add <name> (-ss and -es cut a piece); with a link, its audio (like /get -audio); piped, the audio of the command before (/tts ... | /sound -add <name>). A sound with the same name is replaced. -d gives it a description, shown in the list (-d goes last: the rest of the line is the text). /sound <name> plays it (a voice note) and /sound -show <name> sends its audio file, to play and download, with its length and description; both take the no. of the list too. With nothing, it lists them. Only for admins; /sticker -a <name> uses a saved sound, for whoever uses /sticker.',
    ex: ['/sound -a risada  (replying to an audio)', '/sound -a grito -ss 3 -es 7  (replying to a video)', '/sound -a tema https://youtu.be/... -ss 1:02 -es 1:08', '/tts -v cadu pega e mama | /sound -a mama', '/sound risada', '/sound 2', '/sound -show risada', '/sound -l', '/sound -mv risada gargalhada', '/sound -d risada Big laugh', '/sound -a grito -d War cry', '/sound -rm risada'],
    pipeIn: 'media', // reads the media of a pipe (/a | /b) as its replied message
    cmd_opts: [
        {
            opts: ['add', 'a'],
            values: ['<name>'],
            desc: 'Saves the replied or piped audio (or the audio of a video, or of a link) as <name>: letters, digits, _ and -, up to 32; the words of a name with spaces are joined by - (Jorge Lindo is jorge-lindo). Up to 30 s, the limit of a sticker sound.',
            ex: ['/sound -a risada', '/sound -a Jorge Lindo', '/sound -a tema https://youtu.be/... -ss 1:02 -es 1:08']
        },
        {
            argv: ['<name|no.>'],
            desc: 'Plays the sound, as a voice note (the no. is the one of the /sound -l list).',
            ex: ['/sound risada', '/sound 2']
        },
        {
            opts: ['show', 's'],
            values: ['<name|no.>'],
            desc: 'Sends the audio file of the sound (it plays and downloads), with its name, length and description.',
            ex: ['/sound -show risada', '/sound -s 2']
        },
        {
            opts: ['list', 'l'],
            values: [],
            desc: 'Lists the sounds with their length (the same as /sound with nothing).'
        },
        {
            opts: ['startSec', 'ss'],
            values: ['<time>'],
            desc: 'With -add <name>: where the sound starts, in seconds or m:ss.'
        },
        {
            opts: ['endSec', 'es'],
            values: ['<time>'],
            desc: 'With -add <name>: where the sound ends, in seconds or m:ss.'
        },
        {
            opts: ['rm'],
            values: ['<name>'],
            desc: 'Removes the sound.'
        },
        {
            opts: ['mv'],
            values: ['<name> <new name>'],
            desc: 'Renames the sound.'
        },
        {
            opts: ['desc', 'd'],
            values: ['<name> [text|-rm]'],
            desc: 'The description of the sound, shown in the list: with nothing after the name, shows it; with a text, sets it; -rm removes it. With -add <name>, the description of the sound being saved. Goes last: the rest of the line is the text.',
            ex: ['/sound -d risada Big laugh', '/sound -d risada', '/sound -d risada -rm', '/sound -a grito -d War cry']
        }
    ],
    role: ADMIN // the library is shared: only admins change it (/sticker -a <name> uses it, for every /sticker user)
};

/*
 * /sound: the sound library, for the sound of the stickers (/sticker -a <name>).
 *
 * /sound  or  /sound -l           → the sounds, with their length
 * /sound <name|no.>               → plays it (a voice note), to hear it before using it
 * /sound -show <name|no.>         → the audio file (it plays and downloads), with its name, length and description
 * /sound -add <name> [-ss] [-es]  → saves the replied (or piped) audio or video as <name> (the words up to the link
 *                                   or the next option: "Jorge Lindo" is jorge-lindo); with a link, its audio
 *                                   (/get -audio <link> | /sound -add <name>)
 * /sound -rm <name>               → removes it
 * /sound -mv <name> <new name>    → renames it
 * /sound -d <name> [text|-rm]     → the description: shows, sets or removes it (-d goes last: the rest is the text)
 * /sound -add <name> ... -d <text> → saves it with a description
 * Only for admins (role in the definition); /sticker -a <name> uses a saved sound, for whoever uses /sticker.
 */

const { MessageMedia } = require('whatsapp-web.js');

const { t } = require('../i18n');
const { printError, printInfo } = require('../log');
const { readOptions } = require('../execute');
const { toStickerAudio } = require('../soundSticker');
const sounds = require('../sounds');

const findCommand = (cmd) => require('./commands').commands.find(c => c.cmd === cmd);

const isLink = (word) => /^https?:\/\//i.test(word);

// "75", "1:15" or "1:02:03" → seconds; null when absent; NaN when it is not a time
function seconds(valueAlt) {
    if (valueAlt == null || valueAlt === '') return null;
    const parts = String(valueAlt).split(':');
    if (parts.length > 3 || !parts.every(p => /^\d+(?:\.\d+)?$/.test(p))) return NaN;
    return parts.reduce((total, p) => total * 60 + Number(p), 0);
}

async function list(msg) {
    const all = await sounds.listSounds();
    if (!all.length) {
        await msg.reply(t('sound.empty'));
        return;
    }
    const lines = [];
    for (const [i, s] of all.entries()) {
        const length = await sounds.soundSeconds(s.file);
        lines.push(`${i + 1}. ${s.name}${length != null ? ` · ${length}s` : ''}${s.desc ? ` · _${s.desc}_` : ''}`);
    }
    await msg.reply(t('sound.list', { n: all.length, list: lines.join('\n') }));
}

// The no. of the /sound -l list (the same order: by name) or the name
async function byNumberOrName(textAlt) {
    const typed = String(textAlt ?? '').trim();
    if (/^\d{1,4}$/.test(typed)) {
        const sound = (await sounds.listSounds())[Number(typed) - 1];
        if (sound) return sound.name;
    }
    return typed;
}

/*
 * /sound <name|no.>: the sound as a voice note; -show (asFile): as an audio file, with its name, that plays and
 * downloads, and its description as the text before it
 */
async function play(msg, typed, { asFile = false } = {}) {
    const nameAlt = await byNumberOrName(typed);
    const found = await sounds.soundAudio(nameAlt);
    if (!found || nameAlt === '?') {
        await msg.reply(t('sound.notFound', { name: typed }));
        return;
    }
    const media = new MessageMedia('audio/ogg; codecs=opus', found.audio.toString('base64'), `${found.name}.ogg`);
    if (!asFile) {
        await msg.reply(media, null, { sendAudioAsVoice: true });
        return;
    }
    const sound = await sounds.findSound(found.name);
    const length = await sounds.soundSeconds(sound.file);
    await msg.reply(t('sound.show', { name: found.name, length: length ?? '?', desc: sound.desc ? `\n_${sound.desc}_` : '' }));
    await msg.reply(media, null, { sendMediaAsDocument: false });
}

async function save(ctx, name, link, desc) {
    const { msg, opts, quotedMsg } = ctx;
    const startSec = seconds(opts.opt.startSec);
    const endSec = seconds(opts.opt.endSec);
    if (Number.isNaN(startSec) || Number.isNaN(endSec) || (endSec != null && endSec <= (startSec ?? 0))) {
        await msg.reply(t('sound.badTime'));
        return;
    }
    // A link: its audio comes from /get, through a pipe (the same download, cut and checks of /get -audio)
    if (link) {
        const cut = [startSec != null && `-ss ${opts.opt.startSec}`, endSec != null && `-es ${opts.opt.endSec}`].filter(Boolean).join(' ');
        const { runBlock } = require('./batch');
        await runBlock(`/get -audio ${link} ${cut} | /sound -add ${name}${desc ? ` -d ${desc}` : ''}`.replace(/\s+/g, ' '), ctx, { passThrough: true });
        return;
    }
    if (!quotedMsg?.hasMedia) {
        await msg.reply(t('sound.needsAudio'));
        return;
    }
    let audio;
    try {
        const media = await quotedMsg.downloadMedia();
        if (!media?.data) throw new Error(t('get.quotedDownloadFailed'));
        audio = await toStickerAudio(Buffer.from(media.data, 'base64'), { startSec, endSec });
    } catch (err) {
        printError('/sound:', err.message);
        await msg.reply(t('sound.saveFailed', { error: err.message }));
        return;
    }
    const { replaced } = await sounds.saveSound(name, audio, desc);
    printInfo(`[SOUND] ${replaced ? 'replaced' : 'saved'} "${name}"`);
    await msg.reply(t(replaced ? 'sound.replaced' : 'sound.saved', { name }));
}

// The description: /sound -d <name> shows it, -d <name> <text> sets it, -d <name> -rm removes it
async function describe(msg, textAlt) {
    const [nameAlt, ...rest] = textAlt.split(/\s+/);
    const sound = await sounds.findSound(nameAlt);
    if (!sound) {
        await msg.reply(nameAlt ? t('sound.notFound', { name: nameAlt }) : t('sound.badName'));
        return;
    }
    const text = rest.join(' ').trim();
    if (!text) {
        await msg.reply(sound.desc ? t('sound.desc.show', { name: sound.name, desc: sound.desc }) : t('sound.desc.none', { name: sound.name }));
        return;
    }
    const removing = /^-rm$/i.test(text);
    await sounds.describeSound(sound.name, removing ? null : text);
    await msg.reply(removing ? t('sound.desc.removed', { name: sound.name }) : t('sound.desc.set', { name: sound.name, desc: text }));
}

async function cmdSound(ctx) {
    const { msg } = ctx;
    // -d (-desc) takes the rest of the line as the text: the options are only the ones before it
    const split = String(ctx.args ?? '').match(/(^|\s)-(?:desc|d)(?=\s|$)([\s\S]*)$/i);
    const desc = split ? split[2].trim() : null;
    const opts = split ? readOptions(findCommand('/sound'), ctx.args.slice(0, split.index)) : ctx.opts;
    const words = opts.argv;
    if (split && !words.length && !opts.given.has('add')) return describe(msg, desc);

    // A name may have spaces (/sound -add Jorge Lindo): the words go together, joined by "-" (jorge-lindo)
    if (opts.given.has('rm')) {
        const typed = [opts.opt.rm, ...words].filter(Boolean).join(' ');
        const name = sounds.soundName(typed);
        const removed = name && await sounds.removeSound(name);
        await msg.reply(removed ? t('sound.removed', { name }) : t('sound.notFound', { name: typed }));
        return;
    }
    if (opts.given.has('mv')) {
        const [oldName, newName] = [sounds.soundName(opts.opt.mv), sounds.soundName(words[0])];
        if (!oldName || !newName) {
            await msg.reply(t('sound.badName'));
            return;
        }
        const error = await sounds.renameSound(oldName, newName);
        await msg.reply(error === 'missing' ? t('sound.notFound', { name: oldName })
            : error === 'taken' ? t('sound.taken', { name: newName }) : t('sound.renamed', { old: oldName, name: newName }));
        return;
    }
    if (opts.given.has('add')) {
        const name = sounds.soundName([opts.opt.add, ...words.filter(w => !isLink(w))].filter(Boolean).join(' '));
        if (!name) {
            await msg.reply(t('sound.badName'));
            return;
        }
        return save({ ...ctx, opts }, name, [opts.opt.add, ...words].find(w => isLink(w ?? '')), desc || null);
    }
    if (opts.given.has('show')) return play(msg, [opts.opt.show, ...words].filter(Boolean).join(' '), { asFile: true });
    if (opts.opt.list || !words.length) return list(msg);
    return play(msg, words.join(' '));
}

module.exports = { cmdSound };

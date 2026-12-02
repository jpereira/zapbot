/*
 * Comando /sticker.
 */

const { MessageMedia } = require('whatsapp-web.js');
const { downloadMedia, withStickerSound } = require('./get');
const { gptAllowed } = require('../engines');
const { WITHOUT_KEY, keyOpenAi } = require('../openaiChat');

const { t } = require('../i18n');
const { printError, printInfo } = require('../log');
const { applyPosShortcuts } = require('../media');
const { getSetting, stickerMeta } = require('../settings');
const { MAX_CHARACTERS, readColor, textSticker } = require('../stickerText');
const { replySoundSticker, toStickerAudio } = require('../soundSticker');
const { splitSegment } = require('../util/optionSegment');
const { soundAudio } = require('../sounds');

// -a <name> (or -audio <name>): a sound of the library (/sound); "?" is any one of them. Not a link nor an option
const SOUND_NAME = /(^|\s)-(?:audio|a)\s+(\?|[\p{L}\p{N}_][\p{L}\p{N}_-]{0,31})(?=\s|$)/iu;

// A replied (or piped) audio or voice note: the sound of the sticker
const isAudioMsg = (quoted) => Boolean(quoted?.hasMedia) && (['audio', 'ptt'].includes(quoted.type) || /^audio\//i.test(String(quoted?._data?.mimetype ?? '')));

/*
 * /sticker -txt <text> [-bg <color>] [-fg <color>]: -bg and -fg take a value
 * each; -txt, the rest (with or without quotes). Colors in #RRGGBB (or #RGB).
 */
function readText(args) {
    let rest = String(args ?? '');
    const remove = (nameAlt) => {
        const m = rest.match(new RegExp(`(^|\\s)-${nameAlt}\\s+("[^"]*"|'[^']*'|\\S+)`, 'i'));
        if (!m) return undefined;
        rest = rest.replace(m[0], ' ');
        return m[2].replace(/^(["'])(.*)\1$/s, '$2');
    };
    const bg = remove('bg');
    const fg = remove('fg');
    const m = rest.match(/(^|\s)-txt(?:\s+([\s\S]*))?$/i);

    // Before -txt (after it is the text): options and the video URL do not go with it
    const beforeAlt = m ? rest.slice(0, m.index) : '';

    return {
        withText: Boolean(m),
        withVideo: /(^|\s)(-(ss|es|startSec|endSec|photo|ph|v|vv|v2|verbose)(\s|$)|https?:\/\/)/i.test(beforeAlt),
        text: (m?.[2] ?? '').trim().replace(/^(["'])(.*)\1$/s, '$2').trim(),
        bg: bg ?? '#FFFFFF',
        fg: fg ?? '#000000',
        noTxt: !m && (bg !== undefined || fg !== undefined)
    };
}

async function stickerWithText(msg, { text: textAlt, bg: bgTyped, fg: fgTyped }, audio = null, senderName = '?') {
    const [bg, fg] = [readColor(bgTyped), readColor(fgTyped)];
    const errorAlt = !textAlt ? t('sticker.needText')
        : textAlt.length > MAX_CHARACTERS ? t('sticker.tooLong', { max: MAX_CHARACTERS })
            : !bg ? t('sticker.badBg', { color: bgTyped })
                : !fg ? t('sticker.badFg', { color: fgTyped })
                    : bg === fg ? t('sticker.sameColor')
                        : null;
    if (errorAlt) {
        await msg.reply(errorAlt);
        return;
    }

    try {
        const webp = await textSticker(textAlt, { fg, bg });
        const sticker = new MessageMedia('image/webp', webp, 'sticker.webp');
        const options = { sendMediaAsSticker: true, ...stickerMeta() };
        printInfo(`> Sending the text sticker${audio ? ' with audio' : ''} to '${senderName}'`);
        await (audio ? replySoundSticker(msg, sticker, options, audio) : msg.reply(sticker, null, options));
    } catch (err) {
        printError('/sticker -txt:', err.message);
        await msg.reply(t('sticker.fail', { error: err.message }));
    }
}

/*
 * /sticker is /get -sticker: the URL, the replied link or the replied media
 * (with -ss, -es and -v). Only -txt is its own.
 */
async function cmdSticker(ctx) {
    const { msg, quotedMsg } = ctx;
    let { args, opts } = ctx;
    // -a <name>: the sound comes from the library, and the name is neither the text of -txt nor a link
    const named = String(args ?? '').match(SOUND_NAME);
    const library = named?.[2] ?? null;
    if (named) {
        args = args.replace(named[0], named[1]);
        const at = opts.argv.indexOf(library);
        opts = { ...opts, argv: opts.argv.filter((_, i) => i !== at) };
    }
    if (!applyPosShortcuts(opts)) {
        await msg.reply(t('get.posConflict'));
        return;
    }
    // -tts takes the rest of the line with the /tts options (the parser left it in opts.opt.tts); -txt reads the rest
    const txt = readText(splitSegment(args, 'tts', ['txt']).rest);
    let speech = null;
    if (opts.given.has('tts')) {
        try {
            speech = require('./tts').readTtsLine(opts.opt.tts);
        } catch (err) {
            await msg.reply(err.message);
            return;
        }
        // ChatGPT's voice spends the key: like /tts, only the admins or a user with a limit
        if (speech.engine === 'gpt' && !keyOpenAi()) {
            await msg.reply(WITHOUT_KEY('/sticker'));
            return;
        }
        if (!gptAllowed({ ...ctx, engine: speech.engine, cmd: '/sticker' })) {
            await msg.reply(t('tts.gptNeedsLimit'));
            return;
        }
    }
    // Replying to a text (or a piped one): an empty -txt and/or -tts take it ("/sticker -txt -tts")
    const quotedText = quotedMsg && !quotedMsg.hasMedia ? String(quotedMsg.body ?? '').trim() : '';
    if (txt.withText && !txt.text && quotedText) txt.text = quotedText;
    if (speech && !speech.text && quotedText) speech.text = quotedText;
    const tts = speech ? speech.text : null;
    // -tts with no image (no -txt, no link, no replied media): what is spoken is also the text of the sticker
    if (tts && !txt.withText && !opts.argv.some(a => /^https?:\/\//i.test(a)) && !quotedMsg?.hasMedia) Object.assign(txt, { withText: true, text: tts });
    if (txt.noTxt) {
        await msg.reply(t('sticker.colorsNeedTxt'));
        return;
    }
    if (txt.withVideo) {
        await msg.reply(t('sticker.txtConflict'));
        return;
    }
    if (txt.withText && opts.given.has('pos')) {
        await msg.reply(t('sticker.posConflict'));
        return;
    }

    // The sound: -tts (the local voice), -audio (the sound of the video itself) or a replied/piped audio; one of them
    const fromVideo = Boolean(opts.opt.audio) && !library;
    const fromQuoted = isAudioMsg(quotedMsg);
    if (tts === '') {
        await msg.reply(t('sticker.ttsNeedsText'));
        return;
    }
    if ([tts !== null, fromVideo, fromQuoted, Boolean(library)].filter(Boolean).length > 1) {
        await msg.reply(t('sticker.oneSound'));
        return;
    }
    if (fromVideo && txt.withText) {
        await msg.reply(t('sticker.audioNeedsVideo'));
        return;
    }
    // the words of -tts are not the link; -audio here is the sound, not /get's "audio only"
    const urls = opts.argv.filter(a => /^https?:\/\//i.test(a));
    const downloadOpts = { ...opts, argv: tts !== null ? urls : opts.argv, opt: { ...opts.opt, sticker: true, audio: false } };
    if (fromQuoted && !txt.withText && !urls.length) {
        await msg.reply(t('sticker.audioNeedsImage'));
        return;
    }

    if (tts && tts.length > getSetting('tts.maxChars')) {
        await msg.reply(t('gpt.voiceTooLong', { n: tts.length, max: getSetting('tts.maxChars') }));
        return;
    }

    // -tts and the replied audio are ready before the sticker; -audio, after the download (the video's own track)
    let audio = null;
    try {
        if (library) {
            audio = (await soundAudio(library))?.audio ?? null;
            if (!audio) {
                await msg.reply(t('sound.notFound', { name: library }));
                return;
            }
        } else if (tts) audio = await toStickerAudio(await require('./tts').speakTtsLine(speech));
        else if (fromQuoted) {
            const media = await quotedMsg.downloadMedia();
            if (!media?.data) throw new Error(t('get.quotedDownloadFailed'));
            audio = await toStickerAudio(Buffer.from(media.data, 'base64'));
        }
    } catch (err) {
        printError('/sticker sound:', err.message);
        await msg.reply(t('sticker.fail', { error: err.message }));
        return;
    }

    if (txt.withText) {
        await stickerWithText(msg, txt, audio, ctx.senderName);
        return;
    }
    if (audio) withStickerSound(msg, async () => audio);
    else if (fromVideo) {
        // an image (a replied photo, a photo post, a link preview) has no sound to take
        withStickerSound(msg, ({ file, opts: cut }) => (file ? toStickerAudio(file, { startSec: cut.opt.startSec, endSec: cut.opt.endSec }) : Promise.reject(new Error(t('get.imageNoAudio')))));
    }
    // replying to an audio with a link typed: the link is the image, the replied audio already became the sound
    await downloadMedia({ ...ctx, quotedMsg: fromQuoted ? null : quotedMsg, opts: downloadOpts }, { cmd: '/sticker' });
}

module.exports = {
    cmdSticker
};

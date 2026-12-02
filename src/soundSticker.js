/*
 * Sound stickers (WhatsApp, Nov 2026): an animated or static sticker that plays an audio when tapped. The sticker
 * stays a WebP; the audio is uploaded on its own (encrypted, like a voice note) and goes in the sticker message as
 * stickerAudio (StickerMessage.audioMessage in the protocol). WhatsApp Web knows it (WAWebSoundStickerUtils), gated
 * per account (sound_stickers_consumption_enabled): where it is off, or the chat does not take it (a channel, the
 * Status), the sticker goes and the audio right after it, as a voice note quoting it.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const { BIN_FFMPEG } = require('./constants');
const { printError, printInfo } = require('./log');
const { t } = require('./i18n');
const { captureOutput } = require('./util/processes');

// WhatsApp plays it 3 times in a loop: a long audio is cut (the sticker is a few seconds)
const STICKER_AUDIO_MAX_SECONDS = 30;
const OGG_OPUS = 'audio/ogg; codecs=opus';

/**
 * Any audio (or a video's track, from startSec to endSec) as Ogg/Opus mono, at most STICKER_AUDIO_MAX_SECONDS.
 * @param {Buffer|string} input  the bytes, or a file path
 * @returns {Promise<Buffer>}
 */
async function toStickerAudio(input, { startSec = null, endSec = null } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zapbot-sound-'));
    try {
        let source = input;
        if (Buffer.isBuffer(input)) {
            source = path.join(dir, 'in');
            fs.writeFileSync(source, input);
        }
        const out = path.join(dir, 'audio.ogg');
        const duration = endSec != null ? Math.min(STICKER_AUDIO_MAX_SECONDS, endSec - (startSec ?? 0)) : STICKER_AUDIO_MAX_SECONDS;
        await captureOutput(BIN_FFMPEG, ['-y', ...(startSec != null ? ['-ss', String(startSec)] : []), '-i', source, '-t', String(duration),
            '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', out], 120_000);
        const audio = fs.readFileSync(out);
        if (!audio.length) throw new Error(t('sticker.noSound'));
        return audio;
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * Uploads the audio in WhatsApp Web (encrypted, like any media) and returns the stickerAudio of the message, or the
 * reason it cannot go: { error: 'gating' | 'chat' | message }.
 */
async function uploadStickerAudio(chatId, audio) {
    const { client } = require('./client');
    if (!client?.pupPage) return { error: 'no page' };
    return client.pupPage.evaluate(async (chatIdAlt, data, mimetype) => {
        try {
            const gating = window.require('WAWebSoundStickerGating');
            if (!gating.isSoundStickerConsumptionEnabled()) return { error: 'gating' };
            const wid = window.require('WAWebWidFactory').createWid(chatIdAlt);
            if (wid.isNewsletter?.() || wid.isStatus?.() || wid.isBot?.()) return { error: 'chat' };
            const media = await window.WWebJS.processMediaData({ data, mimetype, filename: 'sticker.ogg' }, {});
            const j = media.toJSON ? media.toJSON() : media;
            // whole numbers: processMediaData gives the duration as text ("1"), and the protocol's seconds (uint32)
            // with a string or a fraction stops the whole send (the message stays at ack 0)
            const int = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Math.round(Number(v)));
            const stickerAudio = {
                directPath: j.directPath, deprecatedMms3Url: j.deprecatedMms3Url, mediaKey: j.mediaKey,
                mediaKeyTimestamp: int(j.mediaKeyTimestamp), filehash: j.filehash, encFilehash: j.encFilehash,
                size: int(j.size), mimetype: String(j.mimetype || mimetype).toLowerCase(), duration: Math.max(1, int(j.duration) ?? 1)
            };
            // the same check WhatsApp Web does before sending (a key of 32 bytes, a location, a known mimetype)
            if (!window.require('WAWebSoundStickerUtils').isCompleteStickerAudio(stickerAudio)) return { error: `incomplete (${stickerAudio.mimetype})` };
            return { stickerAudio };
        } catch (err) {
            return { error: err.message };
        }
    }, chatId, audio.toString('base64'), OGG_OPUS).catch(err => ({ error: err.message }));
}

// How long the send may take (waitUntilMsgSent answers when WhatsApp's server took it)
const SEND_WAIT_MS = 15_000;
let toldFallback = false;

// The sticker, then the audio as a voice note quoting it, and (once) why
async function fallback(msg, sticker, options, audio, reason) {
    const sent = await msg.reply(sticker, null, options);
    const voice = new MessageMedia(OGG_OPUS, audio.toString('base64'), 'sticker.ogg');
    await (sent?.reply ? sent.reply(voice, null, { sendAudioAsVoice: true }) : msg.reply(voice, null, { sendAudioAsVoice: true }));
    if (toldFallback) return;
    toldFallback = true;
    const key = { chat: 'sticker.soundChat', refused: 'sticker.soundRefused' }[reason] ?? 'sticker.soundFallback';
    await msg.reply(t(key), null, { linkPreview: false }).catch(err => printError('sound sticker notice:', err.message));
}

/**
 * Replies with a sound sticker; where WhatsApp does not take it, the sticker and then the audio as a voice note
 * quoting it (and, once, why).
 * @returns {Promise<{sound: boolean, reason?: string}>}
 */
async function replySoundSticker(msg, sticker, options, audio) {
    const uploaded = await uploadStickerAudio(msg.id?.remote ?? msg.from, audio);
    if (!uploaded.stickerAudio) {
        printInfo(`> Sound sticker not available (${uploaded.error}): the sticker and the audio as a voice note`);
        await fallback(msg, sticker, options, audio, uploaded.error);
        return { sound: false, reason: uploaded.error };
    }
    // waitUntilMsgSent: the answer comes once WhatsApp's server took it (ack 1+). A send WhatsApp Web refuses (a
    // field it cannot encode, for instance) stays at ack 0 or throws: then the fallback goes, with the reason in the log
    const sent = await Promise.race([
        msg.reply(sticker, null, { ...options, waitUntilMsgSent: true, extra: { stickerAudio: uploaded.stickerAudio } }),
        new Promise(r => setTimeout(() => r({ error: `no answer in ${SEND_WAIT_MS / 1000} s` }), SEND_WAIT_MS))
    ]).catch(err => ({ error: err.message }));
    if (sent?.ack >= 1) {
        printInfo(`> Sound sticker sent (${uploaded.stickerAudio.duration} s of audio)`);
        return { sound: true };
    }
    const reason = sent?.error ?? `ack ${sent?.ack ?? '?'}`;
    printError(`> Sound sticker not delivered (${reason}): the sticker and the audio as a voice note`);
    await fallback(msg, sticker, options, audio, 'refused');
    return { sound: false, reason };
}

/*
 * A sound sticker that arrives (or that you send): its audio is not in the sticker file, it is another media the
 * message points to (stickerAudio: directPath, mediaKey...). WhatsApp Web downloads and decrypts it like a voice
 * note; it is kept beside the sticker as "<sticker file>.sound.ogg", for the web (Media and the history play it).
 */
const stickerSoundFile = (file) => `${file}.sound.ogg`;

async function saveStickerSound(msg, file) {
    const { client } = require('./client');
    if (msg?.type !== 'sticker' || !file || !client.pupPage) return false;
    const data = await client.pupPage.evaluate(async (id) => {
        const { Msg } = window.require('WAWebCollections');
        const m = Msg.get(id) || (await Msg.getMessagesById([id]))?.messages?.[0];
        const audio = m?.stickerAudio ?? m?.audioMessage ?? m?.stickerAudioMessage;
        if (!audio?.directPath || !audio?.mediaKey) return null;
        const { downloadManager } = window.require('WAWebDownloadManager');
        const bytes = await downloadManager.downloadAndMaybeDecrypt({
            directPath: audio.directPath, encFilehash: audio.encFilehash, filehash: audio.filehash, mediaKey: audio.mediaKey,
            mediaKeyTimestamp: audio.mediaKeyTimestamp, type: 'ptt', signal: new AbortController().signal
        });
        return window.WWebJS.arrayBufferToBase64Async(bytes);
    }, msg.id._serialized).catch((err) => {
        printError('sound sticker: the audio could not be downloaded:', err.message);
        return null;
    });
    if (!data) return false;
    fs.writeFileSync(stickerSoundFile(file), Buffer.from(data, 'base64'));
    printInfo(`> Sound sticker: its audio kept (${path.basename(stickerSoundFile(file))})`);
    return true;
}

module.exports = { replySoundSticker, saveStickerSound, stickerSoundFile, toStickerAudio };

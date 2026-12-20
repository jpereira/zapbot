/*
 * Sound stickers (WhatsApp, Nov 2026): an animated or static sticker that plays an audio when tapped. The sticker
 * stays a WebP; the audio is uploaded on its own (encrypted, like a voice note) and goes in the sticker message as
 * stickerAudio (StickerMessage.audioMessage in the protocol). WhatsApp Web knows it (WAWebSoundStickerUtils), gated
 * per account (sound_stickers_consumption_enabled): where it is off, or the chat does not take it (a channel, the
 * Status), the sticker goes and the audio right after it, as a voice note quoting it.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MessageMedia } = require('whatsapp-web.js');

const { BIN_FFMPEG } = require('./constants');
const { printError, printInfo } = require('./log');
const { t } = require('./i18n');
const { captureOutput } = require('./util/processes');
const { httpGetSafe } = require('./util/url');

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
    return client.pupPage.evaluate(async (chatId, data, mimetype) => {
        try {
            const gating = window.require('WAWebSoundStickerGating');
            if (!gating.isSoundStickerConsumptionEnabled()) return { error: 'gating' };
            const wid = window.require('WAWebWidFactory').createWid(chatId);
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

/*
 * The sound stickers this bot sends: it has their audio in hand, so it is kept for the web without asking WhatsApp
 * Web for it. Registered before the send (the sticker may come back in message_create before the send answers):
 * the next sticker of the bot in that chat, within a minute, takes it.
 */
const PENDING_MS = 60_000;
const pendingSounds = [];
function expectSentSound(chatId, audio) {
    const now = Date.now();
    while (pendingSounds.length && pendingSounds[0].until < now) pendingSounds.shift();
    pendingSounds.push({ chatId, audio, until: now + PENDING_MS });
}
function takeSentSound(chatId) {
    const now = Date.now();
    const i = pendingSounds.findIndex(p => p.chatId === chatId && p.until >= now);
    return i < 0 ? null : pendingSounds.splice(i, 1)[0].audio;
}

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
    expectSentSound(msg.id?.remote ?? msg.from, audio);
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
 * message points to (stickerAudio: directPath, mediaKey...), encrypted like a voice note. It is downloaded and kept beside the sticker as "<sticker file>.sound.ogg", for the web (Media and the history play it).
 */
const stickerSoundFile = (file) => `${file}.sound.ogg`;

async function saveStickerSound(msg, file) {
    if (msg?.type !== 'sticker' || !file) return false;
    const keep = (audio, how) => {
        fs.writeFileSync(stickerSoundFile(file), audio);
        printInfo(`> Sound sticker: its audio kept (${how}, ${path.basename(stickerSoundFile(file))})`);
        return true;
    };
    // one this bot sent: the audio it sent
    const chatId = msg.id?.remote ?? (msg.fromMe ? msg.to : msg.from);
    const sent = msg.fromMe ? takeSentSound(chatId) : null;
    if (sent) return keep(sent, 'sent by the bot');

    const found = await downloadStickerAudio(msg.id._serialized);
    if (found?.data) return keep(found.data, 'downloaded');
    // a plain sticker has no audio (its stickerAudio is null): only a real failure is told
    if (found?.error) printError('sound sticker: the audio could not be downloaded:', found.error);
    return false;
}

/**
 * The audio a sticker points to (stickerAudio), downloaded and decrypted: { data } (Buffer), { none } (a plain
 * sticker) or { error }. id: the serialized id, or the short one of a message WhatsApp Web has loaded.
 * WhatsApp Web only tells where it is: its download manager cannot open it. The server sends octet-stream, which
 * only its "document" type takes, and that one has another key ("hmac mismatch"); "ptt" and "audio" have the right key
 * and refuse the mimetype.
 */
async function downloadStickerAudio(id) {
    const { client } = require('./client');
    if (!client.pupPage) return {}; // not connected yet: nothing to fetch
    const found = await client.pupPage.evaluate(async (id) => {
        const { Msg } = window.require('WAWebCollections');
        const m = id.includes('_') ? Msg.get(id) || (await Msg.getMessagesById([id]))?.messages?.[0] : Msg.getModelsArray().find(x => x.id?.id === id);
        if (!m) return { error: 'message not found in WhatsApp Web' };
        const isMedia = (v) => v && typeof v === 'object' && v.directPath && v.mediaKey;
        const named = ['stickerAudio', 'audioMessage', 'stickerAudioMessage', 'soundStickerAudio'].map(k => m[k] ?? m.attributes?.[k]).find(isMedia);
        // or any field of the message with media of its own (not the sticker's)
        const audio = named ?? Object.values(m.attributes ?? {}).find(v => isMedia(v) && v.directPath !== m.directPath);
        if (!audio) {
            const keys = Object.keys(m.attributes ?? m).filter(k => /audio|sound/i.test(k));
            return { none: keys.join(',') || '-' };
        }
        return { audio: { directPath: audio.directPath, mediaKey: audio.mediaKey, filehash: audio.filehash } };
    }, id).catch(err => ({ error: err.message }));
    if (!found?.audio) return found ?? {};
    try {
        return { data: await fetchStickerAudio(found.audio) };
    } catch (err) {
        return { error: err.message };
    }
}

const MEDIA_HOST = 'mmg.whatsapp.net';
const AUDIO_MAX_BYTES = 16 * 1024 * 1024;

// The encrypted file from WhatsApp's media server, opened. The path comes in the message (from whoever sent it): only
// that host is asked
async function fetchStickerAudio({ directPath, mediaKey, filehash }) {
    const url = new URL(directPath, `https://${MEDIA_HOST}`);
    if (url.origin !== `https://${MEDIA_HOST}`) throw new Error('the audio is not on the WhatsApp media server');
    const { data } = await httpGetSafe(url.href, { responseType: 'arraybuffer', timeout: 30_000, maxContentLength: AUDIO_MAX_BYTES });
    return decryptAudio(Buffer.from(data), mediaKey, filehash);
}

/*
 * WhatsApp's media encryption, with the keys of an audio: HKDF-SHA256 of the mediaKey gives the IV (16 bytes), the AES
 * key (32) and the HMAC key (32); the file is AES-256-CBC followed by the first 10 bytes of HMAC-SHA256(IV + content).
 */
function decryptAudio(file, mediaKey, filehash) {
    const keys = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(mediaKey, 'base64'), Buffer.alloc(32), 'WhatsApp Audio Keys', 112));
    const [iv, key, macKey] = [keys.subarray(0, 16), keys.subarray(16, 48), keys.subarray(48, 80)];
    const [content, mac] = [file.subarray(0, -10), file.subarray(-10)];
    const expected = crypto.createHmac('sha256', macKey).update(iv).update(content).digest().subarray(0, 10);
    if (mac.length !== 10 || !crypto.timingSafeEqual(mac, expected)) throw new Error('the audio does not match its key');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    const audio = Buffer.concat([decipher.update(content), decipher.final()]);
    if (filehash && crypto.createHash('sha256').update(audio).digest('base64') !== filehash) throw new Error('the audio does not match its hash');
    return audio;
}

/**
 * The sound stickers of the last days that came before the download worked: their audio is fetched once (the
 * ones WhatsApp Web still has loaded), so the web plays them. @returns {Promise<number>} how many were kept
 */
async function recoverStickerSounds(days = 7) {
    const { dbAll } = require('./db');
    const rows = await dbAll("SELECT id, media_path FROM messages WHERE type = 'sticker' AND has_media = 1 AND media_path IS NOT NULL AND timestamp >= ?",
        [Date.now() - days * 86_400_000]);
    let kept = 0;
    for (const { id, media_path: file } of rows) {
        if (!fs.existsSync(file) || fs.existsSync(stickerSoundFile(file))) continue;
        const found = await downloadStickerAudio(id);
        if (!found?.data) continue;
        fs.writeFileSync(stickerSoundFile(file), found.data);
        kept++;
    }
    if (kept) printInfo(`> Sound stickers: ${kept} audio(s) recovered`);
    return kept;
}

module.exports = { downloadStickerAudio, recoverStickerSounds, replySoundSticker, saveStickerSound, stickerSoundFile, toStickerAudio };

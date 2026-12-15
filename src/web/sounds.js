/*
 * The sounds of /sound in the web interface (Media → Sounds): the list, their audio, a new one from a file or a
 * recording, and the edits (name, description, cut, volume, fades, speed, reverse, restore), a copy, removing and a
 * test in your private chat (as a voice note or as a sticker with the sound). The same library the command uses
 * (src/sounds.js): what is done here, /sound and /sticker -a see at once.
 */

const fs = require('fs-extra');
const { MessageMedia } = require('whatsapp-web.js');

const { client } = require('../client');
const { printInfo } = require('../log');
const sounds = require('../sounds');
const { stickerMeta } = require('../settings');
const { replySoundSticker, toStickerAudio } = require('../soundSticker');

const MAX_UPLOAD = 25 * 1024 * 1024; // a recording or a short video; the sound keeps at most 30 s of it
const OGG_OPUS = 'audio/ogg; codecs=opus';

const fail = (error) => ({ ok: false, error });

async function listForWeb() {
    const all = await sounds.listSounds();
    return Promise.all(all.map(async (s, i) => {
        const stat = await fs.stat(s.file).catch(() => null);
        return {
            n: i + 1, name: s.name, desc: s.desc, size: stat?.size ?? 0, at: stat?.mtimeMs ?? null,
            seconds: await sounds.soundSeconds(s.file), ...(await sounds.soundEdit(s.file)),
            url: `/api/sounds/file?name=${encodeURIComponent(s.name)}&v=${Math.round(stat?.mtimeMs ?? 0)}`
        };
    }));
}

// The audio file of a sound (the original, before the edits, with original=true): { file, name } or null
async function soundFile(name, original = false) {
    const sound = await sounds.findSound(name);
    if (!sound) return null;
    const file = original && await fs.pathExists(sounds.originalOf(sound.file)) ? sounds.originalOf(sound.file) : sound.file;
    return await fs.pathExists(file) ? { file, name: `${sound.name}${original ? '-original' : ''}.ogg` } : null;
}

const seconds = (value) => (value == null || value === '' ? null : Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : NaN);

/**
 * A new sound (or a replaced one, with replace) from what the page sent: any audio or video, cut at start/end.
 * @param {Buffer} data
 */
async function addFromUpload(data, { name: soundName, desc, start, end, replace }) {
    const name = sounds.soundName(soundName);
    if (!name) return fail('name: letters, digits, _ and -, up to 32');
    if (!replace && await sounds.findSound(name)) return fail(`name: there is already a sound "${name}"`);
    const [startSec, endSec] = [seconds(start), seconds(end)];
    if (Number.isNaN(startSec) || Number.isNaN(endSec) || (endSec != null && endSec <= (startSec ?? 0))) return fail('cut: the end after the start');
    if (!data?.length) return fail('file: empty');
    let audio;
    try {
        audio = await toStickerAudio(data, { startSec, endSec });
    } catch (err) {
        return fail(`file: ${String(err.message).slice(0, 200)}`);
    }
    const { replaced } = await sounds.saveSound(name, audio, String(desc ?? '').trim().slice(0, 300) || null);
    printInfo(`[SOUND] web: ${replaced ? 'replaced' : 'saved'} "${name}"`);
    return { ok: true, name, replaced };
}

// Reads the body of the upload, up to MAX_UPLOAD
function readUpload(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_UPLOAD) {
                reject(Object.assign(new Error('too big'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

const named = async (body) => {
    const sound = await sounds.findSound(body.name);
    if (!sound) throw Object.assign(new Error(`name: no sound "${String(body.name ?? '')}"`), { user: true });
    return sound;
};
const result = (error, what) => (error === 'missing' ? fail(`name: no sound "${what}"`) : error === 'taken' ? fail('new name: there is already a sound with it') : error === 'unedited' ? fail('nothing to restore: the sound was never edited') : { ok: true });

// The test in your private chat: the sound as a voice note, or as a sticker (its name as the text) with the sound
async function sendToMe(body) {
    const sound = await named(body);
    const me = client.info?.wid?._serialized;
    if (!me) return fail('WhatsApp: not connected');
    const audio = await fs.readFile(sound.file);
    if (body.as === 'sticker') {
        const { textSticker } = require('../stickerText');
        const webp = await textSticker(sound.name, { fg: '#000000', bg: '#FFFFFF' });
        const sticker = new MessageMedia('image/webp', webp.toString('base64'), 'sticker.webp');
        const msg = { from: me, id: { remote: me }, reply: (content, _chat, options) => client.sendMessage(me, content, options) };
        const sent = await replySoundSticker(msg, sticker, { sendMediaAsSticker: true, ...stickerMeta() }, audio);
        return { ok: true, sound: sent.sound };
    }
    await client.sendMessage(me, new MessageMedia(OGG_OPUS, audio.toString('base64'), `${sound.name}.ogg`), { sendAudioAsVoice: true });
    return { ok: true };
}

const HANDLERS = {
    // name and description at once (the edit window): a new name must be free
    save: async (body) => {
        const sound = await named(body);
        const newName = body.newName == null ? sound.name : sounds.soundName(body.newName);
        if (!newName) return fail('new name: letters, digits, _ and -, up to 32');
        if (newName !== sound.name) {
            const error = await sounds.renameSound(sound.name, newName);
            if (error) return result(error, sound.name);
        }
        if (body.desc !== undefined) await sounds.describeSound(newName, String(body.desc ?? '').trim().slice(0, 300) || null);
        return { ok: true, name: newName };
    },
    edit: async (body) => {
        const sound = await named(body);
        const edit = body.edit ?? {};
        if (Number(edit.end) && Number(edit.end) <= Number(edit.start ?? 0)) return fail('cut: the end after the start');
        return result(await sounds.editSound(sound.name, edit), sound.name);
    },
    restore: async (body) => result(await sounds.restoreSound(String(body.name ?? '')), body.name),
    duplicate: async (body) => {
        const newName = sounds.soundName(body.newName);
        if (!newName) return fail('new name: letters, digits, _ and -, up to 32');
        return { ...result(await sounds.duplicateSound(String(body.name ?? ''), newName), body.name), name: newName };
    },
    delete: async (body) => (await sounds.removeSound(String(body.name ?? '')) ? { ok: true } : fail(`name: no sound "${String(body.name ?? '')}"`)),
    send: sendToMe
};

// manage({ section: 'sound', op, ... }) → the result, or { ok: false, error }
async function manageSound(op, body) {
    const handler = Object.hasOwn(HANDLERS, String(op)) ? HANDLERS[op] : null;
    if (!handler) return fail('not allowed');
    try {
        return await handler(body);
    } catch (err) {
        if (err.user) return fail(err.message);
        throw err;
    }
}

module.exports = { MAX_UPLOAD, addFromUpload, listForWeb, manageSound, readUpload, soundFile };

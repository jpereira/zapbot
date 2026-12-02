/*
 * The sound library (/sound): short sounds with a name, ready to be the sound of a sticker (/sticker -a <name>).
 * Each one is a note of the #sound tag (/notes #sound lists them too): the name is the 1st line of its text (the
 * description, when there is one, the 2nd), and the audio, already
 * as the sticker takes it (Ogg/Opus mono, at most 30 s), is its media in NOTES_DIR, so the /backup takes them.
 *
 * An edit (the web: cut, volume, fades, speed, reverse) is not destructive: the first one keeps the audio as it was
 * in "<file>.orig.ogg", and every edit starts from it, with what was asked in "<file>.edit.json"; restoring puts the
 * original back.
 */

const path = require('path');
const fs = require('fs-extra');

const { BIN_FFMPEG, BIN_FFPROBE, NOTES_DIR } = require('./constants');
const { dbAll, dbRun } = require('./db');
const { captureOutput } = require('./util/processes');

const TAG = 'sound';
const MIME = 'audio/ogg';

// "Risada" → "risada", "Jorge Lindo" → "jorge-lindo": letters, digits, _ and -, up to 32; null when it is not a name
function soundName(textAlt) {
    const name = String(textAlt ?? '').trim().replace(/\s+/g, '-').toLowerCase();
    return /^[\p{L}\p{N}_-]{1,32}$/u.test(name) ? name : null;
}

// The files beside a sound's audio: the original (before the 1st edit) and what the last edit asked
const originalOf = (file) => `${file}.orig.ogg`;
const editOf = (file) => `${file}.edit.json`;
const removeFiles = (file) => Promise.all([file, originalOf(file), editOf(file)].map(f => fs.remove(f).catch(() => {})));
const newFile = (name) => path.join(NOTES_DIR, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_sound_${name}.ogg`);

// The note's text: "name" or "name\ndescription"
const noteText = (name, desc) => (desc ? `${name}\n${desc}` : name);

// Every sound ({ id, name, desc, file }), by name
async function listSounds() {
    const rows = await dbAll('SELECT id, text, media_path FROM notes WHERE tag = ? AND media_path IS NOT NULL', [TAG]);
    return rows.map(r => {
        const [name, ...desc] = String(r.text).split('\n');
        return { id: r.id, name, desc: desc.join(' ').trim() || null, file: r.media_path };
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
}

async function findSound(nameAlt) {
    const name = soundName(nameAlt);
    return name ? (await listSounds()).find(s => s.name === name) ?? null : null;
}

/**
 * Saves (or replaces) the sound with that name.
 * @param {string} name   already a soundName()
 * @param {Buffer} audio  Ogg/Opus, from toStickerAudio()
 * @param {string|null} desc  null: a replaced sound keeps its description
 * @returns {Promise<{ replaced: boolean }>}
 */
async function saveSound(name, audio, desc = null) {
    const file = newFile(name);
    await fs.outputFile(file, audio);
    const old = await findSound(name);
    if (old) {
        await dbRun('UPDATE notes SET text = ?, media_path = ?, media_mime = ?, created_at = ? WHERE id = ?', [noteText(name, desc ?? old.desc), file, MIME, Date.now(), old.id]);
        await removeFiles(old.file);
        return { replaced: true };
    }
    await dbRun('INSERT INTO notes (text, tag, media_path, media_mime, created_at) VALUES (?, ?, ?, ?, ?)', [noteText(name, desc), TAG, file, MIME, Date.now()]);
    return { replaced: false };
}

// Removes it: false when there is none with that name
async function removeSound(nameAlt) {
    const sound = await findSound(nameAlt);
    if (!sound) return false;
    await dbRun('DELETE FROM notes WHERE id = ?', [sound.id]);
    await removeFiles(sound.file);
    return true;
}

// Renames it: 'missing' (no sound with the old name), 'taken' (the new one exists) or null (done)
async function renameSound(oldName, newName) {
    const sound = await findSound(oldName);
    if (!sound) return 'missing';
    if (sound.name !== newName && await findSound(newName)) return 'taken';
    await dbRun('UPDATE notes SET text = ? WHERE id = ?', [noteText(newName, sound.desc), sound.id]);
    return null;
}

// Sets (or, with null, removes) the description: false when there is no sound with that name
async function describeSound(nameAlt, desc) {
    const sound = await findSound(nameAlt);
    if (!sound) return false;
    await dbRun('UPDATE notes SET text = ? WHERE id = ?', [noteText(sound.name, desc), sound.id]);
    return true;
}

// A copy with another name (the audio as it is now, the description too): 'missing', 'taken' or null (done)
async function duplicateSound(nameAlt, newName) {
    const sound = await findSound(nameAlt);
    if (!sound) return 'missing';
    if (await findSound(newName)) return 'taken';
    await saveSound(newName, await fs.readFile(sound.file), sound.desc);
    return null;
}

/**
 * Edits the audio, always from the original (so a cut can be undone and widened again).
 * @param {{ start?: number, end?: number, volume?: number, fadeIn?: number, fadeOut?: number, speed?: number, reverse?: boolean }} edit
 *   start/end in seconds of the original; volume in % (100 = as it is); fades in seconds; speed 0.5 to 2
 * @returns {Promise<string|null>}  'missing', or null (done)
 */
async function editSound(nameAlt, edit) {
    const sound = await findSound(nameAlt);
    if (!sound) return 'missing';
    const original = originalOf(sound.file);
    if (!(await fs.pathExists(original))) await fs.copy(sound.file, original);
    const start = Math.max(0, Number(edit.start) || 0);
    const end = Number(edit.end) > start ? Number(edit.end) : null;
    const speed = Math.min(2, Math.max(0.5, Number(edit.speed) || 1));
    const length = Math.min(30, (end ?? start + 30) - start) / speed;
    const filters = [
        Number(edit.volume) > 0 && Number(edit.volume) !== 100 ? `volume=${Number(edit.volume) / 100}` : null,
        speed !== 1 ? `atempo=${speed}` : null,
        edit.reverse ? 'areverse' : null,
        Number(edit.fadeIn) > 0 ? `afade=t=in:st=0:d=${Number(edit.fadeIn)}` : null,
        Number(edit.fadeOut) > 0 ? `afade=t=out:st=${Math.max(0, length - Number(edit.fadeOut))}:d=${Number(edit.fadeOut)}` : null
    ].filter(Boolean);
    const out = `${sound.file}.tmp.ogg`;
    await captureOutput(BIN_FFMPEG, ['-y', '-ss', String(start), '-i', original, '-t', String(Math.min(30, (end ?? start + 30) - start)),
        ...(filters.length ? ['-af', filters.join(',')] : []), '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', out], 120_000);
    await fs.move(out, sound.file, { overwrite: true });
    await fs.writeJson(editOf(sound.file), { start, end, volume: Number(edit.volume) || 100, fadeIn: Number(edit.fadeIn) || 0, fadeOut: Number(edit.fadeOut) || 0, speed, reverse: Boolean(edit.reverse) });
    return null;
}

// Puts the original back (undoes every edit): 'missing', 'unedited' or null (done)
async function restoreSound(nameAlt) {
    const sound = await findSound(nameAlt);
    if (!sound) return 'missing';
    const original = originalOf(sound.file);
    if (!(await fs.pathExists(original))) return 'unedited';
    await fs.move(original, sound.file, { overwrite: true });
    await fs.remove(editOf(sound.file)).catch(() => {});
    return null;
}

// What the last edit asked (null: never edited), and whether the original is kept
async function soundEdit(file) {
    const edited = await fs.pathExists(originalOf(file));
    return { edited, edit: edited ? await fs.readJson(editOf(file)).catch(() => null) : null };
}

/**
 * The audio of a sound, to go in a sticker: "?" is any one of the library.
 * @returns {Promise<{ name: string, audio: Buffer }|null>}  null: no sound with that name (or an empty library)
 */
async function soundAudio(nameAlt) {
    let sound;
    if (String(nameAlt).trim() === '?') {
        const all = await listSounds();
        sound = all[Math.floor(Math.random() * all.length)];
    } else sound = await findSound(nameAlt);
    if (!sound || !(await fs.pathExists(sound.file))) return null;
    return { name: sound.name, audio: await fs.readFile(sound.file) };
}

// The length in seconds (one decimal), or null when ffprobe cannot tell
async function soundSeconds(file) {
    try {
        const out = await captureOutput(BIN_FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], 15_000);
        const seconds = Number(String(out).trim());
        return Number.isFinite(seconds) ? Math.round(seconds * 10) / 10 : null;
    } catch {
        return null;
    }
}

module.exports = {
    TAG, describeSound, duplicateSound, editSound, findSound, listSounds, newFile, originalOf, removeSound, renameSound, restoreSound,
    saveSound, soundAudio, soundEdit, soundName, soundSeconds
};

/*
 * Media → Sounds in the web interface: the /sound library listed with its audio, a new one uploaded (with the cut),
 * and the edits (name, description, audio from the original, restore), the copy, removing and the test in your
 * private chat.
 */
const bot = require('./helpers/bot');

const crypto = require('node:crypto');
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createServer, resetWeb } = bot.src('web/server');
const { processes, OTHER } = bot;

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const AUDIO = { mimetype: 'audio/ogg; codecs=opus', data: Buffer.from('ogg').toString('base64') };

/*
 * What WhatsApp Web tells of a sound sticker (stickerAudio), with its encrypted file in the simulated media server:
 * the encryption of WhatsApp, with the keys of an audio (info)
 */
let soundPath = 0;
function soundInWhatsApp(content, { info = 'WhatsApp Audio Keys', filehash } = {}) {
    const mediaKey = crypto.randomBytes(32);
    const keys = Buffer.from(crypto.hkdfSync('sha256', mediaKey, Buffer.alloc(32), info, 112));
    const cipher = crypto.createCipheriv('aes-256-cbc', keys.subarray(16, 48), keys.subarray(0, 16));
    const body = Buffer.concat([cipher.update(content), cipher.final()]);
    const mac = crypto.createHmac('sha256', keys.subarray(48, 80)).update(keys.subarray(0, 16)).update(body).digest().subarray(0, 10);
    const directPath = `/v/sound-${++soundPath}.enc?oh=1`;
    bot.network.responder('get', `https://mmg.whatsapp.net${directPath}`, Buffer.concat([body, mac]));
    return { audio: { directPath, mediaKey: mediaKey.toString('base64'), filehash: filehash ?? crypto.createHash('sha256').update(content).digest('base64') } };
}

let server;
let base;
let cookie;
before(async () => {
    server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(r => server.close(r)));
beforeEach(async () => {
    await bot.restart();
    resetWeb();
    processes.duration = 4;
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const list = async () => (await (await fetch(`${base}/api/sounds`, { headers: { cookie } })).json()).sounds;
const manage = async (body) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'sound', ...body }) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
};
const upload = (query, headers = { 'x-zapbot-upload': '1' }) => fetch(`${base}/api/sounds/upload?${new URLSearchParams(query)}`, { method: 'POST', headers: { cookie, 'content-type': 'application/octet-stream', ...headers }, body: Buffer.from('a recording') });
const ffmpegCalls = () => processes.calls.filter(c => path.basename(c.bin) === 'ffmpeg').map(c => c.args);

test('the library of /sound: listed with length, description and its audio; the same that the command sees', async () => {
    await bot.reply('/sound -a risada -d Gargalhada', { quoted: bot.createMessage({ de: OTHER.jid, type: 'ptt', media: AUDIO }) });
    const [sound] = await list();
    assert.equal(sound.name, 'risada');
    assert.equal(sound.desc, 'Gargalhada');
    assert.equal(sound.seconds, 4);
    assert.equal(sound.edited, false);
    const audio = await fetch(base + sound.url, { headers: { cookie } });
    assert.equal(audio.headers.get('content-type'), 'audio/ogg');
    assert.equal((await fetch(`${base}/api/sounds`)).status, 401, 'only logged in');
});

test('a new one from the page: the file with the cut; a taken name, a bad name and no custom header are refused', async () => {
    const r = await upload({ name: 'Jorge Lindo', desc: 'Gravado na web', start: '1.5', end: '4' });
    assert.deepEqual(await r.json(), { ok: true, name: 'jorge-lindo', replaced: false });
    const cut = ffmpegCalls().at(-1);
    assert.equal(cut[cut.indexOf('-ss') + 1], '1.5');
    assert.equal(cut[cut.indexOf('-t') + 1], '2.5');
    assert.match((await bot.reply('/sound -show jorge-lindo'))[0], /jorge-lindo.*\n_Gravado na web_/);

    assert.match((await (await upload({ name: 'jorge-lindo' })).json()).error, /already/);
    assert.equal((await (await upload({ name: 'jorge-lindo', replace: '1' })).json()).replaced, true);
    assert.match((await (await upload({ name: 'a/b' })).json()).error, /letters/);
    assert.equal((await upload({ name: 'x' }, {})).status, 400, 'without X-Zapbot-Upload (a cross-site form) it is refused');
});

test('edits: name and description; the audio always from the original (kept), restore; copy; remove; test in the private chat', async () => {
    await upload({ name: 'grito' });
    assert.equal((await manage({ op: 'save', name: 'grito', newName: 'Berro', desc: 'Grito de guerra' })).body.name, 'berro');

    await manage({ op: 'edit', name: 'berro', edit: { start: 1, end: 3, volume: 150, fadeIn: 0.5, fadeOut: 0.5, speed: 1.5, reverse: true } });
    const args = ffmpegCalls().at(-1);
    assert.ok(args[args.indexOf('-i') + 1].endsWith('.orig.ogg'), 'from the original');
    assert.match(args[args.indexOf('-af') + 1], /^volume=1\.5,atempo=1\.5,areverse,afade=t=in:st=0:d=0\.5,afade=t=out:st=[\d.]+:d=0\.5$/);
    let [sound] = await list();
    assert.equal(sound.edited, true);
    assert.deepEqual(sound.edit, { start: 1, end: 3, volume: 150, fadeIn: 0.5, fadeOut: 0.5, speed: 1.5, reverse: true });
    assert.equal((await fetch(`${base}/api/sounds/file?name=berro&original=1`, { headers: { cookie } })).status, 200);
    assert.match((await manage({ op: 'edit', name: 'berro', edit: { start: 3, end: 1 } })).body.error, /end after the start/);

    assert.equal((await manage({ op: 'restore', name: 'berro' })).body.ok, true);
    [sound] = await list();
    assert.equal(sound.edited, false);
    assert.match((await manage({ op: 'restore', name: 'berro' })).body.error, /never edited/);

    assert.equal((await manage({ op: 'duplicate', name: 'berro', newName: 'berro-2' })).body.name, 'berro-2');
    assert.deepEqual((await list()).map(s => [s.name, s.desc]), [['berro', 'Grito de guerra'], ['berro-2', 'Grito de guerra']]);
    assert.match((await manage({ op: 'duplicate', name: 'berro', newName: 'berro-2' })).body.error, /already/);

    const before = bot.client.sent.length;
    assert.equal((await manage({ op: 'send', name: 'berro', as: 'voice' })).body.ok, true);
    const voice = bot.client.sent.slice(before).at(-1);
    assert.equal(voice.chatId ?? voice.chat ?? bot.OWNER.jid, bot.OWNER.jid);
    assert.equal(voice.options.sendAudioAsVoice, true);

    const { file } = await bot.src('sounds').findSound('berro-2');
    assert.equal((await manage({ op: 'delete', name: 'berro-2' })).body.ok, true);
    assert.ok(!fs.existsSync(file));
    assert.match((await manage({ op: 'delete', name: 'berro-2' })).body.error, /no sound/);
});

test('a sound sticker that arrives: its audio kept beside it, played in Media and in the history, removed with it', async () => {
    const STICKER = { mimetype: 'image/webp', data: Buffer.from('webp').toString('base64') };
    bot.client.pupPage = { evaluate: async () => soundInWhatsApp('opus audio') };
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    delete bot.client.pupPage;
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));

    const gallery = await (await fetch(`${base}/api/gallery?kind=sticker`, { headers: { cookie } })).json();
    const [withSound, without] = [gallery.items.find(i => i.sound), gallery.items.find(i => !i.sound)];
    assert.ok(withSound && without, 'one with its sound, the other a plain sticker');
    const audio = await fetch(base + withSound.sound, { headers: { cookie } });
    assert.equal(audio.headers.get('content-type'), 'audio/ogg');
    assert.equal(await audio.text(), 'opus audio');

    const history = await (await fetch(`${base}/api/messages?chat=${encodeURIComponent(withSound.chat)}`, { headers: { cookie } })).json();
    assert.equal(history.messages.find(m => m.id === withSound.id)?.media.sound, withSound.sound);

    const file = (await bot.dbGet('SELECT media_path FROM messages WHERE id = ?', [withSound.id])).media_path;
    assert.ok(fs.existsSync(`${file}.sound.ogg`));
    await fetch(`${base}/api/manage`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ section: 'gallery', op: 'delete', ids: [withSound.id] }) });
    assert.ok(!fs.existsSync(`${file}.sound.ogg`), 'freeing the sticker frees its sound');
});

test('Media → Stickers: all, only the ones with sound, only the silent ones (with the counts)', async () => {
    const STICKER = { mimetype: 'image/webp', data: Buffer.from('webp').toString('base64') };
    bot.client.pupPage = { evaluate: async () => soundInWhatsApp('opus audio') };
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    delete bot.client.pupPage;
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    const get = async (sound) => (await fetch(`${base}/api/gallery?kind=sticker&sound=${sound}`, { headers: { cookie } })).json();
    const all = await get('');
    assert.deepEqual(all.stickers, { all: 3, withSound: 1, withoutSound: 2 });
    assert.equal(all.items.length, 3);
    assert.deepEqual((await get('with')).items.map(i => Boolean(i.sound)), [true]);
    assert.deepEqual((await get('without')).items.map(i => Boolean(i.sound)), [false, false]);
});

test('the sound stickers that came before the download worked get their audio once (recoverStickerSounds)', async () => {
    const STICKER = { mimetype: 'image/webp', data: Buffer.from('webp').toString('base64') };
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    await bot.deliver(bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER }));
    let asked = 0;
    // the first one has audio, the second is a plain sticker
    bot.client.pupPage = { evaluate: async () => (asked++ === 0 ? soundInWhatsApp('late audio') : { none: '-' }) };
    const { recoverStickerSounds } = bot.src('soundSticker');
    assert.equal(await recoverStickerSounds(), 1);
    assert.equal(await recoverStickerSounds(), 0, 'the plain one is asked again, the recovered one is not');
    assert.equal(asked, 3);
    delete bot.client.pupPage;
});

test('a deleted sound sticker in Show plays its sound too', async () => {
    const STICKER = { mimetype: 'image/webp', data: Buffer.from('webp').toString('base64') };
    bot.client.pupPage = { evaluate: async () => soundInWhatsApp('opus audio') };
    const msg = bot.createMessage({ de: OTHER.jid, type: 'sticker', media: STICKER });
    await bot.deliver(msg);
    delete bot.client.pupPage;
    await bot.dbRun('UPDATE messages SET revoked = 1, revoked_at = ? WHERE type = ?', [Date.now(), 'sticker']);
    const show = await (await fetch(`${base}/api/show/items?kind=deleted`, { headers: { cookie } })).json();
    const item = show.items.find(i => i.type === 'sticker');
    assert.ok(item?.sound, 'the deleted sticker has its sound');
    assert.equal(await (await fetch(base + item.sound, { headers: { cookie } })).text(), 'opus audio');
});

test('a sound sticker the bot sends keeps the audio it sent (WhatsApp Web is not asked for it)', async () => {
    const { replySoundSticker, saveStickerSound } = bot.src('soundSticker');
    const CHAT = '120363000000000999@g.us';
    bot.client.pupPage = { evaluate: async () => ({ stickerAudio: { directPath: '/v/x', mediaKey: 'k', duration: 2 } }) };
    const msg = { id: { remote: CHAT }, from: CHAT, reply: async () => ({ ack: 1 }) };
    assert.equal((await replySoundSticker(msg, 'webp', {}, Buffer.from('the sent audio'))).sound, true);
    delete bot.client.pupPage;

    const file = path.join(bot.src('constants').MEDIA_DIR, `sent-${Date.now()}.webp`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'webp');
    assert.equal(await saveStickerSound({ type: 'sticker', fromMe: true, id: { remote: CHAT, _serialized: 'true_x' } }, file), true);
    assert.equal(fs.readFileSync(`${file}.sound.ogg`, 'utf8'), 'the sent audio');
    assert.equal(await saveStickerSound({ type: 'sticker', fromMe: true, id: { remote: CHAT, _serialized: 'true_y' } }, `${file}2`), false, 'taken once');
    fs.rmSync(file, { force: true });
    fs.rmSync(`${file}.sound.ogg`, { force: true });
});

test('the audio of a sound sticker: opened with the audio key; another key, another content or another server is refused', async () => {
    const { downloadStickerAudio } = bot.src('soundSticker');
    const ask = async (found) => {
        bot.client.pupPage = { evaluate: async () => found };
        try {
            return await downloadStickerAudio('ABC');
        } finally {
            delete bot.client.pupPage;
        }
    };
    assert.equal((await ask(soundInWhatsApp('opus audio'))).data.toString(), 'opus audio');
    assert.match((await ask(soundInWhatsApp('x', { info: 'WhatsApp Document Keys' }))).error, /does not match its key/);
    assert.match((await ask(soundInWhatsApp('x', { filehash: 'other' }))).error, /does not match its hash/);
    assert.deepEqual(await ask({ none: '-' }), { none: '-' });

    const calls = bot.network.calls.length;
    for (const directPath of ['https://evil.example/a', '//evil.example/a', 'http://mmg.whatsapp.net/a']) {
        assert.match((await ask({ audio: { directPath, mediaKey: 'AA==' } })).error, /not on the WhatsApp media server/);
    }
    assert.equal(bot.network.calls.length, calls, 'nothing was asked to another server');
});

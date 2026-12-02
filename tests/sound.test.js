/*
 * /sound: the sound library (save, list, play, remove, rename), and /sticker -a <name> using it.
 */
const bot = require('./helpers/bot');

const fs = require('fs');
const path = require('path');
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { OTHERAlt, processes, client } = bot;
const AUDIO = { mimetype: 'audio/ogg; codecs=opus', data: Buffer.from('ogg').toString('base64') };
const STICKER_AUDIO = { directPath: '/v/t62/x', mediaKey: 'a'.repeat(44), filehash: 'h', encFilehash: 'e', size: 9, mimetype: 'audio/ogg; codecs=opus', duration: 2 };
const voiceNote = () => bot.createMessage({ de: OTHERAlt.jid, type: 'ptt', media: AUDIO });
const ffmpegCalls = () => processes.calls.filter(c => path.basename(c.bin) === 'ffmpeg').map(c => c.args);
const isSticker = (m) => m.options?.sendMediaAsSticker === true;

beforeEach(async () => {
    await bot.restart();
    processes.duration = 4;
});
afterEach(() => { delete client.pupPage; });

describe('/sound: saving and managing', () => {
    test('replying to a voice note: saves it (as the sticker sound), lists it and plays it', async () => {
        assert.match((await bot.replyAlt('/sound'))[0], /Nenhum som salvo/);
        assert.equal((await bot.replyAlt('/sound -a Risada', { quoted: voiceNote() }))[0], '🔊 Som "risada" salvo. Use com /sticker -a risada');
        assert.ok(ffmpegCalls().some(a => a.includes('libopus')), 'converted to Ogg/Opus once, when saved');

        const [list] = await bot.replyAlt('/sound -l');
        assert.match(list, /^🔊 \*SONS\* \(1\)\n\n1\. risada · 4s\n\n💡 \*Dicas\*/);
        assert.equal((await bot.replyAlt('/sound'))[0], list);

        const [voice] = await bot.execute('/sound risada');
        assert.equal(voice.options.sendAudioAsVoice, true);
        assert.match((await bot.replyAlt('/sound nada'))[0], /Nenhum som "nada"/);
    });

    test('the same name replaces it; -ss/-es cut it; -mv renames; -rm removes (and its file)', async () => {
        await bot.replyAlt('/sound -a grito', { quoted: voiceNote() });
        assert.equal((await bot.replyAlt('/sound -a grito -ss 3 -es 1:07', { quoted: voiceNote() }))[0], '🔊 Som "grito" substituído. Use com /sticker -a grito');
        const cut = ffmpegCalls().at(-1);
        assert.equal(cut[cut.indexOf('-ss') + 1], '3');
        assert.equal(cut[cut.indexOf('-t') + 1], '30', 'at most the 30 s of a sticker sound');
        assert.match((await bot.replyAlt('/sound -a x -ss 9 -es 2', { quoted: voiceNote() }))[0], /-es depois do -ss/);

        const { file } = await bot.src('sounds').findSound('grito');
        assert.equal((await bot.replyAlt('/sound -mv grito berro'))[0], '🔊 Som "grito" agora é "berro".');
        await bot.replyAlt('/sound -a outro', { quoted: voiceNote() });
        assert.match((await bot.replyAlt('/sound -mv berro outro'))[0], /Já existe um som "outro"/);
        assert.equal((await bot.replyAlt('/sound -rm berro'))[0], '🗑️ Som "berro" removido.');
        assert.ok(!fs.existsSync(file), 'the file goes away too');
        assert.match((await bot.replyAlt('/sound -rm berro'))[0], /Nenhum som "berro"/);
    });

    test('a name with spaces: its words joined by "-", to save, play and remove', async () => {
        assert.equal((await bot.replyAlt('/sound -add Jorge Lindo', { quoted: voiceNote() }))[0], '🔊 Som "jorge-lindo" salvo. Use com /sticker -a jorge-lindo');
        assert.equal((await bot.execute('/sound Jorge Lindo'))[0].options.sendAudioAsVoice, true);
        assert.equal((await bot.replyAlt('/sound -rm Jorge Lindo'))[0], '🗑️ Som "jorge-lindo" removido.');
    });

    test('-show: the audio file (not a voice note), with name, length and description; by the no. of the list too', async () => {
        await bot.replyAlt('/sound -a grito -d Grito de guerra', { quoted: voiceNote() });
        await bot.replyAlt('/sound -a risada', { quoted: voiceNote() });
        const [text, file] = await bot.execute('/sound -show 1');
        assert.equal(text.text, '🔊 *grito* · 4s\n_Grito de guerra_');
        assert.equal(file.options.sendAudioAsVoice, undefined, 'a file, not a voice note');
        assert.equal((await bot.execute('/sound -s risada'))[0].text, '🔊 *risada* · 4s');
        assert.equal((await bot.execute('/sound 2'))[0].options.sendAudioAsVoice, true, '/sound <no.> plays it');
        assert.match((await bot.replyAlt('/sound -show 9'))[0], /Nenhum som "9"/);
    });

    test('a bad name, no audio, and a user who is not an admin', async () => {
        assert.match((await bot.replyAlt('/sound -a a/b', { quoted: voiceNote() }))[0], /letras, números, _ e -/);
        assert.match((await bot.replyAlt('/sound -a risada'))[0], /Responda a um áudio/);
        // /sound is for admins: a user does not run it (nor gets an answer, like any command above their level)...
        await bot.setSetting('bot.users', [OTHERAlt.user]);
        assert.deepEqual(await bot.replyAlt('/sound -l', { de: OTHERAlt.jid }), []);
    });

    test('a pipe: /tts ... | /sound -a name', async () => {
        const r = await bot.replyAlt('/tts pega e mama | /sound -a mama');
        assert.equal(r.at(-1), '🔊 Som "mama" salvo. Use com /sticker -a mama');
        assert.equal(processes.spoken, 'pega e mama');
    });

    test('a link: its audio through /get -audio, with the cut', async () => {
        const r = await bot.replyAlt('/sound -a tema http://8.8.8.8/video -ss 1:02 -es 1:08');
        assert.equal(r.at(-1), '🔊 Som "tema" salvo. Use com /sticker -a tema');
        assert.ok(processes.calls.some(c => path.basename(c.bin) === 'yt-dlp'), 'downloaded like /get');
    });
});

describe('/sticker -a <name>: a sound of the library', () => {
    test('a user (not an admin) uses a saved sound in /sticker', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        await bot.replyAlt('/sound -a risada', { quoted: voiceNote() });
        await bot.setSetting('bot.users', [OTHERAlt.user]);
        const r = await bot.execute('/sticker -txt oi -a risada', { de: OTHERAlt.jid });
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });

    beforeEach(async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        await bot.replyAlt('/sound -a risada', { quoted: voiceNote() });
    });

    test('a text sticker with the saved sound, the name is not part of the text', async () => {
        const opus = () => ffmpegCalls().filter(a => a.includes('libopus')).length;
        const before = opus();
        const r = await bot.execute('/sticker -txt Fodase! -a risada');
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
        assert.equal(opus(), before, 'the audio is not converted again');
        assert.ok(require('sharp').inputs.some(i => JSON.stringify(i).includes('Fodase!') && !JSON.stringify(i).includes('risada')));
    });

    test('-a ? picks one of them; an unknown name says so; with another sound, one per sticker', async () => {
        assert.ok((await bot.execute('/sticker -a ? -txt oi')).find(isSticker).options.extra.stickerAudio);
        assert.match((await bot.replyAlt('/sticker -txt oi -a nada'))[0], /Nenhum som "nada"/);
        assert.match((await bot.replyAlt('/sticker -txt oi -a risada -tts olá'))[0], /Um som por figurinha/);
    });

    test('-a alone (no name) is still the sound of the video', async () => {
        const r = await bot.execute('/sticker http://8.8.8.8/video -ss 1 -es 3 -a');
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });
});

describe('/sound -d: the description', () => {
    test('set, show, in the list, kept when replaced or renamed, removed; on save too', async () => {
        await bot.replyAlt('/sound -a risada', { quoted: voiceNote() });
        assert.match((await bot.replyAlt('/sound -d risada'))[0], /risada: sem descrição/);
        assert.equal((await bot.replyAlt('/sound -d risada Gargalhada do Zé -ss 3'))[0], '🔊 Descrição de "risada": _Gargalhada do Zé -ss 3_', 'the rest of the line is the text');
        assert.equal((await bot.replyAlt('/sound -desc risada'))[0], '🔊 risada: _Gargalhada do Zé -ss 3_');
        await bot.replyAlt('/sound -a risada', { quoted: voiceNote() });
        await bot.replyAlt('/sound -mv risada gargalhada');
        assert.match((await bot.replyAlt('/sound -l'))[0], /1\. gargalhada · 4s · _Gargalhada do Zé -ss 3_/);
        assert.equal((await bot.replyAlt('/sound -d gargalhada -rm'))[0], '🔊 Descrição de "gargalhada" removida.');
        assert.match((await bot.replyAlt('/sound -l'))[0], /1\. gargalhada · 4s\n/);

        assert.match((await bot.replyAlt('/sound -a grito -ss 1 -d Grito de guerra', { quoted: voiceNote() }))[0], /Som "grito" salvo/);
        assert.equal((await bot.replyAlt('/sound -d grito'))[0], '🔊 grito: _Grito de guerra_');
        const cut = ffmpegCalls().at(-1);
        assert.equal(cut[cut.indexOf('-ss') + 1], '1', 'the options before -d still count');
        assert.match((await bot.replyAlt('/notes #sound'))[0], /grito/);
    });

    test('an unknown sound', async () => {
        assert.match((await bot.replyAlt('/sound -d nada Texto'))[0], /Nenhum som "nada"/);
    });
});

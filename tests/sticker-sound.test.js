/*
 * Sound stickers: /sticker with -tts (the local voice), -audio (the sound of the video) or a replied/piped audio.
 * Where WhatsApp Web takes it (WAWebSoundStickerGating), one sticker with stickerAudio; otherwise the sticker and
 * the audio right after it, as a voice note.
 */
const bot = require('./helpers/bot');

const path = require('path');
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { OTHERAlt, processes, client, network } = bot;
const URL = 'http://8.8.8.8/video';

const STICKER_AUDIO = { directPath: '/v/t62/x', mediaKey: 'a'.repeat(44), filehash: 'h', encFilehash: 'e', size: 9, mimetype: 'audio/ogg; codecs=opus', duration: 2 };
const isSticker = (m) => m.options?.sendMediaAsSticker === true;
const isVoice = (m) => m.options?.sendAudioAsVoice === true;
const ffmpegCalls = () => processes.calls.filter(c => path.basename(c.bin) === 'ffmpeg').map(c => c.args);

beforeEach(async () => {
    await bot.restart();
    bot.src('soundSticker'); // loaded, so the "once" notice starts fresh per file
});
afterEach(() => { delete client.pupPage; });

describe('WhatsApp takes sound stickers', () => {
    beforeEach(() => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
    });

    test('-txt and -tts: one text sticker with the spoken audio in it (stickerAudio), each part where the other starts', async () => {
        const r = await bot.execute('/sticker -txt Fodaseeere -tts pega e mama');
        assert.equal(processes.spoken, 'pega e mama', 'the -tts text, without the -txt one');
        const stickers = r.filter(isSticker);
        assert.equal(stickers.length, 1);
        assert.deepEqual(stickers[0].options.extra.stickerAudio, STICKER_AUDIO);
        assert.equal(r.filter(isVoice).length, 0, 'no separate voice note');
        assert.ok(ffmpegCalls().some(a => a.includes('libopus')), 'the audio as Ogg/Opus');
        assert.ok(bot.logs.some(l => /text sticker with audio/.test(l)));
    });

    test('-tts before -txt, and -txt with "-tts" inside quotes stays text', async () => {
        await bot.execute('/sticker -tts olha só -txt KKK');
        assert.equal(processes.spoken, 'olha só');
        processes.spoken = null;
        const r = await bot.execute('/sticker -txt "use -tts aqui"');
        assert.equal(processes.spoken, null, 'nothing spoken: -tts was text');
        assert.equal(r.filter(isSticker)[0].options.extra, undefined);
    });

    test('a link with -tts: the words of -tts are not the link; the media sticker goes with the audio', async () => {
        const r = await bot.execute(`/sticker ${URL} -ss 1 -es 3 -tts olha isso`);
        assert.equal(processes.spoken, 'olha isso');
        const sticker = r.find(isSticker);
        assert.ok(sticker.options.extra.stickerAudio);
        assert.ok(bot.logs.some(l => /as a sticker with audio to/.test(l)));
    });

    test('-audio: the sound of the video itself, from the same cut', async () => {
        const r = await bot.execute(`/sticker ${URL} -ss 1 -es 3 -audio`);
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
        const sound = ffmpegCalls().find(a => a.includes('libopus'));
        assert.ok(sound && sound.includes('-t'), 'the audio of the video, cut');
        assert.equal(processes.spoken ?? null, null, 'nothing spoken');
    });

    test('a pipe: /tts ... | /sticker -txt ...', async () => {
        const r = await bot.execute('/tts pega e mama | /sticker -txt Fodase!');
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });

    test('replying to a voice note with -txt: the replied audio is the sound', async () => {
        const audio = { mimetype: 'audio/ogg; codecs=opus', data: Buffer.from('ogg').toString('base64') };
        const r = await bot.execute('/sticker -txt KKK', { quoted: bot.createMessage({ de: OTHERAlt.jid, type: 'ptt', media: audio }) });
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });
});

describe('-tts with the /tts options: -gpt is ChatGPT\'s voice', () => {
    beforeEach(() => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
    });

    test('-gpt -v onyx: v1/audio/speech speaks it (not Piper), the text is the sticker\'s too', async () => {
        await bot.setSetting('gpt.api.key', 'sk-teste');
        network.responder('post', 'api.openai.com/v1/audio/speech', Buffer.from('OGGDATA'));
        const r = await bot.execute('/sticker -tts -gpt -v onyx Eita, ui! poxa, ain noffaaaaa!');
        assert.equal(processes.spoken ?? null, null, 'not the local voice');
        const call = network.calls.find(c => c.url.endsWith('/v1/audio/speech'));
        assert.equal(call.cfg.body.input, 'Eita, ui! poxa, ain noffaaaaa!');
        assert.equal(call.cfg.body.voice, 'onyx');
        assert.equal(r.filter(isSticker).length, 1);
    });

    test('-gpt with no key, or for a user with no limit: refused, nothing is spoken', async () => {
        assert.match((await bot.replyAlt('/sticker -tts -gpt oi'))[0], /API key da OpenAI não encontrada/);
        await bot.setSetting('gpt.api.key', 'sk-teste');
        await bot.setSetting('bot.users', [OTHERAlt.user]);
        await bot.setSetting('bot.users.cmds', [`${OTHERAlt.user}=/sticker`]);
        assert.match((await bot.replyAlt('/sticker -tts -gpt oi', { de: OTHERAlt.jid }))[0], /limite|admin/i);
        assert.ok(!network.calls.some(c => c.url.endsWith('/v1/audio/speech')));
    });
});

describe('where WhatsApp does not take it yet', () => {
    test('the sticker, then the audio as a voice note, and once why', async () => {
        client.pupPage = { evaluate: async () => ({ error: 'gating' }) };
        const r = await bot.execute('/sticker -txt Fodase -tts pega e mama');
        const iSticker = r.findIndex(isSticker);
        const iVoice = r.findIndex(isVoice);
        assert.ok(iSticker >= 0 && iVoice > iSticker, 'the sticker first, the voice note after it');
        assert.equal(r[iSticker].options.extra, undefined);
        assert.ok(r.some(m => /ainda não liberada/.test(m.text ?? '')));
        const again = await bot.execute('/sticker -txt Fodase -tts de novo');
        assert.ok(!again.some(m => /ainda não liberada/.test(m.text ?? '')), 'the reason only once');
    });
});

describe('WhatsApp Web takes it but does not deliver it', () => {
    test('ack 0: the log says so and the sticker and the voice note go instead', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        client.ackOf = (sent) => (sent.options?.extra?.stickerAudio ? 0 : 1);
        try {
            const r = await bot.execute('/sticker -txt Fodase -tts pega e mama', { expectedError: true });
            const stickers = r.filter(isSticker);
            assert.equal(stickers.length, 2, 'the one with sound (not delivered) and the plain one');
            assert.equal(stickers[1].options.extra, undefined);
            assert.ok(r.some(isVoice));
            assert.ok(bot.logs.some(l => /Sound sticker not delivered \(ack 0\)/.test(l)));
        } finally {
            delete client.ackOf;
        }
    });
});

describe('the mistakes', () => {
    test('-tts without text, two sounds, -audio with -txt, a replied audio with no image', async () => {
        assert.match((await bot.replyAlt('/sticker -txt KKK -tts'))[0], /precisa do texto/);
        assert.match((await bot.replyAlt(`/sticker ${URL} -audio -tts oi`))[0], /Um som por figurinha/);
        assert.match((await bot.replyAlt('/sticker -audio -txt KKK'))[0], /não combina com o -txt/);
        const audio = { mimetype: 'audio/ogg; codecs=opus', data: Buffer.from('ogg').toString('base64') };
        assert.match((await bot.replyAlt('/sticker', { quoted: bot.createMessage({ de: OTHERAlt.jid, type: 'ptt', media: audio }) }))[0], /falta a imagem/);
    });
});

describe('-a, the short of -audio', () => {
    test('/sticker <url> -a: the sound of the video, the same as -audio', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const r = await bot.execute(`/sticker ${URL} -ss 1 -es 3 -a`);
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });
});

describe('replying to a text: an empty -txt and -tts take it', () => {
    const replyingText = (text) => ({ quoted: bot.createMessage({ de: OTHERAlt.jid, text }) });

    test('/sticker -txt -tts: the replied text is the sticker and the sound', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const r = await bot.execute('/sticker -txt -tts', replyingText('Lourival Maromba!'));
        assert.equal(processes.spoken, 'Lourival Maromba!');
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });

    test('/sticker -txt only: the replied text becomes the sticker, with no sound', async () => {
        const r = await bot.execute('/sticker -txt', replyingText('Bom dia!'));
        const sticker = r.find(isSticker);
        assert.ok(sticker);
        assert.equal(sticker.options.extra, undefined);
        assert.equal(processes.spoken ?? null, null);
    });

    test('a typed text still wins: -txt typed and an empty -tts speaks the replied one', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        await bot.execute('/sticker -txt KKK -tts', replyingText('o que foi dito'));
        assert.equal(processes.spoken, 'o que foi dito');
    });

    test('a piped text: /cmd ... | /sticker -txt -tts', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const r = await bot.execute('/calc 2+2 | /sticker -txt -tts');
        assert.ok(processes.spoken);
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
    });
});

describe('-tts with no image: the spoken text is also the sticker', () => {
    test('/sticker -tts pega e mama, and /sticker -tts replying to a text', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const typed = await bot.execute('/sticker -tts pega e mama');
        assert.equal(processes.spoken, 'pega e mama');
        assert.ok(typed.find(isSticker).options.extra.stickerAudio);
        const replied = await bot.execute('/sticker -tts', { quoted: bot.createMessage({ de: OTHERAlt.jid, text: 'Fodase!' }) });
        assert.equal(processes.spoken, 'Fodase!');
        assert.ok(replied.find(isSticker).options.extra.stickerAudio);
    });
});

describe('replying to a photo', () => {
    const photo = { mimetype: 'image/jpeg', data: Buffer.from('jpg').toString('base64') };
    const replyingPhoto = () => ({ quoted: bot.createMessage({ de: OTHERAlt.jid, type: 'image', media: photo }) });

    test('/sticker -tts frase: the sticker of the photo with the spoken audio (the photo is the image, not the text)', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const r = await bot.execute('/sticker -tts olha essa foto', replyingPhoto());
        assert.equal(processes.spoken, 'olha essa foto');
        const sticker = r.find(isSticker);
        assert.equal(Buffer.from(sticker.content.data, 'base64').toString(), 'webp-enquadrado', 'the photo, framed');
        assert.ok(sticker.options.extra.stickerAudio);
    });

    test('-audio on a photo: it has no sound to take', async () => {
        const r = await bot.replyAlt('/sticker -a', replyingPhoto());
        assert.match(r.at(-1), /❌/);
        assert.ok(!r.some(m => /webp/.test(m ?? '')));
    });
});

describe('-tts takes the /tts options: everything after it is a /tts line', () => {
    const ttsArgs = () => processes.calls.filter(c => (c.args ?? []).some(a => /tts\.py$/.test(a))).at(-1)?.args ?? [];

    test('-v cadu -sp 120: the voice and the speed of /tts (not the -v of /sticker), the text without them', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const r = await bot.execute('/sticker -txt Fodase! -tts -v cadu -sp 120 pega e mama');
        assert.equal(processes.spoken, 'pega e mama');
        const a = ttsArgs();
        assert.equal(a[a.indexOf('--voice') + 1], 'pt_BR-cadu-medium');
        assert.equal(a[a.indexOf('--speed') + 1], '1.2');
        assert.ok(r.find(isSticker).options.extra.stickerAudio);
        assert.ok(!r.some(m => /Verbose/.test(m.text ?? '')), 'the -v was the voice');
    });

    test('a photo that came in a pipe (/profile | ...) with the /tts options', async () => {
        client.pupPage = { evaluate: async () => ({ stickerAudio: STICKER_AUDIO }) };
        const photo = { mimetype: 'image/jpeg', data: Buffer.from('jpg').toString('base64') };
        const r = await bot.execute('/sticker -tts -v cadu -sp 120 pega e mama', { quoted: bot.createMessage({ de: OTHERAlt.jid, type: 'image', media: photo }) });
        assert.equal(processes.spoken, 'pega e mama');
        const sticker = r.find(isSticker);
        assert.equal(Buffer.from(sticker.content.data, 'base64').toString(), 'webp-enquadrado');
        assert.ok(sticker.options.extra.stickerAudio);
    });

    test('a voice that does not exist is told before anything is made', async () => {
        const [reply] = await bot.replyAlt('/sticker -txt KKK -tts -v naoexiste oi');
        assert.match(reply, /naoexiste/);
        assert.equal(processes.spoken ?? null, null);
    });
});

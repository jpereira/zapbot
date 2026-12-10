/*
 * /bot +f|-f (bot.forward): every message the bot receives also goes to a destination, with a prefix of who sent it;
 * to an email, the messages queue and go together in one email.
 */
const bot = require('./helpers/bot');
const forward = require('../src/botForward');

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { GROUP, OTHER, emails } = bot;
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano' };
const ENV = {
    QRCODE_EMAIL_SMTP_HOST: 'smtp.exemplo.com', QRCODE_EMAIL_SMTP_USER: 'bot@exemplo.com',
    QRCODE_EMAIL_SMTP_FROM: 'ZapBot <bot@exemplo.com>', QRCODE_EMAIL_SMTP_TO: 'Eu <eu@exemplo.com>', QRCODE_EMAIL_SMTP_ANTIPHISHING: 'Frase42'
};

beforeEach(async () => {
    await bot.restart();
    forward.reset();
    await bot.dbRun('DELETE FROM forward_log');
    bot.createContact(CICLANO.jid, CICLANO.name);
    Object.assign(process.env, ENV);
});
afterEach(() => {
    forward.reset();
    for (const k of Object.keys(ENV)) delete process.env[k];
});

// What went to a chat (the forwarding does not hold the message: a few turns of the loop)
async function sentTo(chatId, before) {
    for (let i = 0; i < 50; i++) await new Promise(setImmediate);
    return bot.client.sent.slice(before).filter(e => e.chatId === chatId).map(e => bot.text(e.content));
}

test('+f: a private message goes to the destination with the prefix; a group one does not; -f stops', async () => {
    assert.match((await bot.reply('/bot +f /Ciclano/'))[0], /encaminho para .*Ciclano.*privados/);
    assert.deepEqual(bot.getSetting('bot.forward'), [CICLANO.jid]);
    assert.match((await bot.reply('/bot +f /Ciclano/'))[0], /Já encaminho/);

    let before = bot.client.sent.length;
    await bot.reply('oi, tudo bem?', { chat: OTHER.jid, de: OTHER.jid });
    const [got] = await sentTo(CICLANO.jid, before);
    assert.match(got, new RegExp(`^↪️ \\*.+\\* \\(\\+${OTHER.jid.split('@')[0]}\\) · privado\\noi, tudo bem\\?$`));

    before = bot.client.sent.length;
    await bot.reply('no grupo', { chat: GROUP, de: OTHER.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), [], 'a group needs -in');

    assert.match((await bot.reply('/bot +f list'))[0], /Encaminhando para\*\n👤 Ciclano \(privados\)/);
    assert.match((await bot.reply('/bot -f /Ciclano/'))[0], /Parei de encaminhar/);
    assert.deepEqual(bot.getSetting('bot.forward'), []);
    assert.match((await bot.reply('/bot +f list'))[0], /Não encaminho para ninguém/);
});

test('+f -in <group>: that group too, with its name in {chat}; -f all stops everything', async () => {
    await bot.reply(`/bot +f /Ciclano/ -in ${GROUP}`);
    assert.deepEqual(bot.getSetting('bot.forward'), [`${CICLANO.jid}|${GROUP}`]);
    let before = bot.client.sent.length;
    await bot.reply('no grupo', { chat: GROUP, de: OTHER.jid });
    const [got] = await sentTo(CICLANO.jid, before);
    assert.match(got, /· 👥 .+\nno grupo$/);

    before = bot.client.sent.length;
    await bot.reply('privado', { chat: OTHER.jid, de: OTHER.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), [], 'only that group, not the private chats');

    assert.match((await bot.reply('/bot -f all'))[0], /Parei de encaminhar para todos/);
    assert.deepEqual(bot.getSetting('bot.forward'), []);
});

test('never forwarded: the owner\'s own, the destination\'s own (no loop) and the ignored chats', async () => {
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    let before = bot.client.sent.length;
    await bot.reply('minha mensagem', { chat: OTHER.jid });
    await bot.reply('do próprio destino', { chat: CICLANO.jid, de: CICLANO.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), []);

    await bot.setSetting('bot.ignore', [OTHER.jid]);
    before = bot.client.sent.length;
    await bot.reply('ignorado', { chat: OTHER.jid, de: OTHER.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), []);
});

test('the prefix: {time} and the others; off sends only the message', async () => {
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    await bot.setSetting('bot.forward.prefix', '[{chat} {number} {time}]');
    let before = bot.client.sent.length;
    await bot.reply('a', { chat: OTHER.jid, de: OTHER.jid });
    assert.match((await sentTo(CICLANO.jid, before))[0], new RegExp(`^\\[privado ${OTHER.jid.split('@')[0]} \\d\\d:\\d\\d\\]\\na$`));

    await bot.setSetting('bot.forward.prefix', 'off');
    before = bot.client.sent.length;
    await bot.reply('b', { chat: OTHER.jid, de: OTHER.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), ['b']);
});

test('over bot.forward.maxPerMinute a minute from one chat: the rest is not forwarded', async () => {
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    await bot.setSetting('bot.forward.prefix', 'off');
    await bot.setSetting('bot.forward.maxPerMinute', 2);
    const before = bot.client.sent.length;
    for (const text of ['1', '2', '3', '4']) await bot.reply(text, { chat: OTHER.jid, de: OTHER.jid });
    assert.deepEqual(await sentTo(CICLANO.jid, before), ['1', '2']);
});

test('to an email: nothing at once; the queue goes in one email with every message', async () => {
    assert.match((await bot.reply('/bot +f fulano@gmail.com'))[0], /encaminho para/);
    assert.deepEqual(bot.getSetting('bot.forward'), ['fulano@gmail.com']);
    await bot.setSetting('bot.forward.maxPerMinute', 1);
    for (const text of ['primeira', 'segunda', 'terceira']) await bot.reply(text, { chat: OTHER.jid, de: OTHER.jid });
    for (let i = 0; i < 50; i++) await new Promise(setImmediate);
    assert.equal(emails.length, 0, 'queued, not sent one by one');

    await forward.flushEmails();
    assert.equal(emails.length, 1);
    assert.deepEqual([].concat(emails[0].to), ['fulano@gmail.com']);
    assert.match(emails[0].text, /3 mensagens encaminhadas/);
    assert.match(emails[0].text, /primeira[\s\S]*segunda[\s\S]*terceira/, 'the email has no per-minute limit');
});

test('a reply to a forwarded message goes back to its chat, plain; a command in the reply does not', async () => {
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    let before = bot.client.sent.length;
    await bot.reply('Faia comigo, véi !!', { chat: OTHER.jid, de: OTHER.jid });
    await sentTo(CICLANO.jid, before);
    const forwarded = bot.client.sent.slice(before).find(e => e.chatId === CICLANO.jid);

    before = bot.client.sent.length;
    await bot.reply('fala cara, blz?', { chat: CICLANO.jid, de: CICLANO.jid, quoted: { id: forwarded.id } });
    assert.deepEqual(await sentTo(OTHER.jid, before), ['fala cara, blz?'], 'no prefix, no header');

    before = bot.client.sent.length;
    await bot.reply('/ping', { chat: CICLANO.jid, de: CICLANO.jid, quoted: { id: forwarded.id } });
    assert.deepEqual(await sentTo(OTHER.jid, before), []);

    before = bot.client.sent.length;
    await bot.reply('sem reply', { chat: CICLANO.jid, de: CICLANO.jid });
    assert.deepEqual(await sentTo(OTHER.jid, before), []);
});

test('media both ways: a document, an audio and a video forwarded; a reply with audio or a document goes back', async () => {
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    const media = (mimetype, filename) => ({ mimetype, data: Buffer.from('X').toString('base64'), filename });
    const got = (before, chat) => bot.client.sent.slice(before).filter(e => e.chatId === chat);

    let before = bot.client.sent.length;
    await bot.reply('o contrato', { chat: OTHER.jid, de: OTHER.jid, type: 'document', media: media('application/pdf', 'contrato.pdf') });
    await sentTo(CICLANO.jid, before);
    let [doc] = got(before, CICLANO.jid);
    assert.equal(doc.content.filename, 'contrato.pdf');
    assert.equal(doc.options.sendMediaAsDocument, true);
    assert.match(doc.options.caption, /· privado\no contrato$/);

    before = bot.client.sent.length;
    await bot.reply('', { chat: OTHER.jid, de: OTHER.jid, type: 'ptt', media: media('audio/ogg; codecs=opus') });
    await sentTo(CICLANO.jid, before);
    const [prefix, voice] = got(before, CICLANO.jid);
    assert.match(bot.text(prefix.content), /· privado$/, 'the prefix goes before (an audio has no caption)');
    assert.equal(voice.options.sendAudioAsVoice, true);

    before = bot.client.sent.length;
    await bot.reply('', { chat: OTHER.jid, de: OTHER.jid, type: 'video', media: media('video/mp4') });
    await sentTo(CICLANO.jid, before);
    assert.equal(got(before, CICLANO.jid)[0].content.mimetype, 'video/mp4');

    // the replies: an audio to the voice note, a document to the PDF
    before = bot.client.sent.length;
    await bot.reply('', { chat: CICLANO.jid, de: CICLANO.jid, type: 'ptt', media: media('audio/ogg; codecs=opus'), quoted: { id: voice.id } });
    await sentTo(OTHER.jid, before);
    let back = got(before, OTHER.jid);
    assert.equal(back.length, 1, 'only the audio, no prefix');
    assert.equal(back[0].options.sendAudioAsVoice, true);

    before = bot.client.sent.length;
    await bot.reply('assinado', { chat: CICLANO.jid, de: CICLANO.jid, type: 'document', media: media('application/pdf', 'assinado.pdf'), quoted: { id: doc.id } });
    await sentTo(OTHER.jid, before);
    [doc] = got(before, OTHER.jid);
    assert.equal(doc.content.filename, 'assinado.pdf');
    assert.equal(doc.options.caption, 'assinado');
    assert.equal(doc.options.sendMediaAsDocument, true);
});

test('the history: forward_log, the web overview and list, +f list with counts and +f stats', async () => {
    const web = require('../src/web/forwards');
    await bot.setSetting('bot.forward', [CICLANO.jid]);
    await bot.setSetting('bot.forward.maxPerMinute', 1);
    let before = bot.client.sent.length;
    await bot.reply('primeira', { chat: OTHER.jid, de: OTHER.jid });
    await bot.reply('segunda', { chat: OTHER.jid, de: OTHER.jid });
    await sentTo(CICLANO.jid, before);
    const forwarded = bot.client.sent.slice(before).find(e => e.chatId === CICLANO.jid);
    before = bot.client.sent.length;
    await bot.reply('resposta', { chat: CICLANO.jid, de: CICLANO.jid, quoted: { id: forwarded.id } });
    await sentTo(OTHER.jid, before);

    const overview = await web.forwardsOverview(7);
    assert.deepEqual({ today: overview.cards.today, back: overview.cards.back, dropped: overview.cards.dropped }, { today: 1, back: 1, dropped: 1 });
    assert.equal(overview.destinations[0].week, 1);
    assert.equal(overview.perDay.at(-1).out, 1);
    assert.equal(overview.topSenders[0].n, 1);

    const list = await web.forwardsHistory({ days: 7 });
    assert.deepEqual(list.rows.map(r => r.kind), ['back', 'dropped', 'out']);
    const out = list.rows.find(r => r.kind === 'out');
    assert.equal(out.preview, 'primeira');
    assert.equal(out.link.chat, OTHER.jid, 'opens the original in its chat');
    assert.equal((await web.forwardsHistory({ kind: 'dropped' })).total, 1);
    assert.equal((await web.forwardsHistory({ q: 'segu' })).rows[0].kind, 'dropped');

    assert.match((await bot.reply('/bot +f list'))[0], /Ciclano \(privados\) · 1 em 7 dias · último /);
    const [stats] = await bot.reply('/bot +f stats');
    assert.match(stats, /Encaminhadas: 1\n↩️ Respostas devolvidas: 1\n✂️ Cortadas pelo limite: 1\n❌ Falhas: 0/);
    assert.doesNotMatch(stats, /\d{10}/, 'the phones masked');
});

test('the web: + and - a destination (manage), a +phone becomes its id', async () => {
    const { manage } = require('../src/web/manage');
    await manage({ section: 'forward', op: 'add', dest: '+5521922222222', group: null });
    await manage({ section: 'forward', op: 'add', dest: 'fulano@gmail.com', group: GROUP });
    assert.deepEqual(bot.getSetting('bot.forward'), [CICLANO.jid, `fulano@gmail.com|${GROUP}`]);
    await assert.rejects(manage({ section: 'forward', op: 'add', dest: 'xyz' }));
    await manage({ section: 'forward', op: 'delete', dest: 'fulano@gmail.com', group: GROUP });
    assert.deepEqual(bot.getSetting('bot.forward'), [CICLANO.jid]);
});

test('a bad value is refused; no one says to whom', async () => {
    await assert.rejects(bot.setSetting('bot.forward', ['xyz']));
    await assert.rejects(bot.setSetting('bot.forward', [`${CICLANO.jid}|${CICLANO.jid}`]));
    assert.match((await bot.reply('/bot +f'))[0], /Para quem\?/);
});

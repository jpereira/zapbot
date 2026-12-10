/*
 * /profile -about: people's message; /profile -set <text>: your message.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER } = bot;

let messages;

beforeEach(async () => {
    await bot.restart();
    messages = [];
    bot.client.setStatus = async (text) => { messages.push(text); };
    bot.createContact(OTHER.jid, OTHER.name).getAbout = async () => 'Só para emergências';
});

test('-about: o recado de quem foi pedido (nome, número), com o nome da agenda e o telefone', async () => {
    for (const line of ['/profile -a /Fulano/', '/profile -about +' + OTHER.user]) {
        assert.deepEqual(await bot.reply(line),
            ['📝 Recado de @' + OTHER.user + ': Só para emergências'], line);
    }
});

test('-about: no privado, o da pessoa; respondendo uma mensagem, o de quem a escreveu', async () => {
    assert.match((await bot.reply('/profile -a', { chat: OTHER.jid }))[0], /^📝 Recado de .*: Só para emergências$/);

    const quoted = bot.createMessage({ text: 'oi', chat: GROUP, de: OTHER.jid });
    assert.match((await bot.reply('/profile -a', { quoted }))[0], /^📝 Recado de .*: Só para emergências$/);
});

test('-about: sem recado (ou escondido), avisa; erro no WhatsApp também vira "sem recado"', async () => {
    bot.client.contacts.get(OTHER.jid).getAbout = async () => null;
    assert.match((await bot.reply('/profile -a /Fulano/'))[0], /^🚫 .* não tem recado/);

    bot.client.contacts.get(OTHER.jid).getAbout = async () => { throw new Error('privado'); };
    assert.match((await bot.reply('/profile -a /Fulano/'))[0], /^🚫 .* não tem recado/);
});

test('-about num grupo, sem ninguém: a descrição do grupo (ou que não tem)', async () => {
    const group = bot.client.chats.get(GROUP);
    group.description = 'Regras: sem spam';
    assert.match((await bot.reply('/profile -a'))[0], /^📝 Descrição do grupo .*: Regras: sem spam$/);
    group.description = '';
    assert.match((await bot.reply('/profile -a'))[0], /^🚫 O grupo .* não tem descrição/);
});

test('-set <texto>, sem imagem: troca o SEU recado', async () => {
    assert.deepEqual(await bot.reply('/profile -s Ocupado até segunda 😴'), ['✅ Seu recado agora é: Ocupado até segunda 😴']);
    assert.deepEqual(messages, ['Ocupado até segunda 😴']);
});

test('-set <texto>: 139 caracteres passa (emoji conta um), 140 não; um invisível sai do texto, uma inversão de direção é recusada', async () => {
    assert.match((await bot.reply('/profile -s ' + 'a'.repeat(139)))[0], /^✅/);
    assert.match((await bot.reply('/profile -s ' + '😀'.repeat(139)))[0], /^✅/);
    assert.match((await bot.reply('/profile -s ' + 'a'.repeat(140)))[0], /140 caracteres.*até 139/);
    assert.match((await bot.reply('/profile -s com\u200Binvisível'))[0], /^✅/);
    assert.equal(messages.at(-1), 'cominvisível', 'the zero-width space nobody sees is dropped');
    assert.match((await bot.reply('/profile -s com\u202Edireção'))[0], /não pode ter quebra de linha/);
    assert.equal(messages.length, 3, 'only the three valid ones went to WhatsApp');
});

test('-set <texto>: com uma imagem junto continua trocando a foto', async () => {
    let photo = null;
    bot.client.setProfilePicture = async (media) => { photo = media; return true; };
    const image = bot.createMessage({ type: 'image', media: { mimetype: 'image/jpeg', data: 'AAAA' } });
    const [r] = await bot.reply('/profile -s legenda qualquer', { quoted: image, chat: OWNER.jid });
    assert.match(r, /foto/i);
    assert.equal(photo.data, 'AAAA');
    assert.deepEqual(messages, []);
});

test('-set: falha do WhatsApp avisa; quem não é admin é ignorado', async () => {
    bot.client.setStatus = async () => { throw new Error('boom'); };
    assert.match((await bot.reply('/profile -s oi', { expectedError: true }))[0], /boom/);
    assert.deepEqual(await bot.reply('/profile -s oi', { de: OTHER.jid, chat: GROUP }), []);
});

test('-set <url>: the picture of your account from a link (jpg); a page that is not an image is refused', async () => {
    let picture = null;
    bot.client.setProfilePicture = async (media) => { picture = media; return true; };
    bot.network.responder('get', '8.8.4.4/eu.jpg', bot.network.http({ data: Buffer.from('jpg'), headers: { 'content-type': 'image/jpeg' } }));
    bot.network.responder('get', '8.8.4.4/page', bot.network.http({ data: Buffer.from('<html>'), headers: { 'content-type': 'text/html' } }));
    assert.deepEqual(await bot.reply('/profile -s http://8.8.4.4/eu.jpg', { chat: OWNER.jid }), ['✅ A foto do seu perfil foi trocada.']);
    assert.equal(picture.mimetype, 'image/jpeg');
    assert.deepEqual(messages, [], 'a link is not the About');
    picture = null;
    assert.match((await bot.reply('/profile -s http://8.8.4.4/page', { chat: OWNER.jid }))[0], /não é uma imagem/);
    assert.equal(picture, null);
});

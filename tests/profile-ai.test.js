/*
 * -profile|-p of /draw and /gpt: the profile photo of one or more people along with the request images.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { MessageMedia, OTHER, OWNER, GROUP, network } = bot;
const PHOTO_PROFILE = 'https://pps.whatsapp.net/v/perfil-fulano.jpg';
const PNG_4X2 = Buffer.from('png:4x2').toString('base64');
const IMG = 'api.openai.com/v1/images/edits';

beforeEach(async () => {
    await bot.restart();
    bot.src('commands/profileInAi').restartNames();
    await bot.setSetting('gpt.api.key', 'sk-teste');
    bot.client.photos.clear();
    bot.client.photos.set(OTHER.jid, PHOTO_PROFILE);
    network.responder('get', PHOTO_PROFILE, network.http({ data: Buffer.from('jpeg-falso'), headers: { 'content-type': 'image/jpeg' } }));
    network.responder('post', IMG, { data: [{ b64_json: 'RURJVA==' }] });
});

const photo = () => bot.createMessage({ de: OTHER.jid, type: 'image', media: { mimetype: 'image/jpeg', data: PNG_4X2 } });
const last = () => network.calls.at(-1).cfg.body;

test('/draw -p /Pessoa/ pedido: só a foto de perfil vai (campo image) e o pedido não leva o nome', async () => {
    const sentMsgs = await bot.execute('/draw -p /Fulano/ desenhe ele como astronauta');
    assert.ok(sentMsgs.some(e => e.content instanceof MessageMedia));
    const form = last();
    assert.equal(network.calls.at(-1).url, 'https://api.openai.com/v1/images/edits');
    assert.equal(form.getAll('image').length, 1);
    assert.match(form.get('prompt'), /^desenhe ele como astronauta\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de Fulano\.$/);
});

test('respondendo uma foto: a foto da mensagem primeiro e depois o perfil (image[])', async () => {
    await bot.execute('/draw -p /Fulano/ ponha essa pessoa na foto', { quoted: photo() });
    const form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /1\) a foto da mensagem; 2\) a foto de perfil de Fulano\./);
});

test('sem pessoa: no privado, a do chat; no grupo, quem escreveu a mensagem respondida; sem resposta, erro', async () => {
    await bot.execute('/draw -p crie um gif desse cachorro', { chat: OTHER.jid, de: OWNER.jid });
    assert.match(last().get('prompt'), /foto de perfil de Fulano/);

    const [error] = await bot.reply('/draw -p desenhe', { chat: GROUP });
    assert.match(error, /No grupo, o \/draw -p precisa de alguém/);

    await bot.execute('/draw -p desenhe', { chat: GROUP, quoted: photo() });
    assert.match(last().get('prompt'), /foto de perfil de Fulano/);
});

test('quem esconde a foto é recusado, e nada vai para a OpenAI', async () => {
    bot.client.photos.clear();
    const before = network.calls.length;
    const [r] = await bot.reply('/draw -p /Fulano/ desenhe');
    assert.match(r, /🙈 Fulano não tem foto de perfil que eu consiga ver/);
    assert.equal(network.calls.length, before);
});

test('/draw -g -p: o GIF parte das fotos (a de perfil como base)', async () => {
    await bot.execute('/draw -g -p /Fulano/ aplicando uma injeção');
    const form = last();
    assert.equal(form.get('output_format'), 'gif');
    assert.match(form.get('prompt'), /aplicando uma injeção/);
    assert.equal(form.getAll('image').length, 1);
});

test('/gpt -p /Pessoa/ pergunta: as imagens vão na conversa (foto respondida e perfil); -img também', async () => {
    network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'Um homem sorrindo.' } }] });
    const r = (await bot.execute('/gpt -p /Fulano/ descreva essa pessoa')).at(-1);
    assert.match(r.text, /Um homem sorrindo\./);
    const { body } = network.calls.at(-1).cfg;
    const parts = body.messages.at(-1).content;
    assert.equal(parts.filter(p => p.type === 'image_url').length, 1);
    assert.match(parts[0].text, /^descreva essa pessoa\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de Fulano\.$/);

    await bot.execute('/gpt -p /Fulano/ o que há de diferente?', { quoted: photo() });
    assert.equal(network.calls.at(-1).cfg.body.messages.at(-1).content.filter(p => p.type === 'image_url').length, 2);

    await bot.execute('/gpt -img -p /Fulano/ ponha um chapéu nele');
    assert.match(last().get('prompt'), /^ponha um chapéu nele\n\nImagens anexadas/);
});

test('sem o -p nada muda: uma imagem só, sem o contexto', async () => {
    await bot.execute('/draw ponha um chapéu', { quoted: photo() });
    const form = last();
    assert.equal(form.getAll('image').length, 1);
    assert.equal(form.get('prompt'), 'ponha um chapéu');
});

test('-p com vários contatos: uma imagem por pessoa, na ordem (e a foto respondida primeiro), no /draw e no /gpt', async () => {
    const jid2 = '5521922222222@c.us';
    const jid3 = '5521933333333@c.us';
    for (const [jid, name] of [[jid2, 'Beltrano'], [jid3, 'Sicrano']]) {
        bot.createContact(jid, name);
        const url = 'https://pps.whatsapp.net/v/perfil-' + name + '.jpg';
        bot.client.photos.set(jid, url);
        network.responder('get', url, network.http({ data: Buffer.from('jpeg-' + name), headers: { 'content-type': 'image/jpeg' } }));
    }

    await bot.execute('/draw -p /Fulano/ /Beltrano/ desenhe os dois numa festa');
    let form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /^desenhe os dois numa festa\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de Fulano; 2\) a foto de perfil de Beltrano\.$/);

    // by number and with a message's photo along: it comes first
    await bot.execute('/draw -p /Fulano/ +5521922222222 +5521933333333 os três no sofá', { quoted: photo() });
    form = last();
    assert.equal(form.getAll('image[]').length, 4);
    assert.match(form.get('prompt'), /1\) a foto da mensagem; 2\) a foto de perfil de Fulano; 3\) a foto de perfil de Beltrano; 4\) a foto de perfil de Sicrano\./);

    // the same contact twice counts as one
    await bot.execute('/draw -p /Fulano/ /Fulano/ ele sozinho');
    assert.equal(last().getAll('image').length, 1);

    // /gpt: one image_url per person
    network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'Dois amigos.' } }] });
    await bot.execute('/gpt -p /Fulano/ /Beltrano/ quem são?');
    const parts = network.calls.at(-1).cfg.body.messages.at(-1).content;
    assert.equal(parts.filter(p => p.type === 'image_url').length, 2);
    assert.match(parts[0].text, /1\) a foto de perfil de Fulano; 2\) a foto de perfil de Beltrano\./);
});

test('-p com os nomes soltos, sem barras: fulano beltrano, e a foto respondida junto', async () => {
    const jid2 = '5521922222222@c.us';
    bot.createContact(jid2, 'Beltrano da Silva');
    bot.client.photos.set(jid2, 'https://pps.whatsapp.net/v/perfil-beltrano.jpg');
    network.responder('get', 'https://pps.whatsapp.net/v/perfil-beltrano.jpg', network.http({ data: Buffer.from('jpeg-b'), headers: { 'content-type': 'image/jpeg' } }));

    // without accents, in any case; the first word that is not a contact starts the request
    await bot.execute('/draw -p fulano BELTRANO desenhe os dois numa festa');
    let form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /^desenhe os dois numa festa\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de Fulano; 2\) a foto de perfil de Beltrano da Silva\.$/);

    // a contact's whole name (with spaces) too, and along with the replied photo
    await bot.execute('/draw -p Fulano Beltrano da Silva ponha eles nessa foto', { quoted: photo() });
    form = last();
    assert.equal(form.getAll('image[]').length, 3);
    assert.match(form.get('prompt'), /^ponha eles nessa foto\n\nImagens anexadas, nesta ordem: 1\) a foto da mensagem; 2\) a foto de perfil de Fulano; 3\) a foto de perfil de Beltrano da Silva\.$/);

    // mixing: loose name, /Name/ and number; -p in the middle of the options
    await bot.execute('/draw -g -p fulano /Beltrano da Silva/ +' + OTHER.user + ' eles dançando');
    assert.equal(last().getAll('image[]').length, 2, 'o Fulano duas vezes vale uma');
    assert.match(last().get('prompt'), /eles dançando\n\nImagens anexadas/);

    // a request that starts with a common word (that is not a contact): only -p with nobody
    await bot.execute('/draw -p desenhe essa pessoa de astronauta', { chat: OTHER.jid });
    assert.equal(last().getAll('image').length, 1);
    assert.match(last().get('prompt'), /^desenhe essa pessoa de astronauta\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de Fulano\.$/);

    // /gpt too
    network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'Dois amigos.' } }] });
    await bot.execute('/gpt -p fulano beltrano quem são eles?');
    const parts = network.calls.at(-1).cfg.body.messages.at(-1).content;
    assert.equal(parts.filter(p => p.type === 'image_url').length, 2);
    assert.match(parts[0].text, /^quem são eles\?\n\n/);
});

test('-p @me e $me: a sua própria foto, sozinha ou com os outros, e sem duplicar', async () => {
    const PHOTO_OWNER = 'https://pps.whatsapp.net/v/perfil-dono.jpg';
    bot.client.photos.set(OWNER.jid, PHOTO_OWNER);
    network.responder('get', PHOTO_OWNER, network.http({ data: Buffer.from('jpeg-dono'), headers: { 'content-type': 'image/jpeg' } }));

    for (const eu of ['@me', '$me', '@ME']) {
        await bot.execute('/draw -p ' + eu + ' me desenhe como cavaleiro', { chat: GROUP });
        const form = last();
        assert.equal(form.getAll('image').length, 1, eu);
        assert.match(form.get('prompt'), /^me desenhe como cavaleiro\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de /, eu);
    }

    // with one friend, in the typed order, and a repeated @me counts as one
    await bot.execute('/draw -p @me fulano $me nós dois de piratas');
    const form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /^nós dois de piratas\n\n/);

    // /gpt too
    network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'Você está sorrindo.' } }] });
    await bot.execute('/gpt -p @me como eu estou?');
    const parts = network.calls.at(-1).cfg.body.messages.at(-1).content;
    assert.equal(parts.filter(p => p.type === 'image_url').length, 1);
    assert.match(parts[0].text, /^como eu estou\?\n\n/);
});

test('-p @this e $this: o chat (a outra pessoa no privado, a foto do grupo no grupo), junto com o @me e os outros', async () => {
    bot.client.photos.set(OWNER.jid, 'https://pps.whatsapp.net/v/perfil-dono.jpg');
    network.responder('get', 'https://pps.whatsapp.net/v/perfil-dono.jpg', network.http({ data: Buffer.from('jpeg-dono'), headers: { 'content-type': 'image/jpeg' } }));

    // in private: the other one, and a repeated @this (or -p alone) counts as one
    await bot.execute('/draw -p @me @this $THIS nós dois de piratas', { chat: OTHER.jid, de: OWNER.jid });
    const form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /^nós dois de piratas\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de .*; 2\) a foto de perfil de Fulano\./);

    // in the group: the group's own photo, with or without a reply
    bot.client.photos.set(GROUP, 'https://pps.whatsapp.net/v/perfil-grupo.jpg');
    network.responder('get', 'https://pps.whatsapp.net/v/perfil-grupo.jpg', network.http({ data: Buffer.from('jpeg-grupo'), headers: { 'content-type': 'image/jpeg' } }));
    await bot.execute('/draw -p @this desenhe o logo deste grupo', { chat: GROUP });
    assert.match(last().get('prompt'), /^desenhe o logo deste grupo\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de /);

    // group without a photo: refused, nothing goes to OpenAI
    bot.client.photos.delete(GROUP);
    const before = network.calls.length;
    const [without] = await bot.reply('/draw -p @this desenhe', { chat: GROUP });
    assert.match(without, /não tem foto de perfil|has no profile photo/);
    assert.equal(network.calls.length, before);
});

test('sem o -p: @me/$me e @this/$this no começo do pedido valem o -p (e uma @menção solta continua texto)', async () => {
    bot.client.photos.set(OWNER.jid, 'https://pps.whatsapp.net/v/perfil-dono.jpg');
    network.responder('get', 'https://pps.whatsapp.net/v/perfil-dono.jpg', network.http({ data: Buffer.from('jpeg-dono'), headers: { 'content-type': 'image/jpeg' } }));

    await bot.execute('/draw @me @this desenhe nós dois como piratas', { chat: OTHER.jid, de: OWNER.jid });
    let form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /^desenhe nós dois como piratas\n\nImagens anexadas, nesta ordem: 1\) a foto de perfil de .*; 2\) a foto de perfil de Fulano\./);

    // with another option in front, and with $
    await bot.execute('/draw -g $me $this nós dois dançando', { chat: OTHER.jid, de: OWNER.jid });
    form = last();
    assert.equal(form.getAll('image[]').length, 2);
    assert.match(form.get('prompt'), /nós dois dançando\n\nImagens anexadas/);

    // /gpt too
    network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'Vocês combinam.' } }] });
    await bot.execute('/gpt @me @this o que temos em comum?', { chat: OTHER.jid, de: OWNER.jid });
    const parts = network.calls.at(-1).cfg.body.messages.at(-1).content;
    assert.equal(parts.filter(p => p.type === 'image_url').length, 2);
    assert.match(parts[0].text, /^o que temos em comum\?\n\n/);

    // in the middle of the text, or any @mention: no profile photo (it goes through generation, without images)
    network.responder('post', 'api.openai.com/v1/images/generations', { data: [{ b64_json: 'RURJVA==' }] });
    await bot.execute('/draw desenhe @me de astronauta', { chat: OTHER.jid, de: OWNER.jid });
    assert.equal(network.calls.at(-1).cfg.body.prompt, 'desenhe @me de astronauta');
    await bot.execute('/draw @Fulano de astronauta', { chat: OTHER.jid, de: OWNER.jid });
    assert.equal(network.calls.at(-1).cfg.body.prompt, '@Fulano de astronauta');
});

test('-p @reply e $reply: quem escreveu a mensagem respondida (no grupo e no privado), com ou sem o -p', async () => {
    // in the group, along with the replied photo and @me; $reply and the implicit -p also count
    await bot.execute('/draw -p @reply nós dois juntos', { chat: GROUP, quoted: photo() });
    assert.match(last().getAll('image[]').length >= 1 ? last().get('prompt') : '', /foto de perfil de Fulano/);
    await bot.execute('/draw $reply me desenhe como ele', { chat: GROUP, quoted: photo() });
    assert.match(last().get('prompt'), /^me desenhe como ele\n\nImagens anexadas, nesta ordem: 1\) a foto da mensagem; 2\) a foto de perfil de Fulano/);

    // without a reply: error, and nothing goes to OpenAI
    const before = network.calls.length;
    const [error] = await bot.reply('/draw -p @reply desenhe', { chat: GROUP });
    assert.match(error, /@reply precisa de uma resposta/);
    assert.equal(network.calls.length, before);
});

test('imagem pronta: o aviso "Processando" vira "Imagem gerada abaixo" (e fica), e a imagem vem depois', async () => {
    network.responder('post', 'api.openai.com/v1/images/generations', { data: [{ b64_json: 'RURJVA==' }] });
    const sentMsgs = await bot.execute('/draw um gato astronauta');
    const notice = bot.client.sent.find(e => e.editada);
    assert.ok(notice, 'o aviso foi editado, não apagado');
    assert.equal(notice.content, '🖼️ Imagem gerada abaixo.\n💡 _Desenhado por ChatGPT_');
    assert.equal(notice.deleted, undefined);
    const posNotice = bot.client.sent.indexOf(notice);
    const posImage = bot.client.sent.findIndex(e => e.content instanceof MessageMedia);
    assert.ok(posImage > posNotice, 'a imagem sai depois do aviso');
    assert.equal(sentMsgs.filter(e => e.content instanceof MessageMedia).length, 1);
});

test('a legenda mostra as pessoas pelo nome: quem está no chat vira menção, quem não está vira @Nome', async () => {
    const outside = '5521922222222@c.us';
    bot.createContact(outside, 'Beltrano');
    const url = 'https://pps.whatsapp.net/v/perfil-Beltrano.jpg';
    bot.client.photos.set(outside, url);
    network.responder('get', url, network.http({ data: Buffer.from('jpeg-Beltrano'), headers: { 'content-type': 'image/jpeg' } }));

    // replying to the photo sent with the earlier /draw: its caption (a command) stays out of the request
    const quoted = bot.createMessage({ de: OWNER.jid, type: 'image', text: '/draw -p @5521911111111 antes', media: { mimetype: 'image/jpeg', data: PNG_4X2 } });
    const sentMsgs = await bot.execute('/draw -p @5521911111111 @5521922222222 os dois dançando', {
        chat: GROUP, quoted, mentions: [OTHER.jid, outside]
    });
    const image = sentMsgs.find(e => e.content instanceof MessageMedia);
    assert.equal(image.options.caption, '🎨 @5521911111111 @Beltrano os dois dançando');
    assert.deepEqual(image.options.mentions, [OTHER.jid]);
    assert.match(last().get('prompt'), /^os dois dançando\n\n/);
});

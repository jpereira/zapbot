/*
 * /profile: the contact's profile photo, with the name from your address book and the phone.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OTHERAlt, OWNER, network } = bot;
const PHOTO = 'https://pps.whatsapp.net/v/foto-do-fulano.jpg';
const bytes = Buffer.from('jpeg-falso');

beforeEach(async () => {
    await bot.restart();
    bot.client.photos.clear();
});

function withPhoto(jid = OTHERAlt.jid, url = PHOTO) {
    bot.client.photos.set(jid, url);
    network.responder('get', url, network.http({ data: bytes, headers: { 'content-type': 'image/jpeg' } }));
}

const last = () => bot.client.sent.at(-1);

test('foto com a legenda "Contato: nome da agenda <telefone>", por nome, menção e número', async () => {
    withPhoto();
    for (const line of ['/profile /Fulano/', '/profile Fulano', `/profile +${OTHERAlt.user}`, '/profile Ful']) {
        const beforeAlt = bot.client.sent.length;
        await bot.replyAlt(line);
        const e = last();
        assert.equal(bot.client.sent.length, beforeAlt + 1, line);
        assert.equal(e.content.mimetype, 'image/jpeg');
        assert.equal(e.content.data, bytes.toString('base64'));
        assert.equal(e.options.caption, `Contato: @${OTHERAlt.user}`);
    }
    assert.equal(network.calls.at(-1).cfg.responseType, 'arraybuffer');
});

test('o nome é o da agenda, não o pushname da pessoa', async () => {
    const contactAlt = bot.createContact(OTHERAlt.jid, 'Fulano da Agenda');
    contactAlt.pushname = 'fulaninho_99';
    withPhoto();
    await bot.replyAlt(`/profile +${OTHERAlt.user}`);
    assert.equal(last().options.caption, `Contato: @${OTHERAlt.user}`, 'a mention: WhatsApp shows the name of your address book');
    bot.createContact(OTHERAlt.jid, OTHERAlt.name);
});

test('sem ninguém no seu privado: o seu perfil; respondendo uma mensagem: quem a escreveu', async () => {
    withPhoto(OWNER.jid, 'https://pps.whatsapp.net/v/dono.jpg');
    await bot.replyAlt('/profile', { chat: OWNER.jid });
    assert.match(last().options.caption, new RegExp(`^Contato: .* <\\+${OWNER.user}>$`));

    withPhoto();
    const quoted = bot.createMessage({ text: 'oi', de: OTHERAlt.jid });
    await bot.replyAlt('/profile', { quoted, chat: OWNER.jid });
    assert.equal(last().options.caption, `Contato: ${OTHERAlt.name} <+${OTHERAlt.user}>`, 'in a private chat, the name');
});

test('sem ninguém no privado: a foto da pessoa da conversa', async () => {
    withPhoto();
    await bot.replyAlt('/profile', { chat: OTHERAlt.jid });
    assert.equal(last().options.caption, `Contato: ${OTHERAlt.name} <+${OTHERAlt.user}>`);
});

test('sem ninguém no grupo: a foto do grupo; nome vira parâmetro mesmo no grupo', async () => {
    withPhoto(bot.GROUP, 'https://pps.whatsapp.net/v/grupo.jpg');
    await bot.replyAlt('/profile');
    assert.match(last().options.caption, /^Grupo: /);
    withPhoto();
    await bot.replyAlt('/profile /Fulano/');
    assert.equal(last().options.caption, `Contato: @${OTHERAlt.user}`);
});

test('várias pessoas: uma foto para cada, sem repetir', async () => {
    withPhoto();
    withPhoto(OWNER.jid, 'https://pps.whatsapp.net/v/dono.jpg');
    const beforeAlt = bot.client.sent.length;
    await bot.replyAlt(`/profile +${OTHERAlt.user} +${OWNER.user} +${OTHERAlt.user}`);
    assert.equal(bot.client.sent.length - beforeAlt, 2);
});

test('sem foto (ou foto privada): só o texto, com o aviso', async () => {
    const [r] = await bot.replyAlt('/profile /Fulano/');
    assert.equal(r, `Contato: @${OTHERAlt.user}\n🚫 Sem foto de perfil (ou ela está escondida pela privacidade do contato).`);
});

test('o download da foto falha: cai no texto e registra o erro', async () => {
    bot.client.photos.set(OTHERAlt.jid, PHOTO);
    network.responder('get', PHOTO, new Error('timeout'));
    const [r] = await bot.replyAlt('/profile /Fulano/', { expectedError: true });
    assert.match(r, /^Contato: .*\n🚫 Sem foto de perfil/);
});

test('@lid: o telefone vem do LID; sem telefone conhecido, a legenda fica sem ele', async () => {
    bot.client.lids.set('555@lid', OTHERAlt.jid);
    withPhoto();
    await bot.replyAlt('/profile', { quoted: bot.createMessage({ text: 'oi', de: '555@lid', chat: OWNER.jid }), chat: OWNER.jid });
    assert.match(last().options.caption, new RegExp(`<\\+${OTHERAlt.user}>$`), 'in a private chat, with the phone');
});

test('-mask ofusca o telefone; grupo não é contato; é só do dono', async () => {
    withPhoto();
    await bot.replyAlt(`/profile -mask +${OTHERAlt.user}`);
    assert.match(last().options.caption, /<\+\d{5}\*+\d{2}>$/);

    bot.createGroup('120363000000000200@g.us', 'Grupo sobre L200', [OWNER.jid]);
    assert.match((await bot.replyAlt('/profile /Grupo sobre L200/'))[0], /Nenhum contato com "Grupo sobre L200"/);

    const beforeAlt = bot.client.sent.length;
    assert.deepEqual(await bot.replyAlt('/profile', { de: OTHERAlt.jid }), []);
    assert.equal(bot.client.sent.length, beforeAlt);
});

test('the person goes as a WhatsApp mention (the blue link): in a group, by the id the group knows (a @lid too)', async () => {
    withPhoto();
    await bot.replyAlt(`/profile +${OTHERAlt.user}`, { chat: OWNER.jid });
    assert.equal(last().options.caption, `Contato: ${OTHERAlt.name} <+${OTHERAlt.user}>`, 'in a private chat, the name');
    assert.equal(last().options.mentions, undefined, 'and no mention');

    await bot.replyAlt(`/profile +${OTHERAlt.user}`);
    assert.equal(last().options.caption, `Contato: @${OTHERAlt.user}`, 'in a group, the mention');
    assert.deepEqual(last().options.mentions, [OTHERAlt.jid]);

    bot.client.lids.set('777@lid', OTHERAlt.jid);
    bot.createGroup('120363000000000777@g.us', 'Com LID', [OWNER.jid, '777@lid']);
    await bot.replyAlt(`/profile +${OTHERAlt.user}`, { chat: '120363000000000777@g.us' });
    assert.equal(last().options.caption, `Contato: @777`);
    assert.deepEqual(last().options.mentions, ['777@lid']);

    await bot.replyAlt(`/profile -mask +${OTHERAlt.user}`);
    assert.equal(last().options.mentions, undefined, '-mask: the name, not a mention (its digits are hidden)');
});

test('in a group: a member is the mention (no phone); someone outside with a profile name is @Pushname; else Name <+phone>', async () => {
    const outside = '5521955555555@c.us';
    bot.client.contacts.set(outside, { id: { _serialized: outside, user: '5521955555555' }, name: null, pushname: 'Zé de Fora', isMyContact: false });
    withPhoto(outside, 'https://pps.whatsapp.net/v/fora.jpg');
    await bot.replyAlt('/profile +5521955555555');
    assert.equal(last().options.caption, 'Contato: @Zé de Fora', 'not in the group: the profile name, as text');
    assert.equal(last().options.mentions, undefined);

    const nobody = '5521966666666@c.us';
    bot.client.contacts.set(nobody, { id: { _serialized: nobody, user: '5521966666666' }, name: null, pushname: null, isMyContact: false });
    withPhoto(nobody, 'https://pps.whatsapp.net/v/ninguem.jpg');
    await bot.replyAlt('/profile +5521966666666');
    assert.equal(last().options.caption, 'Contato: +5521966666666 <+5521966666666>', 'nothing: the name (here the number) and the phone');

    withPhoto();
    await bot.replyAlt(`/profile +${OTHERAlt.user}`);
    assert.equal(last().options.caption, `Contato: @${OTHERAlt.user}`, 'a member: the mention');
    assert.deepEqual(last().options.mentions, [OTHERAlt.jid]);
});

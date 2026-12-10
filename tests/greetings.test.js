/*
 * /welcome and /goodbye: each group's join and leave message (group_join and group_leave events).
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER } = bot;
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano' };

beforeEach(async () => {
    await bot.restart();
    bot.createContact(CICLANO.jid, CICLANO.name);
    bot.createGroup(GROUP, 'Família', [OWNER.jid, OTHER.jid, CICLANO.jid]);
});

// The whatsapp-web.js event (GroupNotification) and what the bot sent because of it
async function event(name, recipientIds, chatId = GROUP) {
    const before = bot.client.sent.length;
    for (const h of bot.client.listeners(name)) await h({ chatId, recipientIds });
    return bot.client.sent.slice(before);
}

test('sem configurar, entrar e sair não manda nada', async () => {
    assert.deepEqual(await event('group_join', [CICLANO.jid]), []);
    assert.deepEqual(await event('group_leave', [CICLANO.jid]), []);
});

test('/welcome <texto> liga: {name} vira a menção de quem entrou e {group}, o nome do grupo', async () => {
    const [r] = await bot.reply('/welcome Boas-vindas ao {group}, {name}! 🎉');
    assert.match(r, /^✅ A mensagem de boas-vindas está ligada neste grupo:\n\nBoas-vindas ao \{group\}, \{name\}! 🎉$/);

    const [e] = await event('group_join', [CICLANO.jid]);
    assert.equal(e.chatId, GROUP);
    assert.equal(e.content, 'Boas-vindas ao Família, @5521922222222! 🎉');
    assert.deepEqual(e.options.mentions, [CICLANO.jid]);
});

test('mais de uma pessoa entrando: uma mensagem para cada', async () => {
    await bot.reply('/welcome Oi {name}');
    const sentMsgs = await event('group_join', [CICLANO.jid, OTHER.jid]);
    assert.deepEqual(sentMsgs.map(e => e.content), ['Oi @5521922222222', 'Oi @5521911111111']);
});

test('o bot entrando num grupo não se cumprimenta', async () => {
    await bot.reply('/welcome Oi {name}');
    assert.deepEqual(await event('group_join', [OWNER.jid]), []);
});

test('o texto é por grupo: outro grupo sem a mensagem fica quieto', async () => {
    const OTHER_GROUP = '120363000000000002@g.us';
    bot.createGroup(OTHER_GROUP, 'Trabalho', [OWNER.jid]);
    await bot.reply('/welcome Oi {name}');
    assert.deepEqual(await event('group_join', [CICLANO.jid], OTHER_GROUP), []);
});

test('/welcome -on usa o texto padrão do idioma', async () => {
    const [r] = await bot.reply('/welcome -on');
    assert.match(r, /Boas-vindas ao \{group\}, \{name\}!/);
    const [e] = await event('group_join', [CICLANO.jid]);
    assert.equal(e.content, '👋 Boas-vindas ao Família, @5521922222222!');
});

test('/welcome sem nada mostra a mensagem do grupo (ou diz que não tem)', async () => {
    assert.match((await bot.reply('/welcome'))[0], /Este grupo não tem mensagem de boas-vindas\./);
    await bot.reply('/welcome Oi {name}');
    const [r] = await bot.reply('/welcome');
    assert.match(r, /A mensagem de boas-vindas deste grupo \(ligada\):\n\nOi \{name\}/);
});

test('/welcome -off desliga', async () => {
    await bot.reply('/welcome Oi {name}');
    assert.deepEqual(await bot.reply('/welcome -off'), ['🔕 A mensagem de boas-vindas está desligada neste grupo.']);
    assert.deepEqual(await event('group_join', [CICLANO.jid]), []);
});

test('/welcome -test manda como ficaria, com você no lugar de quem entra, sem gravar', async () => {
    const [e] = await bot.execute('/welcome -test Oi {name}, bem-vindo ao {group}', { de: OWNER.jid });
    assert.equal(e.text, `Oi @${OWNER.user}, bem-vindo ao Família`);
    assert.deepEqual(e.options.mentions, [OWNER.jid]);
    assert.match((await bot.reply('/welcome'))[0], /Este grupo não tem mensagem/);
});

test('texto com várias linhas e grande demais', async () => {
    await bot.reply('/welcome Linha 1\nLinha 2 {name}');
    const [e] = await event('group_join', [CICLANO.jid]);
    assert.equal(e.content, 'Linha 1\nLinha 2 @5521922222222');

    assert.match((await bot.reply(`/welcome ${'a'.repeat(1001)}`))[0], /❌ O texto tem 1001 caracteres: até 1000\./);
});

test('/goodbye: no privado de quem saiu; {name} é o nome da agenda (sem menção)', async () => {
    assert.match((await bot.reply('/goodbye -on'))[0], /A mensagem de despedida está ligada/);
    const [e] = await event('group_leave', [CICLANO.jid]);
    assert.equal(e.chatId, CICLANO.jid, 'not in the group');
    assert.equal(e.content, '👋 Ciclano, você saiu do Família. Volte quando quiser!');
    assert.deepEqual(e.options, {});

    await bot.reply('/goodbye Tchau, {name}!');
    assert.deepEqual((await event('group_leave', ['5521933333333@c.us'])).map(m => [m.chatId, m.content]), [['5521933333333@c.us', 'Tchau, +5521933333333!']]);

    await bot.reply('/goodbye -off');
    assert.deepEqual(await event('group_leave', [CICLANO.jid]), []);
});

test('fora de grupo', async () => {
    assert.deepEqual(await bot.reply('/welcome Oi', { chat: OTHER.jid }), ['Apenas utilizado dentro de grupos. No privado, o grupo primeiro: /comando /Nome do grupo/ ...']);
    assert.deepEqual(await bot.reply('/goodbye -on', { chat: OTHER.jid }), ['Apenas utilizado dentro de grupos. No privado, o grupo primeiro: /comando /Nome do grupo/ ...']);
});

test('/g.welcome #1 -t no privado: a mensagem final, com quem digitou no {name}', async () => {
    await bot.setSetting('bot.admins', [OTHER.user]);
    await bot.reply('/welcome Oi {name}, bem-vindo ao {group}!');
    const [e] = await bot.execute('/g.welcome #1 -t', { chat: OTHER.jid, de: OTHER.jid });
    assert.equal(e.content, `Oi @${OTHER.user}, bem-vindo ao Família!`);
    assert.deepEqual(e.options.mentions, [OTHER.jid]);
    const [g] = await bot.execute('/g.goodbye #1 -test Tchau {name} do {group}', { chat: OTHER.jid, de: OTHER.jid });
    assert.equal(g.content, 'Tchau Fulano do Família');
});

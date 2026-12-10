/*
 * /join and /leave: join a group by invite, leave and list the groups.
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { OTHER } = bot;
const CODE = 'AbCdEfGhIjKlMnOpQrStUv';
const WORK = '120363000000000002@g.us';

beforeEach(async () => {
    await bot.restart();
    bot.client.invites.clear();
    bot.client.inputs.length = 0;
    bot.client.invites.set(CODE, { id: '120363000000000009@g.us', subject: 'Churrasco', size: 7, desc: 'Sábado' });
});

describe('/join', () => {
    test('entra pelo link (com ou sem https, ou só o código)', async () => {
        for (const input of [`https://chat.whatsapp.com/${CODE}`, `chat.whatsapp.com/invite/${CODE}`, CODE]) {
            assert.equal((await bot.reply(`/join ${input}`))[0], '✅ Entrei em 👥 Churrasco');
        }
        assert.deepEqual(bot.client.inputs, [CODE, CODE, CODE]);
    });

    test('-info mostra o grupo sem entrar', async () => {
        const [r] = await bot.reply(`/join -info chat.whatsapp.com/${CODE}`);
        assert.match(r, /^👥 \*Churrasco\*\n👤 7 participantes\n📝 Sábado/);
        assert.deepEqual(bot.client.inputs, []);
    });

    test('erros: sem link, link inválido, convite expirado e recusa do WhatsApp', async () => {
        assert.match((await bot.reply('/join'))[0], /^\*Uso\*\n`\/join/);
        assert.match((await bot.reply('/join https://exemplo.com/x'))[0], /Link de convite inválido/);
        assert.match((await bot.reply('/join chat.whatsapp.com/ZZZZZZZZZZZZZZZZZZZZZZ'))[0], /Convite inválido, expirado/);

        bot.client.invites.set(CODE, { id: 'x@g.us', subject: 'Churrasco', refuse: 'precisa de aprovação' });
        assert.equal((await bot.reply(`/join ${CODE}`, { expectedError: true }))[0], '❌ Não consegui entrar em 👥 Churrasco: precisa de aprovação.');
        assert.deepEqual(bot.client.inputs, []);
    });
});

test('/join: acceptInvite quebrado no WhatsApp Web (módulo sumido): entra pelo caminho de reserva', async () => {
    const saved = { acceptInvite: bot.client.acceptInvite, pupPage: bot.client.pupPage };
    let asked = null;
    bot.client.acceptInvite = async () => { throw new TypeError("Cannot read properties of undefined (reading 'joinGroupViaInvite')"); };
    bot.client.pupPage = { evaluate: async (fn, o) => { asked = o; return { ok: true, value: { gid: '120363000000000009@g.us' }, via: 'WAWebGroupQueryJob.joinGroupViaInvite' }; } };
    try {
        assert.equal((await bot.reply(`/join https://chat.whatsapp.com/${CODE}`))[0], '✅ Entrei em 👥 Churrasco');
        assert.equal(asked.fn, 'joinGroupViaInvite');
        assert.deepEqual(asked.args, [CODE]);
        assert.deepEqual(asked.bundles, ['WAWebGroupInviteLinkDrawerLoadable']);
    } finally {
        Object.assign(bot.client, saved);
    }
});

describe('/join respondendo a uma mensagem com links de grupo', () => {
    const OTHER_CODE = 'XyZxYzXyZxYzXyZxYzXyZx';
    const REVOKED = 'LRNSZOohrxLIB9xIMigcCN';
    const quoted = (text) => bot.createMessage({ text, de: OTHER.jid });
    const MESSAGE = `📝 You joined with an invite link\n\nSupport Group - https://chat.whatsapp.com/${CODE}\nOfficial website: https://mybotsapp.com\n` +
        `Spam chat: https://chat.whatsapp.com/${OTHER_CODE}\nOld: chat.whatsapp.com/${REVOKED}\n💡 Lido por Tesseract`;

    beforeEach(() => bot.client.invites.set(OTHER_CODE, { id: '120363000000000010@g.us', subject: 'Spam', size: 3 }));

    test('um link válido (os outros inválidos): entra direto; /g.join também', async () => {
        const msg = quoted(`veja: https://chat.whatsapp.com/${CODE} e chat.whatsapp.com/${REVOKED}`);
        assert.equal((await bot.reply('/join', { quoted: msg }))[0], '✅ Entrei em 👥 Churrasco');
        assert.equal((await bot.reply('/g.join', { quoted: msg }))[0], '✅ Entrei em 👥 Churrasco');
        assert.deepEqual(bot.client.inputs, [CODE, CODE]);
    });

    test('vários: a lista numerada (o inválido marcado) e entra no nº respondido', async () => {
        const before = bot.client.sent.length;
        const command = bot.reply('/join', { quoted: quoted(MESSAGE) });
        const listed = () => bot.client.sent.slice(before).find(e => String(e.content).startsWith('👥 *2 grupos*'));
        for (let i = 0; i < 200 && !listed(); i++) await new Promise(setImmediate);
        const list = String(listed()?.content);
        assert.match(list, /1\. 👥 \*Churrasco\* · 7 participantes\n2\. 👥 \*Spam\* · 3 participantes\n❌ https:\/\/chat\.whatsapp\.com\/LRNSZOohrxLIB9xIMigcCN: convite inválido/);
        await bot.reply('2');
        const replies = await command;
        assert.equal(replies.at(-1), '✅ Entrei em 👥 Spam');
        assert.deepEqual(bot.client.inputs, [OTHER_CODE]);
    });

    test('-info respondendo: todos os grupos, sem entrar', async () => {
        const [r] = await bot.reply('/join -info', { quoted: quoted(MESSAGE) });
        assert.match(r, /👥 \*Churrasco\*[\s\S]*👥 \*Spam\*[\s\S]*❌ https:\/\/chat\.whatsapp\.com\/LRNSZOohrxLIB9xIMigcCN/);
        assert.deepEqual(bot.client.inputs, []);
    });

    test('sem link na mensagem respondida; só inválidos; texto com vários links depois do /join', async () => {
        assert.match((await bot.reply('/join', { quoted: quoted('bom dia, tudo bem?') }))[0], /não tem link de grupo/);
        assert.match((await bot.reply('/join', { quoted: quoted(`chat.whatsapp.com/${REVOKED}`) }))[0], /Convite inválido, expirado/);
        assert.equal((await bot.reply(`/join entra nesse https://chat.whatsapp.com/${CODE} e no chat.whatsapp.com/${REVOKED}`))[0], '✅ Entrei em 👥 Churrasco');
    });
});

describe('/leave', () => {
    beforeEach(() => bot.createGroup(WORK, 'Trabalho', [bot.OWNER.jid, OTHER.jid]));

    test('lista os grupos numerados (/leave, /leave -l e /join -l)', async () => {
        const [list] = await bot.reply('/leave -l');
        assert.match(list, /^👥 \*GRUPOS\* \(2\)\n\n1. Família · 2 participantes\n2. Trabalho · 2 participantes\n\n/);
        assert.equal((await bot.reply('/leave'))[0], list);
        assert.equal((await bot.reply('/join -l'))[0], list);
    });

    test('sai pelo nome e pelo nº da lista', async () => {
        assert.equal((await bot.reply('/leave /Trabalho/'))[0], '👋 Saí de 👥 Trabalho');
        assert.equal(bot.client.chats.has(WORK), false);

        await bot.reply('/leave -l');
        assert.equal((await bot.reply('/leave 1'))[0], '👋 Saí de 👥 Família');
        assert.match((await bot.reply('/leave 1'))[0], /não é um grupo em que você está/);
    });

    test('vários de uma vez: nºs e nomes, sem repetir, com o que falhou', async () => {
        bot.createGroup('120363000000000003@g.us', 'Amigos', [bot.OWNER.jid]);
        await bot.reply('/leave -l');  // 1 Amigos, 2 Família, 3 Trabalho
        const [r] = await bot.reply('/leave 3 1 /Família/ 1 9');
        assert.match(r, /^👋 Saí de 3 grupos:\n👥 Trabalho\n👥 Amigos\n👥 Família\n\n❌ Nº 9 fora da lista/);
        assert.equal(bot.client.chats.size, 0);
    });

    test('nome que não existe', async () => {
        assert.match((await bot.reply('/leave Inexistente'))[0], /Nenhum grupo com "Inexistente"/);
    });
});

describe('/leave -d: the groups you already left', () => {
    const LEFT = '120363000000000777@g.us';
    const LEFT2 = '120363000000000778@g.us';
    // What WhatsApp Web says of each group (read in the page): you left LEFT and LEFT2; WORK is an announce group
    // (whatsapp-web.js calls it isReadOnly), where you still are
    const states = (more = {}) => async () => [
        { id: LEFT, readOnly: true, member: false, participants: 3, ended: false, parent: false },
        // no participants at all: WhatsApp does not send them for a group you are not in
        { id: LEFT2, readOnly: false, member: null, participants: 0, ended: false, parent: false },
        { id: WORK, readOnly: false, member: true, participants: 2, ended: false, parent: false },
        ...(more.extra ?? [])
    ];
    beforeEach(() => {
        bot.createGroup(WORK, 'Trabalho', [bot.OWNER.jid, OTHER.jid]).isReadOnly = true;
        bot.client.pupPage = { evaluate: states() };
    });
    afterEach(() => { delete bot.client.pupPage; });

    test('lists only the groups you left (not an announce group); -l does not show them', async () => {
        bot.client.pupPage = { evaluate: async () => [] };
        assert.match((await bot.reply('/leave -d'))[0], /Nenhum grupo de que você já saiu/);
        bot.client.pupPage = { evaluate: states() };
        bot.createGroup(LEFT, 'Antigo', []);
        bot.createGroup(LEFT2, 'Bairro', []);
        const [list] = await bot.reply('/leave -d');
        assert.match(list, /^👥 \*GRUPOS DE QUE VOCÊ SAIU\* \(2\)\n\n1\. Antigo\n2\. Bairro\n\n💡 \*Dicas\*\n\/leave -d -yes/);
        const [groups] = await bot.reply('/leave -l');
        assert.doesNotMatch(groups, /Antigo|Bairro/);
        assert.match(groups, /Trabalho/, 'an announce group is still yours');
        assert.ok(bot.client.chats.has(LEFT), 'without -yes, nothing is deleted');
    });

    test('-d -v: each group with what WhatsApp says of it', async () => {
        bot.createGroup(LEFT, 'Antigo', []);
        const [r] = await bot.reply('/leave -d -v');
        assert.match(r, /🚪 Antigo · ro=1 member=false n=3 ended=0/);
        assert.match(r, /👥 Trabalho · ro=0 member=true n=2 ended=0/);
    });

    test('-d -yes deletes them all; a failure has its own line', async () => {
        const gone = [];
        Object.assign(bot.createGroup(LEFT, 'Antigo', []), { async delete() { gone.push(LEFT); } });
        Object.assign(bot.createGroup(LEFT2, 'Bairro', []), { async delete() { throw new Error('falhou'); } });
        const [r] = await bot.reply('/leave -d -yes', { expectedError: true });
        assert.deepEqual(gone, [LEFT]);
        assert.equal(r, '🗑️ Apaguei 1 conversa de grupo:\n👥 Antigo\n\n❌ Não consegui apagar 👥 Bairro: falhou.');
    });
});

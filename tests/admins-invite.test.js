/*
 * /promote, /demote (the admin of whoever is in the group) and /invite (the invite link).
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER } = bot;
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano' };

let group;
let calls;

beforeEach(async () => {
    await bot.restart();
    bot.createContact(CICLANO.jid, CICLANO.name);
    group = bot.createGroup(GROUP, 'Família', [
        { jid: OWNER.jid, isAdmin: true },
        { jid: OTHER.jid, isAdmin: true },
        CICLANO.jid
    ]);
    calls = [];
    group.promoteParticipants = async (ids) => { calls.push(['promote', ids]); return { status: 200 }; };
    group.demoteParticipants = async (ids) => { calls.push(['demote', ids]); return { status: 200 }; };
    group.getInviteCode = async () => 'ABC123';
    group.revokeInvite = async () => 'NOVO456';
});

describe('/promote e /demote', () => {
    test('/promote por menção, nome e número', async () => {
        assert.deepEqual(await bot.reply(`/promote +${CICLANO.jid.split('@')[0]}`), ['✅ Ciclano agora é admin do grupo.']);
        assert.deepEqual(calls, [['promote', [CICLANO.jid]]]);

        group.participants.find(p => p.id._serialized === CICLANO.jid).isAdmin = false;
        assert.deepEqual(await bot.reply('/promote /Ciclano/'), ['✅ Ciclano agora é admin do grupo.']);
    });

    test('respondendo uma mensagem: quem a escreveu', async () => {
        const quoted = bot.createMessage({ text: 'oi', de: CICLANO.jid });
        const [r] = await bot.reply('/promote', { quoted });
        assert.equal(r, '✅ Ciclano agora é admin do grupo.');
        assert.deepEqual(calls, [['promote', [CICLANO.jid]]]);
    });

    test('avisos: já é admin, não é do grupo, sem ninguém', async () => {
        assert.deepEqual(await bot.reply(`/promote +${OTHER.user}`), ['⚠️ Fulano já é admin.']);
        bot.createContact('5521955555555@c.us', 'Forasteiro');
        assert.deepEqual(await bot.reply('/promote +5521955555555'), ['⚠️ Forasteiro não está neste grupo.']);
        assert.match((await bot.reply('/promote'))[0], /`\/promote \[\/contato\/\|@menção\|\+número\]\.\.\./);
        assert.deepEqual(calls, []);
    });

    test('/demote tira o admin; quem não é admin e o criador do grupo recebem aviso', async () => {
        assert.deepEqual(await bot.reply(`/demote +${OTHER.user}`), ['✅ Fulano deixou de ser admin do grupo.']);
        assert.deepEqual(calls, [['demote', [OTHER.jid]]]);

        assert.deepEqual(await bot.reply('/demote /Ciclano/'), ['⚠️ Ciclano não é admin.']);

        group.participants.find(p => p.id._serialized === OTHER.jid).isSuperAdmin = true;
        assert.deepEqual(await bot.reply(`/demote +${OTHER.user}`), ['🚫 Fulano criou o grupo: o admin não pode ser tirado.']);
        assert.equal(calls.length, 1);
    });

    test('várias pessoas de uma vez', async () => {
        const r = await bot.reply(`/promote +${CICLANO.jid.split('@')[0]} +${OTHER.user}`);
        assert.deepEqual(r, ['✅ Ciclano agora é admin do grupo.', '⚠️ Fulano já é admin.']);
    });

    test('o participante com @lid é achado pelo telefone', async () => {
        group.participants.push({ id: { _serialized: '999@lid', user: '999' }, isAdmin: false, isSuperAdmin: false });
        bot.client.lids.set('999@lid', '5521966666666@c.us');
        bot.createContact('5521966666666@c.us', 'Beltrano');
        assert.deepEqual(await bot.reply('/promote +5521966666666'), ['✅ Beltrano agora é admin do grupo.']);
        assert.deepEqual(calls, [['promote', ['999@lid']]]);
    });

    test('a conta do bot precisa ser admin do grupo', async () => {
        group.participants.find(p => p.id._serialized === OWNER.jid).isAdmin = false;
        assert.match((await bot.reply(`/promote +${CICLANO.jid.split('@')[0]}`))[0], /^🚫 A sua conta não é admin deste grupo/);
        assert.deepEqual(calls, []);
    });

    test('o WhatsApp recusando: a resposta traz o motivo', async () => {
        group.promoteParticipants = async () => ({ status: 403 });
        const r = await bot.execute(`/promote +${CICLANO.jid.split('@')[0]}`, { expectedError: true });
        assert.equal(r[0].text, '❌ O WhatsApp recusou a mudança para Ciclano: status 403');
    });

    test('fora de grupo', async () => {
        assert.deepEqual(await bot.reply('/promote @Fulano', { chat: OTHER.jid }), ['Apenas utilizado dentro de grupos. No privado, o grupo primeiro: /comando /Nome do grupo/ ...']);
        assert.deepEqual(await bot.reply('/demote @Fulano', { chat: OTHER.jid }), ['Apenas utilizado dentro de grupos. No privado, o grupo primeiro: /comando /Nome do grupo/ ...']);
    });
});

describe('/invite', () => {
    test('o link do grupo', async () => {
        assert.deepEqual(await bot.reply('/invite'), ['🔗 Link de convite do grupo:\nhttps://chat.whatsapp.com/ABC123']);
    });

    test('-revoke gera outro', async () => {
        assert.deepEqual(await bot.reply('/invite -r'), [
            '🔗 O link antigo deixou de valer. Novo link de convite do grupo:\nhttps://chat.whatsapp.com/NOVO456'
        ]);
    });

    test('sem o código (a conta não é admin): o aviso', async () => {
        group.getInviteCode = async () => undefined;
        const [r] = await bot.execute('/invite', { expectedError: true });
        assert.match(r.text, /^❌ Não consegui o link de convite: O WhatsApp não deu o link/);
    });

    test('getInviteCode quebrado no WhatsApp Web (módulo sumido): o código vem pelo caminho de reserva', async () => {
        group.getInviteCode = async () => { throw new TypeError("Cannot read properties of undefined (reading 'fetchMexGroupInviteCode')"); };
        const { client } = bot.src('client');
        const saved = client.pupPage;
        const asked = [];
        // the bundle of "Invite via link" first, then fetchMexGroupInviteCode with the group id
        client.pupPage = { evaluate: async (fn, o) => {
            asked.push(o);
            if (o.fn === 'fetchMexGroupInviteCode') return { ok: true, value: { code: 'RESERVA789' }, via: 'WAWebMexFetchGroupInviteCodeJob.fetchMexGroupInviteCode' };
            if (o.fn === 'resetGroupInviteCode') return { ok: true, value: { code: 'NOVO999' }, via: 'WAWebGroupInviteJob.resetGroupInviteCode' };
            return { ok: false, errors: ['?'] };
        } };
        group.revokeInvite = async () => { throw new TypeError("Cannot read properties of undefined (reading 'resetGroupInviteCode')"); };
        try {
            assert.deepEqual(await bot.reply('/invite'), ['🔗 Link de convite do grupo:\nhttps://chat.whatsapp.com/RESERVA789']);
            assert.deepEqual(asked[0].bundles, ['WAWebGroupInviteLinkDrawerLoadable']);
            assert.deepEqual(asked[0].args, [GROUP]);
            assert.match((await bot.reply('/invite -revoke'))[0], /https:\/\/chat\.whatsapp\.com\/NOVO999/);
            assert.deepEqual([asked.at(-1).fn, asked.at(-1).wids], ['resetGroupInviteCode', [0]]);
        } finally {
            client.pupPage = saved;
        }
    });

    test('link do GitHub (/blob/) vira o da imagem (raw)', () => {
        const { rawGithub } = bot.src('commands/group');
        assert.equal(rawGithub('https://github.com/jpereira/zapbot/blob/main/docs/assets/logo.png'),
            'https://raw.githubusercontent.com/jpereira/zapbot/main/docs/assets/logo.png');
        assert.equal(rawGithub('https://example.com/a.png'), 'https://example.com/a.png');
    });

    test('fora de grupo; e um usuário comum não usa (admin, não delegável)', async () => {
        assert.deepEqual(await bot.reply('/invite', { chat: OTHER.jid }), ['Apenas utilizado dentro de grupos. No privado, o grupo primeiro: /comando /Nome do grupo/ ...']);
        assert.deepEqual(await bot.reply('/invite', { de: OTHER.jid }), [], 'o bot não responde a quem não é admin');
    });
});

describe('no privado, o grupo primeiro', () => {
    const chat = OTHER.jid;

    test('/g.promote /Grupo/ e "Grupo": age no grupo, a resposta fica no privado', async () => {
        assert.deepEqual(await bot.reply(`/g.promote /Família/ +${CICLANO.jid.split('@')[0]}`, { chat }), ['✅ Ciclano agora é admin do grupo.']);
        assert.deepEqual(calls, [['promote', [CICLANO.jid]]]);
        group.participants.find(p => p.id._serialized === CICLANO.jid).isAdmin = false;
        assert.deepEqual(await bot.reply('/promote "Família" /Ciclano/', { chat }), ['✅ Ciclano agora é admin do grupo.']);
        group.participants.find(p => p.id._serialized === CICLANO.jid).isAdmin = true;
        assert.deepEqual(await bot.reply(`/g.demote ${GROUP} /Ciclano/`, { chat }), ['✅ Ciclano deixou de ser admin do grupo.']);
    });

    test('outros comandos de grupo também (/g.members, /g.invite)', async () => {
        assert.match((await bot.reply('/g.members /Família/', { chat }))[0], /Ciclano/);
        assert.match((await bot.reply('/g invite /Família/', { chat }))[0], /ABC123/);
    });

    test('sem grupo, ou um que não existe: avisa', async () => {
        assert.match((await bot.reply('/promote /Ciclano/', { chat }))[0], /grupo/i);
        assert.match((await bot.reply('/g.promote /Nenhum Grupo Assim/ /Ciclano/', { chat }))[0], /grupo/i);
        assert.match((await bot.reply('/g.promote 123-456@g.us /Ciclano/', { chat }))[0], /não é um grupo/);
        assert.deepEqual(calls, []);
    });
});

describe('$ME, @ME, me: quem digitou', () => {
    test('o dono: a conta do bot', async () => {
        for (const me of ['$ME', '@ME', 'me']) assert.match((await bot.reply(`/promote ${me}`))[0], /já é admin/);
        assert.deepEqual(calls, []);
    });

    test('um admin do bot no privado: ele mesmo, no grupo pelo nome', async () => {
        await bot.setSetting('bot.admins', [CICLANO.jid.split('@')[0]]);
        const de = CICLANO.jid;
        const chat = CICLANO.jid;
        assert.deepEqual(await bot.reply('/g.promote /Família/ $ME', { de, chat }), ['✅ Ciclano agora é admin do grupo.']);
        group.participants.find(p => p.id._serialized === CICLANO.jid).isAdmin = false;
        assert.deepEqual(await bot.reply('/g.promote /Família/ @ME', { de, chat }), ['✅ Ciclano agora é admin do grupo.']);
        assert.deepEqual(calls, [['promote', [CICLANO.jid]], ['promote', [CICLANO.jid]]]);
    });
});

describe('/g.list e #N, /g.add, /g.kick, /g.photo <url>', () => {
    const chat = OTHER.jid;

    test('/g.list marca 👑 onde o bot é admin; admin filtra; #N no privado, recusado no grupo', async () => {
        bot.createGroup('120363000000000002@g.us', 'Amigos', [OWNER.jid, CICLANO.jid]);
        const [list] = await bot.reply('/g.list', { chat });
        assert.match(list, /1\. Amigos/);
        assert.match(list, /2\. 👑 Família/);
        const [admins] = await bot.reply('/g.list admin', { chat });
        assert.match(admins, /1\. 👑 Família/);
        assert.doesNotMatch(admins, /Amigos/);
        assert.deepEqual(await bot.reply('/g.promote #1 /Ciclano/', { chat }), ['✅ Ciclano agora é admin do grupo.']);
        assert.match((await bot.reply('/g.promote #9 /Ciclano/', { chat }))[0], /fora da lista/);
        assert.match((await bot.reply('/g.desc #1 Nova descrição'))[0], /Aqui dentro não precisa do #1: \/g\.desc Nova descrição/);
    });

    test('/g.add: adiciona; quem não permite recebe o link no privado; admins|all segue sendo a configuração', async () => {
        const added = [];
        group.addParticipants = async ([id]) => {
            added.push(id);
            return { [id]: id === CICLANO.jid ? { code: 403, isInviteV4Sent: false } : { code: 200 } };
        };
        bot.createContact('5521955555555@c.us', 'Maria');
        const r = await bot.reply('/g.add +5521955555555 /Ciclano/');
        assert.deepEqual(r.slice(-1), ['✅ Maria entrou no grupo.\n📨 Ciclano não permite ser adicionado: mandei o link do convite no privado.']);
        assert.ok(bot.client.sent.some(e => e.chatId === CICLANO.jid && /chat\.whatsapp\.com\/ABC123/.test(e.content)));
        group.setAddMembersAdminsOnly = async () => true;
        assert.match((await bot.reply('/g.add admins'))[0], /adicionar/i);
    });

    test('/g.kick: remove; o criador e o próprio bot ficam', async () => {
        const removed = [];
        group.removeParticipants = async (ids) => { removed.push(...ids); return { status: 200 }; };
        assert.deepEqual(await bot.reply('/g.kick /Ciclano/'), ['✅ Ciclano saiu do grupo.']);
        assert.deepEqual(removed, [CICLANO.jid]);
        group.participants.find(p => p.id._serialized === OTHER.jid).isSuperAdmin = true;
        assert.match((await bot.reply(`/g.kick +${OTHER.user}`))[0], /criou o grupo/);
        assert.match((await bot.reply('/g.kick $me'))[0], /não me removo/);
    });

    test('/g.photo <url>: a imagem da URL; o que não é imagem é recusado', async () => {
        let picture = null;
        group.setPicture = async (media) => { picture = media; return true; };
        bot.network.responder('get', '8.8.4.4/ok.png', bot.network.http({ data: Buffer.from('png'), headers: { 'content-type': 'image/png' } }));
        bot.network.responder('get', '8.8.4.4/page', bot.network.http({ data: Buffer.from('<html>'), headers: { 'content-type': 'text/html' } }));
        assert.match((await bot.reply('/g.photo http://8.8.4.4/ok.png'))[0], /foto/i);
        assert.equal(picture.mimetype, 'image/png');
        picture = null;
        assert.match((await bot.reply('/g.photo #1 http://8.8.4.4/page', { chat }))[0], /não é uma imagem/);
        assert.equal(picture, null);
    });
});

test('/g.leave #N: the no. of the list, as in the other /g.*', async () => {
    bot.createGroup('120363000000000003@g.us', 'Vazio', [OWNER.jid]);
    await bot.reply('/g.list', { chat: OTHER.jid });
    assert.match((await bot.reply('/g.leave #2', { chat: OTHER.jid })).join('\n'), /Vazio/);
    assert.ok(!bot.client.chats.has('120363000000000003@g.us'));
});

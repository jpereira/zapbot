/*
 * The Groups page (src/web/groups.js): the list with what each group has on, a group's detail, and the /g.* commands
 * run in the group from the web (the reply comes back to the page, nothing goes to the group).
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER } = bot;
const groups = bot.src('web/groups');
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano' };

let group;

beforeEach(async () => {
    await bot.restart();
    bot.createContact(CICLANO.jid, CICLANO.name);
    group = bot.createGroup(GROUP, 'Família', [{ jid: OWNER.jid, isAdmin: true }, OTHER.jid, CICLANO.jid]);
});

const run = (line, chatId = GROUP) => groups.run({ chatId, line });

test('overview: the groups with the badges of what is on', async () => {
    let g = (await groups.overview()).groups.find(x => x.id === GROUP);
    assert.equal(g.name, 'Família');
    assert.equal(g.members, 3);
    assert.equal(g.admin, true);
    assert.deepEqual([g.welcome, g.goodbye, g.antilink, g.antitag, g.antibadword, g.warns, g.ignored], [false, false, null, null, null, 0, false]);

    await bot.reply('/welcome -on');
    await bot.reply('/antilink -delete');
    await bot.reply('/antibadword -warn -add bobo');
    await bot.reply(`/warn +${CICLANO.jid.split('@')[0]} spam`);
    g = (await groups.overview()).groups.find(x => x.id === GROUP);
    assert.deepEqual([g.welcome, g.goodbye, g.antilink, g.antitag, g.antibadword, g.warns], [true, false, 'delete', null, 'warn', 1]);
});

test('detail: members (with warnings), greetings and rules; a chat that is not a group is not found', async () => {
    await bot.reply('/goodbye Tchau {name}!');
    await bot.reply('/antilink -warn -allow youtube.com');
    await bot.reply('/antitag -remove -min 5');
    await bot.reply(`/warn +${OTHER.user} flood`);
    const d = await groups.detail({ chatId: GROUP });
    assert.equal(d.ok, true);
    assert.equal(d.name, 'Família');
    assert.equal(d.admin, true);
    const fulano = d.members.find(m => m.id === OTHER.jid);
    assert.equal(fulano.number, OTHER.user);
    assert.equal(fulano.warns, 1);
    assert.equal(d.members.find(m => m.me)?.id, OWNER.jid);
    assert.deepEqual(d.greetings.goodbye, { on: true, text: 'Tchau {name}!', default: d.greetings.goodbye.default });
    assert.equal(d.greetings.welcome.on, false);
    assert.deepEqual(d.antilink, { mode: 'warn', allowed: ['youtube.com'] });
    assert.deepEqual(d.antitag, { mode: 'remove', min: 5 });
    assert.equal(d.warns[0].reason, 'flood');

    assert.deepEqual(await groups.detail({ chatId: OWNER.jid }), { ok: false, error: 'notFound' });
});

test('run: the command runs in the group as you; the reply comes back and nothing goes to the group', async () => {
    const before = bot.client.sent.length;
    const r = await run('/welcome Oi {name}, bem-vindo ao {group}');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.match(r.replies.join('\n'), /Oi \{name\}, bem-vindo ao \{group\}/);
    assert.equal(bot.client.sent.length, before);
    assert.equal((await groups.detail({ chatId: GROUP })).greetings.welcome.text, 'Oi {name}, bem-vindo ao {group}');

    assert.equal((await run('/antibadword -delete -add feio')).ok, true);
    assert.deepEqual((await groups.detail({ chatId: GROUP })).antibadword, { mode: 'delete', words: ['feio'] });
    assert.equal((await run('/welcome -off')).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).greetings.welcome.on, false);

    // the Members tab: warn with a reason, then clear
    assert.equal((await run(`/warn +${OTHER.user} spam`)).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).members.find(m => m.id === OTHER.jid).warns, 1);
    assert.equal((await run(`/warn -clear +${OTHER.user}`)).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).members.find(m => m.id === OTHER.jid).warns, 0);
});

test('run: only the group commands; /bot only +i/-i/+u/-u; an unknown group fails', async () => {
    assert.deepEqual(await run('/set bot.admins 1'), { ok: false, error: 'command' });
    assert.deepEqual(await run('/bot -restart'), { ok: false, error: 'command' });
    assert.deepEqual(await run('/welcome -on', '999@g.us'), { ok: false, error: 'notFound' });
    assert.deepEqual(await run('/welcome -on', OWNER.jid), { ok: false, error: 'notFound' });
});

test('run: /bot +i ignores this group and /bot -i undoes it; /bot +u lets the group use the bot', async () => {
    assert.equal((await run('/bot +i')).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).ignored, true);
    assert.equal((await groups.overview()).groups.find(x => x.id === GROUP).ignored, true);
    assert.equal((await run('/bot -i')).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).ignored, false);

    // bot.users "all": the group already uses the bot (the page says so instead of the switch)
    await bot.setSetting('bot.users', ['all']);
    assert.equal((await groups.detail({ chatId: GROUP })).users.all, true);
    await bot.setSetting('bot.users', []);
    assert.equal((await run('/bot +u')).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).users.group, true);
    assert.equal((await groups.overview()).groups.find(x => x.id === GROUP).users.group, true);
    assert.equal((await run('/bot -u')).ok, true);
    assert.equal((await groups.detail({ chatId: GROUP })).users.group, false);
});

test('leave: the bot leaves the group', async () => {
    let left = 0;
    group.leave = async () => { left++; };
    assert.deepEqual(await groups.leave({ chatId: GROUP }), { ok: true });
    assert.equal(left, 1);
    assert.deepEqual(await groups.leave({ chatId: OWNER.jid }), { ok: false, error: 'notFound' });
});

test('detail: the group comes from WhatsApp Web in one read (an @lid with its phone), never getContacts() nor getChatById()', async () => {
    const LID = '123456789012345@lid';
    group.participants.push({ id: { _serialized: LID, user: '123456789012345' }, isAdmin: false, isSuperAdmin: false });
    const { client } = bot.src('client');
    const saved = { pupPage: client.pupPage, getContacts: client.getContacts, getChatById: client.getChatById };
    let evaluated = 0;
    client.pupPage = {
        evaluate: async (fn, chatId) => {
            evaluated++;
            assert.equal(chatId, GROUP);
            return {
                id: GROUP, name: 'Família', description: 'a descrição', createdAt: 1_700_000_000_000, owner: OWNER.jid,
                announce: true, restrict: false, memberAddMode: 'admin_add',
                members: [
                    { id: OWNER.jid, user: OWNER.jid.split('@')[0], phone: OWNER.jid.split('@')[0], name: 'Eu', admin: true, creator: false, me: true },
                    { id: LID, user: '123456789012345', phone: '5511988887777', name: 'Beltrano', admin: false, creator: false, me: false }
                ]
            };
        }
    };
    client.getContacts = async () => { throw new Error('getContacts must not be called'); };
    client.getChatById = async () => { throw new Error('getChatById must not be called'); };
    try {
        const d = await groups.detail({ chatId: GROUP });
        assert.equal(evaluated, 1);
        assert.equal(d.admin, true);
        const lid = d.members.find(m => m.id === LID);
        assert.deepEqual([lid.number, lid.name, lid.me], ['5511988887777', 'Beltrano', false]);
        assert.deepEqual([d.name, d.description, d.createdAt], ['Família', 'a descrição', 1_700_000_000_000]);
        assert.deepEqual(d.settings, { send: 'admins', edit: 'all', add: 'admins' });
        assert.equal(d.members.find(m => m.id === OWNER.jid).creator, true);
    } finally {
        Object.assign(client, saved);
    }
});

/*
 * /for: one command for each person of a list ($MEMBERS, $ADMINS, $MENTIONED, $REPLY, @mention, /name/, +number),
 * in the bash form ($u in ...; do ...; done) or the short one (... do ...), with a summary, -dry, and yes or no first
 * for many people or a command that changes the group.
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, OTHERAlt, processes } = bot;
const ANA = { jid: '5521922222222@c.us', name: 'Ana' };
const BETO = { jid: '5521933333333@c.us', name: 'Beto' };
const GROUP = '120363000000000099@g.us';
const { forPerson, readFor } = bot.src('commands/for');

beforeEach(async () => {
    await bot.restart();
    await bot.setSetting('for.pauseSeconds', 0);
    for (const p of [ANA, BETO]) bot.createContact(p.jid, p.name);
    bot.createGroup(GROUP, 'Turma', [{ jid: OWNER.jid, isAdmin: true }, OTHERAlt.jid, { jid: ANA.jid, isAdmin: true }, BETO.jid]);
});

const inGroup = (extra = {}) => ({ chat: GROUP, ...extra });

describe('the parts', () => {
    test('the bash form and the short one, with the options before', () => {
        assert.deepEqual(readFor('-d $u in $MEMBERS; do /profile $u; done'),
            { options: { stop: false, dry: true, status: false }, variable: 'u', list: '$MEMBERS', command: '/profile $u' });
        assert.deepEqual(readFor('$x in @a /b/ do /whois $x').variable, 'x', 'without ";" and "done" too');
        assert.equal(readFor('@ana +5521911111111 do /whois $u -a').command, '/whois $u -a');
        assert.equal(readFor('/whois sem do').implicit, true, 'straight a command: everyone in the group');
        assert.equal(readFor('nem comando nem do'), null);
    });

    test('$u is the @mention (the id the group knows, a @lid too), $u.name the name, $u.num the +number', () => {
        const p = { number: '+5521922222222', name: 'Ana $1', mention: '123456789012345@lid' };
        assert.equal(forPerson('/me Olá $u, $u.name! ${u} $u.num', 'u', p), '/me Olá @123456789012345, Ana $1! @123456789012345 +5521922222222');
        assert.equal(forPerson('/x $uo', 'u', p), '/x $uo', '$go is not $u');
        assert.equal(forPerson('/x $u', 'u', { number: '+5521922222222', name: 'Ana' }), '/x @5521922222222', 'no group id: the number');
    });
});

describe('/for in a group', () => {
    test('-dry $MEMBERS: one command per person, without the bot (you) and who typed it', async () => {
        const [reply] = await bot.replyAlt('/for -dry $u in $MEMBERS; do /profile $u; done', inGroup());
        assert.match(reply, /3 comandos/);
        for (const n of ['5521911111111', '5521922222222', '5521933333333']) assert.match(reply, new RegExp(`/profile @${n}`));
        assert.doesNotMatch(reply, /5521900000000/, 'not the bot');
        assert.match(reply, /\(Ana\)/);
    });

    test('the shorts: $M is $MEMBERS, $A is $ADMINS', async () => {
        assert.match((await bot.replyAlt('/for -d $M do /profile $u', inGroup()))[0], /3 comandos/);
        assert.match((await bot.replyAlt('/for -d $u in $A; do /profile $u; done', inGroup()))[0], /1 comandos[\s\S]*@5521922222222/);
    });

    test('$ADMINS: only the admins (without the bot)', async () => {
        const [reply] = await bot.replyAlt('/for -d $ADMINS do /profile $u', inGroup());
        assert.match(reply, /1 comandos/);
        assert.match(reply, /@5521922222222/);
    });

    test('it just runs, with no question: each command answers as if typed, with no summary', async () => {
        const r = await bot.replyAlt('/for +5521922222222 +5521933333333 do /ascii $u.name', inGroup());
        assert.equal(r.length, 2, 'the two /ascii, nothing else');
        assert.ok(!r.some(x => /Rodar|de 2 ok|Responda/.test(x)));
    });

    test('-status: what will run before, and the ✅/❌ of each person after', async () => {
        const r = await bot.replyAlt('/for -status +5521922222222 +5521933333333 do /ascii $u.name', inGroup());
        assert.match(r[0], /\/ascii\* para \*2\* pessoa/);
        assert.match(r[0], /\(Ana\)[\s\S]*\(Beto\)/);
        assert.match(r.at(-1), /\/ascii\*: 2 de 2 ok[\s\S]*✅ Ana[\s\S]*✅ Beto/);
        assert.match((await bot.replyAlt('/for -s $ADMINS do /ascii $u', inGroup())).at(-1), /1 de 1 ok/, '-s is -status');
    });

    test('even a command that changes the group, or many people, runs with no question', async () => {
        const many = Array.from({ length: 6 }, (_, i) => `+55219444444${String(i).padStart(2, '0')}`);
        for (const [i, n] of many.entries()) bot.createContact(`${n.slice(1)}@c.us`, `Pessoa ${i}`);
        const r = await bot.replyAlt(`/for -s ${many.join(' ')} do /ascii $u`, inGroup());
        assert.match(r.at(-1), /6 de 6 ok/);
        assert.ok(!r.some(x => /Responda/.test(x)));
    });

    test('/me Olá $u: a real mention (the blue link): the text has @<id> and the message goes with mentions', async () => {
        await bot.execute('/for +5521922222222 +5521933333333 do /me Olá $u', inGroup());
        const sent = bot.client.sent.filter(m => /^Olá @/.test(String(m.content)));
        assert.deepEqual(sent.map(m => m.content), ['Olá @5521922222222', 'Olá @5521933333333']);
        assert.deepEqual(sent.map(m => m.options?.mentions), [[ANA.jid], [BETO.jid]]);
    });

    test('$u.name and $u.num: plain text, with no mention', async () => {
        await bot.execute('/for +5521922222222 do /me Oi $u.name ($u.num)', inGroup());
        const sent = bot.client.sent.find(m => /^Oi /.test(String(m.content)));
        assert.equal(sent.content, 'Oi Ana (+5521922222222)');
        assert.equal(sent.options?.mentions, undefined);
    });

    test('a command that takes a person finds it by the mention of the round (/profile $u)', async () => {
        const r = await bot.replyAlt('/for -s +5521922222222 do /profile $u', inGroup());
        assert.match(r.at(-1), /1 de 1 ok/);
    });

    test('a pipe in each round: /for ... do /calc 2+2 | /tts $u', async () => {
        await bot.execute('/for +5521922222222 do /calc 2+2 | /tts -q oi $u.name', inGroup());
        assert.equal(processes.spoken, 'oi Ana');
    });
});

describe('no list: everyone in the group', () => {
    test('/for /comando $u is $MEMBERS, and it runs with no question', async () => {
        assert.deepEqual(readFor('/profile $u'), { options: { stop: false, dry: false, status: false }, variable: 'u|user|a|admin', list: '$MEMBERS', command: '/profile $u', implicit: true });
        assert.equal(readFor('/profile $a').list, '$ADMINS', '$a: only the admins');
        assert.equal(readFor('/profile $admin').list, '$ADMINS');
        assert.equal(readFor('/profile $user').list, '$MEMBERS');
        const r = await bot.replyAlt('/for -s /ascii $u.name', inGroup());
        assert.match(r.at(-1), /\/ascii\*: 3 de 3 ok/);
    });

    test('/for /x $a: only the admins; $user and $admin work as $u and $a; $USERS, $U, $ADMINS as lists', async () => {
        assert.match((await bot.replyAlt('/for -d /profile $a', inGroup()))[0], /1 comandos[\s\S]*@5521922222222/);
        assert.match((await bot.replyAlt('/for -d /profile $admin', inGroup()))[0], /1 comandos/);
        assert.match((await bot.replyAlt('/for -d /profile $user', inGroup()))[0], /3 comandos/);
        assert.match((await bot.replyAlt('/for -d $USERS do /profile $u', inGroup()))[0], /3 comandos/);
        assert.match((await bot.replyAlt('/for -d $USER do /profile $u', inGroup()))[0], /3 comandos/, '$USER still works');
        assert.match((await bot.replyAlt('/for -d $U do /profile $u.name', inGroup()))[0], /3 comandos[\s\S]*\/profile Ana/);
        assert.match((await bot.replyAlt('/for -d $ADMIN do /profile $u', inGroup()))[0], /1 comandos/);
    });

    test('-dry: the commands for everyone, without asking; with "do" it is a list (a /name/ is not a command)', async () => {
        const [dry] = await bot.replyAlt('/for -dry /profile $u', inGroup());
        assert.match(dry, /3 comandos/);
        assert.equal(readFor('/Ana/ do /whois $u').list, '/Ana/');
    });

    test('in a private chat there is no implicit list', async () => {
        assert.match((await bot.replyAlt('/for /profile $u', { chat: OWNER.jid }))[0], /não é um grupo/);
    });
});

describe('the mistakes', () => {
    test('without $u in the command, $MEMBERS outside a group, nobody, too many, /for inside /for', async () => {
        assert.match((await bot.replyAlt('/for $MEMBERS do /ping', inGroup()))[0], /não usa \$u/);
        assert.match((await bot.replyAlt('/for $MEMBERS do /profile $u', { chat: OWNER.jid }))[0], /\$MEMBERS só existe num grupo/);
        assert.match((await bot.replyAlt('/for $MENTIONED do /profile $u', inGroup()))[0], /Ninguém na lista/);
        await bot.setSetting('for.maxPeople', 2);
        assert.match((await bot.replyAlt('/for -d $MEMBERS do /profile $u', inGroup()))[0], /3 pessoas: o máximo é 2/);
        await bot.setSetting('for.maxPeople', 50);
        const r = await bot.replyAlt('/for +5521922222222 do /for $u do /ping', inGroup());
        assert.ok(r.some(x => /dentro de outro/.test(x)));
        assert.match(bot.src('commands/base').commandUsage('/for'), /\/for/);
        assert.match((await bot.replyAlt('/for qualquer coisa', inGroup()))[0], /\/for/, 'not a command, no do: the usage');
    });
});

describe('given to a user (/bot +cmd /for): each round is checked', () => {
    beforeEach(async () => {
        await bot.setSetting('bot.users', [OTHERAlt.user]);
        await bot.setSetting('bot.users.cmds', [`${OTHERAlt.user}=/for,/ascii`]);
    });
    const asUser = { chat: GROUP, de: OTHERAlt.jid };

    test('a command the user has runs', async () => {
        const ok = await bot.replyAlt('/for -s +5521922222222 do /ascii $u.name', asUser);
        assert.match(ok.at(-1), /1 de 1 ok/);
    });

    test('a command they do not have: ONE warning and nothing runs (no flood of refusals, one per person)', async () => {
        const r = await bot.replyAlt('/for +5521922222222 +5521933333333 do /demote $u', asUser);
        assert.deepEqual(r, ['🔒 Sem permissão para /demote. O /for não rodou para ninguém.']);
    });

    test('a pipe: every stage is checked before; one missing stops it all, the allowed ones do not run either', async () => {
        await bot.setSetting('bot.users.cmds', [`${OTHERAlt.user}=/for,/ascii,/profile`]);
        const r = await bot.replyAlt('/for $M do /profile $u | /gpt resuma', asUser);
        assert.deepEqual(r, ['🔒 Sem permissão para /gpt. O /for não rodou para ninguém.']);
        assert.ok(!bot.client.sent.some(m => m.options?.caption?.startsWith('Contato:')), 'no /profile ran');
        const dry = await bot.replyAlt('/for -dry $M do /profile $u | /gpt resuma', asUser);
        assert.match(dry[0], /Sem permissão para \/gpt/, '-dry tells it too');
    });
});

describe('several lines, like bash', () => {
    test('"done" on its own line closes it, with or without ";" before it (a line break is a ";")', () => {
        for (const text of ['$t in $USERS; do\n  /me Fodase $t\ndone', '$t in $USERS; do\n  /me Fodase $t;\ndone', '$t in $USERS\ndo\n  /me Fodase $t\ndone']) {
            const r = readFor(text);
            assert.equal(r.variable, 't', text);
            assert.equal(r.command.trim(), '/me Fodase $t', text);
        }
        assert.equal(readFor('/me Olá $u\ndone').command, '/me Olá $u', 'with no list too');
        assert.equal(readFor('$USERS do\n/me Oi $u\ndone').command, '/me Oi $u');
    });
});

describe('several commands for each person, like bash', () => {
    test('one per line: /profile and then /me, for each person', async () => {
        const r = await bot.execute('/for $t in +5521922222222 +5521933333333; do\n  /profile $t\n  /me Olá $t, bem-vindo!\ndone', inGroup());
        const texts = r.map(m => String(m.text ?? m.options?.caption ?? ''));
        assert.ok(!texts.some(x => /Nenhum contato/.test(x)), texts.join('\n'));
        // the profile of each person, then the /me for them, in order (the caption's own form is /profile's)
        const order = texts.filter(x => /^Contato: |^Olá @/.test(x)).map(x => (x.startsWith('Contato: ') ? '/profile' : x.slice(0, 22)));
        assert.deepEqual(order, ['/profile', 'Olá @5521922222222, be', '/profile', 'Olá @5521933333333, be']);
    });

    test('";" between commands on one line splits them; a ";" inside a text does not', async () => {
        const r = await bot.replyAlt('/for -d +5521922222222 do /profile $u; /me Olá; tudo bem, $u.name?', inGroup());
        assert.match(r[0], /2 comandos/);
        assert.match(r[0], /\/profile @5521922222222 · \/me Olá; tudo bem, Ana\?/);
    });

    test('every command is checked before: a missing one (even the second) stops it all', async () => {
        await bot.setSetting('bot.users', [OTHERAlt.user]);
        await bot.setSetting('bot.users.cmds', [`${OTHERAlt.user}=/for,/ascii`]);
        const r = await bot.replyAlt('/for +5521922222222 do\n/ascii $u.name\n/demote $u\ndone', { chat: GROUP, de: OTHERAlt.jid });
        assert.deepEqual(r, ['🔒 Sem permissão para /demote. O /for não rodou para ninguém.']);
    });
});

/*
 * /for like bash: "if $u =~ regex; then ...; else ...; fi" (=~ !~ on the name, == != on people), -skip, and the
 * guards against floods and abuse (risky regex, nesting, too many commands, a /for hidden in a pipe).
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, OTHER } = bot;
const ANA = { jid: '5521922222222@c.us', name: 'Ana' };
const BETO = { jid: '5521933333333@c.us', name: 'Beto' };
const CARLA = { jid: '5521944444444@c.us', name: 'Cárla Silva' };
const GROUP = '120363000000000077@g.us';
const { LIMITS, readBody } = bot.src('commands/for');

beforeEach(async () => {
    await bot.restart();
    await bot.setSetting('for.pauseSeconds', 0);
    for (const p of [ANA, BETO, CARLA]) bot.createContact(p.jid, p.name);
    bot.createGroup(GROUP, 'Turma', [{ jid: OWNER.jid, isAdmin: true }, { jid: ANA.jid, isAdmin: true }, BETO.jid, CARLA.jid]);
});

const LIST = '+5521922222222 +5521933333333 +5521944444444';
const dry = async (body, list = LIST) => (await bot.reply(`/for -dry $p in ${list}; do\n${body}\ndone`, { chat: GROUP }))[0];
// "1. /me x @55... (Ana)" → { Ana: '/me x @55...' }
const plan = (reply) => Object.fromEntries([...reply.matchAll(/^\d+\. (.+?)\s+_\((.+)\)_$/gm)].map(m => [m[2], m[1]]));

describe('reading the body', () => {
    test('if/then/else/fi on lines or with ";", a "fi" outside an if is text', () => {
        const multi = readBody('/me oi\nif $p =~ ana|beto; then\n  /me A\nelse\n  /me B\nfi\n/me tchau');
        assert.deepEqual(multi.parts.map(p => (typeof p === 'string' ? p.trim() : [p.op, p.what, p.then.trim(), p.else.trim()])),
            ['/me oi', ['=~', 'ana|beto', '/me A', '/me B'], '/me tchau']);
        const one = readBody('if $p != @ana "Beto"; then /me X; fi');
        assert.deepEqual([one.parts[1].op, one.parts[1].what, one.parts[1].then.trim(), one.parts[1].else], ['!=', '@ana "Beto"', '/me X', '']);
        assert.equal(readBody('if $p ~= x; then /me X; fi').parts[1].op, '=~', '~= is =~');
        assert.deepEqual(readBody('/me fi\nfi da mãe').parts, ['/me fi\nfi da mãe'], 'no if: then/else/fi are text');
    });

    test('the mistakes: nested, missing then/fi, a wrong condition', () => {
        assert.match(readBody('if $p == x; then\nif $p == y; then /me a; fi\nfi').error, /dentro de outro if/);
        assert.match(readBody('if $p == x; then /me a').error, /\*fi\*/);
        assert.match(readBody('if $p == x\n/me a\nfi').error, /\*fi\*|\*then\*/);
        assert.match(readBody('if $p ~~ x; then /me a; fi').error, /Condição inválida/);
    });
});

describe('the conditions', () => {
    test('=~ a regex on the name, without accents or case; else for the others', async () => {
        const r = plan(await dry('if $p =~ ana|carla; then /me Menos $p.name; else /me fodase $p; fi'));
        assert.deepEqual(r, { 'Ana': '/me Menos Ana', 'Beto': '/me fodase @5521933333333', 'Cárla Silva': '/me Menos Cárla Silva' });
        assert.equal(plan(await dry('if $p =~ /SILVA$/; then /me $p.name; fi'))['Cárla Silva'], '/me Cárla Silva', '/slashes/ too');
    });

    test('!~ the opposite; without else, who does not match is left out', async () => {
        const reply = await dry('if $p !~ ^(ana|beto)$; then /me $p.name; fi');
        assert.deepEqual(plan(reply), { 'Cárla Silva': '/me Cárla Silva' });
        assert.match(reply, /1 comandos/);
    });

    test('== and != a list: +number, "Name", @mention, $ADMINS', async () => {
        assert.deepEqual(Object.keys(plan(await dry('if $p == +5521933333333 "ana"; then /me $p.name; fi'))), ['Ana', 'Beto']);
        assert.deepEqual(Object.keys(plan(await dry('if $p != $ADMINS; then /me $p.name; fi'))), ['Beto', 'Cárla Silva']);
        assert.deepEqual(Object.keys(plan(await dry('if $p == @5521944444444; then /me $p.name; fi'))), ['Cárla Silva']);
    });

    test('several ifs and commands around them, in order', async () => {
        const r = plan(await dry('/me oi $p.name\nif $p == "Ana"; then /me admin; fi\nif $p =~ beto; then /me B; else /me não-B; fi'));
        assert.equal(r.Ana, '/me oi Ana · /me admin · /me não-B');
        assert.equal(r.Beto, '/me oi Beto · /me B');
    });

    test('it really runs: each person only their branch', async () => {
        const r = await bot.execute(`/for $p in ${LIST}; do\n  if $p =~ ana; then\n    /me Menos $p.name\n  else\n    /me fodase $p.name\n  fi\ndone`, { chat: GROUP });
        const texts = r.map(m => String(m.text ?? '')).filter(x => /^(Menos|fodase)/.test(x));
        assert.deepEqual(texts, ['Menos Ana', 'fodase Beto', 'fodase Cárla Silva']);
    });

    test('the if checks its variable; no list given in a private chat still errors', async () => {
        assert.match(await dry('if $x == ana; then /me $p; fi'), /O if usa \$x, mas a variável do \/for é \$p/);
        assert.match(await dry('if $p =~ zzz; then /me $p; fi'), /Ninguém caiu num comando/);
    });
});

describe('-skip', () => {
    test('in the list (bash and short form) and at the end of a command with no list', async () => {
        assert.deepEqual(Object.keys(plan(await dry('/me $p.name', `${LIST} -skip /carla/ "Beto"`))), ['Ana']);
        const short = await bot.reply(`/for -d ${LIST} -skip $ADMINS do /me $u.name`, { chat: GROUP });
        assert.deepEqual(Object.keys(plan(short[0])), ['Beto', 'Cárla Silva']);
        const implicit = await bot.reply('/for -d /me $u.name -skip @5521933333333 +5521922222222', { chat: GROUP });
        assert.deepEqual(Object.keys(plan(implicit[0])), ['Cárla Silva']);
    });

    test('a /regex/ never closed, full of \\.: answered at once (no catastrophic backtracking)', async () => {
        const started = Date.now();
        await bot.reply(`/for -d ${LIST} -skip /${'\\.'.repeat(40)}x do /me $u.name`, { chat: GROUP });
        assert.ok(Date.now() - started < 2000, `took ${Date.now() - started} ms`);
    });

    test('with an if', async () => {
        const r = plan(await dry('if $p =~ silva; then /me S; else /me N; fi', `${LIST} -skip $ADMINS`));
        assert.deepEqual(r, { 'Beto': '/me N', 'Cárla Silva': '/me S' });
    });
});

describe('safety: floods, loops and abuse', () => {
    test('a regex with catastrophic backtracking (or too long, or broken) is refused before anything', async () => {
        assert.match(await dry('if $p =~ (a+)+$; then /me $p; fi'), /arriscada/);
        assert.match(await dry(`if $p =~ ${'a'.repeat(LIMITS.regex + 1)}; then /me $p; fi`), /arriscada/);
        assert.match(await dry('if $p =~ ([a-z; then /me $p; fi'), /Regex inválida/);
        assert.match(await dry('/me $p', `${LIST} -skip /(x*)*y/`), /arriscada/, 'in -skip too');
    });

    test('too many commands per person, ifs, runs in all, a body too big', async () => {
        const many = Array.from({ length: LIMITS.commands + 1 }, (_, i) => `/me ${i} $p`).join('\n');
        assert.match(await dry(many), /No máximo 10 comandos para cada pessoa/);
        const ifs = Array.from({ length: LIMITS.ifs + 1 }, () => 'if $p =~ a; then /me $p; fi').join('\n');
        assert.match(await dry(ifs), /No máximo 10 if/);
        assert.match(await dry(`/me ${'x'.repeat(LIMITS.body)} $p`), /passa de 4000 caracteres/);
        const saved = LIMITS.runs;
        LIMITS.runs = 4;
        try {
            assert.match(await dry('/me a $p\n/me b $p'), /6 comandos ao todo: o máximo é 4\. Nada rodou/);
        } finally {
            LIMITS.runs = saved;
        }
    });

    test('a /for or /batch in a branch, or hidden in a pipe, is refused before any round', async () => {
        assert.match(await dry('if $p =~ ana; then /for $u do /me $u; fi'), /dentro de outro/);
        assert.match(await dry('if $p =~ ana; then /me a; else /batch /me $p; fi'), /dentro de outro/, 'the else is checked too');
        assert.match(await dry('/ascii $p | /for $u do /me $u'), /dentro de outro|pipe/);
    });

    test('every branch is checked: a command the user lacks, even in the else nobody takes, stops it all', async () => {
        await bot.setSetting('bot.users', [OTHER.user]);
        await bot.setSetting('bot.users.cmds', [`${OTHER.user}=/for,/ascii`]);
        bot.createGroup(GROUP, 'Turma', [{ jid: OWNER.jid, isAdmin: true }, OTHER.jid, ANA.jid]);
        const r = await bot.reply('/for $p in +5521922222222; do if $p =~ ana; then /ascii $p.name; else /demote $p; fi; done', { chat: GROUP, de: OTHER.jid });
        assert.deepEqual(r, ['🔒 Sem permissão para /demote. O /for não rodou para ninguém.']);
    });
});

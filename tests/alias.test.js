/*
 * Shortcuts go through the normal flow: parser, permissions, reply and disabling.
 */
const bot = require('./helpers/bot');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { HANDLERS } = bot.src('commands/index');
const { resolveAlias } = bot.src('aliases');

beforeEach(async () => { await bot.restart(); });

const aliases = () => bot.dbAll('SELECT name, description, command, quiet FROM command_aliases ORDER BY name');

test('/alias cadastra com barra, sem barra, descrição longa e persiste no banco', async () => {
    await bot.reply('/alias /eita -desc "Meu teste para dolar" /stocks USD');
    await bot.reply('/alias /eita2 /stocks EUR');
    await bot.reply('/alias eita3 /stocks USDT');
    assert.deepEqual(await aliases(), [
        { name: '/eita', description: 'Meu teste para dolar', command: '/stocks USD', quiet: 0 },
        { name: '/eita2', description: '', command: '/stocks EUR', quiet: 0 },
        { name: '/eita3', description: '', command: '/stocks USDT', quiet: 0 }
    ]);
    await bot.src('initialization').initializeDb();
    assert.equal((await aliases()).length, 3);
    const [list] = await bot.reply('/alias');
    assert.match(list, /Meu teste para dolar/);
    assert.match(list, /\*\/eita3\*\n→ \/stocks USDT/);
    assert.equal((await bot.reply('/alias -l'))[0], list);
    assert.equal((await bot.reply('/alias -l'))[0], list);
    assert.equal((await bot.reply('/help alias'))[0], list);
    assert.equal((await bot.reply('/help /alias'))[0], list);
    assert.match((await bot.reply('/alias -h'))[0], /`\/alias/);
});

test('execução preserva opções, aspas, destinos repetidos e argumentos adicionais', async t => {
    const command = '/crypto -alert BTC > 90000 -to /Jorge Pereira/ -to /Lourival Neto/ ' +
        '-msg "⏰ Bitcoin to the moon! 🚀"';
    await bot.reply('/alias lua -d "Preço do Bitcoin" ' + command);
    const run = t.mock.method(HANDLERS, '/crypto', async ({ msg, args, opts }) => {
        assert.equal(args, command.slice('/crypto '.length) + ' -list');
        const { destinations } = bot.src('destinations').extractDestinations(args);
        assert.deepEqual(destinations, ['Jorge Pereira', 'Lourival Neto']);
        assert.equal(opts.opt.alert, true);
        await msg.reply('executado');
    });
    assert.deepEqual(await bot.reply('/lua -list'), [`🔗 Alias /lua -> ${command} -list`, 'executado']);
    assert.equal(run.mock.callCount(), 1);
    assert.equal((await resolveAlias('/lua')).args, command.slice('/crypto '.length));
});

test('parâmetros $1, $N: pegam os argumentos digitados e as sobras vão para o fim', async t => {
    await bot.reply('/alias /rec /sticker -ss $1 -es $2');
    const run = t.mock.method(HANDLERS, '/sticker', async ({ msg, args }) => msg.reply(`args: ${args}`));
    assert.deepEqual(await bot.reply('/rec 10 20 http://minhaurl/foo'),
        ['🔗 Alias /rec -> /sticker -ss 10 -es 20 http://minhaurl/foo', 'args: -ss 10 -es 20 http://minhaurl/foo']);
    assert.equal(run.mock.callCount(), 1);
    assert.equal((await resolveAlias('/rec 5')).args, '-ss 5 -es', 'sem o $2, fica vazio');
});

test('/alias /nome mostra o que o alias faz; não sendo alias, o erro', async () => {
    await bot.reply('/alias /dolar -desc "Dólar" /stocks USD');
    await bot.reply('/alias texto Oi {/stocks USD}');
    await bot.reply('/alias -q /quieto /stocks EUR');

    assert.deepEqual(await bot.reply('/alias /dolar'), ['*/dolar*\n📝 Dólar\n→ /stocks USD']);
    assert.deepEqual(await bot.reply('/alias dolar'), ['*/dolar*\n📝 Dólar\n→ /stocks USD'], 'sem a barra também');
    assert.deepEqual(await bot.reply('/alias /quieto'), ['*/quieto* 🔇\n→ /stocks EUR']);
    assert.deepEqual(await bot.reply('/alias texto'), ['*/texto*\n→ Oi {/stocks USD}']);

    assert.deepEqual(await bot.reply('/alias /naoexiste'), ['❌ Alias /naoexiste não encontrado.']);
    assert.deepEqual(await bot.reply('/alias /gpt'), ['❌ /gpt já é um comando do bot.']);
    assert.equal((await aliases()).length, 3, 'consultar não cadastra nada');
});

test('opções do alvo são preservadas e aliases fixos são destinos válidos', async () => {
    await bot.reply('/alias socorro /stocks -h');
    assert.equal((await aliases())[0].command, '/stocks -h');
    assert.match((await bot.reply('/socorro'))[1], /`\/stocks/);
    await bot.reply('/alias foto /sticker');
    assert.match((await bot.reply('/foto'))[1], /`\/sticker/);
    await bot.reply('/alias apagar /mute -rm 2');
    assert.equal((await aliases()).find(a => a.name === '/apagar').command, '/mute -rm 2');
});

test('reply do atalho chega ao comando original', async t => {
    await bot.reply('/alias foto /sticker');
    const quoted = bot.createMessage({ text: 'original', de: bot.OTHER.jid });
    t.mock.method(HANDLERS, '/sticker', async ({ msg, quotedMsg }) => {
        assert.equal(quotedMsg, quoted);
        await msg.reply('reply preservado');
    });
    assert.deepEqual(await bot.reply('/foto', { quoted }), ['🔗 Alias /foto -> /sticker', 'reply preservado']);
});

test('cadastro substitui o atalho e remoção aceita com ou sem barra', async () => {
    await bot.reply('/alias eita -d "Dólar" /stocks USD');
    await bot.reply('/alias eita /stocks EUR');
    assert.deepEqual(await aliases(), [
        { name: '/eita', description: '', command: '/stocks EUR', quiet: 0 }
    ]);
    assert.match((await bot.reply('/alias -rm /eita'))[0], /removido/);
    assert.equal((await aliases()).length, 0);
    await bot.reply('/alias eita /ping');
    assert.match((await bot.reply('/alias -rm eita'))[0], /removido/);
    assert.match((await bot.reply('/alias -rm eita'))[0], /não encontrado/);
    assert.match((await bot.reply('/alias'))[0], /Nenhum alias/);
});

test('recusa nomes reservados, cadastro inválido, destinos inexistentes e ciclos', async () => {
    await bot.setSetting('commands.disabled', ['/ping']);
    for (const line of ['/alias ping /stocks USD', '/alias mute /stocks USD',
        '/alias all /stocks USD', '/alias /all /stocks USD', '/alias foo/bar /ping', '/alias foo', '/alias foo -d semaspas /stocks USD',
        '/alias foo /naoexiste', '/alias foo /alias', '/alias foo /foo', '/alias foo /ping']) {
        assert.match((await bot.reply(line))[0], /^(❌|\*Uso\*\n`\/alias|Informe a descrição)/, line);
    }
    assert.deepEqual(await aliases(), []);
});

test('permissões do destino valem no alias e na listagem de /help alias', async t => {
    await bot.setSetting('bot.users', true);
    await bot.reply('/alias publico /stocks USD');
    await bot.reply('/alias privado /show -l');
    const quote = t.mock.method(HANDLERS, '/stocks', async ({ msg }) => msg.reply('cotação'));
    const show = t.mock.method(HANDLERS, '/show', async () => {
        throw new Error('sem permissão');
    });
    const de = bot.OTHER.jid;
    assert.deepEqual(await bot.reply('/publico', { de }), ['🔗 Alias /publico -> /stocks USD', 'cotação']);
    assert.deepEqual(await bot.reply('/privado', { de }), []);
    assert.equal(show.mock.callCount(), 0);
    const [list] = await bot.reply('/help alias', { de });
    assert.match(list, /\/publico/);
    assert.doesNotMatch(list, /\/privado/);
    await bot.reply('/alias novo /ping', { de });
    assert.equal((await aliases()).length, 2);
    await bot.setSetting('bot.users', []);
    await bot.reply('/bot +cmd /ping /Fulano/');
    await bot.reply('/publico', { de });
    assert.equal(quote.mock.callCount(), 1);
});

test('alias herda a permissão do destino: o +cmd do /gpt (role admin) vale para o alias, e o alias não é aceito no +cmd', async t => {
    await bot.reply('/alias -q felipe /gpt');
    const gpt = t.mock.method(HANDLERS, '/gpt', async ({ msg }) => msg.reply('gpt'));
    const de = bot.OTHER.jid;
    await bot.setSetting('bot.users', [bot.OTHER.user]);
    assert.deepEqual(await bot.reply('/felipe oi', { de }), []);

    await bot.setSetting('bot.users.cmds', [`${bot.OTHER.user}=/gpt`]);
    assert.deepEqual(await bot.reply('/felipe oi', { de }), ['gpt']);
    assert.equal(gpt.mock.callCount(), 1);

    await bot.setSetting('bot.users.cmds', [`${bot.OTHER.user}=!/gpt`]);
    assert.deepEqual(await bot.reply('/felipe oi', { de }), []);

    assert.match((await bot.reply('/bot +cmd /felipe +u /Fulano/'))[0], /desconhecido/);
});

test('desativar o destino impede a execução e nomes reservados continuam protegidos', async t => {
    await bot.reply('/alias eita /stocks USD');
    await bot.setSetting('commands.disabled', ['/stocks']);
    const run = t.mock.method(HANDLERS, '/stocks', async () => {});
    assert.match((await bot.reply('/eita'))[0], /desconhecido/);
    assert.equal(run.mock.callCount(), 0);
    assert.match((await bot.reply('/help alias'))[0], /\*\/eita\*\n→ \/stocks USD/);
    assert.match((await bot.reply('/alias -l'))[0], /\*\/eita\*\n→ \/stocks USD/);
    await bot.setSetting('bot.users', true);
    assert.match((await bot.reply('/help alias', { de: bot.OTHER.jid }))[0], /Nenhum alias/);
});


test('remoção de todos os aliases (-rm all) mantém os comandos do bot', async () => {
    await bot.reply('/alias eita /stocks USD');
    await bot.reply('/alias eita2 /stocks EUR');
    assert.match((await bot.reply('/alias -rm all'))[0], /Todos os aliases removidos \(2\)/);
    assert.deepEqual(await aliases(), []);
    assert.match((await bot.reply('/help alias'))[0], /Nenhum alias/);
    assert.ok(await resolveAlias('/stocks USD'));
    assert.match((await bot.reply('/alias -rm all'))[0], /removidos \(0\)/);
});


test('descrição aceita aspas curvas e misturadas sem alterar o comando salvo', async () => {
    for (const description of ['“Exibe Dinheiro"', '“Exibe Dinheiro”', '"Exibe Dinheiro”',
        '‘Exibe Dinheiro’', "‘Exibe Dinheiro'", "'Exibe Dinheiro’"]) {
        await bot.reply(`/alias dimdim -desc ${description} /stocks`);
        assert.deepEqual(await aliases(), [
            { name: '/dimdim', description: 'Exibe Dinheiro', command: '/stocks', quiet: 0 }
        ]);
    }
    await bot.reply('/alias euros -d “Preço em euros” /stocks EUR -h');
    assert.equal((await aliases()).find(a => a.name === '/euros').command, '/stocks EUR -h');
});

test('/alias /nome /crypto USD: nome com barra e destino com argumento', async t => {
    await bot.reply('/alias /nome /crypto USD');
    assert.deepEqual(await aliases(), [{ name: '/nome', description: '', command: '/crypto USD', quiet: 0 }]);
    t.mock.method(HANDLERS, '/crypto', async ({ msg, args }) => msg.reply(`crypto ${args}`));
    assert.deepEqual(await bot.reply('/nome'), ['🔗 Alias /nome -> /crypto USD', 'crypto USD']);
});

test('alias de texto: \\n vira quebra de linha e vários {/comando} saem numa mensagem só', async t => {
    const [saved] = await bot.reply(
        '/alias nome2 -d "Orca e Prjx" Verificando Orca {/defi orca}\\n Verificando Prjx {/defi prjx}');
    assert.match(saved, /Alias salvo: \/nome2/);
    assert.deepEqual(await aliases(), [{
        name: '/nome2', description: 'Orca e Prjx',
        command: 'Verificando Orca {/defi orca}\nVerificando Prjx {/defi prjx}', quiet: 0
    }]);

    const defi = t.mock.method(HANDLERS, '/defi', async ({ msg, args }) => msg.reply(`${args} ok`));
    assert.deepEqual(await bot.reply('/nome2'), [
        '🔗 Alias /nome2 -> /defi orca, /defi prjx',
        'Verificando Orca orca ok\nVerificando Prjx prjx ok'
    ]);
    assert.equal(defi.mock.callCount(), 2);

    // A multi-line reply becomes a paragraph, as in /cron
    t.mock.method(HANDLERS, '/crypto', async ({ msg }) => msg.reply('₿ BTC\n💰 $1'));
    await bot.reply('/alias btc Bitcoin: {/crypto BTC} fim');
    assert.equal((await bot.reply('/btc'))[1], 'Bitcoin:\n\n₿ BTC\n💰 $1\n\nfim');

    const [list] = await bot.reply('/alias -l');
    assert.match(list, /\*\/nome2\*\n📝 Orca e Prjx\n→ Verificando Orca \{\/defi orca\}\n   Verificando Prjx \{\/defi prjx\}/);
});

test('alias de texto: recusa texto sem {/comando}, comandos inexistentes e os que não rodam no texto', async () => {
    for (const line of ['/alias foo só texto', '/alias foo Oi {/naoexiste}', '/alias foo {/alias -l}',
        '/alias foo {/ping}', '/alias foo {/crypto -add DOGE}']) {
        assert.match((await bot.reply(line))[0], /^❌/, line);
    }
    assert.match((await bot.reply('/alias foo {/ping}'))[0], /o \/ping não roda dentro do \/alias/);
    assert.deepEqual(await aliases(), []);
});

test('alias de texto: cada {/comando} respeita as permissões de quem chama', async t => {
    await bot.reply('/alias misto Dólar {/stocks USD} DeFi {/defi}');
    await bot.reply('/alias dolarbtc Dólar {/stocks USD} BTC {/crypto BTC}');
    const defi = t.mock.method(HANDLERS, '/defi', async ({ msg }) => msg.reply('defi'));
    const quote = t.mock.method(HANDLERS, '/stocks', async ({ msg, admin }) => msg.reply(`admin=${admin}`));
    t.mock.method(HANDLERS, '/crypto', async ({ msg }) => msg.reply('btc'));
    const de = bot.OTHER.jid;

    // /defi is owner-only: the whole alias is silently ignored
    assert.deepEqual(await bot.reply('/misto', { de }), []);
    assert.equal(defi.mock.callCount(), 0);

    // The commands run as whoever called, not as the owner
    assert.deepEqual(await bot.reply('/dolarbtc', { de }),
        ['🔗 Alias /dolarbtc -> /stocks USD, /crypto BTC', 'Dólar admin=false BTC btc']);

    // A command outside the person's rule blocks the alias
    await bot.setSetting('bot.users', []);
    await bot.reply('/bot +u /Fulano/');
    await bot.reply('/bot -cmd /crypto /Fulano/');
    assert.match((await bot.reply('/dolarbtc', { de }))[0], /O \/crypto não está liberado/);
    assert.equal(quote.mock.callCount(), 1);

    const [list] = await bot.reply('/help alias', { de });
    assert.doesNotMatch(list, /\/misto|\/dolarbtc/);
    assert.match((await bot.reply('/help alias'))[0], /\/misto[\s\S]*\/dolarbtc|\/dolarbtc[\s\S]*\/misto/);
});

test('/me envia a mensagem, roda {/comando} e aceita \\n', async t => {
    assert.deepEqual(await bot.reply('/me Minha mensagem'), ['Minha mensagem']);
    assert.deepEqual(await bot.reply('/me Linha 1\\nLinha 2'), ['Linha 1\nLinha 2']);
    t.mock.method(HANDLERS, '/crypto', async ({ msg }) => msg.reply('₿ BTC\n💰 $1'));
    assert.deepEqual(await bot.reply('/me O preço está em {/crypto}'), ['O preço está em\n\n₿ BTC\n💰 $1']);
    assert.match((await bot.reply('/me'))[0], /^\*Uso\*\n`\/me/);
    assert.match((await bot.reply('/me {/ping}'))[0], /não roda dentro do \/me/);
});

test('/me -repeat|-r repete a mensagem n vezes', async () => {
    assert.deepEqual(await bot.reply('/me -r 3 Haha!'), ['Haha!Haha!Haha!']);
    assert.deepEqual(await bot.reply('/me -r 2 Haha!\\n'), ['Haha!\nHaha!\n']);
    for (const bad of ['0', '501', 'x'])
        assert.match((await bot.reply(`/me -r ${bad} Haha!`))[0], /^❌ -repeat precisa de um número de 1 a 500/);
    assert.equal((await bot.reply('/me -r 500 a'))[0], 'a'.repeat(500));
    await bot.setSetting('me.maxRepeat', 5);
    assert.match((await bot.reply('/me -r 6 a'))[0], /1 a 5/);
    assert.equal((await bot.reply('/me -r 5 a'))[0], 'aaaaa');
    assert.match((await bot.reply('/me -r 3'))[0], /^\*Uso\*\n`\/me/);
});

test('/me respeita as permissões dos {/comando} de quem chama', async t => {
    const defi = t.mock.method(HANDLERS, '/defi', async ({ msg }) => msg.reply('defi'));
    assert.deepEqual(await bot.reply('/me Oi {/defi}', { de: bot.OTHER.jid }), []);
    assert.equal(defi.mock.callCount(), 0);
});

test('/alias -q omite o cabeçalho e aceita /me como destino', async () => {
    const [saved] = await bot.reply('/alias -q /haha /me Hahaha vc e burro!');
    assert.match(saved, /Alias salvo: \/haha/);
    assert.deepEqual(await aliases(), [
        { name: '/haha', description: '', command: '/me Hahaha vc e burro!', quiet: 1 }
    ]);
    assert.deepEqual(await bot.reply('/haha'), ['Hahaha vc e burro!']);

    await bot.reply('/alias /haha2 -quiet -d "Riso" /me Kkk');
    assert.deepEqual((await aliases())[1], { name: '/haha2', description: 'Riso', command: '/me Kkk', quiet: 1 });
    assert.deepEqual(await bot.reply('/haha2'), ['Kkk']);

    // Without -q the header stays
    await bot.reply('/alias fala /me Oi');
    assert.deepEqual(await bot.reply('/fala'), ['🔗 Alias /fala -> /me Oi', 'Oi']);
});

test('{/alias} dentro de um texto roda o alias de comando; alias de texto é recusado', async t => {
    const defi = t.mock.method(HANDLERS, '/defi', async ({ msg, args }) => msg.reply(`${args} ok`));
    await bot.reply('/alias orca /defi orca');
    await bot.reply('/alias prjx /defi $1');
    await bot.reply('/alias outro Outro: {/defi x}');
    await bot.reply('/alias painel Orca: {/orca} e Prjx: {/prjx abc}');

    assert.deepEqual(await bot.reply('/painel'), [
        '🔗 Alias /painel -> /orca, /prjx abc', 'Orca: orca ok e Prjx: abc ok'
    ]);
    assert.equal(defi.mock.callCount(), 2);

    const [error] = await bot.reply('/alias ruim Texto {/outro}');
    assert.match(error, /alias \/outro é um texto/);
});

test('nome do alias aceita ponto e os parâmetros aceitam valor padrão ${N:-valor}', async t => {
    const cot = t.mock.method(HANDLERS, '/stocks', async () => {});
    assert.match((await bot.reply('/alias -q meu.comando /stocks ${1:-USD} $2'))[0], /Alias salvo: \/meu\.comando/);
    await bot.reply('/meu.comando');
    await bot.reply('/meu.comando EUR');
    assert.deepEqual(cot.mock.calls.map(c => c.arguments[0].args), ['USD', 'EUR']);
});

test('o começo do nome de um alias salvo também completa (único roda, vários lista)', async () => {
    await bot.reply('/alias -rm all');
    await bot.reply('/alias zzuno /stocks USD');
    const single = await resolveAlias('/zzu');
    assert.equal(single.alias, '/zzuno');
    assert.equal(single.prefix, '/zzu');

    await bot.reply('/alias zzdois /stocks EUR');
    const several = await resolveAlias('/zz');
    assert.deepEqual(several.candidates.map(c => c.cmd), ['/zzdois', '/zzuno']);
    await bot.reply('/alias -rm all');
});

test('-rm aceita vários nomes (espaço ou vírgula) e diz os que não existiam', async () => {
    await bot.reply('/alias -rm all');
    for (const n of ['um', 'dois', 'tres']) await bot.reply(`/alias ${n} /stocks USD`);

    const [r] = await bot.reply('/alias -rm um /dois, nao');
    assert.match(r, /Aliases removidos \(2\): \/um, \/dois/);
    assert.match(r, /Não encontrado: \/nao/);
    assert.deepEqual((await aliases()).map(a => a.name), ['/tres']);

    assert.match((await bot.reply('/alias -rm tres'))[0], /Alias \/tres removido/);
    assert.match((await bot.reply('/alias -rm x y'))[0], /^❌ Não encontrados: \/x, \/y$/);
    await bot.reply('/alias um /stocks USD');
    assert.match((await bot.reply('/alias -rm um all'))[0], /Todos os aliases removidos \(1\)/);
});

test('-move renomeia o alias e recusa nome existente, de comando ou alias inexistente', async () => {
    await bot.reply('/alias -rm all');
    await bot.reply('/alias velho -q -desc "Dólar" /stocks USD');
    await bot.reply('/alias outro /stocks EUR');

    assert.match((await bot.reply('/alias -m velho /novo'))[0], /renomeado: \/velho → \/novo/);
    const [a] = (await aliases()).filter(a => a.name === '/novo');
    assert.equal(a.command, '/stocks USD');
    assert.equal(a.description, 'Dólar');
    assert.equal(a.quiet, 1);
    assert.equal((await aliases()).some(a => a.name === '/velho'), false);

    assert.match((await bot.reply('/alias -m novo outro'))[0], /Já existe um alias \/outro/);
    assert.match((await bot.reply('/alias -m nao x'))[0], /não encontrado/);
    assert.match((await bot.reply('/alias -m novo /help'))[0], /já é um comando/);
    assert.match((await bot.reply('/alias -m novo'))[0], /`\/alias -m/);
    await bot.reply('/alias -rm all');
});

test('-desc sem comando atualiza só a descrição de um alias existente', async () => {
    await bot.reply('/alias -rm all');
    await bot.reply('/alias end.inga /stocks USD');
    assert.match((await bot.reply('/alias /end.inga -d “Endereço do Ingá"'))[0], /Descrição de \/end.inga atualizada/);
    const a = (await aliases()).find(a => a.name === '/end.inga');
    assert.equal(a.description, 'Endereço do Ingá');
    assert.equal(a.command, '/stocks USD');
    assert.match((await bot.reply('/alias nada -d "x"'))[0], /não encontrado/);
    await bot.reply('/alias -rm all');
});

test('${N:--l}: o padrão que começa com "-"; o travessão do teclado do celular vale como "--"', async () => {
    const { applyParams } = bot.src('aliases');
    assert.equal(applyParams('/forward ${1:--l} #nopt', '').command, '/forward -l #nopt');
    assert.equal(applyParams('/forward ${1:--l} #nopt', '-dry').command, '/forward -dry #nopt');
    assert.equal(applyParams('/forward ${1:—l} #nopt', '').command, '/forward -l #nopt', 'travessão');
    assert.equal(applyParams('/forward ${1:–l} #nopt', '').command, '/forward -l #nopt', 'meia-risca');
    assert.equal(applyParams('/stocks ${1:-USD}', '').command, '/stocks USD', 'o padrão normal não muda');

    // Saved with the dash, it is fixed
    await bot.reply('/alias nopt /forward ${1:—l} #nopt');
    assert.equal((await aliases()).find(a => a.name === '/nopt').command, '/forward ${1:--l} #nopt');
});

test('$@ e $*: todos os argumentos, em cada lugar, sem sobras (atalho de /batch); ${@:-padrão} sem nada digitado', () => {
    const { applyParams } = bot.src('aliases');
    const saved = '/batch -q\n  /tts -q -l -v cadu $@\n  /tts -q -l -v faber $*';
    assert.deepEqual(applyParams(saved, 'FAZ O L PORRA!'), {
        command: '/batch -q\n  /tts -q -l -v cadu FAZ O L PORRA!\n  /tts -q -l -v faber FAZ O L PORRA!', leftovers: ''
    });
    assert.equal(applyParams('/stocks ${@:-USD}', '').command, '/stocks USD');
    assert.equal(applyParams('/stocks ${@:-USD}', 'EUR BRL').command, '/stocks EUR BRL');
    // $1 keeps working as before: the leftovers still go to the end
    assert.deepEqual(applyParams('/rec -ss $1 -es $2', '10 20 url'), { command: '/rec -ss 10 -es 20', leftovers: 'url' });
});

test('/alias foo: não é um alias, lista os que têm "foo" no nome (sem diferenciar maiúsculas, até 10); sem nenhum, o erro', async () => {
    await bot.reply('/alias /foo /ping');
    await bot.reply('/alias /foobar -desc "outro" /uptime');
    await bot.reply('/alias /my.Foo /version');
    await bot.reply('/alias /bar /ping');
    // exact: shows that one, as before
    assert.match((await bot.reply('/alias /foo'))[0], /^\*\/foo\*\n→ \/ping$/);
    // a part of the name: the ones that match
    const [found] = await bot.reply('/alias oob');
    assert.match(found, /🔎 \*ALIASES\* com "oob" no nome \(1\)\n\n\*\/foobar\*\n📝 outro/);
    const [many] = await bot.reply('/alias FOO');
    assert.match(many, /com "foo" no nome \(3\)/);
    assert.deepEqual([...many.matchAll(/^\*(\/[^*]+)\*/gm)].map(m => m[1]), ['/foo', '/foobar', '/my.Foo']);
    // the % and _ are not wildcards
    assert.match((await bot.reply('/alias f_o'))[0], /não encontrado/);
    assert.match((await bot.reply('/alias %'))[0], /não encontrado|alias/i);
    // nothing matches: the error, or "it is a command"
    assert.match((await bot.reply('/alias zzz'))[0], /Alias \/zzz não encontrado/);
    // more than 10: the first 10 and how many are left
    for (let i = 0; i < 12; i++) await bot.reply(`/alias /many${String(i).padStart(2, '0')} /ping`);
    const [lots] = await bot.reply('/alias many');
    assert.match(lots, /\(12\)/);
    assert.equal([...lots.matchAll(/^\*\//gm)].length, 10);
    assert.match(lots, /… e mais 2\. Refine: \/alias <mais do nome>/);
    await bot.reply('/alias -rm all');
});

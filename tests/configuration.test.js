/*
 * Configuration: commands.js, settings, option parser, help and the
 * consistency between config, code and README (alphabetical order included).
 */
const bot = require('./helpers/bot');

const fs = require('fs');
const path = require('path');
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { SETTINGS_SCHEMA, envOuSetting, getSetting, setSetting, loadSettings } = bot.src('settings');
const { GetOptFromCommand } = bot.src('options');
const { findCommand, formatCommandHelp, getCommandSyntax, activeCommands } = bot.src('commands/base');
const { HANDLERS } = bot.src('commands/index');

const CONFIG = bot.src('commands/commands');
// The README is in English (en_US) and README.pt-BR.md is the same in Portuguese: the tests check both
const README = fs.readFileSync(path.join(bot.ROOT, 'README.md'), 'utf8');
const README_PT = fs.readFileSync(path.join(bot.ROOT, 'README.pt-BR.md'), 'utf8');
const READMES = ['README.md', 'README.pt-BR.md'];

const sorted = (list) => [...list].sort((a, b) => a.localeCompare(b));

beforeEach(bot.restart);

describe('commands.js', () => {
    test('comandos em ordem alfabética', () => {
        const cmds = CONFIG.commands.map(c => c.cmd);
        assert.deepEqual(cmds, sorted(cmds));
    });

    test('todo comando tem handler e todo handler tem comando', () => {
        for (const c of CONFIG.commands) assert.equal(typeof HANDLERS[c.cmd], 'function', `${c.cmd} sem handler`);
        assert.deepEqual(sorted(Object.keys(HANDLERS)), sorted(CONFIG.commands.map(c => c.cmd)));
    });

    test('HANDLERS em ordem alfabética', () => {
        assert.deepEqual(Object.keys(HANDLERS), sorted(Object.keys(HANDLERS)));
    });

    test('nomes e aliases não se repetem e começam com /', () => {
        const names = CONFIG.commands.flatMap(c => [c.cmd, ...(c.aliases ?? [])]);
        assert.equal(new Set(names).size, names.length, 'nome ou alias repetido');
        for (const n of names) assert.match(n, /^\//);
    });

    test('o role de cada comando é válido e os nomes e aliases não se repetem (o botConfig valida no boot)', () => {
        const { ORDER } = bot.src('roles');
        assert.deepEqual([...ORDER], ['user', 'admin', 'owner']);
        for (const c of CONFIG.commands) assert.ok(ORDER.includes(c.role), `${c.cmd}: role ${c.role}`);
    });

    test('níveis: owner > admin > user, e a opção com role só vale para quem o alcança', () => {
        const { ROLES, answer, roleMoreRestricted } = bot.src('roles');
        const { denial } = bot.src('execute');
        assert.ok(answer(ROLES.OWNER, ROLES.ADMIN) && answer(ROLES.ADMIN, ROLES.USER) && answer(ROLES.USER, ROLES.USER));
        assert.ok(!answer(ROLES.USER, ROLES.ADMIN) && !answer(ROLES.ADMIN, ROLES.OWNER) && !answer(null, ROLES.USER));
        assert.equal(roleMoreRestricted([ROLES.USER, ROLES.OWNER, ROLES.ADMIN]), ROLES.OWNER);

        const commandAlt = { cmd: '/x', cmd_opts: [{ opts: ['dono'], role: ROLES.OWNER }, { opts: ['adm'], role: ROLES.ADMIN }] };
        const given = (...names) => ({ given: new Set(names), argv: [] });
        assert.equal(denial(commandAlt, given('dono'), ROLES.OWNER), null);
        assert.match(denial(commandAlt, given('dono'), ROLES.ADMIN), /Apenas o dono do bot pode usar o -dono do \/x/);
        assert.equal(denial(commandAlt, given('adm'), ROLES.ADMIN), null);
        assert.match(denial(commandAlt, given('adm'), ROLES.USER), /Apenas o dono do bot \(ou um admin\)/);
    });

    test('toda opção tem desc; valores são listas', () => {
        for (const c of CONFIG.commands) {
            assert.ok(c.help, `${c.cmd} sem help`);
            assert.ok(c.summary, `${c.cmd} sem summary`);
            assert.ok(c.summary.length <= 70 && !c.summary.endsWith('.'), `${c.cmd}: summary curto e sem ponto final`);
            assert.ok(['owner', 'admin', 'user'].includes(c.role), `${c.cmd}: role inválido`);
            for (const o of c.cmd_opts ?? []) {
                assert.ok(o.desc, `${c.cmd}: opção sem desc`);
                if (o.opts) assert.ok(Array.isArray(o.values), `${c.cmd} -${o.opts[0]}: values não é lista`);
            }
        }
    });

    test('nomes de opção não se repetem dentro de um comando', () => {
        for (const c of CONFIG.commands) {
            const names = (c.cmd_opts ?? []).flatMap(o => o.opts ?? []);
            assert.equal(new Set(names).size, names.length, `${c.cmd}: opção repetida (${names.join(', ')})`);
            assert.ok(!names.includes('help') && !names.includes('h'), `${c.cmd}: -help/-h são de todo comando`);
        }
    });

    test('comando "disabled" não é carregado', () => {
        const { withoutDisabled } = bot.src('botConfig');
        const { active: assets, disabled } = withoutDisabled([{ cmd: '/a' }, { cmd: '/b', disabled: true }, { cmd: '/c', disabled: false }]);
        assert.deepEqual([assets.map(c => c.cmd), disabled], [['/a', '/c'], ['/b']]);
        assert.ok(CONFIG.commands.filter(c => c.disabled).every(c => !findCommand(c.cmd)), 'nenhum desativado do config carrega');
    });
});

/*
 * Documentation: README.md and docs/ (the MkDocs site)
 */
const DOCS = path.join(bot.ROOT, 'docs');
const readDoc = (rel) => fs.readFileSync(path.join(DOCS, rel), 'utf8');

// All the .md files in docs/ (paths relative to docs/)
// The links to the site may be in the command definitions
const definitionFiles = () => fs.readdirSync(path.join(bot.ROOT, 'src/commands/definitions'))
    .map(f => `src/commands/definitions/${f}`);

const pagesDocs = (dir = DOCS) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? pagesDocs(path.join(dir, e.name))
    : e.name.endsWith('.md') ? [path.relative(DOCS, path.join(dir, e.name))] : []);

// The documentation is bilingual: docs/pagina.md is English (en_US, the default) and docs/pagina.pt-BR.md, Portuguese
const isPt = (fileAlt) => fileAlt.endsWith('.pt-BR.md');
const pagesEn = () => pagesDocs().filter(f => !isPt(f));
const ptTwin = (fileAlt) => fileAlt.replace(/\.md$/, '.pt-BR.md');
// Each page's language text: what changes between the two versions
const LANGUAGES = [
    { name: 'en', suffix: '.md', isDelegable: 'delegable', summary: '## Summary', data: /`v(\d+\.\d+\.\d+)` \(from (\d{4})-(\d{2})-(\d{2})\)/ },
    { name: 'pt-BR', suffix: '.pt-BR.md', isDelegable: 'delegável', summary: '## Resumo', data: /`v(\d+\.\d+\.\d+)` \(de (\d{2})\/(\d{2})\/(\d{4})\)/ }
];
const doc = (language, rel) => readDoc(rel.replace(/\.md$/, language.suffix));

// Without the code blocks: a bash "# comment" is not a heading
const withoutCode = (md) => md.replace(/^```[\s\S]*?^```/gm, '');

// Anchor as GitHub (and the pymdownx.slugs of mkdocs.yml) generates it: lowercase, no punctuation/emoji, space becomes a hyphen
const anchor = (title) => title.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = (md) => new Set([...withoutCode(md).matchAll(/^#{1,6} (.+)$/gm)].map(m => anchor(m[1])));

// Rows "| `/cmd` ..." or "| [`/cmd`](cmd.md) ..." of the table that comes after `title`
function commandsTable(md, title) {
    const marker = md.indexOf(title);
    assert.ok(marker >= 0, `sem a seção ${title}`);
    const linesAlt = md.slice(marker).split('\n').slice(1);
    const table = [];
    for (const l of linesAlt) {
        if (/^\| (\[)?`\//.test(l)) table.push(l);
        else if (table.length) break;
    }
    return table.map(l => ({ line: l, cmd: l.match(/`(\/[a-z]+)`/)[1], columns: l.split('|') }));
}

function checkSummary(md, title, whereAlt, { withLinks, isDelegable = 'delegável' }) {
    const linesAlt = commandsTable(md, title);
    const names = linesAlt.map(l => l.cmd);

    // Includes the disabled ones ("disabled": true): they have a page too
    assert.deepEqual(names, sorted(names), `${whereAlt}: Resumo fora de ordem`);
    assert.deepEqual(sorted(names), sorted(CONFIG.commands.map(c => c.cmd)), `${whereAlt}: Resumo diferente do config`);

    for (const c of CONFIG.commands) {
        const { line, columns } = linesAlt.find(l => l.cmd === c.cmd);
        const aliases = [...columns[2].matchAll(/`([^`]+)`/g)].map(m => m[1]);
        assert.deepEqual(aliases, c.aliases ?? [], `${whereAlt}: aliases de ${c.cmd} no Resumo`);
        assert.equal(columns[3].trim(), `\`${c.role}\`${c.isDelegable ? ` · ${isDelegable}` : ''}`, `${whereAlt}: coluna Role de ${c.cmd}`);
        if (withLinks) assert.ok(line.includes(`](${c.cmd.slice(1)}.md)`), `${whereAlt}: ${c.cmd} sem link para a página`);
    }
}

describe('documentação', () => {
    test('tabelas Markdown mantêm o número de colunas e escapam pipes nos valores', () => {
        for (const fileAlt of [...READMES, ...pagesDocs().map(f => `docs/${f}`)]) {
            const linesAlt = withoutCode(fs.readFileSync(path.join(bot.ROOT, fileAlt), 'utf8'))
                .split('\n');
            let columns = null;
            for (const [i, line] of linesAlt.entries()) {
                if (!line.startsWith('|')) {
                    columns = null;
                    continue;
                }
                const amount = line.split(/(?<!\\)\|/).length;
                columns ??= amount;
                assert.equal(amount, columns, `${fileAlt}:${i + 1}: tabela desalinhada`);
            }
        }
    });

    test('settings numéricos: padrões e intervalos documentados seguem o schema (nos dois idiomas)', () => {
        for (const language of LANGUAGES) {
            const linesAlt = doc(language, 'settings.md').split('\n');
            for (const [keyAlt, schema] of Object.entries(SETTINGS_SCHEMA)) {
                if (schema.type !== 'number') continue;
                const line = linesAlt.find(l => l.startsWith(`| \`${keyAlt}\` |`));
                const columns = line.split('|').map(c => c.trim());
                assert.equal(columns[2], `${schema.min}–${schema.max}`, `${language.name} ${keyAlt}: intervalo`);
                assert.equal(columns[3], `\`${schema.default}\``, `${language.name} ${keyAlt}: padrão`);
            }
        }
    });

    test('os trechos gerados do commands/index.md (roles e limites) estão atualizados: node scripts/generate-docs.js', () => {
        const { generate } = require(path.join(bot.ROOT, 'scripts/generate-docs.js'));
        for (const language of LANGUAGES) {
            const current = doc(language, 'commands/index.md');
            assert.equal(generate(current, language.name), current, `${language.name}: rode node scripts/generate-docs.js`);
        }
    });

    test('uma página por comando, com o título igual ao config (aliases e "· owner"/"· admin")', () => {
        for (const c of CONFIG.commands) {
            for (const language of LANGUAGES) {
                const fileAlt = `commands/${c.cmd.slice(1)}${language.suffix}`;
                assert.ok(fs.existsSync(path.join(DOCS, fileAlt)), `sem a página docs/${fileAlt}`);

                const title = readDoc(fileAlt).split('\n')[0];
                assert.ok(title.startsWith(`# \`${c.cmd}\``), `docs/${fileAlt}: o título não começa com ${c.cmd}`);
                const aliases = [...title.matchAll(/`(\/[^`]+)`/g)].map(m => m[1]).slice(1);
                assert.deepEqual(aliases, c.aliases ?? [], `docs/${fileAlt}: aliases no título`);
                assert.equal(title.endsWith(' · owner'), c.role === 'owner', `docs/${fileAlt}: "· owner" no título`);
                assert.equal(title.endsWith(' · admin'), c.role === 'admin', `docs/${fileAlt}: "· admin" no título`);
            }
        }

        const extras = pagesEn().filter(f => f.startsWith('commands/')).map(f => `/${path.basename(f, '.md')}`)
            .filter(n => n !== '/index' && !CONFIG.commands.some(c => c.cmd === n));
        assert.deepEqual(extras, [], 'página de comando que não está no config');
    });

    test('a tabela de opções de cada página tem as mesmas opções do commands.js', () => {
        for (const c of CONFIG.commands) for (const language of LANGUAGES) {
            const fileAlt = `commands/${c.cmd.slice(1)}${language.suffix}`;
            const doConfig = new Set((c.cmd_opts ?? []).filter(o => !o.hidden).flatMap(o => o.opts ?? []));

            // 1st column of the tables: "| `-name`, `-n` |" (the argument rows, like `<url>` or `-N`, are left out)
            const pageAlt = new Set();
            for (const line of withoutCode(readDoc(fileAlt)).split('\n')) {
                const m = line.match(/^\| ((?:`[-+][^`]+`(?:, )?)+) \|/);
                if (m) for (const [, op] of m[1].matchAll(/`[-+]([^`]+)`/g)) if (op !== 'N') pageAlt.add(op);
            }

            assert.deepEqual([...pageAlt].filter(o => !doConfig.has(o)), [], `docs/${fileAlt}: opção que não está no config`);
            assert.deepEqual([...doConfig].filter(o => !pageAlt.has(o)), [], `docs/${fileAlt}: opção do config sem linha na tabela`);
        }
    });

    test('tabela Resumo do site e do README: todos os comandos, em ordem, iguais ao config', () => {
        for (const language of LANGUAGES) {
            checkSummary(doc(language, 'commands/index.md'), language.summary, `docs/commands/index${language.suffix.slice(0, -3)}.md`,
                { withLinks: true, isDelegable: language.isDelegable });
        }
        checkSummary(README_PT, '## Comandos', 'README.pt-BR.md', { withLinks: false });
        checkSummary(README, '## Commands', 'README.md', { withLinks: false, isDelegable: 'delegable' });
    });

    test('cada página em inglês tem a versão pt-BR com a mesma estrutura (títulos, tabelas, blocos de código e links)', () => {
        const structure = (md) => {
            const linesAlt = withoutCode(md).split('\n');
            return {
                titles: linesAlt.filter(l => /^#{1,6} /.test(l)).map(l => l.match(/^#+/)[0].length),
                tables: linesAlt.filter(l => l.startsWith('|')).length,
                blocks: [...md.matchAll(/^```(\w*)/gm)].map(m => m[1]),
                links: [...linesAlt.join('\n').matchAll(/\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g)].map(m => m[1].replace('/zapbot/pt-BR/', '/zapbot/').replace('assets/web/pt-BR/', 'assets/web/')).sort()
            };
        };
        for (const f of pagesEn()) {
            const pt = ptTwin(f);
            assert.ok(fs.existsSync(path.join(DOCS, pt)), `sem docs/${pt}`);
            assert.deepEqual(structure(readDoc(f)), structure(readDoc(pt)), `docs/${f} e docs/${pt} têm estruturas diferentes`);
        }
    });

    test('README.md (en_US) e README.pt-BR.md: apontam um para o outro e têm as mesmas seções, links e blocos de código', () => {
        assert.match(README, /\[README\.pt-BR\.md\]\(README\.pt-BR\.md\)/, 'o README em inglês não aponta para o pt-BR');
        assert.match(README_PT, /\[README\.md\]\(README\.md\)/, 'o README em português não aponta para o inglês');

        const titles = (md) => [...withoutCode(md).matchAll(/^(#{1,6}) /gm)].map(m => m[1].length);
        assert.deepEqual(titles(README), titles(README_PT), 'os READMEs têm seções diferentes');

        // The same links to the documentation and the same code blocks (commands and .env are not translated)
        // (without the anchor, which follows the title of each language, and without the site's /pt-BR/ in Portuguese)
        const links = (md) => [...withoutCode(md).matchAll(/\]\(((?!https?:\/\/github\.com|README)[^)\s#]+)(?:#[^)\s]*)?\)/g)]
            .map(m => m[1].replace('/zapbot/pt-BR/', '/zapbot/').replace('assets/web/pt-BR/', 'assets/web/'));
        assert.deepEqual(links(README), links(README_PT), 'os READMEs apontam para páginas diferentes');
        const blocks = (md) => [...md.matchAll(/^```(\w*)/gm)].map(m => m[1]);
        assert.deepEqual(blocks(README), blocks(README_PT), 'os READMEs têm blocos de código diferentes');
    });

    test('menu do mkdocs.yml: todas as páginas, comandos em ordem alfabética', () => {
        const yml = fs.readFileSync(path.join(bot.ROOT, 'mkdocs.yml'), 'utf8');
        const inMenu = [...yml.slice(yml.indexOf('\nnav:')).matchAll(/([\w/-]+\.md)\s*$/gm)].map(m => m[1]);

        assert.deepEqual(sorted(inMenu), sorted(pagesEn()), 'página fora do menu (ou menu com página inexistente)');
        for (const f of pagesEn()) assert.ok(pagesDocs().includes(ptTwin(f)), `sem a versão pt-BR de ${f}`);
        const commands = inMenu.filter(p => p.startsWith('commands/') && p !== 'commands/index.md');
        assert.deepEqual(commands, sorted(commands), 'comandos fora de ordem no menu');
    });

    test('exemplos dos blocos de código (docs e READMEs): os comandos usam só opções que existem', () => {
        const { splitPipeline } = bot.src('pipeline');
        const byName = new Map();
        for (const c of CONFIG.commands) for (const n of [c.cmd, ...(c.aliases ?? [])]) byName.set(n, c);
        // What comes after these is another command (the shortcut, the message, the batch...): the options are its own
        const withTarget = new Set(['/alias', '/me', '/batch', '/cron', '/help']);
        const files = [...READMES, ...pagesDocs().map(f => `docs/${f}`)];
        let linesAlt = 0;

        for (const fileAlt of files) {
            const md = fs.readFileSync(path.join(bot.ROOT, fileAlt), 'utf8');
            for (const [, block] of md.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)) {
                // A pipe (/a | /b): each command is checked with its own options
                const lines = block.split('\n').map(l => l.replace(/\s{2,}(→|\().*$/, ''))
                    .flatMap(l => (splitPipeline(l).length ? splitPipeline(l) : [l]));
                for (const l of block.split('\n')) {
                    for (const stage of splitPipeline(l).slice(1)) {
                        const target = byName.get(stage.split(/\s+/, 1)[0]);
                        assert.ok(target?.pipeIn, `${fileAlt}: "${l.trim()}": ${stage.split(/\s+/, 1)[0]} não lê um pipe`);
                    }
                }
                for (const line of lines) {
                    const m = line.match(/^\s*(\/[^\s]+)\s+(.*)$/);
                    const c = m && byName.get(m[1]);
                    if (!c || withTarget.has(c.cmd)) continue;
                    linesAlt++;
                    const validAlt = new Set(['help', 'h', ...(c.cmd_opts ?? []).flatMap(o => o.opts ?? [])]);
                    let rest = m[2].replace(/\s{2,}(→|\().*$/, '').replace(/"[^"]*"/g, '').replace(/\{[^}]*\}/g, '');
                    // An option with its own options (/sticker -tts -v cadu ...): its part is checked against its command
                    if (c.segmentOption) {
                        const own = bot.src('util/optionSegment').splitSegment(rest, ...c.segmentOption);
                        if (own.segment != null) {
                            const inner = byName.get(`/${c.segmentOption[0]}`);
                            const innerValid = new Set(['help', 'h', ...(inner?.cmd_opts ?? []).flatMap(o => o.opts ?? [])]);
                            for (const [, , n] of own.segment.matchAll(/(?:^|\s)([-+])([A-Za-z][\w-]*)/g)) {
                                assert.ok(innerValid.has(n), `${fileAlt}: "${line.trim()}" usa -${n} no -${c.segmentOption[0]}, que /${c.segmentOption[0]} não tem`);
                            }
                            rest = `${own.rest} -${c.segmentOption[0]}`;
                        }
                    }
                    for (const [, , nameAlt] of rest.matchAll(/(?:^|\s)([-+])([A-Za-z][\w-]*)/g)) {
                        assert.ok(validAlt.has(nameAlt), `${fileAlt}: "${line.trim()}" usa -${nameAlt}, que ${c.cmd} não tem`);
                    }
                }
            }
        }
        assert.ok(linesAlt > 500, `poucos exemplos conferidos (${linesAlt})`);
    });

    test('settings: o padrão documentado (on/off, número e texto) é o do SETTINGS_SCHEMA, nos dois idiomas', () => {
        for (const language of LANGUAGES) {
            const linesAlt = doc(language, 'settings.md').split('\n');
            for (const [keyAlt, schema] of Object.entries(SETTINGS_SCHEMA)) {
                const line = linesAlt.find(l => l.startsWith(`| \`${keyAlt}\` |`));
                const defaults = line.split('|')[3].trim();
                if (schema.type === 'boolean') assert.equal(defaults, `\`${schema.default ? 'on' : 'off'}\``, `${language.name} ${keyAlt}`);
                if (keyAlt === 'zapbot.client.userAgent') {
                    assert.equal(defaults, '`ZapBot/$version ($build) ($revision)`', language.name);
                    continue;
                }
                if (schema.type === 'string' && schema.default !== '') assert.equal(defaults, `\`${schema.default}\``, `${language.name} ${keyAlt}`);
            }
        }
    });

    test('tabela de settings: as chaves do SETTINGS_SCHEMA, em ordem', () => {
        for (const language of LANGUAGES) {
            const keys = withoutCode(doc(language, 'settings.md')).split('\n')
                .filter(l => /^\| `[a-z]/.test(l)).map(l => l.split('`')[1]);
            assert.deepEqual(keys, Object.keys(SETTINGS_SCHEMA), language.name);
        }
    });

    test('nenhum link entre os .md quebrado (arquivo e âncora), no docs/ e no README', () => {
        const files = [...pagesDocs().map(f => path.join(DOCS, f)), ...READMES.map(f => path.join(bot.ROOT, f))];
        let total = 0;

        for (const fileAlt of files) {
            const md = fs.readFileSync(fileAlt, 'utf8');
            for (const [, target] of withoutCode(md).matchAll(/\]\(([^)\s]+)\)/g)) {
                if (/^(https?:|mailto:)/.test(target)) continue;
                total++;

                const [pathAlt, anchor] = target.split('#');
                let destination = pathAlt ? path.resolve(path.dirname(fileAlt), pathAlt) : fileAlt;
                const whereAlt = `${path.relative(bot.ROOT, fileAlt)} → ${target}`;

                assert.ok(fs.existsSync(destination), `link quebrado (arquivo): ${whereAlt}`);
                // A Portuguese page points to the other's Portuguese version (the site resolves it like this)
                if (isPt(fileAlt) && destination.endsWith('.md') && !isPt(destination)) destination = ptTwin(destination);
                if (isPt(fileAlt) && destination.endsWith('.md')) assert.ok(fs.existsSync(destination), `sem a versão pt-BR: ${whereAlt}`);
                if (anchor && destination.endsWith('.md')) {
                    assert.ok(anchors(fs.readFileSync(destination, 'utf8')).has(decodeURIComponent(anchor)), `link quebrado (âncora): ${whereAlt}`);
                }
            }
        }
        assert.ok(total > 50, `poucos links conferidos (${total})`);
    });

    test('instalação e README: a versão estável é uma release com data, até a do package.json (a seguinte só no bump.sh)', () => {
        const { version } = require('../package.json');
        const numbers = (v) => v.split('.').map(Number);
        const [x, y, z] = numbers(version);

        const m = doc(LANGUAGES[1], 'installation.md').match(LANGUAGES[1].data);
        assert.ok(m, 'installation.pt-BR.md: sem "vX.Y.Z (de DD/MM/AAAA)"');
        const en = doc(LANGUAGES[0], 'installation.md').match(LANGUAGES[0].data);
        assert.ok(en, 'installation.md: sem "vX.Y.Z (from AAAA-MM-DD)"');
        assert.equal(en[1], m[1], 'a versão estável difere entre as instalações em inglês e em português');
        assert.deepEqual([en[2], en[3], en[4]], [m[4], m[3], m[2]], 'a data da estável difere entre os idiomas');
        const [ex, ey, ez] = numbers(m[1]);
        assert.ok(ex < x || (ex === x && (ey < y || (ey === y && ez <= z))), `a estável (${m[1]}) passa da versão do package.json (${version})`);

        const v = m[1].replaceAll('.', '\\.');
        assert.match(README_PT, new RegExp(`hoje a \`v${v}\``));
        assert.match(README, new RegExp(`currently \`v${v}\``));
        for (const md of [README_PT, README]) assert.match(md, new RegExp(`git checkout v${v}\n`));
    });

    test('nenhum título repetido na mesma página (a âncora ficaria ambígua), no docs/ e no README', () => {
        const files = [...pagesDocs().map(f => `docs/${f}`), ...READMES];
        for (const fileAlt of files) {
            const titles = [...withoutCode(fs.readFileSync(path.join(bot.ROOT, fileAlt), 'utf8')).matchAll(/^#{1,6} (.+)$/gm)]
                .map(m => anchor(m[1]));
            const repeated = titles.filter((t, i) => titles.indexOf(t) !== i);
            assert.deepEqual(repeated, [], `${fileAlt}: título repetido`);
        }
    });

    test('HTML cru com assets: no site, a página pt-BR fica em /pt-BR/, então o caminho sobe um nível (../assets/)', () => {
        // MkDocs only rewrites paths in Markdown ![](...); <img src> and <a href> stay as they are
        const raw = (fileAlt) => [...fs.readFileSync(path.join(bot.ROOT, fileAlt), 'utf8').matchAll(/(?:src|href)="((?:\.\.\/)?assets\/[^"]+)"/g)].map(m => m[1]);
        const en = raw('docs/index.md');
        const pt = raw('docs/index.pt-BR.md');
        assert.ok(en.length > 0 && en.every(c => c.startsWith('assets/')), 'index.md: assets/ (a raiz do site)');
        assert.deepEqual(pt, en.map(c => `../${c}`), 'index.pt-BR.md: ../assets/ (um nível acima, a raiz do site)');
    });

    test('links para o site (jpereira.github.io/zapbot) apontam para páginas e âncoras do docs/', () => {
        const SITE = /https:\/\/jpereira\.github\.io\/zapbot\/([^)\s"'`]*)/g;
        const files = [...READMES, 'SECURITY.md', 'SECURITY.pt-BR.md', ...definitionFiles(), ...pagesDocs().map(f => `docs/${f}`)];
        let total = 0;

        for (const fileAlt of files) {
            for (const [, url] of fs.readFileSync(path.join(bot.ROOT, fileAlt), 'utf8').matchAll(SITE)) {
                total++;
                // "commands/show/" → docs/commands/show.md; "commands/" → docs/commands/index.md; "" → docs/index.md
                // "pt-BR/commands/show/" → the Portuguese version (docs/commands/show.pt-BR.md)
                const [pathAlt, anchor] = url.split('#');
                const pt = /^pt-BR(\/|$)/.test(pathAlt);
                const page = pathAlt.replace(/^pt-BR\/?/, '').replace(/\/$/, '');
                const suffix = pt ? '.pt-BR.md' : '.md';
                const md = [`${page}${suffix}`, `${page ? `${page}/` : ''}index${suffix}`].find(f => fs.existsSync(path.join(DOCS, f)));

                assert.ok(md, `${fileAlt}: página do site não existe: ${url}`);
                if (anchor) assert.ok(anchors(readDoc(md)).has(decodeURIComponent(anchor)), `${fileAlt}: âncora não existe: ${url}`);
            }
        }
        assert.ok(total > 40, `poucos links para o site (${total})`);
    });
});

describe('SETTINGS_SCHEMA', () => {
    test('chaves em ordem alfabética', () => {
        const keys = Object.keys(SETTINGS_SCHEMA);
        assert.deepEqual(keys, sorted(keys));
    });

    test('todo padrão passa na própria validação', async () => {
        for (const [keyAlt, s] of Object.entries(SETTINGS_SCHEMA)) {
            assert.ok(s.desc, `${keyAlt} sem desc`);
            assert.deepEqual(await setSetting(keyAlt, s.default), s.default, keyAlt);
        }
    });
});

describe('settings', () => {
    test('boolean aceita on/off e sinônimos', async () => {
        for (const v of ['on', 'true', '1', 'yes']) assert.equal(await setSetting('show.alert.edited', v), true);
        for (const v of ['off', 'false', '0', 'no']) assert.equal(await setSetting('show.alert.edited', v), false);
        await assert.rejects(setSetting('show.alert.edited', 'talvez'), /use on\|off/);
    });

    test('number: inteiro dentro dos limites', async () => {
        assert.equal(await setSetting('show.max', '10'), 10);
        await assert.rejects(setSetting('show.max', '0'), /entre 1 e 100/);
        await assert.rejects(setSetting('show.max', '101'), /entre 1 e 100/);
        await assert.rejects(setSetting('show.max', '1.5'), /inteiro/);
        await assert.rejects(setSetting('show.max', ''), /inteiro/);
    });

    test('string: 1 a 100 caracteres; allowEmpty aceita vazio', async () => {
        assert.equal(await setSetting('weather.city', '  Recife  '), 'Recife');
        await assert.rejects(setSetting('weather.city', ''), /1 a 100/);
        await assert.rejects(setSetting('weather.city', 'x'.repeat(101)), /1 a 100/);
        assert.equal(await setSetting('gpt.api.key', ''), '');
    });

    test('prefixos de alertas preservam literalmente os espaços', async () => {
        const prefix = ' ⏰ ~> ';
        for (const key of ['cron.msgPrepend', 'stocks.alert.msgPrepend', 'crypto.alert.msgPrepend']) {
            assert.equal(await setSetting(key, prefix), prefix, key);
            assert.equal(getSetting(key), prefix, key);
            await setSetting(key, SETTINGS_SCHEMA[key].default);
        }
    });

    test('string secreta (chave de API): até 500 caracteres', async () => {
        const keyAlt = `sk-proj-${'x'.repeat(156)}`; // OpenAI's have ~164
        assert.equal(await setSetting('gpt.api.key', keyAlt), keyAlt);
        await assert.rejects(setSetting('gpt.api.key', 'x'.repeat(501)), /1 a 500/);
    });

    test('list: separa por vírgula/espaço, normaliza e tira repetidos', async () => {
        assert.deepEqual(await setSetting('crypto.coins', 'btc, ethusdt ETH'), ['BTC', 'ETH']);
        await assert.rejects(setSetting('crypto.coins', 'XYZ'), /não suportada: XYZ/);
        assert.deepEqual(await setSetting('stocks.symbols', 'usd eur mstr petr4.sa'), ['USD', 'EUR', 'MSTR', 'PETR4.SA']);
        await assert.rejects(setSetting('stocks.symbols', 'a b!'), /não é um ticker válido/);
    });

    test('commands.disabled: aceita nome ou alias, recusa o /set', async () => {
        assert.deepEqual(await setSetting('commands.disabled', 'noffa /mute'), ['/noffa', '/mute']);
        // A value saved under the old name (/walissu, today an alias) becomes the current name
        assert.deepEqual(await setSetting('commands.disabled', ['/walissu']), ['/walissu']);
        await assert.rejects(setSetting('commands.disabled', 'set'), /não pode ser desativado/);
        await assert.rejects(setSetting('commands.disabled', 'naoexiste'), /desconhecido/);
    });

    test('watch.rules: uma por linha (com espaços e vírgulas)', async () => {
        assert.deepEqual(await setSetting('watch.rules', 'oi, tudo bem\n/pix|boleto/i'), ['oi, tudo bem', '/pix|boleto/i']);
        await assert.rejects(setSetting('watch.rules', '/[/'), /regex inválida/);
    });

    test('news.*: só URLs http(s)', async () => {
        assert.deepEqual(await setSetting('news.g1', 'https://a.com/rss'), ['https://a.com/rss']);
        await assert.rejects(setSetting('news.g1', 'ftp://a.com/rss'), /URL inválida/);
    });

    test('valor gravado sobrevive a um recarregamento', async () => {
        await setSetting('show.max', 7);
        await loadSettings();
        assert.equal(getSetting('show.max'), 7);
    });

    test('os User-Agents antigos migram para a configuração compartilhada', async () => {
        const { zapbotUserAgent, zapbotUserAgentTemplate } = bot.src('version');
        await bot.dbRun('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['weather.userAgent', JSON.stringify('weather-bot/1.0')]);
        await bot.dbRun('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['screenshot.userAgent', JSON.stringify('MyOldAgent/1.0')]);
        await loadSettings();
        assert.equal(getSetting('zapbot.client.userAgent'), `${zapbotUserAgent()} MyOldAgent/1.0`);
        assert.equal(JSON.parse((await bot.dbGet('SELECT value FROM settings WHERE key = ?', ['zapbot.client.userAgent'])).value), `${zapbotUserAgentTemplate} MyOldAgent/1.0`);
        assert.equal(await bot.dbGet('SELECT key FROM settings WHERE key = ?', ['weather.userAgent']), undefined);
        assert.equal(await bot.dbGet('SELECT key FROM settings WHERE key = ?', ['screenshot.userAgent']), undefined);
        await setSetting('zapbot.client.userAgent', SETTINGS_SCHEMA['zapbot.client.userAgent'].default);
        assert.equal(getSetting('zapbot.client.userAgent'), zapbotUserAgent());
        assert.equal(JSON.parse((await bot.dbGet('SELECT value FROM settings WHERE key = ?', ['zapbot.client.userAgent'])).value), zapbotUserAgentTemplate);
    });

    test('valor inválido no banco vale o padrão (com erro no log)', async () => {
        await bot.dbRun("UPDATE settings SET value = '999' WHERE key = 'show.max'");
        await setSetting('show.max', 20);
        await bot.dbRun("UPDATE settings SET value = '999' WHERE key = 'show.max'");
        await loadSettings();
        assert.equal(getSetting('show.max'), 20);
        assert.ok(bot.errorsInLog().some(l => l.includes("Setting 'show.max' invalid")));
    });

    test('lista no banco com item que deixou de existir: fica com os outros', async () => {
        // A command that no longer exists (/decodeqr) disabled
        await bot.dbRun("UPDATE settings SET value = ? WHERE key = 'commands.disabled'", [JSON.stringify(['/walissu', '/decodeqr'])]);
        await loadSettings();
        assert.deepEqual(getSetting('commands.disabled'), ['/walissu']);
        assert.ok(bot.errorsInLog().some(l => l.includes("Setting 'commands.disabled' with an invalid item")));
    });

    test('envOuSetting: .env vence; .env inválido cai no setting', async () => {
        await setSetting('gpt.timeout.ms', 60000);
        process.env.OPENAI_TIMEOUT_MS = '9000';
        assert.equal(envOuSetting('OPENAI_TIMEOUT_MS', 'gpt.timeout.ms'), 9000);
        process.env.OPENAI_TIMEOUT_MS = 'abc';
        assert.equal(envOuSetting('OPENAI_TIMEOUT_MS', 'gpt.timeout.ms'), 60000);
        delete process.env.OPENAI_TIMEOUT_MS;
        assert.equal(envOuSetting('OPENAI_TIMEOUT_MS', 'gpt.timeout.ms'), 60000);
    });
});

describe('parser de opções', () => {
    const cmd = (nameAlt) => CONFIG.commands.find(c => c.cmd === nameAlt);

    test('opção booleana, com valor e argumentos soltos', () => {
        const o = GetOptFromCommand('-a -ss 10 https://x.com', cmd('/get'));
        assert.equal(o.opt.audio, true);
        assert.equal(o.opt.startSec, '10');
        assert.deepEqual(o.argv, ['https://x.com']);
        assert.ok(!Object.hasOwn(o.opt, 'argv'));
        assert.ok(o.given.has('audio') && o.given.has('startSec'));
    });

    test('opção com valor sem valor: null, mas presente em given', () => {
        const o = GetOptFromCommand('-q', cmd('/show'));
        assert.equal(o.opt.query, null);
        assert.ok(o.given.has('query'));
    });

    test('opção desconhecida vai para argv; no comando estrito, e o 2º número, para desconhecidas', () => {
        assert.deepEqual(GetOptFromCommand('-3 -xyz', cmd('/noffa')).argv, ['-3', '-xyz']);
        const o = GetOptFromCommand('-3 -xyz -4 chat', cmd('/show'));
        assert.equal(o.number, 3);
        assert.deepEqual(o.unknown, ['-xyz', '-4']);
        assert.deepEqual(o.argv, ['chat']);
        assert.equal(GetOptFromCommand('chat', cmd('/show')).number, null);
        assert.equal(GetOptFromCommand('-3', cmd('/noffa')).number, null);
    });

    test('aspas agrupam', () => {
        assert.deepEqual(GetOptFromCommand('"a b" \'c d\'', cmd('/noffa')).argv, ['a b', 'c d']);
        // The 1st argument may start with "/" (a regex, a text): it is not the command
        assert.deepEqual(GetOptFromCommand('/^show\\./ x', cmd('/set')).argv, ['/^show\\./', 'x']);
    });

    test('barras preservam nomes, regex com espaços, escapes e flags sem virar opções', () => {
        const args = '/Jorge Pereira/ /foo -h bar/i /[ /] caminho\\/arquivo/gi -3';
        assert.deepEqual(GetOptFromCommand(args, cmd('/show')).argv, [
            '/Jorge Pereira/', '/foo -h bar/i', '/[ /] caminho\\/arquivo/gi'
        ]);
        assert.equal(GetOptFromCommand(args, cmd('/show')).number, 3);
        assert.equal(GetOptFromCommand(args, cmd('/show')).opt.help, false);
        assert.deepEqual(GetOptFromCommand('/tmp/arquivo https://x.com/a/b', cmd('/get')).argv,
            ['/tmp/arquivo', 'https://x.com/a/b']);
    });

    test('opções dentro de aspas são valores ou argumentos, inclusive vazios', () => {
        const o = GetOptFromCommand('-msg "-h" \'-help\' ""', cmd('/crypto'));
        assert.equal(o.opt.msg, '-h');
        assert.equal(o.opt.help, false);
        assert.deepEqual(o.argv, ['-help', '']);
    });

    test('valor com aspas escapadas fica inteiro', () => {
        const o = GetOptFromCommand('-msg "ele disse \\"oi\\" hoje"', cmd('/crypto'));
        assert.equal(o.opt.msg, 'ele disse \\"oi\\" hoje');
        assert.deepEqual(o.argv, []);
    });

    test('opções com múltiplos valores preservam grupos e param na próxima opção', () => {
        const config = { cmd_opts: [
            { opts: ['intervalo', 'i'], values: ['inicio', 'fim'] },
            { opts: ['ativo', 'a'], values: [] }
        ] };
        const o = GetOptFromCommand('-i "um dois" \'-3\' -a solto', config);
        assert.deepEqual(o.opt.intervalo, ['um dois', '-3']);
        assert.equal(o.opt.ativo, true);
        assert.deepEqual(o.argv, ['solto']);
        assert.deepEqual([...o.given], ['intervalo', 'ativo']);
        assert.deepEqual(GetOptFromCommand('-i inicio -a', config).opt.intervalo, ['inicio']);
    });

    test('-h e -help em qualquer comando', () => {
        assert.equal(GetOptFromCommand('-h', cmd('/ping')).opt.help, true);
        assert.equal(GetOptFromCommand('-help', cmd('/ping')).opt.help, true);
    });
});

describe('ajuda', () => {
    test('todos os comandos ativos e aliases aceitam -h e -help com a mesma ajuda', async () => {
        for (const command of activeCommands()) {
            const expected = formatCommandHelp(command);
            for (const nameAlt of [command.cmd, ...(command.aliases ?? [])]) {
                for (const flag of ['-h', '-help']) {
                    assert.deepEqual(await bot.replyAlt(`${nameAlt} ${flag}`), [expected],
                        `${nameAlt} ${flag}`);
                }
            }
        }
    });

    test('ajuda mostra os títulos em português e as flags universais', () => {
        const textAlt = formatCommandHelp(findCommand('/get'));
        assert.match(textAlt, /^\*\/get\* · \S/);
        assert.match(textAlt, /\n\*Uso\*\n`\/get /);
        assert.match(textAlt, /\n\*Opções\*\n/);
        assert.match(textAlt, /\n\*Argumentos\*\n/);
        assert.match(textAlt, /\n🔗 https:\/\/jpereira\.github\.io\/zapbot\/pt-BR\/commands\/get\/$/);
        assert.doesNotMatch(textAlt, /Options|Arguments|\[OPTION\]|```/);
    });

    test('formatCommandHelp traz uso, opções, argumentos e aliases', () => {
        const textAlt = formatCommandHelp(findCommand('/show'));
        assert.match(textAlt, /\n\*Uso\*\n`\/show \[-N\] \[OPÇÃO\]/);
        // only the shortest form of each option, as code, and the 1st sentence after the ·
        assert.match(textAlt, /\n`-q <texto\|\/regex\/flags>` · \S/);
        assert.doesNotMatch(textAlt, /-query/);
        assert.match(textAlt, /\*Argumentos\*\n`-N` · /);
        assert.doesNotMatch(textAlt, /Aliases/);
        assert.doesNotMatch(formatCommandHelp(findCommand('/ping')), /Aliases/);
        const withAlias = { ...findCommand('/ping'), aliases: ['/p'] };
        assert.match(formatCommandHelp(withAlias), /\n\*Aliases:\* \/p\n/);
    });

    test('as formas do uso ("  ou  ") saem uma por linha, cada uma como código', () => {
        const textAlt = formatCommandHelp(findCommand('/defi'));
        const linesAlt = textAlt.split('\n');
        assert.equal(linesAlt[2], '*Uso*');
        assert.equal(linesAlt[3], '`/defi [protocolo] [-mask]`');
        assert.equal(linesAlt[4], '`/defi -l`');
        assert.equal(linesAlt[6], '`/defi [protocolo] -fees [-alert]`');
        assert.equal(linesAlt[7], '`/defi <protocolo> <opções>`');
        assert.doesNotMatch(textAlt, / {2}ou {2}/);
    });

    test('ajuda por protocolo: a geral agrupa as opções; a de um protocolo só traz as dele', async () => {
        const general = formatCommandHelp(findCommand('/defi'));
        const groups = general.split('\n').filter(l => /^_.+_$/.test(l));
        assert.deepEqual(groups, ['_Orca_', '_Aave_', '_Orca e Project X_', '_Project X, Liquidswap, Morpho e Aave_', '_Todos_']);
        assert.match(general, /_Orca_\n`-ad <endereço>` · cadastra a posição da Orca/);

        const morpho = formatCommandHelp(findCommand('/defi'), { protocol: 'morpho' });
        assert.match(morpho, /^\*\/defi morpho\* · Posição, empréstimos e risco no Morpho/);
        assert.match(morpho, /\*Uso\*\n`\/defi morpho \[-mask\]`\n`\/defi morpho -wallet <0x\.\.\.> \[-name <nome>\]`/);
        const optionsAlt = morpho.match(/^`-[^ `]+/gm);
        assert.deepEqual(optionsAlt, ['`-l', '`-m', '`-n', '`-rm', '`-w']);
        assert.doesNotMatch(morpho, /^_|Argumentos/m);

        const orca = formatCommandHelp(findCommand('/defi'), { protocol: 'orca' });
        assert.match(orca, /`-ad <endereço>`/);
        assert.doesNotMatch(orca, /^`-w /m);

        // By the command's -help and by /help
        assert.equal((await bot.replyAlt('/defi prjx -help'))[0], formatCommandHelp(findCommand('/defi'), { protocol: 'prjx' }));
        assert.match((await bot.replyAlt('/help defi orca'))[0], /^\*\/defi orca\* · [\s\S]*\*Uso\*\n`\/defi orca \[-mask\]`\n/);
        assert.match((await bot.replyAlt('/defi xyz -help'))[0], /\*Uso\*\n`\/defi \[protocolo\]/, 'protocolo desconhecido: a geral');

        // The protocol alias also finds its help
        const liquidswap = formatCommandHelp(findCommand('/defi'), { protocol: 'liquidswap' });
        assert.match(liquidswap, /\*Uso\*\n`\/defi liquidswap\|liqswp \[-mask\]/);
        assert.equal((await bot.replyAlt('/defi liqswp -help'))[0], liquidswap);
        assert.match((await bot.replyAlt('/help defi liqswp'))[0], /\*Uso\*\n`\/defi liquidswap\|liqswp/);
    });

    test('ajuda para o celular: o resumo no título, no máximo 3 exemplos e o link do site', () => {
        // The summary goes with the name, on the first line (the long text stays on the site page)
        const cron = formatCommandHelp(findCommand('/cron')).split('\n');
        assert.equal(cron[0], '*/cron* · Agenda um texto ou comando para uma hora marcada');
        assert.match(cron[3], /^`\/cron <quando>/);
        assert.doesNotMatch(cron.join('\n'), /O \\n digitado vira quebra de linha/);

        // The examples below their title, one per line, at most 3
        const iEx = cron.indexOf('*Exemplos*');
        assert.deepEqual(cron.slice(iEx + 1, iEx + 3), ['/cron 09h -r d -to /Família/ Bom dia! {/crypto BTC}',
            '/cron 8h -r d Orca {/defi orca}\\n Prjx {/defi prjx}']);
        assert.equal(cron.at(-1), '🔗 https://jpereira.github.io/zapbot/pt-BR/commands/cron/');

        // "Paris, Texas" is one example, not two; the examples come after the options and the arguments
        assert.match(formatCommandHelp(findCommand('/weather')), /\*Argumentos\*[\s\S]*\*Exemplos\*\n\/weather 16d Niteroi\n/);

        // Only the 1st sentence of each option, cut before ":" or " (", on the same line as the option
        const defi = formatCommandHelp(findCommand('/defi'));
        assert.match(defi, /\n`\[orca\|prjx\|liquidswap\|morpho\|aave\]` · \S/);
        assert.doesNotMatch(defi, /Sozinho, mostra/);
    });

    test('a ajuda em inglês aponta para a página em inglês do site', async () => {
        await setSetting('zapbot.lang', 'en_US');
        const help = getCommandSyntax('/cache');
        assert.match(help, /\n\*Usage\*\n`\/cache \[OPTION\]`\n/);
        assert.match(help, /\n\*Options\*\n/);
        assert.match(help, /\n🔗 https:\/\/jpereira\.github\.io\/zapbot\/commands\/cache\/$/);
        assert.doesNotMatch(help, /\$\{/);
    });

    test('ajuda de todos os comandos e protocolos: sem variáveis soltas, enxuta, sem bloco e com o link do site', () => {
        for (const command of activeCommands()) {
            for (const protocol of [undefined, ...Object.keys(command.protocols ?? {})]) {
                const textAlt = formatCommandHelp(command, { protocol });
                const linesAlt = textAlt.split('\n');
                const whereAlt = `${command.cmd} ${protocol ?? ''}`;
                assert.doesNotMatch(textAlt, /\t|\$\{|[ \t]+$|```/m, whereAlt);
                assert.match(linesAlt[0], /^\*\/\S+( \S+)?\*( · \S.*)?$/, whereAlt);
                assert.match(linesAlt.at(-1), /^🔗 https:\/\/jpereira\.github\.io\/zapbot\/pt-BR\/commands\/[a-z]+\/$/, whereAlt);
                assert.ok(linesAlt.length <= 60, `${whereAlt}: ${linesAlt.length} linhas (o resto vai para o site)`);
                const iEx = linesAlt.indexOf('*Exemplos*');
                const nEx = iEx < 0 ? 0 : linesAlt.slice(iEx + 1).filter(l => l.startsWith('/')).length;
                assert.ok(nEx <= 3, `${whereAlt}: no máximo 3 exemplos (${nEx})`);
                // Each option on its own line: `-x` · what it does
                for (const l of linesAlt.filter(x => /^`[-+]/.test(x))) assert.match(l, /^`[^`]+`( · \S.*)?$/, `${whereAlt}: "${l}"`);
                if (!protocol) continue;
                for (const optionAlt of command.cmd_opts.filter(o => o.opts)) {
                    const present = !optionAlt.protocols || optionAlt.protocols.includes(protocol);
                    const short = optionAlt.opts.filter(Boolean).reduce((x, y) => (y.length < x.length ? y : x));
                    const syntax = `\`-${short}`;
                    assert.equal(linesAlt.some(l => l.startsWith(`${syntax} `) || l.startsWith(`${syntax}\``)
                        || l.startsWith(`${syntax},`)), present, `${whereAlt}: ${syntax}`);
                }
            }
        }
    });

    test('getCommandSyntax de comando inexistente é null', () => {
        assert.equal(getCommandSyntax('/naoexiste'), null);
    });

    test('commands.disabled tira o comando da busca e da lista', async () => {
        await setSetting('commands.disabled', 'noffa');
        assert.equal(findCommand('/noffa'), undefined);
        assert.ok(!activeCommands().some(c => c.cmd === '/noffa'));
    });
});

describe('banco', () => {
    test('adicionarColunas: cria só as que faltam numa tabela de uma versão anterior', async () => {
        const { addColumns } = bot.src('initialization');
        await bot.prepare();
        await bot.dbRun('DROP TABLE IF EXISTS teste_antiga');
        await bot.dbRun('CREATE TABLE teste_antiga (id INTEGER PRIMARY KEY, name TEXT)');
        await bot.dbRun("INSERT INTO teste_antiga (name) VALUES ('antes')");

        await addColumns('teste_antiga', { name: 'TEXT', extra: 'INTEGER DEFAULT 7' });
        await addColumns('teste_antiga', { extra: 'INTEGER DEFAULT 7' }); // again: does nothing

        assert.deepEqual(await bot.dbAll('SELECT * FROM teste_antiga'), [{ id: 1, name: 'antes', extra: 7 }]);
        await bot.dbRun('DROP TABLE teste_antiga');
    });

    test('destinos salvos antes da troca dos identificadores ({ nome, grupo }) viram { name, group } (o /crypto -alert listava "undefined")', async () => {
        const { initializeDb } = bot.src('initialization');
        await bot.prepare();
        const old = JSON.stringify([{ id: '1@c.us', nome: 'Jorge Pereira', grupo: false }, { id: '2@g.us', nome: 'Grupo "nome": X', grupo: true }]);
        await bot.dbRun("INSERT INTO price_alerts (kind, symbol, op, target, created_at, recipients) VALUES ('crypto', 'BTC', '>', 1, 1, ?)", [old]);
        await bot.dbRun("INSERT INTO schedules (kind, chat_id, chat_name, text, due_at, created_at, recipients) VALUES ('agendar', '1@c.us', 'x', 'oi', 1, 1, ?)", [old]);

        await initializeDb();
        await initializeDb(); // again: nothing else changes

        for (const table of ['price_alerts', 'schedules']) {
            const [row] = await bot.dbAll(`SELECT recipients FROM ${table}`);
            const list = JSON.parse(row.recipients);
            assert.deepEqual(list.map(r => [r.id, r.name, r.group]), [['1@c.us', 'Jorge Pereira', false], ['2@g.us', 'Grupo "nome": X', true]], table);
            assert.ok(list.every(r => !('nome' in r) && !('grupo' in r)));
        }
        await bot.dbRun('DELETE FROM price_alerts');
        await bot.dbRun('DELETE FROM schedules');
    });

    test('defi_positions antiga (position): vira address (Orca) e wallet (carteiras), com o alerta', async () => {
        const { initializeDb } = bot.src('initialization');
        await bot.prepare();
        await bot.dbRun('DROP TABLE defi_positions');
        await bot.dbRun(`CREATE TABLE defi_positions (id INTEGER PRIMARY KEY AUTOINCREMENT, protocol TEXT NOT NULL,
            position TEXT NOT NULL UNIQUE, nft TEXT, pool TEXT, created_at INTEGER NOT NULL,
            alert INTEGER DEFAULT 0, alert_fees REAL, in_range INTEGER)`);
        await bot.dbRun(`INSERT INTO defi_positions (protocol, position, nft, pool, created_at, alert, alert_fees, in_range)
            VALUES ('orca', 'ime1', '9UkH', 'J7Hz', 1, 1, 2000, 1), ('prjx', '0x12', NULL, NULL, 2, 0, NULL, NULL)`);

        await initializeDb();

        assert.deepEqual(await bot.dbAll('SELECT id, protocol, address, wallet, nft, pool, alert, alert_fees, in_range FROM defi_positions ORDER BY id'), [
            { id: 1, protocol: 'orca', address: 'ime1', wallet: null, nft: '9UkH', pool: 'J7Hz', alert: 1, alert_fees: 2000, in_range: 1 },
            { id: 2, protocol: 'prjx', address: null, wallet: '0x12', nft: null, pool: null, alert: 0, alert_fees: null, in_range: null }
        ]);
        assert.ok(!(await bot.dbAll('PRAGMA table_info(defi_positions)')).some(c => c.name === 'position'));

        // The same wallet in two protocols
        await bot.dbRun("INSERT INTO defi_positions (protocol, wallet, created_at) VALUES ('morpho', '0x12', 3)");
        await bot.dbRun('DELETE FROM defi_positions');
    });
});

describe('escape de opção (\\-foo)', () => {
    const { GetOptFromCommand } = require('../src/options');
    const { unescape } = require('../src/util/format');
    const config = { cmd_opts: [{ opts: ['to'], values: ['<d>'] }, { opts: ['quiet', 'q'], values: [] }] };

    test('no parser, \\-x vira o argumento -x e não é opção; como valor também', () => {
        const r = GetOptFromCommand('oi \\-q \\-to x', config);
        assert.deepEqual(r.argv, ['oi', '-q', '-to', 'x']);
        assert.equal(r.opt.quiet, false);
        assert.equal(GetOptFromCommand('-to \\-q', config).opt.to, '-q');
        assert.equal(GetOptFromCommand('-q oi', config).opt.quiet, true);
    });

    test('desescapar só tira a "\\" do começo da palavra, antes do "-"', () => {
        assert.equal(unescape('a \\-b c\\-d \\\\x \\-'), 'a -b c\\-d \\\\x -');
        assert.equal(unescape('\\-q'), '-q');
        assert.equal(unescape(undefined), '');
    });
});

test('as formas curtas das opções longas resolvem para a opção (o parser e o /help usam o mesmo cmd_opts)', () => {
    const { GetOptFromCommand } = bot.src('options');
    const given = (cmd, line) => [...GetOptFromCommand(line, CONFIG.commands.find(c => c.cmd === cmd)).given];
    for (const [cmd, line, option] of [
        ['/tldr', '-p', 'private'], ['/gpt', '-pr', 'prices'], ['/gpt', '-a x', 'audio'], ['/stats', '-fa', 'flush-all'],
        ['/cron', '-pa 1', 'pause'], ['/cron', '-re 1', 'resume'], ['/cron', '-pv 18h x', 'private'], ['/forward', '-nh x', 'nohdr'],
        ['/games', '-tr', 'trivia'], ['/games', '-t', 'truth'], ['/crypto', 'BTC -al < 10', 'alert'], ['/stocks', 'MSTR -al < 90', 'alert'],
        ['/monitor', '-al 1', 'alert'], ['/defi', '-ad x', 'address'], ['/group', '-rp', 'rmpic'], ['/web', '-lg nome', 'login'],
        ['/bot', '-pw', 'passwd'], ['/bot', '-lo', 'login']
    ]) assert.ok(given(cmd, line).includes(option), `${cmd} ${line} → -${option}`);
    assert.equal(bot.src('debugOptions').readOptionsDebug('-ct').copyTo, null, '/debug has its own parser');
});

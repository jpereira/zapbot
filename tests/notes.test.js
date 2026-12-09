/*
 * /notes: notes (-add, -list, -rm) and the -alert (date/time, -to, one-shot).
 */
const bot = require('./helpers/bot');

const fs = require('fs');
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { checkNotes } = bot.src('notes');

const L200 = '120363000000000200@g.us';

beforeEach(async () => {
    await bot.restart();
    await bot.dbRun('DELETE FROM notes');
    await bot.dbRun("DELETE FROM sqlite_sequence WHERE name = 'notes'");
    bot.createGroup(L200, 'Grupo sobre L200', [bot.OWNER.jid]);
});

// Old note, without a tag (/notes now requires the tag; the earlier ones stay in the database)
const withoutTag = (text) => bot.dbRun('INSERT INTO notes (text, created_at) VALUES (?, ?)', [text, Date.now()]);
const notes = () => bot.dbAll('SELECT id, text, alert_at FROM notes ORDER BY id');

async function expire(id) {
    await bot.dbRun('UPDATE notes SET alert_at = ? WHERE id = ?', [Date.now() - 1000, id]);
    const before = bot.client.sent.length;
    await checkNotes();
    return bot.client.sent.slice(before);
}

test('-add, -list e -rm (vários IDs, all e ID inexistente sem remover nada)', async () => {
    assert.match((await bot.reply('/notes'))[0], /Nenhuma anotação/);
    assert.match((await bot.reply('/notes -a #t comprar leite'))[0], /^📝 \*#1\* · #t · comprar leite$/);
    await bot.reply('/notes -a #t ligar pro João\nsegunda linha');
    await bot.reply('/notes -a #t pagar boleto');
    assert.deepEqual((await notes()).map(n => n.text), ['comprar leite', 'ligar pro João\nsegunda linha', 'pagar boleto']);

    const [list] = await bot.reply('/notes -l');
    assert.match(list, /1\. comprar leite/);
    assert.match(list, /3\. pagar boleto/);
    assert.equal((await bot.reply('/notes -l'))[0], list);
    assert.equal((await bot.reply('/notes -l'))[0], list);

    assert.match((await bot.reply('/notes -r 2 9'))[0], /ID 9 não existe/);
    assert.equal((await notes()).length, 3);
    assert.match((await bot.reply('/notes -rm 2'))[0], /1 anotação removida/);
    assert.deepEqual((await notes()).map(n => n.id), [1, 3]);
    assert.match((await bot.reply('/notes -r all -yes'))[0], /2 anotações removidas/);
    assert.equal((await notes()).length, 0);
});

test('-add sem texto, com -to sem -alert e com quando inválido ou no passado', async () => {
    assert.match((await bot.reply('/notes -a'))[0], /`\/notes #tag <texto>/);
    assert.match((await bot.reply('/notes -a #t'))[0], /Falta o texto/);
    assert.match((await bot.reply('/notes -a #t texto -to /Grupo sobre L200/'))[0], /só vale com o -alert/);
    assert.match((await bot.reply('/notes -a #t texto -alert banana'))[0], /Quando inválido/);
    assert.match((await bot.reply('/notes -a #t texto -alert 18h sobra'))[0], /Quando inválido/);
    assert.equal((await notes()).length, 0);
});

test('-alert no -add: dispara uma vez no privado e a anotação continua', async () => {
    const [reply] = await bot.reply('/notes -a #t ligar pro João -alert +2h');
    assert.match(reply, /^📝 \*#1\* · #t · ligar pro João\n⏰ .* → seu privado$/);
    assert.equal((await notes())[0].text, 'ligar pro João');
    assert.ok((await notes())[0].alert_at > Date.now());

    const before = bot.client.sent.length;
    await checkNotes();
    assert.equal(bot.client.sent.length, before, 'ainda não venceu');

    const sentMsgs = await expire(1);
    assert.equal(sentMsgs.length, 1);
    assert.match(sentMsgs[0].content, /ANOTAÇÃO #1[\s\S]*ligar pro João/);
    assert.equal((await notes())[0].alert_at, null, 'o alerta zera, a anotação fica');
    assert.equal((await expire(1)).length, 1, 'forçando o vencimento de novo, avisa de novo');
    assert.match((await bot.reply('/notes -alert'))[0], /Nenhuma anotação com alerta/);
});

test('-alert <id> <quando> com -to, lista e -alert -rm', async () => {
    await bot.reply('/notes -a #t reunião');
    await bot.reply('/notes -a #t outra');
    assert.match((await bot.reply('/notes -alert 9 +1h'))[0], /ID 9 não existe/);
    assert.match((await bot.reply('/notes -alert 1 banana'))[0], /Quando inválido/);
    assert.match((await bot.reply('/notes -alert -to /Grupo sobre L200/'))[0], /só vale ao criar/);

    const [created] = await bot.reply('/notes -alert 1 +1h -to /Grupo sobre L200/');
    assert.match(created, /Alerta criado.*#1/);
    assert.match(created, /Grupo sobre L200/);

    const [list] = await bot.reply('/notes -alert');
    assert.match(list, /#1/);
    assert.doesNotMatch(list, /#2/);

    const sentMsgs = await expire(1);
    assert.equal(sentMsgs[0].chatId, L200);

    await bot.reply('/notes -alert 2 +1h');
    await bot.reply('/notes -alert -rm 2');
    assert.equal((await notes())[1].alert_at, null);
    assert.equal((await notes()).length, 2, '-alert -rm mantém as anotações');
    assert.match((await bot.reply('/notes -alert -rm 7'))[0], /ID 7 não existe/);
});

test('a sintaxe é /notes #tag <texto>: sem tag ou sem texto dá erro; opção desconhecida também', async () => {
    assert.match((await bot.reply('/notes #t não esquecer de remover a opção tal'))[0], /^📝 \*#1\* · #t · não esquecer de remover a opção tal$/);
    assert.match((await bot.reply('/notes #t comprar pão -alert +1h'))[0], /^📝 \*#2\* · #t · comprar pão\n⏰/);
    assert.deepEqual((await notes()).map(n => n.text), ['não esquecer de remover a opção tal', 'comprar pão']);
    assert.match((await bot.reply('/notes -l'))[0], /1\. não esquecer/);

    // Without a tag
    assert.match((await bot.reply('/notes meu texto'))[0], /`\/notes #tag <texto>[\s\S]*Falta a #tag/);
    assert.match((await bot.reply('/notes -a meu texto'))[0], /Falta a #tag/);
    // Only the tag lists; no text on -add is an error
    assert.match((await bot.reply('/notes #tagg'))[0], /Nenhuma anotação em #tagg/);
    assert.match((await bot.reply('/notes -a #tagg'))[0], /Falta o texto: \/notes #tag <texto>/);

    assert.match((await bot.reply('/notes -banana'))[0], /Opção inválida para o \/notes/);
    assert.equal((await notes()).length, 2);
});

test('posições na tag: /notes 1 4 #tag, -v 1 4 #tag, com vírgula; -rm 1,2 #tag; -q só o texto; fora da lista avisa', async () => {
    for (const x of ['um', 'dois', 'tres', 'quatro', 'cinco']) await bot.execute(`/notes #t ${x}`);
    await bot.execute('/notes #outra zzz');
    const text = async (c) => (await bot.execute(c)).map(r => r.text).join('\n---\n');

    assert.match(await text('/notes #t'), /1\. \*um\*[\s\S]*5\. \*cinco\*/, 'the list numbers 1 to N');
    const two = await text('/notes 1 4 #t');
    assert.match(two, /^🏷️ t \(2\/5\)\n\n1\. \*um\*[\s\S]*\n4\. \*quatro\*/);
    assert.doesNotMatch(two, /dois|tres|cinco/);
    assert.equal(await text('/notes 1,4 #t'), two, 'commas work too');

    const view = await text('/notes -v 1,2,5 #t');
    assert.match(view, /📝 \*1\/5\* · #t · [^\n]+\n\*um\*\n---\n📝 \*2\/5\* · #t[^\n]+\n\*dois\*\n---\n📝 \*5\/5\*/);
    assert.match(await text('/notes -v #t'), /📝 \*3\/5\* · #t/, 'the whole tag shows the positions too');

    assert.equal(await text('/notes -q 1,4 #t'), '*um*\n\n*quatro*', '-q: only the text');
    assert.equal(await text('/notes -v -quiet 2 #t'), '*dois*');

    assert.match(await text('/notes -v 9 #t'), /Essa posição não existe na lista da tag: 9 \(#t: 5\)/);
    assert.match(await text('/notes 1 #nada'), /#nada não existe/);
    assert.match(await text('/notes #t 1234'), /📝 \*#7\* · #t · 1234/, '#tag first and numbers: still a new note');

    assert.match(await text('/notes -rm 1,2 #t'), /2 anotações removidas/);
    assert.match(await text('/notes -rm 1 2 #t'), /2 anotações removidas/);
    assert.match(await text('/notes #t'), /1\. \*cinco\*[\s\S]*2\. \*1234\*/);
});

test('-alert sozinho: cada nota com alerta numa mensagem, 1/N, com o quando e o destino', async () => {
    await bot.execute('/notes #t um');
    await bot.execute('/notes #t dois');
    await bot.execute('/notes #outra tres');
    await bot.execute('/notes -alert 2 amanhã 10h');
    await bot.execute('/notes -alert 3 amanhã 11h');
    const r = (await bot.execute('/notes -alert')).map(x => x.text);
    assert.equal(r.length, 2);
    assert.match(r[0], /^🔔 \*1\/2\* · #t · #2\n⏰ .+10:00 → seu privado\n\*dois\*$/);
    assert.match(r[1], /^🔔 \*2\/2\* · #outra · #3\n⏰ .+11:00/);
});

test('#tag: agrupa na lista, filtra e remove por tag', async () => {
    await bot.reply('/notes #casa Lembrar de comprar pão');
    await bot.reply('/notes -a #Duvidas Olhar sobre ETFs');
    await bot.reply('/notes #casa trocar lâmpada');
    await withoutTag('sem tag nenhuma');
    assert.deepEqual((await bot.dbAll('SELECT tag, text FROM notes ORDER BY id')).map(n => n.tag),
        ['casa', 'duvidas', 'casa', null]);

    // One message per tag, each in its ``` block
    const messages = await bot.reply('/notes -l');
    assert.equal(messages.length, 3);
    assert.match(messages[0], /^```\n📝 ANOTAÇÕES \(4\)\n\n🏷️ #casa \(2\)[\s\S]*```$/);
    assert.match(messages[1], /^```\n🏷️ #duvidas \(1\)[\s\S]*```$/);
    assert.match(messages[2], /^```\n🏷️ sem tag \(1\)[\s\S]*```\n\n💡 \*Dicas\*/);
    const list = messages.join('\n');
    assert.ok(list.indexOf('#casa (2)') < list.indexOf('#duvidas (1)'));
    assert.ok(list.indexOf('#duvidas (1)') < list.indexOf('sem tag (1)'));

    const [soHome] = await bot.reply('/notes -l #casa');
    assert.match(soHome, /comprar pão/);
    assert.match(soHome, /lâmpada/);
    assert.doesNotMatch(soHome, /ETFs/);
    assert.equal((await bot.reply('/notes -l #casa'))[0], soHome);
    assert.match((await bot.reply('/notes -l #nada'))[0], /Nenhuma anotação em #nada/);

    assert.match((await bot.reply('/notes -rm #nada'))[0], /#nada não existe/);
    assert.match((await bot.reply('/notes -rm #casa -yes'))[0], /2 anotações removidas/);
    assert.deepEqual((await notes()).map(n => n.id), [2, 4]);
    await bot.reply('/notes -rm all -yes');
    assert.deepEqual(await notes(), []);
});

test('-export gera o PDF (tudo ou só da #tag) com o nome por data/hora', async () => {
    assert.match((await bot.reply('/notes -e'))[0], /Nenhuma anotação/);
    await bot.reply('/notes #casa Lembrar de comprar pão — “urgente” 🍞');
    await bot.reply('/notes -a #Dúvidas Olhar sobre ETFs');
    await withoutTag('sem tag');

    const before = bot.client.sent.length;
    await bot.reply('/notes -export');
    const all = bot.client.sent.slice(before).at(-1);
    assert.match(all.content.filename, /^ZapBot_notes_\d{8}_\d{4}\.pdf$/);
    assert.equal(all.content.mimetype, 'application/pdf');
    assert.equal(all.options.sendMediaAsDocument, true);
    const pdf = Buffer.from(all.content.data, 'base64').toString('latin1');
    assert.match(pdf, /^%PDF-1\.4/);
    assert.match(pdf, /comprar p/);
    assert.match(pdf, /Página 1 de 1/);
    assert.match(pdf, /%%EOF\n$/);

    await bot.reply('/notes -e #casa');
    const soHome = bot.client.sent.at(-1);
    assert.match(soHome.content.filename, /^ZapBot_notes_tag-casa_\d{8}_\d{4}\.pdf$/);
    assert.doesNotMatch(Buffer.from(soHome.content.data, 'base64').toString('latin1'), /ETFs/);

    assert.match((await bot.reply('/notes -e #nada'))[0], /Nenhuma anotação em #nada/);
    assert.match((await bot.reply('/notes -e abc'))[0], /`\/notes -e/);
});

test('respostas com link na anotação saem sem thumbnail (linkPreview: false)', async () => {
    const url = 'https://www.youtube.com/watch?v=lAt0lgxwnKM';
    const last = async (line) => {
        const before = bot.client.sent.length;
        await bot.reply(line);
        return bot.client.sent.slice(before).at(-1);
    };

    for (const line of [`/notes #minhatag lembrar de ver ${url}`, `/notes -a #minhatag ver ${url} -alert +2h`,
        '/notes -alert 1 +3h', '/notes', '/notes #minhatag', '/notes -alert']) {
        const sent = await last(line);
        assert.equal(sent.options.linkPreview, false, line);
    }
    assert.match((await last('/notes -l')).content, /youtube\.com/);

    const notices = await expire(1);
    assert.equal(notices.at(-1).options.linkPreview, false);
});

test('em resposta a uma mensagem: anota o texto dela com ↩️, com ou sem #tag', async () => {
    const quoted = bot.createMessage({ de: bot.OWNER.jid, text: 'ver https://exemplo.com/video' });
    const withoutText = bot.createMessage({ de: bot.OWNER.jid, text: '' });

    // The tag remains required, even in reply
    assert.match((await bot.reply('/notes', { quoted }))[0], /Falta a #tag/);
    assert.match((await bot.reply('/notes -a -alert +2h', { quoted }))[0], /Falta a #tag/);
    assert.match((await bot.reply('/notes #lembrete', { quoted }))[0], /^📝 \*#1\* · #lembrete · ↩️ ver https:\/\/exemplo\.com\/video$/);
    await bot.reply('/notes -a #lembrete', { quoted });
    await bot.reply('/notes -a #lembrete -alert +2h', { quoted });
    await bot.reply('/notes #lembrete outro texto', { quoted });
    assert.deepEqual(await bot.dbAll('SELECT text, tag, alert_at IS NOT NULL AS alert FROM notes ORDER BY id'), [
        { text: '↩️ ver https://exemplo.com/video', tag: 'lembrete', alert: 0 },
        { text: '↩️ ver https://exemplo.com/video', tag: 'lembrete', alert: 0 },
        { text: '↩️ ver https://exemplo.com/video', tag: 'lembrete', alert: 1 },
        { text: 'outro texto\n\n↩️ ver https://exemplo.com/video', tag: 'lembrete', alert: 0 }
    ]);

    assert.match((await bot.reply('/notes #lembrete', { quoted: withoutText }))[0], /não tem texto/);
    assert.match((await bot.reply('/notes -l', { quoted }))[0], /ANOTAÇÕES/);
    assert.equal((await notes()).length, 4);
});

test('-to nas listas e no -export: manda nos destinos; no -rm é recusado', async () => {
    await bot.reply('/notes #casa comprar pão');
    await bot.reply('/notes #duvidas ETFs');
    const sentMsgs = async (line) => {
        const before = bot.client.sent.length;
        const replies = await bot.reply(line);
        return { answers: replies, fresh: bot.client.sent.slice(before).filter(e => e.chatId === L200) };
    };

    for (const line of ['/notes -l -to /Grupo sobre L200/']) {
        const { answers: replies, fresh: freshMsgs } = await sentMsgs(line);
        assert.equal(freshMsgs.length, 2, line); // one message per tag
        assert.match(freshMsgs[0].content, /#casa/);
        assert.match(freshMsgs[1].content, /#duvidas/);
        assert.equal(freshMsgs[0].options.linkPreview, false);
        assert.match(replies.at(-1), /Anotações enviadas em/);
    }

    const filtered = await sentMsgs('/notes -l #casa -to /Grupo sobre L200/');
    assert.match(filtered.fresh[0].content, /comprar pão/);
    assert.doesNotMatch(filtered.fresh[0].content, /ETFs/);

    const pdf = await sentMsgs('/notes -e #duvidas -to /Grupo sobre L200/');
    assert.match(pdf.fresh[0].content.filename, /^ZapBot_notes_tag-duvidas_\d{8}_\d{4}\.pdf$/);
    assert.equal(pdf.fresh[0].options.sendMediaAsDocument, true);
    assert.match(pdf.answers.at(-1), /PDF das anotações enviado em/);

    assert.match((await bot.reply('/notes -rm #casa -to /Grupo sobre L200/'))[0], /-to não vale ao remover/);
    assert.equal((await notes()).length, 2);
    assert.match((await bot.reply('/notes -l abc -to /Grupo sobre L200/'))[0], /`\/notes -l/);
});

test('-export -to e-mail: manda o PDF em anexo, sem mexer no chat', async () => {
    process.env.QRCODE_EMAIL_SMTP_HOST = 'smtp.exemplo.com';
    process.env.QRCODE_EMAIL_SMTP_USER = 'bot@exemplo.com';
    await bot.reply('/notes #minhatag ver https://exemplo.com');
    await bot.reply('/notes #outra nada a ver');

    const before = bot.client.sent.length;
    const replies = await bot.reply('/notes -e #minhatag -to jpereiran@gmail.com');
    const m = bot.emails.at(-1);
    assert.equal(m.to, 'jpereiran@gmail.com');
    assert.match(m.subject, /Anotações #minhatag/);
    assert.equal(m.attachments.length, 1);
    assert.match(m.attachments[0].filename, /^ZapBot_notes_tag-minhatag_\d{8}_\d{4}\.pdf$/);
    assert.match(m.attachments[0].content.toString('latin1'), /^%PDF-1\.4/);
    assert.doesNotMatch(m.attachments[0].content.toString('latin1'), /nada a ver/);
    assert.match(replies.at(-1), /PDF das anotações enviado em .*jpereiran@gmail\.com/);
    assert.equal(bot.client.sent.slice(before).filter(e => e.content?.mimetype).length, 0);
});

test('\\n digitado vira quebra de linha na anotação (\\\\n fica como texto)', async () => {
    await bot.reply('/notes #t linha 1\\nlinha 2');
    await bot.reply('/notes -a #casa um\\ndois\\ntrês');
    await bot.reply('/notes #casa\\nsó depois da quebra');
    await bot.reply('/notes #t caminho C:\\\\novo');
    assert.deepEqual(await bot.dbAll('SELECT text, tag FROM notes ORDER BY id'), [
        { text: 'linha 1\nlinha 2', tag: 't' },
        { text: 'um\ndois\ntrês', tag: 'casa' },
        { text: 'só depois da quebra', tag: 'casa' },
        { text: 'caminho C:\\novo', tag: 't' }
    ]);
});

test('alias de /notes mantém as quebras de linha do texto', async () => {
    await bot.dbRun("INSERT OR REPLACE INTO command_aliases (name, command) VALUES ('/pt', '/notes #pt')");
    await bot.reply('/pt Lista dos casos!\n\n* MENSALÃO R$ 100 MILHÕES\n•  PETROLÃO R$ 42 BILHÕES');
    assert.deepEqual(await bot.dbAll('SELECT text, tag FROM notes'), [
        { text: 'Lista dos casos!\n\n* MENSALÃO R$ 100 MILHÕES\n•  PETROLÃO R$ 42 BILHÕES', tag: 'pt' }
    ]);
});

test('imagem: na própria mensagem ou em resposta, vai para o disco; -rm apaga o arquivo', async () => {
    const fs = require('fs');
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const media = { mimetype: 'image/png', data: png.toString('base64') };
    const photo = (text, extras = {}) => bot.createMessage({ de: bot.OWNER.jid, text, media, ...extras });

    const [r1] = await bot.reply('/notes #minhatag Imagem de teste', { media });
    assert.match(r1, /^📝 \*#1\* · #minhatag · 🖼️ · Imagem de teste$/);

    await bot.reply('/notes #lembrete', { quoted: photo('legenda da foto') });  // reply, with a caption
    assert.match((await bot.reply('/notes', { media }))[0], /Falta a #tag/);    // the tag is required
    await bot.reply('/notes #solta', { media });                                // only the image
    await bot.reply('/notes #solta', { quoted: photo('') });                     // reply, without a caption

    const lines = await bot.dbAll('SELECT text, tag, media_path, media_mime FROM notes ORDER BY id');
    assert.deepEqual(lines.map(n => [n.text, n.tag, n.media_mime]), [
        ['Imagem de teste', 'minhatag', 'image/png'],
        ['↩️ legenda da foto', 'lembrete', 'image/png'],
        ['', 'solta', 'image/png'],
        ['', 'solta', 'image/png']
    ]);
    for (const n of lines) {
        assert.match(n.media_path, /notes[\\/]\d+_\w+\.png$/);
        assert.deepEqual(fs.readFileSync(n.media_path), png);
    }

    const list = (await bot.reply('/notes -l')).join('\n');
    assert.match(list, /1\. Imagem de teste\n   🖼️ imagem/);
    assert.match(list, /1\. 🖼️ imagem/);

    await bot.reply('/notes -rm 1');
    assert.equal(fs.existsSync(lines[0].media_path), false);
    assert.equal(fs.existsSync(lines[1].media_path), true);
    await bot.reply('/notes -rm all -yes');
    assert.equal(lines.some(n => fs.existsSync(n.media_path)), false);

});

test('qualquer mídia: documento, vídeo e áudio vão para o disco com o nome original e saem no -view', async () => {
    const mediaNotes = [
        ['relatório final.pdf', { mimetype: 'application/pdf', filename: 'relatório final.pdf', data: 'JVBERg==' }, /📎 relatório final\.pdf/],
        ['filme', { mimetype: 'video/mp4', data: 'AAAA' }, /🎬 vídeo/],
        ['voz', { mimetype: 'audio/ogg; codecs=opus', data: 'T2dnUw==' }, /🎵 áudio/]
    ];
    for (const [text, media] of mediaNotes) {
        assert.match((await bot.reply(`/notes #m ${text}`, { media }))[0], /^📝 \*#\d+\* · #m · (📎|🎬|🎵)/);
    }

    const lines = await bot.dbAll('SELECT text, tag, media_path, media_mime FROM notes ORDER BY id');
    assert.equal(lines.length, 3);
    assert.deepEqual(lines.map(n => fs.existsSync(n.media_path)), [true, true, true], JSON.stringify(lines.map(n => n.media_path)));
    assert.deepEqual(lines.map(n => n.media_mime), ['application/pdf', 'video/mp4', 'audio/ogg']);
    assert.match(lines[0].media_path, /_relatório final\.pdf$/);
    assert.match(lines[2].media_path, /\.ogg$/);

    const list = (await bot.reply('/notes -l')).join('\n');
    for (const [, , label] of mediaNotes) assert.match(list, label);

    // -view sends the media with the original name; the audio (without a caption) carries the text separately
    const sentAfter = async (line) => {
        const before = bot.client.sent.length;
        const texts = await bot.reply(line);
        return { texts, sent: bot.client.sent.slice(before) };
    };
    const doc = (await sentAfter('/notes -v 1')).sent.at(-1);
    assert.equal(doc.content.filename, 'relatório final.pdf');
    assert.match(doc.options.caption, /#1\* · #m/);

    const audio = await sentAfter('/notes -v 3');
    assert.equal(audio.sent.at(-1).options.caption, undefined);
    assert.match(audio.texts.at(-1), /#3\* · #m/);

    await bot.reply('/notes -rm all -yes');
    assert.equal(lines.some(n => fs.existsSync(n.media_path)), false);
});

test('-export: as imagens entram no PDF (JPEG), com a anotação como legenda; imagem inválida não derruba', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    await bot.reply('/notes #eleicao Narrativas polares', { media: { mimetype: 'image/png', data: png.toString('base64') } });
    await bot.reply('/notes #eleicao quebrada', { media: { mimetype: 'image/png', data: Buffer.from('nao e imagem').toString('base64') } });

    await bot.reply('/notes -export', { expectedError: true });
    const pdf = Buffer.from(bot.client.sent.at(-1).content.data, 'base64').toString('latin1');
    assert.equal(pdf.match(/\/Subtype \/Image/g).length, 1);
    assert.match(pdf, /\/Filter \/DCTDecode/);
    assert.match(pdf, /\/Im5 5 0 R/);
    assert.match(pdf, /Narrativas polares/);
    assert.match(pdf, /imagem n.o inclu.da/);
    assert.match(pdf, /%%EOF\n$/);
    await bot.reply('/notes -rm all -yes');
});

test('-export: a descrição da tag vem embaixo do cabeçalho dela no PDF, só das tags exportadas', async () => {
    await bot.reply('/notes #casa pão');
    await bot.reply('/notes #duvidas ETFs');
    await bot.reply('/notes sem tag');
    await bot.reply('/notes -d #casa Coisas da casa');

    const pdfDe = async (command) => {
        await bot.reply(command);
        return Buffer.from(bot.client.sent.at(-1).content.data, 'base64').toString('latin1');
    };

    const home = await pdfDe('/notes -export #casa');
    assert.match(home, /\(Coisas da casa\)/);
    assert.ok(home.indexOf('(Coisas da casa)') > home.indexOf('(#casa \\(1\\)'), 'embaixo do cabeçalho da tag');
    assert.ok(home.indexOf('(Coisas da casa)') < home.indexOf('1.  p'), 'antes das anotações');

    assert.match(await pdfDe('/notes -e'), /\(Coisas da casa\)/);
    assert.doesNotMatch(await pdfDe('/notes -e #duvidas'), /Coisas da casa/);
    await bot.reply('/notes -d #casa -rm');
    assert.doesNotMatch(await pdfDe('/notes -e #casa'), /Coisas da casa/);
    await bot.reply('/notes -rm all -yes');
});

test('-view: manda a imagem com o texto na legenda (e só o texto, sem imagem)', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const media = { mimetype: 'image/png', data: png.toString('base64') };
    await bot.reply('/notes #eleicao Narrativas', { media });
    await bot.reply('/notes #eleicao sem imagem');

    const before = bot.client.sent.length;
    await bot.reply('/notes -v 1');
    const photo = bot.client.sent.slice(before).at(-1);
    assert.match(photo.options.caption, /#1\* · #eleicao · .*\n\*Narrativas\*/);
    assert.ok(photo.content?.data || photo.content?.mimetype);

    assert.match((await bot.reply('/notes -v 2'))[0], /#2\* · #eleicao[\s\S]*sem imagem/);
    assert.match((await bot.reply('/notes -v #eleic'))[0], /Narrativas|sem imagem/);
    assert.match((await bot.reply('/notes -v 9'))[0], /9 não existe/);
    assert.match((await bot.reply('/notes -v'))[0], /`\/notes -v/);

    const n = bot.client.sent.length;
    await bot.reply('/notes -v 1 -to /Grupo sobre L200/');
    const fresh = bot.client.sent.slice(n).find(e => e.chatId === L200);
    assert.match(fresh.options.caption, /Narrativas/);
    await bot.reply('/notes -rm all -yes');
});

test('a confirmação mostra só os 35 primeiros caracteres do texto, numa linha', async () => {
    const [r] = await bot.reply('/notes #casa Lista dos principais casos de corrupção\ndo Brasil e do mundo');
    assert.equal(r, '📝 *#1* · #casa · Lista dos principais casos de corru…');
    assert.equal(Array.from(r.split(' · ').at(-1).replace('…', '')).length, 35);
});

test('-search: texto (sem acento/maiúscula), /regex/flags, #tag, -to e erros', async () => {
    await bot.reply('/notes #casa Comprar pão e leite');
    await bot.reply('/notes #duvidas Olhar sobre ETFs');
    await withoutTag('Ligar pro João amanhã');

    assert.equal((await bot.reply('/notes -s'))[0], '*Uso*\n`/notes -s [#tag...] <texto|/regex/flags> [-to <destino>]...`\n💡 _/notes -h para ajuda_');

    const [text] = await bot.reply('/notes -s PAO');
    assert.match(text, /🔎 PAO \(1\)/);
    assert.match(text, /Comprar pão/);
    assert.doesNotMatch(text, /ETFs|João/);

    const regex = (await bot.reply('/notes -search /etf|joão/i')).join('\n');
    assert.match(regex, /\(2\)/);
    assert.match(regex, /ETFs/);
    assert.match(regex, /João/);
    assert.doesNotMatch(regex, /pão/);

    assert.match((await bot.reply('/notes -s /^ligar pro/i'))[0], /\(1\)/);
    assert.match((await bot.reply('/notes -s duvidas'))[0], /ETFs/);            // casa a tag
    assert.match((await bot.reply('/notes -s #casa leite'))[0], /\(1\)/);        // tag + search
    assert.match((await bot.reply('/notes -s #duvidas leite'))[0], /Nenhuma anotação em #duvidas com 🔎 leite/);
    assert.match((await bot.reply('/notes -s "comprar pão"'))[0], /\(1\)/);
    assert.match((await bot.reply('/notes -s /(x+)+y/'))[0], /risco de travar/);
    assert.match((await bot.reply('/notes -s /[/'))[0], /regex inválida/);

    const before = bot.client.sent.length;
    await bot.reply('/notes -s etf -to /Grupo sobre L200/');
    const fresh = bot.client.sent.slice(before).find(e => e.chatId === L200);
    assert.match(fresh.content, /ETFs/);
    assert.equal(fresh.options.linkPreview, false);
});

test('/notes sozinho: as tags com a quantidade de anotações (sem tag por último)', async () => {
    assert.match((await bot.reply('/notes'))[0], /Nenhuma anotação/);
    await bot.reply('/notes #casa um');
    await bot.reply('/notes #duvidas dois');
    await bot.reply('/notes #casa três');
    await withoutTag('sem tag');

    const [r] = await bot.reply('/notes');
    assert.equal(r.split('\n\n💡')[0], '```\n📝 Anotações (4)\n\n🏷️ TAGS (2)\n\n#casa: 2\n#duvidas: 1\nsem tag: 1\n```');
});

test('-move: renomeia a tag (juntando se a nova já existe)', async () => {
    await bot.reply('/notes #casa um');
    await bot.reply('/notes #casa dois');
    await bot.reply('/notes #lar três');
    assert.match((await bot.reply('/notes -m #casa #CASA'))[0], /igual/);
    assert.match((await bot.reply('/notes -m #nada #x'))[0], /#nada não existe/);
    assert.match((await bot.reply('/notes -m casa'))[0], /`\/notes -m/);
    assert.match((await bot.reply('/notes -m #casa #lar'))[0], /#casa → #lar · 2 anotações/);
    assert.match((await bot.reply('/notes'))[0], /#lar: 3/);
    await bot.reply('/notes -rm all -yes');
});

test('tag parcial: #idei acha #ideias (exata ganha; remover pede a inteira)', async () => {
    await bot.reply('/notes #ideias app novo');
    await bot.reply('/notes #ideia curta');
    await bot.reply('/notes #casa pão');
    assert.match((await bot.reply('/notes -l #idei')).join('\n'), /curta[\s\S]*app novo/);
    assert.doesNotMatch((await bot.reply('/notes -l #idei'))[0], /pão/);
    assert.doesNotMatch((await bot.reply('/notes -l #ideia'))[0], /app novo/);
    assert.match((await bot.reply('/notes -s #cas pão'))[0], /pão/);
    assert.match((await bot.reply('/notes -rm #idei'))[0], /#idei não existe/);
    await bot.reply('/notes -rm all -yes');
});

test('-desc: grava, mostra, aparece na lista e no /notes sozinho, vai no -move e apaga com -rm', async () => {
    await bot.reply('/notes #casa pão');
    assert.match((await bot.reply('/notes -d #casa'))[0], /não tem descrição/);
    assert.match((await bot.reply('/notes -d #casa Coisas da casa'))[0], /descrição salva/);
    assert.match((await bot.reply('/notes -d #casa Coisas de casa'))[0], /trocada/);
    assert.match((await bot.reply('/notes -d #cas'))[0], /Coisas de casa/);
    assert.match((await bot.reply('/notes -l #casa'))[0], /\n👉 Coisas de casa\n/);
    assert.match((await bot.reply('/notes'))[0], /#casa: 1 · Coisas de casa/);
    await bot.reply('/notes -m #casa #lar');
    assert.match((await bot.reply('/notes -d #lar'))[0], /Coisas de casa/);
    assert.match((await bot.reply('/notes -d #lar -rm'))[0], /apagada/);
    assert.match((await bot.reply('/notes -d #lar -rm'))[0], /não tem descrição/);
    assert.match((await bot.reply('/notes -d'))[0], /`\/notes -d/);
    await bot.reply('/notes -rm all -yes');
});

test('tag parcial também no -export, no -alert (lista) e no -view; ambígua junta as tags', async () => {
    await bot.reply('/notes #ideias um -alert +2h');
    await bot.reply('/notes #ideia dois');
    await bot.reply('/notes #casa três');

    await bot.reply('/notes -export #idei');
    const pdf = Buffer.from(bot.client.sent.at(-1).content.data, 'base64').toString('latin1');
    assert.match(pdf, /\d+\. {2}um/);
    assert.match(pdf, /\d+\. {2}dois/);
    assert.doesNotMatch(pdf, /tr.s/);

    const [alerts] = await bot.reply('/notes -alert #idei');
    assert.match(alerts, /#ideias/);
    assert.match(alerts, /um/);
    assert.doesNotMatch(alerts, /dois/);

    const [see] = await bot.reply('/notes -v #idei');
    assert.match(see, /um|dois/);
    assert.match((await bot.reply('/notes -v #nada'))[0], /#nada não existe/);
    assert.match((await bot.reply('/notes -v 1 #nada 9'))[0], /#nada não existe/);
    await bot.reply('/notes -rm all -yes');
});

test('-desc: tag parcial só vale se for uma; -move leva a descrição e não sobrescreve a da tag nova', async () => {
    await bot.reply('/notes #ideias um');
    await bot.reply('/notes #ideia dois');
    await bot.reply('/notes -d #ideias Coisas grandes');
    await bot.reply('/notes -d #ideia Coisas curtas');
    // "#idea" matches nothing; "#ideia" is exact; "#idei" matches two and becomes a new tag
    assert.match((await bot.reply('/notes -d #ideia'))[0], /Coisas curtas/);
    assert.match((await bot.reply('/notes -d #idei'))[0], /#idei não tem descrição/);

    await bot.reply('/notes -m #ideia #ideias'); // #ideias already has a description: its own stays
    assert.match((await bot.reply('/notes -d #ideias'))[0], /Coisas grandes/);
    assert.match((await bot.reply('/notes'))[0], /#ideias: 2 · Coisas grandes/);
    assert.match((await bot.reply('/notes -d #ideia'))[0], /Coisas grandes/); // parcial now acha a #ideias
    await bot.reply('/notes -rm all -yes');
});

test('-update: troca o texto (e a tag, se vier) e mantém o alerta', async () => {
    await bot.reply('/notes #casa comprar pão -alert +2h');
    await bot.reply('/notes #duvidas ETFs');

    assert.match((await bot.reply('/notes -u 1 comprar pão e leite'))[0], /^✏️ \*#1\* · #casa · comprar pão e leite$/);
    assert.match((await bot.reply('/notes -u #2 #estudo ver ETFs\\nde novo'))[0], /^✏️ \*#2\* · #estudo · ver ETFs de novo$/);
    assert.deepEqual(await bot.dbAll('SELECT text, tag, alert_at IS NOT NULL AS alert FROM notes ORDER BY id'), [
        { text: 'comprar pão e leite', tag: 'casa', alert: 1 },
        { text: 'ver ETFs\nde novo', tag: 'estudo', alert: 0 }
    ]);

    assert.match((await bot.reply('/notes -u 9 x'))[0], /ID 9 não existe/);
    assert.match((await bot.reply('/notes -u 1'))[0], /`\/notes -u/);
    assert.match((await bot.reply('/notes -u #novatag'))[0], /`\/notes -u/);
    assert.match((await bot.reply('/notes -u 1 #so'))[0], /`\/notes -u/);

    // In reply to a message, without text: uses its own, with ↩️
    const quoted = bot.createMessage({ de: bot.OWNER.jid, text: 'texto citado' });
    await bot.reply('/notes -u 1', { quoted });
    assert.equal((await notes())[0].text, '↩️ texto citado');

    // -e is just -export
    await bot.reply('/notes -e');
    assert.match(bot.client.sent.at(-1).content.filename, /^ZapBot_notes_\d{8}_\d{4}\.pdf$/);
    await bot.reply('/notes -e #estudo');
    assert.match(bot.client.sent.at(-1).content.filename, /^ZapBot_notes_tag-estudo_/);
});

test('-alert com #tag: coloca o alerta em todas as anotações da tag (com -to), lista e tira por tag', async () => {
    await bot.reply('/notes #minhatag um');
    await bot.reply('/notes #minhatag dois');
    await bot.reply('/notes #outra três');
    await withoutTag('sem tag');

    const [r] = await bot.reply('/notes -alert #minhatag +2h -to /Grupo sobre L200/');
    assert.match(r, /Alerta criado\* em 2 anotações de #minhatag \(#1, #2\)/);
    assert.match(r, /Grupo sobre L200/);
    assert.deepEqual((await bot.dbAll('SELECT id, alert_at IS NOT NULL AS a FROM notes ORDER BY id')).map(n => n.a), [1, 1, 0, 0]);

    // Lists only the tag's alerts
    const alerts = await bot.reply('/notes -alert #minhatag');
    assert.equal(alerts.length, 2, 'one message per note');
    assert.match(alerts[0], /^🔔 \*1\/2\* · #minhatag[^]*um/);
    assert.match(alerts[1], /^🔔 \*2\/2\* · #minhatag[^]*dois/);
    assert.match((await bot.reply('/notes -alert #outra'))[0], /Nenhuma anotação em #outra com alerta/);

    // Fires each one, in the group
    assert.equal((await expire(1)).filter(e => e.chatId === L200).length, 1);
    assert.equal((await expire(2)).filter(e => e.chatId === L200).length, 1);

    // Errors: tag without notes, when invalid and -to without an alert
    assert.match((await bot.reply('/notes -alert #nada +2h'))[0], /Nenhuma anotação em #nada/);
    assert.match((await bot.reply('/notes -alert #minhatag lixo'))[0], /Quando inválido/);
    assert.match((await bot.reply('/notes -alert #minhatag -to /Grupo sobre L200/'))[0], /-to só vale ao criar/);

    // Removes by tag (it already existed) and the id still works
    await bot.reply('/notes -alert #outra +1h');
    assert.match((await bot.reply('/notes -alert -rm #outra'))[0], /1 alerta removido/);
    assert.match((await bot.reply('/notes -alert 4 +3h'))[0], /Alerta criado\* na anotação #4/);
});

test('/notes sem parâmetros mostra as tags; /notes #tag lista as dela', async () => {
    await bot.reply('/notes -a #minhatag comprar pão');
    await withoutTag('anotação solta');

    const [tags] = await bot.reply('/notes');
    assert.match(tags, /^```\n📝 Anotações \(2\)\n\n🏷️ TAGS \(1\)\n\n#minhatag: 1\nsem tag: 1/);
    assert.match(tags, /💡 _\/notes #tag lista/);

    for (const cmd of ['/notes #minhatag', '/notes #MinhaTag', '/notes -l #minhatag']) {
        const [list] = await bot.reply(cmd);
        assert.match(list, /^📝 \*ANOTAÇÕES\*\n\n🏷️ minhatag \(1\)/, cmd);
    }
    // Without the #, it is not a tag: saving a note with no tag is an error
    assert.match((await bot.reply('/notes minhatag'))[0], /Falta a #tag/);
    assert.equal((await notes()).length, 2);
});

test('título em negrito (só ele), corpo e "🔗 Links" no fim, com o link tirado de onde estava', async () => {
    await bot.reply('/notes #pt Mais um caso de roubalheira.\nNesse dia o pt fez isso\n\nhttp://link1.com/\nhttp://link2.com');
    await bot.reply('/notes #pt Explicação sobre o dólar https://exemplo.com/a?b=1');
    await bot.reply('/notes #pt Painel: Leia mais em: (https://exemplo.com/x_y)');
    await bot.reply('/notes #pt sem link');

    const [list] = await bot.reply('/notes #pt');
    assert.match(list, /\n1\. \*Mais um caso de roubalheira\.\*\n\nNesse dia o pt fez isso\n\n🔗 Links\n• http:\/\/link1\.com\/\n• http:\/\/link2\.com\n🕐 _[\d:]+ [\d/]+, #1_/);
    assert.match(list, /\n2\. \*Explicação sobre o dólar\*\n\n🔗 Links\n• https:\/\/exemplo\.com\/a\?b=1\n/);
    assert.match(list, /\n3\. \*Painel\*\n\n🔗 Links\n• https:\/\/exemplo\.com\/x_y\n/);
    assert.match(list, /\n4\. \*sem link\*\n/);

    const [plan] = await bot.reply('/notes -l');
    assert.match(plan, /\n1\. Mais um caso de roubalheira\.\n/);
    assert.doesNotMatch(plan, /\*Mais/);

    const [view] = await bot.reply('/notes -v 1');
    assert.match(view, /\n\*Mais um caso de roubalheira\.\*\n\nNesse dia o pt fez isso\n\n🔗 Links\n• http:\/\/link1\.com\/\n• http:\/\/link2\.com$/);
    await bot.reply('/notes -rm all -yes');
});

test('-c: uma linha por nota, por dia, com 🖼️ ⏰ 🔗; o cabeçalho da tag traz o resumo', async () => {
    await bot.reply('/notes #pt Explicação sobre o dólar https://e.com/a');
    await bot.reply('/notes #pt https://g1.globo.com/x/y.ghtml');
    await bot.reply('/notes #pt Sem link');

    const [normal] = await bot.reply('/notes #pt');
    assert.match(normal, /\n🏷️ pt \(3\) · 🔗 2\n/);

    for (const cmd of ['/notes #pt -c', '/notes -c #pt', '/notes -l #pt -c', '/notes -compact #pt']) {
        const [list] = await bot.reply(cmd);
        assert.match(list, /^📝 \*ANOTAÇÕES\*\n\n🏷️ pt \(3\) · 🔗 2\n\n📆 \d\d\/\d\d\/\d{4}\n#1 Explicação sobre o dólar 🔗 · \d\d:\d\d\n#2 g1\.globo\.com\/x\/y\.ghtml 🔗 · \d\d:\d\d\n#3 Sem link · \d\d:\d\d\n/, cmd);
        assert.match(list, /💡 \*Dicas\* _\(🖼️ mídia · ⏰ alerta · 🔗 link\)_\n-v <nº> abre a nota inteira\nsem o -c, a lista completa$/);
    }
    await bot.reply('/notes -rm all -yes');
});

test('\\-foo é texto: o escape de opção vale no /notes (-to, -alert, -c...)', async () => {
    const [r] = await bot.reply('/notes #casa comprar \\-to leite \\-alert amanhã e \\-c');
    assert.match(r, /anotado|Anotação|#casa/i);
    const [note] = await notes();
    assert.equal(note.text, 'comprar -to leite -alert amanhã e -c');
    assert.equal(note.alert_at, null, 'não virou alerta');

    // Without the escape, -to would be read as a destination
    const [error] = await bot.reply('/notes #casa comprar -to xyzinexistente');
    assert.match(error, /O -to só vale com o -alert/);
    assert.equal((await notes()).length, 1);

    // -update too
    await bot.reply('/notes -update 1 #casa novo \\-to texto');
    assert.equal((await notes())[0].text, 'novo -to texto');
});

test('-rm com #tag: os números são as posições na lista da tag (não IDs); tag inteira e all pedem -yes', async () => {
    await bot.reply('/notes #stash primeira');
    await bot.reply('/notes #stash segunda');
    await bot.reply('/notes #stash terceira');
    await bot.reply('/notes #outra x');
    const texts = async () => (await notes()).map(n => n.text);

    // "-r 1 #stash" is the 1st of #stash, and it does not take the whole tag along (it used to)
    assert.match((await bot.reply('/notes -r 1 #stash'))[0], /1 anotação removida/);
    assert.deepEqual(await texts(), ['segunda', 'terceira', 'x']);
    // the number of the position is that of the tag's list, not the ID
    assert.match((await bot.reply('/notes -rm #stash 2'))[0], /1 anotação removida/);
    assert.deepEqual(await texts(), ['segunda', 'x']);
    // a position that does not exist: nothing is removed
    assert.match((await bot.reply('/notes -rm #stash 1 5'))[0], /Essa posição não existe na lista da tag: 5 \(#stash: 1\)/);
    assert.deepEqual(await texts(), ['segunda', 'x']);
    // two tags with positions is ambiguous
    assert.match((await bot.reply('/notes -rm #stash #outra 1'))[0], /use uma #tag só/);
    // without a #tag, the numbers are still IDs
    assert.match((await bot.reply('/notes -rm 99'))[0], /ID 99 não existe/);

    // a whole tag and all: only with -yes
    assert.match((await bot.reply('/notes -rm #stash'))[0], /⚠️ Isso remove 1 anotação \(#stash\)\. Para confirmar: \/notes -rm #stash -yes/);
    assert.match((await bot.reply('/notes -rm all'))[0], /⚠️ Isso remove 2 anotações \(todas\)\. Para confirmar: \/notes -rm all -yes/);
    assert.equal((await notes()).length, 2, 'nada saiu sem o -yes');
    assert.match((await bot.reply('/notes -rm #stash -yes'))[0], /1 anotação removida/);
    assert.match((await bot.reply('/notes -r all -y'))[0], /1 anotação removida/);
    assert.equal((await notes()).length, 0);
});

test('/notes #tag -rm 2: opção depois da tag não vira uma anotação "-rm 2"', async () => {
    await bot.reply('/notes #stash primeira');
    for (const typed of ['/notes #stash -rm 2', '/notes #stash -r 2', '/notes #stash -l', '/notes #stash -u 1 x']) {
        assert.match((await bot.reply(typed))[0], /As opções vão antes da tag, então não salvei nada/, typed);
    }
    assert.deepEqual((await notes()).map(n => n.text), ['primeira']);
    // the -alert after the text is still part of the note
    assert.match((await bot.reply('/notes #stash lembrar -alert +2h'))[0], /stash/);
    assert.equal((await notes()).length, 2);
});

test('reply com texto digitado: o texto vem primeiro e a mensagem respondida (texto e mídia) vai junto, na mesma anotação', async () => {
    const fs = require('fs');
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const media = { mimetype: 'image/png', data: png.toString('base64') };

    // replied text
    const quotedText = bot.createMessage({ de: bot.OWNER.jid, text: 'a promoção acaba hoje' });
    await bot.reply('/notes #mytag Lembrar de salvar isso aqui!', { quoted: quotedText });
    // replied photo with a caption: the text of the caption and the image
    const quotedPhoto = bot.createMessage({ de: bot.OWNER.jid, text: 'legenda da foto', media });
    const [saved] = await bot.reply('/notes #mytag Lembrar de salvar isso aqui!', { quoted: quotedPhoto });
    assert.match(saved, /^📝 \*#2\* · #mytag · 🖼️ · Lembrar de salvar isso aqui!/);
    // replied photo without a caption: only the typed text and the image
    await bot.reply('/notes #mytag só a foto', { quoted: bot.createMessage({ de: bot.OWNER.jid, text: '', media }) });
    // without typed text: still the replied text with ↩️ (as before)
    await bot.reply('/notes #mytag', { quoted: quotedText });

    const rows = await bot.dbAll('SELECT text, tag, media_path, media_mime FROM notes ORDER BY id');
    assert.deepEqual(rows.map(n => [n.text, n.tag, n.media_mime]), [
        ['Lembrar de salvar isso aqui!\n\n↩️ a promoção acaba hoje', 'mytag', null],
        ['Lembrar de salvar isso aqui!\n\n↩️ legenda da foto', 'mytag', 'image/png'],
        ['só a foto', 'mytag', 'image/png'],
        ['↩️ a promoção acaba hoje', 'mytag', null]
    ]);
    assert.deepEqual(fs.readFileSync(rows[1].media_path), png);
    await bot.reply('/notes -rm all -yes');
});

test('a reply to the notice of a note (📝 #id) changes that note; with nothing, shows it', async () => {
    await bot.restart();
    const [saved] = await bot.reply('/notes #casa comprar leite');
    const id = Number(saved.match(/#(\d+)/)[1]);
    const notice = bot.createMessage({ text: saved });
    const [changed] = await bot.reply('/notes comprar leite e pão', { quoted: notice });
    assert.match(changed, new RegExp(`✏️ \\*#${id}\\* · #casa`));
    assert.equal((await bot.dbGet('SELECT text FROM notes WHERE id = ?', [id])).text, 'comprar leite e pão');
    assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM notes')).n, 1, 'no new note');

    // a reply to the ✏️ notice too, and -u <text> the same
    await bot.reply('/notes -u comprar só pão', { quoted: bot.createMessage({ text: changed }) });
    assert.equal((await bot.dbGet('SELECT text FROM notes WHERE id = ?', [id])).text, 'comprar só pão');
    assert.match((await bot.reply('/notes', { quoted: notice })).join('\n'), /comprar só pão/);

    // a message of someone else that looks like it: a new note, as before
    const other = bot.createMessage({ text: saved, de: bot.OTHER.jid });
    await bot.reply('/notes #casa', { quoted: other });
    assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM notes')).n, 2);
});

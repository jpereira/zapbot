/*
 * /forward: forwards the replied message to contacts, groups and emails (and the forward.header setting).
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER, emails } = bot;
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano' };
const MARIA = { jid: '5521933333333@c.us', name: 'Maria' };
const HEADER = '🤖 Mensagem encaminhada pelo ZapBot!';
const ENV = {
    QRCODE_EMAIL_SMTP_HOST: 'smtp.exemplo.com', QRCODE_EMAIL_SMTP_USER: 'bot@exemplo.com',
    QRCODE_EMAIL_SMTP_FROM: 'ZapBot <bot@exemplo.com>', QRCODE_EMAIL_SMTP_TO: 'Eu <eu@exemplo.com>', QRCODE_EMAIL_SMTP_ANTIPHISHING: 'Frase42'
};

beforeEach(async () => {
    await bot.restart();
    bot.createContact(CICLANO.jid, CICLANO.name);
    bot.createContact(MARIA.jid, MARIA.name);
    Object.assign(process.env, ENV);
    await bot.setSetting('forward.delayMs', 0); // without the pause between messages
});

afterEach(() => { for (const k of Object.keys(ENV)) delete process.env[k]; });

const quoted = (extras = {}) => bot.createMessage({ text: 'Reunião às 10h', de: CICLANO.jid, ...extras });

// The status: the command's "wait" notice, which becomes the result when done
const status = (sendings) => sendings.find(e => /^(✉️ |⚠️ Encaminhada|❌ Não consegui encaminhar)/.test(e.text));

// What was sent to the chat
const para = (sendings, chatId) => sendings.filter(e => e.chatId === chatId);

test('encaminha o texto com o cabeçalho para vários destinatários e lista o status', async () => {
    const sendings = await bot.execute('/forward /Fulano/ @5521933333333 +5521922222222', { quoted: quoted(), chat: OWNER.jid,
        extras: { mentionedIds: [MARIA.jid] } });

    assert.equal(para(sendings, OTHER.jid)[0].content, `${HEADER}\n\nReunião às 10h`);
    assert.equal(para(sendings, MARIA.jid)[0].content, `${HEADER}\n\nReunião às 10h`);
    assert.equal(para(sendings, CICLANO.jid)[0].content, `${HEADER}\n\nReunião às 10h`);
    assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano\n👤 Maria\n👤 Ciclano');
    assert.equal(status(sendings).editada, true, 'o aviso "aguarde" foi editado, não é outra mensagem');
});

test('o setting forward.header=false manda só a mensagem', async () => {
    await bot.setSetting('forward.header', false);
    const sendings = await bot.execute('/forward /Fulano/', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');
    assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano', 'sem o cabeçalho, mas o status (com a lista) continua');
});

test('só envia se todos os destinatários forem encontrados', async () => {
    const sendings = await bot.execute('/forward /Fulano/ /Naoexiste/', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid).length, 0, 'o Fulano não recebeu nada');
    assert.equal(sendings.length, 1);
    assert.match(sendings[0].text, /Naoexiste/);
});

test('-to por e-mail (vários, antes e depois dos contatos), com o cabeçalho; o status lista cada um', async () => {
    const sendings = await bot.execute('/forward -to fulano@gmail.com /Fulano/ /Maria/ -to root@brasnet.org', { quoted: quoted() });

    assert.equal(para(sendings, OTHER.jid).length, 1);
    assert.equal(para(sendings, MARIA.jid).length, 1);
    assert.deepEqual(emails.map(e => e.to), ['fulano@gmail.com', 'root@brasnet.org']);
    assert.match(emails[0].subject, /Mensagem encaminhada/);
    assert.match(emails[0].text, new RegExp(`^${HEADER}\\n\\nReunião às 10h`));
    assert.equal(status(sendings).text,
        '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano\n👤 Maria\n📧 fulano@gmail.com\n📧 root@brasnet.org');
});

test('mídia: foto vai com o cabeçalho e o texto na legenda; áudio, o texto antes; e-mail, em anexo', async () => {
    const photo = quoted({ text: 'olha isso', type: 'image', media: { mimetype: 'image/jpeg', data: 'QUJD', filename: 'a.jpg' } });
    let sendings = await bot.execute('/forward /Fulano/ -to a@b.com', { quoted: photo });
    const f = para(sendings, OTHER.jid)[0];
    assert.equal(f.content.data, 'QUJD');
    assert.equal(f.options.caption, `${HEADER}\n\nolha isso`);
    assert.equal(emails[0].attachments[0].filename, 'a.jpg');
    assert.equal(emails[0].attachments[0].content.toString(), 'ABC');

    bot.client.sent.length = 0;
    const ptt = quoted({ text: '', type: 'ptt', media: { mimetype: 'audio/ogg; codecs=opus', data: 'QUJD' } });
    sendings = await bot.execute('/forward /Fulano/', { quoted: ptt });
    const someone = para(sendings, OTHER.jid);
    assert.equal(someone[0].content, HEADER);
    assert.equal(someone[1].content.data, 'QUJD');
    assert.equal(someone[1].options.sendAudioAsVoice, true);

    // Without a header and without text, the audio goes alone
    await bot.setSetting('forward.header', false);
    sendings = await bot.execute('/forward /Fulano/', { quoted: ptt });
    assert.equal(para(sendings, OTHER.jid).length, 1);
});

test('localização vira texto com o link do mapa', async () => {
    const local = quoted({ text: '', type: 'location', extras: { location: { latitude: -22.9, longitude: -43.2, description: 'Cristo' } } });
    const sendings = await bot.execute('/forward /Fulano/', { quoted: local });
    assert.equal(para(sendings, OTHER.jid)[0].content, `${HEADER}\n\nCristo\nhttps://maps.google.com/?q=-22.9,-43.2`);
});

test('sem a mensagem respondida, sem destinatários e sem nada para encaminhar', async () => {
    assert.deepEqual(await bot.reply('/forward /Fulano/'), ['Responda a mensagem que você quer encaminhar, ou diga a posição dela (ex.: /forward -1 /Fulano/).\n💡 _/forward -h para ajuda_']);
    // The usage of the definition (the -add|-a|... pipes made the old regex an alternation that matched anything)
    const usage = bot.src('commands/localize').locate(bot.src('commands/commands').commands.find(c => c.cmd === '/forward')).usage;
    const [first, second] = usage.split(/\s{2}ou\s{2}/);
    const [reply] = await bot.reply('/forward', { quoted: quoted() });
    assert.ok(reply.startsWith(`*Uso*\n\`${first}\`\n`), reply);
    assert.ok(reply.includes(`\`${second}\`\n💡`), reply);
    assert.deepEqual(await bot.reply('/forward /Fulano/', { quoted: quoted({ text: '' }) }), ['❌ Essa mensagem não tem nada que eu possa encaminhar.']);
});

test('uma falha no envio não segura os outros: o status mostra ✅ e ❌', async () => {
    const original = bot.client.sendMessage;
    bot.client.sendMessage = async (chatId, ...rest) => {
        if (chatId === MARIA.jid) throw new Error('chat bloqueado');
        return original.call(bot.client, chatId, ...rest);
    };
    try {
        const sendings = await bot.execute('/forward /Fulano/ /Maria/', { quoted: quoted(), expectedError: true });
        assert.equal(status(sendings).text, '⚠️ Encaminhada para 1 de 2\n\n👤 Fulano\n👤 Maria · ❌ chat bloqueado');
    } finally {
        bot.client.sendMessage = original;
    }
});

test('um destinatário só: uma linha; todos falhando: o título de erro', async () => {
    let sendings = await bot.execute('/forward /Fulano/', { quoted: quoted() });
    assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano');

    const original = bot.client.sendMessage;
    bot.client.sendMessage = async (chatId, ...rest) => {
        if (chatId === OTHER.jid) throw new Error('chat bloqueado');
        return original.call(bot.client, chatId, ...rest);
    };
    try {
        sendings = await bot.execute('/forward /Fulano/', { quoted: quoted(), expectedError: true });
        assert.equal(status(sendings).text, '❌ Não consegui encaminhar a mensagem\n\n👤 Fulano · ❌ chat bloqueado');
    } finally {
        bot.client.sendMessage = original;
    }
});

test('avisa na hora para quem vai e, depois de enviar, edita o aviso com o status', async () => {
    const original = bot.client.sendMessage;
    let noticeBefore = null;
    bot.client.sendMessage = async (chatId, ...rest) => {
        if (chatId === OTHER.jid) noticeBefore = bot.client.sent.at(-1).content;
        return original.call(bot.client, chatId, ...rest);
    };
    try {
        const sendings = await bot.execute('/forward /Fulano/ -to a@b.com', { quoted: quoted() });
        assert.equal(noticeBefore, '⏳ Encaminhando mensagem, aguarde.');
        assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano\n📧 a@b.com');
        assert.equal(sendings.filter(e => /Encaminhando|encaminhada com sucesso/.test(e.text)).length, 1, 'uma mensagem só, editada');
    } finally {
        bot.client.sendMessage = original;
    }
});

test('-nohdr tira só o cabeçalho (o status fica); -q tira os dois; -s força os dois mesmo com os settings desligados', async () => {
    // -q: no header and no status
    let sendings = await bot.execute('/forward -q /Fulano/', { quoted: quoted() });
    assert.equal(sendings.length, 1);
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');

    // -nohdr (in any position): without the header, with the status and the list
    sendings = await bot.execute('/forward -nohdr /Fulano/', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');
    assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano');
    sendings = await bot.execute('/forward /Fulano/ -nohdr', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');

    // And by email too
    emails.length = 0;
    await bot.execute('/forward -nohdr -q -to a@b.com', { quoted: quoted() });
    assert.doesNotMatch(emails[0].text ?? '', /encaminhada pelo ZapBot/);

    // -s: the header and the status, even with both settings off
    await bot.setSetting('forward.header', false);
    await bot.setSetting('forward.status', false);
    sendings = await bot.execute('/forward /Fulano/', { quoted: quoted() });
    assert.equal(sendings.length, 1, 'settings desligados: só a mensagem, sem status');
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');
    sendings = await bot.execute('/forward -s /Fulano/', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, `${HEADER}\n\nReunião às 10h`);
    assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano');
    sendings = await bot.execute('/forward -status /Fulano/', { quoted: quoted() });
    assert.ok(sendings.some(e => /encaminhada com sucesso/.test(e.text)));
});

test('forward.status=false: sem o aviso e sem a lista; as falhas continuam aparecendo', async () => {
    await bot.setSetting('forward.status', false);
    const sendings = await bot.execute('/forward /Fulano/', { quoted: quoted() });
    assert.equal(sendings.length, 1);
    assert.equal(sendings[0].content, `${HEADER}\n\nReunião às 10h`, 'o cabeçalho segue o forward.header');
});

test('texto depois dos destinatários: vai no começo, a mensagem respondida embaixo, depois do cabeçalho', async () => {
    const sendings = await bot.execute('/forward /Fulano/ /Maria/ Essa mensagem vai para todos!', { quoted: quoted() });
    const expected = `${HEADER}\n\nEssa mensagem vai para todos!\n\nReunião às 10h`;
    assert.equal(para(sendings, OTHER.jid)[0].content, expected);
    assert.equal(para(sendings, MARIA.jid)[0].content, expected);

    // With -q: no header and no status
    const quiet = await bot.execute('/forward -q /Fulano/ Essa mensagem vai para todos!', { quoted: quoted() });
    assert.equal(quiet.length, 1);
    assert.equal(para(quiet, OTHER.jid)[0].content, 'Essa mensagem vai para todos!\n\nReunião às 10h');

    // Without a reply: only the typed text (without asking for the reply)
    const alone = await bot.execute('/forward /Fulano/ Bom dia, pessoal!');
    assert.equal(para(alone, OTHER.jid)[0].content, `${HEADER}\n\nBom dia, pessoal!`);
    assert.ok(alone.some(e => /encaminhada com sucesso/.test(e.text)));

    // Loose words only, with no explicit recipient, remain a name (as always)
    const withoutExplicit = await bot.execute('/forward Fulano', { quoted: quoted() });
    assert.equal(para(withoutExplicit, OTHER.jid).length, 1);
});

test('o exemplo dos docs: lista + alias -q; "/nopt" respondendo manda a mensagem, e "/nopt Olha isso!" põe o texto antes', async () => {
    // 1. a list; 2. the quiet alias
    await bot.execute('/forward -add #nopt /Fulano/ /Maria/');
    assert.match((await bot.execute('/alias -q nopt /forward -q #nopt')).at(-1).text ?? '', /nopt/);

    // 3. replying to a message: no header and no status (the alias is silent and -q removes both)
    let sendings = await bot.execute('/nopt', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Reunião às 10h');
    assert.equal(para(sendings, MARIA.jid)[0].content, 'Reunião às 10h');
    assert.equal(sendings.length, 2, 'só as duas mensagens encaminhadas, nada mais');

    // with an extra message: the text before, a blank line and the replied message
    sendings = await bot.execute('/nopt Olha isso!', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid)[0].content, 'Olha isso!\n\nReunião às 10h');
    assert.equal(para(sendings, MARIA.jid)[0].content, 'Olha isso!\n\nReunião às 10h');
    assert.equal(sendings.length, 2);
});

test('-quiet|-q: envia sem aviso e sem status; só as falhas aparecem', async () => {
    let sendings = await bot.execute('/forward -q /Fulano/ -to a@b.com', { quoted: quoted() });
    assert.equal(para(sendings, OTHER.jid).length, 1, 'enviou');
    assert.equal(emails.length, 1);
    assert.equal(sendings.length, 1, 'só a mensagem encaminhada: sem o aviso e sem o status');
    assert.equal(sendings[0].content, 'Reunião às 10h', 'o -q tira também o cabeçalho');

    // -quiet works in any position and the long name too
    sendings = await bot.execute('/forward /Fulano/ -quiet', { quoted: quoted() });
    assert.equal(sendings.length, 1);

    // Recipient that does not exist: the error shows up and nothing is sent
    sendings = await bot.execute('/forward -q /Naoexiste/', { quoted: quoted() });
    assert.equal(sendings.length, 1);
    assert.match(sendings[0].text, /Naoexiste/);

    // Send failure: the bot warns
    const original = bot.client.sendMessage;
    bot.client.sendMessage = async (chatId, ...rest) => {
        if (chatId === OTHER.jid) throw new Error('chat bloqueado');
        return original.call(bot.client, chatId, ...rest);
    };
    try {
        sendings = await bot.execute('/forward -q /Fulano/', { quoted: quoted(), expectedError: true });
        assert.equal(sendings.length, 1);
        assert.equal(sendings[0].text, '❌ Não consegui encaminhar a mensagem\n\n👤 Fulano · ❌ chat bloqueado');
    } finally {
        bot.client.sendMessage = original;
    }
});

test('só o dono e os admins usam (não é delegável); para o grupo também vale', async () => {
    assert.deepEqual(await bot.reply('/forward /Fulano/', { de: OTHER.jid, quoted: quoted() }), []);
    bot.createGroup(GROUP, 'Família', [OWNER.jid, OTHER.jid]);
    const sendings = await bot.execute('/forward /Família/', { quoted: quoted(), chat: OWNER.jid });
    assert.equal(para(sendings, GROUP)[0].content, `${HEADER}\n\nReunião às 10h`);
});

describe('várias mensagens: /forward -N', () => {
    let history;
    let group;

    beforeEach(() => {
        // m1 (the oldest) ... m6 (right above the command)
        history = [1, 2, 3, 4, 5, 6].map(n => bot.createMessage({ text: `m${n}`, de: CICLANO.jid, id: `H${n}` }));
        group = bot.createGroup(GROUP, 'Família', [OWNER.jid, OTHER.jid, CICLANO.jid]);
        group.fetchMessages = async ({ limit }) => history.slice(-limit);
    });

    const someone = (sendings) => para(sendings, OTHER.jid).map(e => e.content);

    test('-1: a mensagem logo acima, com o cabeçalho na própria mensagem', async () => {
        const sendings = await bot.execute('/forward -1 /Fulano/');
        assert.deepEqual(someone(sendings), [`${HEADER}\n\nm6`]);
        assert.equal(status(sendings).text, '✉️ Mensagem encaminhada com sucesso!\n\n👤 Fulano');
    });

    test('-1 -4 -6 e -1,-4,-6: as posições, da mais antiga para a mais nova, com o cabeçalho uma vez antes', async () => {
        for (const line of ['/forward -1 -4 -6 /Fulano/', '/forward -1,-4,-6 /Fulano/', '/forward -6 -1 -4 /Fulano/', '/forward -1, -4 , -6 /Fulano/']) {
            const sendings = await bot.execute(line);
            assert.deepEqual(someone(sendings), [HEADER, 'm1', 'm3', 'm6'], line);
            assert.equal(status(sendings).text, '✉️ 3 mensagens encaminhadas com sucesso!\n\n👤 Fulano', line);
        }
    });

    test('-3..-1 (e -1..-3): a faixa; misturada com posições soltas', async () => {
        assert.deepEqual(someone(await bot.execute('/forward -3..-1 /Fulano/')), [HEADER, 'm4', 'm5', 'm6']);
        assert.deepEqual(someone(await bot.execute('/forward -1..-3 /Fulano/')), [HEADER, 'm4', 'm5', 'm6']);
        assert.deepEqual(someone(await bot.execute('/forward -6 -2..-1 /Fulano/')), [HEADER, 'm1', 'm5', 'm6']);
    });

    test('vários destinatários e o status com a contagem; sem cabeçalho (forward.header=false)', async () => {
        await bot.setSetting('forward.header', false);
        const sendings = await bot.execute('/forward -2 -1 /Fulano/ /Maria/');
        assert.deepEqual(someone(sendings), ['m5', 'm6']);
        assert.deepEqual(para(sendings, MARIA.jid).map(e => e.content), ['m5', 'm6']);
        assert.equal(status(sendings).text, '✉️ 2 mensagens encaminhadas com sucesso!\n\n👤 Fulano\n👤 Maria');
    });

    test('o aviso diz quantas mensagens vão; o -q tira o aviso e o status', async () => {
        const original = bot.client.sendMessage;
        let notice = null;
        bot.client.sendMessage = async (chatId, ...rest) => {
            if (chatId === OTHER.jid) notice = notice ?? bot.client.sent.at(-1).content;
            return original.call(bot.client, chatId, ...rest);
        };
        try {
            await bot.execute('/forward -2 -1 /Fulano/');
            assert.equal(notice, '⏳ Encaminhando 2 mensagens, aguarde.');
        } finally {
            bot.client.sendMessage = original;
        }
        const sendings = await bot.execute('/forward -q -1,-2 /Fulano/');
        assert.deepEqual(sendings.map(e => e.chatId), [OTHER.jid, OTHER.jid], '2 mensagens, sem cabeçalho e sem status');
    });

    test('não contam: as mensagens do próprio bot e os avisos do WhatsApp', async () => {
        const doBot = await bot.client.sendMessage(GROUP, '✉️ Mensagem encaminhada com sucesso!');
        history.push({ id: doBot.id, type: 'chat', body: '✉️ Mensagem encaminhada com sucesso!' });
        history.push({ id: { _serialized: 'SIS1' }, type: 'gp2', body: '' });
        const sendings = await bot.execute('/forward -1 -2 /Fulano/');
        assert.deepEqual(someone(sendings), [HEADER, 'm5', 'm6']);
    });

    test('o comando em si (no fim do histórico) não conta', async () => {
        let command = null;
        group.fetchMessages = async () => [...history, command];
        const msg = bot.createMessage({ text: '/forward -1 /Fulano/' });
        command = msg;
        const sendings = await bot.deliver(msg);
        assert.deepEqual(someone(sendings), [`${HEADER}\n\nm6`]);
    });

    test('mídia e e-mail: um e-mail só, com o cabeçalho, os textos em sequência e os anexos', async () => {
        history[5] = bot.createMessage({ text: 'olha', type: 'image', de: CICLANO.jid, id: 'H6', media: { mimetype: 'image/png', data: 'QUJD', filename: 'f.png' } });
        const sendings = await bot.execute('/forward -1 -2 -to a@b.com /Fulano/');
        assert.equal(emails.length, 1);
        assert.match(emails[0].text, new RegExp(`^${HEADER}\\n\\nm5\\n\\nolha\\n\\n`));
        assert.equal(emails[0].attachments.length, 1);
        assert.equal(emails[0].attachments[0].filename, 'f.png');
        const f = para(sendings, OTHER.jid);
        assert.equal(f[2].options.caption, 'olha');
        assert.match(status(sendings).text, /^✉️ 2 mensagens encaminhadas com sucesso!\n\n/);
    });

    test('erros: resposta e números juntos, posição 0, mais do que o limite, histórico curto, sem ler o chat', async () => {
        assert.deepEqual(await bot.reply('/forward -1 /Fulano/', { quoted: quoted() }), ['❌ Use a resposta ou os números (-1, -3..-1), não os dois.']);
        assert.deepEqual(await bot.reply('/forward -0 /Fulano/'), ['❌ As posições começam em -1 (a mensagem logo acima).']);
        assert.deepEqual(await bot.reply('/forward -9 /Fulano/'), ['❌ Só encontrei 6 mensagens acima, e você pediu a -9.']);

        await bot.setSetting('forward.max', 2);
        assert.deepEqual(await bot.reply('/forward -1 -2 -3 /Fulano/'), ['❌ Encaminho até 2 mensagens por vez (você pediu 3). O limite é o setting forward.max.']);
        assert.deepEqual(await bot.reply('/forward -3..-1 /Fulano/'), ['❌ Encaminho até 2 mensagens por vez (você pediu 3). O limite é o setting forward.max.']);

        group.fetchMessages = async () => { throw new Error('sem acesso'); };
        const [r] = await bot.execute('/forward -1 /Fulano/', { expectedError: true });
        assert.equal(r.text, '❌ Não consegui ler as mensagens acima: sem acesso');
        assert.equal(emails.length, 0);
    });

    test('mensagem sem nada para encaminhar no meio: avisa qual posição e não envia nada', async () => {
        history[4] = bot.createMessage({ text: '', de: CICLANO.jid, id: 'H5' });
        const sendings = await bot.execute('/forward -1 -2 /Fulano/');
        assert.equal(someone(sendings).length, 0);
        assert.equal(sendings.at(-1).text, '❌ Mensagem -2: ❌ Essa mensagem não tem nada que eu possa encaminhar.');
    });
});

test('lerPosicoes: -1, listas, vírgulas, faixas, e o resto do texto', () => {
    const { readPositions } = bot.src('commands/forward');
    assert.deepEqual(readPositions('-1 /Fulano/'), { positions: [1], rest: '/Fulano/' });
    assert.deepEqual(readPositions('-6 -1,-4 /Fulano/'), { positions: [1, 4, 6], rest: '/Fulano/' });
    assert.deepEqual(readPositions('-3..-1'), { positions: [1, 2, 3], rest: '' });
    assert.deepEqual(readPositions('-1 -1 Fulano'), { positions: [1], rest: 'Fulano' });
    assert.deepEqual(readPositions('/Fulano/ -1'), { positions: [], rest: '/Fulano/ -1' });
    assert.deepEqual(readPositions('-to a@b.com'), { positions: [], rest: '-to a@b.com' });
});

test('-dry|-d: só valida os destinatários, sem enviar e sem precisar de resposta', async () => {
    let sendings = await bot.execute('/forward -dry /Fulano/ -to a@b.com');
    assert.equal(sendings.length, 1, 'só a resposta da simulação');
    assert.match(sendings[0].text, /Simulação.*nada foi enviado/s);
    assert.match(sendings[0].text, /Os 2 destinatários foram encontrados/);
    assert.equal(emails.length, 0);

    // With a reply, it does not send either; -d works in any position
    sendings = await bot.execute('/forward /Fulano/ -d', { quoted: quoted() });
    assert.equal(sendings.length, 1);
    assert.equal(para(sendings, OTHER.jid).length, 0);

    // Recipient that does not exist: the usual error
    sendings = await bot.execute('/forward -d /Naoexiste/');
    assert.equal(sendings.length, 1);
    assert.match(sendings[0].text, /Naoexiste/);
    assert.doesNotMatch(sendings[0].text, /Simulação/);
});

describe('listas de destinatários (#lista)', () => {
    const list = (sendings) => sendings.map(e => e.text).join('\n');

    test('-add com um nome por linha e o WORD JOINER (U+2060) que o WhatsApp coloca depois da "/"', async () => {
        // The exact bytes WhatsApp sent in production: "/" + U+2060 + the name
        const r = list(await bot.execute('/forward -a #amigos\n/⁠Fulano/\n/⁠Ciclano/'));
        assert.match(r, /Lista #amigos criada com 2 destinatários/);
        assert.doesNotMatch(r, /Nenhum contato/);
    });

    test('-add cria a lista, -l mostra e acrescentar não repete ninguém', async () => {
        let r = list(await bot.execute('/forward -add #amigos /Fulano/ +5521922222222'));
        assert.match(r, /Lista #amigos criada com 2 destinatários/);

        r = list(await bot.execute('/forward -add #amigos /Fulano/ -to a@b.com'));
        assert.match(r, /Lista #amigos atualizada: \+1 \(agora 3\)/);
        assert.match(list(await bot.execute('/forward -a #amigos /Fulano/')), /Ninguém novo/);

        assert.match(list(await bot.execute('/forward -l')), /• #amigos \(3\)/);
        const r2 = list(await bot.execute('/forward -l #ami'));
        assert.match(r2, /#amigos\* · 3\/30/);
        assert.match(r2, /Pessoas \(2\)\*\n1\. Fulano\n2\. Ciclano\n\n.*E-mails \(1\)\*\n3\. a@b\.com/s);
        assert.match(r2, /💡 _\/forward #amigos → envia_\n_\/forward -rm #amigos 2 → tira o nº 2_\n_\/forward -a #amigos <destinatários> → acrescenta_$/);
        assert.match(list(await bot.execute('/forward -l #xyz')), /A lista #xyz não existe/);
    });

    test('/forward #lista envia para todos, mistura com avulsos e sem repetir', async () => {
        await bot.execute('/forward -add #amigos /Fulano/ -to a@b.com');

        let sendings = await bot.execute('/forward #amigos', { quoted: quoted() });
        assert.equal(para(sendings, OTHER.jid).length, 1);
        assert.equal(emails.length, 1);

        sendings = await bot.execute('/forward #amigos /Fulano/ +5521922222222', { quoted: quoted() });
        assert.equal(para(sendings, OTHER.jid).length, 1, 'Fulano só uma vez');
        assert.equal(para(sendings, CICLANO.jid).length, 1);

        sendings = await bot.execute('/forward #naoexiste', { quoted: quoted() });
        assert.equal(sendings.length, 1);
        assert.match(sendings[0].text, /A lista #naoexiste não existe/);
        assert.equal(await bot.execute('/forward #ami', { quoted: quoted() }).then(e => para(e, OTHER.jid).length), 0, 'parcial não envia');
    });

    test('quem da lista é o chat do comando fica de fora (avulso digitado vale)', async () => {
        await bot.execute('/forward -add #amigos /Fulano/ /Ciclano/');

        // The bot also replies (notice and status) in the command chat: only the forwarded message counts
        const forwarded = (sendings, chatId) => para(sendings, chatId).filter(e => String(e.content).includes('Reunião às 10h'));

        let sendings = await bot.execute('/forward #amigos', { quoted: quoted(), chat: OTHER.jid });
        assert.equal(forwarded(sendings, OTHER.jid).length, 0, 'não manda de volta para a conversa de origem');
        assert.equal(forwarded(sendings, CICLANO.jid).length, 1);

        sendings = await bot.execute('/forward #amigos /Fulano/', { quoted: quoted(), chat: OTHER.jid });
        assert.equal(forwarded(sendings, OTHER.jid).length, 1, 'digitado de propósito, vai');

        assert.match(list(await bot.execute('/forward -d #amigos', { chat: OTHER.jid })), /Ficou de fora, por ser este chat: 👤 Fulano/);

        await bot.execute('/forward -add #so /Fulano/');
        sendings = await bot.execute('/forward #so', { quoted: quoted(), chat: OTHER.jid });
        assert.equal(sendings.length, 1);
        assert.match(sendings[0].text, /Ninguém para encaminhar: 👤 Fulano é este mesmo chat/);
    });

    test('o chat do comando como @lid também fica de fora de uma lista que guarda o número', async () => {
        const LID = '163200000000001@lid';
        bot.client.lids.set(LID, OTHER.jid);
        await bot.execute('/forward -add #amigos /Fulano/ /Ciclano/');
        const sendings = await bot.execute('/forward #amigos', { quoted: quoted(), chat: LID });
        const forwarded = (chatId) => para(sendings, chatId).filter(e => String(e.content).includes('Reunião às 10h'));
        assert.equal(forwarded(LID).length + forwarded(OTHER.jid).length, 0, 'not back to the chat it came from');
        assert.equal(forwarded(CICLANO.jid).length, 1);
    });

    test('-dry com lista mostra os membros sem enviar', async () => {
        await bot.execute('/forward -add #amigos /Fulano/ -to a@b.com');
        const sendings = await bot.execute('/forward -dry #amigos');
        assert.equal(sendings.length, 1);
        assert.match(sendings[0].text, /Os 2 destinatários foram encontrados/);
        assert.equal(emails.length, 0);
    });

    test('-rm: tira membro, apaga a lista e é tudo ou nada', async () => {
        await bot.execute('/forward -add #amigos /Fulano/ -to a@b.com');

        assert.match(list(await bot.execute('/forward -rm #amigos /Naoexiste/')), /Não estão em #amigos: Naoexiste/);
        assert.match(list(await bot.execute('/forward -l #amigos')), /· 2\/30/, 'nada foi removido');

        assert.match(list(await bot.execute('/forward -rm #amigos 9')), /Não estão em #amigos: 9/);
        assert.match(list(await bot.execute('/forward -rm #amigos 2')), /Removido de #amigos: .*a@b\.com/);
        const last = list(await bot.execute('/forward -rm #amigos 1'));
        assert.match(last, /A lista ficou vazia, então #amigos também foi removida/);
        assert.match(list(await bot.execute('/forward -l')), /Nenhuma lista ainda/);

        await bot.execute('/forward -add #a /Fulano/');
        await bot.execute('/forward -add #b /Fulano/');
        assert.match(list(await bot.execute('/forward -rm #a #zzz')), /Listas não encontradas: #zzz/);
        assert.match(list(await bot.execute('/forward -rm #a')), /Lista #a removida/);
        assert.match(list(await bot.execute('/forward -rm all')), /Lista #b removida/);
    });

    test('-move renomeia e junta; -desc grava, mostra e apaga', async () => {
        await bot.execute('/forward -add #a /Fulano/');
        await bot.execute('/forward -add #b -to a@b.com');

        assert.match(list(await bot.execute('/forward -m #a #c')), /#a renomeada para #c/);
        assert.match(list(await bot.execute('/forward -m #c #b')), /#c juntada em #b \(2 destinatários\)/);
        assert.match(list(await bot.execute('/forward -m #c #b')), /A lista #c não existe/);

        assert.match(list(await bot.execute('/forward -desc #b A turma')), /Descrição de #b salva/);
        assert.match(list(await bot.execute('/forward -desc #b')), /#b\*: A turma/);
        assert.match(list(await bot.execute('/forward -l')), /• #b \(2\) — A turma/);
        assert.match(list(await bot.execute('/forward -desc #b -rm')), /Descrição de #b removida/);
    });

    test('-copy: nome novo é uma cópia fiel; nome que já existe recebe os membros sem repetir; a origem continua', async () => {
        await bot.execute('/forward -add #a /Fulano/ -to a@b.com');
        await bot.execute('/forward -desc #a A turma');
        await bot.execute('/forward -add #b /Fulano/ /Maria/');
        await bot.execute('/forward -desc #b Os de casa');

        assert.match(list(await bot.execute('/forward -copy #a #c')), /#a copiada para #c \(2 destinatários\)\. A #a continua/);
        const copied = list(await bot.execute('/forward -l #c'));
        assert.match(copied, /#c\* · 2\/30/);
        assert.match(copied, /Fulano[\s\S]*a@b\.com/);
        assert.match(list(await bot.execute('/forward -desc #c')), /#c\*: A turma/, 'the description comes along');

        assert.match(list(await bot.execute('/forward -c #a #b')), /#a copiada para dentro da #b: \+1 \(agora 3\)\. A #a continua/);
        assert.match(list(await bot.execute('/forward -desc #b')), /#b\*: Os de casa/, 'the existing description stays');
        assert.match(list(await bot.execute('/forward -l')), /• #a \(2\) — A turma[\s\S]*• #b \(3\)/);

        assert.match(list(await bot.execute('/forward -c #a')), /`\/forward -c #lista #nova/);
        assert.match(list(await bot.execute('/forward -c #a #a')), /Os dois nomes são iguais/);
        assert.match(list(await bot.execute('/forward -c #zz #b')), /A lista #zz não existe/);
    });

    test('nome inválido e o limite forward.maxRecipients', async () => {
        assert.match(list(await bot.execute('/forward -a #a.b /Fulano/')), /Nome de lista inválido: #a\.b/);

        await bot.setSetting('forward.maxRecipients', 1);
        assert.match(list(await bot.execute('/forward -a #amigos /Fulano/ -to a@b.com')), /acima do limite de 1/);
        assert.match(list(await bot.execute('/forward -l')), /Nenhuma lista/);
        const sendings = await bot.execute('/forward /Fulano/ -to a@b.com', { quoted: quoted() });
        assert.match(sendings[0].text, /São 2 destinatários, acima do limite de 1/);
    });
});

/*
 * /bot -test: each item comes out with ✅ or ❌ (➖ = not configured), without taking the others down.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const dns = require('dns').promises;

beforeEach(async () => { await bot.restart(); });

function simulateNetwork(t, { speedFailure: failureInSpeed = false } = {}) {
    t.mock.method(dns, 'lookup', async () => ({ address: '157.240.0.1', family: 4 }));
    t.mock.method(axios, 'get', async (url) => {
        if (new URL(url).hostname === 'speed.cloudflare.com') {
            if (failureInSpeed) throw new Error('timeout');
            return { data: Buffer.alloc(0) };
        }
        return { status: 200 };
    });
    t.mock.method(axios, 'post', async () => ({ status: 200 }));
}

const line = (text, name) => text.split('\n').find(l => l.includes(`*${name}*`));

test('/bot -test: cache, disco, banco, internet e velocidade ✅; SMTP não configurado ➖', async t => {
    simulateNetwork(t);
    const replies = await bot.reply('/bot -test');
    const text = replies.at(-1);

    // the "Testando..." is edited with the result, without sending another message
    assert.equal(replies.length, 1);
    assert.doesNotMatch(text, /Testando/);
    assert.match(text, /^🧪 \*TESTE DO BOT\*/);
    for (const name of ['Cache', 'Disco', 'Banco SQLite', 'DNS', 'Internet', 'Velocidade']) {
        assert.match(line(text, name), /^✅/, name);
    }
    assert.match(line(text, 'Velocidade'), /↓ .* Mbps · ↑ .* Mbps/);
    assert.match(line(text, 'E-mail (SMTP)'), /^➖.*não configurado/);
    assert.match(line(text, 'E-mail (IMAP)'), /^➖.*QRCODE_EMAIL_IMAP_HOST/);
    assert.match(text, /\n(❌ \d+ de \d+ com falha|✅ \d+ de \d+ ok)$/);
});

test('/bot -test: o que falha vira ❌ com o motivo e entra na contagem', async t => {
    simulateNetwork(t, { speedFailure: true });
    const text = (await bot.reply('/bot -test')).at(-1);

    assert.match(line(text, 'Velocidade'), /^❌.*timeout/);
    assert.match(line(text, 'Cache'), /^✅/);
    assert.match(text, /❌ \d+ de \d+ com falha$/);
});

test('/bot -test não combina com as outras opções', async () => {
    assert.match((await bot.reply('/bot -t -info'))[0], /não combina/);
    assert.match((await bot.reply('/bot -info -t'))[0], /não combina/);
    assert.match((await bot.reply('/bot -t -on'))[0], /O -test não combina/);
});

test('/bot -flush-email: sem IMAP configurado avisa; não combina com as outras opções', async () => {
    delete process.env.QRCODE_EMAIL_IMAP_HOST;
    assert.match((await bot.reply('/bot -fe'))[0], /❌ Não consegui.*QRCODE_EMAIL_IMAP_HOST/);
    assert.match((await bot.reply('/bot -fe -t'))[0], /não combina/);
    assert.match((await bot.reply('/bot -fe talvez'))[0], /O -flush-email não combina/);
    // the old "true" value is gone: it is a stray word now; -yes (-y) is what deletes (without IMAP, the same notice)
    assert.match((await bot.reply('/bot -fe true'))[0], /O -flush-email não combina/);
    assert.match((await bot.reply('/bot -fe -yes'))[0], /❌ Não consegui.*QRCODE_EMAIL_IMAP_HOST/);
    assert.match((await bot.reply('/bot -fe -y'))[0], /❌ Não consegui.*QRCODE_EMAIL_IMAP_HOST/);
});

test('imap: acha Sent e Trash pelo atributo ou pelo nome', () => {
    const { findFolders } = require('../src/imap');
    assert.deepEqual(findFolders([
        '* LIST (\\HasNoChildren) "/" "INBOX"',
        '* LIST (\\HasNoChildren \\Sent) "/" "Enviadas"',
        '* LIST (\\HasNoChildren \\Trash) "/" "[Gmail]/Lixo"'
    ]), { sent: 'Enviadas', trash: '[Gmail]/Lixo' });
    assert.deepEqual(findFolders(['* LIST () "." Sent', '* LIST () "." "Deleted Items"']),
        { sent: 'Sent', trash: 'Deleted Items' });
});

test('/bot -passwd e -login: de fora vira admin com a senha, só o hash fica e o dono é avisado', async () => {
    const OTHER = { jid: '5521911111111@c.us', user: '5521911111111' };
    const private = { chat: OTHER.jid, de: OTHER.jid };

    assert.match((await bot.reply('/bot -login segredo123', private))[0], /Login desativado/);
    assert.match((await bot.reply('/bot -passwd curta'))[0], /pelo menos 8/);
    assert.match((await bot.reply('/bot -passwd segredo123'))[0], /Senha gravada/);
    assert.match(bot.getSetting('bot.login'), /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
    assert.ok(!bot.getSetting('bot.login').includes('segredo123'));

    assert.match((await bot.reply('/bot -login errada123', private))[0], /Senha incorreta/);
    assert.deepEqual(bot.getSetting('bot.admins'), []);
    assert.match((await bot.reply('/bot -login segredo123', { chat: '120363@g.us', de: OTHER.jid }))[0], /só no privado/);

    const replies = await bot.reply('/bot -login segredo123', private);
    assert.ok(replies.some(r => /agora é admin/.test(r)));
    assert.ok(replies.some(r => /Novo admin por senha/.test(r)), 'o dono é avisado no WhatsApp');
    assert.deepEqual(bot.getSetting('bot.admins'), [OTHER.user]);
    assert.match((await bot.reply('/bot -login segredo123', private))[0], /já é admin/);

    assert.match((await bot.reply('/bot -passwd off'))[0], /Login desligado/);
    assert.equal(bot.getSetting('bot.login'), '');
});

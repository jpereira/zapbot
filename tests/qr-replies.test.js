/*
 * Replies to the QR Code emails: "stop" pauses them, "continue" brings them back (src/qrReplies.js).
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { emails } = bot;
const replies = bot.src('qrReplies');
const imap = bot.src('imap');
bot.src('connection');

const ENV = {
    QRCODE_EMAIL_SMTP_HOST: 'smtp.teste',
    QRCODE_EMAIL_SMTP_USER: 'bot@teste',
    QRCODE_EMAIL_SMTP_PASS: 'senha',
    QRCODE_EMAIL_SMTP_FROM: 'ZapBot <bot@teste>',
    QRCODE_EMAIL_SMTP_TO: 'Dono <dono@teste.com>',
    QRCODE_EMAIL_SMTP_ANTIPHISHING: 'frase-secreta',
    QRCODE_EMAIL_IMAP_HOST: 'imap.teste',
    QRCODE_EMAIL_ENABLE: 'true'
};

const emit = async (event, ...args) => {
    for (const h of bot.client.listeners(event)) await h(...args);
};
// the QR emails (the pause notice answers in the same conversation: "Re: ...")
const qrEmails = () => emails.filter(e => /^\[ZapBot\] Autenticação do QR Code/.test(e.subject));

// A reply in the Inbox, as imap.inboxMessages returns it
let replyCount = 0;
// A reply; by default to the last email the bot sent (the fake SMTP numbers them: <teste-N>)
const reply = (text, { at = Date.now(), from = 'dono@teste.com', subject = 'Re: [ZapBot] Autenticação do QR Code do WhatsApp', to = `<teste-${emails.length}>` } = {}) => ({
    at, headers: `From: Dono <${from}>\r\nSubject: ${subject}\r\nMessage-ID: <resposta-${++replyCount}@gmail>\r\nIn-Reply-To: ${to}\r\nReferences: <a@b>\r\n ${to}\r\nContent-Type: text/plain; charset=utf-8\r\n`, body: text
});

describe('reading a reply', () => {
    beforeEach(() => bot.restart());

    test('the words of every language count, without accents or case; both or none: nothing', () => {
        assert.equal(replies.decide('Stop'), 'stop');
        assert.equal(replies.decide('CHEGA!'), 'stop');
        assert.equal(replies.decide('pode continuar'), 'resume');
        assert.equal(replies.decide('Começar'), 'resume');
        assert.equal(replies.decide('ok, valeu'), null);
        assert.equal(replies.decide('stop... no, continue'), null);
    });

    test('only the new text: the quoted email (with its "reply continue") is ignored', () => {
        const text = 'parar\r\n\r\nEm qua., 17 de dez. de 2026 às 12:00, ZapBot <bot@teste> escreveu:\r\n> responda continuar';
        assert.equal(replies.newText(text), 'parar');
        assert.equal(replies.decide(text), 'stop');
        assert.equal(replies.decide('ok\n\nOn Wed, Dec 17, 2026 at 12:00 PM ZapBot <bot@teste> wrote:\n> stop'), null);
    });

    test('MIME: multipart, quoted-printable, base64, only HTML; RFC 2047 subjects', () => {
        const multipart = '--b1\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nCome=C3=A7ar\r\n--b1\r\nContent-Type: text/html\r\n\r\n<p>x</p>\r\n--b1--';
        assert.equal(replies.plainText('multipart/alternative; boundary="b1"', '', multipart).trim(), 'Começar');
        assert.equal(replies.plainText('text/plain', 'base64', Buffer.from('chega').toString('base64')), 'chega');
        assert.equal(replies.plainText('text/html', '', '<div>stop</div><blockquote>continue</blockquote>').trim(), 'stop');
        assert.equal(replies.decodeWords('=?UTF-8?Q?Re:_[ZapBot]_Autentica=C3=A7=C3=A3o?='), 'Re: [ZapBot] Autenticação');
        assert.deepEqual(replies.addresses('Dono <Dono@Teste.com>, b@x.io'), ['dono@teste.com', 'b@x.io']);
    });

    test('multipart without the boundary in the header (Yahoo): it comes from the body (Gmail\'s reply)', () => {
        const body = [
            '--outer1', 'Content-Type: multipart/alternative; boundary="inner2"', '',
            '--inner2', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: quoted-printable', '',
            'pare', '--', 'Jorge', '', 'Em qui., 17 de dez. de 2026 =C3=A0s 14:17, ZapBot <bot@x> escreveu:', '',
            '> =E2=8F=B8=EF=B8=8F Responda com: parar, pare, chega', '> continuar',
            '--inner2', 'Content-Type: text/html; charset="UTF-8"', '', '<div>pare</div>', '--inner2--',
            '--outer1', 'Content-Type: image/png', '', 'iVBOR', '--outer1--', ''
        ].join('\r\n');
        const text = replies.plainText('multipart/related', '', body);
        assert.match(text, /^pare\r?\n--/);
        assert.equal(replies.decide(text), 'stop');
    });

    test('IMAP: the literal of a FETCH answer (bytes, not characters)', () => {
        assert.equal(imap.literalOf(['* 1 FETCH (UID 5 BODY[TEXT]<0> {7}', 'chegaé', ')']), 'chegaé');
        assert.equal(imap.literalOf(['* 1 FETCH (UID 5 BODY[TEXT]<0> {4}', 'stop now', ')']), 'stop');
        assert.equal(imap.literalOf(['* 1 FETCH (UID 5 BODY[TEXT] NIL)']), '');
    });

    test('the email suggests the words of the bot\'s language', async () => {
        assert.deepEqual(replies.suggestion('resume'), ['continuar', 'continue', 'voltar']);
        await bot.setSetting('zapbot.lang', 'en_US');
        assert.deepEqual(replies.suggestion('resume'), ['continue', 'start', 'resume']);
    });
});

describe('pausing and resuming the QR emails', () => {
    let inbox;
    let original;

    beforeEach(async () => {
        await bot.restart();
        Object.assign(process.env, ENV);
        inbox = [];
        original = imap.inboxMessages;
        imap.inboxMessages = async ({ since }) => inbox.filter(m => m.at >= since);
        bot.state.authenticatedAt = 0;
        bot.state.lastOutage = null;
    });

    afterEach(async () => {
        await emit('authenticated');
        imap.inboxMessages = original;
        for (const v of Object.keys(ENV)) delete process.env[v];
    });

    test('"parar" pauses (one email with the web and the words); "continuar" sends the QR again at once', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        await emit('qr', 'qr-1');
        assert.equal(qrEmails().length, 1);
        // the QR email says how to pause it, with the words of the bot's language
        assert.match(qrEmails()[0].html, /Responda a este e-mail com: parar, pare, chega/);

        t.mock.timers.tick(60_000);
        inbox.push(reply('parar, por favor'));
        t.mock.timers.tick(1_000);
        await emit('qr', 'qr-2');
        // the replies go to the mailbox the bot reads (Gmail with the bot's address as an alias answers itself)
        assert.equal(qrEmails()[0].replyTo, 'bot@teste');
        // the notice answers the reply, in the same conversation
        const paused = emails.find(e => /pausados/.test(e.text ?? ''));
        assert.equal(paused.subject, 'Re: [ZapBot] Autenticação do QR Code do WhatsApp');
        assert.match(paused.inReplyTo, /^<resposta-\d+@gmail>$/);
        assert.ok(paused.references.includes('<teste-1>') && paused.references.includes(paused.inReplyTo));
        assert.equal(paused.replyTo, 'bot@teste');
        assert.match(paused.text, /responda a este e-mail com: continuar, continue, voltar/);
        assert.equal(bot.src('settings').getSetting('zapbot.email.qrPaused'), true);

        // paused: no QR email, even at the time of a reminder
        t.mock.timers.tick(15 * 60_000);
        await emit('qr', 'qr-3');
        assert.equal(qrEmails().length, 1);

        // 12h later, a reminder; "continuar" to it (not to the QR email nor to the pause notice) counts
        t.mock.timers.tick(12 * 3_600_000);
        await emit('qr', 'qr-3b');
        assert.match(emails.at(-1).text, /Lembrete #1/);
        inbox.push(reply('continuar'));
        t.mock.timers.tick(3 * 60_000);
        await emit('qr', 'qr-4');
        assert.equal(qrEmails().length, 2);
        assert.match(qrEmails()[1].html, /Os e-mails do QR Code voltaram/);
        assert.equal(bot.src('settings').getSetting('zapbot.email.qrPaused'), false);
    });

    test('a reply from another address, not a reply ("Re:") or before the wait does nothing', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        inbox.push(reply('stop', { at: Date.now() - 60_000 }));
        await emit('qr', 'qr-1');
        t.mock.timers.tick(60_000);
        inbox.push(reply('stop', { from: 'estranho@x.com' }));
        inbox.push(reply('stop', { subject: '[ZapBot] Autenticação do QR Code do WhatsApp' }));
        // a reply now to an old QR email (of another wait): not one of the emails of this wait
        inbox.push(reply('stop', { to: '<de-uma-espera-antiga@yahoo.com.br>' }));
        t.mock.timers.tick(1_000);
        await emit('qr', 'qr-2');
        assert.equal(bot.src('settings').getSetting('zapbot.email.qrPaused'), false);
        assert.ok(!emails.some(e => /pausados/.test(e.text ?? '')));
        // the "stop" to an old QR email gets a notice in its conversation (the one before the bot started does not)
        const stale = emails.filter(e => /comando ignorado/.test(e.text ?? ''));
        assert.equal(stale.length, 1);
        assert.match(stale[0].text, /seu "parar" foi ignorado/);
        assert.equal(stale[0].subject, 'Re: [ZapBot] Autenticação do QR Code do WhatsApp');
        assert.ok(stale[0].references.includes('<de-uma-espera-antiga@yahoo.com.br>'));
        // checked again: no second notice
        t.mock.timers.tick(2 * 60_000);
        await emit('qr', 'qr-3');
        assert.equal(emails.filter(e => /comando ignorado/.test(e.text ?? '')).length, 1);
        // the log says why, once per reply
        for (const why of ['not from QRCODE_EMAIL_SMTP_TO', 'older than this wait', 'to an email of another wait']) {
            assert.equal(bot.logs.filter(l => l.includes(`ignored: ${why}`)).length, 1, why);
        }
    });

    test('restarted while paused: it reads the replies from then on, to any QR email', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        await bot.setSetting('zapbot.email.qrPaused', true);
        await emit('qr', 'qr-1'); // paused: no QR email, but the replies are read from now on
        assert.equal(qrEmails().length, 0);
        // it says it is still paused: once, in the log and by email (replies to the bot's mailbox)
        const still = () => emails.filter(e => /continuam pausados/.test(e.subject));
        assert.equal(still().length, 1);
        assert.match(still()[0].text, /esperando o QR Code[\s\S]*responda a este e-mail com: continuar/);
        assert.equal(still()[0].replyTo, 'bot@teste');
        assert.ok(bot.logs.some(l => /⚠️ QR Code emails are paused/.test(l)));
        // the email in the bot's language (pt-BR), the log in English
        assert.ok(bot.logs.some(l => /E-mail alert sent: ⚠️ QR Code emails are still paused$/.test(l)));
        assert.ok(!bot.logs.some(l => /alert sent: .*continuam pausados/.test(l)));
        t.mock.timers.tick(20_000);
        await emit('qr', 'qr-1b');
        assert.equal(still().length, 1, 'once per wait');
        // every 12h (zapbot.email.qrPausedReminder): a numbered reminder, in the conversation of the notice
        const reminders = () => emails.filter(e => /Lembrete #\d+/.test(e.text ?? ''));
        t.mock.timers.tick(11 * 3_600_000);
        await emit('qr', 'qr-1c');
        assert.equal(reminders().length, 0, '11h of the 12');
        t.mock.timers.tick(3_600_000);
        await emit('qr', 'qr-1d');
        assert.equal(reminders().length, 1);
        assert.match(reminders()[0].text, /Lembrete #1: os e-mails do QR Code continuam pausados[\s\S]*esperando o QR Code há 12 horas/);
        assert.equal(reminders()[0].inReplyTo, emails.indexOf(still()[0]) >= 0 ? `<teste-${emails.indexOf(still()[0]) + 1}>` : null);
        assert.match(reminders()[0].subject, /^Re: \[ZapBot\] ⚠️ Os e-mails do QR Code continuam pausados/);
        t.mock.timers.tick(12 * 3_600_000);
        await emit('qr', 'qr-1e');
        assert.match(reminders()[1].text, /Lembrete #2/);
        await bot.setSetting('zapbot.email.qrPausedReminder', 'off');
        t.mock.timers.tick(12 * 3_600_000);
        await emit('qr', 'qr-1f');
        assert.equal(reminders().length, 2, 'off: no more');
        await bot.setSetting('zapbot.email.qrPausedReminder', '12h');
        t.mock.timers.tick(1_000);
        inbox.push(reply('continuar', { to: '<o-aviso-de-pausa-de-ontem@yahoo.com.br>' }));
        t.mock.timers.tick(2 * 60_000);
        await emit('qr', 'qr-2');
        assert.equal(bot.src('settings').getSetting('zapbot.email.qrPaused'), false);
        assert.equal(qrEmails().length, 1);
    });

    test('an IMAP failure never holds the QR; off (qrReplyControl) does not read; pairing clears the pause', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        imap.inboxMessages = async () => { throw new Error('IMAP fora'); };
        await emit('qr', 'qr-1');
        t.mock.timers.tick(10 * 60_000);
        await emit('qr', 'qr-2');
        assert.equal(qrEmails().length, 2, 'the reminder went anyway');
        assert.ok(bot.logs.some(l => /QR Code replies \(IMAP\):.*IMAP fora/.test(l)));

        await bot.setSetting('zapbot.email.qrPaused', true);
        await emit('authenticated');
        await new Promise(r => setImmediate(r));
        assert.equal(bot.src('settings').getSetting('zapbot.email.qrPaused'), false);

        let read = false;
        imap.inboxMessages = async () => { read = true; return []; };
        await bot.setSetting('zapbot.email.qrReplyControl', false);
        await emit('qr', 'qr-3');
        t.mock.timers.tick(5 * 60_000);
        await emit('qr', 'qr-4');
        assert.equal(read, false);
        // off: the QR email no longer offers the pause
        assert.doesNotMatch(qrEmails().at(-1).html, /Responda a este e-mail/);
    });
});

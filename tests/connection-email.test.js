/*
 * WhatsApp connection (events, restart), email alerts and shutdown.
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { emails, nodemailer } = bot;
const { alertPerEmail } = bot.src('email');
const { CONNECTION_MAX_MS, startBot, startWatchdog, restartClient } = bot.src('connection');

const SMTP = {
    QRCODE_EMAIL_SMTP_HOST: 'smtp.teste',
    QRCODE_EMAIL_SMTP_USER: 'bot@teste',
    QRCODE_EMAIL_SMTP_FROM: 'ZapBot <bot@teste>',
    QRCODE_EMAIL_SMTP_TO: 'dono@teste',
    QRCODE_EMAIL_SMTP_ANTIPHISHING: 'frase-secreta'
};

const emit = async (event, ...args) => {
    for (const h of bot.client.listeners(event)) await h(...args);
};
const subjects = () => emails.map(e => e.subject);

beforeEach(async () => {
    await bot.restart();
    Object.assign(process.env, SMTP);
    nodemailer.fail = false;
});

afterEach(() => {
    for (const v of Object.keys(SMTP)) delete process.env[v];
});

describe('alertas por e-mail', () => {
    test('assunto, detalhes, dados do bot e HTML escapado', async () => {
        await alertPerEmail('🧪 Teste formato', 'motivo <b>');
        const [e] = emails;
        assert.equal(e.subject, '[ZapBot] 🧪 Teste formato');
        assert.equal(e.to, 'dono@teste');
        assert.match(e.text, /motivo <b>[\s\S]*📱 Número: 5521XXXX0000[\s\S]*🛡️ Código antiphishing: frase-secreta/);
        assert.match(e.text, /🤖 Versão: [\d.]+(?: \(devel\))? \(git\+[0-9a-f]{7}\/[\w.-]+\)\n/);
        assert.match(e.html, /🤖 Versão<\/strong><\/td><td>[\d.]+(?: \(devel\))? \(git\+[0-9a-f]{7}\/[\w.-]+\)</);
        assert.match(e.html, /motivo &lt;b&gt;/);
    });

    test('o mesmo evento não se repete em 5 minutos (exceto forçado)', async () => {
        await alertPerEmail('🧪 Teste repetição');
        await alertPerEmail('🧪 Teste repetição');
        await alertPerEmail('🧪 Teste repetição', '', { force: true });
        await alertPerEmail('🧪 Outro evento');
        assert.deepEqual(subjects(), ['[ZapBot] 🧪 Teste repetição', '[ZapBot] 🧪 Teste repetição', '[ZapBot] 🧪 Outro evento']);
    });

    test('não envia com zapbot.email.alerts off ou sem SMTP configurado', async () => {
        await bot.setSetting('zapbot.email.alerts', false);
        await alertPerEmail('🧪 Desligado');
        await bot.setSetting('zapbot.email.alerts', true);
        delete process.env.QRCODE_EMAIL_SMTP_TO;
        await alertPerEmail('🧪 Sem SMTP');
        assert.deepEqual(emails, []);
    });

    test('falha do SMTP só vai para o log', async () => {
        nodemailer.fail = true;
        const logBefore = bot.logs.length;
        await alertPerEmail('🧪 SMTP fora');
        assert.ok(bot.errorsInLog(logBefore).some(l => l.includes("E-mail alert '🧪 SMTP fora' failed: SMTP fora do ar")));
    });
});

describe('eventos de conexão', () => {
    test('ready: avisa no seu privado; e-mail "Bot iniciado" e, depois, "Reconectado" com o motivo', async () => {
        await bot.setSetting('bot.users', []);
        bot.state.ready = false;
        await emit('ready');

        assert.equal(bot.state.ready, true);
        const [notice] = bot.client.sent;
        assert.equal(notice.chatId, `${process.env.PHONE_NUMBER}@c.us`);
        assert.match(notice.content, /🤖 ZapBot [\d.]+(?: \(devel\))? \(git\+[0-9a-f]{7}\/[\w.-]+\) inicializado\. Só você \(e os admins\) usa comandos: \/bot \+u <pessoa\|grupo> libera para alguns\./);
        assert.match(emails[0].subject, /🟢 Bot iniciado/);
        assert.match(emails[0].text, /Conectado ao WhatsApp\.\nSó você \(e os admins\) usa comandos/);

        bot.state.lastOutage = 'NAVIGATION';
        // the admins get the same notice in their private chat (the bot's own number, if listed, only once)
        const ADMIN = '5521977776666';
        bot.createContact(`${ADMIN}@c.us`, 'Admin');
        await bot.setSetting('bot.admins', [ADMIN, process.env.PHONE_NUMBER, '5521911110000']);
        bot.client.sent.length = 0;
        await emit('ready');
        for (let i = 0; i < 50 && !bot.logs.some(l => /messageToAdmins/.test(l)); i++) await new Promise(setImmediate);
        assert.deepEqual(bot.client.sent.map(s => s.chatId), [`${process.env.PHONE_NUMBER}@c.us`, `${ADMIN}@c.us`]);
        assert.equal(bot.client.sent[1].content, bot.client.sent[0].content);
        assert.ok(bot.logs.some(l => /messageToAdmins: .* is not on WhatsApp/.test(l)), 'a number without WhatsApp only goes to the log');
        await bot.setSetting('bot.admins', []);
        assert.match(emails[1].subject, /🔄 Reconectado/);
        assert.match(emails[1].text, /a queda foi: NAVIGATION/);
        assert.equal(bot.state.lastOutage, null);
    });

    test('o aviso para o seu privado tenta de novo quando o WhatsApp ainda não envia (o "t" logo depois do ready)', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const { messageToSelf } = bot.src('client');
        bot.state.ready = true;
        const send = bot.client.sendMessage;
        let calls = 0;
        bot.client.sendMessage = async (...args) => {
            if (++calls < 3) throw new Error('t');
            return send.apply(bot.client, args);
        };
        try {
            await bot.waitWithClock(t, messageToSelf('oi'));
            assert.equal(calls, 3);
            assert.equal(bot.client.sent.at(-1).content, 'oi');
            assert.ok(!bot.logs.some(l => /messageToSelf failed/.test(l)));
        } finally {
            bot.client.sendMessage = send;
        }
    });

    test('um aviso para o seu privado antes do WhatsApp ficar pronto espera e sai depois da mensagem de início', async () => {
        const { messageToSelf } = bot.src('client');
        bot.state.ready = false;
        await messageToSelf('⚠️ alguém abriu a página de login');
        assert.deepEqual(bot.client.sent, [], 'nothing to send it through yet');
        assert.ok(!bot.logs.some(l => /messageToSelf failed/.test(l)));
        await emit('ready');
        await new Promise(r => setTimeout(r, 20));
        assert.equal(bot.client.sent.length, 2);
        assert.match(bot.client.sent[0].content, /inicializado/);
        assert.equal(bot.client.sent[1].content, '⚠️ alguém abriu a página de login');
    });

    test('authenticated marca o horário (usado pelo /uptime)', async () => {
        bot.state.authenticatedAt = 0;
        await emit('authenticated');
        assert.ok(Date.now() - bot.state.authenticatedAt < 1000);
    });

    test('disconnected por LOGOUT (no celular): reinicia para um QR Code novo, com o aviso certo', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const initializations = bot.client.initialized;
        await bot.waitWithClock(t, emit('disconnected', 'LOGOUT'));

        assert.equal(bot.state.authenticatedAt, 0);
        assert.equal(bot.state.lastOutage, 'LOGOUT');
        assert.equal(bot.client.initialized, initializations + 1, 'restarted: the new QR Code comes');
        assert.match(emails[0].subject, /📲 WhatsApp desconectado: novo QR Code/);
    });

    test('disconnected por CONFLICT (outra instância): não reinicia e avisa que precisa de ação manual', async () => {
        const initializations = bot.client.initialized;
        await emit('disconnected', 'CONFLICT');
        assert.equal(bot.client.initialized, initializations);
        assert.match(emails[0].subject, /🔴 Desconectado \(ação manual\)/);
    });

    test('o timeout do whatsapp-web.js recarregando a página depois do logout não derruba o processo', () => {
        const { isWhatsAppReloadTimeout } = bot.src('connection');
        const timeout = Object.assign(new Error('Waiting failed: 30000ms exceeded'), {
            name: 'TimeoutError', stack: 'TimeoutError: Waiting failed\n    at Client.inject (/app/node_modules/whatsapp-web.js/src/Client.js:139:55)'
        });
        bot.state.ready = false;
        assert.equal(isWhatsAppReloadTimeout(timeout), true);
        assert.equal(isWhatsAppReloadTimeout(new Error('other')), false, 'any other error is still a crash');
        bot.state.ready = true;
        assert.equal(isWhatsAppReloadTimeout(timeout), false, 'connected: it is not the reload after a logout');
    });

    test('disconnected por outro motivo: avisa e reinicia o cliente', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const initializations = bot.client.initialized;

        await bot.waitWithClock(t, emit('disconnected', 'NAVIGATION')); // restartClient's 5 s pause

        assert.match(emails[0].subject, /\] 🔴 Desconectado$/);
        assert.equal(bot.client.initialized, initializations + 1);
        assert.equal(bot.state.restarting, false);
    });

    test('restartClient tem trava: um segundo pedido durante o reinício é ignorado', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const destroyed = bot.client.destroyed;

        await bot.waitWithClock(t, Promise.all([restartClient('teste 1'), restartClient('teste 2')]));

        assert.equal(bot.client.destroyed, destroyed + 1);
        assert.ok(bot.logs.some(l => l.includes('Restart ignored (already in progress). Reason: teste 2')));
    });

    test('auth_failure e estados de problema avisam por e-mail; os normais não', async () => {
        await emit('auth_failure', 'sessão inválida');
        await emit('change_state', 'CONNECTED');
        await emit('change_state', 'CONFLICT');
        assert.deepEqual(subjects(), ['[ZapBot] ⛔ Falha de autenticação', '[ZapBot] ⚠️ Estado do WhatsApp: CONFLICT']);
    });

    test('qr: no terminal por padrão; depois de autenticado avisa "Sessão perdida"', async () => {
        bot.state.authenticatedAt = 0;
        bot.state.lastOutage = null;
        await emit('qr', 'codigo-qr');
        assert.deepEqual(emails, []);
        assert.ok(bot.logs.some(l => /QR Code received at .*scan it please/.test(l)));

        bot.state.authenticatedAt = Date.now();
        await emit('qr', 'codigo-qr-2');
        assert.match(emails[0].subject, /🔑 Sessão perdida: novo QR Code/);
        // Without the QR email, it says where the QR is: the terminal
        assert.match(emails[0].text ?? emails[0].html ?? '', /terminal \(docker logs\)/);
        assert.doesNotMatch(emails[0].text ?? emails[0].html ?? '', /QRCODE_EMAIL_ENABLE/);
    });

    test('qr com a web ligada: no terminal e na web, com o endereço direto; QRCODE_WEB_ONLY=true deixa só a web', async () => {
        const web = bot.src('web/server');
        const [running, url] = [web.isWebRunning, web.webUrl];
        Object.assign(bot.state, { authenticatedAt: 0, lastOutage: null, waitingQr: false, qr: null });
        web.isWebRunning = () => true;
        web.webUrl = () => 'https://zap.exemplo.com';
        try {
            // the default: the terminal draws it and says it is on the web too
            await emit('qr', 'qr-1');
            assert.ok(bot.logs.some(l => /QR Code received at .*scan it please/.test(l)));
            assert.ok(bot.logs.some(l => /QR Code #1: also on the web: https:\/\/zap\.exemplo\.com\/qr$/.test(l)));
            assert.deepEqual([bot.state.qr.code, bot.state.qr.count], ['qr-1', 1]);

            // only the web: the terminal only says where it is, once per code (the same one keeps its number)
            process.env.QRCODE_WEB_ONLY = 'true';
            bot.logs.length = 0;
            await emit('qr', 'qr-2');
            await emit('qr', 'qr-2');
            assert.equal(bot.logs.filter(l => /QR Code #2: sent only to the web \(QRCODE_WEB_ONLY\): https:\/\/zap\.exemplo\.com\/qr$/.test(l)).length, 1);
            assert.ok(!bot.logs.some(l => /scan it please/.test(l)), 'not drawn in the terminal');

            // only the web, but the web is off: it goes to the terminal anyway, with an error that says why
            web.isWebRunning = () => false;
            Object.assign(bot.state, { waitingQr: false });
            bot.logs.length = 0;
            await emit('qr', 'qr-3');
            assert.ok(bot.logs.some(l => /QRCODE_WEB_ONLY is true, but the web interface is off/.test(l)));
            assert.ok(bot.logs.some(l => /scan it please/.test(l)));
            assert.ok(!bot.logs.some(l => /also on the web/.test(l)));

            // read: the code is gone
            await emit('authenticated');
            assert.deepEqual([bot.state.qr, bot.state.waitingQr], [null, false]);
        } finally {
            Object.assign(web, { isWebRunning: running, webUrl: url });
            delete process.env.QRCODE_WEB_ONLY;
        }
    });

    test('qr por e-mail: imagem anexada; um e-mail por espera e depois só nos lembretes; parear zera', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        process.env.QRCODE_EMAIL_ENABLE = 'true';
        const qrs = () => emails.filter(e => /Autenticação do QR Code/.test(e.subject));
        try {
            Object.assign(bot.state, { authenticatedAt: 0, lastOutage: null });
            await emit('qr', 'qr-A');
            await emit('qr', 'qr-A');
            await emit('qr', 'qr-B'); // a new code 20 s later: no email (the 1st has the link of the web)
            assert.equal(qrs().length, 1);
            assert.match(qrs()[0].html, /#1[\s\S]*5521XXXX0000[\s\S]*frase-secreta/);
            assert.match(qrs()[0].html, /Próximo e-mail em 10m/);
            assert.ok(Buffer.isBuffer(qrs()[0].attachments[0].content));

            // the reminders: 10m, then 30m (the default)
            t.mock.timers.tick(10 * 60_000);
            await emit('qr', 'qr-C');
            assert.equal(qrs().length, 2);
            assert.equal(qrs()[1].attachments[0].filename, 'qrcode-2.png');
            assert.match(qrs()[1].html, /Próximo e-mail em 30m/);
            t.mock.timers.tick(20 * 60_000);
            await emit('qr', 'qr-D');
            assert.equal(qrs().length, 2, '20 min of the 30');
            // one line per code: the wait and the email
            assert.ok(bot.logs.some(l => /QR Code #\d+: waiting for 0s; email going now \(number 1 of this wait\)/.test(l)));
            assert.ok(bot.logs.some(l => /QR Code #\d+: waiting for 0s; email 1 sent, next in 10m/.test(l)));
            assert.ok(bot.logs.some(l => /QR Code #\d+: waiting for 30m; email 2 sent, next in 10m/.test(l)));

            // paired: the next wait starts over, with an email at once
            await emit('authenticated');
            await emit('qr', 'qr-E');
            assert.equal(qrs().length, 3);

            // empty: only the 1st email of each wait
            await emit('authenticated');
            await bot.setSetting('zapbot.email.qrReminders', []);
            await emit('qr', 'qr-F');
            assert.match(qrs()[3].html, /Nenhum outro e-mail enquanto espera/);
            t.mock.timers.tick(24 * 3_600_000);
            await emit('qr', 'qr-G');
            assert.equal(qrs().length, 4);
            assert.ok(bot.logs.some(l => /waiting for 24h; email 1 sent, no more reminders/.test(l)));
            assert.ok(!bot.logs.some(l => /\[QR\] PID=/.test(l)));
        } finally {
            await emit('authenticated');
            await bot.setSetting('zapbot.email.qrReminders', ['10m', '30m', '1h', '2h', '6h']);
            delete process.env.QRCODE_EMAIL_ENABLE;
        }
    });

    test('zapbot.email.qrReminders: só tempos de pelo menos 5 minutos', async () => {
        assert.match((await bot.reply('/set zapbot.email.qrReminders 1m'))[0], /1m não é um tempo de pelo menos 5 minutos/);
        assert.match((await bot.reply('/set zapbot.email.qrReminders abc'))[0], /abc não é um tempo/);
        await bot.reply('/set zapbot.email.qrReminders 15m');
        assert.deepEqual(bot.src('settings').getSetting('zapbot.email.qrReminders'), ['15m']);
        await bot.reply('/set zapbot.email.qrReminders off');
        assert.deepEqual(bot.src('settings').getSetting('zapbot.email.qrReminders'), []);
        await bot.setSetting('zapbot.email.qrReminders', ['10m', '30m', '1h', '2h', '6h']);
    });

    test('qr por e-mail com a web ligada: o e-mail e o terminal dizem que também está na web, com o endereço', async () => {
        const web = bot.src('web/server');
        const [running, url] = [web.isWebRunning, web.webUrl];
        Object.assign(bot.state, { authenticatedAt: 0, lastOutage: null, waitingQr: false, qr: null });
        process.env.QRCODE_EMAIL_ENABLE = 'true';
        web.isWebRunning = () => true;
        web.webUrl = () => 'https://zap.exemplo.com';
        try {
            await emit('qr', 'qr-mail');
            const [mail] = emails.filter(e => /Autenticação do QR Code/.test(e.subject));
            assert.match(mail.html, /Também na web[\s\S]*<a href="https:\/\/zap\.exemplo\.com\/qr">https:\/\/zap\.exemplo\.com\/qr<\/a>/);
            assert.ok(bot.logs.some(l => /QR Code #1: also on the web: https:\/\/zap\.exemplo\.com\/qr$/.test(l)));
            assert.match(mail.html, /o link da web tem sempre o atual/);
        } finally {
            await emit('authenticated');
            Object.assign(web, { isWebRunning: running, webUrl: url });
            delete process.env.QRCODE_EMAIL_ENABLE;
        }
    });

    test('watchdog: browser caído avisa por e-mail e reinicia o cliente', async (t) => {
        t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
        bot.client.pupBrowser = { isConnected: () => false };
        t.after(() => { delete bot.client.pupBrowser; });
        const initializations = bot.client.initialized;

        startWatchdog();
        t.mock.timers.tick(30000);           // o watchdog roda
        await bot.waitWithClock(t, (async () => {
            while (bot.client.initialized === initializations) await new Promise(setImmediate);
        })());                               // until restartClient's 5 s pause passes

        assert.deepEqual(subjects(), ['[ZapBot] ♻️ Browser caiu']);
        assert.equal(bot.client.initialized, initializations + 1);
    });

    test('watchdog: Chromium desconectado mas vivo é morto antes do initialize (senão "browser is already running")', async (t) => {
        t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
        const signals = [];
        const proc = { pid: 13753, exitCode: null, signalCode: null, kill: s => signals.push(s) };
        bot.client.pupBrowser = { isConnected: () => false, process: () => proc };
        t.after(() => { delete bot.client.pupBrowser; });
        const initializations = bot.client.initialized;

        startWatchdog();
        t.mock.timers.tick(30000);
        await bot.waitWithClock(t, (async () => {
            while (bot.client.initialized === initializations) await new Promise(setImmediate);
        })());

        assert.deepEqual(signals, ['SIGKILL']);
        assert.ok(bot.logs.some(l => l.includes('Killing the orphan Chromium (PID 13753)')));
    });

    test('watchdog não mexe num cliente que ainda não ficou pronto', async (t) => {
        t.mock.timers.enable({ apis: ['setInterval'] });
        bot.state.ready = false;
        bot.client.pupBrowser = { isConnected: () => false };
        t.after(() => { delete bot.client.pupBrowser; });

        startWatchdog();
        t.mock.timers.tick(30000);
        await new Promise(setImmediate);
        assert.deepEqual(emails, []);
    });

    test('iniciarBot: "browser is already running" fecha o browser e tenta de novo em 5 s', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const original = bot.client.initialize;
        let attempts = 0;
        bot.client.initialize = async function () {
            attempts++;
            if (attempts === 1) throw new Error('The browser is already running for /app/.wwebjs_auth');
            return original.call(this);
        };
        t.after(() => { bot.client.initialize = original; });
        const destroyed = bot.client.destroyed;

        await startBot();
        assert.equal(attempts, 1);
        assert.equal(bot.client.destroyed, destroyed + 1);

        t.mock.timers.tick(5000);
        await new Promise(setImmediate);
        assert.equal(attempts, 2);
    });

    test('iniciarBot sem internet: não fica parado, tenta de novo com espera crescente', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const original = bot.client.initialize;
        let attempts = 0;
        bot.client.initialize = async () => {
            attempts++;
            if (attempts === 1) throw new Error('net::ERR_INTERNET_DISCONNECTED at https://web.whatsapp.com/');
        };
        t.after(() => { bot.client.initialize = original; });

        await startBot();
        assert.equal(attempts, 1);
        assert.ok(bot.logs.some(l => l.includes('Retrying to connect in 15s (consecutive failures: 1)')));

        // 15 s of waiting and the 5 s of restartClient: connects
        await bot.waitWithClock(t, (async () => {
            while (attempts < 2) await new Promise(setImmediate);
        })());
        assert.equal(attempts, 2);
        assert.ok(bot.logs.some(l => l.includes('Reason: nova tentativa nº 2 (inicialização)')));
    });

    test('initialize falhando (internet fora): tenta de novo até conectar; um e-mail só; o "Reconectado" conta quanto tempo', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        const original = bot.client.initialize;
        let attempts = 0;
        bot.client.initialize = async () => {
            attempts++;
            if (attempts <= 3) throw new Error('net::ERR_NAME_NOT_RESOLVED at https://web.whatsapp.com/');
        };
        t.after(() => { bot.client.initialize = original; });
        const until = (n) => bot.waitWithClock(t, (async () => {
            while (attempts < n) await new Promise(setImmediate);
        })(), 1000, 200);

        await bot.waitWithClock(t, restartClient('heartbeat: OPENING'));
        assert.equal(attempts, 1);
        assert.equal(bot.state.attempts, 1);
        assert.equal(bot.state.restarting, false, 'a trava sai entre as tentativas');

        // 15 s, 30 s, 60 s: a 4ª conecta
        await until(4);
        const waits = bot.logs.filter(l => l.includes('Retrying to connect in'))
            .map(l => l.match(/in (\d+)s/)[1]);
        assert.deepEqual(waits, ['15', '30', '60']);
        assert.ok(bot.logs.some(l => l.includes('Reason: nova tentativa nº 4 (heartbeat: OPENING)')));
        assert.deepEqual(subjects(), ['[ZapBot] ❌ Falha ao reiniciar'], 'um e-mail só, na 1ª falha');
        assert.match(emails[0].text, /initialize falhou: net::ERR_NAME_NOT_RESOLVED[\s\S]*vai tentar de novo sozinho/);

        // Conectou: zera, e o e-mail diz quanto time ficou out
        await emit('ready');
        assert.equal(bot.state.attempts, 0);
        assert.equal(bot.state.outSince, null);
        assert.match(emails.at(-1).text, /Ficou \d+ min sem conseguir conectar \(3 tentativas falharam\)\./);
    });

    test('initialize passou mas o ready não veio em 3 min: reinicia; esperando o QR Code ou já pronto, não', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] });
        bot.state.authenticatedAt = 0;
        bot.state.lastOutage = null;
        const initializations = bot.client.initialized;

        // Pronto (o 'ready' chegou): nada
        await startBot();
        await emit('ready');
        t.mock.timers.tick(CONNECTION_MAX_MS);
        await new Promise(setImmediate);
        assert.equal(bot.client.initialized, initializations + 1);

        // Waiting for someone to read the QR Code: nothing (restarting would change the QR)
        bot.state.ready = false;
        await startBot();
        await emit('qr', 'codigo-qr');
        t.mock.timers.tick(CONNECTION_MAX_MS);
        await new Promise(setImmediate);
        assert.equal(bot.client.initialized, initializations + 2);

        // Without 'ready' and without a QR: restarts the client
        bot.state.waitingQr = false;
        await startBot();
        t.mock.timers.tick(CONNECTION_MAX_MS);
        await bot.waitWithClock(t, (async () => {
            while (bot.client.initialized < initializations + 4) await new Promise(setImmediate);
        })());
        assert.ok(bot.logs.some(l => l.includes('No connection 3 min after starting: restarting the client.')));
        assert.ok(bot.logs.some(l => l.includes("Reason: sem 'ready' em 3 min")));
    });

    test('authenticated com debug ligado liga o log do browser', async (t) => {
        t.mock.timers.enable({ apis: ['setTimeout'] }); // the 5 s diagnostic does not hold up the test
        await bot.setSetting('debug.enabled', true);
        const heard = [];
        bot.client.pupPage = { on: (ev) => heard.push(ev), evaluate: async () => ({}) };
        try {
            await emit('authenticated');
            assert.deepEqual(heard, ['console', 'pageerror', 'error', 'requestfailed']);
        } finally {
            delete bot.client.pupPage;
        }
    });
});

describe('encerramento', () => {
    const EVENTS = ['uncaughtException', 'unhandledRejection', 'SIGTERM', 'SIGINT'];

    /*
     * Loads a fresh process.js (the "shutting down" lock belongs to the module) and installs
     * the handlers with process.exit simulated. The listeners of the
     * node:test (which would treat the error as a test failure) go out during the case
     * and come back at the end.
     */
    function install(t) {
        const original = Object.fromEntries(EVENTS.map(ev => [ev, process.listeners(ev)]));
        for (const ev of EVENTS) process.removeAllListeners(ev);

        const outputs = [];
        t.mock.method(process, 'exit', (code) => { outputs.push(code); });

        delete require.cache[require.resolve('../src/process')];
        require('../src/process').installClosing();

        t.after(() => {
            for (const ev of EVENTS) {
                process.removeAllListeners(ev);
                for (const l of original[ev]) process.on(ev, l);
            }
        });
        return outputs;
    }

    const waitOutput = async (outputs) => {
        for (let i = 0; i < 50 && !outputs.length; i++) await new Promise(setImmediate);
    };

    test('crash: e-mail com o stack e saída com código 1 (uma vez só)', async (t) => {
        const outputs = install(t);
        process.emit('unhandledRejection', new Error('deu ruim'));
        process.emit('uncaughtException', new Error('de novo'));
        await waitOutput(outputs);

        assert.deepEqual(outputs, [1]);
        assert.equal(emails.length, 1);
        assert.equal(emails[0].subject, '[ZapBot] 💥 Crash');
        assert.match(emails[0].text, /unhandledRejection\n\nError: deu ruim\n\s+at /);
    });

    test('crash em loop: o mesmo crash manda um e-mail por hora, não um por reinício', async (t) => {
        const file = require('path').join(process.env.ZAPBOT_CACHE_DIR, 'last-crash.json');
        require('fs').rmSync(file, { force: true });
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        const crash = async (message) => {
            const outputs = install(t); // a new process (Docker brings it up again)
            process.emit('unhandledRejection', new Error(message));
            await waitOutput(outputs);
        };
        await crash('window[x] already exists');
        await crash('window[x] already exists');
        await crash('window[x] already exists');
        assert.equal(emails.length, 1);
        assert.ok(bot.logs.some(l => /Crash email not sent: the same crash .*2 skipped/.test(l)));

        // another crash: an email at once
        await crash('outra coisa');
        assert.equal(emails.length, 2);

        // the file keeps only the last one: the first again is new, then repeats
        await crash('window[x] already exists');
        await crash('window[x] already exists');
        assert.equal(emails.length, 3);
        // after the hour: an email again, saying how many it skipped
        t.mock.timers.tick(61 * 60_000);
        await crash('window[x] already exists');
        assert.equal(emails.length, 4);
        assert.match(emails[3].text, /Repeated 1 more time\(s\) since .*without email\.\n\nunhandledRejection/);
        require('fs').rmSync(file, { force: true });
    });

    test('SIGTERM: e-mail "Bot stopped" e saída com código 0', async (t) => {
        const outputs = install(t);
        process.emit('SIGTERM');
        await waitOutput(outputs);

        assert.deepEqual(outputs, [0]);
        assert.equal(emails[0].subject, '[ZapBot] 🛑 Bot stopped');
        assert.match(emails[0].text, /Signal SIGTERM/);
    });
});

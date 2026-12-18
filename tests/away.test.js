/*
 * /away: the automatic reply while you are away (src/away.js, src/commands/away.js): the period, one reply per
 * person per hour, groups only on a mention, -skip, the urgent word, the forward, the inbox, the digests.
 */
const bot = require('./helpers/bot');
const away = require('../src/away');

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { GROUP, OTHER, emails } = bot;
const CICLANO = { jid: '5521922222222@c.us', name: 'Ciclano Souza' };
const BELTRANO = { jid: '5521933333333@c.us', name: 'Beltrano' };
const ME = `${process.env.PHONE_NUMBER}@c.us`;
const ENV = {
    QRCODE_EMAIL_SMTP_HOST: 'smtp.exemplo.com', QRCODE_EMAIL_SMTP_USER: 'bot@exemplo.com',
    QRCODE_EMAIL_SMTP_FROM: 'ZapBot <bot@exemplo.com>', QRCODE_EMAIL_SMTP_TO: 'Eu <eu@exemplo.com>', QRCODE_EMAIL_SMTP_ANTIPHISHING: 'Frase42'
};

beforeEach(async () => {
    await bot.restart();
    await bot.dbRun('DELETE FROM away_log');
    await bot.dbRun('DELETE FROM away_periods');
    await bot.dbRun('DELETE FROM forward_log');
    away.reset();
    require('../src/botForward').reset();
    bot.createContact(CICLANO.jid, CICLANO.name);
    bot.createContact(BELTRANO.jid, BELTRANO.name);
    Object.assign(process.env, ENV);
});
afterEach(() => {
    away.reset();
    for (const k of Object.keys(ENV)) delete process.env[k];
});

// The reply does not hold the message: a few turns of the loop, then what went to a chat
async function settle() {
    for (let i = 0; i < 60; i++) await new Promise(setImmediate);
}
async function sentTo(chatId, before) {
    await settle();
    return bot.client.sent.slice(before).filter(e => e.chatId === chatId).map(e => bot.text(e.content, e.options));
}
const from = (who, text, extra = {}) => bot.reply(text, { chat: who.jid, de: who.jid, ...extra });

test('/away <end> <text>: replies in private with the variables; one reply per person per hour (100 messages → 1)', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-17T12:00:00-03:00').getTime() });
    const [created] = await bot.reply('/away 05/01 18h Oi {name}, estou fora e volto {return}.', { chat: ME });
    assert.match(created, /Ausência criada[\s\S]*Ausência ligada\* até .*05\/01/);

    let before = bot.client.sent.length;
    await from(CICLANO, 'oi');
    assert.deepEqual(await sentTo(CICLANO.jid, before), ['Oi Ciclano, estou fora e volto dia 05/01 (em 19 dias).']);

    before = bot.client.sent.length;
    for (let i = 0; i < 5; i++) {
        t.mock.timers.tick(11 * 60_000);
        await from(CICLANO, `de novo ${i}`);
    }
    assert.deepEqual(await sentTo(CICLANO.jid, before), [], 'within the hour: kept, not answered');

    t.mock.timers.tick(5 * 60_000); // 01:00 → 02:00 since the first reply
    await from(CICLANO, 'bom dia');
    assert.equal((await sentTo(CICLANO.jid, before)).length, 1, 'an hour after the last reply: answered again');

    const rows = await bot.dbAll('SELECT action, reason FROM away_log ORDER BY id');
    assert.deepEqual(rows.map(r => r.action), ['replied', 'silenced', 'silenced', 'silenced', 'silenced', 'silenced', 'replied']);
    assert.equal(rows[1].reason, 'recent');
});

test('a burst of messages at once gets one reply (the memory, not only the database)', async () => {
    await bot.reply('/away Fora hoje.', { chat: ME });
    const before = bot.client.sent.length;
    await Promise.all(Array.from({ length: 8 }, (_, i) => from(OTHER, `msg ${i}`)));
    assert.equal((await sentTo(OTHER.jid, before)).length, 1);
    assert.equal((await bot.dbGet('SELECT COUNT(*) AS n FROM away_log')).n, 8, 'every message is kept for the inbox');
});

test('groups: only a mention is answered (on the message), in the -groups ones; -skip never; commands never', async () => {
    await bot.reply('/away De férias.', { chat: ME });
    let before = bot.client.sent.length;
    await bot.reply('bom dia, grupo', { chat: GROUP, de: OTHER.jid });
    assert.deepEqual(await sentTo(GROUP, before), [], 'no mention: no reply');

    await bot.reply(`@${process.env.PHONE_NUMBER} viu isso?`, { chat: GROUP, de: OTHER.jid, mentions: [ME] });
    const sent = bot.client.sent.slice(before).filter(e => e.chatId === GROUP);
    await settle();
    const replies = bot.client.sent.slice(before).filter(e => e.chatId === GROUP);
    assert.equal(replies.length, 1);
    assert.equal(replies[0].content, 'De férias.');
    assert.ok(replies[0].options?.quotedMessageId, 'in a group, on the message that mentioned you');
    assert.ok(sent.length <= 1);

    const OTHER_GROUP = '120363000000000002@g.us';
    await away.change(await away.current(), { config: { groups: [{ id: OTHER_GROUP, name: 'Outro', group: true }] } });
    away.reset();
    before = bot.client.sent.length;
    await bot.reply('@me de novo', { chat: GROUP, de: BELTRANO.jid, mentions: [ME] });
    assert.deepEqual(await sentTo(GROUP, before), [], 'a group out of -groups');

    await away.change(await away.current(), { config: { groups: [], skip: [{ id: BELTRANO.jid, name: 'Beltrano' }] } });
    away.reset();
    before = bot.client.sent.length;
    await from(BELTRANO, 'oi');
    await from(CICLANO, '/ping');
    assert.deepEqual(await sentTo(BELTRANO.jid, before), [], '-skip');
    assert.ok(!(await sentTo(CICLANO.jid, before)).some(s => /De férias/.test(s)), 'a command is not answered by the away');
    const reasons = (await bot.dbAll("SELECT reason FROM away_log WHERE action = 'skipped' ORDER BY id")).map(r => r.reason);
    assert.deepEqual(reasons, ['noMention', 'notListed', 'skip', 'command']);
});

test('URGENT: you are told (WhatsApp, email), the person gets the ack, even inside the hour', async () => {
    await bot.reply('/away Fora. Urgente? Responda URGENTE.', { chat: ME });
    await from(CICLANO, 'oi');
    const before = bot.client.sent.length;
    const mails = emails.length;
    await from(CICLANO, 'é urgente, o servidor caiu');
    await settle();
    assert.match((await sentTo(CICLANO.jid, before))[0], /Avisei agora/);
    const self = bot.client.sent.slice(before).filter(e => e.chatId === ME).map(e => e.content);
    assert.ok(self.some(s => /Urgente na sua ausência[\s\S]*Ciclano Souza[\s\S]*o servidor caiu/.test(s)), 'your private chat');
    assert.ok(emails.slice(mails).some(e => /Urgente: Ciclano Souza/.test(e.subject)), 'the email alert');
    assert.equal((await bot.dbGet('SELECT urgent FROM away_log ORDER BY id DESC LIMIT 1')).urgent, 1);

    // URGENT again (and again) within the hour: no new alert, email nor ack (a stranger cannot flood you with it)
    const again = bot.client.sent.length;
    const mailsAgain = emails.length;
    for (let i = 0; i < 5; i++) await from(CICLANO, 'URGENTE URGENTE');
    await settle();
    assert.deepEqual(await sentTo(CICLANO.jid, again), [], 'no ack, no reply');
    assert.equal(bot.client.sent.slice(again).filter(e => e.chatId === ME).length, 0, 'no alert in your private chat');
    assert.equal(emails.length, mailsAgain, 'no email');
    assert.deepEqual((await bot.dbAll('SELECT action, urgent FROM away_log ORDER BY id DESC LIMIT 5')).map(r => `${r.action}/${r.urgent}`),
        Array(5).fill('silenced/0'), 'kept in the inbox, as silenced');
});

test('-forward: private messages go to whoever covers, with the origin; their reply goes back to the person', async () => {
    await bot.reply('/away Fora.', { chat: ME });
    await bot.reply(`/away -forward ${BELTRANO.jid.split('@')[0]}`, { chat: ME });
    assert.deepEqual((await away.current()).config.forward.map(f => f.id), [BELTRANO.jid]);

    let before = bot.client.sent.length;
    await from(CICLANO, 'preciso do relatório');
    const [got] = await sentTo(BELTRANO.jid, before);
    assert.match(got, /^↪️ \*Ciclano Souza\* \(privado\) · \d\d:\d\d\npreciso do relatório$/);

    const forwarded = bot.client.sent.slice(before).find(e => e.chatId === BELTRANO.jid);
    before = bot.client.sent.length;
    await bot.reply('mando amanhã', { chat: BELTRANO.jid, de: BELTRANO.jid, quoted: { id: { id: forwarded.id?.id ?? forwarded.id }, body: got },
        extras: { _data: { quotedStanzaID: forwarded.id?.id ?? forwarded.id } } });
    assert.ok((await sentTo(CICLANO.jid, before)).includes('mando amanhã'), 'the reply goes back to the person');
});

test('-skip/-every/-digest/-urgent/-forward-only change the period; bad values say why', async () => {
    await bot.reply('/away 05/01 Fora.', { chat: ME });
    const [r] = await bot.reply('/away -every 4h -forward-only urgent -digest end -urgent socorro', { chat: ME });
    assert.match(r, /a cada 4h/);
    const { config } = await away.current();
    assert.equal(config.every, 4 * 3600_000);
    assert.deepEqual(config.forwardOnly, ['urgent']);
    assert.equal(config.digest, 'end');
    assert.equal(away.urgentWord(config), 'SOCORRO');
    assert.ok(away.isUrgent(config, 'Socorro!!'));
    assert.ok(away.isUrgent(config, 'é URGENTE'), 'the words of every language too');
    assert.match((await bot.reply('/away -every sempre', { chat: ME }))[0], /não é um tempo/);
    assert.match((await bot.reply('/away -forward-only tudo', { chat: ME }))[0], /use all, private/);
    assert.equal((await bot.reply('/away -every once', { chat: ME }))[0].includes('período inteiro'), true);
});

test('the period: two dates, a date without a time is midnight, the order and the past are checked', async (t) => {
    const now = new Date('2026-12-17T12:00:00-03:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now });
    const { readPeriod, splitOptions } = require('../src/commands/away');
    const r = readPeriod('20/12 05/01 De férias', now);
    assert.equal(new Date(r.start).toISOString(), '2026-12-20T03:00:00.000Z');
    assert.equal(new Date(r.end).toISOString(), '2027-01-05T03:00:00.000Z');
    assert.equal(r.text, 'De férias');
    assert.equal(readPeriod('17/12 18/12 x', now).start, new Date('2026-12-17T00:00:00-03:00').getTime(), "today's date is today");
    assert.match(readPeriod('05/01 20/12 x', now).error, /antes do início/);
    assert.deepEqual(readPeriod('Hoje não estou', now), { start: null, end: null, text: 'Hoje não estou' }, 'a past "hoje" is text');
    assert.deepEqual(splitOptions('Texto com e-mail -every 1h -skip /A B/ /C/'), { lead: 'Texto com e-mail',
        options: [{ name: 'every', value: '1h' }, { name: 'skip', value: '/A B/ /C/' }] });
});

test('scheduled: no reply before the start; the clock opens it; -off ends it with the summary in your private chat', async (t) => {
    const now = new Date('2026-12-17T12:00:00-03:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now });
    await bot.reply('/away 18/12 20/12 Volto dia 20.', { chat: ME });
    assert.equal(away.stateAt(await away.current()).state, 'scheduled');
    let before = bot.client.sent.length;
    await from(OTHER, 'oi');
    assert.deepEqual(await sentTo(OTHER.jid, before), []);

    t.mock.timers.tick(13 * 3600_000); // 18/12 01:00
    away.reset();
    await away.tick();
    assert.ok((await away.current()).window_at, 'the window is open');
    before = bot.client.sent.length;
    await from(OTHER, 'oi de novo');
    assert.deepEqual(await sentTo(OTHER.jid, before), ['Volto dia 20.']);

    before = bot.client.sent.length;
    assert.ok((await bot.reply('/away -off', { chat: ME })).some(r => /Ausência encerrada/.test(r)));
    const self = bot.client.sent.slice(before).filter(e => e.chatId === ME).map(e => e.content).join('\n');
    assert.match(self, /Você voltou![\s\S]*1 msgs · 👥 1 conversas/);
    assert.equal(await away.current(), null);
    assert.match((await bot.reply('/away -history', { chat: ME }))[0], /Ausências passadas[\s\S]*1 msgs · 🤖 1/);
});

test('-repeat weekdays 19h 8h: answers only inside the window (crossing the night)', async (t) => {
    const thursday19h30 = new Date('2026-12-17T19:30:00-03:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: thursday19h30 });
    await bot.reply('/away -r weekdays 19h 8h Fora do horário, respondo às 8h.', { chat: ME });
    const period = await away.current();
    assert.deepEqual(period.config.repeat, { days: [1, 2, 3, 4, 5], from: 19 * 60, to: 8 * 60 });
    assert.equal(away.stateAt(period, thursday19h30).state, 'on');
    assert.equal(away.stateAt(period, new Date('2026-12-18T07:59:00-03:00').getTime()).state, 'on', 'friday 07:59, the night of thursday');
    assert.equal(away.stateAt(period, new Date('2026-12-18T12:00:00-03:00').getTime()).state, 'off');
    assert.equal(away.stateAt(period, new Date('2026-12-19T21:00:00-03:00').getTime()).state, 'off', 'saturday');
    const before = bot.client.sent.length;
    await from(OTHER, 'oi');
    assert.deepEqual(await sentTo(OTHER.jid, before), ['Fora do horário, respondo às 8h.']);
});

test('-header: the reply (and the urgent ack) start with "🤖 *MENSAGEM AUTOMÁTICA*", a text of yours, or nothing', async () => {
    await bot.reply('/away Fora, {name}.', { chat: ME });
    const [on] = await bot.reply('/away -header on', { chat: ME });
    assert.match(on, /A resposta começa com: 🤖 \*MENSAGEM AUTOMÁTICA\*/);
    let before = bot.client.sent.length;
    await from(CICLANO, 'oi');
    assert.deepEqual(await sentTo(CICLANO.jid, before), ['🤖 *MENSAGEM AUTOMÁTICA*\n\nFora, Ciclano.']);
    const [test] = await bot.reply(`/away -test ${BELTRANO.jid.split('@')[0]}`, { chat: ME });
    assert.match(test, /🤖 \*MENSAGEM AUTOMÁTICA\*\n\nFora, Beltrano\./, '-test shows it too');

    await bot.reply('/away -header ⚠️ Resposta automática', { chat: ME });
    before = bot.client.sent.length;
    await from(BELTRANO, 'URGENTE preciso de você');
    assert.match((await sentTo(BELTRANO.jid, before)).at(-1), /^⚠️ Resposta automática\n\n✅ Avisei agora/);

    const [off] = await bot.reply('/away -header off', { chat: ME });
    assert.match(off, /sem o aviso de mensagem automática/);
    assert.equal((await away.current()).config.header, '');
});

test('-repeat weekend 0h 0h: the whole day, told as such', async () => {
    const [r] = await bot.reply('/away -r weekend 0h 0h Fim de semana, respondo na segunda.', { chat: ME });
    assert.deepEqual((await away.current()).config.repeat, { days: [0, 6], from: 0, to: 0 });
    assert.match(r, /o dia todo/);
});

test('-repeat on a period whose hours never meet it: refused, the period stays as it was', async (t) => {
    const at0835 = new Date('2026-12-18T08:35:00-03:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: at0835 });
    await away.create({ start: at0835, end: at0835 + 5 * 60_000, text: 'Fora.' });
    const [r] = await bot.reply('/away -r daily 19h 8h', { chat: ME });
    assert.match(r, /A repetição nunca cai dentro do período/);
    assert.equal((await away.current()).config.repeat, null);
});

test('-inbox lists every message by conversation; -test shows what someone would get', async () => {
    await bot.reply('/away Fora, {name}.', { chat: ME });
    await from(CICLANO, 'primeira');
    await from(CICLANO, 'segunda');
    await bot.reply('no grupo sem menção', { chat: GROUP, de: OTHER.jid });
    await settle();
    const [list] = await bot.reply('/away -inbox', { chat: ME });
    assert.match(list, /O que chegou\* \(2 conversas\)\n1\. 💬 Ciclano Souza · 2 msgs — "segunda"\n2\. 👥 .+ · 1 msg, sem menção/);
    const [one] = await bot.reply('/away -inbox 1', { chat: ME });
    assert.match(one, /🤖 .*primeira\n⏭️ .*segunda/);

    const [test1] = await bot.reply(`/away -test ${BELTRANO.jid.split('@')[0]}`, { chat: ME });
    assert.match(test1, /Beltrano\* receberia agora:\n\nFora, Beltrano\./);
    const [test2] = await bot.reply(`/away -test ${CICLANO.jid.split('@')[0]}`, { chat: ME });
    assert.match(test2, /foi respondida há pouco: a próxima resposta sai/);
});

test('the digest: one card with the counts, the urgent first and each conversation; the daily one at digestHour', async (t) => {
    const now = new Date('2026-12-17T12:00:00-03:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now });
    await bot.setSetting('away.digestAi', false);
    await bot.reply('/away 05/01 Fora.', { chat: ME });
    await from(CICLANO, 'oi');
    await from(OTHER, 'URGENTE: me liga');
    await bot.reply('papo do grupo', { chat: GROUP, de: BELTRANO.jid });
    await settle();
    const d = await away.digest(await away.current(), { now });
    assert.match(d.text, /^🏖️ Ausência · dia 1 · volta 05\/01\n💬 3 msgs · 👥 3 conversas · 📣 0 · 🚨 1\n\n🚨 URGENTE\n• .+ — "URGENTE: me liga"\n\n🚨 /);
    assert.match(d.text, /💬 Ciclano Souza · 1 msg\n   Ciclano Souza: oi/);
    assert.match(d.text, /👥 .+ · 1 msg, sem menção/);
    assert.match(d.html, /<meta name="color-scheme" content="light dark">/);

    const mails = emails.length;
    t.mock.timers.tick(7.5 * 3600_000); // 19:30
    await away.tick();
    const daily = emails.slice(mails).find(e => /Ausência · dia 1/.test(e.subject));
    assert.ok(daily, 'the daily digest at 19h');
    assert.match(daily.html, /Frase42/, 'the anti-phishing phrase in the HTML');
    await away.tick();
    assert.equal(emails.slice(mails).filter(e => /Ausência · dia/.test(e.subject)).length, 1, 'once a day');
});

test('-about: your about changes while on, and comes back at the end', async () => {
    bot.client.about = 'Meu recado';
    const statuses = [];
    bot.client.setStatus = async (text) => { statuses.push(text); };
    const own = bot.client.contacts.get(ME);
    if (own) own.getAbout = async () => 'Meu recado';
    else bot.createContact(ME, 'Dono');
    const contact = bot.client.contacts.get(ME);
    contact.getAbout = async () => 'Meu recado';
    await bot.reply('/away 05/01 Fora.', { chat: ME });
    await bot.reply('/away -about 🏖️ De férias até {until}', { chat: ME });
    // the about is set when the window opens: end and start again with it
    const period = await away.current();
    await away.create({ start: null, end: period.end_at, text: period.text, config: { about: '🏖️ De férias até {until}' } });
    assert.match(statuses.at(-1), /^🏖️ De férias até \w+ 05\/01/);
    await bot.reply('/away -off', { chat: ME });
    assert.equal(statuses.at(-1), 'Meu recado');
});

test('/calendar: a vacation event gets the /away ready with its dates; any other event, nothing', () => {
    const now = new Date('2026-12-17T12:00:00-03:00').getTime();
    const tip = away.calendarTip({ summary: 'Férias em família', allDay: true, startDate: '2026-12-20', endDate: '2027-01-05' }, now);
    assert.equal(tip, '🏖️ De férias? A resposta automática, pronta:\n/away 20/12 05/01 Estou de férias, volto {return}. Urgente? Responda URGENTE.');
    assert.equal(away.calendarTip({ summary: 'Dentista', allDay: true, startDate: '2026-12-20', endDate: '2026-12-21' }, now), null);
    assert.equal(away.calendarTip({ summary: 'Viagem', allDay: false, start: now - 3 * 86_400_000, end: now - 86_400_000 }, now), null, 'already over');
});

test('the inbox of the web: the search takes % and _ as plain text; a chat never saved in the history has no 💬', async () => {
    const period = await away.create({ end: Date.now() + 86_400_000, text: 'Fora.' });
    const add = (chat, preview) => bot.dbRun(`INSERT INTO away_log (period_id, at, chat_id, chat_name, is_group, kind, sender, sender_name, preview,
        action) VALUES (?, ?, ?, 'X', 0, 'private', ?, 'X', ?, 'replied')`, [period.id, Date.now(), chat, chat.split('@')[0], preview]);
    await add(CICLANO.jid, 'desconto de 50% hoje');
    await add(BELTRANO.jid, 'desconto de 50 reais');
    await bot.dbRun("INSERT INTO messages (id, chat_id, body, timestamp) VALUES ('h1', ?, 'oi', ?)", [CICLANO.jid, Math.floor(Date.now() / 1000)]);
    const found = await away.inbox(period.id, { q: '50%' });
    assert.deepEqual(found.map(c => c.chat), [CICLANO.jid]);
    const all = await away.inbox(period.id);
    assert.deepEqual(Object.fromEntries(all.map(c => [c.chat, c.inHistory])), { [CICLANO.jid]: true, [BELTRANO.jid]: false });
});

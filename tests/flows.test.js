/*
 * The automatic service (src/flows): a conversation through the menus and questions, the invalid answers, the
 * shortcuts, the opt-out, a human with the bridge (the agent's reply goes to the customer), a rule flow, the
 * conditions, the expiry, a poll menu, the AI step, the webhook (HMAC), the simulator, the statistics and /flow.
 */
const bot = require('./helpers/bot');

const crypto = require('crypto');
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network } = bot;
const store = bot.src('flows/store');
const engine = bot.src('flows/engine');
const { flowStats } = bot.src('flows/stats');
const { templates } = bot.src('flows/templates');

const OWNER = bot.client.info.wid._serialized;
const CUSTOMER = '5521977776666@c.us';
const AGENT = '5521955554444@c.us';

beforeEach(async () => {
    await bot.restart();
    await bot.setSetting('flows.typingMs', 0);
    await bot.setSetting('flows.maxPerMinute', 60);
    engine.reset();
    bot.createContact(CUSTOMER, 'Carlos Souza');
    bot.createContact(AGENT, 'Ana Atendente');
});

// The customer writes in the private chat with the bot: what the bot sent back (texts)
const say = async (text, { from = CUSTOMER, quoted = null, expectedError = false } = {}) =>
    (await bot.deliver(bot.createMessage({ text, chat: from, de: from, quoted }), { expectedError })).map(e => e.text);

const SALES = {
    mode: 'conversation', start: 'welcome',
    trigger: { keywords: ['oi', 'orçamento'], where: 'private' },
    nodes: [
        { id: 'welcome', kind: 'message', text: 'Olá {first_name}!', next: 'menu' },
        { id: 'menu', kind: 'menu', text: 'Escolha:', style: 'numbers', var: 'interest', options: [
            { label: 'Comprar', synonyms: 'compra, buy', next: 'name' },
            { label: 'Suporte', next: 'agent' }
        ] },
        { id: 'name', kind: 'question', text: 'Seu e-mail?', var: 'email', validate: 'email', next: 'lead' },
        { id: 'lead', kind: 'action', action: 'lead', next: 'bye' },
        { id: 'bye', kind: 'end', text: 'Obrigado! Vamos mandar para {var.email}.' },
        { id: 'agent', kind: 'action', action: 'human', text: 'Chamando um atendente.', to: [{ id: AGENT, name: 'Ana' }], bridge: true }
    ]
};

// What the bot sent (the raw sends have no .text: bot.text reads it)
const textOf = (e) => (e ? bot.text(e.content, e.options) : undefined);
const lastSent = () => textOf(bot.client.sent.at(-1));

const addFlow = (definition, o = {}) => store.insertFlow({ name: o.name ?? 'Vendas', enabled: o.enabled ?? true, priority: o.priority ?? 100, definition });

describe('a conversation', () => {
    test('trigger, menu (by number and by synonym), a checked question, the lead and the end', async () => {
        const flow = await addFlow(SALES);
        assert.deepEqual(await say('bom dia'), [], 'no trigger word: nothing');
        assert.deepEqual(await say('Oi, tudo bem?'), ['Olá Carlos!', 'Escolha:\n\n*1.* Comprar\n*2.* Suporte']);
        assert.deepEqual(await say('3'), ['Não entendi. Escolha uma das opções:', 'Escolha:\n\n*1.* Comprar\n*2.* Suporte']);
        assert.deepEqual(await say('quero uma compra'), ['Seu e-mail?'], 'the synonym');
        assert.deepEqual(await say('carlos@'), ['Isso não parece certo. Pode mandar de novo?']);
        assert.deepEqual(await say('Carlos@Example.com'), ['Obrigado! Vamos mandar para carlos@example.com.']);

        const [lead] = await store.leadsOf(flow.id);
        assert.deepEqual([lead.name, lead.data.email, lead.data.interest], ['Carlos Souza', 'carlos@example.com', 'Comprar']);
        assert.equal(await store.sessionOf(CUSTOMER), null, 'the session ended');
        assert.deepEqual(await say('tudo certo'), [], 'after the end, a message without the trigger is free');

        const s = await flowStats(flow, 7);
        assert.deepEqual([s.totals.started, s.totals.ended, s.totals.leads], [1, 1, 1]);
        assert.deepEqual(s.options[0].options, [{ label: 'Comprar', n: 1 }]);
        assert.equal(s.funnel.find(n => n.id === 'menu').invalid, 1);
        assert.equal(s.funnel.find(n => n.id === 'bye').reached, 1);
    });

    test('three invalid answers hand over to a human; # and 0 and sair are shortcuts', async () => {
        await addFlow({ ...SALES, nodes: SALES.nodes.map(n => (n.id === 'agent' ? { ...n, bridge: false } : n)) });
        await say('oi');
        await say('x');
        await say('y');
        const third = await say('z');
        assert.deepEqual(third, ['Chamando um atendente.', lastSent()]);
        assert.equal(bot.client.sent.at(-1).chatId, AGENT);
        assert.match(lastSent(), /Alguém quer falar com um humano[\s\S]*Carlos Souza \(\+5521977776666\)/);
        assert.equal((await store.sessionOf(CUSTOMER)).status, 'human');
        assert.deepEqual(await say('alô?'), [], 'with a human, the bot stays quiet');

        await bot.dbRun("UPDATE flow_sessions SET status = 'ended'");
        await say('oi');
        assert.deepEqual(await say('0'), ['Olá Carlos!', 'Escolha:\n\n*1.* Comprar\n*2.* Suporte'], '0: the menu again');
        assert.deepEqual(await say('sair'), ['👋 Encerrado. Se precisar, é só escrever.']);
        assert.equal(await store.sessionOf(CUSTOMER), null);
        await say('oi');
        assert.deepEqual((await say('#'))[0], 'Chamando um atendente.', '#: the first human action');
    });

    test('parar opts out for good, until /flow -reset', async () => {
        await addFlow(SALES);
        await say('oi');
        assert.deepEqual(await say('PARAR'), ['🔕 Pronto: você não vai mais receber estas mensagens automáticas.']);
        assert.deepEqual(await say('oi'), [], 'no flow starts again');
        assert.match((await bot.reply('/flow -reset +5521977776666', { chat: OWNER }))[0], /parar" desfeito/);
        assert.equal((await say('oi'))[0], 'Olá Carlos!');
    });

    test('an admin runs /flow, tests in their own private chat, but never undoes a stop', async () => {
        const flow = await addFlow(SALES);
        await bot.setSetting('bot.admins', ['5521977776666']);
        try {
            assert.match((await bot.reply('/flow -l', { chat: CUSTOMER, de: CUSTOMER }))[0], /Vendas/);
            assert.match((await bot.reply('/flow -reset +5521977776666', { chat: CUSTOMER, de: CUSTOMER }))[0], /dono/i);
            await bot.reply(`/flow -test #${flow.id}`, { chat: CUSTOMER, de: CUSTOMER });
            const session = await store.sessionOf(CUSTOMER);
            assert.ok(session?.test, 'the test runs in the admin\'s chat');
            assert.equal(await store.sessionOf(bot.client.info.wid._serialized), null, 'never in the owner\'s');
        } finally {
            await bot.setSetting('bot.admins', []);
        }
    });

    test('a +1 customer asks for a human: the notice to the +55 agent is in Portuguese, the bot in English', async () => {
        await bot.setSetting('zapbot.lang', 'en_US');
        await bot.setSetting('zapbot.lang.byCountry', true);
        const US = '14155550100@c.us';
        bot.createContact(US, 'John Smith');
        await addFlow(SALES);
        await say('oi', { from: US });
        await say('2', { from: US });
        const notice = bot.client.sent.filter(e => e.chatId === AGENT).map(textOf)[0] ?? '';
        const { catalogs } = bot.src('i18n');
        assert.ok(notice.startsWith(catalogs.pt_BR['flows.humanNotice']), notice);
    });

    test('you and the admins never fall into a flow; a flooding chat is ignored', async () => {
        await addFlow({ ...SALES, trigger: { any: true, where: 'both' }, settings: { groupsOptIn: true }, nodes: SALES.nodes.map(x => (x.id === 'menu' ? { ...x, maxInvalid: 100 } : x)) });
        assert.deepEqual((await bot.deliver(bot.createMessage({ text: 'oi', chat: OWNER }))).length, 0, 'you');
        await bot.setSetting('bot.admins', ['5521977776666']);
        assert.deepEqual(await say('oi'), [], 'an admin');
        await bot.setSetting('bot.admins', []);
        assert.equal((await say('oi'))[0], 'Olá Carlos!');
        for (let i = 0; i < 31; i++) await say(`x${i}`);
        assert.equal((await store.sessionOf(CUSTOMER)).status, 'active');
        const before = bot.client.sent.length;
        await say('1');
        assert.equal(bot.client.sent.length, before, 'more than 30 in a minute: ignored');
    });
});

describe('a human with the bridge', () => {
    test("the customer's messages go to the agents; a reply of one goes back; the first takes it; #fim closes", async () => {
        await addFlow({ ...SALES, nodes: SALES.nodes.map(n => (n.id === 'agent' ? { ...n, to: [{ id: AGENT, name: 'Ana' }, { id: OWNER, name: 'Você' }] } : n)) });
        await say('oi');
        await say('2');
        const relayed = await say('meu pedido não chegou');
        assert.deepEqual(relayed.map(t => t.split('\n')[0]), ['💬 *Carlos Souza* (+5521977776666):', '💬 *Carlos Souza* (+5521977776666):']);
        const toAgent = bot.client.sent.filter(s => s.chatId === AGENT).at(-1);
        assert.match(textOf(toAgent), /meu pedido não chegou/);

        // the agent replies to the mirrored message: it goes to the customer through the bot
        const sent = await say('Vou verificar, Carlos!', { from: AGENT, quoted: { id: { _serialized: toAgent.id._serialized } } });
        const toCustomer = bot.client.sent.filter(s => s.chatId === CUSTOMER).at(-1);
        assert.equal(textOf(toCustomer), 'Vou verificar, Carlos!');
        assert.ok(sent.some(t => /Ana Atendente assumiu a conversa com Carlos Souza/.test(t)), 'the other agents are told');

        // you, the other agent, cannot answer anymore
        const toOwner = bot.client.sent.filter(s => s.chatId === OWNER && /meu pedido/.test(textOf(s))).at(-1);
        assert.match((await bot.deliver(bot.createMessage({ text: 'eu respondo', chat: OWNER, quoted: { id: { _serialized: toOwner.id._serialized } } })))[0].text, /Ana Atendente já assumiu/);

        await say('#fim', { from: AGENT, quoted: { id: { _serialized: toAgent.id._serialized } } });
        assert.match(textOf(bot.client.sent.filter(s => s.chatId === CUSTOMER).at(-1)), /atendimento foi encerrado/);
        assert.equal(await store.sessionOf(CUSTOMER), null);
        assert.deepEqual(await store.bridgesOf(CUSTOMER), []);
    });
});

describe('rules and conditions', () => {
    test('a rule flow runs at once on each match, without a session (notify, tag)', async () => {
        await addFlow({ mode: 'rule', start: 'tag', trigger: { keywords: ['boleto'], where: 'private' }, nodes: [
            { id: 'tag', kind: 'action', action: 'tag', tags: 'Financeiro', next: 'warn' },
            { id: 'warn', kind: 'action', action: 'notify', text: '💸 {name} falou de boleto', to: [] }
        ] }, { name: 'Boletos' });
        assert.deepEqual(await say('cadê meu boleto?'), ['💸 Carlos Souza falou de boleto']);
        assert.equal(bot.client.sent.at(-1).chatId, OWNER);
        assert.deepEqual(await store.tagsOf(CUSTOMER), ['financeiro']);
        assert.equal(await store.sessionOf(CUSTOMER), null);
    });

    test('a condition by variable and by tag; set', async () => {
        await store.addTags(CUSTOMER, ['vip']);
        await addFlow({ start: 'q', trigger: { any: true }, nodes: [
            { id: 'q', kind: 'question', text: 'Quantos?', var: 'n', validate: 'number', next: 'c' },
            { id: 'c', kind: 'condition', rules: [{ kind: 'var', var: 'n', op: 'gt', value: '10', next: 'big' }, { kind: 'tag', tag: 'vip', next: 'vip' }], else: 'small' },
            { id: 'big', kind: 'end', text: 'Atacado' },
            { id: 'vip', kind: 'action', action: 'set', var: 'desc', value: '10% para {first_name}', next: 'vipEnd' },
            { id: 'vipEnd', kind: 'end', text: 'VIP: {var.desc}' },
            { id: 'small', kind: 'end', text: 'Varejo' }
        ] });
        await say('olá');
        assert.deepEqual(await say('50'), ['Atacado']);
        await say('olá');
        assert.deepEqual(await say('2'), ['VIP: 10% para Carlos']);
    });
});

describe('expiry, polls, AI, webhook', () => {
    test('a session without an answer expires, with the message', async () => {
        await addFlow(SALES);
        await say('oi');
        await engine.checkExpired(Date.now() + 31 * 60_000);
        assert.match(lastSent(), /encerrado por falta de resposta/);
        assert.equal((await bot.dbGet('SELECT status FROM flow_sessions')).status, 'expired');
    });

    test('a menu as a WhatsApp poll: the vote is the answer', async () => {
        await addFlow({ start: 'm', trigger: { any: true }, nodes: [
            { id: 'm', kind: 'menu', text: 'Qual?', style: 'poll', options: [{ label: 'Pizza', next: 'p' }, { label: 'Sushi', next: 's' }] },
            { id: 'p', kind: 'end', text: '🍕' }, { id: 's', kind: 'end', text: '🍣' }
        ] });
        await say('oi');
        const poll = bot.client.sent.at(-1);
        assert.equal(poll.content.pollName, 'Qual?');
        await engine.handleVote({ parentMessage: { id: poll.id }, selectedOptions: [{ name: 'Sushi' }], voter: CUSTOMER });
        assert.equal(lastSent(), '🍣');
    });

    test('the AI step answers from the prompt and leaves with the exit word', async () => {
        await bot.setSetting('gpt.api.key', 'sk-test');
        let asked = null;
        network.responder('post', 'api.openai.com', (url, cfg) => {
            asked = cfg.body;
            return { choices: [{ message: { content: 'Entregamos em 3 dias.' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
        });
        await addFlow({ start: 'ai', trigger: { any: true }, nodes: [
            { id: 'ai', kind: 'ai', text: 'Pergunte!', prompt: 'Você é a loja.', faq: 'Entrega: 3 dias.', exitWords: '#humano', onExit: 'bye', next: 'bye', maxTurns: 3 },
            { id: 'bye', kind: 'end', text: 'Tchau' }
        ] });
        assert.deepEqual(await say('oi'), ['Pergunte!']);
        assert.deepEqual(await say('qual o prazo?'), ['Entregamos em 3 dias.']);
        assert.match(asked.messages[0].content, /Você é a loja\.[\s\S]*Entrega: 3 dias\./);
        assert.match(asked.messages[1].content, /Customer: qual o prazo\?/);
        assert.deepEqual(await say('#humano'), ['Tchau']);
    });

    test('the webhook: a POST signed with HMAC; its answer sets variables and replies', async () => {
        await bot.setSetting('flows.webhookSecret', 'segredo');
        let got = null;
        network.responder('post', '1.1.1.1', (url, cfg) => {
            got = cfg;
            return { vars: { status: 'pago' }, reply: 'Pagamento confirmado ✅' };
        });
        await addFlow({ start: 'q', trigger: { any: true }, nodes: [
            { id: 'q', kind: 'question', text: 'Pedido?', var: 'order', validate: 'number', next: 'hook' },
            { id: 'hook', kind: 'action', action: 'webhook', url: 'https://1.1.1.1/hook', next: 'end' },
            { id: 'end', kind: 'end', text: 'Status: {var.status}' }
        ] });
        await say('oi');
        assert.deepEqual(await say('123'), ['Pagamento confirmado ✅', 'Status: pago']);
        const body = JSON.parse(got.body);
        assert.deepEqual([body.vars.order, body.number], ['123', '5521977776666']);
        assert.equal(got.headers['X-ZapBot-Signature'], `sha256=${crypto.createHmac('sha256', 'segredo').update(got.body).digest('hex')}`);
    });
});

describe('the simulator, the models, the check', () => {
    test('the simulator runs a draft without sending anything; the outside actions are notes', async () => {
        const before = bot.client.sent.length;
        let r = await engine.simulate({ definition: SALES, key: 't', reset: true });
        assert.deepEqual(r.replies.map(x => x.text), ['Olá Cliente!', 'Escolha:\n\n*1.* Comprar\n*2.* Suporte']);
        r = await engine.simulate({ definition: SALES, key: 't', text: '2' });
        assert.match(r.replies[0].note, /um humano seria chamado \(Ana\) 🔁/);
        assert.equal(r.status, 'active');
        assert.equal(bot.client.sent.length, before);
        assert.equal(await bot.dbGet('SELECT COUNT(*) AS n FROM flow_events').then(x => x.n), 0, 'nothing recorded');
    });

    test('every model passes the check; a broken definition says why', async () => {
        for (const t of templates()) assert.deepEqual(engine.problems(t.definition), [], t.key);
        const problems = engine.problems({ start: 'x', nodes: [{ id: 'a', kind: 'menu', options: [], next: 'nope' }] });
        assert.ok(problems.some(p => /primeira etapa/.test(p)));
        assert.ok(problems.some(p => /não tem nenhuma opção/.test(p)));
        assert.ok(problems.some(p => /"nope", que não existe/.test(p)));
    });
});

describe('one flow on at a time; the direct contacts', () => {
    test('turning one on turns the others off, and /flow -on says which', async () => {
        const a = await addFlow(SALES, { name: 'Vendas' });
        const b = await addFlow(SALES, { name: 'Suporte', enabled: false });
        const r = await store.updateFlow(b.id, { enabled: true });
        assert.deepEqual(r.turnedOff, ['Vendas']);
        assert.equal((await store.getFlow(a.id)).enabled, false);
        assert.deepEqual((await store.updateFlow(b.id, { enabled: true })).turnedOff, [], 'already alone');
        const reply = (await bot.reply(`/flow -on #${a.id}`, { chat: OWNER }))[0];
        assert.match(reply, /🟢 Fluxo "Vendas" ligado\.\n⚪ Só um fluxo fica ligado por vez; desliguei: "Suporte"\./);
        assert.deepEqual((await store.listFlows()).filter(f => f.enabled).map(f => f.name), ['Vendas']);
    });

    test('a direct contact never falls into a flow; the log says which one; -direct gives them back', async () => {
        await addFlow(SALES);
        assert.match((await bot.reply('/flow +direct', { chat: OWNER }))[0], /Nenhum contato direto/);
        assert.match((await bot.reply('/flow +direct +5521977776666', { chat: OWNER }))[0], /📵 \+5521977776666 \(Carlos Souza\) agora é contato direto/);
        assert.deepEqual(bot.getSetting('flows.direct'), ['5521977776666']);
        const before = bot.logs.length;
        assert.deepEqual(await say('oi'), [], 'no flow for them');
        assert.ok(bot.logs.slice(before).some(l => /Seu contato Carlos Souza \(\+55\d*\**\d*\) está na lista de contato direto\. Ignorando o fluxo "Vendas"/.test(l)),
            bot.logs.slice(before).join('\n'));
        assert.match((await bot.reply('/flow +d list', { chat: OWNER }))[0], /Contatos diretos[\s\S]*• \+5521977776666 \(Carlos Souza\)/);
        assert.match((await bot.reply('/flow +direct 5521977776666', { chat: OWNER }))[0], /já é contato direto/);
        assert.match((await bot.reply('/flow -direct +5521977776666', { chat: OWNER }))[0], /não é mais contato direto/);
        assert.match((await bot.reply('/flow -direct +5521977776666', { chat: OWNER }))[0], /não é contato direto/);
        assert.equal((await say('oi'))[0], 'Olá Carlos!');
    });
});

describe('/flow', () => {
    test('-l, -off/-on, -test in your private chat, -stats, -q and -close', async () => {
        assert.match((await bot.reply('/flow', { chat: OWNER }))[0], /Nenhum fluxo ainda/);
        const flow = await addFlow(SALES);
        assert.match((await bot.reply('/flow -l', { chat: OWNER }))[0], /🟢 \*#\d+ Vendas\*\n {3}🎯 "oi", "orçamento"/);
        assert.match((await bot.reply('/flow -off vendas', { chat: OWNER }))[0], /desligado/);
        assert.deepEqual(await say('oi'), [], 'off: no start');
        await bot.reply('/flow -on #' + flow.id, { chat: OWNER });

        const test = await bot.reply('/flow -test Vendas', { chat: OWNER });
        assert.deepEqual(test, ['🧪 Testando "Vendas" aqui: responda como um cliente responderia. "sair" encerra.', 'Olá Dono!', 'Escolha:\n\n*1.* Comprar\n*2.* Suporte']);
        assert.deepEqual((await bot.deliver(bot.createMessage({ text: '1', chat: OWNER }))).map(e => e.text), ['Seu e-mail?']);
        assert.equal((await flowStats(flow, 7)).totals.started, 0, 'a test never counts');

        await say('oi');
        await say('2');
        assert.match((await bot.reply('/flow -q', { chat: OWNER }))[0], /Com um humano agora[\s\S]*Carlos Souza\* \(\+5521977776666\) · Vendas/);
        assert.match((await bot.reply('/flow -stats Vendas', { chat: OWNER }))[0], /📊 \*Vendas\* · últimos 7 dias[\s\S]*💬 1 conversas[\s\S]*• Suporte: 1/);
        assert.match((await bot.reply('/flow -close +5521977776666', { chat: OWNER }))[0], /foi encerrada/);
        assert.equal(await store.sessionOf(CUSTOMER), null);
    });
});

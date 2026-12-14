/*
 * Flows in the web (src/web/flows.js, the /api/flows routes): a flow from a model, the list, save with the check,
 * on/off, duplicate, export and import, the simulator, a file for a step (upload and back), the statistics, the
 * conversations, the leads CSV, the queue (end a conversation) and delete.
 */
const bot = require('./helpers/bot');

const { test, before, after, beforeEach, describe } = require('node:test');
const assert = require('node:assert/strict');

const { createServer, resetWeb } = bot.src('web/server');
const store = bot.src('flows/store');
const engine = bot.src('flows/engine');

const USER = 'jorge.admin';
const PASSWORD = 'uma-senha-bem-longa';
const CUSTOMER = '5521977776666@c.us';

let server;
let base;
let cookie;

before(async () => {
    server = createServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(r => server.close(r)));

beforeEach(async () => {
    await bot.restart();
    resetWeb();
    engine.reset();
    await bot.setSetting('flows.typingMs', 0);
    await bot.setSetting('zapbot.web.login', USER);
    await bot.setSetting('zapbot.web.password', PASSWORD);
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: USER, password: PASSWORD }) });
    cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

const get = (route) => fetch(base + route, { headers: { cookie } });
const json = async (route) => (await get(route)).json();
const manage = async (body) => {
    const r = await fetch(`${base}/api/manage`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ section: 'flow', ...body }) });
    return { status: r.status, ...(await r.json()) };
};

describe('/api/flows', () => {
    test('a flow from a model: off, listed with the counters, the models and the queue', async () => {
        const added = await manage({ op: 'add', template: 'sales', name: 'Vendas' });
        assert.equal(added.status, 200);
        const list = await json('/api/flows');
        assert.deepEqual(list.flows.map(f => [f.name, f.enabled, f.mode, f.problems]), [['Vendas', false, 'conversation', []]]);
        assert.deepEqual(list.flows[0].counters, { today: 0, active: 0, human: 0, total: 0 });
        assert.deepEqual(list.templates.map(t => t.key), ['sales', 'support', 'faq', 'afterHours', 'forward', 'mirror', 'pizzeria', 'salon', 'clinic', 'realEstate', 'store']);
        assert.deepEqual(list.queue, []);
        const item = await json(`/api/flows/item?id=${added.id}`);
        assert.equal(item.definition.start, 'welcome');
        assert.equal(item.definition.nodes.find(n => n.id === 'menu').options.length, 3);
    });

    test('save: the check says what is wrong; a repeated or bad id is refused; on/off; duplicate; delete', async () => {
        const { id } = await manage({ op: 'add', name: 'Teste' });
        const broken = { start: 'a', trigger: { any: true }, nodes: [{ id: 'a', kind: 'menu', text: 'x', options: [{ label: 'um', next: 'zz' }] }] };
        const saved = await manage({ op: 'save', id, name: 'Teste 2', priority: 5, definition: broken });
        assert.equal(saved.status, 200);
        assert.match(saved.problems.join(), /"zz", que não existe/);
        assert.match((await manage({ op: 'save', id, definition: { nodes: [{ id: 'a', kind: 'end' }, { id: 'a', kind: 'end' }] } })).error, /repeated id/);
        assert.match((await manage({ op: 'save', id, definition: { nodes: [{ id: 'a b!', kind: 'end' }] } })).error, /invalid or repeated id/);
        assert.equal((await manage({ op: 'toggle', id })).enabled, true);
        const copy = await manage({ op: 'duplicate', id });
        const names = (await json('/api/flows')).flows.map(f => [f.name, f.priority, f.enabled]);
        assert.deepEqual(names, [['Teste 2', 5, true], ['Teste 2 (2)', 5, false]]);
        await manage({ op: 'delete', id: copy.id });
        assert.equal((await json('/api/flows')).flows.length, 1);
        assert.equal((await get('/api/flows/item?id=999')).status, 404);
    });

    test('export and import (only a ZapBot flow)', async () => {
        const { id } = await manage({ op: 'add', template: 'support', name: 'Suporte' });
        const exported = await (await get(`/api/flows/export?id=${id}`)).json();
        assert.equal(exported.zapbotFlow, 1);
        const imported = await manage({ op: 'import', json: JSON.stringify({ ...exported, name: 'Suporte importado' }) });
        assert.equal(imported.status, 200);
        assert.deepEqual((await json(`/api/flows/item?id=${imported.id}`)).definition, exported.definition);
        assert.match((await manage({ op: 'import', json: '{"a":1}' })).error, /not a ZapBot flow/);
        assert.match((await manage({ op: 'import', json: 'xx' })).error, /not a JSON/);
    });

    test('the simulator runs the draft (not saved yet); nothing is sent', async () => {
        const { id } = await manage({ op: 'add', template: 'sales', name: 'Vendas' });
        const draft = (await json(`/api/flows/item?id=${id}`)).definition;
        draft.nodes.find(n => n.id === 'welcome').text = 'Oi do rascunho, {first_name}!';
        const before = bot.client.sent.length;
        let r = await manage({ op: 'simulate', id, key: 'k', definition: draft, reset: true });
        assert.equal(r.replies[0].text, 'Oi do rascunho, Cliente!');
        r = await manage({ op: 'simulate', id, key: 'k', definition: draft, text: '2' });
        assert.deepEqual([r.replies[0].text, r.vars.interest], ['Qual é o seu nome?', 'Um orçamento']);
        assert.equal(bot.client.sent.length, before);
    });

    test('a file for a step: upload, served back; a type flows do not send is refused', async () => {
        const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
        const up = await fetch(`${base}/api/flows/upload?name=catalogo.png&mime=image/png`, { method: 'POST', headers: { cookie, 'X-Zapbot-Upload': '1', 'Content-Type': 'application/octet-stream' }, body: png });
        const media = await up.json();
        assert.equal(up.status, 200);
        assert.match(media.id, /^[a-f0-9]{24}$/);
        const back = await get(`/api/flows/media?id=${media.id}`);
        assert.equal(back.headers.get('content-type'), 'image/png');
        assert.deepEqual(Buffer.from(await back.arrayBuffer()), png);
        const bad = await fetch(`${base}/api/flows/upload?name=x.exe&mime=application/x-msdownload`, { method: 'POST', headers: { cookie, 'X-Zapbot-Upload': '1' }, body: png });
        assert.equal(bad.status, 400);
        assert.equal((await fetch(`${base}/api/flows/upload?name=a.png&mime=image/png`, { method: 'POST', headers: { cookie }, body: png })).status, 400, 'without the custom header');
        assert.equal((await get('/api/flows/media?id=../../etc/passwd')).status, 404);
        assert.deepEqual((await json('/api/flows')).media.map(m => m.name), ['catalogo.png']);
    });

    test('one on at a time: the toggle says which it turned off; the direct contacts from the page', async () => {
        const a = await manage({ op: 'add', name: 'A' });
        const b = await manage({ op: 'add', name: 'B' });
        assert.deepEqual((await manage({ op: 'toggle', id: a.id })).turnedOff, []);
        assert.deepEqual((await manage({ op: 'toggle', id: b.id })).turnedOff, ['A']);
        assert.deepEqual((await json('/api/flows')).flows.filter(f => f.enabled).map(f => f.name), ['B']);

        assert.deepEqual((await manage({ op: 'directAdd', people: [{ id: CUSTOMER, name: 'Carlos' }] })).added, ['5521977776666']);
        assert.match((await manage({ op: 'directAdd', people: [{ id: '120363000000000000@g.us', group: true }] })).error, /group/);
        assert.match((await manage({ op: 'directAdd', people: [] })).error, /pick someone/);
        assert.deepEqual((await json('/api/flows')).direct.map(d => d.number), ['5521977776666']);
        await manage({ op: 'directRemove', number: '5521977776666' });
        assert.deepEqual((await json('/api/flows')).direct, []);
    });

    test('a real conversation: the statistics, the conversations with their steps, the leads CSV and the queue', async () => {
        bot.createContact(CUSTOMER, 'Carlos Souza');
        const { id } = await manage({ op: 'add', template: 'sales', name: 'Vendas' });
        await manage({ op: 'toggle', id });
        const say = (text) => bot.deliver(bot.createMessage({ text, chat: CUSTOMER, de: CUSTOMER }));
        await say('oi');
        await say('2');
        await say('Carlos');
        await say('carlos arroba example');
        await say('carlos@example.com');

        const stats = await json(`/api/flows/stats?id=${id}&days=7`);
        assert.deepEqual([stats.totals.started, stats.totals.ended, stats.totals.leads], [1, 1, 1]);
        assert.equal(stats.funnel.find(n => n.id === 'email').invalid, 1);
        const { sessions } = await json(`/api/flows/sessions?id=${id}`);
        assert.deepEqual([sessions[0].name, sessions[0].status, sessions[0].vars.email], ['Carlos Souza', 'ended', 'carlos@example.com']);
        const steps = await json(`/api/flows/session?id=${sessions[0].id}`);
        assert.deepEqual(steps.events.map(e => e.kind).slice(0, 3), ['start', 'enter', 'enter']);

        const csv = await (await get(`/api/flows/leads.csv?id=${id}`)).text();
        assert.match(csv, /^date,name,number,chat,email,interest,name\n/);
        assert.match(csv, /,Carlos Souza,5521977776666,5521977776666@c\.us,carlos@example\.com,Um orçamento,Carlos\n$/);

        // the queue: a human, ended from the web
        await say('oi');
        await say('3');
        const queue = (await json('/api/flows')).queue;
        assert.deepEqual([queue[0].name, queue[0].flow, queue[0].agent], ['Carlos Souza', 'Vendas', null]);
        assert.equal((await manage({ op: 'close', session: queue[0].session })).status, 200);
        assert.deepEqual((await json('/api/flows')).queue, []);
        assert.equal(await store.sessionOf(CUSTOMER), null);
    });

    test('a value starting with = in the CSV goes as text (no formula)', async () => {
        const { id } = await manage({ op: 'add', name: 'X' });
        await store.saveLead({ flowId: id, sessionId: 1, chatId: CUSTOMER, name: '=HYPERLINK("x")', number: '1', data: { a: '+1' } });
        const csv = await (await get(`/api/flows/leads.csv?id=${id}`)).text();
        assert.match(csv, /"'=HYPERLINK\(""x""\)",1,.*,'\+1\n$/);
    });

    test('flows.js and app.js share the global scope of the page: no top-level name of one is declared again in the other', () => {
        const fs = require('fs');
        const path = require('path');
        const names = (file) => new Set([...fs.readFileSync(path.join(bot.ROOT, 'src/web/public', file), 'utf8')
            .matchAll(/^(?:async function|function|const|let|class) ([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
        const files = ['app.js', 'flows.js', 'crypto.js'];
        for (const [i, a] of files.entries()) {
            for (const b of files.slice(i + 1)) {
                const theirs = names(b);
                assert.deepEqual([...names(a)].filter(n => theirs.has(n)), [], `${a} × ${b}`);
            }
        }
    });

    test('the page prefetches flows.js and app.js runs it when the Flows screen opens', async () => {
        const html = await (await fetch(`${base}/`)).text();
        assert.match(html, /<link rel="prefetch" href="\/flows\.js\?v=[\w-]+" as="script">/);
        assert.match(await (await fetch(`${base}/app.js`)).text(), /lazyScript\('\/flows\.js'\)\.then\(\(\) => showFlows\(content\)\)/);
        const js = await fetch(`${base}/flows.js`);
        assert.equal(js.status, 200);
        assert.match(await js.text(), /async function showFlows\(content\)/);
    });
});

test('the examples: on the boot each one becomes a flow, off, "🧪 Exemplo ·"; once (one removed does not come back)', async () => {
    const { loadFlowExamples } = bot.src('flows/examples');
    await bot.setSetting('flows.examples', []);
    for (const f of await store.listFlows()) await store.deleteFlow(f.id);

    const created = await loadFlowExamples();
    assert.deepEqual(created, ['pizzeria', 'salon', 'clinic', 'realEstate', 'store']);
    const flows = await store.listFlows();
    assert.equal(flows.length, 5);
    assert.ok(flows.every(f => !f.enabled), 'all off');
    assert.ok(flows.every(f => f.name.startsWith('🧪 Exemplo · ')), flows.map(f => f.name).join(' | '));

    await store.deleteFlow(flows[0].id);
    assert.deepEqual(await loadFlowExamples(), [], 'already created: none again');
    assert.equal((await store.listFlows()).length, 4);
    assert.equal(bot.getSetting('flows.examples').length, 5);
});

test('the examples never share a trigger word (in both languages): one would take the other\'s customers', () => {
    const { examples } = bot.src('flows/examples');
    for (const lang of ['pt_BR', 'en_US']) {
        const seen = new Map();
        for (const e of examples(lang)) {
            for (const word of e.definition.trigger.keywords ?? []) {
                assert.ok(!seen.has(word), `${lang}: "${word}" in ${seen.get(word)} and ${e.key}`);
                seen.set(word, e.key);
            }
        }
    }
});

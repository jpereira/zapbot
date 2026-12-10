/*
 * The automatic service (flows): the engine. docs/flows.md explains it for the user.
 *
 * A message that is not a command goes here (src/events/messages.js) before the /watch rules:
 *   1. a reply of an agent to a mirrored message (the bridge) goes to the customer
 *   2. the customer's messages are copied to the open bridges of the chat (mirror)
 *   3. a chat with an open session: the answer of the node it waits at (or, with a human, silence)
 *   4. the rule flows that match run (forward, notify, tag...), without a session
 *   5. the first conversation flow whose trigger matches opens a session
 * You (fromMe) and the admins never fall into a flow by chance: only /flow -test puts you in one.
 *
 * The same engine runs the simulator of the web: an io that collects what would be sent, and the actions that reach
 * the outside (forward, webhook, notify, human...) only described.
 */

const { MessageMedia, Poll } = require('whatsapp-web.js');

const { client, wasBotText } = require('../client');
const store = require('./store');
const { language, t } = require('../i18n');
const { printError, printInfo } = require('../log');
const { getSetting } = require('../settings');
const { loopGuard } = require('../util/loopGuard');
const { partsInBrasilia } = require('../util/when');
const { regexDangerous } = require('../util/safeRegex');
const { dbGet, dbRun } = require('../db');

const MAX_STEPS = 50;
const KINDS = ['message', 'menu', 'question', 'rating', 'ai', 'condition', 'action', 'end'];
const ACTIONS = ['human', 'tag', 'untag', 'schedule', 'lead', 'webhook', 'command', 'forward', 'mirror', 'notify', 'set'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const plain = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[,\n]/)).map(x => String(x).trim()).filter(Boolean);
const clean = (v) => String(v ?? '').replace(/[{}]/g, '').slice(0, 1000);
const digits = (s) => String(s ?? '').replace(/\D/g, '');

/* the definition */

// A definition always with every field (an imported or old one may lack some)
function normalize(def = {}) {
    const trigger = def.trigger ?? {};
    const settings = def.settings ?? {};
    return {
        mode: def.mode === 'rule' ? 'rule' : 'conversation',
        start: def.start ?? def.nodes?.[0]?.id ?? null,
        trigger: {
            any: Boolean(trigger.any),
            first: Boolean(trigger.first),
            keywords: list(trigger.keywords),
            exact: Boolean(trigger.exact),
            regex: String(trigger.regex ?? ''),
            media: list(trigger.media),
            from: ['any', 'unknown', 'known', 'people'].includes(trigger.from) ? trigger.from : 'any',
            people: Array.isArray(trigger.people) ? trigger.people : [],
            where: ['private', 'groups', 'both'].includes(trigger.where) ? trigger.where : 'private',
            groups: Array.isArray(trigger.groups) ? trigger.groups : [],
            hours: ['always', 'business', 'outside'].includes(trigger.hours) ? trigger.hours : 'always',
            tags: list(trigger.tags)
        },
        settings: {
            expireMinutes: Number(settings.expireMinutes) > 0 ? Number(settings.expireMinutes) : null,
            expireText: String(settings.expireText ?? ''),
            business: {
                days: Array.isArray(settings.business?.days) ? settings.business.days.map(Number) : [1, 2, 3, 4, 5],
                from: settings.business?.from || '09:00',
                to: settings.business?.to || '18:00'
            },
            shortcuts: {
                menu: settings.shortcuts?.menu ?? '0',
                human: settings.shortcuts?.human ?? '#',
                exit: settings.shortcuts?.exit ?? (language() === 'pt_BR' ? 'sair' : 'exit')
            },
            includeAdmins: Boolean(settings.includeAdmins),
            groupsOptIn: Boolean(settings.groupsOptIn)
        },
        nodes: (Array.isArray(def.nodes) ? def.nodes : []).filter(n => n && n.id && KINDS.includes(n.kind))
    };
}

// What is wrong in a definition (the web shows it before saving); empty: fine
function problems(def) {
    const d = normalize(def);
    const ids = new Set(d.nodes.map(n => n.id));
    const out = [];
    if (!d.nodes.length) out.push(t('flows.check.noNodes'));
    else if (!ids.has(d.start)) out.push(t('flows.check.noStart'));
    if (d.trigger.regex && (regexDangerous(d.trigger.regex) || !compileRegex(d.trigger.regex))) out.push(t('flows.check.regex'));
    const target = (node, next, what) => {
        if (next && !ids.has(next) && !['human', 'end'].includes(next)) out.push(t('flows.check.next', { node: node.name || node.id, what, next }));
    };
    for (const n of d.nodes) {
        target(n, n.next, 'next');
        if (n.kind === 'menu') {
            if (!n.options?.length) out.push(t('flows.check.noOptions', { node: n.name || n.id }));
            (n.options ?? []).forEach((o, i) => target(n, o.next, `#${i + 1}`));
            target(n, n.onInvalid, 'invalid');
        }
        if (n.kind === 'question' && !n.var) out.push(t('flows.check.noVar', { node: n.name || n.id }));
        if (n.kind === 'condition') (n.rules ?? []).forEach((r, i) => target(n, r.next, `#${i + 1}`)), target(n, n.else, 'else');
        if (n.kind === 'action' && !ACTIONS.includes(n.action)) out.push(t('flows.check.action', { node: n.name || n.id }));
        if (n.kind === 'ai') target(n, n.onExit, 'exit');
    }
    return out;
}

function compileRegex(text) {
    const m = /^\/([\s\S]+)\/([a-z]*)$/.exec(String(text).trim());
    try {
        return m ? new RegExp(m[1], m[2].replace(/[^imsu]/g, '')) : new RegExp(text, 'i');
    } catch {
        return null;
    }
}

/* time */

function inBusiness(settings, now = Date.now()) {
    const p = partsInBrasilia(now);
    const minutes = p.h * 60 + p.m;
    const at = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
    return settings.business.days.includes(p.week) && minutes >= at(settings.business.from) && minutes < at(settings.business.to);
}

/* templates: {name}, {first_name}, {number}, {flow}, {date}, {time}, {var.x}; a {/command} runs (as you) */

function render(text, ctx) {
    const p = partsInBrasilia(Date.now());
    const two = (n) => String(n).padStart(2, '0');
    const name = ctx.sender?.name || ctx.session?.sender_name || '';
    const values = {
        name, first_name: name.split(/\s+/)[0] || '', number: ctx.sender?.number || '',
        flow: ctx.flow?.name ?? '', date: `${two(p.day)}/${two(p.mes)}/${p.year}`, time: `${two(p.h)}:${two(p.m)}`
    };
    return String(text ?? '').replace(/\{(var\.)?([a-z_][\w]*)\}/gi, (all, isVar, key) => {
        if (isVar) return clean(ctx.session?.vars?.[key] ?? '');
        return key in values ? clean(values[key]) : all;
    });
}

async function renderFull(text, ctx) {
    const once = render(text, ctx);
    if (!once.includes('{/')) return once;
    if (ctx.sim) return once.replace(/\{\/[^}]*\}/g, (m) => `[${m.slice(1, -1)}]`);
    const { assembleText } = require('../textCommands');
    return (await assembleText(once, null, { where: '/flow' }).catch(() => ({ text: once }))).text;
}

/* sending: the real one (typing, a limit per minute) and the simulator's */

const sentPerChat = new Map(); // chatId → [times of the last minute]

function overLimit(chatId) {
    const now = Date.now();
    const times = (sentPerChat.get(chatId) ?? []).filter(x => x > now - 60_000);
    if (times.length >= getSetting('flows.maxPerMinute')) return true;
    times.push(now);
    sentPerChat.set(chatId, times);
    return false;
}

function realIo(chatId) {
    const typing = async () => {
        const ms = getSetting('flows.typingMs');
        if (!ms) return;
        const chat = await client.getChatById(chatId).catch(() => null);
        await chat?.sendStateTyping?.().catch?.(() => {});
        await new Promise(r => setTimeout(r, ms));
    };
    return {
        sim: false,
        async send({ text = '', media = [] }) {
            if (overLimit(chatId)) {
                printInfo(`/flow: ${chatId} reached flows.maxPerMinute; a message was not sent`);
                return [];
            }
            await typing();
            const sent = [];
            const files = [];
            for (const id of media) {
                const m = await store.getMedia(id);
                if (m) files.push(m);
            }
            if (!files.length) {
                if (text) sent.push(await client.sendMessage(chatId, text));
                return sent;
            }
            for (const [i, f] of files.entries()) {
                const content = MessageMedia.fromFilePath(f.file);
                content.mimetype = f.mime;
                content.filename = f.name;
                const options = i === 0 && text ? { caption: text } : {};
                if (!/^(image|video)\//.test(f.mime)) options.sendMediaAsDocument = !/^audio\//.test(f.mime);
                sent.push(await client.sendMessage(chatId, content, options));
            }
            if (text && !/^(image|video)\//.test(files[0].mime)) sent.push(await client.sendMessage(chatId, text));
            return sent;
        },
        async poll(question, options) {
            if (overLimit(chatId)) return null;
            return client.sendMessage(chatId, new Poll(question, options, { allowMultipleAnswers: false }));
        }
    };
}

function simIo() {
    const out = [];
    return {
        sim: true,
        out,
        async send({ text = '', media = [] }) {
            const files = [];
            for (const id of media) {
                const m = await store.getMedia(id);
                if (m) files.push({ id: m.id, name: m.name, mime: m.mime });
            }
            out.push({ text, media: files });
            return [];
        },
        async poll(question, options) {
            out.push({ text: question, poll: options });
            return null;
        },
        note(text) { out.push({ note: text }); }
    };
}

/* events */

const log = (ctx, kind, value = null, nodeId = ctx.session?.node_id ?? null) => (ctx.sim ? Promise.resolve() : store.logEvent({
    flowId: ctx.flow.id, sessionId: ctx.session?.id ?? null, chatId: ctx.chatId, nodeId, kind, value, test: ctx.session?.test
}).catch(err => printError('/flow: event:', err.message)));

/* the nodes */

const nodeOf = (ctx, id) => ctx.def.nodes.find(n => n.id === id) ?? null;

function menuKeys(node) {
    return (node.options ?? []).map((o, i) => (node.style === 'letters' ? LETTERS[i] : String(i + 1)));
}

function menuText(node, ctx) {
    const keys = menuKeys(node);
    const lines = (node.options ?? []).map((o, i) => `*${keys[i]}.* ${render(o.label, ctx)}`);
    return [render(node.text, ctx), lines.join('\n'), node.hint ? render(node.hint, ctx) : ''].filter(Boolean).join('\n\n');
}

// The option the customer meant: its key (1, "a)", "2."), its label or one of its synonyms
function chooseOption(node, input) {
    const value = plain(input).replace(/^(opcao|opção|option)\s+/, '').replace(/[.)\-:\s]+$/, '');
    const keys = menuKeys(node).map(k => k.toLowerCase());
    const byKey = keys.indexOf(value);
    if (byKey >= 0) return byKey;
    const options = node.options ?? [];
    const byLabel = options.findIndex(o => plain(o.label) === value);
    if (byLabel >= 0) return byLabel;
    return options.findIndex(o => list(o.synonyms).some(s => {
        const p = plain(s);
        return p && (value === p || new RegExp(`(^|\\W)${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`).test(value));
    }));
}

const VALIDATORS = {
    text: (v) => (v.trim() ? v.trim() : null),
    number: (v) => (/^-?\d+(?:[.,]\d+)?$/.test(v.trim()) ? v.trim().replace(',', '.') : null),
    email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? v.trim().toLowerCase() : null),
    phone: (v) => (digits(v).length >= 10 && digits(v).length <= 13 ? digits(v) : null),
    cep: (v) => (digits(v).length === 8 ? digits(v).replace(/^(\d{5})(\d{3})$/, '$1-$2') : null),
    cpf: (v) => (digits(v).length === 11 ? digits(v) : null),
    date: (v) => (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(v.trim()) ? v.trim() : null),
    yesno: (v) => {
        const p = plain(v);
        if (/^(s|sim|y|yes|claro|ok)$/.test(p)) return 'yes';
        if (/^(n|nao|no|nope)$/.test(p)) return 'no';
        return null;
    }
};

function validate(node, input) {
    if (node.validate === 'regex') {
        const re = compileRegex(node.regex ?? '');
        return re && !regexDangerous(node.regex ?? '') && re.test(input) ? input.trim() : null;
    }
    return (VALIDATORS[node.validate] ?? VALIDATORS.text)(String(input ?? ''));
}

async function sendText(ctx, text, media = []) {
    const rendered = await renderFull(text, ctx);
    if (!rendered && !media?.length) return [];
    return ctx.io.send({ text: rendered, media: media ?? [] });
}

/*
 * Entering a node: it sends what it has and either waits (an answer) or says the next one.
 * @returns {{ wait: true } | { next: string } | { end: true, text?: string } | { human: true }}
 */
const ENTER = {
    async message(ctx, node) {
        const variants = (node.variants ?? []).filter(v => v && (v.text || v.media?.length));
        let pick = { text: node.text, media: node.media };
        if (variants.length) {
            const i = Math.floor(Math.random() * (variants.length + 1));
            if (i > 0) pick = variants[i - 1];
            ctx.session.vars[`_variant_${node.id}`] = i;
            await log(ctx, 'variant', i, node.id);
        }
        await sendText(ctx, pick.text, pick.media);
        return { next: node.next };
    },
    async menu(ctx, node) {
        if (node.style === 'poll' && (node.options ?? []).length >= 2 && (node.options ?? []).length <= 12) {
            if (node.media?.length) await ctx.io.send({ text: '', media: node.media });
            const sent = await ctx.io.poll(render(node.text, ctx) || '…', (node.options ?? []).map(o => render(o.label, ctx).slice(0, 100)));
            if (sent?.id?._serialized && !ctx.sim) await store.addPoll(sent.id._serialized, ctx.session.id, node.id);
            return { wait: true };
        }
        await sendText(ctx, menuText(node, ctx), node.media);
        return { wait: true };
    },
    async question(ctx, node) {
        await sendText(ctx, node.text, node.media);
        return { wait: true };
    },
    async rating(ctx, node) {
        await sendText(ctx, node.text || t('flows.ratingAsk'), node.media);
        return { wait: true };
    },
    async ai(ctx, node) {
        ctx.session.vars._ai = { turns: 0, history: [] };
        if (node.text) await sendText(ctx, node.text, node.media);
        return { wait: true };
    },
    async condition(ctx, node) {
        for (const rule of node.rules ?? []) {
            if (await matchRule(ctx, rule)) return { next: rule.next };
        }
        return { next: node.else };
    },
    async action(ctx, node) {
        return (ACTION[node.action] ?? (async () => ({ next: node.next })))(ctx, node);
    },
    async end(ctx, node) {
        await sendText(ctx, node.text, node.media);
        return { end: true };
    }
};

async function matchRule(ctx, rule) {
    const vars = ctx.session.vars ?? {};
    switch (rule.kind) {
    case 'var': {
        const v = String(vars[rule.var] ?? '');
        const value = render(rule.value ?? '', ctx);
        switch (rule.op) {
        case 'neq': return plain(v) !== plain(value);
        case 'contains': return plain(v).includes(plain(value));
        case 'regex': { const re = compileRegex(value); return Boolean(re && !regexDangerous(value) && re.test(v)); }
        case 'gt': return Number(v) > Number(value);
        case 'lt': return Number(v) < Number(value);
        case 'empty': return !v.trim();
        case 'filled': return Boolean(v.trim());
        default: return plain(v) === plain(value);
        }
    }
    case 'sender': return senderIn(ctx, rule.people ?? []);
    case 'hours': return (rule.value === 'outside') !== inBusiness(ctx.def.settings);
    case 'seen': return ctx.sim ? false : store.seenFlow(ctx.flow.id, ctx.chatId, ctx.session.id);
    case 'tag': return ctx.sim ? list(vars._tags).includes(rule.tag) : (await store.tagsOf(ctx.chatId)).includes(rule.tag);
    case 'random': return Math.random() * 100 < Number(rule.percent ?? 50);
    default: return false;
    }
}

function senderIn(ctx, people) {
    const mine = [ctx.chatId, ctx.sender?.id, digits(ctx.sender?.number)].filter(Boolean);
    return people.some(p => {
        const id = typeof p === 'string' ? p : p?.id;
        return id && (mine.includes(id) || (digits(id) && digits(id) === digits(ctx.sender?.number)));
    });
}

/* the actions */

const destinations = (node) => (Array.isArray(node.to) ? node.to : []).filter(d => d && (d.id || d.email));
const describe = (ds) => (ds.length ? ds.map(d => d.name || d.email || d.id).join(', ') : t('flows.you'));

// content: a text, a media or a function that writes the text (in each destination's language, not the customer's)
async function sendTo(ds, content, options = {}) {
    const { sendOnDestination } = require('../destinations');
    const { inLanguage, languageOfChat } = require('../i18n');
    const sent = [];
    for (const d of ds.length ? ds : [null]) {
        try {
            if (d?.email && typeof content !== 'string' && typeof content !== 'function') continue;
            const chatId = d?.id || client.info.wid._serialized;
            const body = typeof content === 'function' ? inLanguage(languageOfChat(d?.email ? client.info.wid._serialized : chatId), content) : content;
            const s = d?.email ? await sendOnDestination(d, body) : await client.sendMessage(chatId, body, options);
            if (s) sent.push(s);
        } catch (err) {
            printError(`/flow: could not send to ${d?.name || d?.email || d?.id || 'you'}:`, err.message);
        }
    }
    return sent;
}

function summary(ctx) {
    const vars = Object.entries(ctx.session.vars ?? {}).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `• ${k}: ${clean(v)}`).join('\n');
    return t('flows.summary', { flow: ctx.flow.name, name: ctx.sender?.name || ctx.session.sender_name || '?', number: ctx.sender?.number || '?', vars: vars || '—' });
}

const ACTION = {
    async human(ctx, node) {
        const agents = destinations(node);
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.human', { to: describe(agents), bridge: node.bridge ? '🔁' : '' }));
            await sendText(ctx, node.text || t('flows.humanDefault'));
            return { human: true };
        }
        const hours = Number(node.hours) > 0 ? Number(node.hours) : getSetting('flows.humanHours');
        ctx.session.status = 'human';
        ctx.session.human_until = Date.now() + hours * 3600_000;
        await sendText(ctx, node.text || t('flows.humanDefault'));
        const notice = () => `${t('flows.humanNotice')}\n\n${summary(ctx)}${node.bridge ? `\n\n${t('flows.bridgeHow')}` : ''}`;
        if (node.bridge) {
            const bridge = await store.openBridge({ sessionId: ctx.session.id, flowId: ctx.flow.id, chatId: ctx.chatId, customerName: ctx.sender?.name, agents, mode: 'bridge' });
            for (const s of await sendTo(agents, notice)) await store.addRelay(s?.id?._serialized, bridge.id);
        } else {
            await sendTo(agents, notice);
        }
        await log(ctx, 'human', describe(agents), node.id);
        return { human: true };
    },
    async tag(ctx, node) {
        const tags = list(node.tags).map(x => x.toLowerCase());
        if (ctx.sim) ctx.session.vars._tags = [...new Set([...list(ctx.session.vars._tags), ...tags])].join(',');
        else await store.addTags(ctx.chatId, tags);
        await log(ctx, 'tag', tags.join(','), node.id);
        return { next: node.next };
    },
    async untag(ctx, node) {
        const tags = list(node.tags).map(x => x.toLowerCase());
        if (ctx.sim) ctx.session.vars._tags = list(ctx.session.vars._tags).filter(x => !tags.includes(x)).join(',');
        else await store.removeTags(ctx.chatId, tags);
        return { next: node.next };
    },
    async set(ctx, node) {
        if (node.var) ctx.session.vars[node.var] = render(node.value ?? '', ctx);
        return { next: node.next };
    },
    async lead(ctx, node) {
        if (ctx.sim) ctx.io.note(t('flows.sim.lead'));
        else {
            const data = Object.fromEntries(Object.entries(ctx.session.vars).filter(([k]) => !k.startsWith('_')));
            await store.saveLead({ flowId: ctx.flow.id, sessionId: ctx.session.id, chatId: ctx.chatId, name: ctx.sender?.name, number: ctx.sender?.number, data });
            await log(ctx, 'lead', null, node.id);
        }
        return { next: node.next };
    },
    async schedule(ctx, node) {
        const minutes = Math.max(1, Number(node.inMinutes) || 60);
        const text = render(node.text || t('flows.scheduleDefault'), ctx);
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.schedule', { minutes, text }));
            return { next: node.next };
        }
        const ds = destinations(node).filter(d => d.id);
        const self = client.info.wid._serialized;
        await dbRun(`INSERT INTO schedules (kind, chat_id, chat_name, is_group, text, due_at, repeat, created_at, recipients)
            VALUES ('lembrete', ?, ?, 0, ?, ?, NULL, ?, ?)`, [
            ds[0]?.id ?? self, ds[0]?.name ?? null, `${text}\n\n${summary(ctx)}`, Date.now() + minutes * 60_000, Date.now(),
            ds.length ? JSON.stringify(ds.map(d => ({ id: d.id, name: d.name ?? null, group: Boolean(d.group) }))) : null
        ]);
        await log(ctx, 'schedule', minutes, node.id);
        return { next: node.next };
    },
    async webhook(ctx, node) {
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.webhook', { url: node.url ?? '' }));
            return { next: node.next };
        }
        const body = JSON.stringify({
            flow: { id: ctx.flow.id, name: ctx.flow.name }, session: ctx.session.id, chat: ctx.chatId,
            name: ctx.sender?.name ?? null, number: ctx.sender?.number ?? null,
            vars: Object.fromEntries(Object.entries(ctx.session.vars).filter(([k]) => !k.startsWith('_'))), at: Date.now()
        });
        const secret = getSetting('flows.webhookSecret');
        const headers = { 'Content-Type': 'application/json' };
        if (secret) headers['X-ZapBot-Signature'] = `sha256=${require('crypto').createHmac('sha256', secret).update(body).digest('hex')}`;
        try {
            const { httpPostSafe } = require('../util/url');
            const { data, status } = await httpPostSafe(String(node.url ?? ''), body, { headers, timeout: 10_000 });
            ctx.session.vars.webhook_status = String(status);
            if (data && typeof data === 'object') {
                for (const [k, v] of Object.entries(data.vars ?? {})) if (/^[a-z_]\w*$/i.test(k)) ctx.session.vars[k] = clean(v);
                if (typeof data.reply === 'string' && data.reply.trim()) await ctx.io.send({ text: clean(data.reply) });
            }
            await log(ctx, 'webhook', status, node.id);
        } catch (err) {
            ctx.session.vars.webhook_status = 'error';
            printError(`/flow ${ctx.flow.name}: webhook ${node.url}:`, err.message);
            await log(ctx, 'webhook', 'error', node.id);
            if (node.onError) return { next: node.onError };
        }
        return { next: node.next };
    },
    async command(ctx, node) {
        const line = render(node.line ?? '', ctx).replace(/[|\n]/g, ' ').trim();
        if (!line.startsWith('/')) return { next: node.next };
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.command', { line }));
            return { next: node.next };
        }
        const { assembleText } = require('../textCommands');
        const out = await assembleText(`{${line}}`, null, { where: '/flow' }).catch(err => ({ text: `❌ ${err.message}` }));
        if (node.reply !== false && out.text) await ctx.io.send({ text: out.text });
        await log(ctx, 'command', line.split(/\s+/)[0], node.id);
        return { next: node.next };
    },
    async forward(ctx, node) {
        const ds = destinations(node);
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.forward', { to: describe(ds), what: node.what || 'summary' }));
            return { next: node.next };
        }
        const what = node.what || 'summary';
        if (what === 'summary' || !ctx.msg) {
            await sendTo(ds, () => (node.template ? render(node.template, ctx) : summary(ctx)));
        } else {
            for (const d of ds.length ? ds : [null]) {
                if (d?.email) { await sendTo([d], `${ctx.sender?.name ?? ''}: ${ctx.msg.body ?? ''}`); continue; }
                const target = d?.id || client.info.wid._serialized;
                try {
                    if (what === 'message' && ctx.msg.forward) await ctx.msg.forward(target);
                    else await copyMessage(ctx.msg, target, node.template ? render(node.template, ctx) : '');
                } catch (err) {
                    printError(`/flow ${ctx.flow.name}: forward to ${d?.name || target}:`, err.message);
                }
            }
        }
        await log(ctx, 'forward', describe(ds), node.id);
        return { next: node.next };
    },
    async mirror(ctx, node) {
        const ds = destinations(node);
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.mirror', { to: describe(ds), mode: node.mode === 'readonly' ? '👁️' : '🔁' }));
            return { next: node.next };
        }
        const mode = node.mode === 'readonly' ? 'readonly' : 'bridge';
        if (!(await store.bridgesOf(ctx.chatId)).length) {
            const bridge = await store.openBridge({ sessionId: ctx.session.id, flowId: ctx.flow.id, chatId: ctx.chatId, customerName: ctx.sender?.name, agents: ds, mode });
            const notice = () => `${t(mode === 'bridge' ? 'flows.mirrorNotice' : 'flows.mirrorReadonly')}\n\n${summary(ctx)}${mode === 'bridge' ? `\n\n${t('flows.bridgeHow')}` : ''}`;
            for (const s of await sendTo(ds, notice)) if (mode === 'bridge') await store.addRelay(s?.id?._serialized, bridge.id);
            if (ctx.msg) await relayToBridge(bridge, ctx.msg, ctx.sender);
        }
        await log(ctx, 'mirror', `${mode}: ${describe(ds)}`, node.id);
        return { next: node.next };
    },
    async notify(ctx, node) {
        const ds = destinations(node);
        if (ctx.sim) {
            ctx.io.note(t('flows.sim.notify', { to: describe(ds) }));
            return { next: node.next };
        }
        await sendTo(ds, () => render(node.text || summary(ctx), ctx));
        await log(ctx, 'notify', describe(ds), node.id);
        return { next: node.next };
    }
};

// The message itself, without "forwarded": its text, or its media with the caption
async function copyMessage(msg, target, prefix = '') {
    const text = [prefix, msg.body && msg.type === 'chat' ? msg.body : ''].filter(Boolean).join('\n');
    if (msg.hasMedia && msg.downloadMedia) {
        const media = await msg.downloadMedia().catch(() => null);
        if (media) return client.sendMessage(target, media, { caption: [prefix, msg.body].filter(Boolean).join('\n') || undefined });
    }
    return text ? client.sendMessage(target, text) : null;
}

/* running */

async function finish(ctx, status, kind) {
    ctx.session.status = status;
    ctx.session.node_id = null;
    await log(ctx, kind);
    if (!ctx.sim) {
        await store.saveSession(ctx.session);
        for (const b of await store.bridgesOf(ctx.chatId)) if (b.session_id === ctx.session.id) await closeBridge(b, null);
    }
}

// From a node on, until one waits for an answer (or the flow ends)
async function runFrom(ctx, nodeId) {
    let id = nodeId;
    for (let step = 0; step < MAX_STEPS; step++) {
        if (id === 'human' && !nodeOf(ctx, id)) {
            // the # shortcut, or "human" as a next: the first human action of the flow (its agents, its bridge)
            const human = ctx.def.nodes.find(n => n.kind === 'action' && n.action === 'human') ?? { id: 'human', text: '', to: [], bridge: false };
            ctx.session.node_id = human.id;
            await ACTION.human(ctx, human);
            if (!ctx.sim) await store.saveSession(ctx.session);
            return;
        }
        const node = id ? nodeOf(ctx, id) : null;
        if (!node) return finish(ctx, 'ended', 'end');
        ctx.session.node_id = node.id;
        ctx.session.invalid = 0;
        await log(ctx, 'enter', node.kind, node.id);
        const r = await ENTER[node.kind](ctx, node);
        if (r.human) {
            if (!ctx.sim) await store.saveSession(ctx.session);
            return;
        }
        if (r.end) return finish(ctx, 'ended', 'end');
        if (r.wait) {
            if (!ctx.sim) await store.saveSession(ctx.session);
            return;
        }
        // a rule flow never waits: a node that would ask something ends it
        id = r.next;
    }
    printError(`/flow ${ctx.flow.name}: more than ${MAX_STEPS} steps without waiting (a loop?); stopped`);
    return finish(ctx, 'ended', 'end');
}

// The answer to the node the session waits at
async function answer(ctx, input, { pollChoice = null } = {}) {
    const node = nodeOf(ctx, ctx.session.node_id);
    if (!node) return finish(ctx, 'ended', 'end');
    const invalid = async () => {
        ctx.session.invalid = (ctx.session.invalid ?? 0) + 1;
        await log(ctx, 'invalid', String(input).slice(0, 100), node.id);
        const max = Number(node.maxInvalid) > 0 ? Number(node.maxInvalid) : 3;
        if (ctx.session.invalid >= max) {
            const to = node.onInvalid || 'human';
            ctx.session.invalid = 0;
            return runFrom(ctx, to);
        }
        await sendText(ctx, node.invalidText || t(node.kind === 'menu' ? 'flows.invalidOption' : 'flows.invalidAnswer'));
        if (node.kind === 'menu' && node.style !== 'poll') await sendText(ctx, menuText(node, ctx));
        if (!ctx.sim) await store.saveSession(ctx.session);
    };
    switch (node.kind) {
    case 'menu': {
        const i = pollChoice !== null ? (node.options ?? []).findIndex(o => render(o.label, ctx).slice(0, 100) === pollChoice) : chooseOption(node, input);
        if (i < 0) return invalid();
        const option = node.options[i];
        if (node.var) ctx.session.vars[node.var] = option.label;
        await log(ctx, 'choose', option.label, node.id);
        return runFrom(ctx, option.next);
    }
    case 'question': {
        const value = validate(node, input);
        if (value === null) return invalid();
        ctx.session.vars[node.var] = value;
        await log(ctx, 'answer', node.var, node.id);
        return runFrom(ctx, node.next);
    }
    case 'rating': {
        const n = Number(digits(input).slice(0, 1));
        if (!(n >= 1 && n <= 5)) return invalid();
        ctx.session.vars.rating = String(n);
        await log(ctx, 'rating', n, node.id);
        if (node.thanks) await sendText(ctx, node.thanks);
        return runFrom(ctx, node.next);
    }
    case 'ai': return answerAi(ctx, node, input);
    default: return runFrom(ctx, node.next);
    }
}

async function answerAi(ctx, node, input) {
    const exits = list(node.exitWords).map(plain);
    if (exits.includes(plain(input))) return runFrom(ctx, node.onExit || node.next);
    const memo = ctx.session.vars._ai ?? { turns: 0, history: [] };
    memo.history.push({ who: 'user', text: String(input).slice(0, 1000) });
    let reply;
    if (ctx.sim && !require('../settings').envOuSetting('OPENAI_API_KEY', 'gpt.api.key')) {
        reply = t('flows.aiNoKey');
    } else {
        const system = [node.prompt || t('flows.aiDefaultPrompt'), node.faq ? `FAQ:\n${node.faq}` : '',
            t('flows.aiRules', { exit: list(node.exitWords).join(', ') || '#' })].filter(Boolean).join('\n\n');
        const text = memo.history.slice(-10).map(h => `${h.who === 'user' ? 'Customer' : 'You'}: ${h.text}`).join('\n');
        try {
            reply = await require('../openaiChat').askOnChat({ cmd: '/flow', system, text });
        } catch {
            reply = t('flows.aiError');
        }
    }
    memo.history.push({ who: 'bot', text: reply.slice(0, 1000) });
    memo.turns++;
    ctx.session.vars._ai = memo;
    await ctx.io.send({ text: reply });
    await log(ctx, 'ai', memo.turns, node.id);
    if (memo.turns >= (Number(node.maxTurns) > 0 ? Number(node.maxTurns) : 6)) return runFrom(ctx, node.next);
    if (!ctx.sim) await store.saveSession(ctx.session);
}

/* the bridges: the customer → the agents, an agent's reply → the customer */

async function relayToBridge(bridge, msg, sender) {
    const head = t('flows.relayHead', { name: sender?.name || bridge.customer_name || '?', number: sender?.number || bridge.chat_id.split('@')[0] });
    for (const d of bridge.agents.length ? bridge.agents : [null]) {
        if (d?.email) continue;
        const target = d?.id || client.info.wid._serialized;
        try {
            const sent = await copyMessage(msg, target, head);
            if (bridge.mode === 'bridge') await store.addRelay(sent?.id?._serialized, bridge.id);
        } catch (err) {
            printError('/flow: mirror:', err.message);
        }
    }
}

async function closeBridge(bridge, by) {
    await store.updateBridge(bridge.id, { closed_at: Date.now() });
    if (bridge.flow_id) await store.logEvent({ flowId: bridge.flow_id, sessionId: bridge.session_id, chatId: bridge.chat_id, kind: 'closed', value: by ?? null });
}

// A message (in a chat with the bot) that replies to a mirrored one: it goes to the customer
async function handleAgentReply({ msg, body, sender }) {
    if (!msg.hasQuotedMsg) return false;
    const quoted = await msg.getQuotedMessage?.().catch(() => null);
    const bridge = quoted?.id?._serialized ? await store.bridgeOfRelay(quoted.id._serialized) : null;
    if (!bridge || bridge.closed_at || bridge.mode !== 'bridge') return false;
    const agentId = sender?.id || msg.from;
    const agentName = sender?.name || agentId?.split('@')[0];
    if (bridge.assigned_to && bridge.assigned_to !== agentId) {
        await msg.reply(t('flows.takenBy', { agent: bridge.assigned_name || bridge.assigned_to.split('@')[0] }));
        return true;
    }
    const now = Date.now();
    if (!bridge.assigned_to) {
        await store.updateBridge(bridge.id, { assigned_to: agentId, assigned_name: agentName, assigned_at: now });
        const others = bridge.agents.filter(d => d.id && d.id !== msg.id?.remote && d.id !== agentId);
        await sendTo(others, () => t('flows.assigned', { agent: agentName, name: bridge.customer_name || bridge.chat_id.split('@')[0] }));
    }
    const session = bridge.session_id ? await store.getSession(bridge.session_id) : null;
    if (/^#(fim|end|close|encerrar)$/i.test(body.trim())) {
        await closeBridge(bridge, agentName);
        if (session && ['active', 'human'].includes(session.status)) {
            session.status = 'ended';
            await store.saveSession(session);
        }
        await client.sendMessage(bridge.chat_id, t('flows.closedByAgent'));
        await msg.reply(t('flows.closedAgent'));
        return true;
    }
    if (/^#bot$/i.test(body.trim())) {
        await closeBridge(bridge, agentName);
        if (session) {
            session.status = 'ended';
            await store.saveSession(session);
        }
        await msg.reply(t('flows.backToBot'));
        return true;
    }
    await copyMessage(msg, bridge.chat_id);
    if (!bridge.first_reply_at) await store.updateBridge(bridge.id, { first_reply_at: now });
    if (bridge.flow_id) await store.logEvent({ flowId: bridge.flow_id, sessionId: bridge.session_id, chatId: bridge.chat_id, kind: 'agent_reply', value: agentName });
    if (session?.status === 'human') {
        session.human_until = now + getSetting('flows.humanHours') * 3600_000;
        await store.saveSession(session);
    }
    return true;
}

/* the triggers */

async function isFirstMessage(chatId) {
    const r = await dbGet('SELECT COUNT(*) AS n FROM messages WHERE chat_id = ? AND from_me = 0', [chatId]).catch(() => ({ n: 0 }));
    return (r?.n ?? 0) <= 1;
}

async function triggerMatches(flow, ctx) {
    const def = flow.def;
    const tr = def.trigger;
    if (ctx.isGroup ? !['groups', 'both'].includes(tr.where) : tr.where === 'groups') return false;
    if (ctx.isGroup && tr.groups.length && !tr.groups.some(g => (g.id ?? g) === ctx.chatId)) return false;
    if (ctx.isAdmin && !def.settings.includeAdmins) return false;
    if (tr.from === 'unknown' && ctx.isMyContact) return false;
    if (tr.from === 'known' && !ctx.isMyContact) return false;
    if (tr.from === 'people' && !senderIn(ctx, tr.people)) return false;
    if (tr.hours !== 'always' && (tr.hours === 'business') !== inBusiness(def.settings)) return false;
    if (tr.tags.length) {
        const tags = await store.tagsOf(ctx.chatId);
        if (!tr.tags.some(x => tags.includes(x.toLowerCase()))) return false;
    }
    if (tr.media.length && !tr.media.includes(ctx.type)) return false;
    const text = plain(ctx.body);
    if (tr.any || (tr.media.length && !tr.keywords.length && !tr.regex && !tr.first)) return true;
    if (tr.keywords.some(k => {
        const p = plain(k);
        if (!p) return false;
        if (tr.exact) return text === p;
        return new RegExp(`(^|\\W)${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`).test(text);
    })) return true;
    if (tr.regex) {
        const re = compileRegex(tr.regex);
        if (re && !regexDangerous(tr.regex) && re.test(String(ctx.body ?? '').slice(0, 2000))) return true;
    }
    if (tr.first && await isFirstMessage(ctx.chatId)) return true;
    return false;
}

async function activeFlows() {
    return (await store.listFlows()).filter(f => f.enabled).map(f => ({ ...f, def: normalize(f.definition) }));
}

/* the entry */

const inbound = new Map(); // chatId → [times]: a chat that floods the flow (another bot?) is ignored for a while

function flooding(chatId) {
    const now = Date.now();
    const times = (inbound.get(chatId) ?? []).filter(x => x > now - 60_000);
    times.push(now);
    inbound.set(chatId, times);
    return times.length > 30;
}

const directNoted = new Map(); // chatId → when the log last said it

async function noteDirect(m, sender) {
    const now = Date.now();
    if (directNoted.get(m.chatId) > now - 10 * 60_000) return;
    const session = await store.sessionOf(m.chatId);
    const flow = session && !session.test ? await store.getFlow(session.flow_id) : (await activeFlows())[0];
    if (!flow) return;
    directNoted.set(m.chatId, now);
    const number = m.senderNumber || m.chatId.split('@')[0];
    printInfo(require('../util/phone').maskPhones(t('flows.direct.skipped', { who: sender.name && sender.name !== number ? `${sender.name} (+${number})` : `+${number}`, flow: flow.name })));
}

const contextFor = (flow, session, extra) => ({ flow, def: flow.def ?? normalize(flow.definition), session, ...extra });

/**
 * A message that is not a command, from src/events/messages.js.
 * @returns {Promise<boolean>} true: the flows took it (nothing else answers it)
 */
async function handleMessage(m) {
    if (!getSetting('flows.enabled')) return false;
    const body = String(m.body ?? '');
    if (body.trim().startsWith('/')) return false;
    const sender = { id: m.senderJid, number: m.senderNumber, name: m.senderName };

    // an agent's reply in the bridge (you included, in your private chat)
    if (await handleAgentReply({ msg: m.msg, body, sender }).catch(err => (printError('/flow: agent reply:', err.message), false))) return true;

    // you: only your own test session (/flow -test), in your private chat
    if (m.fromMe) {
        if (m.isGroup || m.chatId !== client.info?.wid?._serialized || wasBotText(m.chatId, body)) return false;
        const session = await store.sessionOf(m.chatId);
        if (!session?.test || session.status !== 'active') return false;
        const flow = await store.getFlow(session.flow_id);
        if (!flow) return false;
        await answer(contextFor(flow, session, { chatId: m.chatId, msg: m.msg, sender, io: realIo(m.chatId), sim: false }), body);
        return true;
    }
    if (m.isChannel || m.isBroadcast) return false;

    // a direct contact (flows.direct): as if there were no flow; the log says which one, once in a while per chat
    if (require('./direct').isDirect({ number: m.senderNumber, chatId: m.chatId })) {
        await noteDirect(m, sender);
        return false;
    }

    // the open bridges of this chat get a copy (the customer → the agents)
    const bridges = await store.bridgesOf(m.chatId);
    for (const b of bridges) await relayToBridge(b, m.msg, sender);

    const session = await store.sessionOf(m.chatId);
    if (session && !session.test) {
        if (flooding(m.chatId)) return true;
        const flow = await store.getFlow(session.flow_id);
        if (!flow) return false;
        const ctx = contextFor(flow, session, { chatId: m.chatId, msg: m.msg, sender, io: realIo(m.chatId), sim: false });
        if (session.status === 'human') {
            if (session.human_until && session.human_until < Date.now()) {
                await finish(ctx, 'ended', 'human_end');
            } else {
                await log(ctx, 'human_msg');
                return true;
            }
        } else {
            if (await shortcuts(ctx, body)) return true;
            await answer(ctx, body);
            return true;
        }
    }

    // who asked to stop (and is not in a session) gets nothing more; the agents of an open bridge neither
    if (await store.isOptedOut(m.chatId)) return false;
    if ((await store.openBridges()).some(b => b.agents.some(d => d.id === m.chatId))) return false;

    const flows = await activeFlows();
    const base = { chatId: m.chatId, msg: m.msg, sender, isGroup: m.isGroup, isAdmin: m.isAdmin, isMyContact: m.isMyContact, body, type: m.type };
    for (const flow of flows.filter(f => f.def.mode === 'rule')) {
        if (!(await triggerMatches(flow, base))) continue;
        const ctx = contextFor(flow, { id: null, vars: {}, status: 'active', sender_name: sender.name }, { ...base, io: realIo(m.chatId), sim: false });
        await store.logEvent({ flowId: flow.id, chatId: m.chatId, kind: 'rule' });
        await runRule(ctx).catch(err => printError(`/flow ${flow.name}:`, err.message));
    }
    for (const flow of flows.filter(f => f.def.mode === 'conversation')) {
        if (!(await triggerMatches(flow, base))) continue;
        if (m.isGroup && !flow.def.settings.groupsOptIn) continue;
        const s = await store.openSession({ flowId: flow.id, chatId: m.chatId, senderId: sender.id, senderName: sender.name });
        const ctx = contextFor(flow, s, { ...base, io: realIo(m.chatId), sim: false });
        await log(ctx, 'start', plain(body).slice(0, 60));
        printInfo(`/flow ${flow.name}: started for ${sender.name || m.chatId}`);
        await runFrom(ctx, flow.def.start);
        return true;
    }
    return false;
}

// A rule flow: its nodes run straight, without a session (a node that would wait ends it)
async function runRule(ctx) {
    let id = ctx.def.start;
    for (let step = 0; step < MAX_STEPS && id; step++) {
        const node = nodeOf(ctx, id);
        if (!node || ['menu', 'question', 'rating', 'ai'].includes(node.kind)) return;
        if (node.kind === 'action' && node.action === 'human') return;
        const r = await ENTER[node.kind](ctx, node);
        if (r.end || r.wait) return;
        id = r.next;
    }
}

// 0 (the menu again), # (a human), sair/exit (the end), and the opt-out words
async function shortcuts(ctx, body) {
    const p = plain(body);
    const sc = ctx.def.settings.shortcuts;
    if (list(getSetting('flows.optOutWords')).map(plain).includes(p)) {
        if (!ctx.sim) await store.optOut(ctx.chatId);
        await ctx.io.send({ text: t('flows.optedOut') });
        await finish(ctx, 'exited', 'optout');
        return true;
    }
    if (sc.exit && p === plain(sc.exit)) {
        await ctx.io.send({ text: ctx.def.settings.exitText || t('flows.exited') });
        await finish(ctx, 'exited', 'exit');
        return true;
    }
    if (sc.human && p === plain(sc.human)) {
        await log(ctx, 'shortcut', 'human');
        await runFrom(ctx, 'human');
        return true;
    }
    if (sc.menu && p === plain(sc.menu) && nodeOf(ctx, ctx.session.node_id)?.kind !== 'question') {
        await log(ctx, 'shortcut', 'menu');
        await runFrom(ctx, ctx.def.start);
        return true;
    }
    return false;
}

/* a vote in a poll menu */

async function handleVote(vote) {
    const pollId = vote?.parentMessage?.id?._serialized;
    if (!pollId || !getSetting('flows.enabled')) return;
    const row = await store.pollOf(pollId);
    if (!row) return;
    const session = await store.getSession(row.session_id);
    const choice = vote.selectedOptions?.[0]?.name;
    if (!session || session.status !== 'active' || session.node_id !== row.node_id || !choice) return;
    const flow = await store.getFlow(session.flow_id);
    if (!flow) return;
    const ctx = contextFor(flow, session, { chatId: session.chat_id, sender: { id: vote.voter, name: session.sender_name }, io: realIo(session.chat_id), sim: false });
    await answer(ctx, choice, { pollChoice: choice });
}

/* /flow -test, the expiry */

async function startTest(flow, chatId, name = null) {
    const old = await store.sessionOf(chatId);
    if (old) {
        old.status = 'ended';
        await store.saveSession(old);
    }
    const session = await store.openSession({ flowId: flow.id, chatId, senderId: chatId, senderName: name || client.info?.pushname || t('flows.you'), test: true });
    const ctx = contextFor(flow, session, { chatId, sender: { id: chatId, name: session.sender_name, number: chatId.split('@')[0] }, io: realIo(chatId), sim: false });
    await log(ctx, 'start', 'test');
    await runFrom(ctx, ctx.def.start);
}

const guard = loopGuard('/flow');

async function checkExpired(now = Date.now()) {
    if (guard.busy()) return;
    guard.start();
    try {
        const { dbAll } = require('../db');
        const rows = await dbAll("SELECT id FROM flow_sessions WHERE status IN ('active', 'human')");
        for (const { id } of rows) {
            const session = await store.getSession(id);
            const flow = session && await store.getFlow(session.flow_id);
            if (!flow) continue;
            const ctx = contextFor(flow, session, { chatId: session.chat_id, sender: { name: session.sender_name }, io: realIo(session.chat_id), sim: false });
            if (session.status === 'human') {
                if (session.human_until && session.human_until < now) await finish(ctx, 'ended', 'human_end');
                continue;
            }
            const minutes = ctx.def.settings.expireMinutes ?? getSetting('flows.expireMinutes');
            if (session.updated_at < now - minutes * 60_000) {
                if (!session.test) await ctx.io.send({ text: render(ctx.def.settings.expireText || t('flows.expired'), ctx) }).catch(() => {});
                await finish(ctx, 'expired', 'expired');
            }
        }
    } catch (err) {
        printError('/flow: checking the expired sessions:', err.message);
    } finally {
        guard.end();
    }
}

function startFlows() {
    client.on('vote_update', (vote) => handleVote(vote).catch(err => printError('/flow: vote:', err.message)));
    setInterval(() => checkExpired(), 60_000);
}

/* the simulator of the web: the same engine, nothing sent */

const simSessions = new Map(); // key → { session, flowId, at }

async function simulate({ flowId = null, definition = null, key = 'web', text = '', reset = false }) {
    const stored = flowId ? await store.getFlow(flowId) : null;
    const flow = { id: stored?.id ?? 0, name: stored?.name ?? 'test', def: normalize(definition ?? stored?.definition ?? {}) };
    for (const [k, v] of simSessions) if (v.at < Date.now() - 3600_000) simSessions.delete(k);
    let entry = simSessions.get(key);
    const io = simIo();
    const sender = { id: 'simulator', number: '5500000000000', name: t('flows.sim.customer') };
    if (reset || !entry || entry.flowId !== flow.id || !['active', 'human'].includes(entry.session.status)) {
        entry = { flowId: flow.id, session: { id: 0, vars: {}, status: 'active', node_id: null, invalid: 0, sender_name: sender.name }, at: Date.now() };
        simSessions.set(key, entry);
        if (reset || !text) {
            await runFrom(contextFor(flow, entry.session, { chatId: 'simulator', sender, io, sim: true }), flow.def.start);
            return { replies: io.out, status: entry.session.status, node: entry.session.node_id, vars: entry.session.vars };
        }
    }
    entry.at = Date.now();
    const ctx = contextFor(flow, entry.session, { chatId: 'simulator', sender, io, sim: true });
    if (entry.session.status === 'human') io.note(t('flows.sim.withHuman'));
    else if (!(await shortcuts(ctx, text))) await answer(ctx, text);
    return { replies: io.out, status: entry.session.status, node: entry.session.node_id, vars: entry.session.vars };
}

// The limits in memory (per chat), for a clean start (the tests)
function reset() {
    sentPerChat.clear();
    inbound.clear();
    simSessions.clear();
}

module.exports = {
    ACTIONS,
    KINDS,
    checkExpired,
    chooseOption,
    handleMessage,
    handleVote,
    normalize,
    problems,
    render,
    reset,
    simulate,
    startFlows,
    startTest,
    validate
};

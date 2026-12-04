/*
 * Executed entirely in the browser: internal modules vary between WhatsApp Web versions.
 * The debug prefix also avoids instrumentation wrappers in this serialized function.
 * Do not confuse the time of the last message with "last seen".
 */
async function diagnosePresence(chatId, { monitor = false } = {}) {
    const start = Date.now();
    const deadline = start + (monitor ? 10000 : 25000);
    const attempts = [];
    const modules = {};
    const models = new Map();
    const ids = new Set([chatId.replace(/:\d+(?=@)/, '')]);
    const read = (obj, key) => {
        try { return obj?.[key]; } catch { return undefined; }
    };
    const serial = id => typeof id === 'string' ? id : read(id, '_serialized') ?? read(id, '$1');
    const get = (collection, key) => {
        try { return collection?.get?.(key); } catch { return null; }
    };
    const collectionModels = c => {
        try {
            const models = c?.getModelsArray?.() ?? c?.models ?? c?._models ?? [];
            return Array.isArray(models) ? models : Object.values(models);
        } catch { return []; }
    };
    const load = name => {
        if (name in modules) return modules[name];
        try {
            const module = window.require?.(name);
            modules[name] = module ?? null;
            attempts.push({ method: name, status: module ? 'disponível' : 'indisponível',
                exports: module ? Object.keys(module).slice(0, 40) : [] });
        } catch (err) {
            modules[name] = null;
            attempts.push({ method: name, status: 'indisponível',
                error: String(err.message ?? err).slice(0, 180) });
        }
        return modules[name];
    };
    const attempt = async (method, fn) => {
        if (Date.now() >= deadline) {
            attempts.push({ method, status: 'prazo esgotado' });
            return null;
        }
        let timer;
        const limit = Math.min(1500, deadline - Date.now());
        try {
            const result = await Promise.race([
                Promise.resolve().then(fn),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error(`Timeout de ${limit} ms`)), limit);
                })
            ]);
            attempts.push({ method, status: result == null ? 'sem retorno' : 'ok' });
            return result;
        } catch (err) {
            attempts.push({ method, status: 'erro',
                error: String(err.message ?? err).slice(0, 180) });
            return null;
        } finally {
            clearTimeout(timer);
        }
    };
    const save = (source, model) => {
        if (model && typeof model === 'object') models.set(source, model);
        else models.delete(source);
        return model;
    };
    const factory = load('WAWebWidFactory');
    const widDe = id => {
        try { return factory?.createWid?.(id) ?? id; } catch { return id; }
    };
    const collections = load('WAWebCollections');
    const api = load('WAWebApiContact');
    const debug = (() => {
        try { return window.require?.('__debug'); } catch { return null; }
    })();
    const discoveredModules = Object.keys(debug?.modulesMap ?? {})
        .filter(name => /(?:Presence|Chatstate|LastSeen)/i.test(name)).slice(0, 60);
    for (const name of discoveredModules.filter(n => /(?:LastSeen|Presence.*Getters)/.test(n))
        .slice(0, 12)) load(name);
    load('WAWebPresenceChatAction');
    for (const id of [...ids]) {
        if (!/@(?:c\.us|lid)$/.test(id)) continue;
        const contact = get(collections?.Contact, widDe(id));
        const alternative = await attempt(`getAlternateUserWid(${id})`,
            () => api?.getAlternateUserWid?.(widDe(id)));
        const mapping = await attempt(`WWebJS.enforceLidAndPnRetrieval(${id})`,
            () => window.WWebJS?.enforceLidAndPnRetrieval?.(id));
        for (const candidate of [alternative, mapping?.lid, mapping?.phone,
            read(contact, 'phoneNumber'), read(contact, 'lid')]) {
            const fresh = serial(candidate);
            if (fresh && /@(?:c\.us|lid)$/.test(fresh)) ids.add(fresh);
        }
    }

    const chats = new Map();
    const collectionsChat = [
        ['WAWebCollections.Chat', collections?.Chat], ['Store.Chat', window.Store?.Chat]
    ];
    for (const id of ids) {
        for (const [name, collection] of collectionsChat) {
            if (!collection) {
                attempts.push({ method: `${name}(${id})`, status: 'indisponível' });
                continue;
            }
            for (const [type, key] of [['Wid', widDe(id)], ['string', id]]) {
                const chat = await attempt(`${name}.get(${type}, ${id})`, () => collection.get(key));
                if (chat) chats.set(`${name}:${id}`, chat);
            }
            const chat = collectionModels(collection).find(c => serial(read(c, 'id')) === id);
            if (chat) chats.set(`${name}.models:${id}`, chat);
        }
        if (![...chats.values()].some(c => serial(read(c, 'id')) === id)) {
            const chat = await attempt(`WWebJS.getChat(${id})`,
                () => window.WWebJS?.getChat?.(id, { getAsModel: false }));
            if (chat) chats.set(`WWebJS:${id}`, chat);
        }
        if (!chats.size) {
            const chat = await attempt(`WAWebCollections.Chat.find(${id})`,
                () => collections?.Chat?.find?.(widDe(id)));
            if (chat) chats.set(`Chat.find:${id}`, chat);
        }
        if (!chats.size) {
            const action = load('WAWebFindChatAction');
            const found = await attempt(`findOrCreateLatestChat(${id})`,
                () => action?.findOrCreateLatestChat?.(widDe(id)));
            if (found?.chat) chats.set(`findOrCreateLatestChat:${id}`, found.chat);
        }
    }

    for (const chat of chats.values()) {
        for (const candidate of [read(chat, 'id'), read(read(chat, 'presence'), 'id')]) {
            const id = serial(candidate);
            if (id && /@(?:c\.us|lid)$/.test(id)) ids.add(id);
        }
    }
    const idPresence = [...ids].find(id => id.endsWith('@lid')) ?? [...ids][0];
    const presenceCollections = [
        ['WAWebCollections.Presence', collections?.Presence],
        ['Store.Presence', window.Store?.Presence]
    ];
    for (const name of new Set(['WAWebPresenceCollection', 'WAWebPresenceModel',
        ...discoveredModules.filter(n => /Presence.*Collection/.test(n)).slice(0, 8)])) {
        const module = load(name);
        for (const key of ['PresenceCollection', 'PresenceCollectionImpl', 'Presence']) {
            if (module?.[key]?.get) presenceCollections.push([`${name}.${key}`, module[key]]);
        }
    }
    const searchPresences = () => {
        for (const [name, chat] of chats) {
            save(`${name}.presence`, read(chat, 'presence'));
            save(`${name}.__x_presence`, read(chat, '__x_presence'));
            save(`${name}.attributes.presence`, read(read(chat, 'attributes'), 'presence'));
            save(`${name}.contact.presence`, read(read(chat, 'contact'), 'presence'));
            try { save(`${name}.get(presence)`, chat.get?.('presence')); }
            catch { /* Model without a presence getter. */ }
        }
        for (const id of ids) {
            const contact = get(collections?.Contact, widDe(id));
            save(`Contact(${id}).presence`, read(contact, 'presence'));
            save(`Contact(${id}).__x_presence`, read(contact, '__x_presence'));
            for (const [name, collection] of presenceCollections) {
                save(`${name}(${id})`, get(collection, widDe(id)) ?? get(collection, id));
                const model = collectionModels(collection).find(c => serial(read(c, 'id')) === id);
                save(`${name}.models(${id})`, model);
            }
        }
    };

    // Limited snapshot without circular references; never walks messages or the schedule.
    const snapshot = (obj, depth = 0, seen = new Set()) => {
        if (obj == null) return null;
        if (typeof obj === 'string') return obj.slice(0, 250);
        if (typeof obj === 'number' || typeof obj === 'boolean') return obj;
        if (typeof obj === 'bigint') return String(obj);
        if (typeof obj !== 'object') return null;
        if (seen.has(obj)) return '[circular]';
        if (depth > 3) return '[limite de profundidade]';
        seen.add(obj);
        if (Array.isArray(obj)) return obj.slice(0, 5).map(v => snapshot(v, depth + 1, seen));
        const result = {};
        const keys = new Set([
        'type', 't', 'deny', '__x_type', '__x_t', '__x_deny',
        'isOnline', 'lastSeen', 'lastSeenTimestamp', 'lastSeenTs', 'last_seen',
        'chatstate', 'chatstates', 'hasData', 'isSubscribed',
        '__x_isOnline', '__x_lastSeen', '__x_chatstate', '__x_chatstates',
        'attributes', '_values', '_data']);
        for (const key of [...keys].slice(0, 40)) {
            const v = read(obj, key);
            if (v === undefined || typeof v === 'function') continue;
            if (key === 'chatstates' || key === '__x_chatstates') {
                result[key] = collectionModels(v).slice(0, 5)
                    .map(m => snapshot(m, depth + 1, seen));
            } else if (key === 'id') {
                result[key] = serial(v) ?? null;
            } else {
                result[key] = snapshot(v, depth + 1, new Set(seen));
            }
        }
        return result;
    };
    const priority = (source, id) =>
        (/^(?:WAWebCollections\.Presence|WAWebPresenceCollection\.)/.test(source) ? 20 : 0) +
        (id === idPresence || source.includes(`(${idPresence})`) ? 10 : 0);
    const sortedSources = () => [...models].sort(([a, ma], [b, mb]) =>
        priority(b, serial(read(mb, 'id'))) - priority(a, serial(read(ma, 'id'))))
        .filter(([, model], i, everyValue) =>
        everyValue.findIndex(([, other]) => other === model) === i).slice(0, 24)
        .map(([source, model]) => {
        const data = snapshot(model);
        if (typeof model.get === 'function') {
            const values = {};
            for (const key of ['isOnline', 'lastSeen', 'chatstate', 'hasData', 'isSubscribed']) {
                try { values[key] = snapshot(model.get(key)); }
                catch { /* Getter not available. */ }
            }
            data.get = values;
        }
        if (typeof model.toJSON === 'function') {
            try { data.toJSON = snapshot(model.toJSON()); } catch { /* Modelo parcial. */ }
        }
        return { source, id: serial(read(model, 'id')), keys: Object.keys(data), data };
    });
    const candidatesOf = sources => {
        const candidates = [];
        const search = (obj, path) => {
            if (!obj || typeof obj !== 'object') return;
            for (const [key, value] of Object.entries(obj)) {
                if (/^(?:__x_)?last_?seen(?:Timestamp|Ts)?$/i.test(key) && value != null &&
                    ['string', 'number'].includes(typeof value)) {
                    candidates.push({ source: `${path}.${key}`, value, kind: 'lastSeen' });
                }
                search(value, `${path}.${key}`);
            }
            // Chatstate uses type/t/deny: t is only a candidate for last seen when offline.
            if (['unavailable', 'offline'].includes(obj.type ?? obj.__x_type) &&
                !(obj.deny ?? obj.__x_deny) && (obj.t ?? obj.__x_t) != null) {
                candidates.push({ source: `${path}.${obj.t != null ? 't' : '__x_t'}`,
                    value: obj.t ?? obj.__x_t,
                    kind: 'chatstate offline (confirmar no aplicativo)' });
            }
        };
        for (const { source, data } of sources) search(data, source);
        return candidates;
    };
    searchPresences();
    const chatGetters = load('WAWebChatGetters');
    if (typeof chatGetters?.getPresence === 'function') {
        for (const [name, chat] of chats) {
            save(`${name}.getPresence`, await attempt(`WAWebChatGetters.getPresence(${name})`,
                () => chatGetters.getPresence(chat)));
        }
    }
    const before = sortedSources();
    const properties = data => [data, data?.attributes, data?._values,
        data?.get, data?.toJSON, data?._data].filter(Boolean);
    const fieldOf = (source, name) => properties(source?.data)
        .map(p => p[name] ?? p[`__x_${name}`])
        .find(v => v != null && typeof v !== 'object') ?? null;
    const chooseSource = sources => sources.find(s =>
        priority(s.source, s.id) >= 20) ?? sources.find(s => fieldOf(s, 'hasData') === true) ??
        sources.find(s => candidatesOf([s]).length) ?? sources[0];
    const signature = source => JSON.stringify(source?.data);

    const subscriptions = [
        ['WAWebContactPresenceBridge', load('WAWebContactPresenceBridge')],
        ['WAWebPresenceSubscribeAction', load('WAWebPresenceSubscribeAction')],
        ['Store.PresenceUtils', window.Store?.PresenceUtils],
        ...discoveredModules.filter(n => /Presence.*(?:Bridge|Subscribe)/.test(n))
            .slice(0, 8).map(n => [n, load(n)])
    ];
    let subscriptionRequested = false;
    const signatureActive = monitor && fieldOf(chooseSource(before), 'isSubscribed') === true;
    for (const id of [idPresence]) {
        if (!/@(?:c\.us|lid)$/.test(id)) continue;
        for (const [name, module] of subscriptions) {
            for (const fn of ['subscribeUserPresence', 'subscribePresence']) {
                const method = module?.[fn];
                if (signatureActive || subscriptionRequested || typeof method !== 'function') continue;
                if (fn === 'subscribeUserPresence' && !id.endsWith('@lid')) continue;
                await attempt(`${name}.${fn}(${id})`, () => method.call(module, widDe(id)));
                const lastAttempt = attempts.at(-1);
                subscriptionRequested = ['ok', 'sem retorno'].includes(lastAttempt.status) ||
                    Boolean(lastAttempt.error?.startsWith('Timeout'));
            }
        }
    }
    for (const [name, model] of models) {
        if (!signatureActive && !subscriptionRequested && typeof model.subscribe === 'function') {
            await attempt(`${name}.subscribe()`, () => model.subscribe());
            const lastAttempt = attempts.at(-1);
            subscriptionRequested = ['ok', 'sem retorno'].includes(lastAttempt.status) ||
                Boolean(lastAttempt.error?.startsWith('Timeout'));
        }
        if (typeof model.getLastSeen === 'function') {
            const lastSeen = await attempt(`${name}.getLastSeen()`, () => model.getLastSeen());
            if (lastSeen != null) save(`${name}.getLastSeen()`, { lastSeen });
        }
    }

    // Known getters; the other exports stay in the diagnostic for the next investigation.
    for (const name of new Set(['WAWebPresenceGetters', 'WAWebChatPresenceGetters',
        'WAWebContactGetters', 'WAWebChatGetters',
        ...discoveredModules.filter(n => /(?:Presence|LastSeen).*Getters/.test(n)).slice(0, 8)])) {
        const module = load(name);
        const targets = name.includes('Contact')
            ? [...ids].map(id => [`Contact(${id})`, get(collections?.Contact, widDe(id))])
            : name === 'WAWebChatGetters' ? [...chats] : [...models];
        for (const fn of ['getLastSeen', 'getLastSeenTimestamp', 'getIsOnline']) {
            if (typeof module?.[fn] !== 'function') continue;
            for (const [source, model] of targets.slice(0, 4)) {
                if (!model) continue;
                const value = await attempt(`${name}.${fn}(${source})`, () => module[fn](model));
                if (value != null) save(`${name}.${fn}(${source})`, {
                    [fn === 'getIsOnline' ? 'isOnline' : 'lastSeen']: value
                });
            }
        }
    }

    // Opening the chat triggers the same path as the interface; only as a fallback without lastSeen.
    searchPresences();
    let openRequested = false;
    if (!monitor && !candidatesOf(sortedSources()).some(c => c.kind === 'lastSeen') && chats.size &&
        /@(?:c\.us|lid)$/.test(chatId)) {
        const cmd = load('WAWebCmd')?.Cmd;
        if (typeof cmd?.openChatBottom === 'function') {
            openRequested = true;
            await attempt('Cmd.openChatBottom (abre o contato na interface)',
                () => cmd.openChatBottom({ chat: chats.values().next().value }));
        }
    }
    const waitUntil = Math.min(deadline, Date.now() + (monitor ? 5000 : 15000));
    let polls = 0;
    while (Date.now() < waitUntil && /@(?:c\.us|lid)$/.test(chatId)) {
        searchPresences();
        const current = chooseSource(sortedSources());
        const previous = before.find(s => s.source === current?.source);
        const changed = signature(current) !== signature(previous);
        const ready = fieldOf(current, 'hasData') === true ||
            (fieldOf(current, 'hasData') == null && candidatesOf(current ? [current] : []).length);
        const completed = !subscriptionRequested || changed;
        if (ready && completed) break;
        await new Promise(resolve => setTimeout(resolve, 400));
        polls++;
    }
    searchPresences();
    const sources = sortedSources();
    const chosenSource = chooseSource(sources);
    const candidates = fieldOf(chosenSource, 'isOnline') === true
        ? [] : candidatesOf(chosenSource ? [chosenSource] : []);
    const explicit = candidates.find(c => c.kind === 'lastSeen');
    const found = explicit ?? candidates.find(c => c.kind.startsWith('chatstate offline'));
    const field = name => fieldOf(chosenSource, name);
    const dateChangedDuringQuery = Boolean(chosenSource && signature(chosenSource) !==
        signature(before.find(s => s.source === chosenSource.source)));
    const hasData = field('hasData');
    const queryStatus = dateChangedDuringQuery && hasData === true
        ? 'dados mudaram durante a consulta'
        : hasData === true || found
            ? 'dados em cache; atualização não confirmada'
            : 'sem dados recebidos até o fim da consulta';
    const lastSeenValue = found?.value ?? null;
    const number = typeof lastSeenValue === 'number' || /^\d+$/.test(String(lastSeenValue)) ? Number(lastSeenValue) : NaN;
    const data = number > 0 ? new Date(number < 1e12 ? number * 1000 : number) : null;
    const ui = { requestedChatId: chatId, openRequested, headerText: null, presenceTexts: [] };
    try {
        const header = monitor ? null : document.querySelector('#main header');
        ui.headerText = header?.innerText?.slice(0, 1000) ?? null;
        ui.presenceTexts = [...(header?.querySelectorAll('[title], [aria-label], span') ?? [])]
            .flatMap(el => [
                el.getAttribute('title'), el.getAttribute('aria-label'), el.textContent
            ])
            .filter(t => t &&
                /visto por último|last seen|online|digitando|typing|gravando/i.test(t))
            .map(t => t.trim().slice(0, 250));
        ui.presenceTexts = [...new Set(ui.presenceTexts)].slice(0, 12);
    } catch (err) {
        ui.error = String(err.message ?? err).slice(0, 180);
    }
    ui.note = 'Texto da interface: confirme o contato no cabeçalho; não é usado como timestamp.';
    const state = properties(chosenSource?.data).map(p => p.chatstate ?? p.__x_chatstate)
        .find(v => v != null) ?? null;
    const stateProps = [state, state?.attributes, state?._values, state?._data].filter(Boolean);
    const stateField = name => stateProps.map(p => p[name] ?? p[`__x_${name}`])
        .find(v => v != null && typeof v !== 'object') ?? null;
    const result = {
        chatId, resolvedIds: [...ids], chatFound: chats.size > 0,
        presenceAvailable: models.size > 0,
        presenceKeys: sources[0]?.keys ?? [],
        presenceData: {
            isOnline: field('isOnline'), lastSeen: lastSeenValue,
            hasData: field('hasData'), isSubscribed: field('isSubscribed'),
            chatstate: typeof state === 'string' ? state : {
                type: stateField('type'), t: stateField('t'), deny: stateField('deny')
            }
        },
        lastSeenSource: found?.source ?? null,
        lastSeenKind: found?.kind ?? null,
        subscriptionRequested,
        presenceSource: chosenSource?.source ?? null,
        presenceId: chosenSource?.id ?? idPresence,
        queryStatus,
        dataChangedDuringQuery: dateChangedDuringQuery,
        lastSeenISO: data && !Number.isNaN(data.getTime()) ? data.toISOString() : null,
        lastSeenCandidates: candidates,
        before, sources, attempts, discoveredModules, ui, polls, elapsedMs: Date.now() - start,
        note: lastSeenValue == null
            ? 'Last Seen não encontrado. Veja sources e attempts; null não significa offline.'
            : 'Last Seen encontrado; confira a origem e compare com o aplicativo.',
        ...(!chats.size ? { error: 'Chat não encontrado nas fontes consultadas' } : {})
    };
    if (!monitor) return result;
    // The scheduler needs the result, without repeating the internal templates in the debug.
    return {
        chatId, presenceData: result.presenceData,
        lastSeenSource: result.lastSeenSource, lastSeenKind: result.lastSeenKind,
        subscriptionRequested, dataChangedDuringQuery: dateChangedDuringQuery, queryStatus,
        presenceId: result.presenceId
    };
}

module.exports = { diagnosePresence };

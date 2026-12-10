/*
 * Flows: the automatic service in the web (src/flows on the bot, docs/flows.md). Loaded after app.js and using its
 * helpers (el, api, manage, openForm, confirmBox, messageBox, peoplePicker, fmtFull, state).
 *
 * The list (the flows, a new one from a model, import, the queue of a human) and the editor of a flow: the steps as
 * cards or on a canvas (drag them; the arrows are where each answer goes), the trigger, the settings, the simulator
 * (the draft runs on the bot's engine, nothing is sent), the statistics, the conversations and the leads.
 */

/* exported showFlows */

/* the texts */

const FLOW_TEXT = {
    en: {
        title: 'Flows', subtitle: 'The automatic service: menus, questions, a human, forward and mirror. Made and tested here; /flow in WhatsApp.',
        add: 'New flow', kind: 'Kind', triggerCol: 'Trigger', numbers: 'Conversations', fromModel: 'Start from', blank: 'Blank', name: 'Name', import: 'Import', importHint: 'A .json exported from Flows',
        empty: 'No flow yet. ＋ New flow starts from a ready model (Sales, Support, FAQ with AI, Out of hours) or blank.',
        on: 'On: click to turn it off', off: 'Off: click to turn it on', state: 'Status', onWord: 'On', offWord: 'Off', rule: 'rule', conversation: 'conversation',
        today: 'today', open: 'open', withHuman: 'with a human', total: 'total', problems: (n) => `${n} problem${n === 1 ? '' : 's'}`,
        edit: 'Edit', stats: 'Statistics', test: 'Simulator', duplicate: 'Duplicate', export: 'Export (.json)', remove: 'Delete',
        removeText: (name) => `The flow "${name}" is deleted (its statistics stay in the database).`,
        qcols: { who: 'contact', flow: 'flow', since: 'since', bridge: 'agent', actions: '' }, bcols: { who: 'chat', agents: 'agents', since: 'since', actions: '' }, acols: { name: 'agent', count: 'services', first: 'first reply', resolution: 'resolution' },
        othersOff: (names) => `Only one flow is on at a time; turned off: ${names.join(', ')}.`,
        direct: 'Direct contacts', directHint: 'The flows never answer them (a supplier, family): their messages go on as if there were no flow, and the log says which flow was skipped. Also /flow +direct.',
        directNone: 'Nobody: every flow answers whoever its trigger takes.', directAdd: 'Add', directWho: 'Who', directRemove: (who) => `Take ${who} out of the direct contacts?`,
        queue: 'With a human now', queueEmpty: 'Nobody waiting for a human.', close: 'End', closeText: 'The conversation ends; the bot answers this contact again from the next message.',
        bridge: 'Bridge', agent: 'agent', waiting: 'nobody took it yet', since: 'since', closeBridge: 'Close the bridge', bridges: 'Open bridges (mirror)',
        back: 'Flows', save: 'Save', saved: 'Saved.', unsaved: 'not saved', priority: 'Priority', priorityHint: 'the lower runs first',
        tabs: { steps: 'Steps', trigger: 'Trigger', settings: 'Settings', stats: 'Statistics', sessions: 'Conversations', leads: 'Leads' },
        cards: 'Cards', canvas: 'Canvas', addStep: 'Add a step', layout: 'Arrange', start: 'First step', makeStart: 'Make it the first step',
        up: 'Up', down: 'Down', del: 'Delete the step', next: 'Then', endFlow: '— end —', humanNext: '👤 a human',
        kinds: { message: '💬 Message', menu: '📋 Menu', question: '❓ Question', rating: '⭐ Rating', ai: '🧠 AI', condition: '🔀 Condition', action: '⚡ Action', end: '🏁 End' },
        text: 'Text', textHint: 'Variables: {name} {first_name} {number} {var.x} {date} {time}; {/command} runs the command',
        media: 'Files', addFile: 'Attach a file', library: 'or one already sent', uploading: 'Sending…',
        variants: 'A/B variants (one is picked at random; the statistics compare them)', addVariant: 'Add a variant', variant: 'Variant',
        style: 'How', styles: { numbers: '1, 2, 3 (typed)', letters: 'A, B, C (typed)', poll: 'WhatsApp poll (tap)' },
        options: 'Options', option: 'Option', synonyms: 'Also accepts (comma)', addOption: 'Add an option', saveIn: 'Save the answer in the variable',
        hint: 'Line under the options', invalidText: 'When the answer is not valid', maxInvalid: 'Invalid answers before', onInvalid: 'then go to',
        varName: 'Variable', validate: 'Check', validates: { text: 'any text', number: 'a number', email: 'an email', phone: 'a phone', cep: 'a CEP (8 digits)', cpf: 'a CPF (11 digits)', date: 'a date (dd/mm/yyyy)', yesno: 'yes or no', regex: 'a regex' },
        regex: 'Regex', thanks: 'Thanks after the rating', intro: 'Intro', prompt: 'Instructions for the AI', faq: 'What it knows (FAQ, prices, policies)',
        maxTurns: 'Answers before going on', exitWords: 'Words to leave (comma)', onExit: 'Leaving goes to',
        rules: 'Rules (the first true one wins)', addRule: 'Add a rule', otherwise: 'Otherwise',
        ruleKinds: { var: 'a variable', sender: 'who sent', hours: 'the hour', seen: 'already came before', tag: 'has the tag', random: 'at random (A/B)' },
        ops: { eq: 'is', neq: 'is not', contains: 'contains', regex: 'matches the regex', gt: 'greater than', lt: 'less than', empty: 'is empty', filled: 'is filled' },
        value: 'Value', percent: 'Percent', business: 'in the business hours', outside: 'out of the business hours', tag: 'Tag',
        action: 'Action', actions: { human: '👤 Hand to a human', tag: '🏷️ Tag the contact', untag: '🏷️ Remove a tag', schedule: '⏰ Remind me later', lead: '📇 Save the lead', webhook: '🌐 Call a webhook', command: '⚙️ Run a command', forward: '↪️ Forward', mirror: '🔁 Mirror the conversation', notify: '🔔 Notify', set: '✏️ Set a variable' },
        to: 'To (empty: your private chat)', bridgeOn: 'Mirror the conversation to them (their replies go to the customer)', hours: 'Hours the bot stays quiet (empty: flows.humanHours)',
        tags: 'Tags (comma)', inMinutes: 'In minutes', url: 'URL', onError: 'On error go to', line: 'Command', reply: 'Send the reply to the customer',
        what: 'What', whats: { summary: 'a summary (the variables)', copy: 'a copy of the message', message: 'the message itself (forwarded)' }, template: 'Text (optional)',
        mirrorMode: 'Mode', mirrorModes: { bridge: '🔁 bridge: the agents answer through the bot', readonly: '👁️ only a copy' },
        setVar: 'Variable', setValue: 'Value (with variables)',
        trigger: { title: 'When it starts', any: 'Any message', first: 'The first message of a contact', keywords: 'Words (one per line or comma)', exact: 'The whole message must be the word',
            regex: 'Or a regex (/.../i)', media: 'Kind of message', from: 'From', froms: { any: 'anyone', unknown: 'who is not in your contacts', known: 'your contacts', people: 'these people' },
            where: 'Where', wheres: { private: 'private chats', groups: 'groups', both: 'both' }, groups: 'Only these groups (empty: all)', hours: 'When', hourses: { always: 'always', business: 'in the business hours', outside: 'out of the business hours' },
            tags: 'Only contacts with the tags (comma)', mode: 'Kind of flow', modes: { conversation: '💬 conversation: opens a session, asks and waits', rule: '⚡ rule: runs at once on each matching message (forward, mirror, tag…), never waits' } },
        mediaKinds: { image: 'photo', video: 'video', audio: 'audio', ptt: 'voice note', document: 'document', sticker: 'sticker', location: 'location' },
        settings: { expire: 'Close after minutes without an answer (empty: flows.expireMinutes)', expireText: 'Message when it closes for lack of an answer', exitText: 'Message when the customer leaves',
            business: 'Business hours', days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], from: 'From', until: 'Until', shortcuts: 'Shortcuts of the customer',
            menu: 'Menu again', human: 'A human', exit: 'Leave', includeAdmins: 'Also for the admins of the bot', groupsOptIn: 'Also in groups (with the trigger above)' },
        sim: { title: 'Simulator', hint: 'Runs the draft (even not saved) on the bot: nothing is sent.', send: 'Send', reset: 'Start again', placeholder: 'Type as the customer…', vars: 'Variables', status: 'Status' },
        statsDays: 'Last', days: 'days', started: 'Conversations', ended: 'Ended', expired: 'Expired', exited: 'Left', human: 'To a human', active: 'Open', avg: 'Average time', leads: 'Leads', rating: 'Rating',
        byDay: 'Per day', byHour: 'Per hour', funnel: 'How far they went', invalid: 'invalid', optionsChosen: 'Options chosen', ratings: 'Ratings', abTest: 'A/B variants', shown: 'shown', endedOf: 'ended',
        agents: 'Agents', services: 'services', firstReply: 'first reply', resolution: 'until closed', none: 'Nothing yet.',
        sessions: 'Conversations', status: 'Status', statuses: { '': 'all', active: 'open', human: 'with a human', ended: 'ended', expired: 'expired', exited: 'left' }, step: 'Step', startedAt: 'Started', lastAt: 'Last',
        timeline: 'Steps of the conversation', leadsHint: (n) => `${n} leads collected by the 📇 action. The CSV opens in any spreadsheet.`, downloadCsv: 'Download the CSV',
        checkOk: '✅ No problem found.', check: 'Check', confirmLeave: 'There are changes not saved. Leave anyway?', leave: 'Leave'
    },
    pt: {
        title: 'Fluxos', subtitle: 'O atendimento automático: menus, perguntas, um humano, encaminhar e espelhar. Montados e testados aqui; /flow no WhatsApp.',
        add: 'Novo fluxo', kind: 'Tipo', triggerCol: 'Gatilho', numbers: 'Conversas', fromModel: 'Começar de', blank: 'Em branco', name: 'Nome', import: 'Importar', importHint: 'Um .json exportado dos Fluxos',
        empty: 'Nenhum fluxo ainda. ＋ Novo fluxo começa de um modelo pronto (Vendas, Suporte, FAQ com IA, Fora do expediente) ou em branco.',
        on: 'Ligado: clique para desligar', off: 'Desligado: clique para ligar', state: 'Estado', onWord: 'Ligado', offWord: 'Desligado', rule: 'regra', conversation: 'conversa',
        today: 'hoje', open: 'abertas', withHuman: 'com humano', total: 'total', problems: (n) => `${n} problema${n === 1 ? '' : 's'}`,
        edit: 'Editar', stats: 'Estatísticas', test: 'Simulador', duplicate: 'Duplicar', export: 'Exportar (.json)', remove: 'Apagar',
        removeText: (name) => `O fluxo "${name}" é apagado (as estatísticas dele ficam no banco).`,
        qcols: { who: 'contato', flow: 'fluxo', since: 'desde', bridge: 'atendente', actions: '' }, bcols: { who: 'conversa', agents: 'atendentes', since: 'desde', actions: '' }, acols: { name: 'atendente', count: 'atendimentos', first: 'primeira resposta', resolution: 'resolução' },
        othersOff: (names) => `Só um fluxo fica ligado por vez; desliguei: ${names.join(', ')}.`,
        direct: 'Contatos diretos', directHint: 'Os fluxos nunca atendem essas pessoas (um fornecedor, a família): as mensagens delas seguem como se não houvesse fluxo, e o log diz qual fluxo foi ignorado. Também pelo /flow +direct.',
        directNone: 'Ninguém: todo fluxo atende quem o gatilho pegar.', directAdd: 'Adicionar', directWho: 'Quem', directRemove: (who) => `Tirar ${who} dos contatos diretos?`,
        queue: 'Com um humano agora', queueEmpty: 'Ninguém esperando um humano.', close: 'Encerrar', closeText: 'A conversa é encerrada; o bot volta a atender este contato a partir da próxima mensagem.',
        bridge: 'Ponte', agent: 'atendente', waiting: 'ninguém assumiu ainda', since: 'desde', closeBridge: 'Fechar a ponte', bridges: 'Pontes abertas (espelho)',
        back: 'Fluxos', save: 'Salvar', saved: 'Salvo.', unsaved: 'não salvo', priority: 'Prioridade', priorityHint: 'o menor roda primeiro',
        tabs: { steps: 'Etapas', trigger: 'Gatilho', settings: 'Configurações', stats: 'Estatísticas', sessions: 'Conversas', leads: 'Leads' },
        cards: 'Cartões', canvas: 'Canvas', addStep: 'Adicionar uma etapa', layout: 'Organizar', start: 'Primeira etapa', makeStart: 'Tornar a primeira etapa',
        up: 'Subir', down: 'Descer', del: 'Apagar a etapa', next: 'Depois', endFlow: '— fim —', humanNext: '👤 um humano',
        kinds: { message: '💬 Mensagem', menu: '📋 Menu', question: '❓ Pergunta', rating: '⭐ Nota', ai: '🧠 IA', condition: '🔀 Condição', action: '⚡ Ação', end: '🏁 Fim' },
        text: 'Texto', textHint: 'Variáveis: {name} {first_name} {number} {var.x} {date} {time}; {/comando} roda o comando',
        media: 'Arquivos', addFile: 'Anexar um arquivo', library: 'ou um já enviado', uploading: 'Enviando…',
        variants: 'Variantes A/B (uma é sorteada; as estatísticas comparam)', addVariant: 'Adicionar uma variante', variant: 'Variante',
        style: 'Como', styles: { numbers: '1, 2, 3 (digitado)', letters: 'A, B, C (digitado)', poll: 'Enquete do WhatsApp (toque)' },
        options: 'Opções', option: 'Opção', synonyms: 'Também aceita (vírgula)', addOption: 'Adicionar uma opção', saveIn: 'Guardar a resposta na variável',
        hint: 'Linha abaixo das opções', invalidText: 'Quando a resposta não vale', maxInvalid: 'Respostas inválidas antes de', onInvalid: 'ir para',
        varName: 'Variável', validate: 'Conferir', validates: { text: 'qualquer texto', number: 'um número', email: 'um e-mail', phone: 'um telefone', cep: 'um CEP (8 dígitos)', cpf: 'um CPF (11 dígitos)', date: 'uma data (dd/mm/aaaa)', yesno: 'sim ou não', regex: 'uma regex' },
        regex: 'Regex', thanks: 'Agradecimento depois da nota', intro: 'Abertura', prompt: 'Instruções para a IA', faq: 'O que ela sabe (FAQ, preços, políticas)',
        maxTurns: 'Respostas antes de seguir', exitWords: 'Palavras para sair (vírgula)', onExit: 'Sair vai para',
        rules: 'Regras (vale a primeira verdadeira)', addRule: 'Adicionar uma regra', otherwise: 'Senão',
        ruleKinds: { var: 'uma variável', sender: 'quem mandou', hours: 'o horário', seen: 'já passou por aqui antes', tag: 'tem a etiqueta', random: 'sorteio (A/B)' },
        ops: { eq: 'é', neq: 'não é', contains: 'contém', regex: 'casa com a regex', gt: 'maior que', lt: 'menor que', empty: 'está vazia', filled: 'está preenchida' },
        value: 'Valor', percent: 'Porcentagem', business: 'no horário comercial', outside: 'fora do horário comercial', tag: 'Etiqueta',
        action: 'Ação', actions: { human: '👤 Passar para um humano', tag: '🏷️ Etiquetar o contato', untag: '🏷️ Tirar uma etiqueta', schedule: '⏰ Me lembrar depois', lead: '📇 Salvar o lead', webhook: '🌐 Chamar um webhook', command: '⚙️ Rodar um comando', forward: '↪️ Encaminhar', mirror: '🔁 Espelhar a conversa', notify: '🔔 Avisar', set: '✏️ Definir uma variável' },
        to: 'Para (vazio: o seu privado)', bridgeOn: 'Espelhar a conversa para eles (as respostas deles vão para o cliente)', hours: 'Horas em que o bot fica quieto (vazio: flows.humanHours)',
        tags: 'Etiquetas (vírgula)', inMinutes: 'Em minutos', url: 'URL', onError: 'Em erro, ir para', line: 'Comando', reply: 'Mandar a resposta para o cliente',
        what: 'O quê', whats: { summary: 'um resumo (as variáveis)', copy: 'uma cópia da mensagem', message: 'a própria mensagem (encaminhada)' }, template: 'Texto (opcional)',
        mirrorMode: 'Modo', mirrorModes: { bridge: '🔁 ponte: os atendentes respondem pelo bot', readonly: '👁️ só uma cópia' },
        setVar: 'Variável', setValue: 'Valor (com variáveis)',
        trigger: { title: 'Quando começa', any: 'Qualquer mensagem', first: 'A primeira mensagem de um contato', keywords: 'Palavras (uma por linha ou vírgula)', exact: 'A mensagem inteira precisa ser a palavra',
            regex: 'Ou uma regex (/.../i)', media: 'Tipo de mensagem', from: 'De', froms: { any: 'qualquer um', unknown: 'quem não está nos seus contatos', known: 'os seus contatos', people: 'estas pessoas' },
            where: 'Onde', wheres: { private: 'conversas privadas', groups: 'grupos', both: 'os dois' }, groups: 'Só estes grupos (vazio: todos)', hours: 'Quando', hourses: { always: 'sempre', business: 'no horário comercial', outside: 'fora do horário comercial' },
            tags: 'Só contatos com as etiquetas (vírgula)', mode: 'Tipo de fluxo', modes: { conversation: '💬 conversa: abre uma sessão, pergunta e espera', rule: '⚡ regra: roda na hora a cada mensagem que casa (encaminhar, espelhar, etiquetar…), nunca espera' } },
        mediaKinds: { image: 'foto', video: 'vídeo', audio: 'áudio', ptt: 'áudio de voz', document: 'documento', sticker: 'figurinha', location: 'localização' },
        settings: { expire: 'Encerrar depois de minutos sem resposta (vazio: flows.expireMinutes)', expireText: 'Mensagem quando encerra por falta de resposta', exitText: 'Mensagem quando o cliente sai',
            business: 'Horário comercial', days: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], from: 'Das', until: 'Até', shortcuts: 'Atalhos do cliente',
            menu: 'Menu de novo', human: 'Um humano', exit: 'Sair', includeAdmins: 'Também para os admins do bot', groupsOptIn: 'Também em grupos (com o gatilho acima)' },
        sim: { title: 'Simulador', hint: 'Roda o rascunho (mesmo sem salvar) no bot: nada é enviado.', send: 'Enviar', reset: 'Recomeçar', placeholder: 'Digite como o cliente…', vars: 'Variáveis', status: 'Situação' },
        statsDays: 'Últimos', days: 'dias', started: 'Conversas', ended: 'Concluídas', expired: 'Expiradas', exited: 'Saíram', human: 'Para humano', active: 'Abertas', avg: 'Tempo médio', leads: 'Leads', rating: 'Nota',
        byDay: 'Por dia', byHour: 'Por hora', funnel: 'Até onde foram', invalid: 'inválidas', optionsChosen: 'Opções escolhidas', ratings: 'Notas', abTest: 'Variantes A/B', shown: 'exibida', endedOf: 'concluídas',
        agents: 'Atendentes', services: 'atendimentos', firstReply: 'primeira resposta', resolution: 'até encerrar', none: 'Nada ainda.',
        sessions: 'Conversas', status: 'Situação', statuses: { '': 'todas', active: 'abertas', human: 'com humano', ended: 'concluídas', expired: 'expiradas', exited: 'saíram' }, step: 'Etapa', startedAt: 'Início', lastAt: 'Última',
        timeline: 'Etapas da conversa', leadsHint: (n) => `${n} leads coletados pela ação 📇. O CSV abre em qualquer planilha.`, downloadCsv: 'Baixar o CSV',
        checkOk: '✅ Nenhum problema encontrado.', check: 'Conferir', confirmLeave: 'Há mudanças não salvas. Sair mesmo assim?', leave: 'Sair'
    }
};

const FT = () => (state.lang === 'pt' ? FLOW_TEXT.pt : FLOW_TEXT.en);
const flowUi = { id: null, tab: 'steps', layout: 'cards', dirty: false, draft: null, meta: null, simKey: Math.random().toString(36).slice(2, 10), days: 7, status: '', pickers: [] };

const KIND_ORDER = ['message', 'menu', 'question', 'rating', 'ai', 'condition', 'action', 'end'];
const ACTION_ORDER = ['human', 'forward', 'mirror', 'notify', 'tag', 'untag', 'lead', 'schedule', 'webhook', 'command', 'set'];
const fmtDuration = (ms) => (ms == null ? '—' : ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${(ms / 3_600_000).toFixed(1)} h`);
const clone = (x) => JSON.parse(JSON.stringify(x));

/* the list */

async function showFlows(content) {
    if (flowUi.id) return showFlowEditor(content);
    const F = FT();
    const data = await (await api('/api/flows')).json();
    const refresh = () => showFlows(content);

    const newFlow = () => openForm({
        title: `＋ ${F.add}`,
        fields: [{ name: 'template', label: F.fromModel, type: 'select', options: [['', `📄 ${F.blank}`], ...data.templates.map(t => [t.key, `${t.name} · ${t.description}`])] },
            { name: 'name', label: F.name, type: 'text', placeholder: data.templates[0]?.name ?? '' }],
        submitLabel: `＋ ${F.add}`,
        onSubmit: async (body) => {
            const r = await manage({ section: 'flow', op: 'add', template: body.template, name: body.name.trim() || data.templates.find(t => t.key === body.template)?.name || F.add });
            if (!r.error) { flowUi.id = r.id; flowUi.tab = 'steps'; refresh(); }
            return r;
        }
    });
    const importInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
        const file = importInput.files[0];
        if (!file) return;
        const r = await manage({ section: 'flow', op: 'import', json: await file.text() });
        if (r.error) return messageBox(r.error);
        flowUi.id = r.id;
        refresh();
    } });

    const run = async (body) => {
        const r = await manage({ section: 'flow', ...body });
        if (r.error) messageBox(r.error);
        else {
            await refresh();
            if (r.turnedOff?.length) messageBox(F.othersOff(r.turnedOff));
        }
        return r;
    };
    const rows = data.flows.map(f => el('tr', { class: f.enabled ? '' : 'flow-off' },
        // on/off: a switch with its word (a dot alone said nothing)
        el('td', { class: 'nowrap', 'data-sort': f.enabled ? 1 : 0 }, el('label', { class: 'flow-state', title: f.enabled ? F.on : F.off },
            el('input', { type: 'checkbox', class: 'switch', checked: f.enabled, onchange: () => run({ op: 'toggle', id: f.id }) }),
            el('span', { class: f.enabled ? 'flow-on-word' : 'muted' }, f.enabled ? F.onWord : F.offWord))),
        el('td', {}, el('a', { href: '#', class: 'link', onclick: (e) => { e.preventDefault(); flowUi.id = f.id; flowUi.tab = 'steps'; refresh(); } }, f.name),
            f.problems.length ? el('span', { class: 'flow-warn', title: f.problems.join('\n') }, ` ⚠️ ${F.problems(f.problems.length)}`) : null),
        el('td', { class: 'muted' }, f.mode === 'rule' ? `⚡ ${F.rule}` : `💬 ${F.conversation}`),
        el('td', {}, triggerSummary(f.trigger)),
        el('td', { class: 'nowrap', 'data-sort': f.counters.today }, `${f.counters.today} ${F.today} · ${f.counters.active} ${F.open} · ${f.counters.human} ${F.withHuman}`),
        el('td', { class: 'nowrap muted' }, String(f.priority)),
        el('td', { class: 'row-actions' },
            el('button', { class: 'icon-btn', title: F.edit, onclick: () => { flowUi.id = f.id; flowUi.tab = 'steps'; refresh(); } }, '✏️'),
            el('button', { class: 'icon-btn', title: F.stats, onclick: () => { flowUi.id = f.id; flowUi.tab = 'stats'; refresh(); } }, '📊'),
            el('button', { class: 'icon-btn', title: F.duplicate, onclick: () => run({ op: 'duplicate', id: f.id }) }, '⧉'),
            el('a', { class: 'icon-btn', title: F.export, href: `/api/flows/export?id=${f.id}` }, '⬇'),
            el('button', { class: 'icon-btn', title: F.remove, onclick: () => confirmBox({ title: F.remove, text: F.removeText(f.name), action: () => run({ op: 'delete', id: f.id }) }) }, '🗑️'))));

    const queue = data.queue.length
        ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {}, el('thead', {}, el('tr', {}, Object.values(F.qcols).map(h => el('th', {}, h)))), el('tbody', {}, data.queue.map(q => el('tr', {},
            el('td', {}, `🙋 ${q.name || q.chat.split('@')[0]}`, el('span', { class: 'muted' }, ` +${q.chat.split('@')[0]}`)),
            el('td', { class: 'muted' }, q.flow ?? ''),
            el('td', { class: 'nowrap', 'data-sort': q.since }, `${F.since} ${fmtFull(q.since)}`),
            el('td', {}, q.bridge ? (q.agent ? `🔁 ${q.agent}` : `🔁 ${F.waiting}`) : ''),
            el('td', { class: 'row-actions' }, el('button', { class: 'btn', onclick: () => confirmBox({ title: F.close, text: F.closeText, submitLabel: `✅ ${F.close}`, action: () => run({ op: 'close', session: q.session }) }) }, `✅ ${F.close}`)))))), 'flow-queue'))
        : el('div', { class: 'muted' }, F.queueEmpty);
    const bridges = data.bridges.length ? [el('h3', {}, `🔁 ${F.bridges}`), el('div', { class: 'tablewrap' }, sortableTable(el('table', {}, el('thead', {}, el('tr', {}, Object.values(F.bcols).map(h => el('th', {}, h)))), el('tbody', {}, data.bridges.map(b => el('tr', {},
        el('td', {}, `${b.mode === 'bridge' ? '🔁' : '👁️'} ${b.name || b.chat.split('@')[0]}`), el('td', { class: 'muted' }, b.agents.join(', ')), el('td', { 'data-sort': b.since }, fmtFull(b.since)),
        el('td', { class: 'row-actions' }, el('button', { class: 'btn', onclick: () => run({ op: 'closeBridge', bridge: b.id }) }, F.closeBridge)))))), 'flow-bridges'))] : [];

    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-head' }, el('h2', {}, `🤖 ${F.title}`), el('div', { class: 'toolbar-inline' },
            el('button', { class: 'btn on', onclick: newFlow }, `＋ ${F.add}`),
            el('button', { class: 'btn', title: F.importHint, onclick: () => importInput.click() }, `⬆ ${F.import}`), importInput,
            el('button', { class: 'btn', onclick: refresh }, `↻ ${T.refresh}`))),
        el('p', { class: 'muted' }, F.subtitle),
        data.flows.length
            ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
                el('thead', {}, el('tr', {}, [F.state, F.name, F.kind, F.triggerCol, F.numbers, F.priority, ''].map(h => el('th', {}, h)))),
                el('tbody', {}, rows)), 'flows'))
            : el('div', { class: 'empty' }, F.empty),
        el('h3', {}, `🙋 ${F.queue}`), queue, ...bridges, directSection(data.direct, run, refresh)));
}

// The direct contacts (flows.direct): chips with ×, and ＋ with the contact picker
function directSection(list, run, refresh) {
    const F = FT();
    const label = (d) => (d.name ? `${d.name} +${d.number}` : `+${d.number}`);
    const add = () => openForm({
        title: `📵 ${F.direct}`,
        fields: [{ name: 'people', label: F.directWho, type: 'people' }],
        submitLabel: `＋ ${F.directAdd}`,
        onSubmit: async (body) => {
            const r = await manage({ section: 'flow', op: 'directAdd', people: body.people });
            if (!r.error) refresh();
            return r;
        }
    });
    return el('div', { class: 'flow-direct' },
        el('div', { class: 'page-head' }, el('h3', {}, `📵 ${F.direct}`), el('button', { class: 'btn', onclick: add }, `＋ ${F.directAdd}`)),
        el('p', { class: 'muted' }, F.directHint),
        list.length
            ? el('div', { class: 'chips' }, list.map(d => el('span', { class: 'chip', title: `+${d.number}` }, `👤 ${label(d)}`,
                el('button', { type: 'button', class: 'chip-x', title: T.remove, onclick: () => confirmBox({ title: F.direct, text: F.directRemove(label(d)), action: () => run({ op: 'directRemove', number: d.number }) }) }, '×'))))
            : el('div', { class: 'muted' }, F.directNone));
}

function triggerSummary(tr) {
    const F = FT();
    const parts = [];
    if (tr.any) parts.push(F.trigger.any);
    if (tr.first) parts.push(F.trigger.first);
    if (tr.keywords?.length) parts.push(tr.keywords.slice(0, 4).map(k => `"${k}"`).join(', '));
    if (tr.regex) parts.push(tr.regex);
    if (tr.media?.length) parts.push(tr.media.map(m => F.mediaKinds[m] ?? m).join('/'));
    if (tr.hours && tr.hours !== 'always') parts.push(F.trigger.hourses[tr.hours]);
    return parts.join(' · ') || '—';
}

/* the editor */

async function showFlowEditor(content) {
    const F = FT();
    if (!flowUi.draft || flowUi.meta?.id !== flowUi.id) {
        const response = await api(`/api/flows/item?id=${flowUi.id}`);
        if (!response.ok) { flowUi.id = null; return showFlows(content); }
        const item = await response.json();
        flowUi.meta = { id: item.id, name: item.name, enabled: item.enabled, priority: item.priority };
        flowUi.draft = clone(item.definition);
        flowUi.dirty = false;
    }
    const d = flowUi.draft;
    const dirtyMark = el('span', { class: 'muted flow-dirty' }, flowUi.dirty ? `● ${F.unsaved}` : '');
    const touch = () => { flowUi.dirty = true; dirtyMark.textContent = `● ${F.unsaved}`; };
    flowUi.touch = touch;

    const name = el('input', { type: 'text', value: flowUi.meta.name, class: 'flow-name', oninput: () => { flowUi.meta.name = name.value; touch(); } });
    const priority = el('input', { type: 'number', min: '0', max: '9999', value: String(flowUi.meta.priority), class: 'flow-priority', title: F.priorityHint, oninput: () => { flowUi.meta.priority = Number(priority.value); touch(); } });
    const enabled = el('button', { class: 'bell', title: flowUi.meta.enabled ? F.on : F.off, onclick: () => { flowUi.meta.enabled = !flowUi.meta.enabled; enabled.textContent = flowUi.meta.enabled ? '🟢' : '⚪'; touch(); } }, flowUi.meta.enabled ? '🟢' : '⚪');
    const problemsBox = el('div', { class: 'flow-problems' });

    const save = async () => {
        collectPickers();
        const r = await manage({ section: 'flow', op: 'save', id: flowUi.id, name: flowUi.meta.name, priority: flowUi.meta.priority, enabled: flowUi.meta.enabled, definition: flowUi.draft });
        if (r.error) return messageBox(r.error);
        flowUi.dirty = false;
        dirtyMark.textContent = `✓ ${F.saved}`;
        showProblems(problemsBox, r.problems);
        if (r.turnedOff?.length) messageBox(F.othersOff(r.turnedOff));
    };
    const check = async () => {
        collectPickers();
        const r = await manage({ section: 'flow', op: 'check', definition: flowUi.draft });
        showProblems(problemsBox, r.problems ?? [r.error], true);
    };
    const leave = () => {
        const go = () => { flowUi.id = null; flowUi.draft = null; showFlows(content); };
        if (!flowUi.dirty) return go();
        confirmBox({ title: F.leave, text: F.confirmLeave, submitLabel: F.leave, action: async () => { go(); return null; } });
    };

    const tabs = el('div', { class: 'flow-tabs' }, Object.entries(F.tabs).map(([key, label]) =>
        el('button', { class: `btn${flowUi.tab === key ? ' on' : ''}`, onclick: () => { collectPickers(); flowUi.tab = key; showFlowEditor(content); } }, label)));
    const body = el('div', { class: 'flow-body' });
    const sim = simulatorPanel();
    const layout = el('div', { class: `flow-layout${['stats', 'sessions', 'leads'].includes(flowUi.tab) ? ' wide' : ''}` }, body, ['stats', 'sessions', 'leads'].includes(flowUi.tab) ? null : sim);

    content.replaceChildren(el('div', { class: 'page flow-page' },
        el('div', { class: 'page-head' },
            el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn', onclick: leave }, `← ${F.back}`), enabled, name),
            el('div', { class: 'toolbar-inline' }, el('label', { class: 'muted' }, `${F.priority} `, priority), dirtyMark,
                el('button', { class: 'btn', onclick: check }, `🔎 ${F.check}`),
                el('a', { class: 'btn', href: `/api/flows/export?id=${flowUi.id}` }, '⬇ .json'),
                el('button', { class: 'btn on', onclick: save }, `💾 ${F.save}`))),
        problemsBox, tabs, layout));

    flowUi.pickers = [];
    if (flowUi.tab === 'steps') drawSteps(body, d);
    else if (flowUi.tab === 'trigger') drawTrigger(body, d);
    else if (flowUi.tab === 'settings') drawSettings(body, d);
    else if (flowUi.tab === 'stats') await drawStats(body);
    else if (flowUi.tab === 'sessions') await drawSessions(body);
    else if (flowUi.tab === 'leads') await drawLeads(body);
}

function showProblems(box, problems, always = false) {
    const F = FT();
    box.replaceChildren(...(problems?.length ? problems.map(p => el('div', { class: 'warning' }, `⚠️ ${p}`)) : (always ? [el('div', { class: 'muted' }, F.checkOk)] : [])));
}

// The pickers of people (agents, the trigger's people and groups): read back into the draft before saving or leaving
function collectPickers() {
    for (const p of flowUi.pickers) p.target[p.key] = p.picker.pickerValue();
}

function picker(target, key, single = false) {
    const p = peoplePicker({ single }, Array.isArray(target[key]) ? target[key] : []);
    p.addEventListener('click', () => flowUi.touch?.());
    flowUi.pickers.push({ target, key, picker: p });
    return p;
}

/* small inputs bound to the draft */

const field = (label, input, hint = null) => el('label', { class: 'field' }, el('span', {}, label), input, hint ? el('span', { class: 'muted flow-hint' }, hint) : null);

function bindText(obj, key, { area = false, placeholder = '', rows = 3, type = 'text' } = {}) {
    const props = { placeholder, oninput: (e) => { obj[key] = type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value; flowUi.touch?.(); } };
    if (area) return el('textarea', { rows: String(rows), ...props }, String(obj[key] ?? ''));
    return el('input', { type, value: obj[key] == null ? '' : String(obj[key]), ...props });
}

function bindCheck(obj, key, label) {
    return el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: Boolean(obj[key]), onchange: (e) => { obj[key] = e.target.checked; flowUi.touch?.(); } }), el('span', {}, label));
}

function bindSelect(obj, key, options, { onchange = null } = {}) {
    return el('select', { onchange: (e) => { obj[key] = e.target.value; flowUi.touch?.(); onchange?.(e.target.value); } },
        options.map(([v, label]) => el('option', { value: v, selected: String(obj[key] ?? '') === String(v) }, label)));
}

function nextOptions(d, self = null, withHuman = true) {
    const F = FT();
    return [['', F.endFlow], ...d.nodes.filter(n => n.id !== self).map(n => [n.id, `${F.kinds[n.kind]?.split(' ')[0] ?? ''} ${n.name || n.id}`]), ...(withHuman ? [['human', F.humanNext]] : [])];
}

const nextSelect = (d, obj, key, self) => bindSelect(obj, key, nextOptions(d, self), { onchange: () => flowUi.redraw?.() });

/* the steps: cards */

function newNode(d, kind) {
    let i = d.nodes.length + 1;
    while (d.nodes.some(n => n.id === `s${i}`)) i++;
    const node = { id: `s${i}`, kind, name: `${FT().kinds[kind].split(' ').slice(1).join(' ')} ${i}`, text: '', pos: { x: 40 + (d.nodes.length % 4) * 260, y: 40 + Math.floor(d.nodes.length / 4) * 150 } };
    if (kind === 'menu') Object.assign(node, { style: 'numbers', options: [{ label: '', next: '' }, { label: '', next: '' }] });
    if (kind === 'question') Object.assign(node, { var: `answer${i}`, validate: 'text' });
    if (kind === 'condition') Object.assign(node, { rules: [{ kind: 'var', var: '', op: 'eq', value: '', next: '' }], else: '' });
    if (kind === 'action') Object.assign(node, { action: 'human', to: [] });
    if (kind === 'ai') Object.assign(node, { maxTurns: 6, exitWords: '#' });
    d.nodes.push(node);
    if (!d.start) d.start = node.id;
    return node;
}

function drawSteps(body, d) {
    const F = FT();
    const redraw = () => { collectPickers(); flowUi.pickers = []; drawSteps(body, d); };
    flowUi.redraw = redraw;
    const adder = el('select', { onchange: (e) => { if (!e.target.value) return; const n = newNode(d, e.target.value); flowUi.touch(); flowUi.focus = n.id; redraw(); } },
        el('option', { value: '' }, `＋ ${F.addStep}`), KIND_ORDER.map(k => el('option', { value: k }, F.kinds[k])));
    const head = el('div', { class: 'toolbar-inline flow-steps-head' },
        el('button', { class: `btn${flowUi.layout === 'cards' ? ' on' : ''}`, onclick: () => { flowUi.layout = 'cards'; redraw(); } }, `🗂️ ${F.cards}`),
        el('button', { class: `btn${flowUi.layout === 'canvas' ? ' on' : ''}`, onclick: () => { flowUi.layout = 'canvas'; redraw(); } }, `🧭 ${F.canvas}`),
        adder);
    if (flowUi.layout === 'canvas') {
        body.replaceChildren(head, drawCanvas(d, redraw));
        return;
    }
    const cards = d.nodes.map((n, i) => nodeCard(d, n, i, redraw));
    body.replaceChildren(head, el('div', { class: 'flow-cards' }, cards));
    if (flowUi.focus) {
        document.getElementById(`flow-node-${flowUi.focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        flowUi.focus = null;
    }
}

function nodeCard(d, n, i, redraw) {
    const F = FT();
    const isStart = d.start === n.id;
    const move = (delta) => {
        const j = i + delta;
        if (j < 0 || j >= d.nodes.length) return;
        [d.nodes[i], d.nodes[j]] = [d.nodes[j], d.nodes[i]];
        flowUi.touch();
        redraw();
    };
    const remove = () => {
        d.nodes.splice(i, 1);
        if (d.start === n.id) d.start = d.nodes[0]?.id ?? null;
        flowUi.touch();
        redraw();
    };
    return el('div', { class: `flow-card${isStart ? ' start' : ''}`, id: `flow-node-${n.id}` },
        el('div', { class: 'flow-card-head' },
            el('span', { class: 'flow-kind' }, F.kinds[n.kind]),
            el('input', { type: 'text', class: 'flow-node-name', value: n.name ?? '', oninput: (e) => { n.name = e.target.value; flowUi.touch(); } }),
            el('code', { class: 'muted' }, n.id),
            el('span', { class: 'grow' }),
            isStart ? el('span', { class: 'flow-start', title: F.start }, `▶ ${F.start}`) : el('button', { class: 'icon-btn', title: F.makeStart, onclick: () => { d.start = n.id; flowUi.touch(); redraw(); } }, '▶'),
            el('button', { class: 'icon-btn', title: F.up, onclick: () => move(-1) }, '↑'),
            el('button', { class: 'icon-btn', title: F.down, onclick: () => move(1) }, '↓'),
            el('button', { class: 'icon-btn', title: F.del, onclick: remove }, '🗑️')),
        el('div', { class: 'flow-card-body' }, nodeFields(d, n, redraw)));
}

function textField(n, key = 'text', label = null) {
    const F = FT();
    return field(label ?? F.text, bindText(n, key, { area: true }), F.textHint);
}

function nodeFields(d, n, redraw) {
    const F = FT();
    switch (n.kind) {
    case 'message':
        return [textField(n), mediaField(n), variantsField(n, redraw), field(F.next, nextSelect(d, n, 'next', n.id))];
    case 'menu':
        return [textField(n), mediaField(n),
            field(F.style, bindSelect(n, 'style', Object.entries(F.styles))),
            optionsField(d, n, redraw),
            field(F.saveIn, bindText(n, 'var', { placeholder: 'interest' })),
            field(F.hint, bindText(n, 'hint')),
            invalidFields(d, n)];
    case 'question':
        return [textField(n), mediaField(n),
            field(F.varName, bindText(n, 'var', { placeholder: 'email' })),
            field(F.validate, bindSelect(n, 'validate', Object.entries(F.validates), { onchange: redraw })),
            n.validate === 'regex' ? field(F.regex, bindText(n, 'regex', { placeholder: '/^\\d{5}$/' })) : null,
            invalidFields(d, n), field(F.next, nextSelect(d, n, 'next', n.id))];
    case 'rating':
        return [textField(n), field(F.thanks, bindText(n, 'thanks')), invalidFields(d, n), field(F.next, nextSelect(d, n, 'next', n.id))];
    case 'ai':
        return [field(F.intro, bindText(n, 'text', { area: true, rows: 2 })), field(F.prompt, bindText(n, 'prompt', { area: true, rows: 3 })),
            field(F.faq, bindText(n, 'faq', { area: true, rows: 5 })), field(F.maxTurns, bindText(n, 'maxTurns', { type: 'number' })),
            field(F.exitWords, bindText(n, 'exitWords')), field(F.onExit, nextSelect(d, n, 'onExit', n.id)), field(F.next, nextSelect(d, n, 'next', n.id))];
    case 'condition':
        return [rulesField(d, n, redraw), field(F.otherwise, nextSelect(d, n, 'else', n.id))];
    case 'action':
        return [field(F.action, bindSelect(n, 'action', ACTION_ORDER.map(a => [a, F.actions[a]]), { onchange: redraw })), ...actionFields(d, n), n.action === 'human' ? null : field(F.next, nextSelect(d, n, 'next', n.id))];
    case 'end':
        return [textField(n), mediaField(n)];
    default:
        return [];
    }
}

function invalidFields(d, n) {
    const F = FT();
    return el('div', { class: 'flow-row' },
        field(F.invalidText, bindText(n, 'invalidText')),
        field(F.maxInvalid, bindText(n, 'maxInvalid', { type: 'number', placeholder: '3' })),
        field(F.onInvalid, bindSelect(n, 'onInvalid', [['', F.humanNext], ...nextOptions(d, n.id, false).slice(1)])));
}

function optionsField(d, n, redraw) {
    const F = FT();
    n.options ??= [];
    const keys = n.style === 'letters' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : null;
    return el('div', { class: 'flow-sub' }, el('div', { class: 'flow-sub-title' }, F.options),
        n.options.map((o, i) => el('div', { class: 'flow-row' },
            el('span', { class: 'flow-key' }, keys ? keys[i] : String(i + 1)),
            field(F.option, bindText(o, 'label')),
            field(F.synonyms, bindText(o, 'synonyms')),
            field(F.next, nextSelect(d, o, 'next', null)),
            el('button', { class: 'icon-btn', title: F.del, onclick: () => { n.options.splice(i, 1); flowUi.touch(); redraw(); } }, '×'))),
        el('button', { class: 'btn', onclick: () => { n.options.push({ label: '', next: '' }); flowUi.touch(); redraw(); } }, `＋ ${F.addOption}`));
}

function variantsField(n, redraw) {
    const F = FT();
    n.variants ??= [];
    return el('details', { class: 'flow-sub', open: n.variants.length > 0 }, el('summary', {}, F.variants),
        n.variants.map((v, i) => el('div', { class: 'flow-row' },
            field(`${F.variant} ${String.fromCharCode(66 + i)}`, bindText(v, 'text', { area: true, rows: 2 })),
            el('button', { class: 'icon-btn', title: F.del, onclick: () => { n.variants.splice(i, 1); flowUi.touch(); redraw(); } }, '×'))),
        el('button', { class: 'btn', onclick: () => { n.variants.push({ text: '' }); flowUi.touch(); redraw(); } }, `＋ ${F.addVariant}`));
}

function rulesField(d, n, redraw) {
    const F = FT();
    n.rules ??= [];
    const ruleInputs = (r) => {
        switch (r.kind) {
        case 'var': return [field(F.varName, bindText(r, 'var')), field('', bindSelect(r, 'op', Object.entries(F.ops), { onchange: redraw })),
            ['empty', 'filled'].includes(r.op) ? null : field(F.value, bindText(r, 'value'))];
        case 'sender': return [field('', picker(r, 'people'))];
        case 'hours': return [field('', bindSelect(r, 'value', [['business', F.business], ['outside', F.outside]]))];
        case 'tag': return [field(F.tag, bindText(r, 'tag'))];
        case 'random': return [field(F.percent, bindText(r, 'percent', { type: 'number', placeholder: '50' }))];
        default: return [];
        }
    };
    return el('div', { class: 'flow-sub' }, el('div', { class: 'flow-sub-title' }, F.rules),
        n.rules.map((r, i) => el('div', { class: 'flow-row' },
            field('', bindSelect(r, 'kind', Object.entries(F.ruleKinds), { onchange: redraw })),
            ...ruleInputs(r),
            field(F.next, nextSelect(d, r, 'next', null)),
            el('button', { class: 'icon-btn', title: F.del, onclick: () => { n.rules.splice(i, 1); flowUi.touch(); redraw(); } }, '×'))),
        el('button', { class: 'btn', onclick: () => { n.rules.push({ kind: 'var', op: 'eq', next: '' }); flowUi.touch(); redraw(); } }, `＋ ${F.addRule}`));
}

function actionFields(d, n) {
    const F = FT();
    switch (n.action) {
    case 'human': return [textField(n), field(F.to, picker(n, 'to')), bindCheck(n, 'bridge', F.bridgeOn), field(F.hours, bindText(n, 'hours', { type: 'number' }))];
    case 'tag': case 'untag': return [field(F.tags, bindText(n, 'tags', { placeholder: 'vip, lead' }))];
    case 'schedule': return [field(F.inMinutes, bindText(n, 'inMinutes', { type: 'number', placeholder: '60' })), textField(n), field(F.to, picker(n, 'to'))];
    case 'webhook': return [field(F.url, bindText(n, 'url', { placeholder: 'https://example.com/hook' })), field(F.onError, nextSelect(d, n, 'onError', n.id))];
    case 'command': return [field(F.line, bindText(n, 'line', { placeholder: '/stocks USD' })), bindCheck(n, 'reply', F.reply)];
    case 'forward': return [field(F.to, picker(n, 'to')), field(F.what, bindSelect(n, 'what', Object.entries(F.whats))), field(F.template, bindText(n, 'template', { area: true, rows: 2 }), F.textHint)];
    case 'mirror': return [field(F.to, picker(n, 'to')), field(F.mirrorMode, bindSelect(n, 'mode', Object.entries(F.mirrorModes)))];
    case 'notify': return [field(F.to, picker(n, 'to')), textField(n)];
    case 'set': return [el('div', { class: 'flow-row' }, field(F.setVar, bindText(n, 'var')), field(F.setValue, bindText(n, 'value')))];
    default: return [];
    }
}

/* the files of a step: upload, or one of the library */

function mediaField(n) {
    const F = FT();
    n.media ??= [];
    const chips = el('div', { class: 'chips' });
    const draw = () => chips.replaceChildren(...n.media.map((id, i) => el('span', { class: 'chip' },
        el('a', { href: `/api/flows/media?id=${id}`, target: '_blank', rel: 'noopener' }, `📎 ${flowUi.mediaNames?.[id] ?? id.slice(0, 8)}`),
        el('button', { type: 'button', class: 'chip-x', onclick: () => { n.media.splice(i, 1); flowUi.touch(); draw(); } }, '×'))));
    const status = el('span', { class: 'muted' });
    const input = el('input', { type: 'file', hidden: true, onchange: async () => {
        const file = input.files[0];
        if (!file) return;
        status.textContent = F.uploading;
        const p = new URLSearchParams({ name: file.name, mime: file.type || 'application/octet-stream' });
        const response = await api(`/api/flows/upload?${p}`, { method: 'POST', headers: { 'X-Zapbot-Upload': '1', 'Content-Type': 'application/octet-stream' }, body: file });
        const r = await response.json().catch(() => ({}));
        status.textContent = '';
        input.value = '';
        if (!response.ok) return messageBox(r.error ?? 'error');
        (flowUi.mediaNames ??= {})[r.id] = r.name;
        n.media.push(r.id);
        flowUi.touch();
        draw();
    } });
    const library = el('select', { onfocus: async () => {
        if (library.dataset.loaded) return;
        library.dataset.loaded = '1';
        const { media } = await (await api('/api/flows')).json();
        flowUi.mediaNames = Object.fromEntries(media.map(m => [m.id, m.name]));
        library.append(...media.map(m => el('option', { value: m.id }, `${m.name} (${m.mime})`)));
        draw();
    }, onchange: () => { if (library.value) { n.media.push(library.value); flowUi.touch(); draw(); library.value = ''; } } }, el('option', { value: '' }, F.library));
    draw();
    return el('div', { class: 'field' }, el('span', {}, F.media), chips,
        el('div', { class: 'toolbar-inline' }, el('button', { type: 'button', class: 'btn', onclick: () => input.click() }, `📎 ${F.addFile}`), library, status, input));
}

/* the steps: the canvas (drag the steps; each arrow is a way out) */

const FLOW_SVG_NS = 'http://www.w3.org/2000/svg';
const flowSvg = (tag, attrs = {}, ...children) => {
    const node = document.createElementNS(FLOW_SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, v);
    for (const c of children.flat()) if (c != null) node.append(c);
    return node;
};

function exits(n) {
    const out = [];
    const add = (to, label) => { if (to) out.push({ to, label }); };
    add(n.next, '');
    (n.options ?? []).forEach((o, i) => add(o.next, o.label || String(i + 1)));
    (n.rules ?? []).forEach((r, i) => add(r.next, `#${i + 1}`));
    add(n.else, '↳');
    add(n.onInvalid, '⚠️');
    add(n.onExit, '🚪');
    add(n.onError, '❌');
    return out;
}

function autoLayout(d) {
    // breadth first from the first step: each level a row
    const level = new Map();
    const queue = d.start ? [d.start] : [];
    if (d.start) level.set(d.start, 0);
    while (queue.length) {
        const id = queue.shift();
        const n = d.nodes.find(x => x.id === id);
        if (!n) continue;
        for (const e of exits(n)) if (!level.has(e.to) && d.nodes.some(x => x.id === e.to)) { level.set(e.to, level.get(id) + 1); queue.push(e.to); }
    }
    const columns = new Map();
    for (const n of d.nodes) {
        const l = level.get(n.id) ?? (Math.max(0, ...level.values()) + 1);
        const c = columns.get(l) ?? 0;
        columns.set(l, c + 1);
        n.pos = { x: 40 + c * 250, y: 40 + l * 140 };
    }
}

function drawCanvas(d, redraw) {
    const F = FT();
    const W = 200, H = 64;
    if (d.nodes.some(n => !n.pos)) autoLayout(d);
    const width = Math.max(900, ...d.nodes.map(n => n.pos.x + W + 60));
    const height = Math.max(500, ...d.nodes.map(n => n.pos.y + H + 60));
    const root = flowSvg('svg', { class: 'flow-canvas', width, height, viewBox: `0 0 ${width} ${height}` },
        flowSvg('defs', {}, flowSvg('marker', { id: 'flow-arrow', viewBox: '0 0 10 10', refX: '10', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' },
            flowSvg('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'flow-arrow-head' }))));
    const edges = flowSvg('g', {});
    const boxes = flowSvg('g', {});
    root.append(edges, boxes);

    const drawEdges = () => {
        edges.replaceChildren();
        for (const n of d.nodes) {
            for (const e of exits(n)) {
                const target = e.to === 'human' ? null : d.nodes.find(x => x.id === e.to);
                const x1 = n.pos.x + W / 2, y1 = n.pos.y + H;
                const x2 = target ? target.pos.x + W / 2 : x1 + 120, y2 = target ? target.pos.y : y1 + 50;
                const mid = (y1 + y2) / 2;
                edges.append(flowSvg('path', { d: `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`, class: `flow-edge${target ? '' : ' human'}`, 'marker-end': 'url(#flow-arrow)' }));
                // the label near the arrow's end: the labels of one menu do not pile up in the middle
                if (e.label) edges.append(flowSvg('text', { x: x1 + (x2 - x1) * 0.8 + 6, y: y1 + (y2 - y1) * 0.8, class: 'flow-edge-label' }, String(e.label).slice(0, 18)));
                if (!target) edges.append(flowSvg('text', { x: x2 - 10, y: y2 + 14, class: 'flow-edge-label' }, '👤'));
            }
        }
    };

    for (const n of d.nodes) {
        const g = flowSvg('g', { class: `flow-box${d.start === n.id ? ' start' : ''}`, transform: `translate(${n.pos.x} ${n.pos.y})` },
            flowSvg('rect', { width: W, height: H, rx: '10' }),
            flowSvg('text', { x: '12', y: '24', class: 'flow-box-kind' }, F.kinds[n.kind]),
            flowSvg('text', { x: '12', y: '46', class: 'flow-box-name' }, `${d.start === n.id ? '▶ ' : ''}${n.name || n.id}`.slice(0, 28)));
        let drag = null;
        g.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, px: n.pos.x, py: n.pos.y, moved: false }; g.setPointerCapture(e.pointerId); });
        g.addEventListener('pointermove', (e) => {
            if (!drag) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
            n.pos = { x: Math.max(0, Math.round((drag.px + dx) / 10) * 10), y: Math.max(0, Math.round((drag.py + dy) / 10) * 10) };
            g.setAttribute('transform', `translate(${n.pos.x} ${n.pos.y})`);
            drawEdges();
        });
        g.addEventListener('pointerup', () => {
            if (drag?.moved) flowUi.touch();
            else { flowUi.layout = 'cards'; flowUi.focus = n.id; redraw(); }
            drag = null;
        });
        boxes.append(g);
    }
    drawEdges();
    return el('div', {}, el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn', onclick: () => { autoLayout(d); flowUi.touch(); redraw(); } }, `✨ ${F.layout}`)),
        el('div', { class: 'flow-canvas-wrap' }, root));
}

/* the trigger and the settings */

function drawTrigger(body, d) {
    const F = FT();
    const tr = d.trigger;
    const redraw = () => { collectPickers(); flowUi.pickers = []; drawTrigger(body, d); };
    const keywords = el('textarea', { rows: '3', oninput: (e) => { tr.keywords = e.target.value.split(/[,\n]/).map(x => x.trim()).filter(Boolean); flowUi.touch(); } }, (tr.keywords ?? []).join('\n'));
    const media = el('div', { class: 'toolbar-inline' }, Object.entries(F.mediaKinds).map(([k, label]) => el('label', { class: 'check' },
        el('input', { type: 'checkbox', checked: (tr.media ?? []).includes(k), onchange: (e) => { tr.media = (tr.media ?? []).filter(x => x !== k).concat(e.target.checked ? [k] : []); flowUi.touch(); } }), el('span', {}, label))));
    body.replaceChildren(el('div', { class: 'flow-form' },
        field(F.trigger.mode, bindSelect(d, 'mode', Object.entries(F.trigger.modes))),
        el('h3', {}, F.trigger.title),
        bindCheck(tr, 'any', F.trigger.any), bindCheck(tr, 'first', F.trigger.first),
        field(F.trigger.keywords, keywords), bindCheck(tr, 'exact', F.trigger.exact),
        field(F.trigger.regex, bindText(tr, 'regex', { placeholder: '/pre(ç|c)o/i' })),
        field(F.trigger.media, media),
        field(F.trigger.from, bindSelect(tr, 'from', Object.entries(F.trigger.froms), { onchange: redraw })),
        tr.from === 'people' ? field('', picker(tr, 'people')) : null,
        field(F.trigger.where, bindSelect(tr, 'where', Object.entries(F.trigger.wheres), { onchange: redraw })),
        tr.where !== 'private' ? field(F.trigger.groups, picker(tr, 'groups')) : null,
        field(F.trigger.hours, bindSelect(tr, 'hours', Object.entries(F.trigger.hourses))),
        field(F.trigger.tags, el('input', { type: 'text', value: (tr.tags ?? []).join(', '), oninput: (e) => { tr.tags = e.target.value.split(',').map(x => x.trim()).filter(Boolean); flowUi.touch(); } }))));
}

function drawSettings(body, d) {
    const F = FT();
    const s = d.settings;
    s.business ??= { days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' };
    s.shortcuts ??= {};
    const days = el('div', { class: 'toolbar-inline' }, F.settings.days.map((label, i) => el('label', { class: 'check' },
        el('input', { type: 'checkbox', checked: s.business.days.includes(i), onchange: (e) => { s.business.days = s.business.days.filter(x => x !== i).concat(e.target.checked ? [i] : []).sort(); flowUi.touch(); } }), el('span', {}, label))));
    body.replaceChildren(el('div', { class: 'flow-form' },
        field(F.settings.expire, bindText(s, 'expireMinutes', { type: 'number' })),
        field(F.settings.expireText, bindText(s, 'expireText', { area: true, rows: 2 })),
        field(F.settings.exitText, bindText(s, 'exitText', { area: true, rows: 2 })),
        el('h3', {}, F.settings.business), days,
        el('div', { class: 'flow-row' }, field(F.settings.from, bindText(s.business, 'from', { type: 'time' })), field(F.settings.until, bindText(s.business, 'to', { type: 'time' }))),
        el('h3', {}, F.settings.shortcuts),
        el('div', { class: 'flow-row' }, field(F.settings.menu, bindText(s.shortcuts, 'menu')), field(F.settings.human, bindText(s.shortcuts, 'human')), field(F.settings.exit, bindText(s.shortcuts, 'exit'))),
        bindCheck(s, 'includeAdmins', F.settings.includeAdmins), bindCheck(s, 'groupsOptIn', F.settings.groupsOptIn)));
}

/* the simulator: the draft on the bot's engine */

function simulatorPanel() {
    const F = FT();
    const log = el('div', { class: 'sim-log' });
    const vars = el('pre', { class: 'sim-vars muted' });
    const input = el('input', { type: 'text', placeholder: F.sim.placeholder });
    const bubble = (r, mine = false) => {
        if (r.note) return el('div', { class: 'bubble note' }, r.note);
        return el('div', { class: `bubble ${mine ? 'me' : 'bot'}` },
            ...(r.media ?? []).map(m => (/^image\//.test(m.mime)
                ? el('img', { class: 'sim-img', src: `/api/flows/media?id=${m.id}`, alt: m.name })
                : el('a', { href: `/api/flows/media?id=${m.id}`, target: '_blank', rel: 'noopener' }, `📎 ${m.name}`))),
            // the bot's text as WhatsApp shows it (*bold*, _italic_...); what you typed stays as typed
            r.text ? el('div', { class: 'sim-text' }, ...(mine ? [r.text] : waText(r.text))) : null,
            r.poll ? el('div', { class: 'sim-poll' }, r.poll.map(o => el('button', { class: 'btn', onclick: () => send(o) }, o))) : null);
    };
    const show = (r, typed) => {
        if (typed !== null) log.append(bubble({ text: typed }, true));
        for (const x of r.replies ?? []) log.append(bubble(x));
        if (r.error) log.append(el('div', { class: 'bubble note' }, `❌ ${r.error}`));
        vars.textContent = `${F.sim.status}: ${r.status ?? '?'}${r.node ? ` · ${r.node}` : ''}\n${F.sim.vars}: ${JSON.stringify(Object.fromEntries(Object.entries(r.vars ?? {}).filter(([k]) => !k.startsWith('_'))), null, 1)}`;
        log.scrollTop = log.scrollHeight;
    };
    const send = async (text) => {
        collectPickers();
        const r = await manage({ section: 'flow', op: 'simulate', id: flowUi.id, key: flowUi.simKey, definition: flowUi.draft, text });
        show(r, text);
    };
    const reset = async () => {
        collectPickers();
        log.replaceChildren();
        const r = await manage({ section: 'flow', op: 'simulate', id: flowUi.id, key: flowUi.simKey, definition: flowUi.draft, reset: true });
        show(r, null);
    };
    const form = el('form', { class: 'sim-input', onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; send(text); } },
        input, el('button', { class: 'btn on', type: 'submit' }, F.sim.send));
    const panel = el('div', { class: 'sim-panel' },
        el('div', { class: 'page-head' }, el('strong', {}, `🧪 ${F.sim.title}`), el('button', { class: 'btn', onclick: reset }, `↺ ${F.sim.reset}`)),
        el('div', { class: 'muted' }, F.sim.hint), log, form, vars);
    setTimeout(reset, 0);
    return panel;
}

/* the statistics, the conversations, the leads */

const bars = (items, max = Math.max(1, ...items.map(i => i.n))) => el('div', { class: 'flow-bars' }, items.map(i => el('div', { class: 'flow-bar-row' },
    el('span', { class: 'flow-bar-label' }, i.label), el('span', { class: 'barcell' }, el('span', { class: 'fill', style: `width:${Math.round(i.n / max * 100)}%` }), el('span', { class: 'num' }, i.text ?? String(i.n))))));

async function drawStats(body) {
    const F = FT();
    const s = await (await api(`/api/flows/stats?id=${flowUi.id}&days=${flowUi.days}`)).json();
    const t = s.totals;
    const pct = (n) => (t.started ? ` (${Math.round(n / t.started * 100)}%)` : '');
    const card = (label, value) => el('div', { class: 'card' }, el('div', { class: 'card-value' }, String(value)), el('div', { class: 'card-label' }, label));
    const days = el('select', { onchange: (e) => { flowUi.days = Number(e.target.value); drawStats(body); } }, [7, 30, 90, 365].map(n => el('option', { value: n, selected: n === flowUi.days }, `${F.statsDays} ${n} ${F.days}`)));
    const section = (title, node) => [el('h3', {}, title), node];
    body.replaceChildren(el('div', { class: 'flow-stats' },
        el('div', { class: 'toolbar-inline' }, days),
        el('div', { class: 'cards' }, card(F.started, t.started), card(F.ended, `${t.ended}${pct(t.ended)}`), card(F.expired, t.expired), card(F.exited, t.exited),
            card(F.human, t.human), card(F.active, t.active), card(F.avg, fmtDuration(t.avgDurationMs)), card(F.leads, t.leads), card(F.rating, s.ratings.avg ?? '—')),
        ...section(F.byDay, s.byDay.length ? bars(s.byDay.map(x => ({ label: x.day.slice(5), n: x.n }))) : el('div', { class: 'muted' }, F.none)),
        ...section(F.byHour, s.byHour.some(Boolean) ? bars(s.byHour.map((n, h) => ({ label: `${String(h).padStart(2, '0')}h`, n })).filter(x => x.n)) : el('div', { class: 'muted' }, F.none)),
        ...section(F.funnel, bars(s.funnel.map(n => ({ label: `${F.kinds[n.kind]?.split(' ')[0] ?? ''} ${n.name}`, n: n.reached, text: `${n.reached}${n.invalid ? ` · ⚠️ ${n.invalid} ${F.invalid}` : ''}` })), Math.max(1, t.started))),
        ...section(F.optionsChosen, s.options.length ? el('div', {}, s.options.map(o => el('div', {}, el('strong', {}, o.name), bars(o.options.map(x => ({ label: x.label, n: x.n })))))) : el('div', { class: 'muted' }, F.none)),
        ...section(F.ratings, s.ratings.total ? bars(s.ratings.counts.map((n, i) => ({ label: '⭐'.repeat(i + 1), n }))) : el('div', { class: 'muted' }, F.none)),
        ...(s.variants.length ? section(F.abTest, el('div', {}, s.variants.map(v => el('div', {}, el('strong', {}, v.name),
            bars(v.variants.map(x => ({ label: x.variant ? `${F.variant} ${String.fromCharCode(65 + x.variant)}` : `${F.variant} A`, n: x.shown, text: `${x.shown} ${F.shown} · ${x.ended} ${F.endedOf} (${x.shown ? Math.round(x.ended / x.shown * 100) : 0}%)` }))))))) : []),
        ...section(F.agents, s.agents.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {}, el('thead', {}, el('tr', {}, Object.values(F.acols).map(h => el('th', {}, h)))), el('tbody', {}, s.agents.map(a => el('tr', {},
            el('td', {}, a.name), el('td', { 'data-sort': a.count }, `${a.count} ${F.services}`), el('td', { 'data-sort': a.firstReplyMs ?? '' }, `${F.firstReply} ${fmtDuration(a.firstReplyMs)}`), el('td', { 'data-sort': a.resolutionMs ?? '' }, `${F.resolution} ${fmtDuration(a.resolutionMs)}`))))), 'flow-agents')) : el('div', { class: 'muted' }, F.none))));
}

async function drawSessions(body) {
    const F = FT();
    const { sessions } = await (await api(`/api/flows/sessions?id=${flowUi.id}${flowUi.status ? `&status=${flowUi.status}` : ''}`)).json();
    const filter = el('select', { onchange: (e) => { flowUi.status = e.target.value; drawSessions(body); } }, Object.entries(F.statuses).map(([k, label]) => el('option', { value: k, selected: k === flowUi.status }, label)));
    const open = async (id) => {
        const s = await (await api(`/api/flows/session?id=${id}`)).json();
        openForm({
            title: `${F.timeline} · ${s.name || s.chat.split('@')[0]}`,
            fields: [{ type: 'note', name: 'events', text: s.events.map(e => `${fmtFull(e.at)} · ${e.kind}${e.node_id ? ` · ${e.node_id}` : ''}${e.value ? ` · ${e.value}` : ''}`).join('\n') || F.none },
                { type: 'note', name: 'vars', text: `${F.sim.vars}: ${JSON.stringify(Object.fromEntries(Object.entries(s.vars).filter(([k]) => !k.startsWith('_'))))}` }],
            submitLabel: 'OK', noCancel: true, onSubmit: async () => null
        });
    };
    body.replaceChildren(el('div', {}, el('div', { class: 'toolbar-inline' }, filter),
        sessions.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, [T.col.who ?? 'who', F.status, F.step, F.startedAt, F.lastAt].map(h => el('th', {}, h)))),
            el('tbody', {}, sessions.map(s => el('tr', { class: 'clickable', onclick: () => open(s.id) },
                el('td', {}, `${s.name || '?'} `, el('span', { class: 'muted' }, `+${s.chat.split('@')[0]}`)),
                el('td', {}, F.statuses[s.status] ?? s.status), el('td', { class: 'muted' }, s.node ?? ''),
                el('td', { class: 'nowrap', 'data-sort': s.started }, fmtFull(s.started)), el('td', { class: 'nowrap', 'data-sort': s.updated }, fmtFull(s.updated)))))), 'flow-sessions'))
            : el('div', { class: 'empty' }, F.none)));
}

async function drawLeads(body) {
    const F = FT();
    const s = await (await api(`/api/flows/stats?id=${flowUi.id}&days=365`)).json();
    body.replaceChildren(el('div', { class: 'flow-form' },
        el('p', { class: 'muted' }, F.leadsHint(s.totals?.leads ?? 0)),
        el('a', { class: 'btn on', href: `/api/flows/leads.csv?id=${flowUi.id}` }, `⬇ ${F.downloadCsv}`)));
}

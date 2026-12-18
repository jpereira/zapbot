/*
 * 🏖️ Away (the /away command; a classic script after app.js, the server's side is src/web/away.js):
 *
 *   status     on, scheduled or outside its window, until when, the counts; set, edit, end (Yes/No), a digest now
 *   inbox      EVERY message that arrived in the period, by conversation, each with its mark: 🤖 answered, ⏭️ kept
 *              without a reply (and why), ↪️ forwarded, 🚨 urgent; filters, open the chat, 🧠 summarize, ✅ seen
 *   history    the past periods with their numbers
 */
/* exported showAway */

const AWAY_TEXT = {
    en: {
        title: '🏖️ Away', hint: 'The automatic reply while you are away (/away): whoever writes to you in private, or mentions you in a group, gets your text, at most once per person every while. Everything that arrives is kept here.',
        none: 'No away set.', set: '🏖️ Set an away', edit: '✏️ Edit', stop: '⏹️ End now', digestNow: '📨 Send a digest now', refresh: '↻',
        state: { on: '🟢 On', scheduled: '🗓️ Scheduled', off: '🌙 Outside its window', over: '⏹️ Ended' },
        until: (when) => `until ${when}`, noEnd: 'no end (until you end it)', startsAt: (when) => `starts ${when}`, nextAt: (when) => `replies again ${when}`,
        tiles: { total: 'Messages', chats: 'Chats', replied: '🤖 Answered', forwarded: '↪️ Forwarded', urgent: '🚨 Urgent', mentions: '📣 Mentions' },
        rules: 'Rules', every: (m) => (m ? `One reply per person every ${m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`}` : 'One reply per person in the whole period'),
        skip: 'Never answers', groupsOnly: 'Mentions only in', groupsAll: 'Mentions in every group', contactsOnly: 'Private: only saved contacts', forward: 'Forwards to',
        digest: { daily: (h, to) => `Digest every day at ${h}h and at the end → ${to}`, end: (h, to) => `Digest at the end → ${to}`, off: () => 'No digest' },
        urgent: (w) => `Urgent word: ${w}`, about: (a) => `WhatsApp about: ${a}`, repeat: 'Repeats',
        stopTitle: 'End the away now?', stopText: 'The reply stops, your about comes back, the summary comes to your private chat and the final digest goes by email.',
        form: {
            title: 'Away', start: 'Start (empty: now)', end: 'End (empty: until you end it)', text: 'Reply', textHint: '{name}: first name of who wrote · {return}: "on 05/01 (in 3 days)" · {until}: the date and time it ends',
            every: 'At most one reply per person', skip: 'Never answer nor forward (people, groups)', groups: 'In groups, mentions only in (empty: every group)',
            contactsOnly: 'Private: only my saved contacts', forward: 'Forward to (people, groups, emails)', forwardOnly: 'What to forward', forwardReply: 'Their reply on a forwarded message goes to the person',
            digest: 'Digest by email', digestTo: 'Digest to (empty: the alerts email)', urgent: 'Urgent word (empty: the default; off: none)', about: 'My WhatsApp about while away (empty: unchanged)',
            repeat: 'Repeat (out of office hours)', repeatFrom: 'From (19:00)', repeatTo: 'To (08:00)', preview: 'Preview (for Ana):', save: '💾 Save'
        },
        everyOptions: [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [0, 'Once in the period']],
        forwardOptions: [['private,mentions', 'Private and mentions'], ['private', 'Private only'], ['mentions', 'Mentions only'], ['all', 'Everything (groups too)'], ['urgent', 'Only urgent']],
        digestOptions: [['daily', 'Every day and at the end'], ['end', 'Only at the end'], ['off', 'Off']],
        repeatOptions: [['', 'No'], ['1,2,3,4,5', 'Weekdays'], ['0,1,2,3,4,5,6', 'Every day'], ['0,6', 'Weekends']],
        errors: { text: 'Write the reply.', endPast: 'The end has already passed.', order: 'The end comes before the start.', every: 'Invalid interval.', forwardOnly: 'Invalid choice.',
            digest: 'Invalid digest.', email: 'Invalid email.', repeat: 'The repetition needs the times (19:00 → 08:00).', repeatOutside: 'The repetition never falls inside the period: widen the period or change the hours.', none: 'No away.', op: 'Unknown action.', smtp: 'No email set up (QRCODE_EMAIL_SMTP_*).',
            ai: 'No AI key (OPENAI_API_KEY).', confirm: 'Confirm first.' },
        inbox: '📥 What arrived', inboxHint: 'Every message of the period, answered or not.', empty: 'Nothing arrived yet.', all: 'All', private: '💬 Private', mentions: '📣 Mentions',
        groups: '👥 Groups', urgentOnly: '🚨 Urgent', search: 'Search', open: 'Open the chat', summarize: '🧠 Summarize', seen: '✅ Seen', allSeen: '✅ Mark all as seen',
        marks: { replied: '🤖 answered', urgent: '🚨 urgent', silenced: '⏭️ no reply', skipped: '⏭️ skipped', forwarded: '↪️ forwarded' },
        reasons: { command: 'a command', skip: 'in the never list', noMention: 'no mention', notListed: 'group not listed', notContact: 'not a contact', once: 'already answered',
            recent: 'answered a moment ago', limit: 'too many this minute' },
        msgs: (n) => `${n} message${n === 1 ? '' : 's'}`, unseen: (n) => `${n} new`, history: '📜 Past aways', noHistory: 'No past away.',
        col: { period: 'Period', text: 'Reply', total: 'Messages', replied: '🤖', forwarded: '↪️', urgent: '🚨' }, sent: (to) => `Digest sent to ${to}.`, summary: '🧠 Summary'
    },
    pt: {
        title: '🏖️ Ausência', hint: 'A resposta automática enquanto você está fora (/away): quem te escreve no privado, ou te menciona num grupo, recebe o seu texto, no máximo uma vez por pessoa a cada tanto. Tudo o que chega fica guardado aqui.',
        none: 'Nenhuma ausência.', set: '🏖️ Criar ausência', edit: '✏️ Editar', stop: '⏹️ Encerrar agora', digestNow: '📨 Mandar um resumo agora', refresh: '↻',
        state: { on: '🟢 Ligada', scheduled: '🗓️ Agendada', off: '🌙 Fora da janela', over: '⏹️ Encerrada' },
        until: (when) => `até ${when}`, noEnd: 'sem fim (até você encerrar)', startsAt: (when) => `começa ${when}`, nextAt: (when) => `volta a responder ${when}`,
        tiles: { total: 'Mensagens', chats: 'Conversas', replied: '🤖 Respondidas', forwarded: '↪️ Encaminhadas', urgent: '🚨 Urgentes', mentions: '📣 Menções' },
        rules: 'Regras', every: (m) => (m ? `Uma resposta por pessoa a cada ${m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`}` : 'Uma resposta por pessoa no período inteiro'),
        skip: 'Nunca responde', groupsOnly: 'Menções só em', groupsAll: 'Menções em todos os grupos', contactsOnly: 'Privado: só contatos salvos', forward: 'Encaminha para',
        digest: { daily: (h, to) => `Resumo todo dia às ${h}h e no fim → ${to}`, end: (h, to) => `Resumo no fim → ${to}`, off: () => 'Sem resumo' },
        urgent: (w) => `Palavra de urgência: ${w}`, about: (a) => `Recado do WhatsApp: ${a}`, repeat: 'Repete',
        stopTitle: 'Encerrar a ausência agora?', stopText: 'A resposta para, seu recado volta, o resumo chega no seu privado e o resumo final vai por e-mail.',
        form: {
            title: 'Ausência', start: 'Início (vazio: agora)', end: 'Fim (vazio: até você encerrar)', text: 'Resposta', textHint: '{name}: primeiro nome de quem escreveu · {return}: "dia 05/01 (em 3 dias)" · {until}: a data e a hora do fim',
            every: 'No máximo uma resposta por pessoa', skip: 'Nunca responder nem encaminhar (pessoas, grupos)', groups: 'Em grupos, menções só em (vazio: todos)',
            contactsOnly: 'Privado: só meus contatos salvos', forward: 'Encaminhar para (pessoas, grupos, e-mails)', forwardOnly: 'O que encaminhar', forwardReply: 'A resposta deles em cima de uma encaminhada vai para a pessoa',
            digest: 'Resumo por e-mail', digestTo: 'Resumo para (vazio: o e-mail dos alertas)', urgent: 'Palavra de urgência (vazio: a padrão; off: nenhuma)', about: 'Meu recado do WhatsApp durante a ausência (vazio: não muda)',
            repeat: 'Repetir (fora do expediente)', repeatFrom: 'De (19:00)', repeatTo: 'Até (08:00)', preview: 'Prévia (para a Ana):', save: '💾 Salvar'
        },
        everyOptions: [[15, '15 min'], [30, '30 min'], [60, '1 hora'], [120, '2 horas'], [240, '4 horas'], [720, '12 horas'], [1440, '1 dia'], [0, 'Uma vez no período']],
        forwardOptions: [['private,mentions', 'Privado e menções'], ['private', 'Só privado'], ['mentions', 'Só menções'], ['all', 'Tudo (grupos também)'], ['urgent', 'Só urgentes']],
        digestOptions: [['daily', 'Todo dia e no fim'], ['end', 'Só no fim'], ['off', 'Desligado']],
        repeatOptions: [['', 'Não'], ['1,2,3,4,5', 'Dias úteis'], ['0,1,2,3,4,5,6', 'Todo dia'], ['0,6', 'Fins de semana']],
        errors: { text: 'Escreva a resposta.', repeatOutside: 'A repetição nunca cai dentro do período: aumente o período ou mude os horários.', endPast: 'O fim já passou.', order: 'O fim vem antes do início.', every: 'Intervalo inválido.', forwardOnly: 'Escolha inválida.',
            digest: 'Resumo inválido.', email: 'E-mail inválido.', repeat: 'A repetição precisa dos horários (19:00 → 08:00).', none: 'Nenhuma ausência.', op: 'Ação desconhecida.', smtp: 'Sem e-mail configurado (QRCODE_EMAIL_SMTP_*).',
            ai: 'Sem chave de IA (OPENAI_API_KEY).', confirm: 'Confirme antes.' },
        inbox: '📥 O que chegou', inboxHint: 'Toda mensagem do período, respondida ou não.', empty: 'Nada chegou ainda.', all: 'Tudo', private: '💬 Privado', mentions: '📣 Menções',
        groups: '👥 Grupos', urgentOnly: '🚨 Urgentes', search: 'Buscar', open: 'Abrir a conversa', summarize: '🧠 Resumir', seen: '✅ Vista', allSeen: '✅ Marcar tudo como visto',
        marks: { replied: '🤖 respondida', urgent: '🚨 urgente', silenced: '⏭️ sem resposta', skipped: '⏭️ pulada', forwarded: '↪️ encaminhada' },
        reasons: { command: 'comando', skip: 'na lista do nunca', noMention: 'sem menção', notListed: 'grupo fora da lista', notContact: 'não é contato', once: 'já respondida',
            recent: 'respondida há pouco', limit: 'muitas neste minuto' },
        msgs: (n) => `${n} mensage${n === 1 ? 'm' : 'ns'}`, unseen: (n) => `${n} nova${n === 1 ? '' : 's'}`, history: '📜 Ausências passadas', noHistory: 'Nenhuma ausência passada.',
        col: { period: 'Período', text: 'Resposta', total: 'Mensagens', replied: '🤖', forwarded: '↪️', urgent: '🚨' }, sent: (to) => `Resumo enviado para ${to}.`, summary: '🧠 Resumo'
    }
};
const AWX = () => (state.lang === 'pt' ? AWAY_TEXT.pt : AWAY_TEXT.en);
const awayError = (code) => ({ error: AWX().errors[code] ?? code });

async function showAway(content) {
    const X = AWX();
    const data = await api('/api/away').then(r => r.json());
    if (!content.isConnected) return;
    const again = () => showAway(content);
    const inboxBox = el('div', {});
    content.replaceChildren(el('div', { class: 'page away-page' },
        el('div', { class: 'page-head' }, el('h2', {}, X.title), el('button', { class: 'btn', onclick: again }, X.refresh)),
        el('p', { class: 'muted' }, X.hint),
        awayStatus(data, again),
        el('h3', {}, X.inbox), el('p', { class: 'muted' }, X.inboxHint), inboxBox,
        awayHistory(data)));
    await awayInbox(inboxBox, data.current?.id ?? data.history[0]?.id ?? null);
}

/* the status card: the state, the counts, the rules, the buttons */
function awayStatus(data, again) {
    const X = AWX();
    const p = data.current;
    if (!p) return el('div', { class: 'card away-card' }, el('p', {}, X.none), el('button', { class: 'btn on', onclick: () => awayForm(null, data, again) }, X.set));
    const c = p.config;
    const when = p.state === 'scheduled' ? X.startsAt(fmtFull(p.start)) : p.state === 'off' ? X.nextAt(p.next ? fmtFull(p.next) : '?') : (p.until ? X.until(fmtFull(p.until)) : X.noEnd);
    const tot = data.totals ?? {};
    const tile = (label, value) => el('div', { class: 'card' }, el('div', { class: 'card-value' }, num(value ?? 0)), el('div', { class: 'card-label' }, label));
    const who = (list) => list.map(d => el('span', { class: 'chip' }, `${d.email ? '📧' : d.group ? '👥' : '👤'} ${d.name ?? d.email ?? d.id}`));
    const rule = (icon, text, chips = null) => el('li', {}, `${icon} ${text}`, chips ? el('span', { class: 'chips' }, chips) : null);
    const dayName = (d) => new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'short' });
    return el('div', { class: `card away-card away-${p.state}` },
        el('div', { class: 'away-head' }, el('span', { class: 'away-state' }, X.state[p.state] ?? p.state), el('span', { class: 'muted' }, when)),
        el('blockquote', { class: 'away-text' }, p.preview),
        el('div', { class: 'cards kpis' }, tile(X.tiles.total, tot.total), tile(X.tiles.chats, tot.chats), tile(X.tiles.replied, tot.replied),
            tile(X.tiles.forwarded, tot.forwarded), tile(X.tiles.mentions, tot.mentions), tile(X.tiles.urgent, tot.urgent)),
        el('ul', { class: 'away-rules' },
            rule('⏱️', X.every(c.every)),
            c.repeat ? rule('🔁', `${X.repeat}: ${c.repeat.days.map(dayName).join(', ')} · ${c.repeat.from} → ${c.repeat.to}`) : null,
            c.skip.length ? rule('🚫', X.skip, who(c.skip)) : null,
            c.groups.length ? rule('👥', X.groupsOnly, who(c.groups)) : rule('👥', X.groupsAll),
            c.contactsOnly ? rule('📇', X.contactsOnly) : null,
            c.forward.length ? rule('↪️', `${X.forward} (${c.forwardOnly.join(', ')})`, who(c.forward)) : null,
            rule('📬', X.digest[c.digest](data.defaults.digestHour, c.digestToShown || '—')),
            c.urgentShown ? rule('🚨', X.urgent(c.urgentShown)) : null,
            c.about ? rule('📝', X.about(c.about)) : null),
        el('div', { class: 'toolbar-inline' },
            el('button', { class: 'btn on', onclick: () => awayForm(p, data, again) }, X.edit),
            el('button', { class: 'btn', onclick: () => confirmBox({ title: X.stopTitle, text: X.stopText, submitLabel: X.stop, action: async () => {
                const r = await manage({ section: 'away', op: 'stop', confirm: true });
                if (r.error) return awayError(r.error);
                again();
                return null;
            } }) }, X.stop),
            el('button', { class: 'btn', disabled: !data.smtp, title: data.smtp ? '' : X.errors.smtp, onclick: async () => {
                const r = await busyWhile(X.digestNow, () => manage({ section: 'away', op: 'digest' }));
                messageBox(r.error ? awayError(r.error).error : X.sent(r.to));
            } }, X.digestNow),
            el('button', { class: 'btn', onclick: () => awayForm(null, data, again) }, X.set)));
}

/* the form: a new away (p null) or the current one */
function awayForm(p, data, again) {
    const X = AWX();
    const F = X.form;
    const c = p?.config ?? {};
    const values = p ? {
        start: p.start, end: p.end, text: p.text, every: c.every, skip: c.skip, groups: c.groups, contactsOnly: c.contactsOnly, forward: c.forward,
        forwardOnly: c.forwardOnly.join(','), forwardReply: c.forwardReply !== false, digest: c.digest, digestTo: c.digestTo, urgent: c.urgent, about: c.about,
        repeat: c.repeat ? c.repeat.days.join(',') : '', repeatFrom: c.repeat?.from ?? '19:00', repeatTo: c.repeat?.to ?? '08:00'
    } : { text: data.defaults.text, every: data.defaults.every, forwardOnly: 'private,mentions', forwardReply: true, digest: data.defaults.digest, repeat: '', repeatFrom: '19:00', repeatTo: '08:00' };
    const forwardOptions = X.forwardOptions.some(([v]) => v === values.forwardOnly) ? X.forwardOptions : [[values.forwardOnly, values.forwardOnly], ...X.forwardOptions];
    openForm({
        title: F.title, submitLabel: F.save, values,
        fields: [
            { name: 'start', label: F.start, type: 'datetime', optional: true },
            { name: 'end', label: F.end, type: 'datetime', optional: true },
            { name: 'text', label: F.text, type: 'textarea' },
            { name: 'hint', type: 'note', text: F.textHint },
            { name: 'every', label: F.every, type: 'select', options: X.everyOptions },
            { name: 'skip', label: F.skip, type: 'people', noMe: true },
            { name: 'groups', label: F.groups, type: 'people', noMe: true },
            { name: 'contactsOnly', label: F.contactsOnly, type: 'checkbox' },
            { name: 'forward', label: F.forward, type: 'people' },
            { name: 'forwardOnly', label: F.forwardOnly, type: 'select', options: forwardOptions },
            { name: 'forwardReply', label: F.forwardReply, type: 'checkbox' },
            { name: 'digest', label: F.digest, type: 'select', options: X.digestOptions },
            { name: 'digestTo', label: F.digestTo, placeholder: c.digestToShown ?? '' },
            { name: 'urgent', label: F.urgent, placeholder: data.defaults.urgent },
            { name: 'about', label: F.about, placeholder: '🏖️ …' },
            { name: 'repeat', label: F.repeat, type: 'select', options: X.repeatOptions },
            { name: 'repeatFrom', label: F.repeatFrom },
            { name: 'repeatTo', label: F.repeatTo }
        ],
        // the live preview of the reply, with the variables as Ana would get them
        addOn: (inputs) => {
            const box = el('div', { class: 'away-preview' });
            const draw = () => {
                const end = inputToMs(inputs.end.value);
                const back = end ? `${new Date(end).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })} (${relTime(end)})` : '…';
                const text = inputs.text.value.replace(/\{(name|nome)\}/gi, 'Ana').replace(/\{(return|volta)\}/gi, back).replace(/\{(until|ate)\}/gi, end ? fmtFull(end) : '…');
                box.replaceChildren(el('div', { class: 'muted' }, F.preview), el('div', { class: 'away-bubble' }, text));
            };
            inputs.text.addEventListener('input', draw);
            inputs.end.addEventListener('input', draw);
            draw();
            return box;
        },
        onSubmit: async (b) => {
            const r = await manage({
                section: 'away', op: 'save', id: p?.id ?? null, start: b.start, end: b.end, text: b.text, every: Number(b.every), skip: b.skip, groups: b.groups,
                contactsOnly: b.contactsOnly, forward: b.forward, forwardOnly: b.forwardOnly.split(','), forwardReply: b.forwardReply, digest: b.digest,
                digestTo: b.digestTo, urgent: b.urgent, about: b.about,
                repeat: b.repeat ? { days: b.repeat.split(',').map(Number), from: b.repeatFrom, to: b.repeatTo } : null
            });
            if (r.error) return awayError(r.error);
            again();
            return null;
        }
    });
}

/* the inbox: every message, by conversation */
async function awayInbox(box, period, filters = state.awayFilters ?? {}) {
    const X = AWX();
    state.awayFilters = filters;
    if (!period) { box.replaceChildren(el('div', { class: 'empty' }, X.empty)); return; }
    const query = new URLSearchParams({ period, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
    const data = await api(`/api/away/inbox?${query}`).then(r => r.json());
    if (!box.isConnected) return;
    const again = () => awayInbox(box, period, filters);
    const set = (key, value) => awayInbox(box, period, { ...filters, [key]: value });
    const kinds = [['', X.all], ['private', X.private], ['mentions', X.mentions], ['groups', X.groups], ['urgent', X.urgentOnly]];
    const search = el('input', { type: 'search', placeholder: X.search, value: filters.q ?? '', onkeydown: (event) => { if (event.key === 'Enter') set('q', event.target.value); } });
    const bar = el('div', { class: 'toolbar-inline' },
        el('div', { class: 'settings-tabs' }, kinds.map(([k, label]) => el('button', { class: `settings-tab${(filters.kind ?? '') === k ? ' on' : ''}`, onclick: () => set('kind', k) }, label))),
        search,
        el('button', { class: 'btn', onclick: async () => { await manage({ section: 'away', op: 'seen', period }); again(); } }, X.allSeen));
    const mark = (m) => [m.urgent ? X.marks.urgent : m.action === 'replied' ? X.marks.replied : m.action === 'skipped' ? X.marks.skipped : X.marks.silenced,
        m.forwarded ? X.marks.forwarded : null].filter(Boolean);
    const chats = data.chats.map(c => {
        const list = el('div', { class: 'away-msgs', hidden: c.unseen === 0 && !c.urgent ? '' : null },
            c.messages.map(m => el('div', { class: `away-msg${m.urgent ? ' urgent' : ''}${m.seen ? ' seen' : ''}` },
                el('div', { class: 'away-msg-head' }, el('span', { class: 'muted' }, fmtFull(m.at)), c.group ? el('b', {}, ` ${m.sender ?? ''}`) : null,
                    el('span', { class: 'away-marks' }, mark(m).map(t => el('span', { class: 'chip', title: m.reason ? X.reasons[m.reason] ?? m.reason : '' }, t)))),
                el('div', { class: 'away-msg-text', onclick: c.inHistory ? () => jumpToMessage({ chat: c.chat, id: m.messageId, at: m.at }) : null }, m.text || `[${m.type}]`))));
        const toggle = () => { list.hidden = !list.hidden; };
        return el('div', { class: `card away-chat${c.urgent ? ' urgent' : ''}` },
            el('div', { class: 'away-chat-head', onclick: toggle },
                avatar({ id: c.chat, name: c.name ?? c.chat }, null),
                el('div', { class: 'grow' }, el('b', {}, `${c.urgent ? '🚨 ' : ''}${c.group ? (c.mentions ? '📣 ' : '👥 ') : '💬 '}${c.name ?? c.chat.split('@')[0]}`),
                    el('div', { class: 'muted' }, `${X.msgs(c.total)}${c.unseen ? ` · ${X.unseen(c.unseen)}` : ''}`)),
                el('span', { class: 'row-actions', onclick: (event) => event.stopPropagation() },
                    c.inHistory && el('button', { class: 'icon-btn', title: X.open, onclick: () => jumpToMessage({ chat: c.chat, id: c.messages[0]?.messageId, at: c.messages[0]?.at }) }, '💬'),
                    el('button', { class: 'icon-btn', title: X.summarize, onclick: async () => {
                        const r = await busyWhile(X.summarize, () => manage({ section: 'away', op: 'summarize', period, chat: c.chat }));
                        messageBox(r.error ? awayError(r.error).error : r.summary, X.summary);
                    } }, '🧠'),
                    el('button', { class: 'icon-btn', title: X.seen, onclick: async () => { await manage({ section: 'away', op: 'seen', period, chat: c.chat }); again(); } }, '✅'))),
            list);
    });
    box.replaceChildren(bar, chats.length ? el('div', { class: 'away-chats' }, chats) : el('div', { class: 'empty' }, X.empty));
}

/* the past periods */
function awayHistory(data) {
    const X = AWX();
    const rows = data.history.filter(h => h.endedAt);
    return el('div', {}, el('h3', {}, X.history),
        rows.length ? el('div', { class: 'tablewrap' }, el('table', {},
            el('thead', {}, el('tr', {}, ['period', 'text', 'total', 'replied', 'forwarded', 'urgent'].map(k => el('th', {}, X.col[k])))),
            el('tbody', {}, rows.map(h => el('tr', {},
                el('td', { class: 'nowrap' }, `${fmtDate(h.start)} → ${fmtDate(h.endedAt)}`),
                el('td', {}, String(h.text ?? '').slice(0, 120)),
                el('td', {}, num(h.total)), el('td', {}, num(h.replied)), el('td', {}, num(h.forwarded)), el('td', {}, num(h.urgent)))))))
            : el('div', { class: 'empty' }, X.noHistory));
}

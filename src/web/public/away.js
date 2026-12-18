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
        everyOptions: [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '1 day'], [0, 'Once in the period']],
        forwardOptions: [['private,mentions', 'Private and mentions'], ['private', 'Private only'], ['mentions', 'Mentions only'], ['all', 'Everything (groups too)'], ['urgent', 'Only urgent']],
        digestOptions: [['daily', 'Every day and at the end'], ['end', 'Only at the end'], ['off', 'Off']],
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
        everyOptions: [[15, '15 min'], [30, '30 min'], [60, '1 hora'], [120, '2 horas'], [240, '4 horas'], [720, '12 horas'], [1440, '1 dia'], [0, 'Uma vez no período']],
        forwardOptions: [['private,mentions', 'Privado e menções'], ['private', 'Só privado'], ['mentions', 'Só menções'], ['all', 'Tudo (grupos também)'], ['urgent', 'Só urgentes']],
        digestOptions: [['daily', 'Todo dia e no fim'], ['end', 'Só no fim'], ['off', 'Desligado']],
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
        el('blockquote', { class: 'away-text' }, ...waText(p.preview)),
        el('div', { class: 'cards kpis' }, tile(X.tiles.total, tot.total), tile(X.tiles.chats, tot.chats), tile(X.tiles.replied, tot.replied),
            tile(X.tiles.forwarded, tot.forwarded), tile(X.tiles.mentions, tot.mentions), tile(X.tiles.urgent, tot.urgent)),
        el('ul', { class: 'away-rules' },
            rule('⏱️', X.every(c.every)),
            c.repeat ? rule('🔁', `${X.repeat}: ${c.repeat.days.map(dayName).join(', ')} · ${c.repeat.from === c.repeat.to ? AWF().summary.allDay : `${c.repeat.from} → ${c.repeat.to}`}`) : null,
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

/*
 * The form of an away (p null: a new one; else the current one), in sections:
 *
 *   ⏰ when       three ways, as cards: ⚡ always (from now until you turn it off), 🗓️ until a date (vacation, a trip:
 *                quick ends like "tomorrow 08:00"), 🌙 out of hours (days of the week and the hours, or the whole day)
 *   💬 message    ready texts, the variables a click away, and the bubble as Ana gets it
 *   👥 who        how often the same person gets it, groups, saved contacts only, people never answered
 *   ↪️ forward    off by default; on: to whom, what, and their reply back to the person
 *   📬 digest     by email, every day and at the end, only at the end, or off
 *   ⚙️ more       the urgent word and the WhatsApp about
 *
 * On top, one line tells in plain words what the away will do; it follows every change.
 */
const AWAY_FORM_TEXT = {
    en: {
        title: '🏖️ Away', save: '💾 Save', cancel: 'Cancel',
        when: '⏰ When', message: '💬 Message', who: '👥 Who gets it', forward: '↪️ Forward', digest: '📬 Digest by email', more: '⚙️ More',
        modes: {
            always: ['⚡ Always', 'From now until I turn it off'],
            until: ['🗓️ Until a date', 'Vacation, a trip, a day off'],
            hours: ['🌙 Out of hours', 'Only on some days and hours']
        },
        start: 'Starts', startNow: 'Now', end: 'Ends', noEnd: 'No end',
        quick: { today18: 'Today 18:00', tomorrow8: 'Tomorrow 08:00', monday8: 'Monday 08:00', days3: '+3 days', week: '+1 week' },
        days: 'Days', presets: { weekdays: 'Weekdays', daily: 'Every day', weekend: 'Weekends' }, from: 'From', to: 'to', allDay: 'The whole day (24 h)',
        validUntil: 'Valid until (empty: every week, no end)',
        templates: [
            ['🏖️ Vacation', 'Hi {name}! I am on vacation and back {return}. I will answer as soon as I can. 🏖️'],
            ['🌙 After hours', 'Hi {name}! I am out of office hours now. I will answer when I am back. 🌙'],
            ['✈️ Traveling', 'Hi {name}! I am traveling, with little access to my phone. Back {return}. ✈️'],
            ['🎯 Focus', 'Hi {name}! I am focused on something now and will read the messages later. Urgent? Write {urgent}.']
        ],
        vars: [['{name}', 'first name'], ['{return}', '"on 05/01 (in 3 days)"'], ['{until}', 'end date and time']],
        header: 'Start with a notice that it is automatic', preview: 'As Ana gets it', every: 'The same person gets it at most', contactsOnly: 'In private, only my saved contacts',
        groupsMode: [['all', '📣 Mentions in any group'], ['some', '👥 Only in these groups']], groupsPick: 'Groups', skip: '🚫 Never answer nor forward',
        forwardOn: 'Forward what arrives', forwardTo: 'To (people, groups, emails)', forwardWhat: 'What', forwardReply: 'Their reply on a forwarded message goes to the person',
        digestTo: 'To (empty: the alerts email)', urgent: '🚨 Urgent word (empty: the default; off: none)', about: '📝 My WhatsApp about while away (empty: unchanged)',
        summary: {
            always: '🟢 Replies from now on, until you turn it off.',
            scheduled: (from) => `🗓️ Starts ${from}`,
            now: '🟢 Starts now',
            until: (to, left) => `, until ${to} (${left}).`,
            forever: ', with no end.',
            hours: (days, hours) => `🌙 ${days}, ${hours}`,
            hoursUntil: (to) => `, until ${to}.`,
            hoursForever: ', every week.',
            allDay: 'the whole day',
            noDays: '⚠️ Pick at least one day.'
        }
    },
    pt: {
        title: '🏖️ Ausência', save: '💾 Salvar', cancel: 'Cancelar',
        when: '⏰ Quando', message: '💬 Mensagem', who: '👥 Quem recebe', forward: '↪️ Encaminhar', digest: '📬 Resumo por e-mail', more: '⚙️ Mais',
        modes: {
            always: ['⚡ Sempre', 'Desde agora, até eu desligar'],
            until: ['🗓️ Até uma data', 'Férias, viagem, folga'],
            hours: ['🌙 Fora do expediente', 'Só em certos dias e horários']
        },
        start: 'Começa', startNow: 'Agora', end: 'Termina', noEnd: 'Sem fim',
        quick: { today18: 'Hoje 18:00', tomorrow8: 'Amanhã 08:00', monday8: 'Segunda 08:00', days3: '+3 dias', week: '+1 semana' },
        days: 'Dias', presets: { weekdays: 'Dias úteis', daily: 'Todo dia', weekend: 'Fins de semana' }, from: 'Das', to: 'às', allDay: 'O dia todo (24 h)',
        validUntil: 'Vale até (vazio: toda semana, sem fim)',
        templates: [
            ['🏖️ Férias', 'Oi {name}! Estou de férias e volto {return}. Respondo assim que puder. 🏖️'],
            ['🌙 Fora do horário', 'Oi {name}! Agora estou fora do horário de trabalho. Respondo assim que voltar. 🌙'],
            ['✈️ Viajando', 'Oi {name}! Estou viajando, com pouco acesso ao celular. Volto {return}. ✈️'],
            ['🎯 Foco', 'Oi {name}! Estou em modo foco agora e vejo as mensagens mais tarde. Urgente? Escreva {urgent}.']
        ],
        vars: [['{name}', 'primeiro nome'], ['{return}', '"dia 05/01 (em 3 dias)"'], ['{until}', 'data e hora do fim']],
        header: 'Começar avisando que é uma mensagem automática', preview: 'Como a Ana recebe', every: 'A mesma pessoa recebe no máximo', contactsOnly: 'No privado, só meus contatos salvos',
        groupsMode: [['all', '📣 Menções em qualquer grupo'], ['some', '👥 Só nestes grupos']], groupsPick: 'Grupos', skip: '🚫 Nunca responder nem encaminhar',
        forwardOn: 'Encaminhar o que chegar', forwardTo: 'Para (pessoas, grupos, e-mails)', forwardWhat: 'O quê', forwardReply: 'A resposta deles em cima de uma encaminhada vai para a pessoa',
        digestTo: 'Para (vazio: o e-mail dos alertas)', urgent: '🚨 Palavra de urgência (vazio: a padrão; off: nenhuma)', about: '📝 Meu recado do WhatsApp durante a ausência (vazio: não muda)',
        summary: {
            always: '🟢 Responde a partir de agora, até você desligar.',
            scheduled: (from) => `🗓️ Começa ${from}`,
            now: '🟢 Começa agora',
            until: (to, left) => `, até ${to} (${left}).`,
            forever: ', sem data para acabar.',
            hours: (days, hours) => `🌙 ${days}, ${hours}`,
            hoursUntil: (to) => `, até ${to}.`,
            hoursForever: ', toda semana.',
            allDay: 'o dia todo',
            noDays: '⚠️ Escolha pelo menos um dia.'
        }
    }
};
const AWF = () => (state.lang === 'pt' ? AWAY_FORM_TEXT.pt : AWAY_FORM_TEXT.en);

// A row of buttons where one is on (a segmented control): onPick(value) on a click
function awaySegment(options, value, onPick) {
    const box = el('div', { class: 'away-seg', role: 'radiogroup' });
    const draw = (current) => box.replaceChildren(...options.map(([v, label]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(String(v) === String(current)),
        class: String(v) === String(current) ? 'on' : '', onclick: () => { draw(v); onPick(v); } }, label)));
    draw(value);
    return box;
}

// An on/off switch with its label
function awaySwitch(label, on, onChange) {
    const input = el('input', { type: 'checkbox', checked: Boolean(on), onchange: () => onChange(input.checked) });
    return el('label', { class: 'away-switch' }, input, el('span', { class: 'away-knob' }), el('span', {}, label));
}

function awayForm(p, data, again) {
    const X = AWX();
    const F = AWF();
    const c = p?.config ?? {};
    const now = Date.now();
    const v = {
        mode: c.repeat ? 'hours' : (p?.end || (p && p.start > now) ? 'until' : 'always'),
        start: p && p.start > now ? p.start : null,
        end: p?.end ?? null,
        text: p?.text ?? data.defaults.text,
        every: p ? c.every : data.defaults.every,
        contactsOnly: Boolean(c.contactsOnly),
        groupsMode: c.groups?.length ? 'some' : 'all',
        forwardOn: Boolean(c.forward?.length),
        forwardOnly: c.forwardOnly?.join(',') ?? 'private,mentions',
        forwardReply: c.forwardReply !== false,
        digest: c.digest ?? data.defaults.digest,
        days: c.repeat?.days ?? [1, 2, 3, 4, 5],
        from: c.repeat?.from ?? '19:00',
        to: c.repeat?.to ?? '08:00',
        headerOn: p ? Boolean(c.header) : true,
        header: c.header || data.defaults.header
    };
    v.allDay = Boolean(c.repeat) && v.from === v.to;
    const urgentWord = (c.urgent || data.defaults.urgent || 'URGENTE').toUpperCase();

    const sec = (title, ...children) => el('section', { class: 'away-sec' }, el('h4', {}, title), ...children);
    const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);
    const show = (node, on) => { node.hidden = !on; };

    // ---------- the summary on top ----------
    const summary = el('div', { class: 'away-summary', 'aria-live': 'polite' });
    const dayName = (d) => new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
    const daysText = (days) => {
        const key = [...days].sort().join(',');
        if (key === '0,1,2,3,4,5,6') return F.presets.daily;
        if (key === '1,2,3,4,5') return F.presets.weekdays;
        if (key === '0,6') return F.presets.weekend;
        return [1, 2, 3, 4, 5, 6, 0].filter(d => days.includes(d)).map(dayName).join(', ');
    };
    const drawSummary = () => {
        const S = F.summary;
        if (v.mode === 'always') { summary.textContent = S.always; return; }
        if (v.mode === 'until') {
            const head = v.start && v.start > Date.now() ? S.scheduled(fmtFull(v.start)) : S.now;
            summary.textContent = head + (v.end ? S.until(fmtFull(v.end), relTime(v.end)) : S.forever);
            return;
        }
        if (!v.days.length) { summary.textContent = S.noDays; return; }
        summary.textContent = S.hours(daysText(v.days), v.allDay ? S.allDay : `${v.from} → ${v.to}`) + (v.end ? S.hoursUntil(fmtFull(v.end)) : S.hoursForever);
    };

    // ---------- ⏰ when ----------
    const startInput = el('input', { type: 'datetime-local', value: msToInput(v.start), oninput: () => { v.start = inputToMs(startInput.value); drawSummary(); } });
    const endInput = el('input', { type: 'datetime-local', value: msToInput(v.end), oninput: () => { v.end = inputToMs(endInput.value); drawAll(); } });
    const setEnd = (ms) => { v.end = ms; endInput.value = msToInput(ms); drawAll(); };
    const at = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
    const nextMonday = () => { const d = new Date(); return at(((8 - d.getDay()) % 7) || 7, 8); };
    const roundHour = (ms) => Math.ceil(ms / 3600_000) * 3600_000;
    const quick = el('div', { class: 'away-quick' },
        [new Date().getHours() < 17 ? [F.quick.today18, () => at(0, 18)] : null, [F.quick.tomorrow8, () => at(1, 8)], [F.quick.monday8, nextMonday],
            [F.quick.days3, () => roundHour(Date.now() + 3 * 86_400_000)], [F.quick.week, () => roundHour(Date.now() + 7 * 86_400_000)], [F.noEnd, () => null]]
            .filter(Boolean).map(([label, ms]) => el('button', { type: 'button', class: 'chip', onclick: () => setEnd(ms()) }, label)));
    const startBox = el('div', { class: 'away-inline' }, startInput, el('button', { type: 'button', class: 'chip', onclick: () => { v.start = null; startInput.value = ''; drawSummary(); } }, F.startNow));
    const untilPanel = el('div', { class: 'away-panel' }, field(F.start, startBox), field(F.end, endInput), quick);

    const dayButtons = el('div', { class: 'away-days' });
    const drawDays = () => dayButtons.replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map(d => el('button', { type: 'button', class: v.days.includes(d) ? 'on' : '', 'aria-pressed': String(v.days.includes(d)),
        onclick: () => { v.days = v.days.includes(d) ? v.days.filter(x => x !== d) : [...v.days, d].sort(); drawDays(); drawSummary(); } }, dayName(d))));
    const presets = el('div', { class: 'away-quick' }, [['weekdays', [1, 2, 3, 4, 5]], ['daily', [0, 1, 2, 3, 4, 5, 6]], ['weekend', [0, 6]]]
        .map(([k, days]) => el('button', { type: 'button', class: 'chip', onclick: () => { v.days = days; drawDays(); drawSummary(); } }, F.presets[k])));
    const fromInput = el('input', { type: 'time', value: v.from, oninput: () => { v.from = fromInput.value; drawSummary(); } });
    const toInput = el('input', { type: 'time', value: v.to, oninput: () => { v.to = toInput.value; drawSummary(); } });
    const hoursRow = el('div', { class: 'away-hours' }, el('span', {}, F.from), fromInput, el('span', {}, F.to), toInput);
    const allDay = awaySwitch(F.allDay, v.allDay, (on) => { v.allDay = on; show(hoursRow, !on); drawSummary(); });
    show(hoursRow, !v.allDay);
    const validUntil = el('input', { type: 'datetime-local', value: msToInput(v.mode === 'hours' ? v.end : null), oninput: () => { v.end = inputToMs(validUntil.value); drawAll(); } });
    const hoursPanel = el('div', { class: 'away-panel' }, field(F.days, dayButtons), presets, hoursRow, allDay, field(F.validUntil, validUntil));
    drawDays();

    const modes = el('div', { class: 'away-modes', role: 'radiogroup' });
    const drawModes = () => {
        modes.replaceChildren(...Object.entries(F.modes).map(([k, [label, sub]]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(v.mode === k),
            class: `away-mode${v.mode === k ? ' on' : ''}`, onclick: () => { v.mode = k; if (k === 'always') v.end = null; endInput.value = msToInput(v.end); validUntil.value = msToInput(v.end); drawModes(); drawAll(); } },
        el('b', {}, label), el('small', {}, sub))));
        show(untilPanel, v.mode === 'until');
        show(hoursPanel, v.mode === 'hours');
    };

    // ---------- 💬 message ----------
    const text = el('textarea', { rows: '4', oninput: () => drawPreview() }, v.text);
    const insert = (snippet) => {
        const [a, b] = [text.selectionStart ?? text.value.length, text.selectionEnd ?? text.value.length];
        text.value = text.value.slice(0, a) + snippet + text.value.slice(b);
        text.focus();
        text.selectionStart = text.selectionEnd = a + snippet.length;
        drawPreview();
    };
    const templates = el('div', { class: 'away-quick' }, F.templates.map(([label, body]) => el('button', { type: 'button', class: 'chip',
        onclick: () => { text.value = body.replace('{urgent}', urgentWord); drawPreview(); } }, label)));
    const vars = el('div', { class: 'away-vars' }, F.vars.map(([name, what]) => el('button', { type: 'button', class: 'chip', title: what, onclick: () => insert(name) }, el('code', {}, name), ` ${what}`)));
    const headerInput = el('input', { type: 'text', value: v.header, maxlength: '200', oninput: () => drawPreview() });
    const headerBox = el('div', { class: 'away-sub' }, headerInput);
    show(headerBox, v.headerOn);
    const headerSwitch = awaySwitch(F.header, v.headerOn, (on) => { v.headerOn = on; show(headerBox, on); drawPreview(); });
    const bubble = el('div', { class: 'away-bubble' });
    const drawPreview = () => {
        const back = v.end ? `${new Date(v.end).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })} (${relTime(v.end)})` : '…';
        const header = v.headerOn && headerInput.value.trim() ? `${headerInput.value.trim()}\n\n` : '';
        bubble.replaceChildren(...waText(header + text.value.replace(/\{(name|nome)\}/gi, 'Ana').replace(/\{(return|volta)\}/gi, back).replace(/\{(until|ate)\}/gi, v.end ? fmtFull(v.end) : '…')),
            el('span', { class: 'away-bubble-time' }, `${fmtTime(Date.now())} ✓✓`));
    };

    // ---------- 👥 who ----------
    const groupsPicker = peoplePicker({ noMe: true }, c.groups ?? []);
    const groupsBox = el('div', { class: 'away-sub' }, groupsPicker);
    show(groupsBox, v.groupsMode === 'some');
    const skipPicker = peoplePicker({ noMe: true }, c.skip ?? []);

    // ---------- ↪️ forward ----------
    const forwardPicker = peoplePicker({}, c.forward ?? []);
    const forwardOptions = X.forwardOptions.some(([o]) => o === v.forwardOnly) ? X.forwardOptions : [[v.forwardOnly, v.forwardOnly], ...X.forwardOptions];
    const forwardBox = el('div', { class: 'away-sub' }, field(F.forwardTo, forwardPicker),
        el('div', { class: 'field' }, el('span', {}, F.forwardWhat), awaySegment(forwardOptions, v.forwardOnly, (o) => { v.forwardOnly = o; })),
        awaySwitch(F.forwardReply, v.forwardReply, (on) => { v.forwardReply = on; }));
    show(forwardBox, v.forwardOn);

    // ---------- 📬 digest, ⚙️ more ----------
    const digestTo = el('input', { type: 'email', value: c.digestTo ?? '', placeholder: c.digestToShown ?? '' });
    const digestBox = el('div', { class: 'away-sub' }, field(F.digestTo, digestTo));
    show(digestBox, v.digest !== 'off');
    const urgent = el('input', { type: 'text', value: c.urgent ?? '', placeholder: data.defaults.urgent });
    const about = el('input', { type: 'text', value: c.about ?? '', placeholder: '🏖️ …' });
    const more = el('details', { class: 'away-more', open: c.urgent || c.about ? '' : null }, el('summary', {}, F.more), field(F.urgent, urgent), field(F.about, about));

    const drawAll = () => { drawSummary(); drawPreview(); };
    drawModes();
    drawAll();

    // ---------- save ----------
    const error = el('div', { class: 'error' });
    const save = el('button', { type: 'submit', class: 'btn on' }, F.save);
    let busy = false;
    const close = () => { if (!busy) overlay.remove(); };
    const form = el('form', { class: 'modal wide away-form', onsubmit: async (event) => {
        event.preventDefault();
        if (busy) return;
        error.textContent = '';
        if (v.mode === 'hours' && !v.days.length) { error.textContent = F.summary.noDays; return; }
        const keepStart = p && p.start <= Date.now() ? p.start : null;
        const body = {
            section: 'away', op: 'save', id: p?.id ?? null,
            start: v.mode === 'until' ? (v.start ?? keepStart) : keepStart,
            end: v.mode === 'always' ? null : v.end,
            text: text.value, every: Number(v.every), contactsOnly: v.contactsOnly,
            skip: skipPicker.pickerValue(), groups: v.groupsMode === 'some' ? groupsPicker.pickerValue() : [],
            forward: v.forwardOn ? forwardPicker.pickerValue() : [], forwardOnly: v.forwardOnly.split(','), forwardReply: v.forwardReply,
            digest: v.digest, digestTo: v.digest === 'off' ? '' : digestTo.value, urgent: urgent.value, about: about.value,
            header: v.headerOn ? headerInput.value : '',
            repeat: v.mode === 'hours' ? { days: v.days, from: v.allDay ? '00:00' : v.from, to: v.allDay ? '00:00' : v.to } : null
        };
        busy = true;
        save.disabled = true;
        form.classList.add('is-busy');
        let r;
        try {
            r = await manage(body);
        } catch (err) {
            r = { error: String(err?.message ?? err) };
        }
        busy = false;
        save.disabled = false;
        form.classList.remove('is-busy');
        if (r.error) { error.textContent = awayError(r.error).error; return; }
        overlay.remove();
        again();
    } },
    el('div', { class: 'away-form-head' }, el('h3', {}, F.title), summary),
    sec(F.when, modes, untilPanel, hoursPanel),
    sec(F.message, templates, headerSwitch, headerBox, text, vars, el('div', { class: 'away-preview' }, el('div', { class: 'muted' }, F.preview), bubble)),
    sec(F.who,
        el('div', { class: 'field' }, el('span', {}, F.every), awaySegment(X.everyOptions, v.every, (m) => { v.every = Number(m); })),
        awaySwitch(F.contactsOnly, v.contactsOnly, (on) => { v.contactsOnly = on; }),
        awaySegment(F.groupsMode, v.groupsMode, (m) => { v.groupsMode = m; show(groupsBox, m === 'some'); }),
        groupsBox,
        el('div', { class: 'field' }, el('span', {}, F.skip), skipPicker)),
    sec(F.forward, awaySwitch(F.forwardOn, v.forwardOn, (on) => { v.forwardOn = on; show(forwardBox, on); }), forwardBox),
    sec(F.digest, awaySegment(X.digestOptions, v.digest, (d) => { v.digest = d; show(digestBox, d !== 'off'); }), digestBox),
    more,
    error,
    el('div', { class: 'modal-actions away-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, F.cancel), save));
    const overlay = el('div', { class: 'overlay', onclick: (event) => { if (event.target === overlay) close(); } }, form);
    document.body.append(overlay);
    form.querySelector('.away-mode.on')?.focus();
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

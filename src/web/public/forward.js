/*
 * Message Forwarding (/forward; a classic script after app.js, the server's side is src/web/forwardLists.js):
 *
 *   📋 Lists   the #lists of /forward with their members: new, edit (name, description, members), duplicate, delete
 *   📤 Sent    what /forward sent, one row per destination: when, who, from where, the #lists, to whom, what, the status
 *
 * Sending is still in WhatsApp: /forward needs the message it replies to.
 */
/* exported showForward */

const FORWARD_TEXT = {
    en: {
        title: '📨 Message Forwarding', hint: '/forward sends the message you reply to (or a text) to people, groups and emails. A #list keeps a group of them: /forward #friends. The chat the command comes from never gets it back.',
        tabs: { lists: '📋 Lists', sent: '📤 Sent' }, newList: '➕ New list', none: 'No list yet: make one here or with /forward -add #name <people...>.',
        col: { list: 'List', description: 'Description', members: 'Members', when: 'When', who: 'Who', from: 'From', to: 'To', what: 'What', status: 'Status' },
        people: (n) => `${n} ${n === 1 ? 'person' : 'people'}`, groups: (n) => `${n} group${n === 1 ? '' : 's'}`, emails: (n) => `${n} email${n === 1 ? '' : 's'}`,
        edit: 'Edit', duplicate: 'Duplicate', remove: 'Delete', copyOf: (name) => `${name}-copy`,
        formNew: 'New list', formEdit: (name) => `Edit #${name}`, name: 'Name (letters, numbers, - and _)', description: 'Description (optional)', members: 'Members',
        save: 'Save', removeTitle: (name) => `Delete #${name}?`, removeText: 'The list is gone; whoever was in it is not touched.',
        errors: { name: 'The name takes only letters, numbers, - and _.', exists: 'There is already a list with this name.', empty: 'Pick at least one member.',
            tooMany: (max) => `At most ${max} members (forward.maxRecipients).`, notFound: 'This list no longer exists.' },
        allLists: 'Every list', allDest: 'Every destination', allStatus: 'Every status', ok: '✔ sent', failed: '❌ failed', empty: 'Nothing sent in this period.',
        prev: '← Newer', next: 'Older →', pageOf: (p, pages, total) => `Page ${p} of ${pages} · ${total}`, more: (n) => ` (+${n - 1})`,
        tip: 'Tip: make an /alias to make it easier, e.g.', tipExample: '/alias -q /nopt /forward #nopt',
        aliases: '⚡ Shortcuts that use /forward', noAliases: 'No shortcut uses /forward yet.', shortcut: 'Shortcut', command: 'Command'
    },
    pt: {
        title: '📨 Encaminhamento de mensagens', hint: 'O /forward manda a mensagem que você responde (ou um texto) para pessoas, grupos e e-mails. Uma #lista guarda um grupo deles: /forward #amigos. O chat de onde vem o comando nunca recebe de volta.',
        tabs: { lists: '📋 Listas', sent: '📤 Enviados' }, newList: '➕ Nova lista', none: 'Nenhuma lista ainda: crie aqui ou com /forward -add #nome <pessoas...>.',
        col: { list: 'Lista', description: 'Descrição', members: 'Membros', when: 'Quando', who: 'Quem', from: 'De', to: 'Para', what: 'O quê', status: 'Status' },
        people: (n) => `${n} pessoa${n === 1 ? '' : 's'}`, groups: (n) => `${n} grupo${n === 1 ? '' : 's'}`, emails: (n) => `${n} e-mail${n === 1 ? '' : 's'}`,
        edit: 'Editar', duplicate: 'Duplicar', remove: 'Apagar', copyOf: (name) => `${name}-copia`,
        formNew: 'Nova lista', formEdit: (name) => `Editar #${name}`, name: 'Nome (letras, números, - e _)', description: 'Descrição (opcional)', members: 'Membros',
        save: 'Salvar', removeTitle: (name) => `Apagar a #${name}?`, removeText: 'A lista some; quem estava nela não é afetado.',
        errors: { name: 'O nome aceita só letras, números, - e _.', exists: 'Já existe uma lista com esse nome.', empty: 'Escolha pelo menos um membro.',
            tooMany: (max) => `No máximo ${max} membros (forward.maxRecipients).`, notFound: 'Essa lista não existe mais.' },
        allLists: 'Todas as listas', allDest: 'Todos os destinos', allStatus: 'Todos os status', ok: '✔ enviado', failed: '❌ falhou', empty: 'Nada enviado nesse período.',
        prev: '← Mais novos', next: 'Mais antigos →', pageOf: (p, pages, total) => `Página ${p} de ${pages} · ${total}`, more: (n) => ` (+${n - 1})`,
        tip: 'Dica: crie um /alias para facilitar, ex.:', tipExample: '/alias -q /nopt /forward #nopt',
        aliases: '⚡ Atalhos que usam o /forward', noAliases: 'Nenhum atalho usa o /forward ainda.', shortcut: 'Atalho', command: 'Comando'
    }
};
const FXT = () => (state.lang === 'pt' ? FORWARD_TEXT.pt : FORWARD_TEXT.en);

const memberIcon = (m) => (m.email ? '📧' : m.group ? '👥' : '👤');
const memberLabel = (m) => `${memberIcon(m)} ${m.email ?? m.name ?? m.id}`;

async function showForward(content) {
    const X = FXT();
    const tab = state.forwardTab ?? 'lists';
    const body = el('div', {});
    const tabs = el('div', { class: 'settings-tabs', role: 'tablist' }, Object.entries(X.tabs).map(([name, label]) =>
        el('button', { class: `settings-tab${tab === name ? ' on' : ''}`, role: 'tab', 'aria-selected': String(tab === name), onclick: () => {
            if (state.forwardTab === name) return;
            state.forwardTab = name;
            showForward(content);
        } }, label)));
    content.replaceChildren(el('div', { class: 'page' }, el('div', { class: 'page-head' }, el('h2', {}, X.title)), el('p', { class: 'muted' }, X.hint), tabs, body));
    if (tab === 'sent') await forwardSent(body);
    else await forwardLists(body);
}

/* 📋 the lists */
async function forwardLists(box) {
    const X = FXT();
    const [data, aliases] = await Promise.all([api('/api/forward-lists').then(r => r.json()),
        api('/api/lists/aliases').then(r => r.json()).catch(() => null)]);
    if (!box.isConnected) return;
    const again = () => forwardLists(box);
    const error = (code) => ({ error: code === 'tooMany' ? X.errors.tooMany(data.max) : X.errors[code] ?? code });

    const form = (list, { copy = false } = {}) => openForm({
        title: list && !copy ? X.formEdit(list.name) : X.formNew, submitLabel: X.save,
        values: list ? { name: copy ? X.copyOf(list.name) : list.name, description: list.description, members: list.members } : {},
        fields: [{ name: 'name', label: X.name, placeholder: 'friends' }, { name: 'description', label: X.description },
            { name: 'members', label: X.members, type: 'people' }],
        onSubmit: async (b) => {
            const r = await manage({ section: 'forwardList', op: 'save', original: list && !copy ? list.name : null, name: b.name, description: b.description, members: b.members });
            if (r.error) return error(r.error);
            again();
            return null;
        }
    });
    const summary = (members) => [[X.people, members.filter(m => !m.email && !m.group).length], [X.groups, members.filter(m => m.group).length],
        [X.emails, members.filter(m => m.email).length]].filter(([, n]) => n).map(([f, n]) => f(n)).join(' · ');

    const rows = data.lists.map(l => el('tr', {},
        el('td', { class: 'nowrap' }, el('b', {}, `#${l.name}`)),
        el('td', {}, l.description || '—'),
        el('td', {}, el('div', { class: 'muted' }, summary(l.members)), el('div', { class: 'chips' }, l.members.map(m => el('span', { class: 'chip', title: m.id ?? m.email }, memberLabel(m))))),
        el('td', { class: 'row-actions' },
            el('button', { class: 'icon-btn', title: X.edit, onclick: () => form(l) }, '✏️'),
            el('button', { class: 'icon-btn', title: X.duplicate, onclick: () => form(l, { copy: true }) }, '📄'),
            el('button', { class: 'icon-btn', title: X.remove, onclick: () => confirmBox({ title: X.removeTitle(l.name), text: X.removeText, action: async () => {
                const r = await manage({ section: 'forwardList', op: 'delete', name: l.name });
                if (r.error) return error(r.error);
                again();
                return null;
            } }) }, '🗑️'))));
    box.replaceChildren(el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: () => form(null) }, X.newList), el('button', { class: 'btn', onclick: again }, '↻')),
        rows.length ? el('div', { class: 'tablewrap' }, sortableTable(el('table', {}, el('thead', {}, el('tr', {}, [X.col.list, X.col.description, X.col.members, ''].map(h => el('th', {}, h)))),
            el('tbody', {}, rows)), 'forward-lists')) : el('div', { class: 'empty' }, X.none),
        forwardAliases(aliases));
}

// The footer: the tip of an /alias, and the shortcuts whose command calls /forward (a click opens Shortcuts)
const FORWARD_IN = /(^|[\s;|{(])\/forward(?=\s|$|[;|}])/i;
function forwardAliases(aliases) {
    const X = FXT();
    const using = (aliases?.sections?.[0]?.values ?? []).filter(a => FORWARD_IN.test(a.command ?? ''));
    return el('div', { class: 'forward-tips' },
        el('p', { class: 'muted' }, `💡 ${X.tip} `, el('code', {}, X.tipExample)),
        el('h3', {}, X.aliases),
        using.length ? el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, [X.shortcut, X.command, X.col.description].map(h => el('th', {}, h)))),
            el('tbody', {}, using.map(a => el('tr', {},
                el('td', { class: 'nowrap' }, el('a', { href: '#', class: 'link', onclick: (event) => { event.preventDefault(); show('aliases'); } }, el('code', {}, a.name))),
                el('td', {}, el('code', {}, cmdHighlight(a.command))),
                el('td', {}, a.description || '—'))))))
            : el('div', { class: 'empty' }, X.noAliases));
}

/* 📤 what was sent: the filters in one row, pages of 50 */
async function forwardSent(box, filters = state.forwardFilters ?? { days: 30 }, pageN = 0) {
    const X = FXT();
    state.forwardFilters = filters;
    const query = new URLSearchParams({ page: pageN, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
    const data = await api(`/api/forward-lists/sent?${query}`).then(r => r.json());
    if (!box.isConnected) return;
    const set = (key) => (event) => forwardSent(box, { ...filters, [key]: event.target.value }, 0);
    const select = (key, options, first = null) => el('select', { onchange: set(key) }, first ? el('option', { value: '' }, first) : null,
        options.map(([v, label]) => el('option', { value: v, selected: String(filters[key] ?? '') === String(v) }, label)));
    const search = el('input', { type: 'search', placeholder: T.filter, value: filters.q ?? '', onkeydown: (event) => { if (event.key === 'Enter') set('q')(event); } });
    const bar = el('div', { class: 'toolbar-inline fwd-filters' },
        select('days', [7, 30, 90, 365].map(n => [n, T.days(n)])),
        select('list', data.lists.map(l => [l, `#${l}`]), X.allLists),
        select('dest', data.dests.map(d => [d.dest, d.name ?? d.dest]), X.allDest),
        select('status', [['ok', X.ok], ['failed', X.failed]], X.allStatus), search,
        el('button', { class: 'btn', onclick: () => forwardSent(box, filters, pageN) }, '↻'));
    const rows = data.rows.map(r => el('tr', {},
        el('td', { class: 'nowrap' }, fmtFull(r.at)),
        el('td', {}, r.senderName ?? '—'),
        el('td', {}, r.originName ?? '—'),
        el('td', { class: 'nowrap' }, r.lists ?? ''),
        el('td', {}, r.destName ?? r.dest ?? '—'),
        el('td', {}, `${r.type && r.type !== 'chat' ? `[${r.type}] ` : ''}${r.preview ?? ''}${r.count > 1 ? X.more(r.count) : ''}`),
        el('td', { class: 'nowrap', title: r.error ?? '' }, r.error ? `${X.failed}: ${r.error}` : X.ok)));
    const pager = el('div', { class: 'toolbar-inline' },
        el('button', { class: 'btn', disabled: data.page <= 0, onclick: () => forwardSent(box, filters, data.page - 1) }, X.prev),
        el('span', { class: 'muted' }, X.pageOf(data.page + 1, data.pages, num(data.total))),
        el('button', { class: 'btn', disabled: data.page + 1 >= data.pages, onclick: () => forwardSent(box, filters, data.page + 1) }, X.next));
    box.replaceChildren(bar,
        rows.length ? el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['when', 'who', 'from', 'list', 'to', 'what', 'status'].map(k => el('th', {}, X.col[k])))),
            el('tbody', {}, rows))) : el('div', { class: 'empty' }, X.empty),
        ...(data.pages > 1 ? [pager] : []));
}

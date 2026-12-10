/*
 * Groups (the /g.* commands; a classic script after app.js, the server's side is src/web/groups.js):
 *
 *   the list   each group the bot is in: members, whether the bot is an admin, the activity of the week and the last
 *              message, the badges of what is on (welcome, goodbye, antilink, antitag, antibadword, warnings, closed,
 *              ignored, users); a filter and a search
 *   a group    ℹ️ Info (name, description, photo, who sends/edits/adds, close for a while, the invite link),
 *              👥 Members (admins, warnings, promote, demote, warn, remove, add), 👋 Greetings (/welcome, /goodbye),
 *              🛡️ Moderation (/antilink, /antitag, /antibadword, /warn), 🤖 Bot (/bot +i, /bot +u, leave)
 *
 * Every action runs the very command in the group, as you (the same checks); its reply shows here, not in the group.
 */
/* exported showGroups */

const GROUPS_TEXT = {
    en: {
        title: '👥 Groups', hint: 'The groups the bot is in and what each one has on: the same as the /g.* commands typed in the group (/group, /welcome, /goodbye, /antilink, /antitag, /antibadword, /warn). An action here runs the command in the group, as you: the reply shows here.',
        search: 'Search a group', filters: { all: 'All', admin: 'Bot is admin', notAdmin: 'Bot is not admin', moderated: 'With moderation', greeted: 'With greetings', quiet: 'Quiet for 30 days', ignored: 'Ignored' },
        tiles: { groups: 'Groups', admin: 'Bot is admin', greeted: 'With greetings', moderated: 'With moderation', warns: 'Warnings' },
        col: { group: 'Group', bot: 'Bot', week: 'Last 7 days', last: 'Last message', on: 'On', member: 'Member', role: 'Role', warns: 'Warnings', reason: 'Reason', when: 'When' },
        members: (n) => `${n} member${n === 1 ? '' : 's'}`, msgs: (n) => `${n} message${n === 1 ? '' : 's'}`, cmds: (n) => `${n} command${n === 1 ? '' : 's'}`,
        never: 'never', none: 'The bot is in no group.', noMatch: 'No group matches.', open: 'Open', leave: 'Leave', back: '← Groups',
        badge: {
            admin: '👑 admin', notAdmin: 'not admin', welcome: '👋 welcome', goodbye: '🚪 goodbye', antilink: '🔗 antilink', antitag: '🏷️ antitag', antibadword: '🤬 antibadword',
            warns: (n) => `⚠️ ${n} warning${n === 1 ? '' : 's'}`, closed: (when) => `🔒 reopens ${when}`, ignored: '🙉 ignored', users: '🗣️ uses the bot', usersSome: (n) => `🗣️ ${n} with access`
        },
        tabs: { info: 'ℹ️ Info', members: '👥 Members', greetings: '👋 Greetings', moderation: '🛡️ Moderation', bot: '🤖 Bot' },
        notAdmin: '⚠️ The bot is not an admin of this group: WhatsApp only lets an admin change it (name, settings, members, the link). The greetings, the moderation and the bot options still save, but the moderation only acts once the bot is an admin.',
        created: 'Created', owner: 'Creator', name: 'Name', description: 'Description', photo: 'Photo (an image URL)', setPhoto: '🖼️ Set photo', removePhoto: 'Remove photo',
        photoNow: 'The group photo', noPhoto: 'No photo.', photoEmpty: 'Paste the URL of an image first.', unchanged: 'Nothing changed.',
        save: '💾 Save', who: { send: 'Who sends messages', edit: 'Who edits the info', add: 'Who adds people' }, everyone: 'Everyone', admins: 'Only admins',
        closeFor: 'Close for a while', closeForHint: 'Only the admins send until then; it reopens by itself (even if the bot restarts).', close: '🔒 Close', reopens: (when) => `🔒 Closed: reopens ${when}`,
        durations: [['30m', '30 min'], ['1h', '1 hour'], ['2h', '2 hours'], ['6h', '6 hours'], ['12h', '12 hours'], ['1d', '1 day'], ['7d', '7 days']],
        invite: '🔗 Invite link', getLink: '🔗 Show link', revoke: '♻️ Revoke link', revokeTitle: 'Revoke the invite link?', revokeText: 'The current link stops working; a new one is made.',
        role: { creator: '👑 creator', admin: '⭐ admin', member: 'member', me: '🤖 the bot' },
        promote: 'Make admin', demote: 'Remove admin', warn: 'Warn', clearWarns: 'Clear warnings', kick: 'Remove from the group', kickTitle: (who) => `Remove ${who} from the group?`,
        kickText: 'They leave the group now; they can come back with the link.', addPeople: '➕ Add people', add: 'Add', people: 'People', reason: 'Reason (optional)',
        warnTitle: (who) => `Warn ${who}`, warnMax: (n) => `At ${n} warnings, the person is removed (warn.max).`, noLid: 'No number known (WhatsApp hides it): use the command in the group.',
        everybody: '📣 Mention everyone', everybodyTitle: 'Mention everyone in the group?', everybodyText: 'The bot sends a message in the group mentioning every member.',
        greet: {
            welcome: '👋 Welcome', goodbye: '🚪 Goodbye', welcomeHint: 'In the group, when someone joins.', goodbyeHint: 'In the private chat of whoever leaves.',
            on: 'On', off: 'Off', text: 'Text ({name}: the person, {group}: the group; empty: the default)', preview: '🧪 Preview', defaultIs: 'Default text:'
        },
        mod: {
            antilink: '🔗 Antilink', antilinkHint: 'Links sent by non-admins.', allowed: 'Allowed domains (with their subdomains)', allow: 'Allow', domain: 'example.com',
            antitag: '🏷️ Antitag', antitagHint: 'Messages from non-admins that mention many people at once.', min: 'From how many mentions', antibadword: '🤬 Antibadword',
            antibadwordHint: 'Messages from non-admins with a banned word.', words: 'Banned words', word: 'word', addWord: 'Add',
            modes: { off: 'Off', delete: 'Delete the message', warn: 'Delete and warn', remove: 'Delete and remove the person' },
            warns: '⚠️ Warnings', noWarns: 'No warning in this group.'
        },
        botTab: {
            ignore: '🙉 Ignore this group', ignoreHint: 'The bot does not listen to the commands of this group (/bot +i): not even yours, except !/command.',
            users: '🗣️ Everyone here uses the bot', usersHint: 'Anyone in this group runs the common commands, only inside it (/bot +u typed in the group).',
            usersAll: 'bot.users is "all": everyone already uses the bot, in any chat.', leave: '🚪 Leave the group', leaveTitle: (name) => `Leave "${name}"?`,
            leaveText: 'The bot leaves the group; to come back, someone has to add it or send a link (/join).'
        },
        done: '✅ Done', failed: '❌'
    },
    pt: {
        title: '👥 Grupos', hint: 'Os grupos em que o bot está e o que cada um tem ligado: o mesmo dos comandos /g.* digitados no grupo (/group, /welcome, /goodbye, /antilink, /antitag, /antibadword, /warn). Uma ação aqui roda o comando no grupo, como você: a resposta aparece aqui.',
        search: 'Buscar um grupo', filters: { all: 'Todos', admin: 'Bot é admin', notAdmin: 'Bot não é admin', moderated: 'Com moderação', greeted: 'Com boas-vindas', quiet: 'Parados há 30 dias', ignored: 'Ignorados' },
        tiles: { groups: 'Grupos', admin: 'Bot é admin', greeted: 'Com boas-vindas', moderated: 'Com moderação', warns: 'Avisos' },
        col: { group: 'Grupo', bot: 'Bot', week: 'Últimos 7 dias', last: 'Última mensagem', on: 'Ligado', member: 'Membro', role: 'Papel', warns: 'Avisos', reason: 'Motivo', when: 'Quando' },
        members: (n) => `${n} membro${n === 1 ? '' : 's'}`, msgs: (n) => `${n} mensage${n === 1 ? 'm' : 'ns'}`, cmds: (n) => `${n} comando${n === 1 ? '' : 's'}`,
        never: 'nunca', none: 'O bot não está em nenhum grupo.', noMatch: 'Nenhum grupo corresponde.', open: 'Abrir', leave: 'Sair', back: '← Grupos',
        badge: {
            admin: '👑 admin', notAdmin: 'não é admin', welcome: '👋 boas-vindas', goodbye: '🚪 despedida', antilink: '🔗 antilink', antitag: '🏷️ antitag', antibadword: '🤬 antibadword',
            warns: (n) => `⚠️ ${n} aviso${n === 1 ? '' : 's'}`, closed: (when) => `🔒 reabre ${when}`, ignored: '🙉 ignorado', users: '🗣️ usa o bot', usersSome: (n) => `🗣️ ${n} com acesso`
        },
        tabs: { info: 'ℹ️ Info', members: '👥 Membros', greetings: '👋 Boas-vindas', moderation: '🛡️ Moderação', bot: '🤖 Bot' },
        notAdmin: '⚠️ O bot não é admin deste grupo: o WhatsApp só deixa um admin mudar o grupo (nome, configurações, membros, o link). As boas-vindas, a moderação e as opções do bot ainda salvam, mas a moderação só age quando o bot for admin.',
        created: 'Criado em', owner: 'Criador', name: 'Nome', description: 'Descrição', photo: 'Foto (URL de uma imagem)', setPhoto: '🖼️ Trocar foto', removePhoto: 'Remover foto',
        photoNow: 'A foto do grupo', noPhoto: 'Sem foto.', photoEmpty: 'Cole a URL de uma imagem primeiro.', unchanged: 'Nada mudou.',
        save: '💾 Salvar', who: { send: 'Quem envia mensagens', edit: 'Quem edita as informações', add: 'Quem adiciona pessoas' }, everyone: 'Todos', admins: 'Só admins',
        closeFor: 'Fechar por um tempo', closeForHint: 'Só os admins enviam até lá; reabre sozinho (mesmo se o bot reiniciar).', close: '🔒 Fechar', reopens: (when) => `🔒 Fechado: reabre ${when}`,
        durations: [['30m', '30 min'], ['1h', '1 hora'], ['2h', '2 horas'], ['6h', '6 horas'], ['12h', '12 horas'], ['1d', '1 dia'], ['7d', '7 dias']],
        invite: '🔗 Link de convite', getLink: '🔗 Mostrar link', revoke: '♻️ Revogar link', revokeTitle: 'Revogar o link de convite?', revokeText: 'O link atual para de funcionar; um novo é criado.',
        role: { creator: '👑 criador', admin: '⭐ admin', member: 'membro', me: '🤖 o bot' },
        promote: 'Tornar admin', demote: 'Tirar admin', warn: 'Avisar', clearWarns: 'Limpar avisos', kick: 'Remover do grupo', kickTitle: (who) => `Remover ${who} do grupo?`,
        kickText: 'A pessoa sai do grupo agora; pode voltar pelo link.', addPeople: '➕ Adicionar pessoas', add: 'Adicionar', people: 'Pessoas', reason: 'Motivo (opcional)',
        warnTitle: (who) => `Avisar ${who}`, warnMax: (n) => `Com ${n} avisos, a pessoa é removida (warn.max).`, noLid: 'Sem número conhecido (o WhatsApp esconde): use o comando no grupo.',
        everybody: '📣 Mencionar todos', everybodyTitle: 'Mencionar todos do grupo?', everybodyText: 'O bot manda uma mensagem no grupo mencionando todos os membros.',
        greet: {
            welcome: '👋 Boas-vindas', goodbye: '🚪 Despedida', welcomeHint: 'No grupo, quando alguém entra.', goodbyeHint: 'No privado de quem sai.',
            on: 'Ligada', off: 'Desligada', text: 'Texto ({name}: a pessoa, {group}: o grupo; vazio: o padrão)', preview: '🧪 Prévia', defaultIs: 'Texto padrão:'
        },
        mod: {
            antilink: '🔗 Antilink', antilinkHint: 'Links enviados por quem não é admin.', allowed: 'Domínios liberados (com os subdomínios)', allow: 'Liberar', domain: 'exemplo.com',
            antitag: '🏷️ Antitag', antitagHint: 'Mensagens de quem não é admin que mencionam muita gente de uma vez.', min: 'A partir de quantas menções', antibadword: '🤬 Antibadword',
            antibadwordHint: 'Mensagens de quem não é admin com uma palavra proibida.', words: 'Palavras proibidas', word: 'palavra', addWord: 'Adicionar',
            modes: { off: 'Desligado', delete: 'Apagar a mensagem', warn: 'Apagar e avisar', remove: 'Apagar e remover a pessoa' },
            warns: '⚠️ Avisos', noWarns: 'Nenhum aviso neste grupo.'
        },
        botTab: {
            ignore: '🙉 Ignorar este grupo', ignoreHint: 'O bot não escuta os comandos deste grupo (/bot +i): nem os seus, salvo !/comando.',
            users: '🗣️ Todos daqui usam o bot', usersHint: 'Qualquer um deste grupo roda os comandos comuns, só dentro dele (/bot +u digitado no grupo).',
            usersAll: 'O bot.users é "all": todos já usam o bot, em qualquer chat.', leave: '🚪 Sair do grupo', leaveTitle: (name) => `Sair de "${name}"?`,
            leaveText: 'O bot sai do grupo; para voltar, alguém precisa adicioná-lo ou mandar um link (/join).'
        },
        done: '✅ Feito', failed: '❌'
    }
};
const GXT = () => (state.lang === 'pt' ? GROUPS_TEXT.pt : GROUPS_TEXT.en);

const QUIET_MS = 30 * 24 * 60 * 60 * 1000;
const isModerated = (g) => Boolean(g.antilink || g.antitag || g.antibadword);
const FILTERS = {
    all: () => true, admin: (g) => g.admin, notAdmin: (g) => !g.admin, moderated: isModerated, greeted: (g) => g.welcome || g.goodbye,
    quiet: (g) => !g.lastAt || Date.now() - g.lastAt > QUIET_MS, ignored: (g) => g.ignored
};

async function showGroups(content) {
    if (state.groupsSel) return groupDetail(content, state.groupsSel);
    const X = GXT();
    const head = el('div', { class: 'page-head' }, el('h2', {}, X.title));
    const loading = el('div', {}, loadBar(T.loading));
    content.replaceChildren(el('div', { class: 'page' }, head, el('p', { class: 'muted' }, X.hint), loading));
    const data = await api('/api/groups').then(r => r.json());
    if (!content.isConnected || loading.dataset.cancelled) return;
    const groups = data.groups ?? [];
    const filter = state.groupsFilter ?? 'all';
    const search = el('input', { type: 'search', placeholder: X.search, value: state.groupsQ ?? '' });
    const select = el('select', {}, Object.entries(X.filters).map(([v, label]) => el('option', { value: v, selected: v === filter }, label)));
    const table = el('div', {});
    const tile = (label, n) => el('div', { class: 'card' }, el('div', { class: 'card-value' }, String(n)), el('div', { class: 'card-label' }, label));
    const tiles = el('div', { class: 'cards' },
        tile(X.tiles.groups, groups.length), tile(X.tiles.admin, groups.filter(g => g.admin).length),
        tile(X.tiles.greeted, groups.filter(g => g.welcome || g.goodbye).length), tile(X.tiles.moderated, groups.filter(isModerated).length),
        tile(X.tiles.warns, groups.reduce((n, g) => n + g.warns, 0)));

    const badges = (g) => [
        g.welcome && X.badge.welcome, g.goodbye && X.badge.goodbye, g.antilink && X.badge.antilink, g.antitag && X.badge.antitag,
        g.antibadword && X.badge.antibadword, g.warns && X.badge.warns(g.warns), g.reopenAt && X.badge.closed(relTime(g.reopenAt)),
        g.ignored && X.badge.ignored, g.users.group && X.badge.users, g.users.people && X.badge.usersSome(g.users.people)
    ].filter(Boolean).map(b => el('span', { class: 'chip' }, b));
    const open = (g) => {
        state.groupsSel = g.id;
        state.groupsTab = 'info';
        showGroups(content);
    };
    const draw = () => {
        state.groupsQ = search.value;
        state.groupsFilter = select.value;
        const q = search.value.trim().toLowerCase();
        const shown = groups.filter(FILTERS[select.value] ?? FILTERS.all).filter(g => !q || g.name.toLowerCase().includes(q));
        table.replaceChildren(!groups.length ? el('div', { class: 'empty' }, X.none) : !shown.length ? el('div', { class: 'empty' }, X.noMatch)
            : el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
                el('thead', {}, el('tr', {}, [X.col.group, X.col.bot, X.col.week, X.col.last, X.col.on].map(h => el('th', {}, h)), el('th', { 'data-nosort': '' }, T.actions))),
                el('tbody', {}, shown.map(g => el('tr', {},
                    el('td', {}, el('a', { href: '#', class: 'link', onclick: (event) => { event.preventDefault(); open(g); } }, el('b', {}, g.name)),
                        el('div', { class: 'muted' }, X.members(g.members))),
                    el('td', { class: 'nowrap' }, g.admin ? X.badge.admin : el('span', { class: 'muted' }, X.badge.notAdmin)),
                    el('td', { class: 'nowrap', 'data-sort': g.week }, X.msgs(g.week), g.commands ? el('div', { class: 'muted' }, X.cmds(g.commands)) : null),
                    el('td', { class: 'nowrap', 'data-sort': g.lastAt ?? 0 }, g.lastAt ? relTime(g.lastAt) : el('span', { class: 'muted' }, X.never)),
                    el('td', {}, el('div', { class: 'chips' }, badges(g))),
                    el('td', { class: 'row-actions nowrap' }, el('button', { class: 'btn', onclick: () => open(g) }, `⚙️ ${X.open}`), ' ',
                        el('button', { class: 'btn danger-btn', onclick: () => leaveGroup(g) }, `🚪 ${X.leave}`)))))), 'groups')));
    };
    search.addEventListener('input', debounce(draw, 200));
    select.addEventListener('change', draw);
    draw();
    content.replaceChildren(el('div', { class: 'page' }, head, el('p', { class: 'muted' }, X.hint), tiles,
        el('div', { class: 'toolbar-inline' }, search, select, el('button', { class: 'btn', onclick: () => showGroups(content) }, '↻')), table));
}

/* a group */

// Runs a command in the group; the reply in the result box, then the page again (fresh)
// A reply that is a refusal of the command (❌, ⚠️) shows as an error, even with the command run
const isRefusal = (text) => /^\s*(?:❌|⚠️|🚫)/u.test(text);
function groupNotice(out, notice) {
    if (!out) return;
    if (!notice) return out.replaceChildren();
    out.replaceChildren(el('div', { class: notice.error ? 'group-reply error' : 'group-reply' }, notice.text));
    out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function groupRun(chatId, line, out, again) {
    const X = GXT();
    const r = await busyWhile(`⏳ ${line}`, async () => {
        const result = await manage({ section: 'group', op: 'run', chatId, line });
        if (!result.error && again) await again(null, true);
        return result;
    });
    const text = r.error ? `${X.failed} ${r.error}` : (r.replies?.join('\n\n') || X.done);
    const notice = { text, error: Boolean(r.error) || isRefusal(text) };
    groupNotice(document.querySelector('.group-out') ?? out, notice);
    return r;
}
// "+5521999999999" of a member (an @lid with no number: null, the actions need the number)
const memberArg = (m) => (m.number ? `+${m.number}` : null);
const memberLabelG = (m) => m.name ?? (m.number ? `+${m.number}` : m.id.split('@')[0]);

async function groupDetail(content, chatId, notice = null, quiet = false) {
    const X = GXT();
    const tab = state.groupsTab ?? 'info';
    const back = el('button', { class: 'btn', onclick: () => { state.groupsSel = null; showGroups(content); } }, X.back);
    const loading = el('div', {}, loadBar(T.loading));
    // a reload after an action keeps the page as it is until the new one comes (the bar of the action is on top)
    if (!notice && !quiet) content.replaceChildren(el('div', { class: 'page' }, el('div', { class: 'toolbar-inline' }, back), loading));
    const g = await api(`/api/groups/detail?id=${encodeURIComponent(chatId)}`).then(r => r.json());
    if (!content.isConnected || loading.dataset.cancelled) return;
    if (!g.ok) {
        state.groupsSel = null;
        return showGroups(content);
    }
    const out = el('div', { class: 'group-out', 'aria-live': 'polite' });
    groupNotice(out, notice);
    const again = (next, quietly = false) => groupDetail(content, chatId, next, quietly);
    const run = (line, refresh = true) => groupRun(chatId, line, out, refresh ? again : null);
    const tabs = el('div', { class: 'settings-tabs', role: 'tablist' }, Object.entries(X.tabs).map(([name, label]) =>
        el('button', { class: `settings-tab${tab === name ? ' on' : ''}`, role: 'tab', 'aria-selected': String(tab === name), onclick: () => {
            state.groupsTab = name;
            groupDetail(content, chatId);
        } }, name === 'members' ? `${label} (${g.members.length})` : label)));
    const body = ({ info: groupInfoTab, members: groupMembersTab, greetings: groupGreetingsTab, moderation: groupModerationTab, bot: groupBotTab }[tab] ?? groupInfoTab)(g, run, out);
    content.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'toolbar-inline' }, back),
        el('div', { class: 'page-head' }, el('h2', {}, `👥 ${g.name}`)),
        el('p', { class: 'muted' }, [X.members(g.members.length), g.createdAt ? `${X.created} ${fmtDate(g.createdAt)}` : null, g.admin ? X.badge.admin : X.badge.notAdmin].filter(Boolean).join(' · ')),
        g.admin ? null : el('p', { class: 'warning-text' }, X.notAdmin),
        tabs, out, body));
}

const groupField = (label, ...children) => el('label', { class: 'group-field' }, el('span', { class: 'muted' }, label), ...children);
const groupCard = (title, hint, ...children) => el('section', { class: 'group-card' }, el('h3', {}, title), hint ? el('p', { class: 'muted' }, hint) : null, ...children);

function groupInfoTab(g, run) {
    const X = GXT();
    const name = el('input', { type: 'text', value: g.name, maxlength: 100 });
    const desc = el('textarea', { rows: 4, maxlength: 2048 }, g.description);
    const photo = el('input', { type: 'url', placeholder: 'https://…/photo.jpg' });
    const current = el('div', { class: 'group-photo-box' }, loadBar(T.loading));
    api(`/api/groups/photo?id=${encodeURIComponent(g.id)}`).then(r => r.json()).catch(() => ({})).then(p => {
        if (current.isConnected) current.replaceChildren(p.photo ? el('img', { class: 'group-photo', src: p.photo, alt: X.photoNow }) : el('div', { class: 'muted' }, X.noPhoto));
    });
    const notice = (text) => groupNotice(document.querySelector('.group-out'), { text, error: false });
    const who = (key, value) => el('select', { onchange: (event) => run(`/group -${key} ${event.target.value}`) },
        [['all', X.everyone], ['admins', X.admins]].map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
    const duration = el('select', {}, X.durations.map(([v, label]) => el('option', { value: v }, label)));
    const link = el('div', {});
    return el('div', { class: 'group-cards' },
        groupCard(`✏️ ${X.name}`, null,
            groupField(X.name, name, el('button', { class: 'btn', onclick: () => (name.value.trim() && name.value.trim() !== g.name ? run(`/group -name ${name.value.trim()}`) : notice(X.unchanged)) }, X.save)),
            groupField(X.description, desc, el('button', { class: 'btn', onclick: () => run(`/group -desc ${desc.value.trim()}`) }, X.save)),
            groupField(X.photo, current, photo, el('div', { class: 'toolbar-inline' },
                el('button', { class: 'btn', onclick: () => (photo.value.trim() ? run(`/group -pic ${photo.value.trim()}`) : notice(X.photoEmpty)) }, X.setPhoto),
                el('button', { class: 'btn', onclick: () => run('/group -rmpic') }, X.removePhoto)))),
        groupCard('⚙️', null,
            groupField(X.who.send, who('send', g.settings.send)),
            groupField(X.who.edit, who('edit', g.settings.edit)),
            g.settings.add ? groupField(X.who.add, who('add', g.settings.add)) : null,
            g.reopenAt ? el('p', {}, X.reopens(relTime(g.reopenAt))) : null,
            groupField(X.closeFor, el('div', { class: 'toolbar-inline' }, duration, el('button', { class: 'btn', onclick: () => run(`/group -send admins -for ${duration.value}`) }, X.close)),
                el('span', { class: 'muted' }, X.closeForHint))),
        groupCard(X.invite, null, el('div', { class: 'toolbar-inline' },
            el('button', { class: 'btn', onclick: () => groupRunInto(g.id, '/invite', link) }, X.getLink),
            el('button', { class: 'btn', onclick: () => confirmBox({ title: X.revokeTitle, text: X.revokeText, submitLabel: X.revoke, action: async () => {
                await groupRunInto(g.id, '/invite -revoke', link);
                return null;
            } }) }, X.revoke)), link),
        groupCard(X.everybody, null, el('button', { class: 'btn', onclick: () => confirmBox({ title: X.everybodyTitle, text: X.everybodyText, submitLabel: X.everybody, action: async () => {
            await run('/everybody', false);
            return null;
        } }) }, X.everybody)));
}

// A command whose reply is the content (the invite link): it shows in its own box, the page stays
async function groupRunInto(chatId, line, box) {
    const r = await busyWhile(`⏳ ${line}`, () => manage({ section: 'group', op: 'run', chatId, line }));
    const text = r.error ?? r.replies?.join('\n\n') ?? '';
    box.replaceChildren(el('div', { class: r.error || isRefusal(text) ? 'group-reply error' : 'group-reply' }, text));
}

function groupMembersTab(g, run) {
    const X = GXT();
    const roleOf = (m) => (m.me ? X.role.me : m.creator ? X.role.creator : m.admin ? X.role.admin : X.role.member);
    const actions = (m) => {
        const arg = memberArg(m);
        if (m.me || m.creator) return el('td', {});
        if (!arg) return el('td', { class: 'muted', title: X.noLid }, '—');
        const who = memberLabelG(m);
        return el('td', { class: 'row-actions' },
            m.admin
                ? el('button', { class: 'icon-btn', title: X.demote, onclick: () => run(`/demote ${arg}`) }, '⬇️')
                : el('button', { class: 'icon-btn', title: X.promote, onclick: () => run(`/promote ${arg}`) }, '⭐'),
            el('button', { class: 'icon-btn', title: X.warn, onclick: () => openForm({
                title: X.warnTitle(who), submitLabel: `⚠️ ${X.warn}`,
                fields: [{ type: 'note', name: 'max', text: X.warnMax(g.warnMax) }, { name: 'reason', label: X.reason }],
                onSubmit: async (b) => {
                    await run(`/warn ${arg} ${b.reason ?? ''}`.trim());
                    return null;
                }
            }) }, '⚠️'),
            m.warns ? el('button', { class: 'icon-btn', title: X.clearWarns, onclick: () => run(`/warn -clear ${arg}`) }, '🧽') : null,
            el('button', { class: 'icon-btn', title: X.kick, onclick: () => confirmBox({ title: X.kickTitle(who), text: X.kickText, submitLabel: `🚪 ${X.kick}`, action: async () => {
                await run(`/group -kick ${arg}`);
                return null;
            } }) }, '🚪'));
    };
    const addPeople = () => openForm({
        title: X.addPeople, submitLabel: X.add,
        fields: [{ name: 'people', label: X.people, type: 'people', noGroups: true }],
        onSubmit: async (b) => {
            const numbers = (b.people ?? []).map(p => p.id).filter(id => id?.endsWith('@c.us')).map(id => `+${id.split('@')[0]}`);
            if (numbers.length) await run(`/group -add ${numbers.join(' ')}`);
            return null;
        }
    });
    return el('div', {},
        el('div', { class: 'toolbar-inline' }, el('button', { class: 'btn on', onclick: addPeople }, X.addPeople)),
        el('div', { class: 'tablewrap' }, sortableTable(el('table', {},
            el('thead', {}, el('tr', {}, [X.col.member, X.col.role, X.col.warns].map(h => el('th', {}, h)), el('th', { 'data-nosort': '' }, T.actions))),
            el('tbody', {}, g.members.map(m => el('tr', {},
                el('td', {}, el('b', {}, memberLabelG(m)), m.name && m.number ? el('div', { class: 'muted' }, `+${m.number}`) : null),
                el('td', { class: 'nowrap' }, roleOf(m)),
                el('td', { 'data-sort': m.warns }, m.warns ? `⚠️ ${m.warns}/${g.warnMax}` : '—'),
                actions(m))))), 'group-members')));
}

function groupGreetingsTab(g, run, out) {
    const X = GXT();
    const one = (kind) => {
        const G = X.greet;
        const current = g.greetings[kind];
        const cmd = `/${kind}`;
        const text = el('textarea', { class: 'group-greeting', rows: 12, maxlength: 1000, placeholder: current.default }, current.text ?? '');
        const toggle = el('input', { type: 'checkbox', class: 'switch', checked: current.on, onchange: (event) => run(`${cmd} ${event.target.checked ? '-on' : '-off'}`) });
        return groupCard(G[kind], G[`${kind}Hint`],
            el('label', { class: 'toggle-line' }, toggle, ` ${current.on ? G.on : G.off}`),
            groupField(G.text, text),
            el('p', { class: 'muted' }, `${G.defaultIs} ${current.default}`),
            el('div', { class: 'toolbar-inline' },
                el('button', { class: 'btn', onclick: () => run(text.value.trim() ? `${cmd} ${text.value.trim()}` : `${cmd} -on`) }, X.save),
                el('button', { class: 'btn', onclick: () => groupRunInto(g.id, `${cmd} -test ${text.value.trim()}`.trim(), out) }, G.preview)));
    };
    return el('div', { class: 'group-cards group-cards-wide' }, one('welcome'), one('goodbye'));
}

function groupModerationTab(g, run) {
    const X = GXT();
    const M = X.mod;
    const modes = (cmd, value) => el('select', { onchange: (event) => run(`${cmd} -${event.target.value}`) },
        Object.entries(M.modes).map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
    const chips = (items, remove) => el('div', { class: 'chips' }, items.map(item => el('span', { class: 'chip' }, item,
        el('button', { class: 'icon-btn', title: '✕', onclick: () => remove(item) }, '✕'))));
    const adder = (placeholder, label, add) => {
        const input = el('input', { type: 'text', placeholder });
        return el('div', { class: 'toolbar-inline' }, input, el('button', { class: 'btn', onclick: () => input.value.trim() && add(input.value.trim()) }, label));
    };
    const min = el('input', { type: 'number', min: 3, max: 1000, value: g.antitag.min ?? 10, class: 'stool-days' });
    return el('div', { class: 'group-cards' },
        groupCard(M.antilink, M.antilinkHint, modes('/antilink', g.antilink.mode),
            groupField(M.allowed, chips(g.antilink.allowed, (d) => run(`/antilink -deny ${d}`)), adder(M.domain, M.allow, (d) => run(`/antilink -allow ${d}`)))),
        groupCard(M.antitag, M.antitagHint, modes('/antitag', g.antitag.mode),
            groupField(M.min, el('div', { class: 'toolbar-inline' }, min, el('button', { class: 'btn', onclick: () => run(`/antitag -min ${min.value}`) }, X.save)))),
        groupCard(M.antibadword, M.antibadwordHint, modes('/antibadword', g.antibadword.mode),
            groupField(M.words, chips(g.antibadword.words, (w) => run(`/antibadword -rm ${w}`)), adder(M.word, M.addWord, (w) => run(`/antibadword -add ${w}`)))),
        groupCard(M.warns, X.warnMax(g.warnMax), g.warns.length ? el('div', { class: 'tablewrap' }, el('table', {},
            el('thead', {}, el('tr', {}, [X.col.member, X.col.reason, X.col.when].map(h => el('th', {}, h)))),
            el('tbody', {}, g.warns.map(w => el('tr', {}, el('td', {}, w.name ?? w.person), el('td', {}, w.reason || '—'), el('td', { class: 'nowrap' }, relTime(w.at)))))))
            : el('p', { class: 'muted' }, M.noWarns)));
}

function groupBotTab(g, run) {
    const X = GXT();
    const B = X.botTab;
    return el('div', { class: 'group-cards' },
        groupCard(B.ignore, B.ignoreHint, el('label', { class: 'toggle-line' },
            el('input', { type: 'checkbox', class: 'switch', checked: g.ignored, onchange: (event) => run(`/bot ${event.target.checked ? '+i' : '-i'}`) }), ` ${B.ignore}`)),
        groupCard(B.users, B.usersHint, g.users.all ? el('p', { class: 'muted' }, B.usersAll) : el('label', { class: 'toggle-line' },
            el('input', { type: 'checkbox', class: 'switch', checked: g.users.group, onchange: (event) => run(`/bot ${event.target.checked ? '+u' : '-u'}`) }), ` ${B.users}`)),
        groupCard(B.leave, null, el('button', { class: 'btn danger-btn', onclick: () => leaveGroup(g) }, B.leave)));
}

// The bot leaves the group (asks Sim/Não first), then back to the list, reloaded
function leaveGroup(g) {
    const B = GXT().botTab;
    confirmBox({ title: B.leaveTitle(g.name), text: B.leaveText, submitLabel: B.leave, action: async () => {
        const r = await busyWhile(B.leave, () => manage({ section: 'group', op: 'leave', chatId: g.id, confirm: true }));
        if (r.error) return { error: r.error };
        state.groupsSel = null;
        show('groups');
        return null;
    } });
}

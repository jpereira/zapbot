const { MessageMedia } = require('whatsapp-web.js');
const { resolveOrChoose } = require('../destinations');
const { resolveLidToPhone } = require('../contacts');
const { getSetting } = require('../settings');
const { state } = require('../state');
const { withoutAccents } = require('../util/format');
const { language, t } = require('../i18n');
const {
    enableAlertMonitor, registerMonitored, historyMonitored, listMonitored, removeMonitored,
    removeAllMonitored
} = require('../monitor');

const risk = () => t('monitor.risk');
const when = at => at ? new Date(at).toLocaleString(language() === 'pt_BR' ? 'pt-BR' : 'en-US',
    { timeZone: 'America/Sao_Paulo' }) : t('monitor.notChecked');
const withoutDelimiters = text => String(text ?? '').trim()
    .replace(/^(?:\/([^/]*)\/|"([^"]*)"|'([^']*)')$/, '$1$2$3');

async function resolvePerson(msg, text) {
    const contact = await resolveOrChoose(msg, withoutDelimiters(text), { type: 'contato' });
    if (contact?.id.endsWith('@lid')) {
        contact.id = await resolveLidToPhone(contact.id) ?? contact.id;
    }
    return contact;
}

async function searchMonitored(msg, value) {
    const contacts = await listMonitored();
    if (/^#?\d{1,9}$/.test(value)) {
        const id = Number(value.replace(/^#/, ''));
        const contact = contacts.find(c => c.id === id);
        if (!contact) await msg.reply(t('monitor.idNotFound', { id }));
        return contact;
    }
    const person = await resolvePerson(msg, value);
    if (!person) return null;
    for (const c of contacts) {
        const phone = c.contact_id.endsWith('@lid')
            ? await resolveLidToPhone(c.contact_id) ?? c.contact_id : c.contact_id;
        if (phone === person.id) return c;
    }
    await msg.reply(t('monitor.notRegistered', { name: person.name }));
    return null;
}

function filterMonitored(contacts, msg, value) {
    if (/^#?\d{1,9}$/.test(value)) {
        return contacts.filter(c => c.id === Number(value.replace(/^#/, '')));
    }
    if (value.startsWith('@')) {
        return contacts.filter(c => (msg.mentionedIds ?? []).includes(c.contact_id));
    }
    if (/^\+?[\d\s().-]+$/.test(value)) {
        const number = value.replace(/\D/g, '');
        return contacts.filter(c => c.contact_id.split('@')[0].split(':')[0] === number);
    }
    const words = withoutAccents(value).split(/\s+/).filter(Boolean);
    return contacts.filter(c => words.every(p => withoutAccents(c.contact_name).includes(p)));
}

function intervalMonitor() {
    const s = getSetting('monitor.pool');
    return s % 60 === 0 ? `${s / 60} min (${s} s)` : `${s} s`;
}

async function replyList(msg, value = null) {
    const everyValue = await listMonitored();
    const contacts = value ? filterMonitored(everyValue, msg, value) : everyValue;
    if (value && !contacts.length) {
        await msg.reply(t('monitor.noneFound', { value }));
        return;
    }
    const status = !getSetting('monitor.enabled') || getSetting('bot.paused') ? t('monitor.state.paused')
        : !state.ready || state.restarting ? t('monitor.state.waiting') : t('monitor.state.active');
    const lines = [
        t('monitor.list.title', { state: status }),
        t('monitor.list.interval', { interval: intervalMonitor() }),
        t('monitor.list.contacts', { count: everyValue.length, max: getSetting('monitor.max') }), ''
    ];
    if (!contacts.length) lines.push(t('monitor.list.empty'),
        t('monitor.list.addHint'));
    for (const c of contacts) {
        lines.push(`📹 #${c.id} · ${c.contact_name}`,
            `   ${c.last_status ?? t('monitor.list.waitingFirst')}`,
            t('monitor.list.checked', { when: when(c.last_checked_at) }),
            t('monitor.list.lastSeen', { when: c.last_seen ? when(c.last_seen * 1000) : t('monitor.list.lastSeenNone') }));
        lines.push(t(c.alert_enabled ? 'monitor.list.alertOn' : 'monitor.list.alertOff'));
        if (c.last_error) lines.push(`   ⚠️ ${c.last_error}`);
        {
            const records = await historyMonitored(c.id);
            lines.push(t('monitor.list.history', { count: records.length, max: getSetting('monitor.maxRecords') }));
            for (const h of records) {
                lines.push(t('monitor.list.entry', { seen: when(h.last_seen * 1000), observed: when(h.observed_at) }),
                    t('monitor.list.source'));
            }
            if (!records.length) lines.push(t('monitor.list.noHistory'));
        }
        lines.push('');
    }
    lines.push(risk());
    const text = lines.join('\n');
    if (text.length <= 7000) {
        await msg.reply(text, undefined, { linkPreview: false });
    } else {
        const media = new MessageMedia('text/plain', Buffer.from(text).toString('base64'),
            'monitor-historico.txt');
        await msg.reply(media, undefined, {
            sendMediaAsDocument: true, caption: t('monitor.list.fileCaption', { interval: intervalMonitor() })
        });
    }
}

async function cmdMonitor({ msg, args }) {
    const text = String(args ?? '').trim();
    const list = text.match(/^-(?:list|l)(?:\s+([\s\S]+))?$/);
    if (!text || list) {
        const value = withoutDelimiters(list?.[1]);
        await replyList(msg, value || null);
        return;
    }
    const alert = text.match(/^-alert(?:\s+([\s\S]+))?$/);
    if (alert) {
        const value = withoutDelimiters(alert[1]);
        if (!value) {
            await msg.reply(t('monitor.alert.usage'));
            return;
        }
        const contact = await searchMonitored(msg, value);
        if (!contact) return;
        await enableAlertMonitor(contact.id);
        await msg.reply(t('monitor.alert.enabled', { name: contact.contact_name }));
        return;
    }
    const add = text.match(/^-(?:add|a)(?:\s+([\s\S]+))?$/);
    if (add) {
        const withAlert = /\s+-alert$/.test(add[1] ?? '');
        const value = withoutDelimiters(withAlert
            ? add[1].replace(/\s+-alert$/, '') : add[1]);
        if (!value) {
            await msg.reply(t('monitor.add.usage'));
            return;
        }
        const contact = await resolvePerson(msg, value);
        if (!contact) return;
        const r = await registerMonitored(contact);
        const registered = r.contact ?? r.existing;
        if (withAlert && registered) await enableAlertMonitor(registered.id);
        if (r.existing) {
            await msg.reply(t('monitor.add.exists', { name: r.existing.contact_name, id: r.existing.id }));
        } else if (r.limit) {
            await msg.reply(t('monitor.add.limit', { max: getSetting('monitor.max') }));
        } else {
            await msg.reply(t('monitor.add.done', { id: r.contact.id, name: r.contact.contact_name,
                interval: intervalMonitor(), risk: risk() }));
            if (!getSetting('monitor.enabled')) {
                await msg.reply(t('monitor.add.paused'));
            }
        }
        if (withAlert && registered) {
            await msg.reply(t('monitor.alert.enabled', { name: registered.contact_name }));
        }
        return;
    }
    const removal = text.match(/^-(?:rm|r)(?:\s+([\s\S]+))?$/);
    if (removal) {
        const value = withoutDelimiters(removal[1]);
        if (!value) {
            await msg.reply(t('monitor.rm.usage'));
            return;
        }
        if (value.toLowerCase() === 'all') {
            const total = await removeAllMonitored();
            await msg.reply(t('monitor.rm.all', { count: total }));
            return;
        }
        const contact = await searchMonitored(msg, value);
        if (!contact) return;
        const id = contact.id;
        const c = await removeMonitored(id);
        await msg.reply(c ? t('monitor.rm.done', { id: c.id, name: c.contact_name })
            : t('monitor.idNotFound', { id }));
        return;
    }
    await msg.reply(t('monitor.usage'));
}

module.exports = { cmdMonitor, intervalMonitor, risk };

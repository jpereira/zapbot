/*
 * Comando /members.
 */

const { client } = require('../client');
const { t } = require('../i18n');
const { contactName, removeDeviceSuffix, resolveLidToPhone } = require('../contacts');

// /members: group members (number, name, admins)
async function cmdMembers({ msg }) {
    const chat = await msg.getChat().catch(() => null);

    if (!chat?.isGroup) {
        await msg.reply(t('grp.onlyGroups'));
        return;
    }

    const lines = [];

    for (const p of chat.participants) {
        const jid = removeDeviceSuffix(p.id._serialized);
        const phoneJid = jid.endsWith('@lid') ? await resolveLidToPhone(jid) : jid;
        const contact = await client.getContactById(phoneJid || jid).catch(() => null);
        const name = contactName(contact) || t('grp.unknown');
        const number = phoneJid?.endsWith('@c.us') ? `+${phoneJid.split('@')[0]}` : t('grp.hiddenNumber');
        const admin = p.isSuperAdmin ? ' 👑' : p.isAdmin ? ' ⭐' : '';

        lines.push(`${number} - ${name}${admin}`);
    }

    await msg.reply(t('grp.members', { name: chat.name, n: lines.length, list: lines.join('\n') }));
}

module.exports = {
    cmdMembers
};

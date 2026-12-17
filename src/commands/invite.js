/*
 * /invite command: the group invite link (the bot must be an admin of it).
 *   /invite         → the current link
 *   /invite -revoke → invalidates the current link and makes a new one
 */

const { t } = require('../i18n');
const { printError, printInfo } = require('../log');

const LINK = 'https://chat.whatsapp.com/';
/*
 * The invite code and its revoke without whatsapp-web.js' modules by name: since WhatsApp Web 2.3000 the invite jobs
 * only come with the bundle of the "Invite via link" drawer ("Cannot read properties of undefined (reading
 * 'fetchMexGroupInviteCode')"). callWaFunction loads it first and looks for the function (src/waFallback.js).
 */
async function inviteCodeFallback(group) {
    const { INVITE_BUNDLE, callWaFunction } = require('../waFallback');
    const id = group.id._serialized;
    const mex = await callWaFunction({ modules: ['WAWebMexFetchGroupInviteCodeJob'], bundles: [INVITE_BUNDLE], fn: 'fetchMexGroupInviteCode', args: [id] });
    const code = (r) => (r.ok ? (typeof r.value === 'string' ? r.value : r.value?.code ?? null) : null);
    if (code(mex)) return code(mex);
    const query = await callWaFunction({ modules: ['WAWebGroupInviteJob', 'WAWebGroupQueryJob'], bundles: [INVITE_BUNDLE], fn: 'queryGroupInviteCode',
        args: [id], wids: [0], filter: '(group|invite)' });
    return code(query);
}

// The group's invite code: whatsapp-web.js, else the fallback above
async function inviteCode(group) {
    try {
        const code = await group.getInviteCode();
        if (code) return code;
    } catch (err) {
        printInfo('/invite: getInviteCode failed, trying the fallback:', err.message);
        const code = await inviteCodeFallback(group).catch(() => null);
        if (code) return code;
        throw err;
    }
    return inviteCodeFallback(group).catch(() => null);
}

// A new code (the old one stops working): whatsapp-web.js, else resetGroupInviteCode where it is now
async function revokeInvite(group) {
    try {
        return await group.revokeInvite();
    } catch (err) {
        printInfo('/invite -revoke: revokeInvite failed, trying the fallback:', err.message);
        const { INVITE_BUNDLE, callWaFunction } = require('../waFallback');
        const r = await callWaFunction({ modules: ['WAWebGroupQueryJob', 'WAWebGroupInviteJob'], bundles: [INVITE_BUNDLE], fn: 'resetGroupInviteCode',
            args: [group.id._serialized], wids: [0], filter: '(group|invite)' });
        const code = r.ok ? (typeof r.value === 'string' ? r.value : r.value?.code ?? null) : null;
        if (code) return code;
        throw err;
    }
}

async function cmdInvite({ msg, opts, isGroup }) {
    const group = isGroup ? await msg.getChat().catch(() => null) : null;
    if (!group?.isGroup) {
        await msg.reply(t('grp.onlyGroups'));
        return;
    }

    const revoke = opts.given.has('revoke');
    try {
        const code = revoke ? await revokeInvite(group) : await inviteCode(group);
        if (!code) throw new Error(t('grp.invite.noCode'));
        await msg.reply(t(revoke ? 'grp.invite.revoked' : 'grp.invite.link', { link: `${LINK}${code}` }));
    } catch (err) {
        printError('/invite:', err.message);
        await msg.reply(t('grp.invite.failed', { error: err.message }));
    }
}

module.exports = { cmdInvite };

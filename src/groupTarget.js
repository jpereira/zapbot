/*
 * A group command typed in private, with the group first: "/g.promote /Group/ +number" acts on that group
 * (/Group name/, "Group name", #N of /g.list or its id). The replies stay in the private chat. Inside a group, a #N
 * is refused (no group to pick there).
 */

const { GROUP_TARGETS } = require('./commands/groupNamespace');
const { client } = require('./client');

// /join takes an invite link and /leave already names its groups
const NOT_TARGETED = new Set(['/join', '/leave']);
const LEAD = /^(?:\/([^/]+)\/|"([^"]+)"|'([^']+)'|(\S+@g\.us)|#(\d{1,4}))(?=\s|$)\s*/;

const isGroupCommand = (command) => {
    const cmd = command?.groupAction?.source.cmd ?? command?.cmd;
    return GROUP_TARGETS.has(cmd) && !NOT_TARGETED.has(cmd);
};

/**
 * @returns {Promise<{ id: string, name: string, rest: string } | null | false>}
 *   null: not a group command or no group first (the command goes as typed); false: already replied
 */
async function groupTarget(msg, command, args) {
    if (!isGroupCommand(command)) return null;
    const lead = String(args ?? '').match(LEAD);
    if (!lead) return null;
    const rest = String(args).slice(lead[0].length).trim();
    if (lead[5]) {
        const group = await require('./commands/groups').groupByNumber(msg, lead[5]);
        if (group) return { ...group, rest };
        await msg.reply(require('./i18n').t('grp.leave.outOfList', { n: lead[5] }));
        return false;
    }
    if (lead[4]) {
        const chat = await client.getChatById(lead[4]).catch(() => null);
        if (chat?.isGroup) return { id: lead[4], name: chat.name || lead[4], rest };
        await msg.reply(require('./i18n').t('grp.targetNotFound', { text: lead[4] }));
        return false;
    }
    const group = await require('./destinations').resolveOrChoose(msg, lead[1] ?? lead[2] ?? lead[3], { type: 'grupo' });
    return group ? { id: group.id, name: group.name, rest } : false;
}

/** Inside a group, "/g.desc #2 text": a #N picks nothing there. Replies and says so (true), or false */
async function hashInGroup(msg, command, caller, args) {
    const hash = isGroupCommand(command) && String(args ?? '').match(/^#\d{1,4}(?=\s|$)/)?.[0];
    if (!hash) return false;
    const rest = String(args).slice(hash.length).trim();
    await msg.reply(require('./i18n').t('grp.hashInGroup', { hash, cmd: caller, rest }).trim());
    return true;
}

module.exports = { groupTarget, hashInGroup, isGroupCommand };

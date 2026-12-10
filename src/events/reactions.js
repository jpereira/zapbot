/*
 * Removed or changed reactions: 'message_reaction' event and the renderer also used by /show -r.
 */

const { client } = require('../client');
const { contactName, resolveLidToPhone } = require('../contacts');
const { resolveMessageMentions } = require('../mentions');
const { dbGet, dbReady, dbRun } = require('../db');
const { printError, printInfo } = require('../log');
const { inLanguage, languageOfChat, t } = require('../i18n');
const { ignoreNotice, registerNotice } = require('../mute');
const { getSetting } = require('../settings');
const { formatData, toMillis } = require('../util/format');
const { headerOrigin, isChannel } = require('../util/origin');

/*
 * Same idea as the edited ones: 'message_reaction' brings only the NEW reaction of
 * who reacted (empty = removed). The reactions table stores each person's current one
 * person in each message; when it disappears or changes, the previous one goes to the
 * reaction_changes and the notice goes to your private chat (setting
 * 'show.alert.reaction'); o /show -r reexibe sob demanda.
 * A reaction whose previous one the bot did not know (made before it ran) does not
 * generates nothing when removed: there is nothing to show.
 */
const SNIPPET = 300;

/*
 * The reacted message: { id, chatId, fromMe }. The key comes from WhatsApp Web
 * as an object (remote may come as a string or as a wid); without the fields, it goes out
 * of _serialized ("false_<chat>_<id>[_<participant>]").
 */
function messageKey(key) {
    if (!key) return null;
    const remote = key.remote?._serialized ?? key.remote;
    if (key.id && remote) return { id: key.id, chatId: remote, fromMe: Boolean(key.fromMe) };

    const parts = String(key._serialized ?? '').split('_');
    if (parts.length < 3) return null;
    return { id: parts[2], chatId: parts[1], fromMe: parts[0] === 'true' };
}

async function sendReactionUndone(destination, row, { count = null } = {}) {
    const removed = !row.new_reaction;
    const title = t(`reactions.${removed ? 'removed' : 'changed'}${count ? 'Count' : 'Detected'}`, { count });

    // Raw mentions (@265472113143884) become the name only on display; the original text stays in the database
    const body = await resolveMessageMentions(row.body, row.message_id);
    const message = row.body == null ? t('reactions.outOfCache')
        : `"${body.length > SNIPPET ? `${body.slice(0, SNIPPET)}…` : body || t('reactions.noText')}"`;

    const text = `${title}\n\n` +
        headerOrigin({
            chatId: row.chat_id, chatName: row.chat_name, isGroup: row.is_group,
            senderName: row.sender_name, senderNumber: row.sender_number
        }) +
        t('reactions.body', {
            reacted: formatData(row.reacted_at),
            whenLabel: t(removed ? 'reactions.removedAt' : 'reactions.changedAt'),
            when: formatData(row.changed_at),
            reaction: removed ? row.old_reaction : `${row.old_reaction} → ${row.new_reaction}`,
            inMessage: t(row.msg_from_me ? 'reactions.inYourMessage' : 'reactions.inMessage'),
            message
        });

    // Records where it came from (/mute replying to the notice)
    const sent = await client.sendMessage(destination, text, { linkPreview: false });
    await registerNotice(sent, { chatId: row.chat_id, sender: row.sender_number || row.sender_jid });
}

// Saves the undone reaction (with the name of who reacted and the message text) and notifies
async function registerReactionUndone({ key, sender, before, fresh, when }) {
    const phone = sender.endsWith('@lid') ? await resolveLidToPhone(sender) : sender;
    const number = phone?.endsWith('@c.us') ? phone.split('@')[0] : null;
    const contact = await client.getContactById(phone || sender).catch(() => null);
    const nameSender = contactName(contact) || (number ? `+${number}` : t('core.unknown'));

    const isGroup = key.chatId.endsWith('@g.us');
    const original = await dbGet('SELECT body, chat_name FROM messages WHERE id = ?', [key.id]);
    const chat = isGroup && !original?.chat_name ? await client.getChatById(key.chatId).catch(() => null) : null;

    const row = {
        message_id: key.id,
        chat_id: key.chatId,
        chat_name: original?.chat_name || chat?.name || (isGroup ? t('reactions.groupUnknown') : nameSender),
        is_group: isGroup ? 1 : 0,
        sender_name: nameSender,
        sender_number: number,
        sender_jid: sender,
        old_reaction: before.reaction,
        new_reaction: fresh,
        body: original?.body ?? null,
        msg_from_me: key.fromMe ? 1 : 0,
        reacted_at: before.reacted_at,
        changed_at: when
    };

    const res = await dbRun(
        `INSERT OR IGNORE INTO reaction_changes
            (message_id, chat_id, chat_name, is_group, sender_name, sender_number, sender_jid,
             old_reaction, new_reaction, body, msg_from_me, reacted_at, changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [row.message_id, row.chat_id, row.chat_name, row.is_group, row.sender_name, row.sender_number, row.sender_jid,
            row.old_reaction, row.new_reaction, row.body, row.msg_from_me, row.reacted_at, row.changed_at]
    );
    // The same change notified again: already saved and notified
    if (!res.changes) return;

    printInfo(`[Reaction] ${nameSender} ${fresh ? `changed ${before.reaction} to ${fresh}` : `removed ${before.reaction}`} in ${row.chat_name}`);

    // /mute: this chat's or this person's notice is muted (the reaction stays saved for /show -r)
    const senders = [sender, phone, number];
    if (getSetting('show.alert.reaction') && !(await ignoreNotice('reacao', { chatId: key.chatId, senders }))) {
        const me = client.info.wid._serialized;
        await inLanguage(languageOfChat(me), () => sendReactionUndone(me, row));
    }
}

client.on('message_reaction', async (reaction) => {
    try {
        const key = messageKey(reaction.msgId);
        const sender = reaction.senderId;
        if (!key || !sender) return;

        // In channels, the reactions are anonymous
        if (isChannel(key.chatId)) return;
        // Yours (the bot's account) are kept too, for the web History, but never become a notice nor a /show -r entry
        const own = Boolean(reaction.id?.fromMe) || sender === client.info.wid._serialized;

        await dbReady;

        const fresh = String(reaction.reaction ?? '');
        const when = Math.round(toMillis(reaction.timestamp)) || Date.now();
        const before = await dbGet('SELECT * FROM reactions WHERE message_id = ? AND sender_jid = ?', [key.id, sender]);

        if (fresh) {
            await dbRun(
                `INSERT OR REPLACE INTO reactions (message_id, sender_jid, chat_id, reaction, reacted_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [key.id, sender, key.chatId, fresh, before?.reaction === fresh ? before.reacted_at : when]
            );
        } else if (before) {
            await dbRun('DELETE FROM reactions WHERE message_id = ? AND sender_jid = ?', [key.id, sender]);
        }

        // New reaction (or the same one notified again, or yours): only stores
        if (own || !before || before.reaction === fresh) return;

        await registerReactionUndone({ key, sender, before, fresh, when });
    } catch (err) {
        printError('[Reaction] Error processing the reaction:', err.message);
    }
});

module.exports = {
    messageKey,
    sendReactionUndone
};

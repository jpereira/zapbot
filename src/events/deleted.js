/*
 * Deleted messages: 'message_revoke_everyone' event and the renderer also used by /show.
 */

const { MessageMedia, Location } = require('whatsapp-web.js');
const fs = require('fs-extra');

const { client } = require('../client');
const { authorMention, contactName, resolveLidToPhone, resolveChannelName } = require('../contacts');
const { resolveMessageMentions } = require('../mentions');
const { dbGet, dbReady, dbRun } = require('../db');
const { printDebug, printError } = require('../log');
const { inLanguage, languageOfChat, t } = require('../i18n');
const { ignoreNotice, registerNotice } = require('../mute');
const { getSetting } = require('../settings');
const { countStats, myIdStats } = require('../stats');
const { mediaIsPath } = require('../util/files');
const { formatData } = require('../util/format');
const { headerOrigin, isChannel } = require('../util/origin');

/*
 * Deleted message recovery
 *
 * The same renderer is used in two places:
 * - event 'message_revoke_everyone' → sends to yourself, right away;
 * - command /show                    → resends in the current chat, on demand.
 */

// Status (stories) arrive through the 'status@broadcast' chat
const isStatus = (row) => row.chat_id === 'status@broadcast';

/**
 * Finds the chat and sender names of a deleted message.
 * With the event objects (after/before) it gets more precise names;
 * without them (/show) uses what was stored in the database.
 */
async function resolveDeletedAuthor(row, { after, before, protocolKey } = {}) {
    if (isChannel(row.chat_id)) {
        const name = (await resolveChannelName(row.chat_id)) || row.chat_name ||
            `Canal ${row.chat_id.split('@')[0]}`;
        return { chatName: name, senderName: name, senderNumber: null };
    }
    let nameChat = row.chat_name || 'Conversa desconhecida';
    let nameSender = row.sender_name || t('core.unknown');
    let numberSender = row.sender_number || null;

    // Real name of the chat where the deletion happened
    if (after) {
        try {
            const chat = await after.getChat();
            if (chat?.name) nameChat = chat.name;
        } catch (chatError) {
            printError('[Revoke] Could not retrieve the chat:', chatError.message);
        }
    }

    // Sender from the original message, when available
    if (before) {
        try {
            const contact = await before.getContact();

            // The name from your address book comes first; the pushname (what the person chose) only if there is none
            nameSender = contactName(contact) || nameSender;

            const contactId = contact.id?._serialized || '';

            if (contactId.endsWith('@c.us')) {
                numberSender = contactId.split('@')[0];
            } else if (contact.number) {
                numberSender = contact.number;
            }
        } catch (contactError) {
            printError('[Revoke] Could not retrieve the original contact:', contactError.message);
        }
    }

    // Converts @lid to a real phone, if possible
    const senderId = before?.author || protocolKey?.participant;

    if (senderId?.endsWith('@lid')) {
        const phoneId = await resolveLidToPhone(senderId);

        if (phoneId) {
            numberSender = phoneId.replace('@c.us', '').replace(/\D/g, '');

            const contact = await client.getContactById(phoneId).catch(() => null);
            nameSender = contactName(contact) || nameSender;
        }
    }

    return { chatName: nameChat, senderName: nameSender, senderNumber: numberSender };
}

/**
 * Sends a deleted message (text, media, location or contact) to `destination`.
 *
 * @param {string} destination              chat that will receive
 * @param {object} row                  row of the messages table
 * @param {object} info                 { chatName, senderName, senderNumber }
 * @param {object} [options]
 * @param {string} [options.title]      first line of the alert
 * @param {string[]} [options.extras]    extra lines after "Enviada em"
 */
async function sendMessageDeleted(destination, row, info, { title = t('deleted.title'), extras = [] } = {}) {
    // Each notice message records where it came from (/mute replying to it)
    const sender = info.senderNumber || row.sender_number || row.sender_jid;
    const origin = { chatId: row.chat_id, sender };
    // In a group the author is in: "@Name" (the link), and the texts and captions mention them
    const mention = await authorMention(destination, { jid: row.sender_jid, phone: info.senderNumber, fromMe: row.from_me });
    const withMention = (content, opts) => (mention && (typeof content === 'string' || opts?.caption) ? { ...opts, mentions: [mention] } : opts);
    const send = async (to, content, opts) => registerNotice(await client.sendMessage(to, content, withMention(content, opts)), origin);

    let alertText = `${title}\n\n`;

    alertText += headerOrigin({
        chatId: row.chat_id, chatName: info.chatName, isGroup: row.is_group,
        senderName: info.senderName, senderNumber: info.senderNumber, mention
    }) +
        t('deleted.sentAt', { data: formatData(row.timestamp) });

    for (const line of extras) {
        alertText += `${line}\n`;
    }

    // Location
    if (row.type === 'location' && row.location_lat !== null && row.location_lng !== null) {
        const latitude = Number(row.location_lat);
        const longitude = Number(row.location_lng);

        alertText +=
            t('deleted.location', { url: `https://www.google.com/maps?q=${latitude},${longitude}` });

        await send(destination, alertText);
        const local = new Location(latitude, longitude, row.body || t('deleted.locationShared'));
        await send(destination, local);
        return;
    }

    // Contato / vCard
    if (['vcard', 'contact', 'multi_vcard'].includes(row.type)) {
        alertText +=
            t('deleted.contact');

        // The body comes from whoever sent it: it only goes raw if it really is a vCard (never a text like "/cache -a")
        if (!row.body || /^BEGIN:VCARD/i.test(row.body.trim())) {
            await send(destination, alertText);
            if (row.body) await send(destination, row.body, { parseVCards: true });
        } else {
            await send(destination, `${alertText}${t('deleted.content', { text: row.body })}`);
        }
        return;
    }

    // Physical file
    if (row.has_media && mediaIsPath(row.media_path) && fs.existsSync(row.media_path)) {
        const mediaAttachment = MessageMedia.fromFilePath(row.media_path);
        const mimetype = mediaAttachment.mimetype || '';
        const caption = await resolveMessageMentions(row.body, row.id) || t('deleted.noText');

        if (row.type === 'audio' || row.type === 'ptt' || mimetype.startsWith('audio/')) {
            alertText += t('deleted.audio');

            await send(destination, alertText);
            await send(destination, mediaAttachment, { sendAudioAsVoice: true });
            return;
        }

        if (row.type === 'video' || row.type === 'image' || mimetype.startsWith('image/') || mimetype.startsWith('video/')) {
            alertText +=
                t('deleted.media', { type: String(row.type).toUpperCase(), caption });

            await send(destination, mediaAttachment, { caption: alertText });
            return;
        }

        alertText +=
            t('deleted.document', { caption });

        await send(destination, mediaAttachment, { caption: alertText, sendMediaAsDocument: true });
        return;
    }

    // Media that existed but the file is no longer on disk
    if (row.has_media) {
        alertText += t('deleted.fileUnavailable', { type: String(row.type).toUpperCase() });
    }

    // Texto
    alertText += t('deleted.text', { text: await resolveMessageMentions(row.body, row.id) || t('deleted.noContent') });

    await send(destination, alertText, { linkPreview: true });
}

client.on('message_revoke_everyone', async (after, before) => {
    const protocolKey = after._data?.protocolMessageKey;
    const targetId = protocolKey?.id || before?.id?.id || after?.id?.id;

    if (!targetId) {
        printError('[Revoke] Could not identify the deleted message.');
        return;
    }

    let row;
    try {
        await dbReady;
        row = await dbGet('SELECT * FROM messages WHERE id = ?', [targetId]);
    } catch (err) {
        printError('[Revoke] Error querying the database:', err.message);
        return;
    }

    if (!row) {
        printError(`[Revoke] Deleted message ID ${targetId} not found in the database.`);
        return;
    }

    if (isStatus(row) && !getSetting('show.alert.status')) {
        printDebug(`[Revoke] Deleted status ID ${targetId} ignored (show.alert.status off).`);
        return;
    }

    try {
        const info = await resolveDeletedAuthor(row, { after, before, protocolKey });

        // Marks as deleted BEFORE sending: even if the send fails, /show finds it.
        // Also stores the names resolved now, which are more precise than those from receiving.
        await dbRun(
            `UPDATE messages
                SET revoked = 1,
                    revoked_at = ?,
                    chat_name = ?,
                    sender_name = ?,
                    sender_number = COALESCE(?, sender_number)
              WHERE id = ?`,
            [Date.now(), info.chatName, info.senderName, info.senderNumber, row.id]
        );

        // Deleted by you: counts for your number (in private, the stored sender is the other participant)
        const deMim = Boolean(after?.fromMe || before?.fromMe);

        await countStats({
            chatId: row.chat_id, chatName: info.chatName, isGroup: row.is_group,
            senderId: deMim ? myIdStats() : (row.sender_number || row.sender_jid),
            senderName: deMim ? (client.info?.pushname || t('core.you')) : info.senderName,
            fields: { deleted: 1 }
        });

        // show.alert.deleted off or /mute: no notice (the message stays stored for /show)
        // Deleted by you: in private the stored sender is the other one, so it includes your id (/mute on yourself)
        const senders = [row.sender_jid, row.sender_number, info.senderNumber, deMim ? client.info.wid._serialized : null];
        if (!isStatus(row) && !getSetting('show.alert.deleted')) return;
        if (await ignoreNotice(isStatus(row) ? 'status' : 'apagada', { chatId: row.chat_id, senders })) return;

        // your private chat: in your language
        const me = client.info.wid._serialized;
        await inLanguage(languageOfChat(me), () => sendMessageDeleted(me, row, info, {
            title: isStatus(row) ? t('deleted.titleStatus') : t('deleted.title')
        }));
    } catch (sendError) {
        printError('[Revoke] Error processing the deleted item:', sendError.message);
    }
});

module.exports = {
    sendMessageDeleted,
    isStatus,
    resolveDeletedAuthor
};

/*
 * The notice's origin: a channel is not a contact with a huge phone number.
 */
const { t } = require('../i18n');

const isChannel = (id) => typeof id === 'string' && id.endsWith('@newsletter');
const channelId = (...ids) => ids.find(isChannel) || null;

// mention: the author's id in the destination group (contacts.authorMention): "@Name" (the blue link), with no number
function headerOrigin({ chatId, chatName, isGroup, senderName, senderNumber, mention = null }) {
    if (isChannel(chatId)) return t('origin.channel', { name: chatName });
    const group = isGroup ? t('origin.group', { name: chatName }) : '';
    if (mention) return group + t('origin.name', { name: `@${mention.split('@')[0]}` });
    return group +
        t('origin.name', { name: senderName }) +
        t('origin.number', { number: senderNumber ? `+${senderNumber}` : t('origin.unavailable') });
}

module.exports = { headerOrigin, isChannel, channelId };

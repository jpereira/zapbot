/*
 * The notice's origin: a channel is not a contact with a huge phone number.
 */
const { t } = require('../i18n');

const isChannelAlt = (id) => typeof id === 'string' && id.endsWith('@newsletter');
const channelId = (...ids) => ids.find(isChannelAlt) || null;

// mention: the author's id in the destination group (contacts.authorMention): "@Name" (the blue link), with no number
function headerOrigin({ chatId, chatName, isGroup, senderName, senderNumber, mention = null }) {
    if (isChannelAlt(chatId)) return t('origem.canal', { name: chatName });
    const group = isGroup ? t('origem.grupo', { name: chatName }) : '';
    if (mention) return group + t('origem.nome', { name: `@${mention.split('@')[0]}` });
    return group +
        t('origem.nome', { name: senderName }) +
        t('origem.numero', { number: senderNumber ? `+${senderNumber}` : t('origem.indisponivel') });
}

module.exports = { headerOrigin, isChannelAlt, channelId };

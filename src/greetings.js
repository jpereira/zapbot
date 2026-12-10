/*
 * /welcome and /goodbye: the message the bot sends when someone joins a group (group_join, in the group) or leaves it
 * (group_leave, in the private chat of whoever left: the group no longer has them). Each group has its own, in the `group_greetings` table; without its own text, the default applies
 * of the language. {name} is the person (on join, a mention) and {group}, the group name.
 */

const { client } = require('./client');
const { scheduleName, contactName, resolveGroupName } = require('./contacts');
const { dbGet, dbReady, dbRun } = require('./db');
const { inLanguage, languageOfChat, t } = require('./i18n');
const { printError, printInfo } = require('./log');

const TYPES = {
    welcome: { event: 'group_join', fallback: 'greetings.welcomeDefault' },
    goodbye: { event: 'group_leave', fallback: 'greetings.goodbyeDefault' }
};

const MAX_CHARACTERS = 1000;

// { text: string|null } (null: the language default) or null (off in this group)
async function readGreeting(chatId, type) {
    await dbReady;
    const line = await dbGet('SELECT text FROM group_greetings WHERE chat_id = ? AND kind = ?', [chatId, type]);
    return line ? { text: line.text } : null;
}

async function recordGreeting(chatId, type, text) {
    await dbReady;
    await dbRun(
        `INSERT INTO group_greetings (chat_id, kind, text) VALUES (?, ?, ?)
         ON CONFLICT(chat_id, kind) DO UPDATE SET text = excluded.text`,
        [chatId, type, text]
    );
}

async function deleteGreeting(chatId, type) {
    await dbReady;
    await dbRun('DELETE FROM group_greetings WHERE chat_id = ? AND kind = ?', [chatId, type]);
}

// The final text: {name} and {group} replaced (the language default, with no text of its own)
function assembleText(type, greeting, { name, group }) {
    const model = greeting.text ?? t(TYPES[type].fallback);
    return model.replace(/\{name\}/g, name).replace(/\{group\}/g, group);
}

// Who joined/left: the mention (@number) on joining and the address book name on leaving
async function memberName(id, mention) {
    if (mention) return `@${id.split('@')[0]}`;
    const contact = await client.getContactById(id).catch(() => null);
    return (contact && (scheduleName(contact) || contactName(contact))) || `+${id.split('@')[0]}`;
}

/**
 * Sends the group greeting to each person in the event (if the group has one turned on): the welcome in the group,
 * the goodbye in the private chat of each one who left.
 * @param {'welcome'|'goodbye'} type
 * @param {{ chatId: string, recipientIds?: string[] }} notificacao  the whatsapp-web.js GroupNotification
 */
async function greet(type, notification) {
    try {
        const chatId = notification.chatId;
        const greeting = await readGreeting(chatId, type);
        if (!greeting) return;

        const souEu = client.info?.wid?._serialized;
        const people = (notification.recipientIds ?? []).filter(id => id !== souEu);
        if (!people.length) return;

        const group = (await resolveGroupName(chatId).catch(() => null)) ?? chatId.split('@')[0];
        for (const id of people) {
            // for the one who came or left: in their language (by the phone; a @lid, the setting's)
            const name = await memberName(id, type === 'welcome');
            const text = inLanguage(languageOfChat(id), () => assembleText(type, greeting, { name, group }));
            try {
                if (type === 'welcome') await client.sendMessage(chatId, text, { mentions: [id] });
                else await client.sendMessage(id, text);
                printInfo(`/${type}: ${id} in ${group}`);
            } catch (err) {
                printError(`/${type}: ${id} in ${group}:`, err.message);
            }
        }
    } catch (err) {
        printError(`/${type}: failed:`, err.message);
    }
}

for (const [type, { event }] of Object.entries(TYPES)) {
    client.on(event, (notification) => greet(type, notification));
}

module.exports = {
    MAX_CHARACTERS,
    TYPES,
    deleteGreeting,
    recordGreeting,
    readGreeting,
    assembleText,
    greet
};

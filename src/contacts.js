/*
 * Contacts and chats: numbers, @lid -> phone, group and mention names.
 */

const { client } = require('./client');
const { printDebug, printError } = require('./log');
const { isDebugMode } = require('./settings');
const { isChannel } = require('./util/origin');

/*
 * A contact's name, always the SAME criterion: the one saved in YOUR address book (name; shortName is the
 * nickname) comes before the pushname (the name the person chose in their profile), which only
 * comes in when it is not in the address book. verifiedName is the business accounts'.
 */
const scheduleName = (c) => c?.name || c?.shortName || null;
const contactName = (c) => scheduleName(c) || c?.pushname || c?.verifiedName || null;

function normalizerPhoneNumber(phoneNumber) {
    return String(phoneNumber ?? '').replace(/\D/g, '');
}

function isPhoneNumber(value) {
    const digits = normalizerPhoneNumber(value);
    return digits.length >= 10 && digits.length <= 13;
}

function normalizeWid(wid) {
    if (!wid) return null;
    return `${wid.split('@')[0].split(':')[0]}@c.us`;
}

/**
 * Removes the device identifier (:1, :93 etc.)
 * without changing the original server: @lid stays @lid.
 */
function removeDeviceSuffix(jid) {
    if (!jid || typeof jid !== 'string') return null;

    const atIndex = jid.indexOf('@');
    if (atIndex === -1) return jid;

    const userPart = jid.substring(0, atIndex).split(':')[0];
    const serverPart = jid.substring(atIndex + 1);

    return `${userPart}@${serverPart}`;
}

const lidPhoneCache = new Map();

/**
 * Converts a @lid identifier to the real @c.us phone.
 */
async function resolveLidToPhone(lidJid) {
    const normalizedLid = removeDeviceSuffix(lidJid);

    if (!normalizedLid?.endsWith('@lid')) return normalizedLid;
    if (lidPhoneCache.has(normalizedLid)) return lidPhoneCache.get(normalizedLid);

    try {
        const result = await client.getContactLidAndPhone([normalizedLid]);

        const mapping = Array.isArray(result)
            ? result.find(item => removeDeviceSuffix(item?.lid) === normalizedLid)
            : null;

        let phoneJid = mapping?.pn || null;

        if (phoneJid && !phoneJid.includes('@')) {
            phoneJid = `${phoneJid}@c.us`;
        }

        phoneJid = removeDeviceSuffix(phoneJid);

        if (phoneJid?.endsWith('@c.us')) {
            lidPhoneCache.set(normalizedLid, phoneJid);
            return phoneJid;
        }

        return null;
    } catch (error) {
        printError('[LID] Failed to convert LID to phone:', normalizedLid, error?.message || String(error));
        return null;
    }
}

/*
 * Real name of a group (chatId @g.us -> group subject).
 * msg._data.chat is not always filled in (or comes with another chat's data),
 * so we look the chat up by id. Short cache: the group subject may change.
 */
const GROUP_NAME_TTL_MS = 10 * 60 * 1000;
const groupNameCache = new Map();
// A lookup in WhatsApp that a message waits for: past this, the message goes on without the name
const LOOKUP_MS = 5000;
const within = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms, null).unref?.())]);

async function resolveGroupName(chatId, { maxAge = GROUP_NAME_TTL_MS } = {}) {
    if (!chatId?.endsWith('@g.us')) return null;

    const cache = groupNameCache.get(chatId);
    if (cache && Date.now() - cache.at < maxAge) return cache.name;

    // First the subject in WhatsApp Web's memory (one evaluate, at once). getChatById only when it is not there: for a
    // group it asks the servers for the metadata (seconds, or it hangs), and this runs before every message's command.
    const stored = await groupInStoreName(chatId);
    const inStore = typeof stored === 'string' && stored.trim() ? stored : null;
    const chat = inStore ? null : await within(client.getChatById(chatId), LOOKUP_MS).catch((err) => {
        if (isDebugMode()) printDebug(`[GROUP] getChatById failed for ${chatId}: ${err?.message || err}`);
        return null;
    });
    const name = inStore || chat?.groupMetadata?.subject || chat?.name || null;

    if (name) groupNameCache.set(chatId, { name, at: Date.now() });
    return name;
}

/*
 * Name of a private conversation: the OTHER participant's contact (the saved name
 * in your address book, otherwise the profile one). The message's notifyName does not work: it is the
 * whoever sent, and in your messages it would be yours. For a @lid, first tries
 * the contact by real phone. Same short cache as the groups.
 */
const privateNameCache = new Map();

async function resolvePrivateName(chatId) {
    if (!chatId || chatId.endsWith('@g.us') || chatId.endsWith('@broadcast') || isChannel(chatId)) {
        return null;
    }

    const cache = privateNameCache.get(chatId);
    if (cache && Date.now() - cache.at < GROUP_NAME_TTL_MS) return cache.name;

    const phone = chatId.endsWith('@lid') ? await resolveLidToPhone(chatId) : null;
    // First the address book name in any of the ids (phone and @lid); the profile one only if missing
    const contacts = [];
    for (const id of [phone, chatId].filter(Boolean)) {
        contacts.push(await client.getContactById(id).catch(() => null));
    }
    const name = contacts.map(scheduleName).find(Boolean) || contacts.map(contactName).find(Boolean) || null;

    // a contact with no name is kept too: otherwise each of their messages asks WhatsApp again
    privateNameCache.set(chatId, { name, at: Date.now() });
    return name;
}

async function resolveChannelName(chatId) {
    if (!isChannel(chatId)) return null;
    const channel = await within(client.getChatById(chatId), LOOKUP_MS).catch(() => null);
    return channel?.name || null;
}

async function groupInStoreName(chatId) {
    if (typeof client.pupPage?.evaluate !== 'function') return null;

    return client.pupPage.evaluate((id) => {
        const { Chat, GroupMetadata } = window.require('WAWebCollections');
        const wid = window.require('WAWebWidFactory').createWid(id);
        const chat = Chat.get(wid);

        return GroupMetadata?.get(wid)?.subject || chat?.name || chat?.formattedTitle || null;
    }, chatId).catch((err) => {
        if (isDebugMode()) printDebug(`[GROUP] Store without the group ${chatId}: ${err?.message || err}`);
        return null;
    });
}

/*
 * Swaps the text's raw mentions (@100000000000001, which may be a LID or a phone)
 * by the contact name: "@100000000000001" -> "@Fulano".
 * mentionedIds (of the message) helps tell whether the number is @lid or @c.us;
 * without it (e.g.: the /watch occurrences, which do not store the ids) we try both.
 */
const mentionNameCache = new Map();

async function mentionName(user, mentionedIds = []) {
    if (mentionNameCache.has(user)) return mentionNameCache.get(user);

    const candidates = mentionedIds
        .map(m => removeDeviceSuffix(typeof m === 'string' ? m : m?._serialized))
        .filter(jid => jid?.split('@')[0] === user);

    if (!candidates.length) candidates.push(`${user}@lid`, `${user}@c.us`);

    let name = null;

    for (const jid of candidates) {
        // For a @lid, the contact by real phone usually has the name saved in the address book
        const phoneJid = jid.endsWith('@lid') ? await resolveLidToPhone(jid) : null;

        const contacts = [];
        for (const id of [phoneJid, jid].filter(Boolean)) {
            contacts.push(await client.getContactById(id).catch(() => null));
        }
        name = contacts.map(scheduleName).find(Boolean) || contacts.map(contactName).find(Boolean) || null;

        if (!name && phoneJid) name = `+${phoneJid.split('@')[0]}`;
        if (name) break;
    }

    if (name) mentionNameCache.set(user, name);
    return name;
}

async function resolveMentions(text, mentionedIds = []) {
    text = String(text ?? '');
    const users = [...new Set([...text.matchAll(/@(\d{6,})/g)].map(m => m[1]))];

    for (const user of users) {
        const name = await mentionName(user, mentionedIds);
        if (name) text = text.replaceAll(`@${user}`, `@${name}`);
    }

    return text;
}

/**
 * The @mentions of a text as names, for whoever reads it (ChatGPT, the voice, a translation): "@123456789012345"
 * (a WhatsApp id, a @lid too) becomes the name in your address book or, without it, the profile one (pushname);
 * with neither, it goes away. Never the id: "explique para @Fulano" → "explique para Fulano".
 */
async function mentionsAsNames(body, mentionedIds = []) {
    let text = String(body ?? '');
    const users = [...new Set([...text.matchAll(/@(\d{6,})/g)].map(m => m[1]))];
    for (const user of users) {
        const name = await mentionName(user, mentionedIds).catch(() => null);
        text = text.replaceAll(`@${user}`, name ?? '');
    }
    return users.length ? text.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.!?;:])/g, '$1').trim() : text;
}

/**
 * For a command that reads a text (mentionsAsNames in its definition: /gpt, /tldr, /translate, /tts; /draw has its
 * own, its -p takes the photos of the people mentioned): the
 * typed text and the replied message's, with the @mentions as names. The others get them as they came.
 * @returns {Promise<{ args: string, quotedMsg: object|null }>}
 */
async function namesForCommand(command, { msg, args, quotedMsg }) {
    if (!command?.mentionsAsNames) return { args, quotedMsg };
    const named = await mentionsAsNames(args, msg?.mentionedIds ?? []);
    let quoted = quotedMsg;
    if (quotedMsg?.body && /@\d{6,}/.test(quotedMsg.body)) {
        const body = await mentionsAsNames(quotedMsg.body, quotedMsg.mentionedIds ?? []);
        quoted = Object.create(quotedMsg, { body: { value: body, enumerable: true } });
    }
    return { args: named, quotedMsg: quoted };
}

// In private conversations the same chat may appear as @lid or @c.us
async function chatCurrentIds(chatId) {
    const ids = [chatId];

    if (chatId.endsWith('@lid')) {
        const phone = await resolveLidToPhone(chatId);
        if (phone) ids.push(phone);
    }

    return ids;
}

/**
 * The id a group knows a person by (a @lid too) when they are in it, to mention them (the blue @ link), or null.
 * @param chatOrId  the group (or its id); ids: the person's ids; phone: their number (digits), matched through the @lid
 */
async function memberIdIn(chatOrId, ids = [], phone = null) {
    const chat = typeof chatOrId === 'string' ? await client.getChatById(chatOrId).catch(() => null) : chatOrId;
    if (!chat?.isGroup) return null;
    for (const p of chat.participants ?? []) {
        const id = p.id._serialized;
        if (ids.includes(id) || (phone && (await resolveLidToPhone(id).catch(() => id)) === `${phone}@c.us`)) return id;
    }
    return null;
}

/**
 * The author of a message shown again (/show, the alerts) in a group they are in: their id, to show "@Name" with no
 * number. Null (name and number, as always) outside a group, for you (from_me), when not a member, or with -mask.
 */
async function authorMention(destination, { jid, phone, fromMe }) {
    if (!String(destination).endsWith('@g.us') || fromMe || (phone && phone === client.info?.wid?.user)) return null;
    if (require('./debugContext').contextDebug().maskPhones) return null;
    return memberIdIn(destination, [jid].filter(Boolean), phone);
}

module.exports = {
    authorMention,
    memberIdIn,
    mentionsAsNames,
    namesForCommand,
    chatCurrentIds,
    isPhoneNumber,
    mentionName,
    scheduleName,
    contactName,
    normalizeWid,
    normalizerPhoneNumber,
    removeDeviceSuffix,
    resolveLidToPhone,
    resolveMentions,
    resolveChannelName,
    resolveGroupName,
    resolvePrivateName
};

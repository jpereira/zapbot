/*
 * Comando /profile.
 */

const axios = require('axios');
const { MessageMedia } = require('whatsapp-web.js');

const { readPerson, textPeople, withoutDelimiters } = require('./block');
const { isPhoto } = require('./openaiCommon');
const { client } = require('../client');
const { scheduleName, contactName, memberIdIn, resolveLidToPhone, resolveGroupName } = require('../contacts');
const { t } = require('../i18n');
const { printError } = require('../log');

/*
 * /profile: a contact's profile photo, with the name from your address book and the phone.
 * /profile                → in private, the person's (yours, in your own private chat);
 * in the group, the group photo
 * /profile <person>...    → /Name/, @mention or +number (several that match: you choose from the list)
 * /profile, replying   → who wrote the replied message
 * Without a photo, or with the photo hidden by the contact's privacy, only the text goes out.
 *
 * /profile -set|-s        → changes the photo to the replied image (or sent with the command in the caption):
 * the group's, in the group; your account's, in the other chats
 *
 * /profile -about|-a [person...]  → the person's message (about), as text; with nobody, same as /profile
 * (in a group, the group description)
 * /profile -set <text>           → changes YOUR message (without an image): up to 139 characters, without
 * line break nor control characters
 */
const ABOUT_MAX = 139;
// Control characters (including the line break), invisibles that hide text and those that reverse direction (the
// 200D, which joins emojis, and FE0F, which paints them, stay)
const ABOUT_PROHIBITED = /[\p{Cc}\p{Cs}\p{Co}\p{Cn}\u2028\u2029\u200B\u200C\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u;
const TIMEOUT_MS = 15000;
const MAX_BYTES = 10 * 1024 * 1024;

/*
 * The person of an id (phone or @lid): the phone (null: WhatsApp did not report it) and the name, the
 * your address book first and, for whoever is not in it, the profile one.
 */
async function profileData(id) {
    const jid = id.endsWith('@lid') ? await resolveLidToPhone(id) : id;
    const phone = jid?.endsWith('@c.us') ? jid.split('@')[0] : null;

    const contacts = [];
    for (const target of new Set([jid, id].filter(Boolean))) {
        contacts.push(await client.getContactById(target).catch(() => null));
    }
    const name = contacts.map(scheduleName).find(Boolean) || contacts.map(contactName).find(Boolean) || null;
    const pushname = contacts.map(c => c?.pushname).find(Boolean) || null;

    return { phone, name, pushname, ids: [...new Set([jid, id].filter(Boolean))] };
}

// The photo as media, or null (no photo, private photo or the download failed)
async function profilePhoto(ids) {
    for (const id of ids) {
        const url = await client.getProfilePicUrl(id).catch(() => null);
        if (!url) continue;

        try {
            const { data, headers } = await axios.get(url, {
                responseType: 'arraybuffer', timeout: TIMEOUT_MS, maxContentLength: MAX_BYTES
            });
            const mime = String(headers?.['content-type'] ?? 'image/jpeg').split(';')[0];
            return new MessageMedia(mime, Buffer.from(data).toString('base64'), 'perfil.jpg');
        } catch (err) {
            printError('/profile: could not download the photo:', err.message);
        }
    }
    return null;
}

/**
 * The person, like the captions of /draw:
 *   private chat                          → "Name <+phone>"
 *   group, the person is in it            → "@<id>": a WhatsApp mention, the blue link (WhatsApp shows the name), by
 *                                           the id the group knows them by (it may be a @lid)
 *   group, not in it, with a profile name → "@Pushname", as text
 *   group, nothing of that                → "Name <+phone>"
 */
async function mentionOf(msg, person, { phone, name, pushname, ids }) {
    const asText = { label: (name ?? person.name ?? (phone ? `+${phone}` : person.id.split('@')[0])) + (phone ? ` <+${phone}>` : ''), mentions: undefined };
    // In a private chat, the name. With -mask (it hides the phones as it sends) too: a "@5521..." would lose its digits
    const chat = await msg.getChat().catch(() => null);
    if (!chat?.isGroup || require('../debugContext').contextDebug().maskPhones) return asText;
    const jid = await memberIdIn(chat, ids, phone);
    if (jid) return { label: `@${jid.split('@')[0]}`, mentions: [jid] };
    return pushname ? { label: `@${pushname}`, mentions: undefined } : asText;
}

async function showProfile(msg, person) {
    const data = await profileData(person.id);
    const { label, mentions } = await mentionOf(msg, person, data);
    const contact = t('profile.contact', { label });

    const photo = await profilePhoto(data.ids);
    if (photo) {
        await msg.reply(photo, undefined, { caption: contact, mentions });
        return;
    }
    await msg.reply(`${contact}\n${t('profile.noPhoto')}`, undefined, mentions ? { mentions } : undefined);
}

// Someone's message (about), or null (no message, or hidden by privacy)
async function profileMessage(ids) {
    for (const id of ids) {
        const contact = await client.getContactById(id).catch(() => null);
        const message = await contact?.getAbout?.().catch(() => null);
        if (message) return message;
    }
    return null;
}

async function showMessage(msg, person) {
    const data = await profileData(person.id);
    const { label: who, mentions } = await mentionOf(msg, person, data);

    const message = await profileMessage(data.ids);
    await msg.reply(message ? t('profile.about', { label: who, text: message }) : t('profile.noAbout', { label: who }), undefined, mentions ? { mentions } : undefined);
}

// -about in a group, with nobody: the group description
async function groupShowDescription(msg, chatId) {
    const name = await resolveGroupName(chatId).catch(() => null) ?? chatId.split('@')[0];
    const group = await msg.getChat().catch(() => null);
    const description = String(group?.description ?? '').trim();
    await msg.reply(description
        ? t('profile.groupAbout', { name, text: description })
        : t('profile.noGroupAbout', { name }));
}

// -set <text>: your message
async function defineMessage(msg, text) {
    const size = [...text].length;
    if (size > ABOUT_MAX) {
        await msg.reply(t('profile.aboutTooLong', { max: ABOUT_MAX, n: size }));
        return;
    }
    if (ABOUT_PROHIBITED.test(text)) {
        await msg.reply(t('profile.aboutBadChars'));
        return;
    }

    try {
        await client.setStatus(text);
        await msg.reply(t('profile.aboutSet', { text }));
    } catch (err) {
        printError('/profile -set (about):', err.message);
        await msg.reply(t('profile.setFailed', { error: err.message }));
    }
}

// The group photo, with the caption Grupo: name
async function showGroup(msg, chatId) {
    const name = await resolveGroupName(chatId).catch(() => null);
    const group = t('profile.group', { name: name ?? chatId.split('@')[0] });

    const photo = await profilePhoto([chatId]);
    if (photo) {
        await msg.reply(photo, undefined, { caption: group });
        return;
    }
    await msg.reply(`${group}\n${t('profile.noGroupPhoto')}`);
}

// -set: the group photo (if WhatsApp lets you touch it) or your account's
async function swapPhoto(msg, quotedMsg, isGroup, url = null) {
    let media;
    if (url) {
        // a link to a jpg/png/webp (the same download of /g.photo: never an internal address, up to 5 MB)
        const image = await require('./group').photoFromUrl(url);
        if (image.error) {
            await msg.reply(image.error);
            return;
        }
        media = new MessageMedia(image.mimetype, image.data);
    } else {
        const origin = [quotedMsg, msg].find(isPhoto);
        if (!origin) {
            await msg.reply(t('profile.setUsage'));
            return;
        }
        media = await origin.downloadMedia().catch(() => null);
        if (!media?.data) {
            await msg.reply(t('profile.setDownload'));
            return;
        }
    }

    try {
        if (isGroup) {
            const group = await msg.getChat();
            await msg.reply(await group.setPicture(media) ? t('profile.setGroupOk') : t('profile.setGroupDenied'));
        } else {
            await msg.reply(await client.setProfilePicture(media) ? t('profile.setOwnOk') : t('profile.setFailed', { error: '-' }));
        }
    } catch (err) {
        printError('/profile -set:', err.message);
        await msg.reply(t('profile.setFailed', { error: err.message }));
    }
}

async function cmdProfile({ msg, opts, quotedMsg, chatId, isGroup }) {
    const text = opts.argv.join(' ').trim();

    if (opts.given.has('set')) {
        // A link: the photo from it; other text and no image: the About; otherwise, the photo
        if (/^https?:\/\/\S+$/i.test(text)) await swapPhoto(msg, quotedMsg, isGroup, text);
        else if (text && ![quotedMsg, msg].some(isPhoto)) await defineMessage(msg, text);
        else await swapPhoto(msg, quotedMsg, isGroup);
        return;
    }

    const message = opts.given.has('about');
    const show = message ? showMessage : showProfile;

    // Nobody: the replied message (whoever wrote it), the group or the private chat person (you, in yours)
    if (!text) {
        if (!quotedMsg && isGroup) {
            await (message ? groupShowDescription(msg, chatId) : showGroup(msg, chatId));
            return;
        }
        const person = quotedMsg
            ? await readPerson(msg, '', quotedMsg, '/profile')
            : { id: chatId };
        if (person) await show(msg, person);
        return;
    }

    const seen = new Set();
    for (const item of textPeople(text)) {
        const person = await readPerson(msg, withoutDelimiters(item), null, '/profile');
        if (!person || seen.has(person.id)) continue;
        seen.add(person.id);
        await show(msg, person);
    }
}

module.exports = { cmdProfile, profileData, profilePhoto };

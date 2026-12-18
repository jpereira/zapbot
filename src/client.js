/*
 * The whatsapp-web.js client and the mark of the messages sent by the bot itself.
 */

const { Client, LocalAuth } = require('whatsapp-web.js');

const { BIN_CHROMIUM } = require('./constants');
const { printError, printInfo, printSuccess } = require('./log');
const { logIsCopy } = require('./debugCopy');
const { contextDebug } = require('./debugContext');
const { maskPhones } = require('./util/phone');
const { phoneBotJid } = require('./botPhone');
const { register: registerReply } = require('./usageCollector');

const client = new Client({
    authStrategy: new LocalAuth(),

    webVersion: '2.3000.1023151854-alpha',

    /*
     * Without a remote cache: a third-party repo's HTML (main branch) would run on the
     * origin web.whatsapp.com, with access to the session. WhatsApp Web is loaded
     * straight from the official site.
     */
    webVersionCache: { type: 'none' },

    puppeteer: {
        headless: true,
        // On Windows, remove executablePath and args.
        executablePath: BIN_CHROMIUM,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu'
        ]
    }
});

printSuccess('Client created');

/*
 * Message to your own number (PHONE_NUMBER): bot notices. Before WhatsApp is ready (the bot starting, the session
 * being restored, a QR waiting) there is nobody to send it through: it waits and goes when it connects (the 'ready'
 * of connection.js), the oldest first; one waiting for more than 30 min is dropped (it would come late and stale).
 */
const SELF_WAIT_MS = 30 * 60 * 1000;
const SELF_MAX = 20;
const waitingToSelf = [];
function messageToSelf(message) {
    if (!require('./state').state.ready) {
        if (waitingToSelf.length < SELF_MAX) waitingToSelf.push({ message, at: Date.now() });
        printInfo('messageToSelf: WhatsApp is not ready yet, the notice goes when it connects');
        return Promise.resolve(null);
    }
    return sendToSelf(message, 0);
}

// Right after 'ready' the WhatsApp page may not send yet (the error comes as a minified "t"): two more tries
const SELF_RETRIES_MS = [3000, 10000];
function sendToSelf(message, attempt) {
    return client.sendMessage(phoneBotJid(), message).catch(async (err) => {
        if (attempt >= SELF_RETRIES_MS.length || !require('./state').state.ready) {
            printError(`messageToSelf failed (${attempt + 1} attempts):`, err.message);
            return null;
        }
        await new Promise(resolve => setTimeout(resolve, SELF_RETRIES_MS[attempt]));
        return sendToSelf(message, attempt + 1);
    });
}

/*
 * The bot's notices that also go to every admin (bot.admins), in their private chat and in their language (by the
 * country code of the phone): only the categories in bot.admins.notify (startup, denied, models, crash, login, web), less
 * what each admin turned off for themselves (/bot -notify, bot.admins.mute).
 * What is about the owner's own life (away, /monitor, reminders, prices, wallets) never comes here. A number without
 * WhatsApp or a send that fails only goes to the log; the others still get it.
 * @param {string} category  one of ADMIN_NOTICES (src/settings.js)
 * @param {string|function(string): string} write  a function writes it in each admin's language (t inside it; gets
 *   the admin's phone)
 * @param {{ skip?: string[] }} [options]  skip: phones (digits) that do not get it (the subject of the notice)
 */
async function messageToAdmins(category, write, { skip = [] } = {}) {
    const { adminNotices, getSetting } = require('./settings');
    if (!getSetting('bot.admins.notify').includes(category)) return;
    if (!require('./state').state.ready) return;
    const { inLanguage, languageOfChat } = require('./i18n');
    const render = typeof write === 'function' ? write : () => write;
    const own = phoneBotJid().split('@')[0];
    // each admin may have turned some off (/bot -notify)
    for (const phone of getSetting('bot.admins').filter(p => p !== own && !skip.includes(p) && adminNotices(p).includes(category))) {
        const wid = await client.getNumberId(phone).catch(() => null);
        if (!wid) {
            printError(`messageToAdmins: ${maskPhones(phone)} is not on WhatsApp`);
            continue;
        }
        const text = inLanguage(languageOfChat(wid._serialized), () => render(phone));
        await client.sendMessage(wid._serialized, text)
            .catch(err => printError(`messageToAdmins: ${maskPhones(phone)} failed:`, err.message));
    }
}

async function sendWaitingToSelf() {
    for (const { message, at } of waitingToSelf.splice(0)) {
        if (Date.now() - at <= SELF_WAIT_MS) await messageToSelf(message);
    }
}

/*
 * Messages sent by the bot itself also fire 'message_create' with
 * fromMe=true. Without this mark, a reply starting with "/" (e.g.: the
 * /noffa echoing "/cache -a") would run as an owner command.
 *
 * msg.reply() also goes through client.sendMessage(). The text is registered
 * BEFORE the send because the event may arrive before sendMessage resolves.
 */
const SENT_TTL_MS = 60 * 1000;
const botSentTexts = new Map(); // text -> [expires at, ...]

function sendingText(content, options = {}) {
    if (typeof content === 'string') return content;
    return options.caption ?? content?.description ?? null;
}

/*
 * Everything the bot sends, by chat and text, for a short time: its replies come back as 'message_create' from you, and
 * whoever waits for something typed by you (the /notes -lock password) must not take the bot's own question for the answer.
 */
const sentTexts = new Map(); // "chat|text" -> [expires at, ...]

function markText(chatId, content) {
    const text = String(content ?? '').trim();
    if (!text) return;
    const now = Date.now();
    if (sentTexts.size > 500) for (const [k, v] of sentTexts) if (v.every(t => t <= now)) sentTexts.delete(k);
    const key = `${chatId}|${text}`;
    sentTexts.set(key, [...(sentTexts.get(key) ?? []).filter(t => t > now), now + SENT_TTL_MS]);
}

// true (and consumes the mark) if the bot sent this text in this chat
function wasBotText(chatId, content) {
    const key = `${chatId}|${String(content ?? '').trim()}`;
    const valid = (sentTexts.get(key) ?? []).filter(t => t > Date.now());
    if (!valid.length) {
        sentTexts.delete(key);
        return false;
    }
    valid.shift();
    if (valid.length) sentTexts.set(key, valid);
    else sentTexts.delete(key);
    return true;
}

function markSentByBot(text) {
    text = String(text ?? '').trim();
    if (!text.startsWith('/')) return; // only what could become a command

    const now = Date.now();
    const valid = (botSentTexts.get(text) ?? []).filter(t => t > now);
    botSentTexts.set(text, [...valid, now + SENT_TTL_MS]);
}

// Consumes the mark: true if this message was sent by the bot
function wasSentByBot(text) {
    text = String(text ?? '').trim();

    const now = Date.now();
    const valid = (botSentTexts.get(text) ?? []).filter(t => t > now);
    if (!valid.length) {
        botSentTexts.delete(text);
        return false;
    }

    valid.shift();
    if (valid.length) botSentTexts.set(text, valid);
    else botSentTexts.delete(text);
    return true;
}

/*
 * /stats: the bot replies leave through your account and come back on 'message_create'
 * as yours. Each send leaves a mark in the chat; your next message there
 * consumes the mark and is not counted.
 */
const botPerChatSendings = new Map(); // chatId -> [expires at, ...]

function botMarkSending(chatId) {
    const now = Date.now();
    const valid = (botPerChatSendings.get(chatId) ?? []).filter(t => t > now);
    botPerChatSendings.set(chatId, [...valid, now + SENT_TTL_MS]);
}

function botConsumeSending(chatId) {
    const now = Date.now();
    const valid = (botPerChatSendings.get(chatId) ?? []).filter(t => t > now);
    const found = valid.length > 0;

    valid.shift();
    if (valid.length) botPerChatSendings.set(chatId, valid);
    else botPerChatSendings.delete(chatId);
    return found;
}

/*
 * The ids of the last messages the bot sent (replies, notices, status): /forward -N skips these
 * when counting the messages "above". Memory only; after a restart, what was left behind counts.
 */
const MAX_IDS_DO_BOT = 500;
const idsSentByBot = new Set();

function botRegisterSending(sent) {
    const id = sent?.id?._serialized;
    if (!id) return;
    idsSentByBot.add(id);
    if (idsSentByBot.size > MAX_IDS_DO_BOT) idsSentByBot.delete(idsSentByBot.values().next().value);
}

// true: this message was sent by the bot (reply, notice, status...)
const sentByBot = (m) => idsSentByBot.has(m?.id?._serialized);

/*
 * What the bot sends with a decrypted note (/notes of a protected tag) must not stay anywhere: the 'message_create' of
 * that message does not save it (neither the text, nor the media it would download), and if it was saved before we knew
 * its id, it is deleted when the send resolves. Marked by chat and text (the event may come before the id) and by id.
 */
const noStoreTexts = new Map(); // "chat|text" -> [expires at, ...]
const noStoreIds = new Set();

function markNoStore(chatId, content, options = {}) {
    const key = `${chatId}|${String(sendingText(content, options) ?? '').trim() || `file:${content?.filename ?? ''}`}`;
    const now = Date.now();
    if (noStoreTexts.size > 200) for (const [k, v] of noStoreTexts) if (v.every(t => t <= now)) noStoreTexts.delete(k);
    noStoreTexts.set(key, [...(noStoreTexts.get(key) ?? []).filter(t => t > now), now + SENT_TTL_MS]);
}

/** true if the message that came back on 'message_create' is one the bot sent with a decrypted note (it must not be saved) */
function isNoStore(msg) {
    const id = msg?.id?._serialized;
    if (id && noStoreIds.has(id)) return true;
    const chatId = msg?.fromMe ? msg?.id?.remote ?? msg?.to : null;
    const text = String(msg?.body ?? '').trim() || `file:${msg?._data?.filename ?? msg?.filename ?? ''}`;
    const key = `${chatId}|${text}`;
    const valid = (noStoreTexts.get(key) ?? []).filter(t => t > Date.now());
    if (!valid.length) return false;
    valid.shift();
    if (valid.length) noStoreTexts.set(key, valid);
    else noStoreTexts.delete(key);
    return true;
}

// The send resolved: if the event was faster and the message is already in the database, it goes (with its media)
async function forgetSent(sent) {
    const id = sent?.id?._serialized;
    if (!id) return;
    noStoreIds.add(id);
    if (noStoreIds.size > 500) noStoreIds.delete(noStoreIds.values().next().value);
    try {
        const { dbGet, dbRun } = require('./db');
        const fs = require('fs-extra');
        const row = await dbGet('SELECT media_path FROM messages WHERE id = ?', [sent.id.id]);
        if (!row) return;
        await dbRun('DELETE FROM messages WHERE id = ?', [sent.id.id]);
        if (row.media_path) await fs.remove(row.media_path).catch(() => {});
    } catch (err) {
        printError('Could not forget a message with a decrypted note:', err.message);
    }
}

const sendMessageOriginal = client.sendMessage.bind(client);

/*
 * Sends WhatsApp holds: after a reconnect, WhatsApp Web keeps every send until it has synced what came while it was
 * out (the loading_screen up to 100%), and the commands look stuck. One line when a send waits past HELD_MS (how
 * many are waiting, and whether it is syncing) and one when the last of them goes (after how long).
 */
const HELD_MS = 10_000;
const held = { pending: 0, since: null, warned: false, timer: null };

function watchHeld(promise) {
    held.pending++;
    held.since ??= Date.now();
    if (!held.timer && !held.warned) {
        held.timer = setTimeout(() => {
            held.timer = null;
            if (!held.pending) return;
            held.warned = true;
            const sync = require('./state').state.syncing;
            printInfo(`WhatsApp is holding ${held.pending} send(s) for ${Math.round((Date.now() - held.since) / 1000)}s`
                + (sync ? ` (syncing after reconnecting: ${sync.percent}%)` : ''));
        }, HELD_MS);
        held.timer.unref?.();
    }
    const done = () => {
        if (--held.pending > 0) return;
        if (held.warned) {
            printInfo(`WhatsApp let the held sends go after ${Math.round((Date.now() - held.since) / 1000)}s`);
            require('./state').state.syncing = null; // (WhatsApp does not always tell the 100%)
        }
        clearTimeout(held.timer);
        Object.assign(held, { pending: 0, since: null, warned: false, timer: null });
    };
    promise.then(done, done);
    return promise;
}

client.sendMessage = (chatId, content, options = {}) => {
    registerReply(content);
    // The copy is ignored by message_create, so it leaves no mark for the next message.
    if (logIsCopy(content)) return sendMessageOriginal(chatId, content, options);
    if (contextDebug().maskPhones) {
        if (typeof content === 'string') content = maskPhones(content);
        if (typeof options.caption === 'string') {
            options = { ...options, caption: maskPhones(options.caption) };
        }
    }
    markSentByBot(sendingText(content, options));
    markText(chatId, sendingText(content, options));
    botMarkSending(chatId);
    // Lazy: notesLock requires this file
    const secret = require('./notesLock').isSecretOutput() || require('./secretOutput').inSecret();
    if (secret) markNoStore(chatId, content, options);
    return watchHeld(sendMessageOriginal(chatId, content, options)).then(async (sent) => {
        botRegisterSending(sent);
        if (secret) await forgetSent(sent);
        return sent;
    });
};

/**
 * Swaps the text of a bot notice ("Processando…", a choice question)
 * by the conclusion, without sending another message. Without a notice, or if WhatsApp does not
 * let it edit, replies to `msg` separately. The bot's edit is yours (fromMe): the
 * 'message_edit' does not save it as edited.
 * @returns {Promise<object|null>} the message with the conclusion
 */
async function completeNotice(msg, notice, text, options = {}) {
    registerReply(text);
    if (contextDebug().maskPhones) text = maskPhones(text);
    if (typeof notice?.edit === 'function') {
        try {
            if (await notice.edit(text, options)) return notice;
        } catch (e) {
            printError(`Could not edit the notice: ${e.message}`);
        }
    }
    return msg.reply(text, null, options);
}

// Marks that never became 'message_create' (send failed) expire here
function cleanMarksExpired() {
    const now = Date.now();
    for (const [text, expirations] of botSentTexts) {
        if (!expirations.some(t => t > now)) botSentTexts.delete(text);
    }
    for (const [chatId, expirations] of botPerChatSendings) {
        if (!expirations.some(t => t > now)) botPerChatSendings.delete(chatId);
    }
}

// Forgets all the marks (the tests start each case with no pending sends)
function cleanMarks() {
    botSentTexts.clear();
    botPerChatSendings.clear();
}

// Called in app.js
function marksStartCleanup() {
    setInterval(cleanMarksExpired, SENT_TTL_MS);
}

module.exports = {
    client,
    messageToAdmins,
    sendWaitingToSelf,
    completeNotice,
    botConsumeSending,
    botRegisterSending,
    sentByBot,
    wasSentByBot,
    wasBotText,
    isNoStore,
    forgetSent,
    marksStartCleanup,
    cleanMarks,
    markSentByBot,
    messageToSelf
};

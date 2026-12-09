/*
 * /welcome and /goodbye commands: each group's join and leave message (see src/greetings.js).
 *   /welcome               → show a deste group
 * /welcome <text>       → turns on with this text ({name} = the person, {group} = the group)
 * /welcome -on           → turns on with the default text
 *   /welcome -off          → desliga
 * /welcome -test         → sends how it would look, with you in place of whoever joins
 */

const {
    MAX_CHARACTERS, deleteGreeting, recordGreeting, readGreeting, assembleText
} = require('../greetings');
const { client } = require('../client');
const { t } = require('../i18n');
const { unescape } = require('../util/format');
const { resolveGroupName } = require('../contacts');

// The command text without the options (preserves the line breaks of what was typed)
const withoutOptions = (args) => args.replace(/(^|\s)-(?:on|off|test|t)(?=\s|$)/g, ' ').trim();

async function cmdGreeting(type, cmd, { msg, args, opts, chatId, isGroup, senderName }) {
    if (!isGroup) {
        await msg.reply(t('grp.onlyGroups'));
        return;
    }
    const typeTxt = t(`greetings.kind.${type}`);

    if (opts.given.has('off')) {
        await deleteGreeting(chatId, type);
        await msg.reply(t('greetings.off', { kind: typeTxt }));
        return;
    }

    const text = unescape(withoutOptions(args));

    if (opts.given.has('test')) {
        const current = text ? { text } : (await readGreeting(chatId, type)) ?? { text: null };
        const group = (await resolveGroupName(chatId).catch(() => null)) ?? chatId.split('@')[0];
        // you in place of whoever joins: in a group the author, in private (/g.welcome #1 -t) whoever typed
        const who = msg.fromMe ? client.info.wid._serialized : (msg.author || msg.from);
        const name = type === 'welcome' ? `@${who.split('@')[0]}` : senderName;
        await msg.reply(assembleText(type, current, { name, group }), null, type === 'welcome' ? { mentions: [who] } : {});
        return;
    }

    if (text) {
        if (text.length > MAX_CHARACTERS) {
            await msg.reply(t('greetings.tooLong', { n: text.length, max: MAX_CHARACTERS }));
            return;
        }
        await recordGreeting(chatId, type, text);
        await msg.reply(t('greetings.set', { kind: typeTxt, text }));
        return;
    }

    if (opts.given.has('on')) {
        await recordGreeting(chatId, type, null);
        await msg.reply(t('greetings.set', { kind: typeTxt, text: t(`greetings.${type}Default`) }));
        return;
    }

    const current = await readGreeting(chatId, type);
    if (!current) {
        await msg.reply(t('greetings.none', { kind: typeTxt, cmd }));
        return;
    }
    await msg.reply(t('greetings.current', { kind: typeTxt, cmd, text: current.text ?? t(`greetings.${type}Default`) }));
}

const cmdWelcome = (ctx) => cmdGreeting('welcome', '/welcome', ctx);
const cmdGoodbye = (ctx) => cmdGreeting('goodbye', '/goodbye', ctx);

module.exports = { cmdGoodbye, cmdWelcome };

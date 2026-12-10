/*
 * i18n (en_US) of the /welcome, /goodbye, /promote, /demote, /invite, /ocr, /tts, /qr replies,
 * /carbon, /profile -set and /forward. The other tests run in pt_BR.
 */
const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OWNER, GROUP, OTHER } = bot;
const { setSetting } = bot.src('settings');

beforeEach(async () => {
    await bot.restart();
    const group = bot.createGroup(GROUP, 'Family', [{ jid: OWNER.jid, isAdmin: true }, OTHER.jid]);
    group.promoteParticipants = async () => ({ status: 200 });
    group.getInviteCode = async () => 'ABC123';
    await setSetting('zapbot.lang', 'en_US');
    await setSetting('gpt.status', false);
});

test('/welcome e /goodbye', async () => {
    assert.match((await bot.reply('/welcome'))[0], /^🔕 This group has no welcome message\./);
    assert.match((await bot.reply('/welcome -on'))[0], /^✅ The welcome message is on in this group:\n\n👋 Welcome to \{group\}, \{name\}!$/);
    assert.deepEqual(await bot.reply('/goodbye -off'), ['🔕 The goodbye message is off in this group.']);

    const sentMsgs = [];
    for (const h of bot.client.listeners('group_join')) {
        const before = bot.client.sent.length;
        await h({ chatId: GROUP, recipientIds: [OTHER.jid] });
        sentMsgs.push(...bot.client.sent.slice(before));
    }
    assert.equal(sentMsgs[0].content, '👋 Welcome to Family, @5521911111111!');
});

test('/promote, /demote e /invite', async () => {
    assert.deepEqual(await bot.reply(`/promote +${OTHER.user}`), ['✅ Fulano is now a group admin.']);
    assert.deepEqual(await bot.reply('/promote'), ['*Usage*\n`/promote [/contact/|@mention|+number]...`\n💡 _/promote -h for help_']);
    assert.deepEqual(await bot.reply('/invite'), ['🔗 Group invite link:\nhttps://chat.whatsapp.com/ABC123']);
    assert.deepEqual(await bot.reply('/welcome Hi', { chat: OTHER.jid }), ['Only usable inside groups. In private, the group first: /command /Group name/ ...']);
});

test('/ocr, /tts, /qr, /carbon e /profile -set', async () => {
    assert.match((await bot.reply('/ocr -gpt'))[0], /^⚠️ OpenAI API key not found: \/ocr is disabled\./);
    assert.match((await bot.reply('/tts -gpt hi'))[0], /^⚠️ OpenAI API key not found: \/tts is disabled\./);

    await setSetting('gpt.api.key', 'sk-teste');
    assert.deepEqual(await bot.reply('/ocr'), ['Reply to a photo with /ocr (or send the photo with /ocr as the caption).\n💡 _/ocr -h for help_']);
    assert.deepEqual(await bot.reply('/tts'), ['*Usage*\n`/tts [-gpt|-g] [-local|-l] [-voice|-v <name>] [-speed|-sp <%>] [-pitch|-pi <semitones>] [-volume|-vol <%>] [-pause|-pa <ms>] [-beat|-b <bpm>] [-beatvol|-bv <%>] [-quiet|-q] [-status|-s] [<text>]`\n💡 _/tts -h for help_']);

    assert.match((await bot.reply('/qr'))[0], /^\*Usage\*\n`\/qr \[-decode\|-d\] \[<text>\]`/);
    assert.deepEqual(await bot.reply('/qr -d'), ['Reply to a photo of a QR Code with /qr -d (or send the photo with /qr -d as the caption).\n💡 _/qr -h for help_']);
    assert.deepEqual(await bot.reply('/carbon -t neon x'), ['❌ Unknown theme "neon". Available: dark, light.']);
    assert.match((await bot.reply('/carbon'))[0], /^\*Usage\*\n`\/carbon /);
    assert.deepEqual(await bot.reply('/profile -s'), ['Reply to an image with /profile -s (or send the photo with /profile -s as the caption, or give a link: /profile -s https://.../photo.jpg).\n💡 _/profile -h for help_']);
});

test('/forward', async () => {
    assert.match((await bot.reply('/forward'))[0], /^\*Usage\*\n`\/forward /);
    assert.deepEqual(await bot.reply('/forward /Fulano/'), ['Reply to the message you want to forward, or give its position (e.g. /forward -1 /Fulano/).\n💡 _/forward -h for help_']);

    const quoted = bot.createMessage({ text: 'Meeting at 10', de: OTHER.jid });
    const sendings = await bot.execute('/forward /Fulano/', { quoted });
    assert.equal(sendings.find(e => e.chatId === OTHER.jid).content, '🤖 Message forwarded by ZapBot!\n\nMeeting at 10');
    assert.equal(sendings.find(e => /forwarded successfully/.test(e.text)).text, '✉️ Message forwarded successfully!\n\n👤 Fulano');
});

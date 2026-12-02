/*
 * The @mentions of the text of /gpt, /tldr, /draw, /translate and /tts are names, never the WhatsApp id: the name in
 * your address book, or the profile one, or nothing. /me keeps them as mentions.
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { network, processes, client } = bot;
const { mentionsAsNames } = bot.src('contacts');
const BOOK = { jid: '5521944444444@c.us', name: 'Carlos da Agenda' };
const LID = '123456789012345@lid';

beforeEach(async () => {
    await bot.restart();
    bot.createContact(BOOK.jid, BOOK.name);
    // someone only with the profile name (not in your address book), known by a @lid
    client.contacts.set(LID, { id: { _serialized: LID, user: '123456789012345' }, number: null, name: null, pushname: 'Zé do Perfil', isMyContact: false });
});

describe('mentionsAsNames', () => {
    test('the address book name, else the profile one, else nothing: never the id', async () => {
        const text = 'explique para @5521944444444 e @123456789012345 e @999999999999999, por favor';
        assert.equal(await mentionsAsNames(text, [BOOK.jid, LID]), 'explique para Carlos da Agenda e Zé do Perfil e, por favor');
        assert.equal(await mentionsAsNames('sem menção 5521944444444'), 'sem menção 5521944444444', 'a number without @ stays');
    });
});

describe('the commands that read a text', () => {
    test('/gpt: ChatGPT gets the names, not the @ids', async () => {
        await bot.setSetting('gpt.api.key', 'sk-teste');
        network.responder('post', 'api.openai.com/v1/chat/completions', { choices: [{ message: { content: 'ok' } }] });
        const msg = bot.createMessage({ text: '/gpt explique para @5521944444444 e @123456789012345 sobre juros', extras: { mentionedIds: [BOOK.jid, LID] } });
        await bot.deliver(msg);
        const sent = JSON.stringify(network.calls.filter(c => /chat\/completions/.test(c.url)).at(-1).cfg.body);
        assert.match(sent, /explique para Carlos da Agenda e Zé do Perfil sobre juros/);
        assert.doesNotMatch(sent, /123456789012345|5521944444444/);
    });

    test('/tts speaks the name, and the replied text has its @ as names too', async () => {
        await bot.deliver(bot.createMessage({ text: '/tts oi @5521944444444', extras: { mentionedIds: [BOOK.jid] } }));
        assert.equal(processes.spoken, 'oi Carlos da Agenda');
        const quoted = bot.createMessage({ text: 'bom dia @123456789012345', extras: { mentionedIds: [LID] } });
        await bot.execute('/tts', { quoted });
        assert.equal(processes.spoken, 'bom dia Zé do Perfil');
    });

    test('/me keeps the mention (the blue link)', async () => {
        await bot.deliver(bot.createMessage({ text: '/me olá @5521944444444', extras: { mentionedIds: [BOOK.jid] } }));
        assert.ok(client.sent.some(m => m.content === 'olá @5521944444444'));
    });
});

describe('/tts with a text that came from a pipe or a reply', () => {
    test('/profile @x | /tts: the name, not the WhatsApp id nor the phone between <+...>', async () => {
        const LID2 = '123456789012346@lid';
        client.lids.set(LID2, BOOK.jid);
        bot.createGroup('120363000000000555@g.us', 'Turma', [bot.OWNER.jid, LID2]);
        await bot.execute('/profile @123456789012346 | /tts', { chat: '120363000000000555@g.us', mentions: [LID2] });
        assert.match(processes.spoken, /^Contato: Carlos da Agenda\./);
        assert.doesNotMatch(processes.spoken, /\d{6,}/);
    });
});

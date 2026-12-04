/*
 * /cve, /kernel, /news and /walissu come disabled (commands.disabled); /set turns them on.
 */
const bot = require('./helpers/bot');

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { OTHER } = bot;
const { SETTINGS_SCHEMA } = bot.src('settings');

beforeEach(bot.restart);

describe('comandos desativados por padrão', () => {
    test('o padrão do setting é /cve, /kernel, /news e /walissu', () => {
        assert.deepEqual(SETTINGS_SCHEMA['commands.disabled'].default, ['/cve', '/kernel', '/news', '/walissu']);
    });

    test('desativados: somem do /help e o dono é avisado de como ligar; os outros veem o comando como desconhecido', async () => {
        await bot.setSetting('commands.disabled', SETTINGS_SCHEMA['commands.disabled'].default);
        const help = (await bot.reply('/help -f'))[0];
        for (const name of ['cve', 'kernel', 'news', 'walissu']) assert.doesNotMatch(help, new RegExp(`/${name} ·`), name);
        assert.match(help, /\/joke ·/, 'os outros continuam');

        assert.deepEqual(await bot.reply('/kernel'), ['🚫 O /kernel está desativado. Para ligar: /set -rm commands.disabled kernel']);
        assert.deepEqual(await bot.reply('/cve'), ['🚫 O /cve está desativado. Para ligar: /set -rm commands.disabled cve']);
        assert.deepEqual(await bot.reply('/news'), ['🚫 O /news está desativado. Para ligar: /set -rm commands.disabled news']);
        assert.deepEqual(await bot.reply('/walissu'), ['🚫 O /walissu está desativado. Para ligar: /set -rm commands.disabled walissu']);
        assert.deepEqual(await bot.reply('/kernel', { de: OTHER.jid }), ["⚠️ Comando '/kernel' desconhecido, tente: /help"]);
    });

    test('/set -rm liga um, vários ou todos; /set -reset volta ao padrão', async () => {
        await bot.setSetting('commands.disabled', SETTINGS_SCHEMA['commands.disabled'].default);
        await bot.reply('/set -rm commands.disabled kernel');
        assert.deepEqual(bot.getSetting('commands.disabled'), ['/cve', '/news', '/walissu']);
        assert.match((await bot.reply('/help -f'))[0], /\/kernel ·/);

        await bot.reply('/set -rm commands.disabled cve news walissu');
        assert.deepEqual(bot.getSetting('commands.disabled'), []);

        await bot.reply('/set -reset commands.disabled');
        assert.deepEqual(bot.getSetting('commands.disabled'), ['/cve', '/kernel', '/news', '/walissu']);
        await bot.reply('/set commands.disabled ""');
        assert.deepEqual(bot.getSetting('commands.disabled'), [], '"" liga todos');
    });
});

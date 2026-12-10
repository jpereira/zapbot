/*
 * zapbot.lang.byCountry, every command: a sender with no phone known and the rule off (zapbot.lang) (the sweep: tests/helpers/languageSweep.js)
 */

const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { SCENARIOS, runScenario } = require('./helpers/languageSweep');

beforeEach(() => bot.restart());

for (const s of SCENARIOS.filter(x => ['a @lid with no phone', 'the rule off', 'the owner'].some(n => x.name.startsWith(n)))) {
    for (const where of ['group', 'private']) {
        test(`every command, ${s.name}, in a ${where}`, { timeout: 30 * 60 * 1000 }, async () => {
            assert.deepEqual(await runScenario(s, where), []);
        });
    }
}

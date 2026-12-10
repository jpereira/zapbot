/*
 * zapbot.lang.byCountry, every command: Portuguese-speaking people and the owner (Portuguese) (the sweep: tests/helpers/languageSweep.js)
 */

const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { SCENARIOS, runScenario } = require('./helpers/languageSweep');

beforeEach(() => bot.restart());

for (const s of SCENARIOS.filter(x => ['a +55 ', 'a +351 '].some(n => x.name.startsWith(n)))) {
    for (const where of ['group', 'private']) {
        test(`every command, ${s.name}, in a ${where}`, { timeout: 30 * 60 * 1000 }, async () => {
            assert.deepEqual(await runScenario(s, where), []);
        });
    }
}

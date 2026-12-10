/*
 * zapbot.lang.byCountry, every command: people of other countries (English) (the sweep: tests/helpers/languageSweep.js)
 */

const bot = require('./helpers/bot');

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { SCENARIOS, runScenario, ONLY, GROUP, US, sweep, wrong } = require('./helpers/languageSweep');

beforeEach(() => bot.restart());

test('the detector: each language has its own sentences, and an English reply expected in Portuguese is caught', async () => {
    assert.ok(ONLY.pt_BR.length > 500 && ONLY.en_US.length > 500, `${ONLY.pt_BR.length} / ${ONLY.en_US.length}`);
    assert.ok(wrong('🤷 Não achei números no texto.', 'en_US').length > 0);
    assert.deepEqual(wrong('🤷 Não achei números no texto.', 'pt_BR'), []);
    // the control: a +1 answered in English, but expected in Portuguese, has to fail
    sweep.settings = { lang: 'pt_BR' };
    assert.ok((await sweep({ de: US.jid, chat: GROUP, lang: 'pt_BR', only: ['/help', '/calc'] })).length > 0);
});

for (const s of SCENARIOS.filter(x => ['a +1 ', 'a +49 ', 'a @lid of a +44'].some(n => x.name.startsWith(n)))) {
    for (const where of ['group', 'private']) {
        test(`every command, ${s.name}, in a ${where}`, { timeout: 30 * 60 * 1000 }, async () => {
            assert.deepEqual(await runScenario(s, where), []);
        });
    }
}

/*
 * ESLint (npm run lint): the recommended rules, for the code and the tests.
 * The CI runs along with the tests.
 */
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
    {
        ignores: ['node_modules/', 'site/', 'cache/', '.venv-docs/']
    },
    js.configs.recommended,
    {
        files: ['**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'commonjs',
            globals: {
                ...globals.node,
                // Functions passed to pupPage.evaluate() run in the browser (WhatsApp Web)
                window: 'readonly',
                document: 'readonly',
                location: 'readonly'
            }
        },
        rules: {
            // catch with an unused error and callback parameters are common and readable here
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }]
        }
    },
    {
        // The web page runs in the browser, and its service worker in the worker scope
        files: ['src/web/public/**/*.js'],
        languageOptions: { globals: globals.browser }
    },
    {
        // Flows (flows.js) is a classic script after app.js: it uses app.js' helpers, and app.js calls its showFlows
        files: ['src/web/public/flows.js', 'src/web/public/crypto.js', 'src/web/public/settings.js', 'src/web/public/forward.js', 'src/web/public/groups.js', 'src/web/public/away.js', 'src/web/public/datepicker.js'],
        languageOptions: {
            sourceType: 'script',
            globals: {
                ...globals.browser, el: 'readonly', api: 'readonly', loadSyntax: 'readonly', cmdHighlight: 'readonly', manage: 'readonly', openForm: 'readonly', confirmBox: 'readonly',
                messageBox: 'readonly', peoplePicker: 'readonly', fmtFull: 'readonly', state: 'readonly', T: 'readonly', sortableTable: 'readonly', fill: 'readonly', loadBar: 'readonly', busyWhile: 'readonly', barCancelled: 'readonly', cancelButton: 'readonly', showList: 'readonly',
                settingRow: 'readonly', humanSize: 'readonly', DOCS_URL: 'readonly', num: 'readonly', show: 'readonly', settingsTabOf: 'readonly', SETTINGS_TABS: 'readonly', debounce: 'readonly', waText: 'readonly', relTime: 'readonly', fmtDate: 'readonly', locale: 'readonly',
                avatar: 'readonly', jumpToMessage: 'readonly', inputToMs: 'readonly', msToInput: 'readonly', fmtTime: 'readonly'
            }
        }
    },
    {
        files: ['src/web/public/app.js'],
        languageOptions: { globals: { ...globals.browser, showFlows: 'readonly', showForward: 'readonly', showGroups: 'readonly', showAway: 'readonly', showCrypto: 'readonly', cryptoUi: 'readonly', extraTabOf: 'readonly', settingsExtraTab: 'readonly',
            changedKeys: 'readonly', pageGear: 'readonly' } }
    },
    {
        files: ['src/web/public/sw.js'],
        languageOptions: { globals: globals.serviceworker }
    },
    {
        // The tests compare the bot's exact output, with the alignment spaces
        files: ['tests/**/*.js'],
        rules: {
            'no-regex-spaces': 'off'
        }
    }
];

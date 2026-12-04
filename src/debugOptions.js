/*
 * /debug regex and options: the common parser does not preserve spaces inside /regex/.
 */

const { t } = require('./i18n');

function compileFilterDebug(value) {
    if (!value) return null;
    if (value.length > 100) throw new Error(t('adm.debug.filterMax'));
    const m = value.match(/^\/(.*)\/([a-z]*)$/s);
    if (!m) throw new Error(t('adm.debug.filterFormat'));
    try {
        return new RegExp(m[1], m[2]);
    } catch (err) {
        throw new Error(t('adm.debug.badRegex', { error: err.message }), { cause: err });
    }
}

function readOptionsDebug(args) {
    const aliases = { on: 'on', off: 'off', level: 'level', lvl: 'level', filter: 'filter',
        f: 'filter', 'copy-to': 'copyTo', ct: 'copyTo' };
    const options = {};
    let text = args.trim();
    while (text) {
        const m = text.match(/^-([a-z-]+)(?=\s|$)/);
        const name = m && aliases[m[1]];
        if (!name) throw new Error(t('adm.debug.unknownOpt', { option: text.split(/\s/)[0] }));
        if (Object.hasOwn(options, name)) throw new Error(t('adm.debug.repeatedOpt', { option: m[1] }));
        text = text.slice(m[0].length).trimStart();
        if (name === 'on' || name === 'off') {
            options[name] = true;
            continue;
        }
        if (!text || text.startsWith('-')) {
            options[name] = null;
            continue;
        }
        const start = text[0];
        if (['/', '"', "'"].includes(start)) {
            let end = 1;
            let escaped = false;
            let kind = false;
            for (; end < text.length; end++) {
                const c = text[end];
                if (escaped) { escaped = false; continue; }
                if (c === '\\') { escaped = true; continue; }
                if (name === 'filter' && start === '/') {
                    if (c === '[') kind = true;
                    if (c === ']') kind = false;
                }
                if (c === start && !kind) break;
            }
            if (end === text.length) throw new Error(t('adm.debug.unclosed', { option: m[1] }));
            end++;
            if (name === 'filter' && start === '/') {
                while (/[a-z]/i.test(text[end] ?? '') && end < text.length) end++;
            }
            if (text[end] && !/\s/.test(text[end])) {
                throw new Error(t('adm.debug.separate', { option: m[1] }));
            }
            const value = text.slice(0, end);
            options[name] = name === 'filter' && start === '/' ? value : value.slice(1, -1);
            text = text.slice(end).trimStart();
        } else {
            const value = text.match(/^\S+/)[0];
            options[name] = value;
            text = text.slice(value.length).trimStart();
        }
    }
    return options;
}

module.exports = { compileFilterDebug, readOptionsDebug };

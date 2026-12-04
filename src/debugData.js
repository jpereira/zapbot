/*
 * Keeps the useful data, without dumping credentials or megabytes of media into the log.
 */
const SENSITIVE = /key|pass|secret|token|authorization|cookie/i;

function settingsLoaded() {
    const module = require.cache[require.resolve('./settings')];
    return module?.loaded ? module.exports : null;
}

function configureDebug() {
    const s = settingsLoaded();
    return {
        enabled: s?.getSetting('debug.enabled') ?? false,
        level: s?.getSetting('debug.level') ?? 0,
        filter: s?.getSetting('debug.filter') ?? '',
        copyTo: s?.getSetting('debug.copyTo') ?? ''
    };
}

function cleanTextDebug(text) {
    const values = Object.entries(process.env)
        .filter(([name, value]) => SENSITIVE.test(name) && value?.length >= 4)
        .map(([, value]) => value);
    const s = settingsLoaded();
    if (s) {
        for (const [key, schema] of Object.entries(s.SETTINGS_SCHEMA)) {
            if (!schema.secret) continue;
            const value = s.getSetting(key);
            if (typeof value === 'string' && value.length >= 4) values.push(value);
        }
    }
    let safe = String(text);
    for (const value of values) safe = safe.split(value).join('[oculto]');
    return safe
        .replace(/([?&](?:api[_-]?key|key|token|secret|password)=)[^&\s]+/gi, '$1[oculto]')
        .replace(/(Bearer\s+)\S+/gi, '$1[oculto]')
        .replace(/(\/set\s+\S*(?:key|pass|secret|token)\S*\s+)[^\n]+/gi, '$1[oculto]');
}

function dataDebug(value, seen = new WeakSet(), depth = 0) {
    if (typeof value === 'string') {
        const safe = cleanTextDebug(value);
        return safe.length > 3000
            ? safe.slice(0, 3000) + `… [${safe.length} caracteres]` : safe;
    }
    if (typeof value === 'function') return `[função ${value.name || 'anônima'}]`;
    if (!value || typeof value !== 'object') return value;
    if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
    if (value instanceof Error) return { name: value.name, message: cleanTextDebug(value.message),
        stack: cleanTextDebug(value.stack ?? ''), code: value.code };
    if (seen.has(value)) return '[circular]';
    if (depth >= 4) return '[objeto]';
    seen.add(value);
    try {
        if (value instanceof Date) {
            return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
        }
        if (value instanceof RegExp) return value;
        if (value instanceof Set) {
            return new Set([...value].slice(0, 40)
                .map(v => dataDebug(v, seen, depth + 1)));
        }
        if (value instanceof Map) {
            return new Map([...value].slice(0, 40).map(([key, v]) => [
                dataDebug(key, seen, depth + 1),
                typeof key === 'string' && SENSITIVE.test(key) ? '[oculto]'
                    : dataDebug(v, seen, depth + 1)
            ]));
        }
        if (Array.isArray(value)) {
            if (typeof value[0] === 'string' && SENSITIVE.test(value[0]) &&
                !/\s/.test(value[0]) && value.length > 1) {
                return [value[0], '[oculto]'];
            }
            return value.slice(0, 40).map(v => dataDebug(v, seen, depth + 1));
        }
        const safe = {};
        for (const key of Object.keys(value).slice(0, 40)) {
            const d = Object.getOwnPropertyDescriptor(value, key);
            safe[key] = SENSITIVE.test(key) ? '[oculto]'
                : d?.get ? '[getter]' : dataDebug(d?.value, seen, depth + 1);
        }
        return safe;
    } finally {
        // A shared reference is not a cycle: only the ancestors are on this trail.
        seen.delete(value);
    }
}

module.exports = { configureDebug, dataDebug, cleanTextDebug };

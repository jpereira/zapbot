/*
 * When whatsapp-web.js calls a WhatsApp Web module that this version of WhatsApp Web no longer has (or has not loaded):
 * "Cannot read properties of undefined (reading 'joinGroupViaInvite')". The same function is looked for by its exact
 * name in other modules: the candidates by name (loaded, else loaded on demand with requireLazy) and, last, the loaded
 * modules whose name passes the filter. The first that answers wins.
 * Since WhatsApp Web 2.3000 the group invite jobs (WAWebGroupInviteJob, WAWebMexFetchGroupInviteCodeJob) only come with
 * the bundle of the "Invite via link" drawer, loaded when someone opens it: INVITE_BUNDLE loads it first.
 */
const INVITE_BUNDLE = 'WAWebGroupInviteLinkDrawerLoadable';

const { client } = require('./client');
const { printError, printInfo } = require('./log');

const TIMEOUT_MS = 30_000;

/**
 * @param {object} o
 * @param {string[]} o.modules   the module names to try first
 * @param {string} o.fn          the exported function's exact name
 * @param {any[]} [o.args]       its arguments (serializable)
 * @param {string} [o.filter]    a regex (source) for the names of the other loaded modules to look in
 * @param {string[]} [o.bundles] the Loadable modules whose bundle is loaded first (requireBundle)
 * @param {number[]} [o.wids]    the positions of the arguments that go as wids (createWid)
 * @returns {Promise<{ ok: true, value: any, via: string } | { ok: false, errors: string[] }>}
 */
async function callWaFunction({ modules, fn, args = [], filter = null, bundles = [], wids = [] }) {
    if (!client.pupPage) return { ok: false, errors: ['no WhatsApp Web page'] };
    const run = client.pupPage.evaluate(async ({ modules, fn, args, filter, bundles, wids }) => {
        const loaded = (name) => {
            try {
                return window.require(name) ?? null;
            } catch {
                return null;
            }
        };
        const lazy = (name) => new Promise(resolve => {
            if (typeof window.requireLazy !== 'function') return resolve(null);
            const timer = setTimeout(() => resolve(null), 5000);
            try {
                window.requireLazy([name], (m) => { clearTimeout(timer); resolve(m ?? null); });
            } catch {
                clearTimeout(timer);
                resolve(null);
            }
        });
        // a result with wids: only what crosses to Node (the _serialized)
        const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x && typeof x === 'object' && typeof x._serialized === 'string' ? x._serialized : x)) ?? 'null');
        const errors = [];
        for (const bundle of bundles) {
            try {
                await loaded(bundle)?.requireBundle?.();
            } catch (err) {
                errors.push(`${bundle}.requireBundle: ${err?.message ?? err}`);
            }
        }
        const createWid = loaded('WAWebWidFactory')?.createWid;
        args = args.map((a, i) => (wids.includes(i) && createWid ? createWid(a) : a));
        const attempt = async (name, mod) => {
            if (typeof mod?.[fn] !== 'function') return null;
            try {
                return { ok: true, value: plain(await mod[fn](...args)), via: `${name}.${fn}` };
            } catch (err) {
                errors.push(`${name}.${fn}: ${err?.message ?? err}`);
                return null;
            }
        };
        for (const name of modules) {
            const r = await attempt(name, loaded(name) ?? await lazy(name));
            if (r) return r;
        }
        if (filter) {
            const re = new RegExp(filter, 'i');
            const names = Object.keys(loaded('__debug')?.modulesMap ?? {}).filter(n => re.test(n) && !modules.includes(n));
            for (const name of names) {
                const r = await attempt(name, loaded(name));
                if (r) return r;
            }
        }
        return { ok: false, errors: errors.length ? errors : [`${fn} not found`] };
    }, { modules, fn, args, filter, bundles, wids });
    let timer;
    const result = await Promise.race([run, new Promise(resolve => { timer = setTimeout(() => resolve({ ok: false, errors: ['timeout'] }), TIMEOUT_MS); })])
        .catch(err => ({ ok: false, errors: [err.message] }))
        .finally(() => clearTimeout(timer));
    if (result.ok) printInfo(`[WA] ${fn} came from ${result.via}`);
    else printError(`[WA] ${fn}: no way:`, result.errors.join(' | '));
    return result;
}

module.exports = { INVITE_BUNDLE, callWaFunction };

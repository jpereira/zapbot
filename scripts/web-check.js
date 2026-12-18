#!/usr/bin/env node
/*
 * A sweep of the web interface in a real browser, looking for what a test of the API does not see: "null",
 * "undefined", "NaN", "[object Object]" or "Invalid Date" on the screen, errors of the page or of the console, and
 * requests that fail. Every page of the side menu, every tab (and the tabs inside them), and every button of each
 * one (one of each kind): what it opens is checked too, then closed. The data is the made-up one of
 * scripts/web-screenshots.js, in the test environment (no WhatsApp, no real database).
 *
 *   npm i --no-save puppeteer-core
 *   node scripts/web-check.js                  (English; LANG_UI=pt: Portuguese; MOBILE=1: a phone screen;
 *                                               THEME=dark: the dark theme, else the light one)
 *
 * The exit code is the number of problems found (0: none).
 */

/* global getComputedStyle */ // (in the page, by page.evaluate)
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MOBILE = process.env.MOBILE === '1';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const { prepare, USER, PASSWORD } = require('./web-screenshots');

// What must never be on the screen
const BAD = /\b(?:null|undefined|NaN)\b|\[object \w+\]|Invalid Date/;
// Buttons not to click: they end the session or leave the page
const SKIP = /sign out|log ?out|encerrar sess|^⏻|🚪|restart|reinici/i;
const TAB_BARS = '.spy-tabs, .flow-tabs, .wallet-tabs, .settings-tabs, .history-tabs';
const MAX_BUTTONS = 60;
// Boxes that do not need a border of their own: fields, the overlay, the progress bar, the bubbles of a chat
const BORDER_SKIP = 'input, textarea, select, option, .overlay, .loadbar, .loadbar *, .modal-busy, tr, td, th, thead, tbody, img, video, canvas';

// (straight to stdout: the helpers of the tests silence the console)
const say = (text) => process.stdout.write(`${text}\n`);
const problems = [];
let screens = 0;
let clicks = 0;
let where = 'start';
const report = (kind, text) => {
    const line = `${kind} · ${where} · ${String(text).replace(/\s+/g, ' ').slice(0, 300)}`;
    if (!problems.includes(line)) problems.push(line), say(`✗ ${line}`);
};

async function main() {
    const puppeteer = require('puppeteer-core');
    const { server, base } = await prepare();
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport(MOBILE ? { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { width: 1360, height: 860 });
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: THEME }]);
    page.on('pageerror', err => report('page error', err.message));
    // (a refused action also logs "Failed to load resource": checked by its answer below)
    page.on('console', m => { if (m.type() === 'error' && !/status of 400/.test(m.text())) report('console', m.text()); });
    page.on('requestfailed', r => { if (!/favicon|\.(png|jpg|webp)(\?|$)/.test(r.url())) report('request failed', `${r.url().replace(base, '')} ${r.failure()?.errorText}`); });
    // a refused action (400 of /api/manage: no key, no email set...) is fine if the screen says why; any other 4xx/5xx is not
    let refusals = [];
    page.on('response', async r => {
        if (r.status() < 400 || !r.url().startsWith(base)) return;
        if (r.status() === 400 && r.url().endsWith('/api/manage')) {
            refusals.push(await r.json().then(j => String(j.error ?? '')).catch(() => ''));
            return;
        }
        report(`HTTP ${r.status()}`, `${r.request().method()} ${r.url().replace(base, '')}`);
    });
    page.on('dialog', d => d.dismiss());

    const settle = async () => {
        await page.waitForNetworkIdle({ idleTime: 250, timeout: 8000 }).catch(() => {});
        await page.waitForFunction(() => !document.querySelector('.progress-overlay'), { timeout: 15000 }).catch(() => report('stuck', 'a progress bar did not end'));
    };
    // The text on the screen (and the titles) that looks like a value that was not filled
    const scan = async () => {
        const found = await page.evaluate((source) => {
            const bad = new RegExp(source);
            const out = [];
            const walker = document.createTreeWalker(document.body, 4) // NodeFilter.SHOW_TEXT;
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                const p = n.parentElement;
                if (!p || p.closest('script, style, textarea, code, pre, .cm-editor, [contenteditable]') || !p.offsetParent && p.tagName !== 'OPTION') continue;
                if (bad.test(n.textContent)) out.push(`"${(p.closest('tr, li, .card, .modal, .field, p, div') ?? p).innerText.slice(0, 160)}"`);
            }
            for (const e of document.querySelectorAll('[title], [placeholder], input[value]')) {
                for (const a of ['title', 'placeholder']) if (bad.test(e.getAttribute(a) ?? '')) out.push(`${a}="${e.getAttribute(a).slice(0, 120)}"`);
            }
            return out;
        }, BAD.source);
        for (const f of found) report('on screen', f);
        // Light theme: every box (card, table, panel, list) that stands out from what is behind it has a border; without
        // one, white on the beige (or on white) looks unfinished
        const borderless = await page.evaluate((skip) => {
            const light = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase() === '#efeae2';
            if (!light) return [];
            const opaque = (e) => { const c = getComputedStyle(e).backgroundColor; return c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) ? c : null; };
            const behind = (e) => { for (let a = e.parentElement; a; a = a.parentElement) { const c = opaque(a); if (c) return c; } return 'rgb(255, 255, 255)'; };
            const out = [];
            for (const e of document.querySelectorAll('#content *, .modal, .modal *')) {
                if (e.matches(skip) || e.closest('.bubble, button, .chip, .avatar, svg, .seg-bar') || !e.offsetParent) continue;
                const r = e.getBoundingClientRect();
                if (r.width < 160 || r.height < 36) continue;
                const cs = getComputedStyle(e);
                const bg = opaque(e);
                if (!bg || bg === behind(e) || cs.boxShadow !== 'none') continue;
                if (['Top', 'Right', 'Bottom', 'Left'].some(side => parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none')) continue;
                out.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.innerText.trim().slice(0, 50)}"`);
            }
            return out;
        }, BORDER_SKIP);
        for (const b of borderless) report('no border (light theme)', b);
    };
    const closeAll = () => page.evaluate(() => { for (const o of document.querySelectorAll('.overlay, dialog[open]')) (o.close ? o.close() : o.remove()); });
    const open = async (view, tabs) => {
        await closeAll();
        await page.evaluate(v => document.querySelector(`.rail-btn[data-view="${v}"]`)?.click(), view);
        await settle();
        for (const [bar, i] of tabs) {
            await page.evaluate((b, n) => document.querySelectorAll(b)[0]?.querySelectorAll('button')[n]?.click(), bar, i);
            await settle();
        }
    };
    // Every button of the screen, one of each kind (the ✏️ of the first row stands for the ✏️ of every row)
    const buttons = () => page.evaluate((skip, bars) => {
        const seen = new Set();
        return [...document.querySelectorAll('#content button')].map((b, i) => ({ i, b })).filter(({ b }) => {
            if (b.disabled || !b.offsetParent || b.closest(bars) || new RegExp(skip, 'i').test(`${b.textContent} ${b.title}`)) return false;
            const key = `${b.className}|${b.textContent.trim().replace(/\d+/g, '#').slice(0, 30)}|${b.title.replace(/\d+/g, '#')}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        }).map(({ i, b }) => ({ i, label: (b.textContent.trim() || b.title || b.className).slice(0, 40) }));
    }, SKIP.source, TAB_BARS);

    async function sweep(view, tabs, label, depth) {
        where = label;
        screens++;
        await open(view, tabs);
        await scan();
        const list = (await buttons()).slice(0, MAX_BUTTONS);
        for (const b of list) {
            where = `${label} › [${b.label}]`;
            await open(view, tabs);
            clicks++;
            await page.evaluate(n => document.querySelectorAll('#content button')[n]?.click(), b.i);
            await settle();
            await scan();
            // a code (one word: "ai", "smtp") is translated by the page, not shown as it came: not looked for
            for (const error of refusals.filter(e => !/^[a-z]\w*$/i.test(e))) {
                const shown = await page.evaluate(e => document.body.innerText.includes(e.slice(0, 40)), error);
                if (!error || !shown) report('refusal not shown', error || '(no error text)');
            }
            refusals = [];
            await closeAll();
        }
        // the tabs of this screen (and the ones inside them, one level more)
        if (depth > 1) return;
        await open(view, tabs);
        const bars = await page.evaluate((sels, known) => sels.filter(s => document.querySelector(s) && !known.some(k => document.querySelector(s).matches(k)))
            .map(s => ({ sel: s, names: [...document.querySelector(s).querySelectorAll('button')].map(x => x.textContent.trim()) })),
        TAB_BARS.split(', '), tabs.map(t => t[0]));
        for (const { sel, names } of bars) {
            for (let i = 1; i < names.length; i++) await sweep(view, [...tabs, [sel, i]], `${label} › ${names[i]}`, depth + 1);
        }
    }

    where = 'login';
    await page.goto(base);
    await page.waitForSelector('.login input');
    await scan();
    await page.type('input[autocomplete=username]', USER);
    await page.type('input[type=password]', PASSWORD);
    await page.click('button[type=submit]');
    await page.waitForSelector('.rail');
    await settle();
    const views = await page.evaluate(() => [...document.querySelectorAll('.rail-btn[data-view]')].map(b => [b.dataset.view, b.title || b.textContent.trim()]));
    for (const [view, name] of views) {
        say(`· ${name}`);
        await sweep(view, [], name, 0);
    }

    say(`\n${screens} screens, ${clicks} buttons: ${problems.length ? `${problems.length} problem(s)` : 'no problems'}`);
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    process.exit(Math.min(problems.length, 100));
}

main().catch((err) => {
    process.stderr.write(`${err.stack ?? err}\n`);
    process.exit(101);
});

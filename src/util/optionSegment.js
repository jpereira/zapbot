/*
 * An option that takes the rest of the line, with its own options: /sticker -tts -v cadu -sp 120 pega e mama (the -v
 * and -sp are the /tts ones, not the /sticker -v). It ends where another one of the same kind starts (-txt), and
 * inside quotes it is text ("-txt 'use -tts'").
 */

/**
 * @param {string} args
 * @param {string} name     the option, without the dash (tts)
 * @param {string[]} stops  the options that end it (txt)
 * @returns {{ rest: string, segment: string|null }}  rest: the arguments without it; segment: what came after it
 */
function splitSegment(args, name, stops = []) {
    const text = String(args ?? '');
    const names = [name, ...stops].join('|');
    const flags = []; // [index, name] outside quotes
    let quote = null;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (c === quote) quote = null;
            continue;
        }
        const atStart = i === 0 || /\s/.test(text[i - 1]);
        if ((c === '"' || c === "'") && atStart) {
            quote = c;
            continue;
        }
        const m = atStart && new RegExp(`^-(${names})(?=\\s|$)`, 'i').exec(text.slice(i));
        if (m) flags.push([i, m[1].toLowerCase()]);
    }
    const at = flags.find(([, n]) => n === name);
    if (!at) return { rest: text, segment: null };
    const next = flags.find(([i]) => i > at[0]);
    const end = next ? next[0] : text.length;
    return { rest: `${text.slice(0, at[0])} ${text.slice(end)}`.trim(), segment: text.slice(at[0] + name.length + 1, end).trim() };
}

module.exports = { splitSegment };

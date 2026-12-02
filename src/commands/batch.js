/*
 * /batch: several commands from a single message, run one after the other.
 *
 * A line that starts with a command (or alias) opens a block; what comes after,
 * blank lines included, is from the same block. A line with "/" that is not a command
 * (e.g. /etc/hosts) remains block text. Each block goes through the same
 * path of a normal message (alias, $1, options) and the reply is a single summary.
 */
const { isCommandOrAlias, textRunAlias, resolveAlias } = require('../aliases');
const { readOptions: commandReadOptions } = require('../execute');
const { readPipeline, runSources } = require('../pipeline');
const { printError, printInfo } = require('../log');
const { summarizeText } = require('../util/format');
const { t } = require('../i18n');
const { commandUsage } = require('./base');
const { answer } = require('../roles');
const { namesForCommand } = require('../contacts');

/*
 * Whoever typed the /batch or the /for can run this command? The same rule as typing it: an admin (or you) by the
 * level (an owner-only command stays yours), a user only what they can use (the common ones, and the ones given
 * with /bot +cmd). Without it, a user given /for would run any command through it
 */
const mayRun = (context, command) => (context.admin ? answer(context.level, command.role) : Boolean(context.canUse?.(command.cmd)));

const MAX_BLOCKS = 50;
const MAX_REPLY = 300;
const WITHOUT_PREVIEW = { linkPreview: false };

// The text becomes { line } blocks; whatever comes before the first command is ignored (left over)
async function separateBlocks(textAlt) {
    const blocks = [];
    let leftOver = false;

    for (const line of textAlt.split('\n')) {
        const nameAlt = line.trimStart().startsWith('/') ? line.trim().split(/\s+/, 1)[0] : null;
        if (nameAlt && await isCommandOrAlias(nameAlt)) {
            blocks.push(line.trim());
        } else if (blocks.length) {
            blocks[blocks.length - 1] += `\n${line}`;
        } else if (line.trim()) {
            leftOver = true;
        }
    }

    return { blocks: blocks.map(b => b.replace(/\s+$/, '')), leftover: leftOver };
}

// Reads -stop (-s) / -dry (-d) / -quiet (-q) only from the 1st line, before the commands (the rest belongs to the blocks)
function readOptions(args) {
    const optionsAlt = { stop: false, dry: false, quiet: false };
    let rest = args.trim();
    for (let m; (m = rest.match(/^-(stop|s|dry|d|quiet|q)(?=\s|$)\s*/i));) {
        const nameAlt = m[1].toLowerCase();
        optionsAlt[nameAlt === 'stop' || nameAlt === 's' ? 'stop' : nameAlt === 'quiet' || nameAlt === 'q' ? 'quiet' : 'dry'] = true;
        rest = rest.slice(m[0].length);
    }
    return { options: optionsAlt, text: rest };
}

// The block's msg: the same, but the texts the command replies are stored for the summary. A text kept is a
// notice the command may edit or delete afterwards (the "⏳" of /tts becomes its result), as a sent one would be
// passThrough: the texts go to the chat too, as typed (/for without -status), and are still kept to tell ✅ from ❌
function blockMsg(msg, line, replies, { passThrough = false, mentions = null } = {}) {
    const child = Object.create(msg);
    Object.assign(child, { body: line, hasMedia: false, hasQuotedMsg: false });
    // /for: the @ of the round's person, so a command that takes a person (and /me) knows who it is
    if (mentions) child.mentionedIds = mentions;
    child.reply = async (content, ...rest) => {
        if (typeof content !== 'string') return msg.reply(content, ...rest);
        if (passThrough) {
            replies.push(content);
            return msg.reply(content, ...rest);
        }
        const at = replies.push(content) - 1;
        return {
            id: msg.id, body: content,
            edit: async (text) => { replies[at] = text; return true; },
            delete: async () => { replies[at] = null; },
            react: async () => {}
        };
    };
    return child;
}

/**
 * What stops a line before it runs, or null: an unknown command, a /batch or /for inside another one, a wrong pipe,
 * a command (or a stage of the pipe) whoever typed it cannot use. @returns {Promise<{error}|{resolved, pipe}>}
 */
async function checkLine(line, context) {
    const resolved = await resolveAlias(line);
    const command = resolved?.command;
    if (!command) return { error: t('adm.batch.unknown') };
    if (command.cmd === '/batch' || command.cmd === '/for') return { error: t('adm.batch.nested') };
    if (!mayRun(context, command)) return { error: t('adm.batch.noPermission', { cmd: command.cmd }) };
    // A pipe (/a | /b): the ones before feed the last, as when typed (src/pipeline.js)
    const pipe = resolved.text ? null : await readPipeline(resolved, line, { resolve: resolveAlias, owner: true });
    if (pipe?.error) return { error: pipe.error };
    // nor hidden in a stage of the pipe (an alias too): a /for inside a /for would multiply the rounds
    if (pipe && [...pipe.sources, pipe.resolved].some(stage => ['/batch', '/for'].includes(stage.command?.cmd))) return { error: t('adm.batch.nested') };
    const denied = (pipe ? [...pipe.sources, pipe.resolved] : []).find(stage => !mayRun(context, stage.command));
    if (denied) return { error: t('adm.batch.noPermission', { cmd: denied.command.cmd }) };
    return { resolved, pipe };
}

async function runBlock(line, context, { passThrough = false, mentions = null } = {}) {
    // An error found before the command runs: in the chat too when the replies pass through (/for without -status)
    const fail = async (text) => {
        if (passThrough) await context.msg.reply(text);
        return { ok: false, answers: [text] };
    };
    const { handlerFor } = require('./index'); // in here: index imports this file
    const replies = [];
    const checked = await checkLine(line, context);
    if (checked.error) return fail(checked.error);
    const { resolved, pipe } = checked;

    const msg = blockMsg(context.msg, line, replies, { passThrough, mentions });
    let quotedMsg = null;
    if (pipe?.sources) {
        const runStage = async (stage, capture, quoted) => {
            const named = await namesForCommand(stage.command, { msg, args: stage.args ?? '', quotedMsg: quoted });
            return handlerFor(stage.command)?.({
                ...context, msg: capture, args: named.args, opts: commandReadOptions(stage.command, stage.args ?? ''), quotedMsg: named.quotedMsg
            });
        };
        const fed = await runSources(pipe.sources, { msg, quotedMsg: null, run: runStage, last: pipe.resolved.command });
        if (fed.error) return fail(fed.error);
        quotedMsg = fed.quoted;
    }
    const last = pipe?.resolved ?? resolved;
    const args = last.args ?? line.slice(line.split(/\s+/, 1)[0].length).trim();

    if (resolved.text) {
        await textRunAlias(msg, { ...resolved, quiet: true }, {
            chatId: context.chatId, chatName: context.chatName, isGroup: context.isGroup,
            who: {
                level: context.level, admin: true, canUse: () => true, senderContact: context.senderContact,
                senderName: context.senderName, senderNumber: context.senderNumber
            }
        });
    } else {
        const handler = handlerFor(last.command);
        if (!handler) return fail(t('adm.batch.notImplemented', { cmd: last.command.cmd }));
        const named = await namesForCommand(last.command, { msg, args, quotedMsg });
        await handler({ ...context, msg, args: named.args, opts: commandReadOptions(last.command, args), quotedMsg: named.quotedMsg });
    }

    const answers = replies.filter(r => r !== null);
    return { ok: !answers.some(r => r.startsWith('❌') || r.startsWith('⚠️')), answers };
}

const top = (line) => summarizeText(line.replace(/\s+/g, ' '), 50);

async function cmdBatch(context) {
    const { msg, args, quotedMsg } = context;
    const { options: optionsAlt, text: typed } = readOptions(args);
    const textAlt = typed || (quotedMsg?.body ?? '').trim();

    if (!textAlt) {
        await msg.reply(commandUsage('/batch'));
        return;
    }

    const { blocks, leftover: leftOver } = await separateBlocks(textAlt);
    if (!blocks.length) {
        await msg.reply(t('adm.batch.noCommand'));
        return;
    }
    if (blocks.length > MAX_BLOCKS) {
        await msg.reply(t('adm.batch.tooMany', { n: blocks.length, max: MAX_BLOCKS }));
        return;
    }

    const notice = leftOver ? t('adm.batch.ignored') : '';

    if (optionsAlt.dry) {
        const linesAlt = blocks.map((b, i) => `${i + 1}. ${top(b)}${b.includes('\n') ? t('adm.batch.extraLines', { n: b.split('\n').length - 1 }) : ''}`);
        await msg.reply(t('adm.batch.dry', { n: blocks.length, lines: linesAlt.join('\n'), notice }), undefined, WITHOUT_PREVIEW);
        return;
    }

    const linesAlt = [];
    const contents = []; // replies with a code block (e.g.: /ascii) come out whole, outside the summary
    let failures = 0;

    for (const [i, block] of blocks.entries()) {
        let r;
        try {
            r = await runBlock(block, context);
        } catch (err) {
            printError(`/batch: error in block ${i + 1}:`, err?.message || err);
            r = { ok: false, answers: [err?.message || String(err)] };
        }

        if (!r.ok) failures++;
        if (!r.ok && optionsAlt.quiet) printInfo(`/batch -quiet: block ${i + 1} failed (${top(block)}):`, r.answers.join(' | '));
        const reply = r.answers.filter(x => !x.includes('```')).join('\n').trim();
        contents.push(...r.answers.filter(x => x.includes('```')));
        const detail = reply ? `\n   ↳ ${summarizeText(reply.replace(/\n+/g, ' · '), MAX_REPLY)}` : '';
        linesAlt.push(`${r.ok ? '✅' : '❌'} ${i + 1} · ${top(block)}${detail}`);

        if (!r.ok && optionsAlt.stop) {
            if (i + 1 < blocks.length) linesAlt.push(t('adm.batch.stopped', { i: i + 1, rest: blocks.length - i - 1 }));
            break;
        }
    }

    // -quiet: without the summary (what the commands send outside the summary, like media, goes out the same)
    if (!optionsAlt.quiet) {
        const ok = blocks.length - failures;
        await msg.reply(t('adm.batch.summary', { ok, n: blocks.length, lines: linesAlt.join('\n'), notice }), undefined, WITHOUT_PREVIEW);
    }
    for (const c of contents) await msg.reply(c);
}

module.exports = { checkLine, cmdBatch, runBlock, separateBlocks };

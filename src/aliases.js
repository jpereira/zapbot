/*
 * Persistent shortcuts: the execution keeps the permissions of the target command.
 *
 * Two kinds, by what was saved:
 * command  "/crypto USD": runs the command, with the typed arguments at the end
 * text    "Orca: {/defi orca}\nPrjx: {/defi prjx}": as in /cron, each
 * {/command} runs and the reply goes in its place; a single message goes out
 */
const { dbAll, dbGet, dbReady } = require('./db');
const { commandsByPrefix, findCommand, resolveGroupInput } = require('./commands/base');
const { botConfig } = require('./botConfig');
const { roleMoreRestricted } = require('./roles');
const { findLineCommand, withTargets, commandsInText, assembleText } = require('./textCommands');
const { t } = require('./i18n');

const textIsAlias = (saved) => !saved.startsWith('/');


/*
 * Command alias parameters: $1, $2... take the typed arguments, in order.
 * The used ones leave the list and the leftover go to the end; a $N without an argument stays empty.
 * $@ (or $*) is all of them, in every place it appears (nothing is left over): in a /batch alias,
 * each line gets the whole text. ${@:-default} is the default when nothing was typed.
 */
// The phone keyboard swaps "--" for "—" (em dash): "${1:--l}" arrives as "${1:—l}". Inside the
// ${N:...} the dash works like the ":-" of the default plus the "-" of a value that starts with "-".
const fixDash = (text) => String(text).replace(/(\$\{[1-9]\d*:)[—–]/g, '$1--');

function applyParams(saved, args) {
    saved = fixDash(saved);
    const typed = args.split(/\s+/).filter(Boolean);
    const used = new Set();
    // $N or ${N:-default value} (the default applies when argument N was not typed)
    let all = false;
    const command = saved.replace(/\$(?:([1-9]\d*)|\{([1-9]\d*)(?::-([^}]*))?\}|([@*])|\{@(?::-([^}]*))?\})/g, (m, n1, n2, defaults, star, defaultsAll) => {
        if (star || m.startsWith('${@')) {
            all = true;
            return typed.join(' ') || defaultsAll || '';
        }
        const n = Number(n1 ?? n2);
        used.add(n - 1);
        return typed[n - 1] ?? defaults ?? '';
    }).trim();
    if (all) return { command, leftovers: '' };
    // Without $N, what is left is the typed text as it came (line breaks stay, e.g. in /notes)
    if (!used.size) return { command, leftovers: args };
    return { command, leftovers: typed.filter((_, i) => !used.has(i)).join(' ') };
}

// Is the name a command or a saved alias (exact, no completing from the start)?
async function isCommandOrAlias(name) {
    if (findCommand(name)) return true;
    await dbReady;
    return Boolean(await dbGet('SELECT 1 FROM command_aliases WHERE name = ?', [name]));
}

async function resolveAlias(text) {
    const grouped = resolveGroupInput(text);
    if (grouped) return grouped;
    const [name] = text.trim().split(/\s+/);
    const args = text.trim().slice(name.length).trim();
    const command = findCommand(name);
    if (command) return { command: await withTargets(command, args), args };
    await dbReady;
    const alias = await dbGet('SELECT * FROM command_aliases WHERE name = ?', [name]);
    if (!alias) return byPrefix(name, args);
    return resolveSaved(alias, name, args);
}

// A saved alias (the database row) already found: text or command with the $Ns applied
async function resolveSaved(alias, name, args) {
    /*
     * Text alias: a fake command with the alias name, for the flow
     * normal (bot off, flood); the permissions are those of each {/command}
     * (targets), and those that no longer exist are left out (they come out as ⚠️).
     */
    if (textIsAlias(alias.command)) {
        const foundAlt4 = await Promise.all(commandsInText(alias.command).map(c => findLineCommand(c.line)));
        const targets = foundAlt4.map(a => a?.command).filter(Boolean);
        return {
            command: { cmd: name, role: roleMoreRestricted(targets.map(c => c.role)), targets: targets.map(c => c.cmd) },
            alias: name, text: alias.command, args, quiet: Boolean(alias.quiet), ownerOnly: Boolean(alias.owner_only)
        };
    }

    const { command, leftovers } = applyParams(alias.command, args);
    const grouped = resolveGroupInput(command);
    const [destination] = command.split(/\s+/);
    const target = grouped ? grouped.command : findCommand(destination);
    if (!target) return null;
    const argsFinal = [grouped?.args ?? command.slice(destination.length).trim(), leftovers].filter(Boolean).join(' ');
    return {
        command: await withTargets(target, argsFinal), alias: name, destination, args: argsFinal,
        quiet: Boolean(alias.quiet), ownerOnly: Boolean(alias.owner_only)
    };
}

/*
 * Neither a command nor an alias: the start of a command or a saved alias (/wa, /watc
 * → /watch). A single candidate runs; more than one comes back as "candidates" for the bot to list.
 */
async function byPrefix(name, args) {
    const start = name.toLowerCase();
    const commands = commandsByPrefix(start);
    const names = new Set(commands.flatMap(c => [c.cmd, ...(c.aliases ?? [])]));
    const saved = (await dbAll('SELECT * FROM command_aliases WHERE substr(name, 1, ?) = ? ORDER BY name',
        [start.length, start])).filter(a => !names.has(a.name));

    if (commands.length + saved.length === 1) {
        if (commands.length) return { command: commands[0], args, prefix: name };
        const r = await resolveSaved(saved[0], saved[0].name, args);
        return r && { ...r, prefix: name };
    }
    // Each alias enters with the target's permissions (targets), so the bot filters the list
    const deAlias = (await Promise.all(saved.map(async a => {
        const c = (await resolveSaved(a, a.name, ''))?.command;
        return c && { ...c, cmd: a.name, targets: c.targets ?? [c.cmd], ownerOnly: Boolean(a.owner_only) };
    }))).filter(Boolean);
    const possible = [...commands, ...deAlias];
    return possible.length ? { candidates: possible } : null;
}

/*
 * Runs a text alias in the chat where it was called, with the permissions of whoever
 * called, and replies a single message (and the media, afterward).
 */
async function textRunAlias(msg, resolved, { chatId, chatName, isGroup, who }) {
    const commands = commandsInText(resolved.text).map(c => c.line);
    if (!resolved.quiet) await msg.reply(`🔗 Alias ${resolved.alias} -> ${commands.join(', ')}`, undefined, { linkPreview: false });

    const { text, mediaItems: mediaList } = await assembleText(resolved.text,
        { chat_id: chatId, chat_name: chatName, is_group: isGroup }, { where: '/alias', who });

    if (text) await msg.reply(text);
    for (const { content, options } of mediaList) await msg.reply(content, undefined, { caption: options?.caption });
}

// The aliases whose every target (the command, or each {/command} of the text) the `can` accepts, by name.
// A private alias (-private) is the owner's: only with `owner` it is in the list.
async function aliasesFor(can = () => true, { owner = false } = {}) {
    await dbReady;
    const everyValue = await dbAll('SELECT * FROM command_aliases ORDER BY name');
    const aliases = [];
    for (const a of everyValue) {
        if (a.owner_only && !owner) continue;
        // The destination or the text's {/command}s (which may be other aliases)
        const lines = textIsAlias(a.command) ? commandsInText(a.command).map(c => c.line) : [a.command];
        // The disabled ones too (the alias stays listed); an alias inside the text counts by its target
        const targets = await Promise.all(lines.map(async line => {
            const name = line.split(/\s+/, 1)[0].toLowerCase();
            return botConfig.commands.find(c => c.cmd === name || c.aliases?.includes(name))
                ?? (await findLineCommand(line))?.command;
        }));
        if (targets.length && targets.every(target => target && can(target))) aliases.push({ ...a, targets: targets.map(c => c.cmd) });
    }
    return aliases;
}

async function listAliases(msg, can = () => true) {
    const aliases = await aliasesFor(can, { owner: Boolean(msg.fromMe) });
    await msg.reply(aliases.length
        ? `${t('adm.alias.list', { n: aliases.length })}\n\n` + aliases.map(aliasBlock).join('\n\n') + t('adm.alias.tips')
        : t('adm.alias.none'), undefined, { linkPreview: false });
}

// The name in bold (🔇 if quiet, 🔒 if private), the description and the destination; the text with {/command} goes on
// across several lines. /help shows the same block of the user's aliases without the marks ({ marks: false })
function aliasBlock(a, { marks = true } = {}) {
    const [first, ...rest] = String(a.command).split('\n');
    return [
        `*${a.name}*${marks && a.quiet ? ' 🔇' : ''}${marks && a.owner_only ? ' 🔒' : ''}`,
        a.description && `📝 ${a.description}`,
        `→ ${first}`,
        ...rest.map(l => `   ${l}`)
    ].filter(Boolean).join('\n');
}

module.exports = { applyParams, fixDash, aliasBlock, aliasesFor, textIsAlias, isCommandOrAlias, textRunAlias, listAliases, resolveAlias };

/*
 * What the syntax highlight of the web (cmdHighlight, in app.js) needs to tell a right command from a wrong one: every
 * command (with its aliases and options, -help included), the /g.* ones of the groups and the /alias shortcuts.
 *
 *   syntaxVocabulary()   { commands: { '/notes': { opts: ['add', 'a', ...], disabled }, ... }, aliases: { '/n': '/notes' } }
 */

const { botConfig } = require('../botConfig');
const { groupCommands } = require('../commands/groupNamespace');
const { dbAll } = require('../db');
const { getSetting } = require('../settings');

async function syntaxVocabulary() {
    const disabled = new Set(getSetting('commands.disabled'));
    const commands = {};
    const aliases = {};
    const add = (c) => {
        const opts = ['help', 'h', ...(c.cmd_opts ?? c.source?.cmd_opts ?? []).flatMap(o => o.opts ?? [])];
        commands[c.cmd] = { opts: [...new Set(opts)], disabled: disabled.has(c.cmd) };
        for (const a of c.aliases ?? []) aliases[a] = c.cmd;
    };
    for (const c of botConfig.commands) add(c);
    for (const c of groupCommands(botConfig.commands)) add(c);
    // the /alias shortcuts: a command of their own (what they run is checked where they are written)
    for (const { name } of await dbAll('SELECT name FROM command_aliases')) {
        const cmd = name.startsWith('/') ? name : `/${name}`;
        if (!commands[cmd]) commands[cmd] = { opts: [], shortcut: true, anyOption: true };
    }
    return { commands, aliases };
}

module.exports = { syntaxVocabulary };

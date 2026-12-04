/*
 * Flood protection: a non-admin repeats the same command (the aliases
 * count as it) at most bot.flood.maxCommandRepeated times in
 * bot.flood.intervalCommand seconds. Over it: the bot warns once and ignores everything
 * of that person until the interval ends. It stays in memory: a restart resets it.
 */

const { getSetting } = require('./settings');

const MAX_TRACKED = 4096;
const uses = new Map();         // who → { commands, last }
const blocked = new Map();   // who → until when the bot ignores them

/**
 * @param {string} who     the phone (or id) of who sent it
 * @param {string} command  o name principal (/crypto)
 * @returns {{ allowed: boolean, notify?: boolean, seconds?: number }}
 * notify: just went over the limit (the notice goes out only once)
 */
function checkFlood(who, command, now = Date.now()) {
    const max = getSetting('bot.flood.maxCommandRepeated');
    if (!max || !who) return { allowed: true };

    const seconds = getSetting('bot.flood.intervalCommand');
    const window = seconds * 1000;

    const until = blocked.get(who);
    if (until && now < until) return { allowed: false };
    blocked.delete(who);

    if (!uses.has(who) && uses.size + blocked.size >= MAX_TRACKED) {
        for (const [id, entry] of uses) {
            if (now - entry.last >= window) uses.delete(id);
        }
        for (const [id, expiry] of blocked) {
            if (expiry <= now) blocked.delete(id);
        }
        if (uses.size + blocked.size >= MAX_TRACKED) return { allowed: false };
    }
    const entry = uses.get(who) ?? { commands: new Map(), last: now };
    entry.last = now;
    uses.set(who, entry);
    const commandTimes = entry.commands;
    const recent = (commandTimes.get(command) ?? []).filter(t => now - t < window);

    if (recent.length >= max) {
        blocked.set(who, now + window);
        uses.delete(who);
        return { allowed: false, notify: true, seconds };
    }

    recent.push(now);
    commandTimes.set(command, recent);
    return { allowed: true };
}

// Forgets everything (the tests start from zero)
function cleanFlood() {
    uses.clear();
    blocked.clear();
}

module.exports = {
    cleanFlood,
    checkFlood
};

/*
 * Polls: record of the polls and votes ('vote_update' event) and the /poll -r scoreboard.
 */

const { client } = require('./client');
const { contactName, resolveLidToPhone } = require('./contacts');
const { dbAll, dbGet, dbReady, dbRun } = require('./db');
const { printError, printInfo } = require('./log');
const { t } = require('./i18n');
const { formatData } = require('./util/format');

/*
 * WhatsApp only delivers the votes to whoever created the poll: the bot sees the votes
 * of your account's polls (those from /poll and those you create on the phone).
 * Each 'vote_update' brings the CURRENT choice of whoever voted (empty list = withdrew
 * the vote), so the vote is stored over the previous one.
 */

// Saves the poll, if it does not exist yet (coming from /poll or from the first vote)
async function registerPoll({ id, chatId, chatName = null, question, options, multi = false, createdAt: createdIn = Date.now() }) {
    await dbReady;
    await dbRun(
        `INSERT OR IGNORE INTO polls (id, chat_id, chat_name, question, options, multi, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, chatId, chatName, question, JSON.stringify(options), multi ? 1 : 0, createdIn]
    );
}

// Name of who voted: their profile, the contact or the number
async function voterName(voter) {
    if (voter === client.info.wid._serialized) return client.info.pushname || t('grp.poll.you');

    const jid = voter.endsWith('@lid') ? (await resolveLidToPhone(voter)) || voter : voter;
    const contact = await client.getContactById(jid).catch(() => null);
    return contactName(contact) || jid.split('@')[0];
}

client.on('vote_update', async (vote) => {
    try {
        const poll = vote.parentMessage;
        const pollId = poll?.id?._serialized;
        if (!pollId || !vote.voter) return;

        const chatId = poll.id.remote;
        const chat = await client.getChatById(chatId).catch(() => null);

        await registerPoll({
            id: pollId,
            chatId,
            chatName: chat?.name ?? null,
            question: poll.pollName ?? '',
            options: (poll.pollOptions ?? []).map(o => o.name),
            multi: poll.allowMultipleAnswers ?? false,
            createdAt: (poll.timestamp ?? 0) * 1000 || Date.now()
        });

        const choices = (vote.selectedOptions ?? []).map(o => o.name);

        if (!choices.length) {
            await dbRun('DELETE FROM poll_votes WHERE poll_id = ? AND voter = ?', [pollId, vote.voter]);
            return;
        }

        await dbRun(
            `INSERT INTO poll_votes (poll_id, voter, voter_name, options, voted_at) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(poll_id, voter) DO UPDATE SET
                voter_name = excluded.voter_name, options = excluded.options, voted_at = excluded.voted_at`,
            [pollId, vote.voter, await voterName(vote.voter), JSON.stringify(choices), vote.interractedAtTs || Date.now()]
        );

        printInfo(`Poll "${poll.pollName}": vote from ${vote.voter} (${choices.join(', ')})`);
    } catch (err) {
        printError('Error recording the vote:', err.message);
    }
});

const bar = (fraction) => '█'.repeat(Math.round(fraction * 10)) || '▏';

/**
 * A poll's scoreboard: the replied one (pollId) or the chat's most recent.
 * @returns {Promise<string>}
 */
async function pollScoreboard({ chatIds, pollId = null }) {
    await dbReady;

    const poll = pollId
        ? await dbGet('SELECT * FROM polls WHERE id = ?', [pollId])
        : await dbGet(
            `SELECT * FROM polls WHERE chat_id IN (${chatIds.map(() => '?').join(', ')})
              ORDER BY created_at DESC, rowid DESC LIMIT 1`, chatIds);

    if (!poll) {
        return pollId
            ? t('grp.poll.noVotes')
            : t('grp.poll.none');
    }

    const votes = await dbAll('SELECT voter_name, options FROM poll_votes WHERE poll_id = ? ORDER BY voted_at, rowid', [poll.id]);
    const options = JSON.parse(poll.options);
    const byOption = new Map(options.map(o => [o, []]));

    for (const v of votes) {
        for (const o of JSON.parse(v.options)) {
            if (!byOption.has(o)) byOption.set(o, []);
            byOption.get(o).push(v.voter_name);
        }
    }

    const totalVotes = [...byOption.values()].reduce((s, l) => s + l.length, 0);
    const ranking = [...byOption.entries()].sort((a, b) => b[1].length - a[1].length);
    const leader = ranking[0]?.[1].length ?? 0;

    let text = t('grp.poll.result', {
        question: poll.question,
        votes: t('grp.poll.votes', { n: totalVotes === 1 ? 1 : 2, count: totalVotes }),
        people: t('grp.poll.people', { n: votes.length === 1 ? 1 : 2, count: votes.length }),
        multi: poll.multi ? t('grp.poll.multi') : '',
        date: formatData(poll.created_at)
    });

    for (const [option, names] of ranking) {
        const pct = totalVotes ? Math.round((names.length / totalVotes) * 100) : 0;
        const icon = names.length && names.length === leader ? '🏆' : '▫️';
        text += `\n${icon} *${option}* — ${names.length} (${pct}%) ${bar(totalVotes ? names.length / totalVotes : 0)}`;
        if (names.length) text += `\n   _${names.join(', ')}_`;
    }

    if (!votes.length) text += '\n\n' + t('grp.poll.nobody');

    return text;
}

module.exports = {
    pollScoreboard,
    registerPoll
};

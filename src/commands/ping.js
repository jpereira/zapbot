/*
 * /ping: replies pong (is the bot alive?).
 */

async function cmdPing({ msg }) {
    await msg.reply('pong');
}

module.exports = {
    cmdPing
};

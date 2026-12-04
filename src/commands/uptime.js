/*
 * Comando /uptime e /version.
 */

const { state } = require('../state');
const { BOT_START_TIME } = require('../constants');
const { t } = require('../i18n');
const { getBotUptime } = require('../log');
const { versionWithCommit } = require('../version');

// Also serves /version: the banner already carries the version
async function cmdUptime({ msg }) {
    const connected = state.authenticatedAt ? getBotUptime(state.authenticatedAt) : t('uptime.notConnected');

    await msg.reply(
        t('uptime.text', { version: versionWithCommit(), online: getBotUptime(BOT_START_TIME), connected })
    );
}

module.exports = {
    cmdUptime
};

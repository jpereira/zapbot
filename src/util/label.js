/*
 * The label of this instance, to tell one bot from another (an admin one, say): zapbot.web.label, else
 * ZAPBOT_WEB_LABEL; none: the name of the Docker instance (ZAPBOT_INSTANCE), unless it is the default one (zapbot).
 * withSetting false: only the environment (at boot, before the database is read).
 */
function instanceLabel({ withSetting = true } = {}) {
    const setting = withSetting ? require('../settings').getSetting('zapbot.web.label') : '';
    const own = String(setting || process.env.ZAPBOT_WEB_LABEL || '').trim();
    if (own) return own.slice(0, 40);
    const instance = String(process.env.ZAPBOT_INSTANCE ?? '').trim();
    return instance && instance !== 'zapbot' ? instance.slice(0, 40) : '';
}

module.exports = { instanceLabel };

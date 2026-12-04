/*
 * The .env stores digits; the chat identifier only goes in on the send to WhatsApp.
 */
function normalizePhoneBot() {
    const value = process.env.PHONE_NUMBER;
    if (value === undefined) return '';

    // The suffix may contain numbers too: all of it stays outside.
    const number = value.split('@')[0].replace(/\D/g, '');
    process.env.PHONE_NUMBER = number;
    if (value !== number) {
        require('./log').printInfo(
            '⚠️ PHONE_NUMBER ajustado: use somente DDI + DDD + número, ' +
            'sem sufixo, +, espaços ou traços. Ex.: PHONE_NUMBER=5521999999999. ' +
            'Continuando com o número limpo.'
        );
    }
    return number;
}

function phoneBotJid() {
    const number = normalizePhoneBot();
    return number ? `${number}@c.us` : '';
}

module.exports = { normalizePhoneBot, phoneBotJid };

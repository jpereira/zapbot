/*
 * Mask only in the presentation: recipients and stored data remain intact.
 */
function maskPhones(text) {
    return String(text).replace(
        /(^|[^\w])(\+?\d{10,15})(?!\d|@(?!c\.us\b))/g,
        (_, before, phone) => {
            const number = phone.replace(/^\+/, '');
            return before + (phone.startsWith('+') ? '+' : '') +
                number.slice(0, 5) + '****' + number.slice(-2);
        }
    );
}

function removeOptionMask(args) {
    return args.replace(/"[^"]*"|'[^']*'|\/(?:\\.|[^/\\])*\/|(^|\s)-(?:mask|m)(?=\s|$)/g,
        (snippet, separator) => separator === undefined ? snippet : separator).trim();
}

module.exports = { maskPhones, removeOptionMask };

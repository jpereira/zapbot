/*
 * vCard 3.0 (what Android and iPhone import): one card per contact, with the embedded photo.
 * The UID is fixed (derived from the phone), so re-importing the same file updates the contact
 * instead of duplicating it, when the device matches by UID.
 */

const CRLF = '\r\n';

// Escapes the value of a text field (RFC 2426)
const esc = (s) => String(s ?? '')
    .replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

// Lines over 75 characters continue on the next one, which starts with a space
function double(line) {
    if (line.length <= 75) return line;
    const parts = [line.slice(0, 75)];
    for (let i = 75; i < line.length; i += 74) parts.push(' ' + line.slice(i, i + 74));
    return parts.join(CRLF);
}

/**
 * @param {object} c
 * @param {string} c.phone  digits only, with the country code
 * @param {string} c.name
 * @param {string} [c.note]  the WhatsApp "about" (becomes NOTE)
 * @param {string} [c.company]
 * @param {Buffer} [c.photo]    JPEG
 * @param {number} [c.when]  ms (REV)
 */
function assembleVcard({ phone, name, note: message, company, photo, when = Date.now() }) {
    const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `UID:zapbot-${phone}`,
        `FN:${esc(name)}`,
        `N:;${esc(name)};;;`,
        `TEL;TYPE=CELL:+${phone}`
    ];
    if (company) lines.push(`ORG:${esc(company)}`);
    if (message) lines.push(`NOTE:${esc(message)}`);
    if (photo?.length) lines.push(`PHOTO;ENCODING=b;TYPE=JPEG:${photo.toString('base64')}`);
    lines.push(`REV:${new Date(when).toISOString().replace(/\.\d+Z$/, 'Z')}`, 'END:VCARD');
    return lines.map(double).join(CRLF) + CRLF;
}

module.exports = { assembleVcard };

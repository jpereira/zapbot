/*
 * /qr command: generates and reads QR Codes.
 * /qr <text>            → the QR Code of the text (without text: the replied message's)
 * /qr -decode            → reads the QR Code of an image (replied, or the photo with the caption)
 * /qr (without text, replying to a photo, or the photo with the /qr caption) → the same as /qr -decode
 */

const jsQR = require('jsqr');
const qrcode = require('qrcode');
const sharp = require('sharp');
const { MessageMedia } = require('whatsapp-web.js');

const { isPhoto } = require('./openaiCommon');
const { t } = require('../i18n');
const { commandUsage } = require('./base');
const { printError } = require('../log');

const MAX_CHARACTERS = 1000;
const SIDE_MAX = 1600; // a QR Code photo does not need more

// The command text without the mode option (preserves the line breaks of what was typed)
const withoutMode = (args) => args.replace(/(^|\s)-(?:decode|d)(?=\s|$)/g, ' ').trim();

async function generate({ msg, args, quotedMsg }) {
    const text = withoutMode(args) || String(quotedMsg?.body ?? '').trim();
    if (!text) {
        await msg.reply(commandUsage('/qr'));
        return;
    }
    if (text.length > MAX_CHARACTERS) {
        await msg.reply(t('qr.tooLong', { n: text.length, max: MAX_CHARACTERS }));
        return;
    }

    const png = await qrcode.toBuffer(text, { type: 'png', width: 512, margin: 2 });
    await msg.reply(new MessageMedia('image/png', png.toString('base64'), 'qrcode.png'));
}

/**
 * An image's QR Code text (null: found none).
 * @param {Buffer} image
 */
async function readQr(image) {
    const { data, info } = await sharp(image)
        .resize({ width: SIDE_MAX, height: SIDE_MAX, fit: 'inside', withoutEnlargement: true })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null;
}

async function read({ msg, quotedMsg }) {
    const origin = [quotedMsg, msg].find(isPhoto);
    if (!origin) {
        await msg.reply(t('qr.decodeUsage'));
        return;
    }

    const media = await origin.downloadMedia().catch(() => null);
    if (!media?.data) {
        await msg.reply(t('qr.download'));
        return;
    }

    try {
        const text = await readQr(Buffer.from(media.data, 'base64'));
        // The 📱 in front also guarantees the reply never starts with "/" (see markSentByBot)
        await msg.reply(text ? `📱 ${text}` : t('qr.notFound'));
    } catch (err) {
        printError('/qr: could not read the image:', err.message);
        await msg.reply(t('qr.notFound'));
    }
}

// Without -decode, the photo with no typed text is also read: replying to a QR Code with /qr already decodes
const cmdQr = (ctx) => {
    const soAPhoto = !withoutMode(ctx.args ?? '') && [ctx.quotedMsg, ctx.msg].some(isPhoto);
    return ctx.opts?.given.has('decode') || soAPhoto ? read(ctx) : generate(ctx);
};

module.exports = { cmdQr, readQr };

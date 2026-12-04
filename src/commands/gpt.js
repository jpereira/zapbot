/*
 * Comando /gpt.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { MessageMedia } = require('whatsapp-web.js');

const { completeNotice } = require('../client');
const { commandUsage } = require('./base');
const { drawImage: draw } = require('./draw');
const { imagesContext, textReadProfile, readProfileImplicit, resolveProfiles } = require('./profileInAi');
const {
    AUDIO_MODEL, VOICE_MODEL, SO_OWNER_GENERATE, GPT_USES, QUESTION_USAGE, notifyProcessing, isPhoto,
    modelError, messageImage, replyConsumption, withoutOption, swapModel
} = require('./openaiCommon');
const { TMP_DIR } = require('../constants');
const { CHATGPT, engineProcessing, withEngineTip } = require('../engines');
const { adjustVoice, joinVoices, readVoiceOptions, splitSpeech } = require('../ttsVoice');
const { printError } = require('../log');
const { speakLocal } = require('../ttsLocal');
const { mixBeat } = require('../ttsMix');
const { language, t } = require('../i18n');
const { speakable } = require('../util/speech');
const { unescape } = require('../util/format');
const {
    WITHOUT_KEY, updatePrices, keyAdminOpenAi, keyOpenAi, queryConsumption, queryCosts, queryLimits, queryServices, errorOpenAi,
    measureConsumption, askOnChat, consumptionFooter, synthesizeVoice, transcribeAudio, VOICE_MAX_CHARACTERS
} = require('../openaiChat');
const { getSetting } = require('../settings');
const { captureOutput } = require('../util/processes');

/*
 * /gpt: asks ChatGPT (the call and the errors live in openaiChat.js).
 */
const GPT_INSTRUCTIONS = () => t('gpt.instructions');

const PHOTO_QUESTION = () => t('gpt.describePhoto');

// Number and money in the language format (pt-BR: 1.234,50; en-US: 1,234.50)
const loc = () => (language() === 'pt_BR' ? 'pt-BR' : 'en-US');
const fmtInA = (n) => Number(n).toLocaleString(loc());

/*
 * The replied document: plain text (txt, md, csv, json, code...) and PDF (through pdftotext). The content
 * goes to the chat as text, after the question. Other formats (docx, xlsx...) are not read.
 */
const DOC_MAX_BYTES = 10 * 1024 * 1024;
const DOC_MAX_CHARACTERS = 60000;
const TEXT_DOC_TYPES = /^(text\/|application\/(json|xml|x-yaml|yaml|javascript|x-sh|sql|csv))/i;
const TEXT_DOC_EXTENSIONS = /\.(txt|md|csv|tsv|json|xml|ya?ml|log|ini|conf|sh|js|ts|py|rb|go|rs|c|h|cpp|java|sql|html?|css)$/i;

/**
 * @returns {Promise<null | { document: { name: string, text: string } } | { error: string }>}
 * null: the replied message is not a document
 */
async function replyDocument(quotedMsg) {
    if (!quotedMsg?.hasMedia || quotedMsg.type !== 'document') return null;

    const media = await quotedMsg.downloadMedia().catch(() => null);
    if (!media?.data) return { error: t('gpt.docDownload') };
    if (media.data.length * 0.75 > DOC_MAX_BYTES) {
        return { error: t('gpt.docTooBig', { mb: DOC_MAX_BYTES / 1024 / 1024 }) };
    }

    const name = media.filename || t('gpt.docName');
    const type = String(media.mimetype).split(';')[0].trim().toLowerCase();
    const bytes = Buffer.from(media.data, 'base64');
    let text;

    if (type === 'application/pdf' || /\.pdf$/i.test(name)) {
        const folder = path.join(TMP_DIR, `doc-${crypto.randomBytes(6).toString('hex')}`);
        fs.mkdirSync(folder, { recursive: true });
        try {
            const file = path.join(folder, 'doc.pdf');
            fs.writeFileSync(file, bytes);
            text = await captureOutput('pdftotext', ['-layout', file, '-'], 60_000);
        } catch {
            return { error: t('gpt.pdfRead') };
        } finally {
            fs.rmSync(folder, { recursive: true, force: true });
        }
    } else if (TEXT_DOC_TYPES.test(type) || TEXT_DOC_EXTENSIONS.test(name)) {
        text = bytes.toString('utf8');
    } else {
        return { error: t('gpt.docType', { type: type || name }) };
    }

    text = text.trim();
    if (!text) return { error: t('gpt.docEmpty') };
    return { document: { name, text: text.slice(0, DOC_MAX_CHARACTERS) } };
}

// The replied audio: the right extension for OpenAI (the format comes from the file name) and its ceiling
const AUDIO_EXTENSIONS = {
    'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a',
    'audio/m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/flac': 'flac'
};
const AUDIO_MAX_BYTES = 25 * 1024 * 1024;

/**
 * The replied message's audio (audio or voice note), downloaded as base64.
 * @returns {Promise<null | { audio: { file: string, mimetype: string, data: string } } | { error: string }>}
 * null: the replied message is not audio
 */
async function replyAudio(quotedMsg) {
    if (!quotedMsg?.hasMedia || !['audio', 'ptt'].includes(quotedMsg.type)) return null;

    const media = await quotedMsg.downloadMedia().catch(() => null);
    if (!media?.data) return { error: t('gpt.audioDownload') };

    // "audio/ogg; codecs=opus" (the WhatsApp voice note) → "audio/ogg"
    const type = String(media.mimetype).split(';')[0].trim().toLowerCase();
    const extension = AUDIO_EXTENSIONS[type];
    if (!extension) {
        return { error: t('gpt.audioFormat', { type, formats: [...new Set(Object.values(AUDIO_EXTENSIONS))].join(', ') }) };
    }
    if (media.data.length * 0.75 > AUDIO_MAX_BYTES) {
        return { error: t('gpt.audioTooBig', { mb: AUDIO_MAX_BYTES / 1024 / 1024 }) };
    }
    return { audio: { file: `audio.${extension}`, mimetype: type, data: media.data } };
}

// "now transcreva isso", "transcreve", "now transcribe this": it is only the transcription (no question for the chat)
const soTranscribe = (args) => !args.trim() ||
    (/^((agora|now)\s+)?(transcrev|transcrib)\w*/i.test(args.trim()) && args.trim().split(/\s+/).length <= 6);

/*
 * Replying to an audio: transcribes (v1/audio/transcriptions). Without a question, or just "transcreva", replies the
 * transcription; with another question ("resuma", "traduza para o inglês"), sends the transcription along to the chat.
 */
async function replyOnAudio(msg, { audio, error }, args, quiet) {
    if (error) {
        await msg.reply(error);
        return;
    }

    const notice = await msg.reply(engineProcessing('gpt', CHATGPT), null, { linkPreview: false });
    let transcribing = true;
    try {
        const transcription = await transcribeAudio({ cmd: '/gpt', audio });
        transcribing = false;
        if (!transcription) {
            await completeNotice(msg, notice, t('gpt.noSpeech'));
            return;
        }
        if (soTranscribe(args)) {
            await completeNotice(msg, notice, `${withEngineTip(t('gpt.transcription', { text: transcription }), 'stt', CHATGPT, { quiet, command: 'gpt' })}${await consumptionFooter()}`);
            return;
        }

        const reply = await askOnChat({
            cmd: '/gpt', system: GPT_INSTRUCTIONS(), text: t('gpt.audioPrompt', { question: args.trim(), transcription })
        });
        await completeNotice(msg, notice, `${withEngineTip(`🤖 ${reply}`, 'gpt', CHATGPT, { quiet })}${await consumptionFooter()}`);
    } catch (err) {
        await completeNotice(msg, notice, (transcribing && await modelError(err, AUDIO_MODEL, '/gpt')) || errorOpenAi(err, '/gpt'));
    }
}

/*
 * What /gpt -voice speaks from the replied message: its text or, if it is audio, the transcription.
 * @returns {Promise<{ text?: string, error?: string }>}  without text: there is nothing to speak in the reply
 */
async function contentForTalk(quotedMsg, cmd = '/gpt') {
    const audio = await replyAudio(quotedMsg);
    // a text to be spoken: without what a voice should not read (emoji, links, marks, a phone, a WhatsApp id)
    if (!audio) return { text: speakable(String(quotedMsg?.body ?? '').trim()) };
    if (audio.error) return { error: audio.error };

    try {
        const transcription = await transcribeAudio({ cmd, audio: audio.audio });
        return transcription ? { text: transcription } : { error: t('gpt.noSpeech') };
    } catch (err) {
        return { error: (await modelError(err, AUDIO_MODEL, cmd)) || errorOpenAi(err, cmd) };
    }
}

/*
 * /gpt -voice [text]: the voice of the text (v1/audio/speech), robot by default, in a voice note. Without
 * typed text, speaks the replied message's.
 */
// ChatGPT's voice takes up to VOICE_MAX_CHARACTERS: a longer text goes in parts, one request each, in order
async function speakParts(text, synthesize) {
    const buffers = [];
    for (const part of splitSpeech(text, VOICE_MAX_CHARACTERS)) buffers.push(await synthesize(part));
    return buffers;
}

async function talkText(msg, args, quotedMsg, cmd = '/gpt', { local = false, quiet = false, voice = null, beat = null } = {}) {
    const typed = unescape(args.replace(/(^|\s)-(?:voice|v)(?=\s|$)/, '').trim());
    let text = typed;
    let style = null;

    // Replying to a text (or an audio, which is transcribed): in /gpt -voice, what was typed is the speech style
    // ("/gpt -voice speak like a metallic robot") and the replied content is what is spoken.
    // In /tts, typed text always wins: the reply is only read when nothing was typed.
    const replied = cmd === '/tts' && typed ? {} : await contentForTalk(quotedMsg, cmd);
    if (replied.error) {
        await msg.reply(replied.error);
        return;
    }
    if (replied.text) {
        text = replied.text;
        style = typed || null;
    }

    if (!text) {
        await msg.reply(cmd === '/tts' ? commandUsage('/tts') : t('gpt.voiceUsage'));
        return;
    }
    // The whole text: tts.maxChars (the local voice speaks it all; ChatGPT, in parts of the API limit, joined)
    const maxChars = getSetting('tts.maxChars');
    if (text.length > maxChars) {
        await msg.reply(t('gpt.voiceTooLong', { n: text.length, max: maxChars }));
        return;
    }

    const engine = local ? 'Piper' : CHATGPT;
    // -quiet: no "generating..." notice and no "audio below": only the voice note
    const notice = quiet ? null : await msg.reply(engineProcessing('tts', engine), null, { linkPreview: false });
    try {
        const settings = voice ?? readVoiceOptions(null, local ? 'local' : 'gpt');
        let spoken = local
            ? await speakLocal(text, settings)
            : await adjustVoice(await joinVoices(await speakParts(text, (part) =>
                synthesizeVoice({ cmd, text: part, style, voice: settings.voice, speed: settings.speed }))), settings);
        if (beat) spoken = await mixBeat(spoken, beat); // /tts -beat: the beat under the voice
        if (!quiet) await completeNotice(msg, notice, withEngineTip(t('gpt.voiceBelow'), 'tts', engine, { sep: '\n', command: cmd.slice(1) }));
        await msg.reply(new MessageMedia('audio/ogg; codecs=opus', spoken.toString('base64'), 'voz.ogg'), null, { sendAudioAsVoice: true });
        if (!local) await replyConsumption(msg);
    } catch (err) {
        printError(`${cmd}:`, err.message);
        await completeNotice(msg, notice, local ? t('tts.localFailed', { error: err.message }) : (await modelError(err, VOICE_MODEL, cmd)) || errorOpenAi(err, cmd));
    }
}

/*
 * /gpt -img [request] and /gpt -gif [request]: create an image and an animated GIF, like /draw and
 * /draw -gif (src/commands/draw.js). Both cost money, so they are owner and admins only.
 */

// "gere um gif animado de ...", "faça uma animação...": the GIF request without -gif (only when replying to a photo)
const ASKED_GIF = /\b(gif|anima[çc][ãa]o|animation|animad[oa]|animated|v[ií]deo|video)\b/i;
const CREATE_VERB = /\b(ger[ae]r?|cri[ae]r?|fa[çc]a|fazer|faz|anim[ae]r?|transform\w*|generate|create|make|animate)\b/i;
const asksGif = (text) => ASKED_GIF.test(text) && CREATE_VERB.test(text);

// -img and -gif are those of /draw (desenhar() is a single one): here only the request text and the usage message
const gptDraw = (msg, args, quotedMsg, { option, gif, profiles = [], noRequest: withoutRequest, quiet }) =>
    draw({ msg, cmd: '/gpt', request: withoutOption(args, option), quotedMsg, gif, profiles, noRequest: withoutRequest, quiet });

const DAYS_DEFAULT = 7;
const DAYS_MAX = 31;

const sum = () => ({ input: 0, output: 0, cache: 0, requests: 0 });
const tokens = (x) => x.input + x.output;
const summary = (x) => `${fmtInA(tokens(x))} tokens · ${fmtInA(x.requests)} req`;

// Dollars: cents, or 4 decimals when it is less than 1 cent ($0,0012)
const usd = (v) => `$${v.toLocaleString(loc(), v === 0 || v >= 0.01
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

const sumCosts = (buckets) => buckets.reduce((t, b) => t + (b.results ?? []).reduce((s, r) => s + Number(r.amount?.value ?? 0), 0), 0);
const dateShort = (start) => new Date(start * 1000).toISOString().slice(5, 10).split('-').reverse().join('/');

// The usage of images, voice, transcription and embeddings (whatever did not come or is zero does not show)
function servicesLines(services) {
    const sum = (buckets, field) => (buckets ?? []).reduce((t, b) => t + (b.results ?? []).reduce((s, r) => s + (r[field] ?? 0), 0), 0);
    const defs = [
        ['images', t('gpt.svcImages'), 'images', t('gpt.unitImages')],
        ['audio_speeches', t('gpt.svcVoice'), 'characters', t('gpt.unitChars')],
        ['audio_transcriptions', t('gpt.svcTranscription'), 'seconds', t('gpt.unitAudio')],
        ['embeddings', '🧬 Embeddings', 'input_tokens', 'tokens']
    ];
    return defs.flatMap(([name, label, field, unit]) => {
        const req = sum(services?.[name], 'num_model_requests');
        return req ? [`• ${label} · ${fmtInA(sum(services[name], field))} ${unit} · ${fmtInA(req)} req`] : [];
    });
}

/*
 * The Usage API buckets (+ the costs and the other uses) → the chat text: the money, the total, per day,
 * per model, per service. The costs and services are extras: without them, only the tokens.
 */
function consumptionText(buckets, days, { costs = null, services = null } = {}) {
    const total = sum();
    const byDay = new Map();
    const byModel = new Map();
    const accumulate = (map, key, r) => {
        const x = map.get(key) ?? sum();
        x.input += r.input_tokens ?? 0;
        x.output += r.output_tokens ?? 0;
        x.cache += r.input_cached_tokens ?? 0;
        x.requests += r.num_model_requests ?? 0;
        map.set(key, x);
    };

    for (const b of buckets) {
        for (const r of b.results ?? []) {
            accumulate(new Map([[0, total]]), 0, r);
            accumulate(byDay, b.start_time, r);
            accumulate(byModel, r.model ?? t('gpt.noModel'), r);
        }
    }

    // The period's costs (the item is "model, input"; the prefix is the model) per day and per model
    const period = costs ?? [];
    const costDay = new Map();
    const costItem = new Map();
    for (const b of period) {
        for (const r of b.results ?? []) {
            const v = Number(r.amount?.value ?? 0);
            costDay.set(b.start_time, (costDay.get(b.start_time) ?? 0) + v);
            const item = String(r.line_item ?? t('gpt.otherItem')).split(', ')[0];
            costItem.set(item, (costItem.get(item) ?? 0) + v);
        }
    }
    const withCost = costs !== null;
    const cost = (v) => (withCost ? ` · ${usd(v ?? 0)}` : '');

    const lines = [days === 1 ? t('gpt.usageTitleToday') : t('gpt.usageTitleDays', { days })];
    if (withCost) lines.push(t('gpt.spent', { value: usd(sumCosts(period)) }));
    lines.push(
        t('gpt.tokensLine', { total: fmtInA(tokens(total)), input: fmtInA(total.input), cache: fmtInA(total.cache), output: fmtInA(total.output) }),
        t('gpt.requests', { n: fmtInA(total.requests) })
    );

    if (byDay.size) {
        lines.push('', t('gpt.byDay'));
        for (const [day, x] of [...byDay].sort((a, b) => a[0] - b[0])) {
            lines.push(`• ${dateShort(day)} · ${summary(x)}${cost(costDay.get(day))}`);
        }
    }
    if (byModel.size) {
        lines.push('', t('gpt.byModel'));
        for (const [model, x] of [...byModel].sort((a, b) => tokens(b[1]) - tokens(a[1])).slice(0, 8)) {
            lines.push(`• ${model} · ${summary(x)}${cost(costItem.get(model))}`);
        }
    }

    // What was spent that is not chat (image, voice, transcription...): the cost items without a chat model
    const other = [...costItem].filter(([item, v]) => !byModel.has(item) && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const extras = servicesLines(services);
    if (other.length) {
        lines.push('', t('gpt.otherCosts'), ...other.map(([item, v]) => `• ${item} · ${usd(v)}`));
    }
    if (extras.length) lines.push('', t('gpt.otherUses'), ...extras);

    if (!byDay.size && !byModel.size && !extras.length) lines.push('', t('gpt.noUsage'));
    return lines.join('\n');
}

/*
 * The balance in dollars: $used/$total. The API does not report the balance, so the total is gpt.credit.total
 * (what was bought) and the used one is the spend since gpt.credit.since (without it, the last 180 days).
 */
function balanceText(used, total, since) {
    const remains = total - used;
    return t('gpt.balance', {
        used: usd(used),
        total: usd(total),
        left: remains >= 0 ? t('gpt.balanceLeft', { value: usd(remains) }) : t('gpt.balanceOver', { value: usd(-remains) }),
        period: since ? t('gpt.balanceSince', { data: since.split('-').reverse().join('/') }) : t('gpt.balance180')
    });
}

// The x-ratelimit-* headers → the chat text
function limitsText({ model, tokens: tk, requests: r }) {
    const line = (name, x) => (x.limit
        ? t('gpt.limitLine', { name, remaining: fmtInA(x.remaining ?? 0), limit: fmtInA(x.limit) }) +
            (x.resets ? t('gpt.limitReset', { resets: x.resets }) : '')
        : null);
    const lines = [line('tokens', tk), line(t('gpt.limitRequests'), r)].filter(Boolean);
    return [t('gpt.limitsTitle', { model }), ...(lines.length ? lines : [t('gpt.limitsNone')])].join('\n');
}

/*
 * /gpt -usage [days]: the consumption (Usage API, with the admin key) and the current limits (headers
 * of a minimal call, with the normal key). Only the owner and the admins (role in commands).
 */
async function showUsage(msg, daysTyped) {
    const days = daysTyped == null ? DAYS_DEFAULT : Number(daysTyped);
    if (!Number.isInteger(days) || days < 1 || days > DAYS_MAX) {
        await msg.reply(t('gpt.usageUsage', { max: DAYS_MAX, fallback: DAYS_DEFAULT }));
        return;
    }

    const withAdmin = Boolean(keyAdminOpenAi());
    const withKey = Boolean(keyOpenAi());
    if (!withAdmin && !withKey) {
        await msg.reply(`${WITHOUT_KEY('/gpt')}\n${t('gpt.adminKeyHint')}`);
        return;
    }

    const parts = [];

    if (withAdmin) {
        try {
            const total = getSetting('gpt.credit.total');
            const sinceData = getSetting('gpt.credit.since');
            const now = Math.floor(Date.now() / 1000);
            const startBalance = sinceData ? Math.floor(Date.parse(sinceData) / 1000) : now - 180 * 86400;

            // The usage is required (its error is the key's); the cost, the balance and the other uses are extras
            const [consumption, costs, balanceCosts, services] = await Promise.all([
                queryConsumption({ cmd: '/gpt', days }),
                queryCosts({ cmd: '/gpt', since: now - days * 86400 }).catch(() => null),
                total ? queryCosts({ cmd: '/gpt', since: startBalance }).catch(() => null) : null,
                queryServices({ cmd: '/gpt', days })
            ]);

            if (balanceCosts) parts.push(balanceText(sumCosts(balanceCosts), total, sinceData));
            parts.push(consumptionText(consumption.buckets, days, { costs, services }));
            if (!total && costs) {
                parts.push(t('gpt.creditHint'));
            }
        } catch (err) {
            const status = err.response?.status;
            const reason = err.response?.data?.error?.message ?? '';
            const scope = /api\.usage\.read/.test(reason);
            parts.push(status === 401 || status === 403
                ? t(scope ? 'gpt.adminRefusedScope' : 'gpt.adminRefused') + '\n' + t('gpt.adminRefusedHint')
                : errorOpenAi(err, '/gpt -usage'));
        }
    } else {
        parts.push(t('gpt.adminMissing'));
    }

    if (withKey) {
        try {
            parts.push(limitsText(await queryLimits({ cmd: '/gpt' })));
        } catch (err) {
            parts.push(errorOpenAi(err, '/gpt -usage'));
        }
    }

    await msg.reply(parts.join('\n\n'));
}

/*
 * /gpt -prices: fetches the price table from the OpenAI site and updates gpt.pricing (the estimated cost
 * of -status). The models you added by hand that the page does not have stay as they are.
 */
async function showPrices(msg) {
    const notice = await notifyProcessing(msg, '/gpt');
    try {
        const { added: freshAlt3, changed, equal } = await updatePrices({ cmd: '/gpt' });
        const lines = [
            ...changed.map(m => `🔄 ${m.model}: ${m.before} → *${m.after}*`),
            ...freshAlt3.map(m => `➕ ${m}`)
        ];
        const summary = lines.length
            ? t('gpt.pricesUpdated', {
                changed: t(changed.length === 1 ? 'gpt.priceChangedOne' : 'gpt.priceChangedMany', { n: changed.length }),
                added: t(freshAlt3.length === 1 ? 'gpt.priceNewOne' : 'gpt.priceNewMany', { n: freshAlt3.length }),
                equal,
                lines: lines.slice(0, 20).join('\n')
            }) + (lines.length > 20 ? t('gpt.pricesMore', { n: lines.length - 20 }) : '')
            : t('gpt.pricesUpToDate', { equal });
        await completeNotice(msg, notice, `${summary}\n${t('gpt.pricesFooter')}`);
    } catch (err) {
        await completeNotice(msg, notice, t('gpt.pricesFail', { error: err.message }));
    }
}

async function ask({ msg, args, opts, quotedMsg, admin, chatId, isGroup }) {
    // -status and -quiet are read by the options: they do not go in the question
    if (opts?.given.has('status') || opts?.given.has('quiet')) args = withoutOption(args, 'status|s|quiet|q');
    if (opts?.given.has('usage')) {
        await showUsage(msg, opts.opt.usage);
        return;
    }

    if (opts?.given.has('model')) {
        await swapModel(msg, opts.opt.model, opts, { cmd: '/gpt', icon: '🤖', uses: GPT_USES, fallback: QUESTION_USAGE });
        return;
    }

    if (opts?.given.has('prices')) {
        await showPrices(msg);
        return;
    }

    if (!keyOpenAi()) {
        await msg.reply(WITHOUT_KEY('/gpt'));
        return;
    }

    // -p [people]: the profile photos come along with the images (only in -img, -gif and in the question; -p leaves the text)
    // (without -p, @me/@this at the start of the text count the same)
    const profileText = opts?.given.has('profile') ? await textReadProfile(args) : readProfileImplicit(args);
    const prepareProfiles = async () => {
        if (!profileText) return [];
        args = profileText.text;
        return resolveProfiles({ msg, quotedMsg, chatId, isGroup, items: profileText.items, cmd: '/gpt' });
    };

    // -img: creates (or, replying to a photo, edits) an image; -gif: a GIF (replying to a photo, animates it).
    // Without -gif, "gere um gif animado..." replying to a photo also works (and is also owner and admins only).
    if (opts?.given.has('img')) {
        const profiles = await prepareProfiles();
        if (!profiles) return;
        await gptDraw(msg, args, quotedMsg, {
            option: 'img', gif: null, profiles, quiet: opts.opt.quiet,
            noRequest: t('gpt.imgUsage')
        });
        return;
    }
    if (opts?.given.has('gif') || (isPhoto(quotedMsg) && asksGif(args))) {
        if (!admin) {
            await msg.reply(SO_OWNER_GENERATE(t('gpt.actionGif')));
            return;
        }
        const profiles = await prepareProfiles();
        if (!profiles) return;
        await gptDraw(msg, args, quotedMsg, {
            option: 'gif', gif: {}, profiles, quiet: opts.opt.quiet,
            noRequest: t('gpt.gifUsage')
        });
        return;
    }

    // -voice: the text becomes a voice note
    if (opts?.given.has('voice')) {
        await talkText(msg, args, quotedMsg, '/gpt', { quiet: opts.opt.quiet });
        return;
    }

    // Replying to an audio: the transcription (and, with a question, the chat on top of it)
    const audio = await replyAudio(quotedMsg);
    if (audio) {
        await replyOnAudio(msg, audio, args, opts?.opt?.quiet);
        return;
    }

    // -p: the people's profile photos, to go along with the question
    const profiles = await prepareProfiles();
    if (!profiles) return;

    // Replying to a document: its content goes along with the question
    const doc = await replyDocument(quotedMsg);
    if (doc?.error) {
        await msg.reply(doc.error);
        return;
    }

    // Replying to a message, its text (or the photo caption, or the document) goes before the question
    const replied = doc
        ? t('gpt.docPrompt', { name: doc.document.name, text: doc.document.text })
        : String(quotedMsg?.body ?? '').trim();
    let question = [replied, unescape(args.trim())].filter(Boolean).join('\n\n');

    // Replying to a photo, it goes along with the question (without a question, /gpt describes the photo)
    const photo = await messageImage(quotedMsg, '/gpt');
    if (photo?.error) {
        await msg.reply(photo.error);
        return;
    }
    if ((photo || profiles.length) && !question) question = PHOTO_QUESTION();
    const context = imagesContext({ withMessagePhoto: Boolean(photo), profiles });
    if (context) question = `${question}\n\n${context}`;

    if (!question) {
        await msg.reply(commandUsage('/gpt'));
        return;
    }

    const notice = await msg.reply(engineProcessing('gpt', CHATGPT), null, { linkPreview: false });
    try {
        const reply = await askOnChat({
            cmd: '/gpt', system: GPT_INSTRUCTIONS(), text: question, images: [photo?.image, ...profiles.map(p => p.image)].filter(Boolean)
        });

        // The 🤖 in front also guarantees the reply never starts with "/" (see markSentByBot)
        await completeNotice(msg, notice, `${withEngineTip(`🤖 ${reply}`, 'gpt', CHATGPT, { quiet: opts?.opt?.quiet })}${await consumptionFooter()}`);
    } catch (err) {
        await completeNotice(msg, notice, errorOpenAi(err, '/gpt'));
    }
}

// The -status|-s (or the gpt.status setting) shows the call usage in the footer
const cmdGpt = (ctx) => measureConsumption(ctx.opts?.given.has('status'), () => ask(ctx));

module.exports = {
    cmdGpt,
    speakParts,
    talkText
};

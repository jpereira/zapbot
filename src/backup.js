/*
 * Database backup: compressed copy in cache/backups, the automatic daily backup and the restore.
 */

const { execFile } = require('child_process');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { promisify } = require('util');
const fs = require('fs-extra');
const { MessageMedia } = require('whatsapp-web.js');

const { client } = require('./client');
const { BACKUP_DIR, CONTACTS_DIR, NOTES_DIR, TMP_DIR } = require('./constants');
const { dbAll, dbExec, dbGet, dbReady, dbRun } = require('./db');
const { describeDestination, extractDestinations, resolveDestination } = require('./destinations');
const { alertPerEmail, sendFilePerEmail } = require('./email');
const { printError, printInfo } = require('./log');
const { loadSettings, getSetting } = require('./settings');
const { fmtWhen, instantInBrasilia, partsInBrasilia } = require('./util/when');
const { versionWithCommit } = require('./version');
const { t } = require('./i18n');

/*
 * Each backup is a pair of files in BACKUP_DIR:
 * zapbot-YYYYMMDD-HHMMSS.db.gz  → the whole database (VACUUM INTO: consistent copy
 * without stopping the bot), compressed
 * zapbot-YYYYMMDD-HHMMSS.json   → date, reason, bot version and each table's entries
 * zapbot-YYYYMMDD-HHMMSS.notes.tar.gz → the /notes images (NOTES_DIR); only exists if there are
 * some image (the system tar)
 * zapbot-YYYYMMDD-HHMMSS.contacts.tar.gz → the /contacts photos (CONTACTS_DIR); likewise
 * zapbot-YYYYMMDD-HHMMSS.flows.tar.gz → the files of the /flow steps (cache/flows); likewise
 * The notes and the contacts that did not change since the last backup (the same files, sizes and times, the
 * notesPrint/contactsPrint of the .json) are a hard link of its archive: the same bytes on disk only once.
 * Media (cache/media) is not included.
 *
 * Reasons: 'automático' (the daily one, setting 'backup.hour'), 'manual' (/backup -now)
 * and 'antes de restaurar' (made before a restore). The automatic ones and those from before a restore beyond the
 * 'backup.keep' most recent ones are deleted; the manual ones stay until a /backup -rm.
 */
const PREFIX = 'zapbot-';
const EXT = '.db.gz';
const EXT_NOTES = '.notes.tar.gz';
const EXT_CONTACTS = '.contacts.tar.gz';
const EXT_FLOWS = '.flows.tar.gz';
const FLOWS_DIR = () => require('./flows/store').FLOWS_DIR;
const tar = promisify(execFile);
// An attachment above this usually bounces back from the provider before reaching the recipient.
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const REASONS = {
    automatic: 'automático',
    manual: 'manual',
    restore: 'antes de restaurar'
};

// The reason is stored in Portuguese (MOTIVOS): on screen, in the current language
const REASONS_IN_SCREEN = {
    [REASONS.automatic]: 'adm.backup.reasonAuto',
    [REASONS.manual]: 'adm.backup.reasonManual',
    [REASONS.restore]: 'adm.backup.reasonRestore'
};
const reasonText = (reason) => (REASONS_IN_SCREEN[reason] ? t(REASONS_IN_SCREEN[reason]) : reason);

const two = (n) => String(n).padStart(2, '0');

async function sendBackupPerEmail(b, emails) {
    if (b.bytes > MAX_ATTACHMENT_BYTES) {
        throw new Error(t('adm.backup.tooBigEmail'));
    }
    await sendFilePerEmail({
        to: emails,
        subject: t('adm.backup.emailSubject', { when: fmtWhen(b.createdAt) }),
        text: t('adm.backup.emailBody', {
            when: fmtWhen(b.createdAt), reason: reasonText(b.reason), version: b.version, dir: BACKUP_DIR, name: b.name
        }),
        file: b.file,
        fileName: `${b.name}.db.gz`
    });
}

async function sendBackupOnChat(b, id) {
    await client.sendMessage(id, MessageMedia.fromFilePath(b.file), {
        sendMediaAsDocument: true,
        caption: t('adm.backup.caption', { when: fmtWhen(b.createdAt), reason: reasonText(b.reason) })
    });
}

async function sendBackupAutomatic(b, value) {
    const list = /^-to(?:\s|$)/.test(value) ? extractDestinations(value) : null;
    if (list?.rest) throw new Error(t('adm.backup.toUsage'));
    const texts = list ? list.destinations : [value.replace(/^(["'/])(.*)\1$/, '$2')];
    const destinations = [];
    const failures = [];

    for (const text of texts) {
        try {
            const d = await resolveDestination(text, { acceptsEmail: true });
            if (d.error) throw new Error(d.error);
            // Without someone to pick a number: an ambiguous name does not win a coin toss.
            if (d.options) throw new Error(t('adm.backup.ambiguous'));
            if (!destinations.some(x => d.email ? x.email === d.email : x.id === d.id)) destinations.push(d);
        } catch (err) {
            failures.push(`${text ?? t('adm.backup.emptyTo')}: ${err.message}`);
        }
    }

    const emails = [...new Set(destinations.filter(d => d.email)
        .flatMap(d => d.email.split(/\s*,\s*/)))];
    if (emails.length) {
        await sendBackupPerEmail(b, emails)
            .catch(err => failures.push(`${t('adm.backup.emailWord')}: ${err.message}`));
    }
    for (const d of destinations.filter(d => d.id)) {
        await sendBackupOnChat(b, d.id)
            .catch(err => failures.push(`${describeDestination(d)}: ${err.message}`));
    }
    if (failures.length) throw new Error(failures.join('; '));
    printInfo(`Daily backup ${b.name} sent to ${value}`);
}

// Database tables (without SQLite's internal ones)
async function tables(schema = 'main') {
    const rows = await dbAll(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`);
    return rows.map(r => r.name);
}

// Entries (rows) of each table: { table: n }
async function countInputs(schema = 'main') {
    const count = {};
    for (const t of await tables(schema)) {
        count[t] = (await dbGet(`SELECT COUNT(*) AS n FROM ${schema}."${t}"`)).n;
    }
    return count;
}

// How many images are in NOTES_DIR (without entering subfolders)
async function notesImages() {
    if (!fs.existsSync(NOTES_DIR)) return [];
    const items = await fs.readdir(NOTES_DIR, { withFileTypes: true });
    return items.filter(i => i.isFile()).map(i => i.name);
}

// How many photos are in CONTACTS_DIR (the .jpg; the .none are just "no photo" marks)
async function contactsPhotos() {
    if (!fs.existsSync(CONTACTS_DIR)) return [];
    return (await fs.readdir(CONTACTS_DIR)).filter(f => f.endsWith('.jpg'));
}

/*
 * The fingerprint of a folder for its archive: every file (subfolders too) with its size and time. The same as the
 * last backup's: nothing changed, and the new archive is a hard link of that one (no tar, no extra byte on disk)
 */
async function folderPrint(dir) {
    const lines = [];
    const walk = async (sub) => {
        for (const item of await fs.readdir(path.join(dir, sub), { withFileTypes: true })) {
            const rel = path.join(sub, item.name);
            if (item.isDirectory()) await walk(rel);
            else if (item.isFile()) {
                const st = await fs.stat(path.join(dir, rel));
                lines.push(`${rel}\t${st.size}\t${Math.floor(st.mtimeMs)}`);
            }
        }
    };
    await walk('');
    return require('crypto').createHash('sha256').update(lines.sort().join('\n')).digest('hex');
}

// The archive of a folder: a link of the last backup's when the folder did not change, a new tar otherwise
async function archiveFolder(dir, target, previous) {
    if (previous && fs.existsSync(previous)) {
        try {
            await fs.link(previous, target);
            return;
        } catch { /* another disk, or no hard links there: the tar below */ }
    }
    await tar('tar', ['-czf', target, '-C', dir, '.']);
}

// Free name for a backup created now (Brasília time in the name)
function nameNew(now) {
    const p = partsInBrasilia(now);
    const base = `${PREFIX}${p.year}${two(p.mes)}${two(p.day)}-${two(p.h)}${two(p.m)}${two(p.s)}`;

    let name = base;
    for (let i = 2; fs.existsSync(path.join(BACKUP_DIR, name + EXT)); i++) name = `${base}-${i}`;
    return name;
}

/**
 * The backups, from newest to oldest.
 * @returns {Promise<Array<{name, file, bytes, createdAt, reason, version, inputs}>>}
 */
async function listBackups() {
    if (!fs.existsSync(BACKUP_DIR)) return [];

    const list = [];
    for (const f of await fs.readdir(BACKUP_DIR)) {
        if (!f.startsWith(PREFIX) || !f.endsWith(EXT)) continue;

        const name = f.slice(0, -EXT.length);
        const file = path.join(BACKUP_DIR, f);
        const fileNotes = path.join(BACKUP_DIR, name + EXT_NOTES);
        const fileContacts = path.join(BACKUP_DIR, name + EXT_CONTACTS);
        const fileFlows = path.join(BACKUP_DIR, name + EXT_FLOWS);
        const stat = await fs.stat(file);
        const meta = await fs.readJson(path.join(BACKUP_DIR, `${name}.json`)).catch(() => ({}));

        list.push({
            name,
            file,
            bytes: stat.size,
            createdAt: meta.createdAt ?? stat.mtimeMs,
            reason: meta.reason ?? '?',
            version: meta.version ?? '?',
            inputs: meta.inputs ?? null,
            ...(fs.existsSync(fileNotes)
                ? { notesFile: fileNotes, notesBytes: (await fs.stat(fileNotes)).size, images: meta.images ?? null }
                : {}),
            ...(fs.existsSync(fileContacts)
                ? { contactsFile: fileContacts, contactsBytes: (await fs.stat(fileContacts)).size, photos: meta.photos ?? null }
                : {}),
            ...(fs.existsSync(fileFlows)
                ? { flowsFile: fileFlows, flowsBytes: (await fs.stat(fileFlows)).size, flowFiles: meta.flowFiles ?? null }
                : {})
        });
    }

    return list.sort((a, b) => b.createdAt - a.createdAt || b.name.localeCompare(a.name));
}

/**
 * Creates a backup now.
 * @param {string} reason  one of the MOTIVOS
 */
async function createBackup(reason = REASONS.manual, now = Date.now()) {
    await dbReady;
    await fs.ensureDir(BACKUP_DIR);
    await fs.ensureDir(TMP_DIR);

    const name = nameNew(now);
    const copy = path.join(TMP_DIR, `${name}.db`);
    const file = path.join(BACKUP_DIR, name + EXT);

    try {
        await dbRun('VACUUM INTO ?', [copy]);
        const inputs = await countInputs();
        const bytesDb = (await fs.stat(copy)).size;

        await pipeline(fs.createReadStream(copy), zlib.createGzip(), fs.createWriteStream(file));
        // The notes and the contacts change little: the same as the last backup, the same archive (a hard link)
        const last = (await listBackups()).find(b => b.name !== name);
        const lastMeta = last ? await fs.readJson(path.join(BACKUP_DIR, `${last.name}.json`)).catch(() => ({})) : {};
        const images = await notesImages();
        const notesPrint = images.length ? await folderPrint(NOTES_DIR) : null;
        if (images.length) {
            const same = notesPrint === lastMeta.notesPrint ? last.notesFile : null;
            await archiveFolder(NOTES_DIR, path.join(BACKUP_DIR, name + EXT_NOTES), same);
        }
        const photos = await contactsPhotos();
        const contactsPrint = photos.length ? await folderPrint(CONTACTS_DIR) : null;
        if (photos.length) {
            const same = contactsPrint === lastMeta.contactsPrint ? last.contactsFile : null;
            await archiveFolder(CONTACTS_DIR, path.join(BACKUP_DIR, name + EXT_CONTACTS), same);
        }
        const flowFiles = fs.existsSync(FLOWS_DIR()) ? (await fs.readdir(FLOWS_DIR())).length : 0;
        const flowsPrint = flowFiles ? await folderPrint(FLOWS_DIR()) : null;
        if (flowFiles) {
            const same = flowsPrint === lastMeta.flowsPrint ? last.flowsFile : null;
            await archiveFolder(FLOWS_DIR(), path.join(BACKUP_DIR, name + EXT_FLOWS), same);
        }
        await fs.writeJson(path.join(BACKUP_DIR, `${name}.json`),
            { createdAt: now, reason, version: versionWithCommit(), bytesDatabase: bytesDb, inputs, images: images.length, photos: photos.length, notesPrint, contactsPrint, flowFiles, flowsPrint },
            { spaces: 2 });

        printInfo(`Backup ${name} created (${reason})`);
    } finally {
        await fs.remove(copy);
    }

    await applyRetention();
    return (await listBackups()).find(b => b.name === name);
}

// Deletes the automatic ones and those from before a restore beyond the 'backup.keep' most recent
async function applyRetention() {
    const keep = getSetting('backup.keep');
    const disposable = (await listBackups()).filter(b => b.reason !== REASONS.manual);

    for (const b of disposable.slice(keep)) {
        await removeBackup(b);
        printInfo(`Backup ${b.name} removed (retention: ${keep})`);
    }
}

async function removeBackup(b) {
    await fs.remove(b.file);
    await fs.remove(path.join(BACKUP_DIR, b.name + EXT_NOTES));
    await fs.remove(path.join(BACKUP_DIR, b.name + EXT_CONTACTS));
    await fs.remove(path.join(BACKUP_DIR, b.name + EXT_FLOWS));
    await fs.remove(path.join(BACKUP_DIR, `${b.name}.json`));
}

// Deletes all the backups (/cache -backup and /cache -all)
async function deleteAllBackups() {
    const list = await listBackups();
    for (const b of list) await removeBackup(b);
    return { backups: list.length, bytes: list.reduce((s, b) => s + b.bytes + (b.notesBytes ?? 0) + (b.contactsBytes ?? 0) + (b.flowsBytes ?? 0), 0) };
}

/**
 * Restores a backup over the current database. First, makes a backup of the state
 * current ('antes de restaurar'). Copies table by table, only the columns that
 * exist in both databases (a backup from an earlier version works too), and
 * reloads the settings.
 * @returns {Promise<{ security: object, inputs: object }>}
 */
async function restoreBackup(b) {
    await dbReady;
    const security = await createBackup(REASONS.restore);
    const copy = path.join(TMP_DIR, `restore-${b.name}.db`);

    await pipeline(fs.createReadStream(b.file), zlib.createGunzip(), fs.createWriteStream(copy));
    await dbRun('ATTACH DATABASE ? AS bk', [copy]);

    try {
        const doBackup = new Set(await tables('bk'));
        // The statements first, then all of them in one dbExec: the copy is atomic for the rest of the bot too
        const statements = [];
        for (const t of await tables('main')) {
            statements.push(`DELETE FROM main."${t}";`);
            if (!doBackup.has(t)) continue;

            const columns = (c) => dbAll(`PRAGMA ${c}.table_info("${t}")`).then(r => r.map(x => x.name));
            const inBackup = new Set(await columns('bk'));
            const common = (await columns('main')).filter(c => inBackup.has(c)).map(c => `"${c}"`).join(', ');

            statements.push(`INSERT INTO main."${t}" (${common}) SELECT ${common} FROM bk."${t}";`);
        }
        try {
            await dbExec(`BEGIN;\n${statements.join('\n')}\nCOMMIT;`);
        } catch (err) {
            await dbRun('ROLLBACK').catch(() => {});
            throw err;
        }
    } finally {
        await dbRun('DETACH DATABASE bk').catch(() => {});
        await fs.remove(copy);
    }

    // The backup images go back to NOTES_DIR (those already there that did not come stay)
    if (b.notesFile) {
        await fs.ensureDir(NOTES_DIR);
        await tar('tar', ['-xzf', b.notesFile, '-C', NOTES_DIR]);
    }

    // The /contacts photos too (those already there that did not come stay)
    if (b.flowsFile) {
        await fs.ensureDir(FLOWS_DIR());
        await tar('tar', ['-xzf', b.flowsFile, '-C', FLOWS_DIR()]);
    }
    if (b.contactsFile) {
        await fs.ensureDir(CONTACTS_DIR);
        await tar('tar', ['-xzf', b.contactsFile, '-C', CONTACTS_DIR]);
    }

    await loadSettings();
    printInfo(`Backup ${b.name} restored (the previous state is in ${security.name})`);

    return { security, inputs: await countInputs() };
}

/*
 * Daily backup: every 10 minutes, if 'backup.hour' (Brasília) has passed
 * and there is no automatic one for today yet, creates one. Bot down at the time:
 * the backup goes out as soon as it returns, on the same day.
 */
let doingBackup = false;

async function checkBackupDaily(now = Date.now()) {
    if (doingBackup || !getSetting('backup.enabled')) return null;

    const today = partsInBrasilia(now);
    if (today.h < getSetting('backup.hour')) return null;

    const sameDay = (ms) => {
        const p = partsInBrasilia(ms);
        return p.year === today.year && p.mes === today.mes && p.day === today.day;
    };

    doingBackup = true;
    try {
        const jaDone = (await listBackups()).some(b => b.reason === REASONS.automatic && sameDay(b.createdAt));
        if (jaDone) return null;

        const b = await createBackup(REASONS.automatic, now);
        const destination = getSetting('backup.to').trim();
        if (destination) {
            try {
                await sendBackupAutomatic(b, destination);
            } catch (err) {
                printError('Sending the daily backup failed:', err.message);
                await alertPerEmail({ key: 'adm.backup.sendFailAlertSubject' },
                    t('adm.backup.sendFailAlert', { name: b.name, error: err.message }));
            }
        }
        return b;
    } catch (err) {
        printError('Daily backup failed:', err.message);
        alertPerEmail({ key: 'adm.backup.failAlertSubject' }, t('adm.backup.failAlert', { error: err.message }));
        return null;
    } finally {
        doingBackup = false;
    }
}

// Next automatic backup (for /backup)
function nextBackupDaily(now = Date.now(), doneToday = false) {
    const p = partsInBrasilia(now);
    const hour = getSetting('backup.hour');
    const today = instantInBrasilia(p.year, p.mes, p.day, hour, 0);

    if (!doneToday && now < today) return today;
    if (!doneToday) return now; // already past the time: goes out on the next check
    return instantInBrasilia(p.year, p.mes, p.day + 1, hour, 0);
}

// Called in app.js
function startBackup() {
    setInterval(() => checkBackupDaily(), 10 * 60 * 1000);
}

module.exports = {
    MAX_ATTACHMENT_BYTES,
    REASONS,
    deleteAllBackups,
    countInputs,
    createBackup,
    sendBackupOnChat,
    sendBackupPerEmail,
    startBackup,
    listBackups,
    reasonText,
    nextBackupDaily,
    removeBackup,
    restoreBackup,
    checkBackupDaily
};

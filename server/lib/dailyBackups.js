import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, realpath, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import * as sqlite from 'node:sqlite';

const CHECK_INTERVAL_MS = 60_000;
const FILE_EXTENSION = '.sqlite';
const SETTINGS_KEY = 'daily_backup_settings';
const DELETED_BACKUPS_KEY = 'deleted_daily_backups';
const BACKUP_DAY = /^\d{4}-\d{2}-\d{2}$/;
const FOLDER_READ_ERRORS = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM']);

export class BackupSettingsError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function localDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function ifMissing(operation, fallback) {
  try {
    return await operation();
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function isWithin(directory, parent) {
  const relative = path.relative(parent, directory);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

async function resolveDirectory(directory) {
  const resolved = await ifMissing(() => realpath(directory), null);
  if (resolved) return resolved;
  const parent = path.dirname(directory);
  if (parent === directory) return directory;
  return path.join(await resolveDirectory(parent), path.basename(directory));
}

function parseServerDirectory(value) {
  const directory = typeof value === 'string' ? value.trim() : '';
  const validWindowsPath = process.platform !== 'win32' || (
    /^(?:[a-z]:[/\\]|[/\\]{2}[^/\\]+[/\\][^/\\]+)/i.test(directory)
    && !/^[/\\]{2}[.?][/\\]/.test(directory)
    && !/[<>"|?*]/.test(directory)
    && !directory.replace(/^[a-z]:/i, '').includes(':')
    && !directory.split(/[/\\]/).some((part) => part !== '.' && part !== '..' && /[. ]$/.test(part))
  );
  if (!path.isAbsolute(directory) || /[\x00-\x1f]/.test(directory) || !validWindowsPath) {
    throw new BackupSettingsError('Enter a full folder path on the server.');
  }
  return path.resolve(directory);
}

async function browseRoots() {
  if (process.platform !== 'win32') return [{ name: '/', path: '/' }];

  const folders = [];
  const probes = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', async (letter) => {
    const drive = `${letter}:\\`;
    try {
      if ((await stat(drive)).isDirectory()) folders.push({ name: drive, path: drive });
    } catch { /* Windows drive letters may be unassigned or inaccessible. */ }
  });

  // A disconnected mapped drive can take longer to respond than the local drives.
  let timeout;
  const deadline = new Promise((resolve) => { timeout = setTimeout(resolve, 1500); });
  try {
    await Promise.race([Promise.all(probes), deadline]);
    return folders.toSorted((a, b) => a.name.localeCompare(b.name));
  } finally {
    clearTimeout(timeout);
  }
}

export function createDailyBackups(db, { dbPath, backupDir, clientDistPath }) {
  const defaults = { enabled: true, directory: path.resolve(backupDir) };
  const prefix = `daily-${path.basename(dbPath)}-`;
  const publicPath = clientDistPath && path.resolve(clientDistPath);
  let inProgress;
  let lastFailure;

  function getSettings() {
    const row = db.prepare('SELECT value FROM app_metadata WHERE key = ?').get(SETTINGS_KEY);
    return row ? JSON.parse(row.value) : defaults;
  }

  function deletedBackupFolders(day) {
    const row = db.prepare('SELECT value FROM app_metadata WHERE key = ?').get(DELETED_BACKUPS_KEY);
    const record = row && JSON.parse(row.value);
    return record?.day === day ? record.folders : [];
  }

  function markBackupDeleted(directory, day) {
    const folders = deletedBackupFolders(day);
    if (folders.some((folder) => path.relative(folder, directory) === '')) return;
    folders.push(directory);
    db.prepare(`INSERT INTO app_metadata (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
      .run(DELETED_BACKUPS_KEY, JSON.stringify({ day, folders }));
  }

  async function fileInfo(filePath, day) {
    const stat = await ifMissing(() => lstat(filePath), null);
    if (!stat?.isFile() || !stat.size) return null;
    return { day, path: filePath, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
  }

  async function assertPrivateDirectory(directory) {
    if (!publicPath) return null;
    const [actualDirectory, actualPublicPath] = await Promise.all([
      resolveDirectory(directory),
      resolveDirectory(publicPath),
    ]);
    if (isWithin(directory, publicPath) || isWithin(actualDirectory, actualPublicPath)) {
      throw new BackupSettingsError('Choose a backup folder outside the public frontend folder.');
    }
    return { actualDirectory, actualPublicPath };
  }

  async function browseFolders({ directory: value, roots = false } = {}) {
    if (!roots) {
      const useSavedFolder = value === undefined || value === '';
      let directory = useSavedFolder ? getSettings().directory : parseServerDirectory(value);
      while (true) {
        const parent = path.dirname(directory);
        try {
          const resolved = await assertPrivateDirectory(directory);
          const entries = await readdir(directory, { withFileTypes: true });
          const folders = entries.filter((entry) => entry.isDirectory())
            .map(({ name }) => ({ name, path: path.join(directory, name) }))
            .filter((folder) => !resolved || (
              !isWithin(folder.path, publicPath)
              && !isWithin(path.join(resolved.actualDirectory, folder.name), resolved.actualPublicPath)
            ))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
          return { directory, parent: parent === directory ? null : parent, folders };
        } catch (error) {
          if (useSavedFolder) {
            if (parent === directory) break;
            directory = parent;
          } else {
            if (FOLDER_READ_ERRORS.has(error.code)) throw new BackupSettingsError('The server could not open this folder.');
            throw error;
          }
        }
      }
    }
    return { directory: null, parent: null, folders: await browseRoots() };
  }

  async function prepareDirectory(directory) {
    await assertPrivateDirectory(directory);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await assertPrivateDirectory(directory);
  }

  async function updateSettings({ enabled, directory: value } = {}) {
    if (typeof enabled !== 'boolean') throw new BackupSettingsError('Choose whether daily backups are enabled.');
    const current = getSettings();
    const directory = value === current.directory ? current.directory : parseServerDirectory(value);
    if (enabled === current.enabled && directory === current.directory) return current;

    if (directory !== current.directory || enabled) {
      try {
        await prepareDirectory(directory);
        const probe = path.join(directory, `.daily-backup-${randomUUID()}.tmp`);
        const file = await open(probe, 'wx', 0o600);
        try { await file.close(); }
        finally { await unlink(probe); }
      } catch (error) {
        if (error instanceof BackupSettingsError) throw error;
        throw new BackupSettingsError('The server could not write to this folder. Check the path and folder permissions.');
      }
    }

    const settings = { enabled, directory };
    db.prepare(`INSERT INTO app_metadata (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(SETTINGS_KEY, JSON.stringify(settings));
    lastFailure = undefined;
    return settings;
  }

  async function saveForDay(directory, day) {
    await assertPrivateDirectory(directory);
    const destination = path.join(directory, `${prefix}${day}${FILE_EXTENSION}`);
    if (await fileInfo(destination, day)) return;
    const resolvedDirectory = await resolveDirectory(directory);
    if (deletedBackupFolders(day).some((folder) => path.relative(folder, resolvedDirectory) === '')) return;

    await prepareDirectory(directory);
    const temporary = path.join(directory, `.daily-backup-${randomUUID()}.tmp`);
    const file = await open(temporary, 'wx', 0o600);
    try {
      await file.close();
      if (typeof sqlite.backup === 'function') {
        await sqlite.backup(db, temporary);
      } else {
        db.prepare('VACUUM INTO ?').run(temporary);
      }
      // Publish the completed SQLite file in one step. A server restart can then reuse it.
      if (!await fileInfo(destination, day)) await rename(temporary, destination);
    } finally {
      await ifMissing(() => unlink(temporary));
    }
  }

  function run(date = new Date()) {
    const { enabled, directory } = getSettings();
    if (!enabled) return Promise.resolve();
    if (!inProgress) {
      inProgress = saveForDay(directory, localDay(date)).then(() => {
        lastFailure = undefined;
      }).catch((error) => {
        if (lastFailure?.directory !== directory) console.error('Daily database backup failed:', error.message);
        lastFailure = { directory, message: 'The daily database backup could not be saved. See the server log for details.' };
        throw error;
      }).finally(() => { inProgress = undefined; });
    }
    return inProgress;
  }

  async function list() {
    const settings = getSettings();
    const { directory, enabled } = settings;
    const backups = [];
    let listError = '';
    try {
      await assertPrivateDirectory(directory);
      const entries = await ifMissing(() => readdir(directory, { withFileTypes: true }), []);
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.startsWith(prefix) || !entry.name.endsWith(FILE_EXTENSION)) continue;
        const day = entry.name.slice(prefix.length, -FILE_EXTENSION.length);
        if (!BACKUP_DAY.test(day)) continue;
        const info = await fileInfo(path.join(directory, entry.name), day);
        if (info) backups.push(info);
      }
    } catch (error) {
      listError = error instanceof BackupSettingsError ? error.message : 'The server could not read the selected backup folder.';
    }
    const lastError = enabled && lastFailure?.directory === directory ? lastFailure.message : '';
    return { settings, backups: backups.sort((a, b) => b.day.localeCompare(a.day)), lastError, listError };
  }

  async function deleteFile(day, expected) {
    if (!BACKUP_DAY.test(day)) throw new BackupSettingsError('Choose a daily backup file to delete.');
    const { directory } = getSettings();
    const name = `${prefix}${day}${FILE_EXTENSION}`;
    const filePath = path.join(directory, name);
    if (expected?.path !== filePath) throw new BackupSettingsError('The backup folder changed. Refresh history and try again.', 409);

    const actualDirectory = await ifMissing(() => realpath(directory), null);
    if (!actualDirectory) return null;
    await assertPrivateDirectory(actualDirectory);
    const actualFile = path.join(actualDirectory, name);
    const file = await fileInfo(actualFile, day);
    if (!file) return null;
    if (file.sizeBytes !== expected.sizeBytes || file.createdAt !== expected.createdAt) {
      throw new BackupSettingsError('The selected backup file changed. Refresh history and try again.', 409);
    }

    // Suppress the next daily check if today's file was deliberately removed.
    if (day === localDay(new Date())) markBackupDeleted(actualDirectory, day);
    const removed = await ifMissing(async () => {
      await unlink(actualFile);
      return true;
    }, false);
    return removed ? { ...file, path: filePath } : null;
  }

  function start() {
    const check = async () => {
      try {
        await run();
      } catch { /* The next check retries a failed backup. */ }
    };
    void check();
    const timer = setInterval(check, CHECK_INTERVAL_MS);
    timer.unref();
    return () => clearInterval(timer);
  }

  return { run, list, start, updateSettings, deleteFile, browseFolders };
}

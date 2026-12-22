import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BackupSettingsError, createDailyBackups } from '../server/lib/dailyBackups.js';

function openTestDatabase(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE IF NOT EXISTS app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  return db;
}

test('daily backups capture committed WAL changes and reuse the same dated file after restart', async () => {
  const tempRoot = path.resolve(tmpdir());
  const folder = await mkdtemp(path.join(tempRoot, 'inventory-daily-backups-'));
  const dbPath = path.join(folder, 'inventory.db');
  const backupDir = path.join(folder, 'backups');
  const db = openTestDatabase(dbPath);
  const config = { dbPath, backupDir };
  try {
    db.exec("PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE inventory (name TEXT); INSERT INTO inventory VALUES ('Before backup');");
    assert.ok((await stat(`${dbPath}-wal`)).size > 0);
    const firstDay = new Date(2026, 11, 17, 0, 10);
    const secondDay = new Date(2026, 11, 18, 0, 10);
    const service = createDailyBackups(db, config);
    assert.deepEqual((await service.list()).backups, []);
    const pending = service.run(firstDay);
    assert.equal(service.run(firstDay), pending);
    await pending;

    const [first] = (await service.list()).backups;
    assert.equal(first.day, '2026-12-17');
    assert.equal(path.dirname(first.path), backupDir);
    assert.equal(first.sizeBytes, (await stat(first.path)).size);
    const copy = new DatabaseSync(first.path, { readOnly: true });
    try {
      assert.equal(copy.prepare('PRAGMA quick_check').get().quick_check, 'ok');
      assert.equal(copy.prepare('SELECT name FROM inventory').get().name, 'Before backup');
    } finally { copy.close(); }

    db.exec("INSERT INTO inventory VALUES ('After backup');");
    const restarted = createDailyBackups(db, config);
    await restarted.run(firstDay);
    assert.deepEqual((await restarted.list()).backups, [first]);
    await restarted.run(secondDay);
    await writeFile(path.join(backupDir, '.daily-backup-unfinished.tmp'), 'partial');
    const { backups } = await restarted.list();
    assert.deepEqual(backups.map(({ day }) => day), ['2026-12-18', '2026-12-17']);
    const latest = new DatabaseSync(backups[0].path, { readOnly: true });
    try { assert.equal(latest.prepare('SELECT COUNT(*) AS count FROM inventory').get().count, 2); }
    finally { latest.close(); }
  } finally {
    db.close();
    assert.equal(path.dirname(folder), tempRoot);
    assert.ok(path.basename(folder).startsWith('inventory-daily-backups-'));
    await rm(folder, { recursive: true, force: true });
  }
});

test('a failed daily backup is removed and can be retried the same day', async () => {
  const tempRoot = path.resolve(tmpdir());
  const folder = await mkdtemp(path.join(tempRoot, 'inventory-daily-backups-'));
  const dbPath = path.join(folder, 'inventory.db');
  const backupDir = path.join(folder, 'backups');
  const db = openTestDatabase(dbPath);
  const dailyBackups = createDailyBackups(db, { dbPath, backupDir });
  const day = new Date(2026, 11, 17, 9);
  const blockedTarget = path.join(backupDir, 'daily-inventory.db-2026-12-17.sqlite');
  try {
    await mkdir(blockedTarget, { recursive: true });
    await assert.rejects(dailyBackups.run(day));
    assert.deepEqual(await readdir(backupDir), [path.basename(blockedTarget)]);
    await rmdir(blockedTarget);
    await dailyBackups.run(day);
    assert.equal((await dailyBackups.list()).backups.length, 1);
  } finally {
    db.close();
    assert.equal(path.dirname(folder), tempRoot);
    assert.ok(path.basename(folder).startsWith('inventory-daily-backups-'));
    await rm(folder, { recursive: true, force: true });
  }
});

test('saved backup settings survive reopening the database and prevent backups while disabled', async () => {
  const tempRoot = path.resolve(tmpdir());
  const folder = await mkdtemp(path.join(tempRoot, 'inventory-daily-backups-'));
  const dbPath = path.join(folder, 'inventory.db');
  const backupDir = path.join(folder, 'backups');
  const directory = path.join(folder, 'Selected Backups');
  const clientDistPath = path.join(folder, 'dist');
  const config = { dbPath, backupDir, clientDistPath };
  const day = new Date(2026, 11, 17, 9);
  let db = openTestDatabase(dbPath);
  try {
    let service = createDailyBackups(db, config);
    await service.run(day);
    const [original] = (await service.list()).backups;
    assert.deepEqual((await service.list()).settings, { enabled: true, directory: backupDir });
    assert.deepEqual(await service.updateSettings({ enabled: false, directory }), { enabled: false, directory });
    await assert.rejects(service.updateSettings({ enabled: true, directory: 'relative' }), BackupSettingsError);
    await assert.rejects(service.updateSettings({ enabled: true, directory: path.join(clientDistPath, 'backups') }), BackupSettingsError);
    await assert.rejects(service.updateSettings({ enabled: true, directory: dbPath }), BackupSettingsError);

    db.close();
    db = openTestDatabase(dbPath);
    service = createDailyBackups(db, config);
    await service.run(day);
    const paused = await service.list();
    assert.deepEqual(paused.settings, { enabled: false, directory });
    assert.deepEqual(paused.backups, []);
    assert.deepEqual(await readdir(directory), []);

    await service.updateSettings({ enabled: true, directory });
    await service.run(day);
    const [backup] = (await service.list()).backups;
    assert.equal(path.dirname(backup.path), directory);
    assert.equal((await stat(original.path)).size, original.sizeBytes);
  } finally {
    db.close();
    assert.equal(path.dirname(folder), tempRoot);
    assert.ok(path.basename(folder).startsWith('inventory-daily-backups-'));
    await rm(folder, { recursive: true, force: true });
  }
});

test('deleting a reviewed daily file preserves other files and survives subsequent checks', async () => {
  const tempRoot = path.resolve(tmpdir());
  const folder = await mkdtemp(path.join(tempRoot, 'inventory-daily-backups-'));
  const dbPath = path.join(folder, 'inventory.db');
  const backupDir = path.join(folder, 'backups');
  const config = { dbPath, backupDir };
  const db = openTestDatabase(dbPath);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12);
  try {
    const service = createDailyBackups(db, config);
    await service.run(yesterday);
    await service.run(today);
    const [current, earlier] = (await service.list()).backups;
    await assert.rejects(service.deleteFile('../inventory.db', current), BackupSettingsError);
    await assert.rejects(service.deleteFile(current.day, { ...current, path: dbPath }), BackupSettingsError);
    await assert.rejects(service.deleteFile(current.day, { ...current, sizeBytes: 1 }), BackupSettingsError);

    assert.deepEqual(await service.deleteFile(current.day, current), current);
    assert.equal(await service.deleteFile(current.day, current), null);
    await assert.rejects(stat(current.path), { code: 'ENOENT' });
    const restarted = createDailyBackups(db, config);
    await restarted.run(today);
    assert.deepEqual((await restarted.list()).backups, [earlier]);
    await restarted.run(tomorrow);
    assert.equal((await restarted.list()).backups.length, 2);
    assert.ok((await stat(dbPath)).isFile());
  } finally {
    db.close();
    assert.equal(path.dirname(folder), tempRoot);
    assert.ok(path.basename(folder).startsWith('inventory-daily-backups-'));
    await rm(folder, { recursive: true, force: true });
  }
});

test('backup browsing starts near the saved folder and lists only eligible subfolders', async () => {
  const tempRoot = path.resolve(tmpdir());
  const folder = await mkdtemp(path.join(tempRoot, 'inventory-daily-backups-'));
  const dbPath = path.join(folder, 'inventory.db');
  const backupDir = path.join(folder, 'pending', 'backup');
  const child = path.join(folder, 'Finance #1');
  const clientDistPath = path.join(folder, 'dist');
  const db = openTestDatabase(dbPath);
  try {
    await mkdir(child);
    await mkdir(clientDistPath);
    await writeFile(path.join(folder, 'report.txt'), 'example file');
    const service = createDailyBackups(db, { dbPath, backupDir, clientDistPath });
    const startingFolder = await service.browseFolders();
    assert.equal(startingFolder.directory, folder);
    assert.equal(startingFolder.parent, tempRoot);
    assert.deepEqual(startingFolder.folders, [{ name: 'Finance #1', path: child }]);
    assert.deepEqual(await service.browseFolders({ directory: child }), { directory: child, parent: folder, folders: [] });
    await assert.rejects(service.browseFolders({ directory: clientDistPath }), BackupSettingsError);
    await assert.rejects(service.browseFolders({ directory: 'relative' }), BackupSettingsError);
    const roots = await service.browseFolders({ roots: true });
    assert.equal(roots.directory, null);
    assert.ok(roots.folders.some((entry) => path.relative(entry.path, path.parse(folder).root) === ''));
  } finally {
    db.close();
    assert.equal(path.dirname(folder), tempRoot);
    assert.ok(path.basename(folder).startsWith('inventory-daily-backups-'));
    await rm(folder, { recursive: true, force: true });
  }
});

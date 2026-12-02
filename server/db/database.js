import { ensureLoanActivity, withoutActivityTracking } from '../lib/assetActivity.js';
import { ensureDepartmentDirectory } from '../lib/departmentDirectory.js';
import { ensureSavedChangeUndo } from '../lib/savedChangeUndo.js';
import { DEFAULT_OWNER, DEFAULT_ASSET_STATUSES, DEFAULT_TRANSFER_REASONS } from "../../shared/referenceData.js";
import { getAssetLocationAfterReturn, getAssetLocation, normalizeLocation } from "../../shared/assetRules.js";
import { ensureAssetColumns } from '../lib/assetDates.js';
import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { accountKnoxId } from '../../shared/accountIdentity.js';
import { config } from '../config.js';
import { seed } from '../../src/data/seed.js';
import { getDuplicateLoanIds, removeDuplicateLoans } from '../lib/loanDuplicates.js';
import { splitPartialReturn } from '../lib/loanReturnSplit.js';
import { returnAssetToIt } from '../lib/assetLoans.js';
import { DEVICE_KEYS, EQUIPMENT_KEYS } from '../../shared/equipment.js';
import { splitReturnedEquipment } from '../../shared/returnedEquipment.js';


import { assetLocationForWrite, normalizeStoredLocations } from '../lib/assetLocations.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';

// Ensure data directory exists
const dbDir = path.dirname(config.dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Open / initialize SQLite database
export const db = new DatabaseSync(config.dbPath);

// Enable WAL mode and foreign keys for high concurrency & performance
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export { DEFAULT_TRANSFER_REASONS } from '../../shared/referenceData.js';

export function initDatabase() {
  // 1. Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT,
      role TEXT NOT NULL DEFAULT 'OPERATOR',
      knox_id TEXT,
      title TEXT,
      created_at TEXT NOT NULL,
      last_login TEXT
    );
  `);

  try {
    db.exec('ALTER TABLE users ADD COLUMN title TEXT;');
  } catch {
    // column already exists
  }

  // 2. Assets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT,
      model TEXT,
      serial TEXT,
      status TEXT NOT NULL DEFAULT 'Available',
      location TEXT,
      owner TEXT,
      department TEXT,
      purchase_date TEXT,
      condition TEXT,
      notes TEXT,
      updated TEXT,
      created_at TEXT NOT NULL
    );
  `);

  ensureAssetColumns(db);

  // 3. Loans table
  db.exec(`
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      asset_code TEXT NOT NULL,
      assignee TEXT NOT NULL,
      department TEXT,
      knox_id TEXT,
      location TEXT,
      ip TEXT,
      start_date TEXT,
      pickup_date TEXT,
      end_date TEXT,
      return_date TEXT,
      returned_date TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      equipment_json TEXT,
      others TEXT,
      note TEXT,
      purpose TEXT,
      assignee_type TEXT DEFAULT 'Business traveler',
      ready_for_pickup INTEGER DEFAULT 0,
      returned_equipment_json TEXT,
      return_status TEXT,
      is_archived INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Ensure is_archived column exists if table was created previously without it
  try {
    const loanCols = db.prepare('PRAGMA table_info(loans)').all().map((c) => c.name);
    if (!loanCols.includes('is_archived')) {
      db.exec('ALTER TABLE loans ADD COLUMN is_archived INTEGER DEFAULT 0;');
    }
  } catch (e) {
    console.warn('Note checking loans schema:', e.message);
  }
  for (const [column, definition] of [
    ['ready_for_pickup', 'INTEGER DEFAULT 0'],
    ['returned_equipment_json', 'TEXT'],
    ['return_status', 'TEXT'],
    ['transfer_group_id', 'TEXT'],
    ['transfer_parent_id', 'TEXT'],
    ['transfer_recipient_id', 'TEXT'],
    ['return_group_id', 'TEXT'],
    ['return_parent_id', 'TEXT'],
    ['return_remaining_id', 'TEXT'],
  ]) {
    try { db.exec(`ALTER TABLE loans ADD COLUMN ${column} ${definition};`); } catch { /* Column already exists. */ }
  }

  ensureLoanActivity(db);

  // 4. Ownership history table
  db.exec(`
    CREATE TABLE IF NOT EXISTS ownership_history (
      id TEXT PRIMARY KEY,
      asset_code TEXT NOT NULL,
      previous_owner TEXT,
      new_owner TEXT,
      date TEXT NOT NULL,
      reason TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 5. Reference departments & locations
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS asset_categories (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS asset_statuses (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );
  `);
  const insertStatus = db.prepare('INSERT OR IGNORE INTO asset_statuses (id, name) VALUES (?, ?)');
  DEFAULT_ASSET_STATUSES.forEach((name) => insertStatus.run(`status-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name));
  const existingCategories = db.prepare('SELECT COUNT(*) as count FROM asset_categories').get().count;
  if (!existingCategories) {
    const categories = db.prepare("SELECT DISTINCT category FROM assets WHERE category IS NOT NULL AND TRIM(category) <> ''").all();
    const insertCategory = db.prepare('INSERT OR IGNORE INTO asset_categories (id, name) VALUES (?, ?)');
    categories.forEach((row, index) => insertCategory.run(`cat-${index + 1}`, row.category));
  }

  // 6. Employees directory table
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      department TEXT,
      position TEXT,
      knox_id TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 7. Transfer reasons table
  db.exec(`
    CREATE TABLE IF NOT EXISTS transfer_reasons (
      id TEXT PRIMARY KEY,
      reason TEXT UNIQUE NOT NULL,
      is_default INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // 8. Import backup snapshots table
  db.exec(`
    CREATE TABLE IF NOT EXISTS import_backups (
      id TEXT PRIMARY KEY,
      snapshot_json TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 9. Audit logs table
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT,
      user_id TEXT,
      username TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 10. Performance indices
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_assets_code ON assets(code);
    CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
    CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category);
    CREATE INDEX IF NOT EXISTS idx_assets_location ON assets(location);
    CREATE INDEX IF NOT EXISTS idx_loans_asset_code ON loans(asset_code);
    CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);
    CREATE INDEX IF NOT EXISTS idx_loans_assignee ON loans(assignee);
    CREATE INDEX IF NOT EXISTS idx_history_asset_code ON ownership_history(asset_code);
    CREATE INDEX IF NOT EXISTS idx_employees_name ON employees(name);
    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at);
  `);

  ensureSavedChangeUndo(db);
  withoutActivityTracking(() => {
    seedDefaultData();
    normalizeStoredLocations(db);
    removeExactDuplicateLoans();
    migrateLegacyPartialReturns();
    ensureAvailableAssetCustody(db);
    ensureDepartmentDirectory(db);
  });
}

/** Split pre-link partial-return rows and reconcile assets already recorded as returned. */
function migrateLegacyPartialReturns() {
  const candidates = db.prepare(`
    SELECT * FROM loans
    WHERE LOWER(COALESCE(return_status, '')) = 'partial'
      AND COALESCE(NULLIF(return_date, ''), NULLIF(returned_date, '')) IS NOT NULL
      AND COALESCE(return_group_id, '') = ''
      AND COALESCE(return_parent_id, '') = ''
      AND COALESCE(return_remaining_id, '') = ''
  `).all().flatMap((loan) => {
    let equipment = {}, received = {};
    try { equipment = JSON.parse(loan.equipment_json || '{}'); } catch { /* Leave malformed legacy records unchanged. */ }
    try { received = JSON.parse(loan.returned_equipment_json || '{}'); } catch { /* Leave malformed legacy records unchanged. */ }
    const issued = { ...equipment, Laptop: loan.asset_code || equipment.Laptop || '', Others: loan.others || equipment.Others || '' };
    const split = splitReturnedEquipment(issued, received);
    const hasReturnedItems = EQUIPMENT_KEYS.some((key) => {
      const value = String(split.returned[key] ?? '').trim();
      return value && value !== '0';
    });
    return split.hasRemaining && hasReturnedItems ? [{ loan, issued, received, split }] : [];
  });
  if (!candidates.length) return;

  createSnapshot(`Before migration: split ${candidates.length} legacy partial return${candidates.length === 1 ? '' : 's'}`);
  db.exec('BEGIN TRANSACTION;');
  try {
    const activeRows = db.prepare(`
      SELECT * FROM loans
      WHERE COALESCE(NULLIF(return_date, ''), NULLIF(returned_date, '')) IS NULL
        AND COALESCE(is_archived, 0) = 0
        AND (COALESCE(pickup_date, '') <> '' OR status = 'Active')
    `).all();
    const hasOtherActiveCustody = (sourceId, assetCode) => activeRows.some((row) => {
      if (row.id === sourceId) return false;
      let equipment = {};
      try { equipment = JSON.parse(row.equipment_json || '{}'); } catch { return false; }
      return [row.asset_code, equipment.Monitor].some((code) => String(code || '').trim().toLowerCase() === assetCode.toLowerCase());
    });
    const hasReturnHistory = db.prepare(`
      SELECT id FROM ownership_history
      WHERE asset_code = ? COLLATE NOCASE AND LOWER(COALESCE(new_owner, '')) = LOWER(?)
        AND reason = 'Device Returned' AND date = ?
      LIMIT 1
    `);
    const insertHistory = db.prepare(`
      INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let migrated = 0;
    for (const { loan, issued, received, split } of candidates) {
      const returnDate = loan.return_date || loan.returned_date;
      const remainingLoan = splitPartialReturn(db, loan, issued, received, returnDate, loan.note || '');
      if (!remainingLoan) continue;
      migrated++;

      const borrowers = new Set([loan.assignee, loan.knox_id].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean));
      for (const key of DEVICE_KEYS) {
        const code = String(split.returned[key] || '').trim();
        if (!code || code === '0') continue;
        const asset = db.prepare('SELECT id, code, owner, status FROM assets WHERE code = ? COLLATE NOCASE').get(code);
        if (!asset) continue;
        const ownerKey = String(asset.owner || '').trim().toLowerCase();
        const ownerIsBorrower = borrowers.has(ownerKey);
        const ownerIsIt = ownerKey === DEFAULT_OWNER.toLowerCase();
        if (!ownerIsBorrower && !ownerIsIt) continue;
        if (hasOtherActiveCustody(loan.id, asset.code.trim().toLowerCase())) continue;

        if (ownerIsBorrower || asset.status !== 'Available') returnAssetToIt(db, asset.code, returnDate);
        if (!hasReturnHistory.get(asset.code, DEFAULT_OWNER, returnDate)) {
          insertHistory.run(
            `hist-${randomUUID()}`,
            asset.code,
            asset.owner || loan.assignee,
            DEFAULT_OWNER,
            returnDate,
            'Device Returned',
            `Legacy partial return reconciled from loan ${loan.id}.`,
            new Date().toISOString(),
          );
        }
      }
    }
    db.exec('COMMIT;');
    console.info(`Split ${migrated} legacy partial return record${migrated === 1 ? '' : 's'} and reconciled returned device history.`);
  } catch (error) {
    db.exec('ROLLBACK;');
    console.warn('Could not migrate legacy partial returns:', error.message);
  }
}

function removeExactDuplicateLoans() {
  const invalidStartDates = db.prepare(`
    SELECT id FROM loans
    WHERE COALESCE(pickup_date, '') = ''
      AND COALESCE(start_date, '') <> ''
      AND COALESCE(NULLIF(return_date, ''), NULLIF(returned_date, '')) IS NOT NULL
      AND substr(start_date, 1, 10) > substr(COALESCE(NULLIF(return_date, ''), NULLIF(returned_date, '')), 1, 10)
  `).all();
  const duplicateIds = getDuplicateLoanIds(db);
  if (!invalidStartDates.length && !duplicateIds.length) return;

  createSnapshot(`Before loan cleanup: ${duplicateIds.length} duplicate records and ${invalidStartDates.length} invalid start dates`);
  db.exec('BEGIN TRANSACTION;');
  try {
    if (invalidStartDates.length) {
      const clearInvalidStartDate = db.prepare("UPDATE loans SET start_date = '' WHERE id = ?");
      for (const { id } of invalidStartDates) clearInvalidStartDate.run(id);
    }

    const removedCount = removeDuplicateLoans(db);
    db.exec('COMMIT;');
    console.info(`Loan cleanup removed ${removedCount} exact duplicate record${removedCount === 1 ? '' : 's'} and cleared ${invalidStartDates.length} impossible start date${invalidStartDates.length === 1 ? '' : 's'}.`);
  } catch (error) {
    db.exec('ROLLBACK;');
    console.warn('Could not remove exact duplicate loan records:', error.message);
  }
}

/** Environment accounts provision a new installation once, never overwrite managed accounts. */
function seedInitialAccounts() {
  db.exec('CREATE TABLE IF NOT EXISTS app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  db.exec('SAVEPOINT account_bootstrap');
  try {
    const initialized = db.prepare('SELECT value FROM app_metadata WHERE key = ?').get('accounts_initialized');
    if (!initialized) {
      // Existing installations retain every saved password, profile, role and deletion.
      if (db.prepare('SELECT COUNT(*) AS count FROM users').get().count === 0) {
        const insert = db.prepare(`INSERT INTO users (id, username, password_hash, full_name, role, knox_id, title, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
        const now = new Date().toISOString();
        const admin = config.initialAdmin;
        const adminKnox = String(admin.knoxId).trim();
        insert.run('usr-admin-01', adminKnox, bcrypt.hashSync(admin.password, 10), admin.fullName, 'ADMIN', adminKnox, 'IT Administrator', now);
        for (const operator of config.operators || []) {
          const knoxId = accountKnoxId(operator);
          const username = knoxId;
          const key = knoxId.toLowerCase();
          const conflict = db.prepare(`SELECT id FROM users WHERE LOWER(TRIM(username)) IN (?, ?)
            OR LOWER(TRIM(knox_id)) IN (?, ?)`).get(key, key, key, key);
          if (conflict) continue;
          insert.run('usr-' + randomUUID(), username, bcrypt.hashSync(operator.password, 10), operator.fullName || '',
            operator.role === 'ADMIN' ? 'ADMIN' : 'OPERATOR', knoxId, operator.title || 'Operator', now);
        }
      }
      db.prepare('INSERT INTO app_metadata (key, value) VALUES (?, ?)').run('accounts_initialized', new Date().toISOString());
    }
    db.exec('RELEASE SAVEPOINT account_bootstrap');
  } catch (error) {
    db.exec('ROLLBACK TO SAVEPOINT account_bootstrap; RELEASE SAVEPOINT account_bootstrap');
    throw error;
  }
}

function seedDefaultData() {
  seedInitialAccounts();

  // Seed initial assets if table is empty
  // Operational records are created only by explicit edits or imports.
  const knownCategories = new Set(db.prepare('SELECT name FROM asset_categories').all().map((row) => row.name.toLowerCase()));
  const categoryRows = db.prepare("SELECT DISTINCT category FROM assets WHERE category IS NOT NULL AND TRIM(category) <> ''").all();
  const addCategory = db.prepare('INSERT OR IGNORE INTO asset_categories (id, name) VALUES (?, ?)');
  categoryRows.forEach((row) => {
    if (!knownCategories.has(row.category.toLowerCase())) {
      addCategory.run(`cat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, row.category);
      knownCategories.add(row.category.toLowerCase());
    }
  });

  // Seed reference departments
  const countDepts = db.prepare('SELECT COUNT(*) as count FROM departments').get();
  if (countDepts.count === 0 && seed.departments?.length) {
    const insertDept = db.prepare('INSERT INTO departments (id, name) VALUES (?, ?)');
    seed.departments.forEach((dept, idx) => {
      insertDept.run(`dept-${idx + 1}`, dept);
    });
  }

  // Seed reference locations
  const countLocs = db.prepare('SELECT COUNT(*) as count FROM locations').get();
  if (countLocs.count === 0 && seed.locations?.length) {
    const insertLoc = db.prepare('INSERT INTO locations (id, name) VALUES (?, ?)');
    seed.locations.forEach((loc, idx) => {
      insertLoc.run(`loc-${idx + 1}`, normalizeLocation(loc));
    });
  }

  // Seed transfer reasons
  const countReasons = db.prepare('SELECT COUNT(*) as count FROM transfer_reasons').get();
  if (countReasons.count === 0) {
    const insertReason = db.prepare(`
      INSERT INTO transfer_reasons (id, reason, is_default, created_at)
      VALUES (?, ?, 1, ?)
    `);
    const now = new Date().toISOString();
    DEFAULT_TRANSFER_REASONS.forEach((reason, idx) => {
      insertReason.run(`tr-${idx + 1}`, reason, now);
    });
  }
}

/**
 * Log an event to audit_logs
 */
export function logAudit(action, entityType, entityId, details = {}, user = null) {
  try {
    const id = `aud-${randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, details_json, user_id, username, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      action,
      entityType,
      entityId ? String(entityId) : null,
      JSON.stringify(details),
      user?.id || null,
      user?.username || 'SYSTEM',
      now
    );
  } catch (err) {
    console.error('Failed to log audit event:', err);
  }
}

/**
 * States Version 1.0.0 state machine integrity reconciliation.
 * Reconciles every asset against all loans according to operational rules.
 */
export function reconcileAllAssetsInDb() {
  return withoutActivityTracking(() => {
    const assets = db.prepare('SELECT * FROM assets').all();
    const loans = db.prepare('SELECT * FROM loans').all();

    let reconciledCount = 0;
    const updates = [];

    const updateAssetStmt = db.prepare(`
      UPDATE assets
      SET status = ?, owner = ?, department = ?, location = ?, updated = ?
      WHERE id = ?
    `);

    for (const asset of assets) {
      if (String(asset.code).trim() === '1') continue;
      const assetLoans = loans.filter(
        (l) => [l.asset_code, JSON.parse(l.equipment_json || '{}')?.Monitor].some((code) => String(code || '').trim().toLowerCase() === String(asset.code || '').trim().toLowerCase())
      );

      // Active loan is one with pickup_date, no return_date or returned_date, and not archived
      const activeLoan = findOutstandingAssetCustody(loans, asset);

      let newStatus = asset.status;
      let newOwner = asset.owner || '';
      let newDept = asset.department || '';
      let newLoc = asset.location || '';

      if (asset.status === 'Under repair') {
        // A manually recorded repair takes precedence over an outstanding loan.
        newLoc = assetLocationForWrite(db, asset.status, asset.location);
      } else if (activeLoan) {
        newStatus = custodyStatusForBorrower(activeLoan.assignee_type);
        newOwner = activeLoan.assignee || asset.owner || '';
        newDept = String(activeLoan.assignee_type || '').toLowerCase() === 'employee' ? activeLoan.department || asset.department || '' : '';
        newLoc = asset.location || activeLoan.department || activeLoan.location || '';
      } else if (asset.status === 'On loan') {
        // Asset marked 'On loan' but has no active picked-up loan
        const hasOtherHolder = Boolean(asset.owner && asset.owner !== DEFAULT_OWNER && asset.owner !== 'None');
        newStatus = hasOtherHolder ? 'Assigned' : 'Available';
        newOwner = hasOtherHolder ? asset.owner : DEFAULT_OWNER;
        newDept = hasOtherHolder ? asset.department : '';
      } else {
        // Check if most recent loan was returned
        const returnedLoan = assetLoans.find((l) => Boolean(l.return_date || l.returned_date || l.status === 'Returned'));
        if (returnedLoan && (!asset.owner || asset.owner === 'None' || asset.owner === DEFAULT_OWNER)) {
          newLoc = asset.location || getAssetLocationAfterReturn(asset.status);
          newOwner = DEFAULT_OWNER;
          newDept = '';
          if (asset.status !== 'Damaged' && asset.status !== 'Under repair' && asset.status !== 'Retired') {
            newStatus = 'Available';
          }
        } else {
          // Enforce invariants:
          const hasHolder = Boolean(asset.owner && asset.owner !== DEFAULT_OWNER && asset.owner !== 'None');
          if (hasHolder && asset.status === 'Available') {
            newStatus = 'Assigned';
          } else if (!hasHolder && asset.status === 'Assigned') {
            newStatus = 'Available';
            newOwner = DEFAULT_OWNER;
            newDept = '';
          }
        }
      }

      newLoc = assetLocationForWrite(db, newStatus, newLoc, '');

      if (
        newStatus !== asset.status ||
        newOwner !== asset.owner ||
        newDept !== asset.department ||
        newLoc !== asset.location
      ) {
        updateAssetStmt.run(newStatus, newOwner, newDept, newLoc, asset.updated || '', asset.id);
        reconciledCount++;
        updates.push({
          code: asset.code,
          before: { status: asset.status, owner: asset.owner },
          after: { status: newStatus, owner: newOwner },
        });
      }
    }

    return { reconciledCount, updates };
  });
}

/**
 * Creates a rollback snapshot in import_backups table
 */
export function createSnapshot(description = 'Pre-import state snapshot') {
  const assets = db.prepare('SELECT * FROM assets').all();
  const loans = db.prepare('SELECT * FROM loans').all();
  const employees = db.prepare('SELECT * FROM employees').all();
  const departments = db.prepare('SELECT * FROM departments').all();
  const locations = db.prepare('SELECT * FROM locations').all();

  const getHistory = db.prepare('SELECT * FROM ownership_history WHERE asset_code = ?');
  const enrichedAssets = assets.map((a) => ({
    ...a,
    ownershipHistory: getHistory.all(a.code),
  }));

  const snapshot = {
    timestamp: new Date().toISOString(),
    description,
    assets: enrichedAssets,
    loans,
    employees,
    departments,
    locations,
  };

  const id = `snap-${Date.now()}`;
  db.prepare(`
    INSERT INTO import_backups (id, snapshot_json, description, created_at)
    VALUES (?, ?, ?, ?)
  `).run(id, JSON.stringify(snapshot), description, new Date().toISOString());

  return id;
}
import { findOutstandingAssetCustody } from '../../shared/assetReturns.js';
import { ensureAvailableAssetCustody } from '../lib/assetCustody.js';

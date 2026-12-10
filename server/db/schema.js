import { ensureLoanActivity } from '../lib/assetActivity.js';
import { ensureAssetColumns } from '../lib/assetDates.js';
import { ensureSavedChangeUndo } from '../lib/savedChangeUndo.js';

function addMissingColumns(db, table, definitions) {
  const columns = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name));
  for (const [column, definition] of definitions) {
    if (!columns.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

/** Set up a fresh or existing inventory database without seeding or reconciling records. */
export function ensureInventorySchema(db) {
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

  addMissingColumns(db, 'users', [['title', 'TEXT']]);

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

  addMissingColumns(db, 'loans', [
    ['is_archived', 'INTEGER DEFAULT 0'],
    ['ready_for_pickup', 'INTEGER DEFAULT 0'],
    ['returned_equipment_json', 'TEXT'],
    ['return_status', 'TEXT'],
    ['transfer_group_id', 'TEXT'],
    ['transfer_parent_id', 'TEXT'],
    ['transfer_recipient_id', 'TEXT'],
    ['return_group_id', 'TEXT'],
    ['return_parent_id', 'TEXT'],
    ['return_remaining_id', 'TEXT'],
  ]);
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
}

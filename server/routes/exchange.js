import { trimDirectoryFields, trimDirectoryValue } from '../../shared/directoryFields.js';
import { restoreRecordActivity, withoutActivityTracking } from '../lib/assetActivity.js';
import { saveAssetIssuedFields } from '../lib/assetIssuedFields.js';
import { getLoanLocation } from '../../shared/loanLocations.js';
import { randomUUID } from 'node:crypto';
import { normalizePcRecord } from '../../shared/pcReferences.js';
import { Router } from 'express';
import { db, dailyBackups, logAudit, createSnapshot, reconcileAllAssetsInDb } from '../db/database.js';
import { authenticate, requireAdminAccount } from '../middleware/auth.js';
import { tracksEndDate } from '../loanRules.js';
import packageMetadata from '../../package.json' with { type: 'json' };
import { findLoanMatchIndex } from '../../shared/loanIdentity.js';

import { todayIso } from '../lib/dates.js';
import { exportLoanRow } from '../lib/loanRows.js';
import { formatAssetRow, exportOwnershipRow } from '../lib/assetRows.js';
import { removeDuplicateLoans } from '../lib/loanDuplicates.js';
import { getAssetLocation, normalizeLocation } from '../../shared/assetRules.js';
import { assetLocationForWrite, normalizeStoredLocations } from '../lib/assetLocations.js';
import { BackupSettingsError } from '../lib/dailyBackups.js';

export const exchangeRouter = Router();
export const dailyBackupRouter = Router();
dailyBackupRouter.use(authenticate, requireAdminAccount);

// GET /api/exchange/export (Export entire database as structured JSON)
exchangeRouter.get('/export', (req, res) => {
  const assets = db.prepare("SELECT * FROM assets WHERE TRIM(code) <> '1' ORDER BY code ASC").all();
  const getHistory = db.prepare('SELECT * FROM ownership_history WHERE asset_code = ? ORDER BY date DESC, created_at DESC');

  const enrichedAssets = assets.map((asset) => formatAssetRow(asset, getHistory.all(asset.code), exportOwnershipRow));

  const loans = db.prepare('SELECT * FROM loans ORDER BY created_at DESC').all().map(exportLoanRow);

  const employees = db.prepare('SELECT id, name, department, position, knox_id FROM employees ORDER BY name ASC').all();
  const departments = db.prepare('SELECT name FROM departments ORDER BY name ASC').all().map((d) => d.name);
  const locations = db.prepare('SELECT name FROM locations ORDER BY name ASC').all().map((l) => l.name);
  const transferReasons = db.prepare('SELECT reason FROM transfer_reasons ORDER BY created_at ASC').all().map((r) => r.reason);

  return res.json({
    success: true,
    version: packageMetadata.version,
    exportedAt: new Date().toISOString(),
    db: {
      assets: enrichedAssets,
      loans,
      employees,
      departments,
      locations,
      transferReasons,
    },
  });
});

// GET /api/exchange/backup-status
exchangeRouter.get('/backup-status', authenticate, requireAdminAccount, (req, res) => {
  const history = db.prepare('SELECT id, description, created_at FROM import_backups ORDER BY created_at DESC LIMIT 50').all();
  const latest = history[0] || null;
  return res.json({
    success: true,
    hasBackup: Boolean(latest),
    latestBackup: latest || null,
    history,
  });
});

// GET /api/exchange/daily-backups (Admin only: server file metadata)
dailyBackupRouter.get('/', async (_req, res) => {
  try {
    return res.json({ success: true, ...await dailyBackups.list() });
  } catch (error) {
    console.error('Could not list daily database backups:', error.message);
    return res.status(500).json({ success: false, error: 'Could not list daily database backups. See the server log for details.' });
  }
});

dailyBackupRouter.get('/folders', async (req, res) => {
  try {
    const result = await dailyBackups.browseFolders({ directory: req.query.directory, roots: req.query.roots === 'true' });
    return res.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof BackupSettingsError) return res.status(400).json({ success: false, error: error.message });
    console.error('Could not browse backup folders:', error.message);
    return res.status(500).json({ success: false, error: 'Could not browse backup folders. See the server log for details.' });
  }
});

dailyBackupRouter.put('/settings', async (req, res) => {
  try {
    const settings = await dailyBackups.updateSettings(req.body || {});
    logAudit('UPDATE_DAILY_BACKUP_SETTINGS', 'exchange', 'daily-backups', settings, req.user);
    return res.json({ success: true, settings });
  } catch (error) {
    if (error instanceof BackupSettingsError) return res.status(400).json({ success: false, error: error.message });
    console.error('Could not save daily backup settings:', error.message);
    return res.status(500).json({ success: false, error: 'Could not save daily backup settings. See the server log for details.' });
  }
});

dailyBackupRouter.delete('/files/:day', async (req, res) => {
  try {
    const file = await dailyBackups.deleteFile(req.params.day, req.body);
    if (!file) return res.status(404).json({ success: false, error: 'Backup file no longer exists. Refresh history.' });
    logAudit('DELETE_DAILY_BACKUP', 'exchange', file.day, file, req.user);
    return res.json({ success: true });
  } catch (error) {
    if (error instanceof BackupSettingsError) return res.status(error.status).json({ success: false, error: error.message });
    console.error('Could not delete daily database backup:', error.message);
    return res.status(500).json({ success: false, error: 'Could not delete the backup file. See the server log for details.' });
  }
});

// POST /api/exchange/backup (Admin only: manual restore point)
exchangeRouter.post('/backup', authenticate, requireAdminAccount, (req, res) => {
  if (req.body?.description !== undefined && typeof req.body.description !== 'string') return res.status(400).json({ success: false, error: 'Restore point note must be text.' });
  const description = String(req.body?.description || '').trim() || 'Manual restore point';
  if (description.length > 200) return res.status(400).json({ success: false, error: 'Restore point note must be 200 characters or fewer.' });
  try {
    const snapshotId = createSnapshot(description);
    const backup = db.prepare('SELECT id, description, created_at FROM import_backups WHERE id = ?').get(snapshotId);
    logAudit('CREATE_BACKUP', 'exchange', snapshotId, { description }, req.user);
    return res.status(201).json({ success: true, backup });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Could not create restore point.' });
  }
});

// DELETE /api/exchange/backup/:id (Admin only: delete a restore point)
exchangeRouter.delete('/backup/:id', authenticate, requireAdminAccount, (req, res) => {
  const backup = db.prepare('SELECT id, description, created_at FROM import_backups WHERE id = ?').get(req.params.id);
  if (!backup) return res.status(404).json({ success: false, error: 'Restore point not found.' });
  db.prepare('DELETE FROM import_backups WHERE id = ?').run(backup.id);
  logAudit('DELETE_BACKUP', 'exchange', backup.id, { description: backup.description, createdAt: backup.created_at }, req.user);
  return res.json({ success: true, deletedId: backup.id });
});

// POST /api/exchange/import (Protected: Import with automated rollback point)
exchangeRouter.post('/import', authenticate, (req, res) => {
  const { assets = [], loans = [], overwrite = false } = req.body || {};

  if (!Array.isArray(assets) && !Array.isArray(loans)) {
    return res.status(400).json({ success: false, error: 'Assets or loans array is required.' });
  }

  const now = new Date().toISOString();
  const snapshotId = createSnapshot(`Pre-import snapshot before importing ${assets.length} assets and ${loans.length} loans`);

  db.exec('BEGIN TRANSACTION;');
  try {
    let importedAssetsCount = 0;
    let updatedAssetsCount = 0;
    let importedLoansCount = 0;
    let updatedLoansCount = 0;

    // 1. Process Assets
    if (assets.length > 0) {
      const getAssetStmt = db.prepare('SELECT * FROM assets WHERE LOWER(code) = LOWER(?)');
      const insertAssetStmt = db.prepare(`
        INSERT INTO assets (id, code, name, category, model, serial, status, location, owner, department, purchase_date, warranty_expiration_date, condition, notes, updated, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updateAssetStmt = db.prepare(`
        UPDATE assets
        SET name = ?, category = ?, model = ?, serial = ?, status = ?, location = ?, owner = ?, department = ?, purchase_date = ?, warranty_expiration_date = ?, condition = ?, notes = ?, updated = ?
        WHERE id = ?
      `);
      const insertHistoryStmt = db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const rawAsset of assets.filter((asset) => String(asset.code).trim() !== '1')) {
        const a = trimDirectoryFields(rawAsset);
        if (!a.code) continue;
        const codeTrimmed = String(a.code).trim();
        const existing = getAssetStmt.get(codeTrimmed);

        if (existing) {
          if (overwrite) {
            updateAssetStmt.run(
              a.name || existing.name,
              a.category || existing.category,
              a.model || existing.model,
              a.serial || existing.serial,
              a.status || existing.status,
              assetLocationForWrite(db, a.status || existing.status, a.location || existing.location),
              a.owner !== undefined ? a.owner : existing.owner,
              trimDirectoryValue(a.department !== undefined ? a.department : existing.department),
              a.purchaseDate || existing.purchase_date || '',
              a.warrantyExpirationDate ?? a.warranty_expiration_date ?? existing.warranty_expiration_date ?? '',
              a.condition || existing.condition,
              a.notes || existing.notes,
              todayIso(),
              existing.id
            );

            if (a.owner && a.owner !== existing.owner) {
              insertHistoryStmt.run(
                `hist-${randomUUID()}`,
                codeTrimmed,
                existing.owner || 'None',
                a.owner,
                a.issuedDate || todayIso(),
                'Import Overwrite',
                'Updated via data exchange import',
                now
              );
            }
            saveAssetIssuedFields(db, existing.id, a);
            updatedAssetsCount++;
          }
        } else {
          // Fresh insert
          const newId = a.id || `ast-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          insertAssetStmt.run(
            newId,
            codeTrimmed,
            a.name || codeTrimmed,
            a.category || 'Laptop',
            a.model || '',
            a.serial || '',
            a.status || (a.owner ? 'Assigned' : 'Available'),
            assetLocationForWrite(db, a.status || (a.owner ? 'Assigned' : 'Available'), a.location),
            a.owner || '',
            a.department || '',
            a.purchaseDate || '',
            a.warrantyExpirationDate || a.warranty_expiration_date || '',
            a.condition || 'Good',
            a.notes || '',
            a.updated || todayIso(),
            now
          );

          if (a.owner) {
            insertHistoryStmt.run(
              `hist-${randomUUID()}`,
              codeTrimmed,
              'None',
              a.owner,
              a.issuedDate || todayIso(),
              'Initial Import',
              'Registered via data exchange import',
              now
            );
          }
          saveAssetIssuedFields(db, newId, a);
          importedAssetsCount++;
        }
      }
    }

    // 2. Process Loans
    if (loans.length > 0) {
      const insertLoanStmt = db.prepare(`
        INSERT INTO loans (id, asset_code, assignee, department, knox_id, location, ip, start_date, pickup_date, end_date, return_date, returned_date, status, equipment_json, returned_equipment_json, return_status, ready_for_pickup, others, note, purpose, assignee_type, is_archived, created_at, transfer_group_id, transfer_parent_id, transfer_recipient_id, return_group_id, return_parent_id, return_remaining_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          asset_code = excluded.asset_code,
          assignee = excluded.assignee,
          department = excluded.department,
          knox_id = excluded.knox_id,
          location = excluded.location,
          ip = excluded.ip,
          start_date = excluded.start_date,
          pickup_date = excluded.pickup_date,
          end_date = excluded.end_date,
          return_date = excluded.return_date,
          returned_date = excluded.returned_date,
          status = excluded.status,
          equipment_json = excluded.equipment_json,
          returned_equipment_json = excluded.returned_equipment_json,
          return_status = excluded.return_status,
          ready_for_pickup = excluded.ready_for_pickup,
          others = excluded.others,
          note = excluded.note,
          purpose = excluded.purpose,
          assignee_type = excluded.assignee_type,
          is_archived = excluded.is_archived,
          transfer_group_id = excluded.transfer_group_id,
          transfer_parent_id = excluded.transfer_parent_id,
          transfer_recipient_id = excluded.transfer_recipient_id,
          return_group_id = excluded.return_group_id,
          return_parent_id = excluded.return_parent_id,
          return_remaining_id = excluded.return_remaining_id
      `);
      const existingLoans = db.prepare('SELECT * FROM loans').all();

      for (const rawLoan of loans) {
        const l = trimDirectoryFields(normalizePcRecord(rawLoan));
        const matchingIndex = findLoanMatchIndex(existingLoans, l);
        const matchingLoan = matchingIndex >= 0 ? existingLoans[matchingIndex] : null;
        const newLoanId = matchingLoan?.id || l.id || `loan-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const assetCode = String(l.assetCode || l.equipment?.Laptop || '').trim();
        const assigneeType = l.assigneeType || 'Business traveler';
        insertLoanStmt.run(
          newLoanId,
          assetCode,
          l.assignee || 'Borrower',
          l.department || '',
          l.knoxId || '',
          getLoanLocation(l),
          l.ip || '',
          l.startDate || '',
          l.pickupDate || '',
          tracksEndDate(assigneeType) ? (l.endDate || '') : '',
          l.returnDate || '',
          l.returnedDate || '',
          l.status || 'Active',
          JSON.stringify(l.equipment || { Adapter: 1, Cable: 1 }),
          l.returnedEquipment ? JSON.stringify(l.returnedEquipment) : null,
          l.returnStatus || '',
          l.readyForPickup ? 1 : 0,
          l.others || '',
          l.note || '',
          l.purpose || '',
          assigneeType,
          l.returnDate || l.returnedDate ? 1 : 0,
          now,
          l.transferGroupId || '',
          l.transferParentId || '',
          l.transferRecipientId || '',
          l.returnGroupId || '',
          l.returnParentId || '',
          l.returnRemainingId || ''
        );
        const savedLoan = db.prepare('SELECT * FROM loans WHERE id = ?').get(newLoanId);
        if (matchingLoan) {
          existingLoans[matchingIndex] = savedLoan;
          updatedLoansCount++;
        } else {
          existingLoans.push(savedLoan);
          importedLoansCount++;
        }
      }

      // Previous imports could have inserted the same semantic row under new IDs.
      // Remove only exact loan clones, preserving records whose dates or details differ.
      removeDuplicateLoans(db);
    }

    db.exec('COMMIT;');

    // Run reconciliation after commit
    reconcileAllAssetsInDb();
    ensureAvailableAssetCustody(db);

    logAudit('IMPORT_DATA', 'exchange', snapshotId, {
      importedAssetsCount,
      updatedAssetsCount,
      importedLoansCount,
      updatedLoansCount,
      overwrite,
    }, req.user);

    return res.json({
      success: true,
      message: 'Data import completed successfully.',
      summary: {
        snapshotId,
        importedAssets: importedAssetsCount,
        updatedAssets: updatedAssetsCount,
        importedLoans: importedLoansCount,
        updatedLoans: updatedLoansCount,
      },
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Import failed:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/exchange/revert (Protected: Rollback to previous snapshot)
exchangeRouter.post('/revert', authenticate, requireAdminAccount, (req, res) => withoutActivityTracking(() => {
  const requestedId = String(req.body?.snapshotId || '').trim();
  const latestSnapshot = requestedId
    ? db.prepare('SELECT * FROM import_backups WHERE id = ?').get(requestedId)
    : db.prepare('SELECT * FROM import_backups ORDER BY created_at DESC LIMIT 1').get();
  if (!latestSnapshot) {
    return res.status(404).json({ success: false, error: 'No backup snapshot available to revert.' });
  }

  let snapshot;
  try {
    snapshot = JSON.parse(latestSnapshot.snapshot_json);
  } catch (e) {
    return res.status(500).json({ success: false, error: 'Snapshot data is corrupted.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    createSnapshot(`Before restoring ${latestSnapshot.description || latestSnapshot.id}`);
    // 1. Clear existing working tables
    db.exec('DELETE FROM ownership_history;');
    db.exec('DELETE FROM assets;');
    db.exec('DELETE FROM loans;');
    db.exec('DELETE FROM employees;');
    db.exec('DELETE FROM departments;');
    db.exec('DELETE FROM locations;');

    // Restore department references before records so directory triggers reuse snapshot IDs.
    if (Array.isArray(snapshot.departments)) {
      const insertDept = db.prepare('INSERT INTO departments (id, name) VALUES (?, ?)');
      snapshot.departments.forEach((d, idx) => {
        insertDept.run(d.id || `dept-${idx}`, d.name || d);
      });
    }

    // 2. Restore Assets & History
    const insertAsset = db.prepare(`
      INSERT INTO assets (id, code, name, category, model, serial, status, location, owner, department, purchase_date, warranty_expiration_date, condition, notes, updated, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertHistory = db.prepare(`
      INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    if (Array.isArray(snapshot.assets)) {
      for (const a of snapshot.assets) {
        insertAsset.run(
          a.id,
          a.code,
          a.name,
          a.category,
          a.model,
          a.serial,
          a.status,
          getAssetLocation(a.status, a.location),
          a.owner,
          a.department,
          a.purchase_date || a.purchaseDate || '',
          a.warranty_expiration_date || a.warrantyExpirationDate || '',
          a.condition,
          a.notes,
          a.updated,
          a.created_at
        );
        saveAssetIssuedFields(db, a.id, a);
        restoreRecordActivity(db, 'assets', a.id, a);
        if (Array.isArray(a.ownershipHistory)) {
          for (const h of a.ownershipHistory) {
            insertHistory.run(
              h.id || `hist-${randomUUID()}`,
              a.code,
              h.previous_owner || h.previousOwner || 'None',
              h.new_owner || h.newOwner || 'None',
              h.date || todayIso(),
              h.reason || '',
              h.notes || '',
              h.created_at || new Date().toISOString()
            );
          }
        }
      }
    }

    // 3. Restore Loans
    if (Array.isArray(snapshot.loans)) {
      const insertLoan = db.prepare(`
        INSERT INTO loans (id, asset_code, assignee, department, knox_id, location, ip, start_date, pickup_date, end_date, return_date, returned_date, status, equipment_json, returned_equipment_json, return_status, ready_for_pickup, others, note, purpose, assignee_type, is_archived, created_at, transfer_group_id, transfer_parent_id, transfer_recipient_id, return_group_id, return_parent_id, return_remaining_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const l of snapshot.loans) {
        const assigneeType = l.assignee_type || l.assigneeType || 'Business traveler';
        insertLoan.run(
          l.id,
          l.asset_code || l.assetCode,
          l.assignee,
          l.department,
          l.knox_id || l.knoxId,
          getLoanLocation(l),
          l.ip,
          l.start_date || l.startDate,
          l.pickup_date || l.pickupDate,
          tracksEndDate(assigneeType) ? (l.end_date || l.endDate || '') : '',
          l.return_date || l.returnDate,
          l.returned_date || l.returnedDate,
          l.status,
          l.equipment_json || JSON.stringify(l.equipment || {}),
          l.returned_equipment_json || (l.returnedEquipment ? JSON.stringify(l.returnedEquipment) : null),
          l.return_status || l.returnStatus || '',
          l.ready_for_pickup !== undefined ? l.ready_for_pickup : (l.readyForPickup ? 1 : 0),
          l.others,
          l.note,
          l.purpose,
          assigneeType,
          l.is_archived !== undefined ? l.is_archived : (l.isArchived ? 1 : 0),
          l.created_at || new Date().toISOString(),
          l.transfer_group_id || l.transferGroupId || '',
          l.transfer_parent_id || l.transferParentId || '',
          l.transfer_recipient_id || l.transferRecipientId || '',
          l.return_group_id || l.returnGroupId || '',
          l.return_parent_id || l.returnParentId || '',
          l.return_remaining_id || l.returnRemainingId || ''
        );
        restoreRecordActivity(db, 'loans', l.id, l);
      }
    }

    // 4. Restore Employees
    if (Array.isArray(snapshot.employees)) {
      const insertEmp = db.prepare(`
        INSERT INTO employees (id, name, department, position, knox_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const emp of snapshot.employees) {
        insertEmp.run(emp.id, emp.name, emp.department, emp.position || '', emp.knox_id || emp.knoxId || '', emp.created_at || emp.createdAt || new Date().toISOString());
      }
    }

    // 5. Restore Departments & Locations
    if (Array.isArray(snapshot.locations)) {
      const insertLoc = db.prepare('INSERT INTO locations (id, name) VALUES (?, ?)');
      snapshot.locations.forEach((l, idx) => {
        insertLoc.run(l.id || `loc-${idx}`, l.name || l);
      });
    }

    // Apply current location rules to restored working records without changing snapshots.
    normalizeStoredLocations(db);
    ensureAvailableAssetCustody(db);

    // 6. Delete consumed snapshot
    db.prepare('DELETE FROM import_backups WHERE id = ?').run(latestSnapshot.id);

    db.exec('COMMIT;');
    logAudit('REVERT_IMPORT', 'exchange', latestSnapshot.id, { description: latestSnapshot.description }, req.user);

    return res.json({
      success: true,
      message: `Database successfully reverted to snapshot from ${latestSnapshot.created_at}.`,
      snapshotRestored: latestSnapshot.id,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Revert failed:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}));
import { ensureAvailableAssetCustody } from '../lib/assetCustody.js';

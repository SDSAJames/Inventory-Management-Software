import { custodyStatusForBorrower, requiresKnoxId } from '../../shared/loanRules.js';
import { loanAssetActivity } from '../lib/assetActivity.js';
import { formatAssetRow } from '../lib/assetRows.js';
import { getLoanLocation } from '../../shared/loanLocations.js';
import { DEFAULT_OWNER } from "../../shared/referenceData.js";
import { CABINET_LOCATION, matchesAssetCategory } from '../../shared/assetCategories.js';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { normalizePcRecord, pcAssetCode, loanAssetCodeForUpdate } from '../../shared/pcReferences.js';
import { db, logAudit } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { tracksEndDate } from '../loanRules.js';

import { todayIso } from '../lib/dates.js';
import { computeLoanStatus, formatLoanRow } from '../lib/loanRows.js';

import { getAssetStatusForLoanEdit, normalizeLocation } from '../../shared/assetRules.js';
import { returnAssetToIt } from '../lib/assetLoans.js';
import { assetLocationForWrite, ensureLocation } from '../lib/assetLocations.js';
import { EQUIPMENT_KEYS } from '../../shared/equipment.js';
import { transferLoan, swapLoanEquipment } from '../lib/loanTransfer.js';
import { canRecordReturn } from '../../shared/loanRules.js';
import { getReturnStatus, splitReturnedEquipment } from '../../shared/returnedEquipment.js';
import { findOutstandingAssetCustody } from '../../shared/assetReturns.js';
import { syncEditedReturnDevices } from '../lib/loanReturnEdits.js';
import { splitPartialReturn } from '../lib/loanReturnSplit.js';

export const loansRouter = Router();
loansRouter.post('/:id/transfer', authenticate, (req, res) => {
  try {
    const targetId = transferLoan(db, req.params.id, req.body || {});
    logAudit('TRANSFER_LOAN', 'loans', req.params.id, { targetId }, req.user);
    return res.json({ success: true, targetId });
  } catch (error) { return res.status(400).json({ success: false, error: error.message }); }
});
loansRouter.post('/:id/swap', authenticate, (req, res) => {
  try {
    const result = swapLoanEquipment(db, req.params.id, req.body || {});
    logAudit('SWAP_LOAN_EQUIPMENT', 'loans', req.params.id, result, req.user);
    return res.json({ success: true, ...result });
  } catch (error) { return res.status(400).json({ success: false, error: error.message }); }
});

// GET /api/loans
loansRouter.get('/', (req, res) => {
  const { status, category, assigneeType, search } = req.query || {};

  let query = 'SELECT * FROM loans WHERE 1=1';
  const params = [];

  if (assigneeType) {
    query += ' AND assignee_type = ?';
    params.push(assigneeType);
  }

  if (search) {
    const s = `%${search.trim().toLowerCase()}%`;
    query += ` AND (
      LOWER(asset_code) LIKE ? OR
      LOWER(assignee) LIKE ? OR
      LOWER(knox_id) LIKE ? OR
      LOWER(location) LIKE ? OR
      LOWER(purpose) LIKE ?
    )`;
    params.push(s, s, s, s, s);
  }

  query += ' ORDER BY created_at DESC';

  const rows = db.prepare(query).all(...params);
  let loans = rows.map(formatLoanRow);

  // Filter by dynamic status or category if requested
  if (status && status !== 'ALL') {
    loans = loans.filter((l) => l.status.toLowerCase() === status.toLowerCase());
  }

  if (category && category !== 'all') {
    if (category === 'scheduled') {
      loans = loans.filter((l) => l.status === 'Scheduled');
    } else if (category === 'loaned') {
      loans = loans.filter((l) => l.status === 'Active');
    } else if (category === 'overdue') {
      loans = loans.filter((l) => l.status === 'Overdue');
    } else if (category === 'returned') {
      loans = loans.filter((l) => l.status === 'Returned');
    }
  }

  return res.json({
    success: true,
    total: loans.length,
    loans,
  });
});

// POST /api/loans/:id/ready — mark an upcoming scheduled loan as ready for pickup
loansRouter.post('/:id/ready', authenticate, (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) return res.status(404).json({ success: false, error: 'Loan not found.' });
  if (computeLoanStatus(loan) !== 'Scheduled') {
    return res.status(409).json({ success: false, error: 'Only scheduled loans can be marked ready for pickup.' });
  }
  const ready = Boolean(req.body?.ready);
  const record = formatLoanRow(loan);
  const code = pcAssetCode(record.assetCode) || pcAssetCode(record.equipment?.Laptop);
  const asset = ready && !loan.ready_for_pickup && code
    ? db.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code) : null;
  const laptop = asset && matchesAssetCategory(asset.category, 'Laptop') ? asset : null;
  if (laptop?.status === 'Under repair') {
    return res.status(409).json({ success: false, error: 'A laptop under repair must leave repair before it can be marked ready.' });
  }
  let cabinetAsset = null;
  db.exec('SAVEPOINT pickup_readiness');
  try {
    db.prepare('UPDATE loans SET ready_for_pickup = ? WHERE id = ?').run(ready ? 1 : 0, loan.id);
    if (laptop) {
      ensureLocation(db, CABINET_LOCATION);
      db.prepare('UPDATE assets SET location = ?, updated = ? WHERE id = ?').run(CABINET_LOCATION, todayIso(), laptop.id);
      cabinetAsset = db.prepare(`SELECT id, location, updated, changed_at AS changedAt,
        changed_by AS changedBy, latest_change AS latestChange FROM assets WHERE id = ?`).get(laptop.id);
    }
    logAudit(ready ? 'MARK_LOAN_READY' : 'UNMARK_LOAN_READY', 'loans', loan.id, {
      readyForPickup: ready, ...(laptop && { assetCode: laptop.code, previousLocation: laptop.location, location: CABINET_LOCATION }),
    }, req.user);
    db.exec('RELEASE pickup_readiness');
  } catch (error) {
    db.exec('ROLLBACK TO pickup_readiness; RELEASE pickup_readiness');
    throw error;
  }
  const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id);
  return res.json({ success: true, loan: formatLoanRow(updated), cabinetAsset });
});

// GET /api/loans/overdue (Dedicated overdue triage)
loansRouter.get('/overdue', (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM loans
    WHERE (return_date IS NULL OR return_date = '')
      AND (returned_date IS NULL OR returned_date = '')
      AND end_date < ?
    ORDER BY end_date ASC
  `).all(todayIso());

  const today = new Date(todayIso());
  const overdueLoans = rows.map((l) => {
    const formatted = formatLoanRow(l);
    const dueDate = new Date(l.end_date);
    const diffTime = Math.max(0, today - dueDate);
    const daysOverdue = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return {
      ...formatted,
      daysOverdue,
    };
  });

  return res.json({
    success: true,
    total: overdueLoans.length,
    loans: overdueLoans,
  });
});

// GET /api/loans/calendar (Calendar aggregated schedule)
loansRouter.get('/calendar', (req, res) => {
  const { month, year } = req.query || {};
  const loans = db.prepare('SELECT * FROM loans ORDER BY start_date ASC').all().map(formatLoanRow);

  // Group events by date
  const eventsByDate = {};
  for (const l of loans) {
    if (l.pickupDate) {
      eventsByDate[l.pickupDate] = eventsByDate[l.pickupDate] || [];
      eventsByDate[l.pickupDate].push({ type: 'pickup', loan: l });
    } else if (l.startDate) {
      eventsByDate[l.startDate] = eventsByDate[l.startDate] || [];
      eventsByDate[l.startDate].push({ type: 'scheduled', loan: l });
    }

    if (l.returnDate) {
      eventsByDate[l.returnDate] = eventsByDate[l.returnDate] || [];
      eventsByDate[l.returnDate].push({ type: 'returned', loan: l });
    } else if (l.endDate) {
      eventsByDate[l.endDate] = eventsByDate[l.endDate] || [];
      eventsByDate[l.endDate].push({ type: 'due', loan: l });
    }
  }

  return res.json({
    success: true,
    eventsByDate,
  });
});

// GET /api/loans/:id
loansRouter.get('/:id', (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan record not found.' });
  }

  const asset = db.prepare('SELECT * FROM assets WHERE code = ?').get(loan.asset_code);

  return res.json({
    success: true,
    loan: {
      ...formatLoanRow(loan),
      assetDetails: asset || null,
    },
  });
});

function missingKnoxId(record) {
  return requiresKnoxId(record.assigneeType ?? 'Business traveler') && !String(record.knoxId ?? '').trim();
}

function insertLoan(record, user) {
  const {
    assetCode,
    assignee,
    department = '',
    knoxId = '',
    location = '',
    ip = '',
    startDate = todayIso(),
    pickupDate = '',
    endDate = '',
    equipment = { Adapter: 1, Cable: 1 },
    others = '',
    note = '',
    purpose = '',
    assigneeType = 'Business traveler',
  } = record;

  const effectiveAssetCode = String(assetCode || equipment?.Laptop || '').trim();
  const effectiveAssignee = String(assignee || '').trim();
  const effectiveKnoxId = String(knoxId || '').trim();
  const effectiveDepartment = String(assigneeType || '').toLowerCase() === 'employee' ? String(department || '').trim() : '';
  const mergedEquipment = {
    ...equipment,
    ...(effectiveAssetCode ? { Laptop: effectiveAssetCode } : {}),
  };

  const effectiveEndDate = tracksEndDate(assigneeType) ? endDate : '';
  const effectiveLocation = getLoanLocation({ location, pickupDate });
  const ownerLocation = effectiveDepartment || effectiveLocation;
  const id = record.id || `loan-${randomUUID()}`;
  const now = new Date().toISOString();
  const initialStatus = pickupDate ? (effectiveEndDate && effectiveEndDate < todayIso() ? 'Overdue' : 'Active') : 'Scheduled';
  const assetStatus = custodyStatusForBorrower(assigneeType);

  ensureLocation(db, effectiveLocation);
  if (pickupDate) ensureLocation(db, ownerLocation);

  // 1. Insert loan
  db.prepare(`
    INSERT INTO loans (id, asset_code, assignee, department, knox_id, location, ip, start_date, pickup_date, end_date, return_date, returned_date, status, equipment_json, others, note, purpose, assignee_type, is_archived, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    effectiveAssetCode,
    effectiveAssignee,
    effectiveDepartment,
    effectiveKnoxId,
    effectiveLocation,
    ip.trim(),
    startDate,
    pickupDate,
    effectiveEndDate,
    '',
    '',
    initialStatus,
    JSON.stringify(mergedEquipment),
    others,
    note,
    purpose,
    assigneeType,
    0,
    now
  );

  // 2. Synchronize asset if pickupDate is set
  const asset = effectiveAssetCode
    ? db.prepare('SELECT id, owner FROM assets WHERE code = ?').get(effectiveAssetCode)
    : null;
  if (asset) {
    if (pickupDate) {
      db.prepare(`
        UPDATE assets
        SET status = ?, owner = ?, location = ?, department = ?, updated = ?
        WHERE code = ?
      `).run(assetStatus, effectiveAssignee, normalizeLocation(ownerLocation), effectiveDepartment, todayIso(), effectiveAssetCode);

      db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `hist-${randomUUID()}`,
        effectiveAssetCode,
        asset.owner || 'None',
        effectiveAssignee,
        pickupDate,
        `Device Loan (${assigneeType})`,
        purpose || note || `Issued by ${user.username}`,
        now
      );
    }
  } else if (effectiveAssetCode && pickupDate) {
    // Auto-create stub asset if asset doesn't exist
    const stubId = `ast-${randomUUID()}`;
    db.prepare(`
      INSERT INTO assets (id, code, name, category, status, location, owner, department, condition, updated, created_at)
      VALUES (?, ?, ?, 'Laptop', ?, ?, ?, ?, 'Good', ?, ?)
    `).run(
      stubId,
      effectiveAssetCode,
      effectiveAssetCode,
      pickupDate ? assetStatus : 'Available',
      normalizeLocation(ownerLocation),
      pickupDate ? effectiveAssignee : DEFAULT_OWNER,
      effectiveDepartment,
      todayIso(),
      now
    );

    if (pickupDate) {
      db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `hist-${randomUUID()}`,
        effectiveAssetCode,
        'None',
        effectiveAssignee,
        pickupDate,
        'Device Handover',
        `Device handed over to ${effectiveAssignee} by ${user.username}`,
        now
      );
    }
  }

  for (const value of [mergedEquipment.Monitor, mergedEquipment.Monitor2]) {
    const monitorCode = String(value || '').trim();
    if (!pickupDate || !monitorCode || monitorCode === '0' || monitorCode === effectiveAssetCode) continue;
    const monitor = db.prepare('SELECT id, code, owner FROM assets WHERE code = ? COLLATE NOCASE').get(monitorCode);
    if (monitor) {
      db.prepare(`
        UPDATE assets
        SET status = ?, owner = ?, location = ?, department = ?, updated = ?
        WHERE id = ?
      `).run(assetStatus, effectiveAssignee, normalizeLocation(ownerLocation), effectiveDepartment, todayIso(), monitor.id);

      db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `hist-${randomUUID()}`,
        monitor.code,
        monitor.owner || 'None',
        effectiveAssignee,
        pickupDate,
        'Device Handover',
        `Monitor handed over to ${effectiveAssignee} by ${user.username}`,
        now
      );
    }
  }

  // 3. Ensure employee exists in employees directory
  const existingEmp = effectiveAssignee
    ? db.prepare('SELECT id FROM employees WHERE LOWER(name) = LOWER(?)').get(effectiveAssignee)
    : null;
  if (effectiveAssignee && assigneeType === 'Employee' && !existingEmp) {
    db.prepare(`
      INSERT INTO employees (id, name, department, position, knox_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(`emp-${randomUUID()}`, effectiveAssignee, effectiveDepartment, assigneeType, effectiveKnoxId, now);
  }

  return db.prepare('SELECT * FROM loans WHERE id = ?').get(id);
}

function auditLoanCreation(loan, user) {
  logAudit('CREATE_LOAN', 'loans', loan.id, { assetCode: loan.asset_code, assignee: loan.assignee, initialStatus: loan.status }, user);
}

function monitorError(type, equipment) {
  const second = String(equipment?.Monitor2 || '').trim();
  if (!second || second === '0') return;
  if (type !== 'Secondee') return 'Only secondees can borrow a second monitor.';
  if (second.toLowerCase() === String(equipment.Monitor || '').trim().toLowerCase()) return 'Choose two different monitors.';
  const asset = db.prepare('SELECT category FROM assets WHERE code = ? COLLATE NOCASE').get(second);
  if (!matchesAssetCategory(asset?.category, ['Monitor', 'Monitors', 'MES Monitor'])) return 'Select a registered second monitor.';
}

// POST /api/loans (Protected)
loansRouter.post('/', authenticate, (req, res) => {
  const record = normalizePcRecord(req.body) || {};
  const issue = monitorError(record.assigneeType, record.equipment);
  if (issue) return res.status(400).json({ success: false, error: issue });
  if (missingKnoxId(record)) return res.status(400).json({ success: false, error: 'Knox ID is required.' });
  db.exec('BEGIN TRANSACTION;');
  try {
    const newLoan = insertLoan(record, req.user);
    db.exec('COMMIT;');
    auditLoanCreation(newLoan, req.user);
    return res.status(201).json({
      success: true,
      message: 'Loan checkout created successfully.',
      loan: formatLoanRow(newLoan),
      assetActivity: loanAssetActivity(db, newLoan),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('Failed to create loan:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/batch-create (Protected)
loansRouter.post('/batch-create', authenticate, (req, res) => {
  const records = req.body?.loans;
  if (!Array.isArray(records) || !records.length || records.some((record) => typeof record?.id !== 'string' || !record.id.trim())) {
    return res.status(400).json({ success: false, error: 'Each schedule needs a record ID.' });
  }
  const drafts = records.map(normalizePcRecord);
  const pickupCodes = new Set();
  const ids = new Set();
  for (const [index, record] of drafts.entries()) {
    if (ids.has(record.id)) return res.status(400).json({ success: false, error: 'Each schedule needs a unique record ID.' });
    ids.add(record.id);
    const issue = monitorError(record.assigneeType, record.equipment);
    if (issue) return res.status(400).json({ success: false, error: issue });
    if (missingKnoxId(record)) return res.status(400).json({ success: false, error: `Knox ID is required for schedule ${index + 1}.` });
    if (!record.pickupDate) continue;
    const codes = new Set([record.assetCode || record.equipment?.Laptop, record.equipment?.Monitor, record.equipment?.Monitor2]
      .map((code) => String(code ?? '').trim().toLowerCase()).filter((code) => code && code !== '0' && code !== '1'));
    for (const code of codes) {
      if (pickupCodes.has(code)) return res.status(409).json({ success: false, error: `Asset ${code} is selected for more than one pickup.` });
      pickupCodes.add(code);
    }
  }

  let rows;
  let alreadySaved;
  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = drafts.map(({ id }) => db.prepare('SELECT * FROM loans WHERE id = ?').get(id));
    alreadySaved = existing.every(Boolean);
    if (!alreadySaved && existing.some(Boolean)) {
      db.exec('ROLLBACK;');
      return res.status(409).json({ success: false, error: 'Some of these schedules already exist. Review the saved records before submitting again.' });
    }
    rows = alreadySaved ? existing : drafts.map((record) => insertLoan(record, req.user));
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    console.error('Failed to create loan schedules:', error);
    return res.status(500).json({ success: false, error: 'Could not save the schedules.' });
  }

  if (!alreadySaved) rows.forEach((loan) => auditLoanCreation(loan, req.user));
  const loans = rows.map(formatLoanRow);
  const assets = new Map();
  const employees = new Map();
  for (const loan of loans) {
    if (loan.assigneeType === 'Employee' && loan.assignee) {
      const employee = db.prepare('SELECT id, name, department, position, knox_id FROM employees WHERE name = ? COLLATE NOCASE').get(loan.assignee);
      if (employee) employees.set(employee.id, employee);
    }
    if (!loan.pickupDate) continue;
    for (const code of [loan.assetCode, loan.equipment?.Monitor, loan.equipment?.Monitor2]) {
      if (!code || code === '0' || code === '1') continue;
      const asset = db.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code);
      if (!asset || assets.has(asset.id)) continue;
      const history = db.prepare('SELECT * FROM ownership_history WHERE asset_code = ? ORDER BY date DESC, created_at DESC').all(asset.code);
      assets.set(asset.id, formatAssetRow(asset, history));
    }
  }
  return res.status(alreadySaved ? 200 : 201).json({ success: true, loans, assets: [...assets.values()], employees: [...employees.values()] });
});

// PUT /api/loans/:id (Protected: Edit loan record)
loansRouter.put('/:id', authenticate, (req, res) => {
  req.body = normalizePcRecord(req.body);
  const existing = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Loan record not found.' });
  }

  const {
    assetCode,
    assignee = existing.assignee,
    department = existing.department,
    knoxId = existing.knox_id,
    location = existing.location,
    ip = existing.ip,
    startDate = existing.start_date,
    pickupDate = existing.pickup_date,
    endDate = existing.end_date,
    returnDate = existing.return_date,
    equipment = existing.equipment_json ? JSON.parse(existing.equipment_json) : {},
    others = existing.others,
    note = existing.note,
    purpose = existing.purpose,
    assigneeType = existing.assignee_type,
  } = req.body || {};

  const effectiveAssetCode = loanAssetCodeForUpdate(req.body, existing);
  const effectiveLocation = getLoanLocation({ location, pickupDate });
  const effectiveDepartment = String(assigneeType || '').toLowerCase() === 'employee' ? String(department || '').trim() : '';
  const ownerLocation = effectiveDepartment || effectiveLocation;
  const effectiveEndDate = tracksEndDate(assigneeType) ? endDate : '';
  const mergedEquipment = {
    ...equipment,
    Laptop: effectiveAssetCode,
  };

  const issue = monitorError(assigneeType, mergedEquipment);
  if (issue) return res.status(400).json({ success: false, error: issue });
  const undatedReturn = existing.status === 'Returned' && !existing.return_date && !existing.returned_date;
  const hasReturn = Boolean(returnDate) || undatedReturn;
  const hasPickup = Boolean(pickupDate);
  if (hasReturn && (!canRecordReturn(existing) || (!hasPickup && !existing.return_date && !existing.returned_date && !undatedReturn))) return res.status(400).json({ success: false, error: 'Record pickup before returning equipment.' });
  const receivedSupplied = Object.hasOwn(req.body, 'returnedEquipment');
  const hasRecordedReturn = Boolean(existing.return_date || existing.returned_date || existing.status === 'Returned');
  if (receivedSupplied && (!hasReturn || !hasRecordedReturn || existing.status === 'Transferred')) return res.status(400).json({ success: false, error: 'Returned quantities can only be edited on a returned record.' });
  if (receivedSupplied && (!req.body.returnedEquipment || typeof req.body.returnedEquipment !== 'object' || Array.isArray(req.body.returnedEquipment))) return res.status(400).json({ success: false, error: 'Returned quantities must be an equipment object.' });
  const receivedEquipment = hasReturn ? (receivedSupplied ? req.body.returnedEquipment : existing.returned_equipment_json ? JSON.parse(existing.returned_equipment_json) : null) : null;
  const receivedStatus = hasReturn ? (receivedEquipment ? getReturnStatus({ ...mergedEquipment, Others: others }, receivedEquipment) : existing.return_status) : null;
  const today = todayIso();

  let computedStatus = 'Scheduled';
  let isArchived = 0;

  if (hasReturn) {
    computedStatus = 'Returned';
    isArchived = 1;
  } else if (hasPickup) {
    computedStatus = effectiveEndDate && effectiveEndDate < today ? 'Overdue' : 'Active';
    isArchived = 0;
  }

  const transferRecorded = existing.status === 'Transferred' || /(?:^|\n)Transferred .+ to .+ on /.test(existing.note || '');
  const remainingItems = { ...mergedEquipment, Others: others };
  const noItemsRemain = !EQUIPMENT_KEYS.some((key) => { const value = String(remainingItems[key] ?? '').trim(); return value && value !== '0'; });
  if (!hasReturn && transferRecorded && (existing.status === 'Transferred' || noItemsRemain)) { computedStatus = 'Transferred'; isArchived = 1; }

  db.exec('BEGIN TRANSACTION;');
  try {
    ensureLocation(db, effectiveLocation);
    if (hasPickup) ensureLocation(db, ownerLocation);

    db.prepare(`
      UPDATE loans
      SET asset_code = ?, assignee = ?, department = ?, knox_id = ?, location = ?, ip = ?,
          start_date = ?, pickup_date = ?, end_date = ?, return_date = ?, returned_date = ?,
          status = ?, equipment_json = ?, returned_equipment_json = ?, return_status = ?, others = ?, note = ?, purpose = ?, assignee_type = ?, is_archived = ?
      WHERE id = ?
    `).run(
      effectiveAssetCode,
      String(assignee ?? '').trim(),
      effectiveDepartment,
      String(knoxId ?? '').trim(),
      effectiveLocation,
      String(ip ?? '').trim(),
      startDate,
      pickupDate,
      effectiveEndDate,
      returnDate,
      returnDate,
      computedStatus,
      JSON.stringify(mergedEquipment),
      receivedEquipment ? JSON.stringify(receivedEquipment) : null,
      receivedStatus,
      others,
      note,
      purpose,
      assigneeType,
      isArchived,
      existing.id
    );

    // Sync Asset
    const removedCode = existing.asset_code && existing.asset_code !== effectiveAssetCode ? existing.asset_code : '';
    if (removedCode) {
      const removedAsset = db.prepare('SELECT * FROM assets WHERE code = ?').get(removedCode);
      const heldElsewhere = db.prepare('SELECT * FROM loans WHERE id <> ?').all(existing.id).some((row) => {
        const record = formatLoanRow(row);
        return record.pickupDate && !record.isArchived && !record.returnDate && !record.returnedDate && [record.assetCode, record.equipment?.Monitor, record.equipment?.Monitor2].includes(removedCode)
          && ![record.returnedEquipment?.Laptop, record.returnedEquipment?.Monitor, record.returnedEquipment?.Monitor2].includes(removedCode);
      });
      if (removedAsset && !heldElsewhere && [existing.assignee, existing.knox_id].filter(Boolean).includes(removedAsset.owner)) {
        returnAssetToIt(db, removedCode, today);
        db.prepare('INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          'hist-' + randomUUID(), removedCode, removedAsset.owner, DEFAULT_OWNER, new Date().toISOString(), 'Loan record corrected', 'Removed an incorrect PC association; no physical return claimed.', new Date().toISOString());
      }
    }
    const returnAssetCodes = hasReturn && computedStatus !== 'Transferred'
      ? syncEditedReturnDevices(db, existing, db.prepare('SELECT * FROM loans WHERE id = ?').get(existing.id), today)
      : [];
    const changedAssetCodes = new Set([effectiveAssetCode, existing.asset_code, ...returnAssetCodes]);
    const currentCode = effectiveAssetCode;
    if (!hasReturn && computedStatus !== 'Transferred') {
      if (hasPickup) {
        const nextOwner = String(assignee ?? '').trim() || String(knoxId ?? '').trim();
        const assignedCodes = new Set([currentCode, mergedEquipment.Monitor, mergedEquipment.Monitor2].map((code) => String(code || '').trim()).filter((code) => code && code !== '0' && code !== '1'));
        for (const code of assignedCodes) {
          const asset = db.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code);
          if (!asset) continue;
          changedAssetCodes.add(asset.code);
          const targetStatus = getAssetStatusForLoanEdit(asset.status, existing, {
            assetCode: code, assigneeType, pickupDate, returnDate, status: computedStatus, isArchived: Boolean(isArchived),
          });
          const targetLocation = assetLocationForWrite(db, targetStatus, effectiveDepartment || effectiveLocation);
          db.prepare(`UPDATE assets SET status = ?, owner = ?, location = ?, department = ?, updated = ? WHERE id = ?`)
            .run(targetStatus, nextOwner, targetLocation, effectiveDepartment, today, asset.id);
          if (String(asset.owner || '') !== nextOwner) {
            db.prepare(`INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
              .run(`hist-${randomUUID()}`, asset.code, asset.owner || DEFAULT_OWNER, nextOwner, pickupDate || today,
                'Loan Owner Changed', `Custody owner updated from loan record ${existing.id}`, new Date().toISOString());
          }
        }
      } else if (existing.pickup_date && !hasRecordedReturn) {
        const previous = formatLoanRow(existing);
        const otherRecords = db.prepare('SELECT * FROM loans WHERE id <> ?').all(existing.id);
        const holders = [previous.assignee, previous.knoxId].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
        const previousCodes = new Set([previous.assetCode, previous.equipment?.Monitor, previous.equipment?.Monitor2]
          .map((code) => String(code || '').trim().toLowerCase()).filter((code) => code && code !== '0' && code !== '1'));
        for (const code of previousCodes) {
          const asset = db.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code);
          const owner = String(asset?.owner || '').trim().toLowerCase();
          if (!asset || owner === DEFAULT_OWNER.toLowerCase() || !holders.includes(owner) || findOutstandingAssetCustody(otherRecords, asset)) continue;
          returnAssetToIt(db, asset.code, today);
          changedAssetCodes.add(asset.code);
          const now = new Date().toISOString();
          db.prepare('INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .run(`hist-${randomUUID()}`, asset.code, asset.owner, DEFAULT_OWNER, now, 'Pickup Reverted', `Pickup was reverted to Scheduled by ${req.user.username}`, now);
        }
      }
    }

    db.exec('COMMIT;');
    logAudit('UPDATE_LOAN', 'loans', existing.id, { computedStatus, assignee }, req.user);

    const updatedLoan = db.prepare('SELECT * FROM loans WHERE id = ?').get(existing.id);
    return res.json({
      success: true,
      message: 'Loan record updated successfully.',
      loan: formatLoanRow(updatedLoan),
      assets: [...changedAssetCodes].filter(Boolean).map((code) => db.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code)).filter(Boolean),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/:id/pickup (Protected: Handover workflow)
loansRouter.post('/:id/pickup', authenticate, (req, res) => {
  req.body = normalizePcRecord(req.body);
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan not found.' });
  }

  const {
    pickupDate = todayIso(),
    startDate,
    endDate,
    equipment,
    note,
    others,
    location,
  } = req.body || {};

  const effectiveAssetCode = pcAssetCode(req.body?.assetCode ?? equipment?.Laptop ?? loan.asset_code);
  if (equipment?.RequestedPC && !effectiveAssetCode) return res.status(400).json({ success: false, error: 'Select the PC being picked up' });
  if (effectiveAssetCode && !db.prepare('SELECT id FROM assets WHERE code = ?').get(effectiveAssetCode)) return res.status(400).json({ success: false, error: 'Select a registered PC asset' });
  const now = new Date().toISOString();
  const effectiveEndDate = tracksEndDate(loan.assignee_type)
    ? (endDate !== undefined ? endDate : loan.end_date)
    : '';
  const effectiveStartDate = startDate !== undefined ? startDate : loan.start_date;
  const nextStatus = effectiveEndDate && effectiveEndDate < todayIso() ? 'Overdue' : 'Active';

  const previousEquipment = loan.equipment_json ? JSON.parse(loan.equipment_json) : {};
  const nextEquipment = { ...previousEquipment, ...(equipment || {}), Laptop: effectiveAssetCode };
  const issue = monitorError(loan.assignee_type, nextEquipment);
  if (issue) return res.status(400).json({ success: false, error: issue });
  const nextEquipmentJson = JSON.stringify(nextEquipment);

  const nextNote = note !== undefined ? note : loan.note;
  const nextOthers = others !== undefined ? others : loan.others;
  const nextLocation = normalizeLocation(location !== undefined ? location : loan.location);
  const nextDepartment = String(loan.assignee_type || '').toLowerCase() === 'employee' ? String(req.body?.department ?? loan.department ?? '').trim() : '';
  const nextOwnerLocation = nextDepartment || nextLocation;

  db.exec('BEGIN TRANSACTION;');
  try {
    ensureLocation(db, nextLocation);
    ensureLocation(db, nextOwnerLocation);

    db.prepare(`
      UPDATE loans
      SET asset_code = ?, pickup_date = ?, start_date = ?, end_date = ?, status = ?,
          equipment_json = ?, note = ?, others = ?, location = ?, department = ?,
          return_date = '', returned_date = '', is_archived = 0,
          ready_for_pickup = 0, returned_equipment_json = NULL, return_status = NULL
      WHERE id = ?
    `).run(
      effectiveAssetCode,
      pickupDate,
      effectiveStartDate,
      effectiveEndDate,
      nextStatus,
      nextEquipmentJson,
      nextNote,
      nextOthers,
      nextLocation,
      nextDepartment,
      loan.id
    );

    // Update every registered device in the handover and record custody history.
    const handoverAssetCodes = new Set(
      [effectiveAssetCode, nextEquipment.Monitor, nextEquipment.Monitor2]
        .map((code) => String(code || '').trim())
        .filter((code) => code && code !== '0'),
    );
    const assetStatus = custodyStatusForBorrower(loan.assignee_type);
    for (const assetCode of handoverAssetCodes) {
      const asset = db.prepare('SELECT id, code, owner FROM assets WHERE code = ? COLLATE NOCASE').get(assetCode);
      if (!asset) continue;
      db.prepare(`
        UPDATE assets
        SET status = ?, owner = ?, location = ?, department = ?, updated = ?
        WHERE id = ?
      `).run(assetStatus, loan.assignee, nextOwnerLocation, nextDepartment, todayIso(), asset.id);

      db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `hist-${randomUUID()}`,
        asset.code,
        asset.owner || 'None',
        loan.assignee,
        pickupDate,
        'Device Handover',
        `Device handed over to ${loan.assignee} by ${req.user.username}`,
        now
      );
    }

    db.exec('COMMIT;');
    logAudit('PICKUP_LOAN', 'loans', loan.id, { pickupDate, nextStatus }, req.user);

    const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id);
    return res.json({
      success: true,
      message: `Device ${loan.asset_code} picked up by ${loan.assignee}.`,
      loan: formatLoanRow(updated),
      assetActivity: loanAssetActivity(db, updated),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/:id/revert-pickup (Protected: Undo handover)
loansRouter.post('/:id/revert-pickup', authenticate, (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan not found.' });
  }

  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE loans
      SET pickup_date = '', status = 'Scheduled', is_archived = 0, ready_for_pickup = 0
      WHERE id = ?
    `).run(loan.id);

    // Revert asset to Available if no other active loans exist
    const otherActive = db.prepare(`
      SELECT id FROM loans
      WHERE asset_code = ? AND id != ? AND pickup_date != '' AND (return_date IS NULL OR return_date = '')
    `).get(loan.asset_code, loan.id);

    if (!otherActive) {
      const returnedAsset = db.prepare('SELECT * FROM assets WHERE code = ?').get(loan.asset_code);
      returnAssetToIt(db, loan.asset_code, todayIso());
      if (returnedAsset && returnedAsset.owner !== DEFAULT_OWNER) {
        db.prepare(`INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(`hist-${randomUUID()}`, returnedAsset.code, returnedAsset.owner, DEFAULT_OWNER, now,
          'Pickup Reverted', `Pickup was reverted to Scheduled by ${req.user.username}`, now);
      }
    }

    db.exec('COMMIT;');
    logAudit('REVERT_PICKUP', 'loans', loan.id, {}, req.user);

    const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id);
    return res.json({
      success: true,
      message: `Pickup for ${loan.asset_code} reverted to Scheduled.`,
      loan: formatLoanRow(updated),
      assetActivity: loanAssetActivity(db, updated),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/:id/return (Protected: Return to IT Department workflow)
loansRouter.post('/:id/return', authenticate, (req, res) => {
  req.body = normalizePcRecord(req.body);
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan not found.' });
  }
  if (!canRecordReturn(loan)) return res.status(400).json({ success: false, error: 'Record pickup before returning equipment.' });

  const {
    returnDate = todayIso(),
    equipment,
    returnedEquipment,
    returnedAssetCode,
    returnStatus = '',
    note,
    others,
  } = req.body || {};

  const now = new Date().toISOString();

  let nextEquipmentJson = loan.equipment_json;
  if (equipment && !returnedEquipment) {
    const prevEq = loan.equipment_json ? JSON.parse(loan.equipment_json) : {};
    nextEquipmentJson = JSON.stringify({ ...prevEq, ...equipment });
  }
  const nextReturnedEquipmentJson = returnedEquipment ? JSON.stringify(returnedEquipment) : loan.returned_equipment_json;
  const issuedEquipment = { ...JSON.parse(loan.equipment_json || '{}'), Laptop: loan.asset_code || '', Others: loan.others || '' };
  const shouldSplitReturn = Boolean(returnedEquipment && getReturnStatus(issuedEquipment, returnedEquipment) === 'Partial');
  const splitReturn = shouldSplitReturn ? splitReturnedEquipment(issuedEquipment, returnedEquipment) : null;
  if (shouldSplitReturn && !EQUIPMENT_KEYS.some((key) => String(splitReturn.returned[key] ?? '').trim() && String(splitReturn.returned[key]).trim() !== '0')) return res.status(400).json({ success: false, error: 'Select at least one returned item.' });

  const nextNote = note !== undefined ? note : loan.note;
  const nextOthers = others !== undefined ? others : loan.others;

  db.exec('BEGIN TRANSACTION;');
  try {
    let remainingLoan = null;
    if (splitReturn?.hasRemaining) {
      remainingLoan = splitPartialReturn(db, loan, issuedEquipment, returnedEquipment, returnDate, nextNote);
    } else {
      // 1. Mark a complete return as a single Returned record.
      db.prepare(`
        UPDATE loans
        SET status = 'Returned', return_date = ?, returned_date = ?,
            equipment_json = ?, returned_equipment_json = ?, return_status = ?,
            ready_for_pickup = 0, note = ?, others = ?, is_archived = 1
        WHERE id = ?
      `).run(returnDate, returnDate, nextEquipmentJson, nextReturnedEquipmentJson, returnStatus, nextNote, nextOthers, loan.id);
    }

    // 2. Return the devices actually checked in, not necessarily the original laptop.
    const receivedForCustody = splitReturn?.returned || returnedEquipment || {};
    const hasLaptopReturnDetail = Object.hasOwn(receivedForCustody, 'Laptop');
    const actualLaptopCode = String(
      hasLaptopReturnDetail ? receivedForCustody.Laptop || '' : returnedAssetCode || loan.asset_code || '',
    ).trim();
    const returnedAssetCodes = new Set(
      [actualLaptopCode, receivedForCustody.Monitor, receivedForCustody.Monitor2]
        .map((code) => String(code || '').trim())
        .filter((code) => code && code !== '0'),
    );
    for (const assetCode of returnedAssetCodes) {
      const asset = db.prepare('SELECT id, code, owner, status, location FROM assets WHERE code = ? COLLATE NOCASE').get(assetCode);
      if (!asset) continue;
      returnAssetToIt(db, asset.code, todayIso());

      db.prepare(`
        INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `hist-${randomUUID()}`,
        asset.code,
        asset.owner || loan.assignee,
        DEFAULT_OWNER,
        returnDate,
        'Device Returned',
        nextNote ? `Device returned: ${nextNote}` : `Device returned & checked back into IT custody by ${req.user.username}`,
        now
      );
    }

    db.exec('COMMIT;');
    logAudit('RETURN_LOAN', 'loans', loan.id, {
      returnDate,
      returnStatus: returnedEquipment ? getReturnStatus(issuedEquipment, returnedEquipment) : returnStatus,
      returnedEquipment: splitReturn?.returned || returnedEquipment || null,
      remainingLoanId: remainingLoan?.id || null,
    }, req.user);

    const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id);
    return res.json({
      success: true,
      message: remainingLoan ? 'Returned items were saved, and outstanding items remain on the linked loan.' : `Asset ${loan.asset_code} successfully returned to IT Department.`,
      loan: formatLoanRow(updated),
      ...(remainingLoan ? { remainingLoan } : {}),
      assetActivity: loanAssetActivity(db, updated),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/:id/unarchive (Protected: Undo return / restore loan)
loansRouter.post('/:id/unarchive', authenticate, (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan not found.' });
  }

  const nextStatus = loan.pickup_date
    ? (loan.end_date && loan.end_date < todayIso() ? 'Overdue' : 'Active')
    : 'Scheduled';

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE loans
      SET return_date = '', returned_date = '', status = ?, is_archived = 0,
          returned_equipment_json = NULL, return_status = NULL
      WHERE id = ?
    `).run(nextStatus, loan.id);

    if (loan.pickup_date) {
      db.prepare(`
        UPDATE assets
        SET status = ?, owner = ?, updated = ?
        WHERE code = ?
      `).run(custodyStatusForBorrower(loan.assignee_type), loan.assignee, todayIso(), loan.asset_code);
    }

    db.exec('COMMIT;');
    logAudit('UNARCHIVE_LOAN', 'loans', loan.id, {}, req.user);

    const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id);
    return res.json({
      success: true,
      message: `Loan for ${loan.asset_code} unarchived.`,
      loan: formatLoanRow(updated),
      assetActivity: loanAssetActivity(db, updated),
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/batch-return (Protected: Bulk return)
loansRouter.post('/batch-return', authenticate, (req, res) => {
  const { ids = [], returnDate = todayIso() } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Array of loan IDs is required.' });
  }
  for (const id of ids) {
    const record = db.prepare('SELECT * FROM loans WHERE id = ?').get(id);
    if (record && !canRecordReturn(record)) return res.status(400).json({ success: false, error: 'Scheduled equipment must be picked up before it can be returned.' });
  }

  const now = new Date().toISOString();
  db.exec('BEGIN TRANSACTION;');
  try {
    const updateLoanStmt = db.prepare(`
      UPDATE loans
      SET status = 'Returned', return_date = ?, returned_date = ?, is_archived = 1
      WHERE id = ?
    `);

    const insertHistStmt = db.prepare(`
      INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
      VALUES (?, ?, ?, 'IT Department', ?, 'Returned to IT Department', ?, ?)
    `);

    let returnedCount = 0;
    for (const id of ids) {
      const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(id);
      if (loan) {
        updateLoanStmt.run(returnDate, returnDate, loan.id);
        returnAssetToIt(db, loan.asset_code, todayIso());
        insertHistStmt.run(
          `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          loan.asset_code,
          loan.assignee,
          returnDate,
          `Batch return completed by ${req.user.username}`,
          now
        );
        returnedCount++;
      }
    }

    db.exec('COMMIT;');
    logAudit('BATCH_RETURN_LOANS', 'loans', null, { returnedCount, ids }, req.user);

    return res.json({
      success: true,
      message: `Successfully returned ${returnedCount} loans to IT Department.`,
      count: returnedCount,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/loans/batch-delete (Protected: Bulk delete)
loansRouter.post('/batch-delete', authenticate, (req, res) => {
  const { ids = [] } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Array of loan IDs is required.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    const affectedAssetCodes = new Set();
    const deleteLoanStmt = db.prepare('DELETE FROM loans WHERE id = ?');

    for (const id of ids) {
      const loan = db.prepare('SELECT asset_code FROM loans WHERE id = ?').get(id);
      if (loan) {
        affectedAssetCodes.add(loan.asset_code);
        deleteLoanStmt.run(id);
      }
    }

    // Check affected assets and restore to Available if no other active loans exist
    const checkActive = db.prepare(`
      SELECT id FROM loans
      WHERE asset_code = ? AND pickup_date != '' AND (return_date IS NULL OR return_date = '')
    `);

    for (const code of affectedAssetCodes) {
      if (!checkActive.get(code)) {
        returnAssetToIt(db, code, todayIso(), { clearDepartment: false });
      }
    }

    db.exec('COMMIT;');
    logAudit('BATCH_DELETE_LOANS', 'loans', null, { count: ids.length }, req.user);

    return res.json({
      success: true,
      message: `Successfully deleted ${ids.length} loan records.`,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/loans/:id (Protected: Delete single loan)
loansRouter.delete('/:id', authenticate, (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) {
    return res.status(404).json({ success: false, error: 'Loan not found.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('DELETE FROM loans WHERE id = ?').run(loan.id);

    // Reconcile asset if no remaining active loan
    const otherActive = db.prepare(`
      SELECT id FROM loans
      WHERE asset_code = ? AND pickup_date != '' AND (return_date IS NULL OR return_date = '')
    `).get(loan.asset_code);

    if (!otherActive) {
      returnAssetToIt(db, loan.asset_code, todayIso(), { clearDepartment: false });
    }

    db.exec('COMMIT;');
    logAudit('DELETE_LOAN', 'loans', loan.id, { assetCode: loan.asset_code }, req.user);

    return res.json({ success: true, message: 'Loan deleted successfully.' });
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ success: false, error: err.message });
  }
});

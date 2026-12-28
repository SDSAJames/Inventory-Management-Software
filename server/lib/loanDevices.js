import { randomUUID } from 'node:crypto';
import { deviceCodes, deviceCodeKeys } from '../../shared/equipment.js';
import { indexAssetCustody } from '../../shared/assetReturns.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { returnAssetToIt } from './assetLoans.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';
import { todayIso } from './dates.js';

/** Retain the register's spelling for exact loan, history and reversal lookups. */
export function findLoanDevice(database, code) {
  if (!code) return undefined;
  return database.prepare('SELECT id, code, owner, status FROM assets WHERE code = ? COLLATE NOCASE').get(code);
}

/** Apply one handover to each linked device within the caller's loan transaction. */
export function issueDevices(database, {
  equipment, pc, owner, type, location, department, pickupDate, now, username, creating = false, loanNote,
}) {
  const codes = new Set(deviceCodes(equipment)
    .map((code) => String(code || '').trim()).filter((code) => code && code !== '0'));
  if (!codes.size) return;
  const status = custodyStatusForBorrower(type);
  const today = todayIso();
  const assign = database.prepare('UPDATE assets SET status = ?, owner = ?, location = ?, department = ?, updated = ? WHERE id = ?');
  const history = database.prepare(`
    INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const code of codes) {
    const laptop = code === equipment.Laptop;
    const asset = laptop ? pc : findLoanDevice(database, code);
    if (asset) {
      assign.run(status, owner, location, department, today, asset.id);
    } else if (creating && laptop) {
      // Only direct checkout supports entering an unregistered PC.
      database.prepare(`
        INSERT INTO assets (id, code, name, category, status, location, owner, department, condition, updated, created_at)
        VALUES (?, ?, ?, 'Laptop', ?, ?, ?, ?, 'Good', ?, ?)
      `).run(`ast-${randomUUID()}`, code, code, status, location, owner, department, today, now);
    } else continue;

    const existingLaptop = creating && laptop && asset;
    const label = creating && !laptop ? 'Monitor' : 'Device';
    history.run(`hist-${randomUUID()}`, asset?.code || code, asset?.owner || 'None', owner, pickupDate,
      existingLaptop ? `Device Loan (${type})` : 'Device Handover',
      existingLaptop ? loanNote || `Issued by ${username}` : `${label} handed over to ${owner} by ${username}`, now);
  }
}

/** Both the edit form and Revert pickup must protect subsequent handovers. */
export function revertIssuedDevices(database, loan, username) {
  const codes = deviceCodeKeys(loan.equipment, loan.assetCode || loan.equipment?.Laptop);
  if (!codes.size) return [];
  const otherLoans = database.prepare('SELECT * FROM loans WHERE id <> ?').iterate(loan.id);
  const custody = indexAssetCustody(otherLoans);
  const holders = [loan.assignee, loan.knoxId].map((value) => String(value || '').trim().toLowerCase());
  const now = new Date().toISOString();
  const history = database.prepare(`
    INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const reverted = [];
  for (const code of codes) {
    const asset = findLoanDevice(database, code);
    if (!asset || custody.outstanding(asset)) continue;
    const owner = String(asset.owner || '').trim().toLowerCase();
    if (owner === DEFAULT_OWNER.toLowerCase() || (owner && !holders.includes(owner))) continue;
    returnAssetToIt(database, asset.code, todayIso());
    history.run(`hist-${randomUUID()}`, asset.code, asset.owner || loan.assignee || loan.knoxId, DEFAULT_OWNER,
      now, 'Pickup Reverted', `Pickup was reverted to Scheduled by ${username}`, now);
    reverted.push(asset.code);
  }
  return reverted;
}

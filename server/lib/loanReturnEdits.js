import { randomUUID } from 'node:crypto';
import { deviceCodeKeys, issuedEquipmentFor } from '../../shared/equipment.js';
import { indexAssetCustody } from '../../shared/assetReturns.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { returnAssetToIt } from './assetLoans.js';
import { assetLocationForWrite } from './assetLocations.js';
import { formatLoanRow } from './loanRows.js';

const codeKey = (value) => String(value ?? '').trim().toLowerCase();

/** Correct received devices without taking assets away from a later recipient. */
export function syncEditedReturnDevices(database, previousLoan, nextLoan, updated) {
  const previous = formatLoanRow(previousLoan), next = formatLoanRow(nextLoan);
  const issued = issuedEquipmentFor(next);
  const received = next.returnedEquipment;
  const previousReceived = previous.returnedEquipment;
  if (!received && next.returnStatus === 'Partial') return []; // Legacy partial receipts are unknown; do not infer a device return.
  const issuedCodes = deviceCodeKeys(issued);
  const receivedCodes = received ? deviceCodeKeys(received) : issuedCodes;
  const codes = new Set([...issuedCodes, ...receivedCodes, ...deviceCodeKeys(previousReceived)]);
  if (!codes.size) return [];
  const otherLoans = database.prepare('SELECT * FROM loans WHERE id <> ?').all(next.id).map(formatLoanRow);
  const custody = indexAssetCustody([...otherLoans, next]);
  const affected = [];
  const owners = [previous.assignee, previous.knoxId, next.assignee, next.knoxId].map(codeKey).filter(Boolean);
  for (const code of codes) {
    const asset = database.prepare('SELECT * FROM assets WHERE code = ? COLLATE NOCASE').get(code);
    if (!asset) continue;
    affected.push(asset.code);
    const latestCustody = custody.latest(asset);
    if (latestCustody && latestCustody.id !== next.id) continue;
    const owner = codeKey(asset.owner);
    const inItCustody = !owner || owner === 'none' || owner === codeKey(DEFAULT_OWNER);
    if (!inItCustody && !owners.includes(owner)) continue;
    const checkedIn = receivedCodes.has(code);
    let newOwner;
    if (checkedIn) {
      if (inItCustody) continue; // Preserve later storage-room edits on a previously returned device.
      returnAssetToIt(database, asset.code, updated);
      newOwner = DEFAULT_OWNER;
    } else if (issuedCodes.has(code)) {
      if (['Under repair', 'Retired'].includes(asset.status)) continue;
      newOwner = next.assignee || next.knoxId;
      const status = asset.status === 'Damaged' ? asset.status : custodyStatusForBorrower(next.assigneeType);
      const location = assetLocationForWrite(database, status, next.location);
      if (asset.owner === newOwner && asset.status === status && asset.location === location && asset.department === next.department) continue;
      database.prepare('UPDATE assets SET owner = ?, status = ?, location = ?, department = ?, updated = ? WHERE id = ?').run(newOwner, status, location, next.department, updated, asset.id);
    } else continue;
    database.prepare('INSERT INTO ownership_history (id, asset_code, previous_owner, new_owner, date, reason, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      `hist-${randomUUID()}`, asset.code, asset.owner || DEFAULT_OWNER, newOwner, next.returnDate || next.returnedDate,
      'Return details corrected', checkedIn ? 'Corrected received equipment; device checked in to IT custody.' : 'Corrected received equipment; device remains outstanding.', new Date().toISOString(),
    );
  }
  return affected;
}

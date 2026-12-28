import { deviceCodeKeys } from '../../shared/equipment.js';
import { custodyStatusForBorrower } from '../../shared/loanRules.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { createOwnershipEntry } from './assetIntegrity.js';
import { todayIso } from './utils.js';

/** Server responses can contain both replacements and newly split records. */
export function mergeSavedRows(current, saved = [], { prepend = false, replace = false } = {}) {
  if (!saved.length) return current;
  const pending = new Map(saved.map((record) => [record.id, record]));
  const rows = current.map((record) => {
    const update = pending.get(record.id);
    if (!update) return record;
    pending.delete(record.id);
    return replace ? update : { ...record, ...update };
  });
  if (!pending.size) return rows;
  return prepend ? [...pending.values(), ...rows] : [...rows, ...pending.values()];
}

/** Apply the same custody and history rules for immediate and scheduled handovers. */
export function handoverAssets(assets, loan, newPc = null) {
  if (!loan.pickupDate) return assets;
  const key = (value) => String(value || '').trim().toLowerCase();
  const codes = deviceCodeKeys(loan.equipment, loan.assetCode || loan.equipment?.Laptop);
  if (!codes.size) return assets;

  const status = custodyStatusForBorrower(loan.assigneeType);
  const owner = loan.assignee || '';
  const updated = todayIso();
  const date = loan.pickupDate.replace('T', ' ');
  const assign = (asset) => {
    const location = loan.department || newPc?.location || loan.location || asset.location;
    const entry = createOwnershipEntry({
      previousOwner: asset.owner || DEFAULT_OWNER,
      newOwner: owner, date, location, reason: 'Device Handover',
      notes: `Device handed over to ${owner}`,
    });
    return {
      ...asset, status, owner, location, updated,
      department: loan.department ?? asset.department,
      ownershipHistory: [entry, ...(asset.ownershipHistory || [])],
    };
  };

  const result = assets.map((asset) => {
    const code = key(asset.code);
    if (!codes.has(code)) return asset;
    codes.delete(code);
    return assign(asset);
  });
  if (newPc?.code && codes.has(key(newPc.code))) {
    result.push(assign({
      id: crypto.randomUUID(), code: newPc.code, name: newPc.code, category: 'Laptop',
      model: '', serial: '', condition: 'Good', notes: '', department: '',
    }));
  }
  return result;
}

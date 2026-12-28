import { createLoanMatchIndex, deduplicateLoanRecords } from '../../shared/loanIdentity.js';
import { DEFAULT_OWNER } from '../../shared/referenceData.js';
import { createOwnershipEntry, reconcileAllAssets } from './assetIntegrity.js';
import { todayIso } from './utils.js';

const codeKey = (asset) => String(asset.code || '').trim().toLowerCase();

function overwriteAsset(current, incoming, reason, updated) {
  const ownershipHistory = current.ownershipHistory || [];
  const merged = { ...current, ...incoming, id: current.id, ownershipHistory, updated };
  if (incoming.owner && incoming.owner !== current.owner) {
    const entry = createOwnershipEntry({
      previousOwner: current.owner || 'None',
      newOwner: incoming.owner,
      date: incoming.issuedDate || updated,
      reason,
    });
    merged.ownershipHistory = [entry, ...ownershipHistory];
  }
  return merged;
}

/** Register imports put new rows first. Preserve existing IDs and custody history. */
export function importRegisterAssets(db, incoming, overwrite) {
  const codes = new Set(db.assets.map(codeKey));
  const fresh = incoming.filter((asset) => !codes.has(codeKey(asset))).map((asset) => ({
    ...asset,
    ownershipHistory: asset.ownershipHistory || (asset.owner
      ? [createOwnershipEntry({ previousOwner: 'None', newOwner: asset.owner, reason: 'Excel Import' })]
      : []),
  }));
  if (!overwrite && !fresh.length) return db;

  let existing = db.assets;
  if (overwrite) {
    const updated = todayIso();
    const byCode = new Map(incoming.map((asset) => [codeKey(asset), asset]));
    existing = db.assets.map((asset) => {
      const match = byCode.get(codeKey(asset));
      return match ? overwriteAsset(asset, match, 'Excel Import Overwrite', updated) : asset;
    });
  }
  const locations = new Set(db.locations);
  for (const asset of incoming) if (asset.location) locations.add(asset.location);
  return { ...db, assets: reconcileAllAssets([...fresh, ...existing], db.loans), locations: [...locations] };
}

/** Merge a mixed import against a working copy so later rows can match earlier ones. */
export function mergeInventory(db, incomingAssets, incomingLoans) {
  const assets = [...db.assets];
  const loans = [...db.loans];
  const employees = [...(db.employees || [])];
  const names = new Set(employees.map((employee) => employee.name));
  const locations = new Set(db.locations);
  const addDirectoryValues = (record, name, position) => {
    if (record.location) locations.add(record.location);
    if (!name || name === DEFAULT_OWNER || names.has(name)) return;
    names.add(name);
    employees.push({ name, position, department: record.department || '' });
  };

  if (incomingAssets.length) {
    const updated = todayIso();
    const byCode = new Map(assets.map((asset, index) => [codeKey(asset), index]));
    for (const asset of incomingAssets) {
      const code = codeKey(asset);
      const index = byCode.get(code);
      if (index === undefined) {
        byCode.set(code, assets.length);
        assets.push(asset);
      } else {
        assets[index] = overwriteAsset(assets[index], asset, 'TXT Import Update', updated);
      }
      addDirectoryValues(asset, asset.owner, '');
    }
  }

  if (incomingLoans.length) {
    const matches = createLoanMatchIndex(loans);
    for (const loan of incomingLoans) {
      const index = matches.find(loan);
      matches.save(index, index < 0 ? loan : { ...loans[index], ...loan, id: loans[index].id });
      addDirectoryValues(loan, loan.assignee, loan.assigneeType || 'Business traveler');
    }
  }
  const uniqueLoans = deduplicateLoanRecords(loans);
  return {
    ...db, loans: uniqueLoans, employees, locations: [...locations],
    assets: reconcileAllAssets(assets, uniqueLoans),
  };
}

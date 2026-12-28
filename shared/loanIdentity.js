import { pcAssetCode } from './pcReferences.js';

const FIELDS = {
  assetCode: ['assetCode', 'asset_code'],
  knoxId: ['knoxId', 'knox_id'],
  assignee: ['assignee'],
  startDate: ['startDate', 'start_date'],
  pickupDate: ['pickupDate', 'pickup_date'],
  returnDate: ['returnDate', 'return_date', 'returnedDate', 'returned_date'],
  status: ['status'],
  department: ['department'],
  location: ['location'],
  ip: ['ip'],
  endDate: ['endDate', 'end_date'],
  equipment: ['equipment', 'equipment_json'],
  returnedEquipment: ['returnedEquipment', 'returned_equipment_json'],
  returnStatus: ['returnStatus', 'return_status'],
  readyForPickup: ['readyForPickup', 'ready_for_pickup'],
  others: ['others'],
  note: ['note'],
  purpose: ['purpose'],
  assigneeType: ['assigneeType', 'assignee_type'],
  isArchived: ['isArchived', 'is_archived'],
};

function fieldValue(record, names) {
  let emptyValue = '';
  for (const name of names) {
    if (record?.[name] === undefined || record[name] === null) continue;
    const value = record[name];
    if (String(value).trim() !== '') return value;
    emptyValue = value;
  }
  return emptyValue;
}

function normalizedText(value) {
  return String(value ?? '').trim().toLowerCase();
}

function normalizedDate(value) {
  return String(value ?? '').trim().slice(0, 10);
}

function parseJsonValue(value) {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
}

/**
 * Build conservative identity keys for a loan record. Asset plus Knox ID/name
 * and a start/pickup/return date distinguishes loans while allowing a scheduled
 * row to match its later picked-up or imported returned version.
 */
export function loanIdentityKeys(loan) {
  return identityKeys(loan, loanPartyKeys(loan), loanIdentityDates(loan));
}

function identityKeys(loan, parties, dates) {
  const returnDate = normalizedDate(fieldValue(loan, FIELDS.returnDate));
  const anchors = dates.map((date) => `date:${date}`);
  if (returnDate) anchors.push(`return:${returnDate}`);
  if (!anchors.length) anchors.push(`undated:${normalizedText(fieldValue(loan, FIELDS.status))}`);
  return parties.flatMap((party) => anchors.map((anchor) => `${party}|${anchor}`));
}

function loanIdentityDates(loan) {
  return [...new Set([
    fieldValue(loan, FIELDS.startDate),
    fieldValue(loan, FIELDS.pickupDate),
  ].map(normalizedDate).filter(Boolean))];
}

function loanPartyKeys(loan) {
  const equipment = parseJsonValue(fieldValue(loan, FIELDS.equipment));
  const asset = normalizedText(pcAssetCode(fieldValue(loan, FIELDS.assetCode) || equipment?.Laptop)) || 'no-asset';
  const people = [
    ['knox', normalizedText(fieldValue(loan, FIELDS.knoxId))],
    ['name', normalizedText(fieldValue(loan, FIELDS.assignee))],
  ].filter(([, value]) => value);
  return people.map(([type, person]) => `${asset}|${type}:${person}`);
}

export function loanRecordsMatch(left, right) {
  const leftId = String(left?.id || '').trim();
  const rightId = String(right?.id || '').trim();
  if (leftId && rightId && leftId === rightId) return true;

  const leftKeys = new Set(loanIdentityKeys(left));
  return loanIdentityKeys(right).some((key) => leftKeys.has(key));
}

/** Batch imports update this index after each saved row so later rows see earlier edits.
 * IDs win over strict keys. Fallback needs exactly one opposite-dated party match.
 */
export function createLoanMatchIndex(loans) {
  const byId = new Map();
  const strict = new Map();
  const dated = new Map();
  const undated = new Map();

  function matchKeys(loan) {
    const parties = loanPartyKeys(loan);
    const dates = loanIdentityDates(loan);
    const id = String(loan?.id || '').trim();
    return {
      id,
      identities: identityKeys(loan, parties, dates),
      parties,
      hasDate: dates.length > 0,
    };
  }

  function entries(loan) {
    const { id, identities, parties, hasDate } = matchKeys(loan);
    return [
      [byId, id ? [id] : []],
      [strict, identities],
      [hasDate ? dated : undated, parties],
    ];
  }

  function add(loan, index) {
    for (const [map, values] of entries(loan)) {
      for (const key of values) {
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(index);
      }
    }
  }
  loans.forEach(add);

  // Replacements can reorder the sets. Preserve the first row in input order.
  function firstIndex(map, keys) {
    let first = Infinity;
    for (const key of keys) {
      for (const index of map.get(key) || []) first = Math.min(first, index);
    }
    return first === Infinity ? -1 : first;
  }

  function find(candidate) {
    const { id, identities, parties, hasDate } = matchKeys(candidate);
    if (byId.has(id)) return firstIndex(byId, [id]);
    const exact = firstIndex(strict, identities);
    if (exact !== -1) return exact;

    const opposite = hasDate ? undated : dated;
    let match = -1;
    for (const party of parties) {
      for (const index of opposite.get(party) || []) {
        if (match !== -1 && index !== match) return -1;
        match = index;
      }
    }
    return match;
  }

  // Update the caller's working array and its lookup keys together.
  function save(index, loan) {
    if (index < 0) index = loans.length;
    else {
      for (const [map, values] of entries(loans[index])) {
        for (const key of values) {
          const rows = map.get(key);
          rows.delete(index);
          if (!rows.size) map.delete(key);
        }
      }
    }
    loans[index] = loan;
    add(loan, index);
  }
  return { find, save };
}

export function findLoanMatchIndex(loans, candidate) {
  return createLoanMatchIndex(loans).find(candidate);
}

/** Remove only semantic clones, ignoring database IDs and creation timestamps. */
export function deduplicateLoanRecords(loans = []) {
  const seen = new Set();
  return loans.filter((loan) => {
    const values = Object.entries(FIELDS).map(([key, aliases]) => {
      let value = fieldValue(loan, aliases);
      if (key === 'assetCode') {
        const equipment = parseJsonValue(fieldValue(loan, FIELDS.equipment));
        value = value || equipment?.Laptop || '';
      } else if (key === 'equipment' || key === 'returnedEquipment') {
        value = canonicalize(parseJsonValue(value));
      } else if (key === 'readyForPickup' || key === 'isArchived') {
        value = Boolean(value);
      }
      return [key, value ?? ''];
    });
    const signature = JSON.stringify(values);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

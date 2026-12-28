import { isLoanReturned } from './loanRules.js';
import { TRANSFER_ITEMS } from './loanTransfer.js';
import { DEVICE_KEYS, deviceCodes, issuedEquipmentFor } from './equipment.js';
import { DEFAULT_OWNER } from './referenceData.js';

const sameCode = (left, right) => Boolean(left && right) && String(left).trim().toLowerCase() === String(right).trim().toLowerCase();
const holderMatches = (record, currentOwner) => {
  const owner = String(currentOwner).trim().toLowerCase();
  const holders = [record.assignee, record.knoxId, record.knox_id].filter(Boolean).map((name) => String(name).trim().toLowerCase());
  return Boolean(owner && owner !== DEFAULT_OWNER.toLowerCase() && holders.includes(owner));
};

export function isAssetReturnedOnRecord(record, assetCode) {
  return DEVICE_KEYS.some((key) => sameCode(record.returnedEquipment?.[key], assetCode));
}

/** A partial return can leave a specific device outstanding after the return timestamp. */
export function isOutstandingAssetCustody(record, assetCode, currentOwner) {
  if (record.status === 'Transferred' || (!record.pickupDate && !record.pickup_date && record.status !== 'Active')) return false;
  if (isLoanReturned(record) && (record.returnStatus ?? record.return_status) !== 'Partial') return false;
  if (isLoanReturned(record) && currentOwner != null && !holderMatches(record, currentOwner)) return false;
  return !isAssetReturnedOnRecord(record, assetCode);
}

const codeKey = (code) => String(code || '').trim().toLowerCase();

function eventTime(value) {
  const parsed = Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

// Include substitute devices in the event timeline, but only count returns
// against the originally issued codes for inventory reconciliation.
export function indexAssetCustody(records, onlyCode) {
  const events = new Map();
  const returned = new Set();
  for (const record of records) {
    const returnDate = record.returnDate || record.return_date || record.returnedDate || record.returned_date;
    if (!record.pickupDate && !record.pickup_date && !returnDate &&
        !['Active', 'Returned', 'Transferred'].includes(record.status)) continue;

    const equipment = record.equipment || (record.equipment_json ? JSON.parse(record.equipment_json) : {});
    const returnedEquipment = record.returnedEquipment || (record.returned_equipment_json ? JSON.parse(record.returned_equipment_json) : null);
    const issued = deviceCodes(equipment, record.assetCode ?? record.asset_code).map(codeKey);
    if (returnDate || record.status === 'Returned') {
      for (const code of issued) if (code) returned.add(code);
    }
    const codes = new Set(issued);
    if (returnedEquipment) for (const code of deviceCodes(returnedEquipment)) codes.add(codeKey(code));
    if (onlyCode && !codes.has(onlyCode)) continue;
    const event = {
      record: { ...record, returnedEquipment },
      timestamp: Math.max(eventTime(record.pickupDate ?? record.pickup_date),
        eventTime(record.returnDate ?? record.return_date), eventTime(record.returnedDate ?? record.returned_date)),
      created: eventTime(record.createdAt ?? record.created_at),
    };
    for (const code of codes) {
      if (!code || (onlyCode && code !== onlyCode)) continue;
      if (!events.has(code)) events.set(code, []);
      events.get(code).push(event);
    }
  }

  function latest(asset) {
    if (['Under repair', 'Retired'].includes(asset.status)) return undefined;
    let best;
    for (const event of events.get(codeKey(asset.code)) || []) {
      const { record } = event;
      // A missing device on a historical return cannot displace an unrelated holder.
      if (isLoanReturned(record) && (record.returnStatus ?? record.return_status) === 'Partial'
          && !isAssetReturnedOnRecord(record, asset.code) && !holderMatches(record, asset.owner)) continue;
      if (!best || event.timestamp > best.timestamp ||
          (event.timestamp === best.timestamp && event.created > best.created)) best = event;
    }
    return best?.record;
  }

  function outstanding(asset) {
    const record = latest(asset);
    return record && isOutstandingAssetCustody(record, asset.code, asset.owner) ? record : undefined;
  }

  return { latest, outstanding, hasReturn: (asset) => returned.has(codeKey(asset.code)) };
}

export function findLatestAssetCustodyEvent(records, asset) {
  return indexAssetCustody(records, codeKey(asset.code)).latest(asset);
}

export function findOutstandingAssetCustody(records, asset) {
  return indexAssetCustody(records, codeKey(asset.code)).outstanding(asset);
}

/** Record only the device checked in; other issued equipment remains outstanding. */
export function recordAssetReturn(record, assetCode, timestamp) {
  if (isLoanReturned(record) || (!record.pickupDate && record.status !== 'Active')) return record;
  const equipment = issuedEquipmentFor(record);
  const deviceKeys = DEVICE_KEYS.filter((key) => sameCode(equipment[key], assetCode));
  if (!deviceKeys.length || isAssetReturnedOnRecord(record, assetCode)) return record;
  const returnedEquipment = { ...record.returnedEquipment };
  for (const key of deviceKeys) returnedEquipment[key] = equipment[key];
  const complete = TRANSFER_ITEMS.every((key) => {
    const issued = String(equipment[key] ?? '').trim();
    if (!issued || issued === '0') return true;
    const received = String(returnedEquipment[key] ?? '').trim();
    if (!received) return false;
    if (!DEVICE_KEYS.includes(key) && Number.isFinite(Number(issued)) && Number.isFinite(Number(received))) return Number(received) >= Number(issued);
    return sameCode(issued, received);
  });
  const devices = DEVICE_KEYS.filter((key) => equipment[key] && String(equipment[key]) !== '0' && (key === 'Laptop' || !Number.isFinite(Number(equipment[key]))));
  const devicesReturned = devices.every((key) => sameCode(returnedEquipment[key], equipment[key]));
  return {
    ...record, returnedEquipment, returnStatus: complete ? 'Complete' : 'Partial',
    ...(devicesReturned ? { returnDate: timestamp, returnedDate: timestamp, status: 'Returned', isArchived: true, readyForPickup: false } : {}),
  };
}

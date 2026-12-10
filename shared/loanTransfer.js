import { DEVICE_KEYS, EQUIPMENT_KEYS, normalizeEquipmentQuantities } from './equipment.js';
import { pcAssetCode } from './pcReferences.js';
export const TRANSFER_ITEMS = EQUIPMENT_KEYS;

export function transferableEquipment(equipment = {}, assetCode, others) {
  return {
    ...equipment,
    Laptop: pcAssetCode(assetCode) || pcAssetCode(equipment?.Laptop),
    Others: String(others ?? '').trim() || equipment?.Others || '',
  };
}

/** A schedule's equipment describes planned pickup, not additional held quantities. */
export function equipmentForTransferredPickup(planned, transferred) {
  return { RequestedPC: Boolean(planned.RequestedPC), RequestedMonitor: Boolean(planned.RequestedMonitor), ...transferred, PickupMethod: 'Transfer' };
}
export function splitLoanEquipment(equipment, selection) {
  equipment = normalizeEquipmentQuantities(equipment);
  selection = normalizeEquipmentQuantities(selection);
  const remaining = { ...equipment }, transferred = {};
  for (const key of TRANSFER_ITEMS) {
    const requested = String(selection[key] ?? '').trim();
    if (!requested || requested === '0') continue;
    const available = String(equipment[key] ?? '').trim();
    if (!available || available === '0') throw new Error(`${key} is not held on this loan`);
    const count = Number(available), amount = Number(requested);
    if (!DEVICE_KEYS.includes(key) && Number.isFinite(count) && Number.isFinite(amount)) {
      if (amount <= 0 || amount > count || !Number.isInteger(amount)) throw new Error(`Invalid ${key} quantity`);
      remaining[key] = String(count - amount); transferred[key] = requested;
    } else {
      if (requested !== available) throw new Error(`Select the recorded ${key}`);
      remaining[key] = ''; transferred[key] = available;
    }
  }
  if (!Object.keys(transferred).length) throw new Error('Select at least one item to transfer');
  return { remaining, transferred, complete: !TRANSFER_ITEMS.some((key) => remaining[key] && String(remaining[key]) !== '0') };
}

import { getAssetLocation } from '../../shared/assetRules.js';
import { isLoanReturned } from '../../shared/loanRules.js';
import { formatCalendarDateTime } from '../../shared/dateTime.js';

export function assetMixCategory(asset) {
  const category = String(asset.category ?? '').trim() || 'Uncategorized';
  return /^laptop(?:\s*\([^)]*\))?$/i.test(category) ? 'Laptop' : category;
}

export function assetMix(assets = []) {
  const counts = new Map();
  for (const asset of assets) {
    const label = assetMixCategory(asset);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

const labels = { assignee_type: 'Borrower type', assignee: 'Assignee', knox_id: 'Knox ID', start_date: 'Start date', pickup_date: 'Pickup date', end_date: 'Due date', return_date: 'Return date', return_status: 'Return status', equipment_json: 'Equipment', returned_equipment_json: 'Returned equipment', others: 'Other equipment', note: 'Note', purpose: 'Purpose', ready_for_pickup: 'Pickup readiness', ip: 'IP address', code: 'Asset number', category: 'Category', model: 'Model', serial: 'Serial number', status: 'Status', owner: 'Current holder', department: 'Department', location: 'Location', purchase_date: 'Purchase date', warranty_expiration_date: 'Warranty expiration date', condition: 'Condition', notes: 'Notes' };

const equipmentLabels = {
  Laptop: 'Laptop', Adapter: 'Charging Adapter', Cable: 'Charging Cable', Dongle: 'Dongle',
  Keyboard: 'Keyboard', Mouse: 'Mouse', Monitor: 'Monitor', 'Ethernet cable': 'Ethernet Cable', Others: 'Other equipment',
};
const quantityEquipmentKeys = ['Adapter', 'Cable', 'Dongle', 'Keyboard', 'Mouse', 'Ethernet cable'];

function jsonObject(value) {
  if (value && typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(String(value || '{}'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch { return null; }
}

function displayChangeValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return String(value);
}

function equipmentChangeSummaries(previous, next, prefix = '') {
  const before = jsonObject(previous), after = jsonObject(next);
  if (!before || !after) return [`${prefix}Equipment details updated`];
  const diffs = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after), ...quantityEquipmentKeys]);
  for (const key of keys) {
    if (key === 'RequestedPC' || key === 'RequestedMonitor') continue;
    const isQuantity = quantityEquipmentKeys.includes(key);
    const oldValue = isQuantity ? (before[key] ?? 0) : (before[key] ?? '');
    const newValue = isQuantity ? (after[key] ?? 0) : (after[key] ?? '');
    if (String(oldValue) === String(newValue)) continue;
    diffs.push(`${prefix}${equipmentLabels[key] || key}: ${displayChangeValue(oldValue)} → ${displayChangeValue(newValue)}`);
  }
  for (const [key, label] of [['RequestedPC', 'Laptop/PC requested'], ['RequestedMonitor', 'Monitor requested']]) {
    if (Boolean(before[key]) !== Boolean(after[key])) diffs.push(`${prefix}${label}: ${before[key] ? 'Yes' : 'No'} → ${after[key] ? 'Yes' : 'No'}`);
  }
  return diffs.length ? diffs : [`${prefix}Equipment updated`];
}

function changeSummaries(change) {
  if (change.field === 'equipment_json') return equipmentChangeSummaries(change.previous, change.next);
  if (change.field === 'returned_equipment_json') return equipmentChangeSummaries(change.previous, change.next, 'Returned ');
  const label = labels[change.field] || change.field;
  return [`${label}: ${displayChangeValue(change.previous)} → ${displayChangeValue(change.next)}`];
}

export function latestAssetChange(asset) {
  let activity = asset.activitySuppressed ? null : asset.latestChange || asset.latest_change;
  try { if (typeof activity === 'string') activity = JSON.parse(activity); } catch { activity = null; }
  const summary = activity?.kind === 'created' ? (asset.activitySource ? 'Record created' : 'Asset registered') : activity?.changes?.flatMap(changeSummaries).join('; ') || 'Earlier update; change details not recorded';
  const rawTime = recordedActivityTime(asset);
  const seconds = rawTime.match(/[T ]\d{2}:\d{2}:(\d{2})/);
  let actor = asset.changedBy || asset.changed_by;
  try { if (typeof actor === 'string') actor = JSON.parse(actor); } catch { actor = { username: actor }; }
  const identity = actor?.knoxId || actor?.username || '';
  const name = actor?.name || identity;
  const changedBy = name ? name + (identity && name !== identity ? ' (' + identity + ')' : '') : 'Not recorded';
  return { summary: asset.activitySource ? asset.activitySource + ': ' + summary : summary, changedBy, time: formatCalendarDateTime(rawTime) + (seconds ? ':' + seconds[1] : '') };
}

export function applyAssetActivity(assets, activity = []) {
  const updates = new Map(activity.map((entry) => [entry.id, entry]));
  return assets.map((asset) => updates.has(asset.id) ? { ...asset, ...updates.get(asset.id) } : asset);
}


/** Link the newest assignment activity to each real PC/monitor without changing asset custody. */
export function assetsWithCustodyActivity(assets = [], loans = []) {
  const byCode = new Map();
  const activeEmployeeCodes = new Set();
  for (const loan of loans) {
    if (String(loan.assigneeType || '').toLowerCase() === 'employee' && loan.pickupDate && !isLoanReturned(loan)) {
      for (const code of [loan.assetCode, loan.equipment?.Laptop, loan.equipment?.Monitor, loan.equipment?.Monitor2]) if (code) activeEmployeeCodes.add(String(code).trim().toLowerCase());
    }
    const activity = loan.latestChange || loan.latest_change;
    const time = recordedActivityTime(loan);
    if (!activity || !time) continue;
    for (const code of new Set([loan.assetCode || loan.asset_code, loan.equipment?.Laptop, loan.equipment?.Monitor, loan.equipment?.Monitor2])) {
      const key = String(code || '').trim().toLowerCase();
      if (!key || key === '0' || key === '1') continue;
      const previous = byCode.get(key);
      if (!previous || Date.parse(time) >= Date.parse(recordedActivityTime(previous))) byCode.set(key, loan);
    }
  }
  return assets.map((asset) => {
    const activeEmployee = activeEmployeeCodes.has(String(asset.code || '').trim().toLowerCase());
    if (activeEmployee && asset.status === 'Assigned' && !(asset.changedBy || asset.changed_by)) {
      // Earlier reconciliation versions recorded an incorrect employee-to-loan status change.
      let activity;
      try { const raw = asset.latestChange || asset.latest_change; activity = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { activity = null; }
      const changes = activity?.changes?.filter((change) => !(change.field === 'status' && change.next === 'On loan'));
      if (changes && changes.length !== activity.changes.length) asset = { ...asset, latestChange: JSON.stringify({ ...activity, changes }), activitySuppressed: changes.length === 0 };
    }
    const loan = byCode.get(String(asset.code || '').trim().toLowerCase());
    if (!loan || (recordedActivityTime(asset) && Date.parse(recordedActivityTime(loan)) < Date.parse(recordedActivityTime(asset)))) return asset;
    return { ...asset, latestChange: loan.latestChange || loan.latest_change, changedAt: loan.changedAt || loan.changed_at,
      changedBy: loan.changedBy || loan.changed_by || '', activitySuppressed: false, activitySource: 'Assignment / loan' + (loan.knoxId ? ' (' + loan.knoxId + ')' : '') };
  });
}


/** Date-only or absent legacy values are unknown, never replaced with the current date. */
export function recordedActivityTime(record = {}) {
  if (record.activitySuppressed) return '';
  for (const value of [record.changedAt, record.changed_at, record.updated]) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value) && Number.isFinite(Date.parse(value))) return value;
  }
  return '';
}

export function assetLocationMix(assets = []) {
  const groups = new Map();
  for (const asset of assets) {
    const label = getAssetLocation(asset.status, asset.location, '') || 'Unspecified';
    const key = label.toLowerCase();
    if (!groups.has(key)) groups.set(key, { label, count: 0 });
    groups.get(key).count += 1;
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'en', { numeric: true, sensitivity: 'base' }));
}

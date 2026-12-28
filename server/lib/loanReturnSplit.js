import { randomUUID } from 'node:crypto';
import { linkedReturnParts } from '../../shared/returnedEquipment.js';
import { hasEquipment } from '../../shared/equipment.js';
import { formatLoanRow } from './loanRows.js';
import { todayIso } from './dates.js';
import { tracksEndDate } from '../loanRules.js';

/** Persist a completed-return row and a separate outstanding row for a partial return. */
export function splitPartialReturn(database, source, split, returnDate, note) {
  if (!split.hasRemaining || !hasEquipment(split.returned)) return null;

  const columns = new Set(database.prepare('PRAGMA table_info(loans)').all().map((column) => column.name));
  const groupId = `return-${randomUUID()}`;
  const remainingId = `loan-${randomUUID()}`;
  const remainingStatus = tracksEndDate(source.assignee_type) && source.end_date && source.end_date < todayIso() ? 'Overdue' : 'Active';
  const parts = linkedReturnParts(split, source, remainingId, note);
  const remaining = {
    ...source,
    id: remainingId,
    ...(Object.hasOwn(source, 'latest_change') ? { latest_change: null, changed_at: null, changed_by: null } : {}),
    asset_code: parts.remaining.assetCode,
    equipment_json: JSON.stringify(parts.remaining.equipment),
    others: parts.remaining.others,
    return_date: '',
    returned_date: '',
    status: remainingStatus,
    returned_equipment_json: null,
    return_status: 'Partial',
    is_archived: 0,
    ready_for_pickup: 0,
    note: parts.remaining.note,
    ...(columns.has('return_group_id') ? {
      return_group_id: groupId,
      return_parent_id: source.id,
      return_remaining_id: '',
    } : {}),
  };
  const remainingColumns = Object.keys(remaining);
  database.prepare(`INSERT INTO loans (${remainingColumns.join(',')}) VALUES (${remainingColumns.map(() => '?').join(',')})`).run(...remainingColumns.map((key) => remaining[key]));

  const returnedJson = JSON.stringify(parts.completed.equipment);
  database.prepare(`UPDATE loans SET asset_code = ?, equipment_json = ?, returned_equipment_json = ?, return_status = 'Complete', return_date = ?, returned_date = ?, status = 'Returned', is_archived = 1, ready_for_pickup = 0, note = ?, others = ?${columns.has('return_group_id') ? ', return_group_id = ?, return_remaining_id = ?' : ''} WHERE id = ?`).run(
    parts.completed.assetCode, returnedJson, returnedJson, returnDate, returnDate, parts.completed.note, parts.completed.others,
    ...(columns.has('return_group_id') ? [groupId, remainingId] : []), source.id,
  );
  return formatLoanRow(database.prepare('SELECT * FROM loans WHERE id = ?').get(remainingId));
}

import { canRecordReturn } from '../../shared/loanRules.js';
import { getLoanEndDate } from '../lib/loanEquipment';
import { readableLoanDate } from '../lib/utils';
import CalendarPickupReadiness from './CalendarPickupReadiness';
import ResizableTable from './ResizableTable';
import './calendarSchedule.css';

function CalendarEquipment({ loan, showRequests }) {
  const assetCode = String(loan.assetCode || '').trim();
  const equipment = loan.equipment || {};
  const normalizedAssetCode = assetCode.toLowerCase();
  const assetLabel = [assetCode, loan.assetModel].filter(Boolean).join(' — ');
  const entries = Object.entries(equipment).filter(([key, value]) => {
    const item = String(value ?? '').trim().toLowerCase();
    if (!item || item === '0' || ['requestedpc', 'requestedmonitor', 'pickupmethod'].includes(key.trim().toLowerCase())) return false;
    if (key !== 'Laptop' || !normalizedAssetCode) return true;
    return item !== normalizedAssetCode && !item.startsWith(`${normalizedAssetCode} `) && !item.startsWith(`${normalizedAssetCode}(`);
  });
  const requested = [
    equipment.RequestedPC && !assetCode && !equipment.Laptop && 'PC',
    equipment.RequestedMonitor && !equipment.Monitor2 && (!equipment.Monitor || String(equipment.Monitor) === '0') && 'Monitor',
  ].filter(Boolean);
  if (!assetLabel && !entries.length && !(showRequests && requested.length)) return '—';

  return <div className="schedule-equipment">
    {assetLabel && <span className="acc-tag">{assetLabel}</span>}
    {entries.map(([key, value]) => <span className="acc-tag" key={key}>{key}: {String(value)}</span>)}
    {showRequests && requested.length > 0 && <span className="schedule-detail">Requested: {requested.join(', ')}</span>}
  </div>;
}

function CalendarDueDate({ loan, showReturn }) {
  const returned = showReturn && loan.isReturned;
  const due = readableLoanDate(getLoanEndDate(loan));
  const actual = returned ? readableLoanDate(loan.returnDate || loan.returnedDate) : '';
  return <>
    <time>{due || '—'}</time>
    {returned && <span className="schedule-detail">{actual ? `Returned ${actual}` : 'Returned'}</span>}
    {showReturn && loan.isOverdue && <span className="status status-danger">{loan.remainingText || 'Overdue'}</span>}
  </>;
}

function CalendarRowActions({ loan, onEdit, showEdit, onPickup, onReturn }) {
  return <div className="schedule-row-actions">
    {showEdit && onEdit && <button type="button" className="text-button" onClick={() => onEdit(loan.id)}>Edit</button>}
    {onPickup && !loan.hasPickup && <button type="button" className="button small-btn ghost" onClick={() => onPickup(loan.id)}>Confirm pickup</button>}
    {onReturn && !loan.isReturned && canRecordReturn(loan) && <button type="button" className="button small-btn" onClick={() => onReturn(loan)}>Return to IT</button>}
  </div>;
}

export default function CalendarDayScheduleTable({ title, records, kind, showBorrower = false, showIp = false, showEdit = true, onEdit, onPickup, onReturn }) {
  if (!records.length) return null;
  const checkout = kind === 'checkout';
  const pickup = kind === 'pickup';
  const canShowReturn = onReturn && records.some((loan) => !loan.isReturned && canRecordReturn(loan));
  const showActions = Boolean((showEdit && onEdit) || (checkout && onPickup) || canShowReturn);

  return <section className="schedule-table-section" aria-label={title}>
    <h3 className={`schedule-table-heading schedule-table-heading-${kind}`}>{title} <span>{records.length}</span></h3>
    <div className="table-wrap schedule-table-scroll">
      <ResizableTable className="schedule-day-table">
        <thead><tr>
          <th scope="col">Name</th>
          <th scope="col">Knox ID</th>
          {showBorrower && <><th scope="col">Borrower</th><th scope="col">Department</th></>}
          <th scope="col">Location</th>
          {showIp && <th scope="col">Knox IP</th>}
          {checkout && <th scope="col">Ready</th>}
          <th scope="col">{pickup ? 'Pickup time' : checkout ? 'Expected return' : 'Due / returned'}</th>
          <th scope="col">Equipment</th>
          {showActions && <th scope="col">Actions</th>}
        </tr></thead>
        <tbody>{records.map((loan) => {
          const name = loan.assignee || loan.knoxId || 'Unknown Staff';
          return <tr key={loan.id} className={onEdit ? 'schedule-editable-row' : undefined}
            onClick={onEdit ? (event) => { if (!event.target.closest('button, input')) onEdit(loan.id); } : undefined}>
            <td>{onEdit ? <button type="button" className="text-button schedule-name" aria-label={`Edit schedule for ${name}`} onClick={() => onEdit(loan.id)}>{name}</button> : <strong>{name}</strong>}</td>
            <td><code>{loan.knoxId || '—'}</code></td>
            {showBorrower && <><td>{loan.userTypeLabel || loan.assigneeType || '—'}</td><td>{loan.department || '—'}</td></>}
            <td>{loan.location || '—'}</td>
            {showIp && <td>{loan.ip ? <code>{loan.ip}</code> : '—'}</td>}
            {checkout && <td><CalendarPickupReadiness loan={loan} compact /></td>}
            <td className="schedule-date-cell">{pickup ? readableLoanDate(loan.pickupDate) || '—' : <CalendarDueDate loan={loan} showReturn={!checkout} />}</td>
            <td><CalendarEquipment loan={loan} showRequests={checkout} /></td>
            {showActions && <td><CalendarRowActions loan={loan} onEdit={onEdit} showEdit={showEdit} onPickup={checkout ? onPickup : undefined} onReturn={onReturn} /></td>}
          </tr>;
        })}</tbody>
      </ResizableTable>
    </div>
  </section>;
}

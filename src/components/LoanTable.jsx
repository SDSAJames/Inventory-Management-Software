import ColumnResizeHandle from "./ColumnResizeHandle";
import { borrowerType, tracksEndDate } from '../../shared/loanRules.js';
import { isPendingPickup } from '../../shared/loanLocations.js';
import DateInput from './DateInput';
import LoanEquipmentDetails from './LoanEquipmentDetails';
import { isLoanReturned, canRecordReturn } from '../../shared/loanRules.js';
import { DEFAULT_LOCATION } from '../../shared/referenceData.js';
import { Fragment, useMemo, useState } from 'react';
import { readableLoanDate, dateTimeInputValue, statusClass, getLoanStatus, normalizeDateToIso } from "../lib/utils";
import { readableTransferNote } from '../lib/transferNotes';
import { isUnreturnedLoan } from '../lib/loanSelectors';
import { getLoanEndDate, getMissingReturnItems } from "../lib/loanEquipment";

import PickupReadiness from './PickupReadiness';
import Pagination from './Pagination';
import usePagination from '../hooks/usePagination';

const STATUS_ORDER = { Scheduled: 0, Loaned: 1, Overdue: 2, Returned: 3 };

/** Converts stored date strings into a lexicographically sortable key ('' when empty). */
function dateSortKey(raw) {
  const str = readableLoanDate(raw).trim();
  if (!str) return '';
  const normalized = normalizeDateToIso(str);
  if (normalized) {
    const timeMatch = str.match(/\b(\d{2}:\d{2})(?::\d{2})?\b/);
    return timeMatch ? `${normalized} ${timeMatch[1]}` : normalized;
  }
  return str;
}

/* Sortable data columns (the first Action/checkbox column is prepended at render time). */
const COLUMNS = [
  { key: 'assetCode', label: 'PC asset #', className: 'col-no', getValue: (loan) => String(loan.assetCode || loan.equipment?.Laptop || '').toLowerCase() },
  { key: 'knoxId', label: 'Knox ID', className: 'col-knox', getValue: (l) => String(l.knoxId || '').toLowerCase() },
  { key: 'assignee', label: 'Assignee', getValue: (l) => String(l.assignee || '').toLowerCase() },
  { key: 'location', label: 'Location', getValue: (loan) => String(loan.location || '').toLowerCase() },
  { key: 'startDate', label: 'Start date', getValue: (l) => dateSortKey(l.startDate || l.loanDate) },
  { key: 'pickupDate', label: 'Pickup date', getValue: (l) => dateSortKey(l.pickupDate) },
  { key: 'endDate', label: 'End date', getValue: (l) => dateSortKey(getLoanEndDate(l)) },
  { key: 'returnDate', label: 'Return date', getValue: (l) => dateSortKey(l.returnDate || l.returnedDate) },
  { key: 'status', label: 'Status', getValue: (l) => STATUS_ORDER[getLoanStatus(l)] },
  { key: 'lastModified', label: 'Last modified', getValue: (l) => dateSortKey(l.changedAt) },
];

const CONTEXT_COLUMNS = [
  { key: 'readyForPickup', label: 'Ready', sortLabel: 'Pickup readiness', className: 'col-readiness', getValue: (loan) => isPendingPickup(loan) ? Number(Boolean(loan.readyForPickup)) : '' },
  { key: 'assigneeType', label: 'Borrower type', getValue: (loan) => borrowerType(loan.assigneeType) },
];

const COMPACT_COLUMN_WIDTHS = {
  readyForPickup: 54,
  assigneeType: 112,
  assetCode: 140,
  knoxId: 108,
  assignee: 132,
  location: 104,
  startDate: 108,
  pickupDate: 142,
  endDate: 108,
  returnDate: 142,
  status: 98,
  lastModified: 128,
};

const MIN_COLUMN_WIDTHS = { selection: 36, action: 64, readyForPickup: 50, assetCode: 128 };

function LoanContextCells({ loan, onToggleReady, showPickupReadiness, showBorrowerType }) {
  return <>
    {showPickupReadiness && <td className="col-readiness"><PickupReadiness loan={loan} onToggleReady={onToggleReady} compact /></td>}
    {showBorrowerType && <td>{borrowerType(loan.assigneeType)}</td>}
  </>;
}

export default function LoanTable({
  loans,
  assets,
  editMode,
  onSaveLoan,
  onPickupLoan,
  onToggleReady,
  onRevertPickup,
  onReturnLoan,
  onRevertReturn,
  onDeleteLoan,
  onEditFullLoan,
  // Checkbox selection mode (replaces the per-row Action column)
  selectable = false,
  selectedIds = new Set(),
  onToggleSelect,
  onToggleSelectAll,
  emptyMessage,
  scheduled = false,
  showPickupReadiness = scheduled,
  hideReturnDate = false,
  showLocation = false,
  showLastModified = false,
  onTransferLoan,
  onSwapLoan,
  pageSize,
  paginationKey = '',
  initialSort = { key: null, dir: 'asc' },
  columnWidths = {},
  onColumnResize,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [sort, setSort] = useState(initialSort);
  const showPickupDate = !scheduled;
  const showReturnDate = !scheduled && !hideReturnDate;
  const showStatus = !scheduled;

  const columns = useMemo(() => {
    const visibility = {
      pickupDate: showPickupDate,
      returnDate: showReturnDate,
      status: showStatus,
      location: showLocation,
      lastModified: showLastModified,
    };
    const visible = COLUMNS.filter((column) => visibility[column.key] !== false);
    return [...CONTEXT_COLUMNS.filter((column) => column.key === 'readyForPickup' ? showPickupReadiness : scheduled), ...visible];
  }, [scheduled, showPickupReadiness, showPickupDate, showReturnDate, showStatus, showLocation, showLastModified]);
  const totalColumns = columns.length + 1;
  const actionKey = selectable ? 'selection' : 'action';
  const getWidth = (key) => columnWidths[key] ?? COMPACT_COLUMN_WIDTHS[key] ?? (key === 'selection' ? 36 : 68);
  const actionWidth = getWidth(actionKey);
  const tableWidth = columns.reduce((width, column) => width + getWidth(column.key), actionWidth);

  const resizeHandle = (key, label) => onColumnResize && <ColumnResizeHandle
    label={label} width={getWidth(key)} minimum={MIN_COLUMN_WIDTHS[key] ?? 60}
    onResize={(width) => onColumnResize(key, width)} />;

  // Keep the original position (No) attached to each loan, then apply sorting.
  const sortedRows = useMemo(() => {
    const rows = loans.map((loan, idx) => ({ loan, idx }));
    const column = columns.find((c) => c.key === sort.key);
    if (!column) return rows;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = column.getValue(a.loan, a.idx);
      const vb = column.getValue(b.loan, b.idx);
      const emptyA = va === '' || va === undefined || va === null;
      const emptyB = vb === '' || vb === undefined || vb === null;
      // Empty values always go to the bottom regardless of direction
      if (emptyA && emptyB) return a.idx - b.idx;
      if (emptyA) return 1;
      if (emptyB) return -1;
      if (va < vb) return -1 * factor;
      if (va > vb) return 1 * factor;
      return a.idx - b.idx;
    });
  }, [loans, sort, columns]);
  const pagination = usePagination(sortedRows.length, pageSize, [paginationKey, sort.key, sort.dir]);

  // Cycle: ascending → descending → original order
  const handleSort = (key) => {
    setSort((prev) => {
      if (prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return initialSort;
    });
  };

  const allSelected = selectable && loans.length > 0 && loans.every((l) => selectedIds.has(l.id));
  const someSelected = selectable && !allSelected && loans.some((l) => selectedIds.has(l.id));

  const startEdit = (loan) => {
    setEditingId(loan.id);
    setDraft({
      ...loan,
      equipment: { ...(loan.equipment || {}) },
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const saveEdit = async () => {
    if (draft) {
      if (!draft.knoxId || !draft.knoxId.trim()) {
        alert('Knox ID is required');
        return;
      }
      try { await onSaveLoan(draft); } catch { return; }
    }
    setEditingId(null);
    setDraft(null);
  };

  const update = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  if (!loans.length) {
    return <div className="empty">{emptyMessage || 'No assignment or loan records in this category.'}</div>;
  }

  return (
    <>
    <div className="table-wrap">
      <table className={`loan-table simple-loan-table compact-loan-table ${scheduled ? 'scheduled-loan-table' : ''} ${selectable ? 'selectable-loan-table' : ''}`} style={{ width: tableWidth }}>
        <colgroup>
          <col style={{ width: actionWidth }} />
          {columns.map((column) => <col key={column.key} style={{ width: getWidth(column.key) }} />)}
        </colgroup>
        <thead>
          <tr>
            {selectable ? (
              <th className="col-checkbox">
                <input
                  type="checkbox"
                  aria-label="Select all loans"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  onChange={() => onToggleSelectAll && onToggleSelectAll(loans)}
                />
                {resizeHandle(actionKey, 'selection')}
              </th>
            ) : (
              <th className="col-action">Action{resizeHandle(actionKey, 'Action')}</th>
            )}
            {columns.map((col) => {
              const isActive = sort.key === col.key;
              const sortLabel = col.sortLabel || col.label;
              const sortAction = !isActive
                ? `Sort by ${sortLabel} (ascending)`
                : sort.dir === 'asc'
                  ? `Sort by ${sortLabel} (descending)`
                  : initialSort.key ? 'Reset sorting' : 'Clear sorting';
              return (
                <th
                  key={col.key}
                  className={`sortable-th ${col.className || ''} ${isActive ? 'sorted' : ''}`}
                  scope="col"
                  aria-sort={isActive ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  <button type="button" className="sortable-th-inner loan-sort-button"
                    onClick={() => handleSort(col.key)} aria-label={`Sort by ${sortLabel}`} title={sortAction}>
                    {col.label}
                    {isActive && <span className="sort-indicator" aria-hidden="true">{sort.dir === 'asc' ? '▲' : '▼'}</span>}
                  </button>
                  {resizeHandle(col.key, col.label)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.slice(pagination.start, pagination.end).map(({ loan }) => {
            const eq = loan.equipment || {};
            const asset = assets.find((a) => a.code === loan.assetCode);
            const isEditing = editingId === loan.id;
            const isExpanded = expandedId === loan.id;
            const isSelected = selectable && selectedIds.has(loan.id);
            const isReturned = isLoanReturned(loan);
            const isPickedUp = Boolean(loan.pickupDate);
            const unreturned = isUnreturnedLoan(loan);
            const missingReturnItems = unreturned
              ? getMissingReturnItems({ ...eq, Laptop: loan.assetCode || eq.Laptop || '', Others: loan.others || eq.Others || '' }, loan.returnedEquipment || {})
              : [];
            const returnedItems = Object.entries(loan.returnedEquipment || {}).filter(([, value]) => {
              const text = String(value ?? '').trim();
              return text !== '' && (!Number.isFinite(Number(text)) || Number(text) !== 0);
            });

            // Compute current lifecycle status label (accurately reflecting Overdue if end date is over today)
            const currentRecord = isEditing && draft ? draft : loan;
            const lifecycleStatus = currentRecord.status === 'Transferred' ? 'Transferred' : getLoanStatus(currentRecord);
            const statusLabel = lifecycleStatus === 'Loaned' && !tracksEndDate(currentRecord.assigneeType) ? 'Assigned' : lifecycleStatus;

            if (isEditing && draft) {
              return (
                <tr key={loan.id} className="editing-row">
                  <td className="col-action">
                    <div className="action-button-group">
                      <button className="btn-action btn-save" onClick={saveEdit}>Save</button>
                      <button className="btn-action btn-cancel" onClick={cancelEdit}>Cancel</button>
                    </div>
                  </td>
                  <LoanContextCells loan={loan} onToggleReady={onToggleReady} showPickupReadiness={showPickupReadiness} showBorrowerType={scheduled} />
                  <td className="col-no"><strong>{draft.assetCode || draft.equipment?.Laptop || '—'}</strong></td>
                  <td>
                    <input
                      className="inline-input"
                      value={draft.knoxId || ''}
                      onChange={(e) => update('knoxId', e.target.value)}
                      placeholder="Knox ID (required)"
                      required
                    />
                  </td>
                  <td><input className="inline-input" value={draft.assignee || ''} onChange={(e) => update('assignee', e.target.value)} /></td>
                  {showLocation && <td><input aria-label="Location" className="inline-input" value={draft.location || ''} onChange={(event) => update('location', event.target.value)} /></td>}
                  <td>
                    <DateInput
                      className="inline-input"
                      type="date"
                      value={(draft.startDate || draft.loanDate || '').slice(0, 10)}
                      onChange={(e) => update('startDate', e.target.value)}
                    />
                  </td>
                  {showPickupDate && (<td>
                    <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                      <DateInput
                        className="inline-input"
                        type="datetime-local"
                        value={dateTimeInputValue(draft.pickupDate)}
                        onChange={(e) => update('pickupDate', e.target.value)}
                        placeholder="Clear to revert"
                      />
                      {draft.pickupDate && (
                        <button
                          type="button"
                          className="btn-clear-date"
                          onClick={() => update('pickupDate', '')}
                          title="Clear pickup date (revert to Scheduled)"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </td>)}
                  <td>
                    <DateInput
                      className="inline-input"
                      type="date"
                      value={getLoanEndDate(draft).slice(0, 10)}
                      onChange={(e) => update('endDate', e.target.value)}
                      disabled={!tracksEndDate(draft.assigneeType)}
                    />
                  </td>
                  {showReturnDate && (
                  <td>
                    <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
                      <DateInput
                        className="inline-input"
                        type="datetime-local"
                        value={dateTimeInputValue(draft.returnDate || draft.returnedDate)}
                        onChange={(e) => update('returnDate', e.target.value)}
                        placeholder="Clear to revert"
                      />
                      {(draft.returnDate || draft.returnedDate) && (
                        <button
                          type="button"
                          className="btn-clear-date"
                          onClick={() => {
                            update('returnDate', '');
                            update('returnedDate', '');
                          }}
                          title="Clear return date (revert to Active)"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </td>
                  )}
                  {showStatus && (<td>
                    <span className={`status ${statusClass(statusLabel)}`}>
                      {statusLabel}
                    </span>
                  </td>)}
                  {showLastModified && <td className="loan-date-cell">{readableLoanDate(draft.changedAt) || <span title="Not recorded">—</span>}</td>}
                </tr>
              );
            }

            return (
              <Fragment key={loan.id}>
                <tr
                  className={`loan-row ${isExpanded ? 'row-expanded' : ''} ${
                    isReturned ? 'archived-row' : ''
                  } ${isSelected ? 'row-selected' : ''}`}
                  onClick={(e) => {
                    if (e.target.closest('button, input, select, a')) return;
                    toggleExpand(loan.id);
                  }}
                  title="Click to view recipient and equipment information"
                >
                  {selectable ? (
                  <td className="col-checkbox">
                    <input
                      type="checkbox"
                      aria-label={`Select loan ${loan.knoxId || loan.assetCode || ''}`}
                      checked={isSelected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleSelect && onToggleSelect(loan.id)}
                    />
                  </td>
                  ) : (
                  <td className="col-action">
                    <div className="action-button-group">
                      {isReturned ? (
                        <>
                          <button
                            className="btn-action btn-revert"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRevertReturn && onRevertReturn(loan);
                            }}
                            title="Revert return: removes return date and puts record back in Active"
                          >
                            ↶ Revert
                          </button>
                        </>
                      ) : isPickedUp ? (
                        <>
                          <button
                            className="btn-action btn-return"
                            onClick={(e) => {
                              e.stopPropagation();
                              onReturnLoan && onReturnLoan(loan);
                            }}
                            title="Record return & archive"
                          >
                            Return
                          </button>
                          <button
                            className="btn-action-icon text-warn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRevertPickup && onRevertPickup(loan);
                            }}
                            title="Revert pickup: removes pickup date and puts record back in Scheduled"
                          >
                            ↶
                          </button>
                        </>
                      ) : (
                        <>
                          {!showPickupReadiness && <PickupReadiness loan={loan} onToggleReady={onToggleReady} compact />}
                          <button
                            className="btn-action btn-pickup"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPickupLoan && onPickupLoan(loan);
                            }}
                            title="Record pickup"
                          >
                            Pickup
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  )}
                  <LoanContextCells loan={loan} onToggleReady={onToggleReady} showPickupReadiness={showPickupReadiness} showBorrowerType={scheduled} />
                  <td className="col-no">
                    <strong>{loan.assetCode || eq.Laptop || '—'}</strong>
                    {!isPickedUp && !isReturned && (eq.RequestedPC || eq.RequestedMonitor) && (
                      <span className="loan-request-summary loan-request-items">Requested: {[eq.RequestedPC && 'PC', eq.RequestedMonitor && 'Monitor'].filter(Boolean).join(', ')}</span>
                    )}
                  </td>
                  <td className="col-knox">
                    <button type="button" className="knox-cell loan-row-disclosure" aria-expanded={isExpanded}
                      aria-label={`Details for ${loan.knoxId || loan.assignee || loan.assetCode || 'this record'}`}
                      onClick={() => toggleExpand(loan.id)}>
                      <span className="expand-indicator" aria-hidden="true">{isExpanded ? '▾' : '▸'}</span>
                      <span className="knox-id-text">{loan.knoxId || '—'}</span>
                    </button>
                  </td>
                  <td>{loan.assignee || '—'}</td>
                  {showLocation && <td>{loan.location || '—'}</td>}
                  <td className="loan-date-cell">{readableLoanDate(loan.startDate || loan.loanDate) || '—'}</td>
                  {showPickupDate && (
                    <td className="loan-date-cell" title={eq.PickupMethod === 'Transfer' ? 'Pickup by transfer' : undefined}>
                      {readableLoanDate(loan.pickupDate) || <span title="Not picked up">—</span>}
                    </td>
                  )}
                  <td className="loan-date-cell">{readableLoanDate(getLoanEndDate(loan)) || '—'}</td>
                  {showReturnDate && (
                    <td className="loan-date-cell">{readableLoanDate(loan.returnDate || loan.returnedDate) || '—'}</td>
                  )}
                  {showStatus && (<td>
                    <span className={`status ${statusClass(statusLabel)}`}>
                      {statusLabel}
                    </span>
                    {unreturned && <span className="partial-return-badge" title={missingReturnItems.join(', ') || 'Items outstanding'}>Unreturned</span>}
                  </td>)}
                  {showLastModified && <td className="loan-date-cell">{readableLoanDate(loan.changedAt) || <span title="Not recorded">—</span>}</td>}
                </tr>

                {/* Expanded Loaner Information Panel */}
                {isExpanded && (
                  <tr className="loan-detail-tr">
                    <td colSpan={totalColumns} className="loan-detail-td">
                      <div className="loan-detail-card">
                        <div className="loan-detail-header">
                          <div className="loan-detail-title">
                            <h4>{loan.assignee || 'Unnamed recipient'}</h4>
                            <span className="assignee-badge">
                              {loan.assigneeType || 'Employee'}
                            </span>
                            <span className={`status ${statusClass(statusLabel)}`}>
                              {statusLabel}
                            </span>
                          </div>
                          <div className="loan-detail-actions">
                            {loan.pickupDate && !isReturned && onTransferLoan && <button className="button secondary small-btn" onClick={() => onTransferLoan(loan)}>Transfer equipment</button>}
                            {loan.pickupDate && !isReturned && onSwapLoan && <button className="button secondary small-btn" onClick={() => onSwapLoan(loan)}>Swap equipment</button>}
                            {/* Revert / Pickup / Return actions */}
                            {!loan.pickupDate && !isReturned && (
                              <>
                                {!showPickupReadiness && <PickupReadiness loan={loan} onToggleReady={onToggleReady} />}
                                <button className="button small-btn" onClick={() => onPickupLoan && onPickupLoan(loan)}>↗ Confirm pickup</button>
                              </>
                            )}
                            {loan.pickupDate && !isReturned && (
                              <>
                                <button
                                  className="button secondary small-btn"
                                  onClick={() => onReturnLoan && onReturnLoan(loan)}
                                >
                                  ↙ Record return & archive
                                </button>
                                <button
                                  className="button ghost small-btn warn-action-btn"
                                  onClick={() => onRevertPickup && onRevertPickup(loan)}
                                  title="Clear pickup date and revert to Scheduled"
                                >
                                  ↶ Revert pickup to Scheduled
                                </button>
                              </>
                            )}
                            {isReturned && (
                              <button
                                className="button secondary small-btn"
                                onClick={() => onRevertReturn && onRevertReturn(loan)}
                                title="Clear return date and revert to Active"
                              >
                                ↶ Revert to Active (remove return date)
                              </button>
                            )}

                            {onEditFullLoan && (
                              <button
                                className="button ghost small-btn"
                                onClick={() => onEditFullLoan(loan.id)}
                              >
                                ✎ Edit full details
                              </button>
                            )}

                            {onDeleteLoan && (
                              <button
                                className="button ghost small-btn danger-action-btn"
                                onClick={() => onDeleteLoan(loan)}
                                title="Permanently delete this custody record"
                              >
                                🗑 Delete record
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="loan-detail-grid">
                          {/* Loaner Details */}
                          <div className="detail-section">
                            <h5>👤 Recipient information</h5>
                            <dl>
                              <dt>Assignee:</dt>
                              <dd><strong>{loan.assignee || '—'}</strong></dd>
                              <dt>Type:</dt>
                              <dd>{loan.assigneeType || 'Employee'}</dd>
                              <dt>Knox ID:</dt>
                              <dd><code>{loan.knoxId || '—'}</code></dd>
                              <dt>Department:</dt>
                              <dd>{loan.department || '—'}</dd>
                              <dt>Rental location:</dt>
                              <dd>{isPendingPickup(loan) ? loan.location || '—' : loan.location || asset?.location || DEFAULT_LOCATION}</dd>
                              <dt>Assigned IP:</dt>
                              <dd><code>{loan.ip || '—'}</code></dd>
                            </dl>
                          </div>

                          {/* Laptop & Equipment */}
                          <div className="detail-section">
                            <h5>💻 Laptop & equipment</h5>
                            <dl>
                              <dt>Laptop / Asset number:</dt>
                              <dd>
                                <strong>{loan.assetCode || eq.Laptop || '—'}</strong>
                              </dd>
                              {(eq.RequestedPC || eq.RequestedMonitor) && (
                                <>
                                  <dt>Equipment requested:</dt>
                                  <dd>{[eq.RequestedPC && 'Laptop / PC', eq.RequestedMonitor && 'Monitor'].filter(Boolean).join(', ')}</dd>
                                </>
                              )}
                              <LoanEquipmentDetails equipment={eq} others={loan.others} />
                            </dl>
                            {unreturned && (
                              <div className="partial-return-detail">
                                <strong>Items not returned</strong>
                                <span>{missingReturnItems.join(', ') || 'Some equipment is outstanding'}</span>
                              </div>
                            )}
                            {returnedItems.length > 0 && (
                              <div className="return-equipment-details">
                                <strong>Returned quantities</strong>
                                <span>{returnedItems.map(([key, value]) => `${key === 'Dongle' ? 'USB Dongle' : key}: ${value}`).join(' · ')}</span>
                              </div>
                            )}
                          </div>

                          {/* Schedule & Notes */}
                          <div className="detail-section">
                            <h5>📅 Schedule & notes</h5>
                            <dl>
                              <dt>Start date:</dt>
                              <dd>{readableLoanDate(loan.startDate || loan.loanDate) || '—'}</dd>
                              <dt>Pickup time:</dt>
                              <dd>
                                {loan.pickupDate ? (
                                  <strong className="timestamp-badge">
                                    {readableLoanDate(loan.pickupDate)}
                                  </strong>
                                ) : (
                                  <span className="text-muted-badge">Awaiting pickup</span>
                                )}
                                {loan.pickupDate && eq.PickupMethod === 'Transfer' && <small className="loan-request-summary">Pickup by transfer</small>}
                              </dd>
                              <dt>Due / End date:</dt>
                              <dd>{readableLoanDate(getLoanEndDate(loan)) || '—'}</dd>
                              {!scheduled && !hideReturnDate && canRecordReturn(loan) && <>
                              <dt>Return time:</dt>
                              <dd>
                                {(loan.returnDate || loan.returnedDate) ? (
                                  <strong className="timestamp-badge">
                                    {readableLoanDate(loan.returnDate || loan.returnedDate)}
                                  </strong>
                                ) : (
                                  <span className="text-muted-badge">Not returned</span>
                                )}
                              </dd>
                              </>}
                              {loan.note && (
                                <>
                                  <dt>Note:</dt>
                                  <dd className="detail-note" style={{ whiteSpace: 'pre-line' }}>{readableTransferNote(loan.note)}</dd>
                                </>
                              )}
                            </dl>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
    {pagination.pages > 1 && <Pagination {...pagination} label="Assignment pages" />}
    </>
  );
}

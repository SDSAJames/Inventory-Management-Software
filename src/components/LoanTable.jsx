import { issuedEquipmentFor } from '../../shared/equipment.js';
import ColumnResizeHandle from "./ColumnResizeHandle";
import { borrowerType, isLoanReturned, tracksEndDate } from '../../shared/loanRules.js';
import { isPendingPickup } from '../../shared/loanLocations.js';
import LoanDetailsRow from './LoanDetailsRow';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { fitLoanColumns } from '../lib/loanColumnWidths.js';
import { readableLoanDate, statusClass, getLoanStatus, normalizeDateToIso } from "../lib/utils";
import { isUnreturnedLoan } from '../lib/loanSelectors';
import { findAssetByCode } from '../lib/assetCategories';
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
  assignee: 132,
  location: 104,
  startDate: 108,
  pickupDate: 142,
  endDate: 108,
  returnDate: 142,
  status: 98,
  lastModified: 128,
};

const MIN_COLUMN_WIDTHS = { selection: 36, readyForPickup: 50, assetCode: 128 };

function useNarrowSheet() {
  const media = useMemo(() => globalThis.matchMedia?.('(max-width: 660px)'), []);
  const [narrow, setNarrow] = useState(() => Boolean(media?.matches));
  useEffect(() => {
    if (!media) return;
    const update = () => setNarrow(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [media]);
  return narrow;
}

export default function LoanTable({
  loans,
  assets = [],
  editMode,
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
  const [expandedId, setExpandedId] = useState(null);
  const [sort, setSort] = useState(initialSort);
  const narrow = useNarrowSheet();
  const canEditRow = Boolean(editMode && onEditFullLoan);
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
    const context = CONTEXT_COLUMNS.filter((column) => column.key === 'readyForPickup' ? showPickupReadiness : scheduled);
    const ordered = [...context, ...visible];
    if (!narrow) return ordered;
    // Put the borrower next to the actions before the sheet needs to scroll.
    const leading = ['readyForPickup', 'knoxId', 'assignee'];
    return [...ordered.filter((column) => leading.includes(column.key)), ...ordered.filter((column) => !leading.includes(column.key))];
  }, [narrow, scheduled, showPickupReadiness, showPickupDate, showReturnDate, showStatus, showLocation, showLastModified]);
  const totalColumns = columns.length + 1;
  const actionKey = selectable ? 'selection' : 'action';
  const knoxWidth = useMemo(() => {
    // Reserve space for the disclosure arrow and padding beside the 13px monospace ID.
    const longest = loans.reduce((length, loan) => Math.max(length, String(loan.knoxId ?? '').length), 0);
    return Math.min(288, Math.max(152, 36 + longest * 8));
  }, [loans]);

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
  const wrapper = useRef(null);
  const [available, setAvailable] = useState(0);
  const [natural, setNatural] = useState([]);
  const hasRows = loans.length > 0;
  useEffect(() => {
    const element = wrapper.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setAvailable(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasRows]);

  useEffect(() => {
    const table = wrapper.current?.querySelector('table');
    if (!table) return;
    // Read intrinsic cell widths without the colgroup or expanded detail panel.
    table.classList.add('measure-loan-columns');
    try {
      const sizes = Array.from(table.tHead.rows[0].cells, cell => Math.ceil(cell.getBoundingClientRect().width));
      setNatural(sizes);
    } finally {
      table.classList.remove('measure-loan-columns');
    }
  }, [sortedRows, pagination.start, pagination.end, selectable]);

  const actionMinimum = Math.max(natural[0] || 0, selectable ? 36 : scheduled && showPickupReadiness ? 68 : 104);
  const actionWidth = Math.max(actionMinimum, columnWidths[actionKey] || 0);
  const resizeMinimum = (key) => key === actionKey ? actionMinimum : MIN_COLUMN_WIDTHS[key] ?? 60;
  const widths = fitLoanColumns(columns.map(({ key }, index) => {
    const minimum = key === 'knoxId' ? knoxWidth : COMPACT_COLUMN_WIDTHS[key];
    return {
      key,
      minimum: columnWidths[key] == null ? minimum : resizeMinimum(key),
      preferred: Math.max(minimum, natural[index + 1] || 0),
      fixed: key === 'readyForPickup',
    };
  }), available - actionWidth, columnWidths);
  const getWidth = (key) => key === actionKey ? actionWidth : widths[key];
  const tableWidth = columns.reduce((width, column) => width + getWidth(column.key), actionWidth);
  const resizeHandle = (key, label) => onColumnResize && <ColumnResizeHandle
    label={label} width={getWidth(key)} minimum={resizeMinimum(key)}
    onResize={(width) => onColumnResize(key, width)} />;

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

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  if (!loans.length) {
    return <div className="empty">{emptyMessage || 'No assignment or loan records in this category.'}</div>;
  }

  return (
    <>
    <div ref={wrapper} className="table-wrap assignment-table-wrap" role="region" aria-label="Assignment records table" tabIndex={0}>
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
            const isExpanded = expandedId === loan.id;
            const isSelected = selectable && selectedIds.has(loan.id);
            const isReturned = isLoanReturned(loan);
            const isPickedUp = Boolean(loan.pickupDate);
            const unreturned = isUnreturnedLoan(loan);
            const missingReturnItems = unreturned
              ? getMissingReturnItems(issuedEquipmentFor(loan), loan.returnedEquipment || {})
              : [];
            const lifecycleStatus = loan.status === 'Transferred' ? 'Transferred' : getLoanStatus(loan);
            const statusLabel = lifecycleStatus === 'Loaned' && !tracksEndDate(loan.assigneeType) ? 'Assigned' : lifecycleStatus;
            const activateRow = () => canEditRow ? onEditFullLoan(loan.id) : toggleExpand(loan.id);
            const identity = <>
              <td className="col-knox">
                <button type="button" className="knox-cell loan-row-disclosure" aria-expanded={canEditRow ? undefined : isExpanded}
                  aria-label={`${canEditRow ? "Edit details" : "Details"} for ${loan.knoxId || loan.assignee || loan.assetCode || 'this record'}`}
                  onClick={activateRow}>
                  <span className="expand-indicator" aria-hidden="true">{canEditRow ? '✎' : isExpanded ? '▾' : '▸'}</span>
                  <span className="knox-id-text">{loan.knoxId || '—'}</span>
                </button>
              </td>
              <td>{loan.assignee || '—'}</td>
            </>;

            return (
              <Fragment key={loan.id}>
                <tr
                  className={`loan-row ${isExpanded ? 'row-expanded' : ''} ${
                    isReturned ? 'archived-row' : ''
                  } ${isSelected ? 'row-selected' : ''}`}
                  onClick={(e) => {
                    if (e.target.closest('button, input, select, a')) return;
                    activateRow();
                  }}
                  title={canEditRow ? "Click to edit this record" : "Click to view recipient and equipment information"}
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
                  {showPickupReadiness && <td className="col-readiness"><PickupReadiness loan={loan} onToggleReady={onToggleReady} compact /></td>}
                  {narrow && identity}
                  {scheduled && <td>{borrowerType(loan.assigneeType)}</td>}
                  <td className="col-no">
                    <strong>{loan.assetCode || eq.Laptop || '—'}</strong>
                    {!isPickedUp && !isReturned && (eq.RequestedPC || eq.RequestedMonitor) && (
                      <span className="loan-request-summary loan-request-items">Requested: {[eq.RequestedPC && 'PC', eq.RequestedMonitor && 'Monitor'].filter(Boolean).join(', ')}</span>
                    )}
                  </td>
                  {!narrow && identity}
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
                  <LoanDetailsRow loan={loan} asset={findAssetByCode(assets, loan.assetCode || eq.Laptop)} equipment={eq} columnCount={totalColumns}
                    statusLabel={statusLabel} showPickupReadiness={showPickupReadiness} showReturnDate={showReturnDate}
                    unreturned={unreturned} missingReturnItems={missingReturnItems} onTransferLoan={onTransferLoan}
                    onSwapLoan={onSwapLoan} onPickupLoan={onPickupLoan} onToggleReady={onToggleReady}
                    onReturnLoan={onReturnLoan} onRevertPickup={onRevertPickup} onRevertReturn={onRevertReturn}
                    onEditFullLoan={onEditFullLoan} onDeleteLoan={onDeleteLoan} />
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

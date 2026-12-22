import ResizableTable from "../components/ResizableTable";
import LoanPickupModal from '../components/LoanPickupModal';
import LoanReturnForm from '../components/LoanReturnForm';
import { createLoanReturnForm, buildLoanReturnDetails } from '../lib/loanForms';
import TimestampField from '../components/TimestampField';
import { useState, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDb } from '../hooks/useDb';
import { buildReturnedEquipment, equipmentQuantitiesToForm, getReturnStatus, getLoanEndDate } from "../lib/loanEquipment";
import { useToast } from '../hooks/useToast';
import { nowLocalIso, readableLoanDate, todayIso, statusClass } from '../lib/utils';
import { parseDelimitedText, parseLoansText, detectFileType } from '../lib/txtImport';
import { findLoanMatchIndex } from '../../shared/loanIdentity.js';
import { LOAN_HEADERS, XLSX_MIME } from '../lib/constants';

import { loansToRows } from '../lib/loanExcel';
import LoanTable from '../components/LoanTable';
import { RowCountSelect } from '../components/Pagination';
import SearchBar from '../components/SearchBar';
import Modal from '../components/Modal';
import LoanForm from '../components/LoanForm';
import EditLoanForm from '../components/EditLoanForm';
import { LOAN_SEARCH_FIELDS, groupLoans, filterLoanGroups, getLoanGroup } from '../lib/loanSelectors.js';
import AssetAutocomplete from '../components/AssetAutocomplete';
import AssetRegisterTable from '../components/AssetRegisterTable';
import AssetForm from '../components/AssetForm';
import { isCabinetLaptop } from '../../shared/assetCategories.js';
import { PC_CATEGORIES } from '../lib/assetCategories';
import LoanTransferForm from '../components/LoanTransferForm';
import LoanSwapForm from '../components/LoanSwapForm';

const LOAN_VIEWS = [
  { key: 'scheduled', label: 'Scheduled', dot: 'scheduled-dot', description: 'Equipment awaiting handover. Use Pickup to record the time.' },
  { key: 'ready', label: 'Ready', description: 'All laptops located in IT Cabinet.' },
  { key: 'assigned', label: 'Assigned', dot: 'loaned-dot', selectable: true, sort: { key: 'pickupDate', dir: 'desc' }, description: 'Equipment assigned to employees.' },
  { key: 'loaned', label: 'Loans', dot: 'loaned-dot', selectable: true, sort: { key: 'pickupDate', dir: 'desc' }, description: 'Equipment checked out to business travelers.' },
  { key: 'overdue', label: 'Overdue', dot: 'overdue-dot', alert: true, selectable: true, sort: { key: 'endDate', dir: 'asc' }, description: 'Equipment still out after its due date.' },
  { key: 'returned', label: 'Returned', dot: 'returned-dot', sort: { key: 'returnDate', dir: 'desc' }, description: 'Completed assignments and loans. Revert a return to restore active custody.' },
  { key: 'unreturned', label: 'Unreturned', dot: 'overdue-dot', alert: true, description: 'Equipment outstanding after a partial return or an overdue transfer pickup.' },
  { key: 'all', label: 'All records', description: 'Complete assignment, loan, and pickup history.' },
];
const DEFAULT_LOAN_SORT = { key: 'startDate', dir: 'asc' };

export default function LoansPage() {
  const { db, setLoanReadyForPickup, revertPickup, returnLoan, unarchiveLoan, deleteLoan, mergeImportData } = useDb();
  const toast = useToast();
  const fileRef = useRef(null);
  const [searchParams] = useSearchParams();

  const [category, setCategory] = useState(
    () => {
      const tab = searchParams.get('tab') || searchParams.get('category') || 'scheduled';
      return tab === 'cabinet' ? 'ready' : tab;
    },
  );
  const [searchTerm, setSearchTerm] = useState(
    () => searchParams.get('q') || searchParams.get('search') || '',
  );
  const [searchField, setSearchField] = useState('All fields');
  const [pageSize, setPageSize] = useState(15);
  const [showCreate, setShowCreate] = useState(false);
  const [transferTarget, setTransferTarget] = useState(null);
  const [swapTarget, setSwapTarget] = useState(null);
  const [editLoanId, setEditLoanId] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [columnWidths, setColumnWidths] = useState({});

  const [pickupTarget, setPickupTarget] = useState(null);

  // Return & Archive modal state (one or many loans)
  const [returnTargets, setReturnTargets] = useState(null);
  const [returnTime, setReturnTime] = useState('');
  const [returnForm, setReturnForm] = useState({
    returnDate: '',
    ...equipmentQuantitiesToForm({}, { Adapter: 1, Cable: 1 }),
    others: '',
    note: '',
  });

  // Deletion confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Selected records and the bulk delete confirmation
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  // TXT / Excel import preview
  const [importPreview, setImportPreview] = useState(null);

  const cabinetView = category === 'ready';
  const [cabinetSearch, setCabinetSearch] = useState('');
  const [cabinetAssetId, setCabinetAssetId] = useState(null);
  const cabinetAssets = useMemo(() => db.assets.filter(isCabinetLaptop), [db.assets]);
  const visibleCabinet = useMemo(() => {
    const query = cabinetSearch.trim().toLowerCase();
    return query ? cabinetAssets.filter((asset) =>
      [asset.code, asset.serial, asset.category, asset.owner, asset.status, asset.department]
        .some((value) => String(value || '').toLowerCase().includes(query))) : cabinetAssets;
  }, [cabinetAssets, cabinetSearch]);
  const loanGroups = useMemo(() => groupLoans(db.loans), [db.loans]);
  const filteredGroups = useMemo(
    () => filterLoanGroups(loanGroups, searchTerm, searchField),
    [loanGroups, searchTerm, searchField],
  );
  const { all: filteredAllLoans } = filteredGroups;
  const activeView = LOAN_VIEWS.find((view) => view.key === category) || LOAN_VIEWS.at(-1);
  const viewCount = (key) => key === 'ready' ? visibleCabinet.length : filteredGroups[key].length;
  const hasSearch = Boolean(searchTerm && searchTerm.trim());
  const displayedLoans = getLoanGroup(filteredGroups, category);
  const totalCategoryCount = getLoanGroup(loanGroups, category).length;

  /* ── Selection & Bulk operations ───────────────────────── */

  const isSelectableTab = Boolean(activeView.selectable);

  // Reset selection whenever the user switches tabs
  useEffect(() => {
    setSelectedIds(new Set());
  }, [category]);

  // Only loans currently displayed count as selected
  const selectedLoans = useMemo(
    () => displayedLoans.filter((l) => selectedIds.has(l.id)),
    [displayedLoans, selectedIds],
  );

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = (loans) => {
    const allSelected = loans.length > 0 && loans.every((l) => selectedIds.has(l.id));
    setSelectedIds(allSelected ? new Set() : new Set(loans.map((l) => l.id)));
  };

  const handleBulkRevertPickup = () => {
    if (!selectedLoans.length) return;
    selectedLoans.forEach((loan) => revertPickup(loan.id));
    toast(`Pickup reverted for ${selectedLoans.length} loan${selectedLoans.length === 1 ? '' : 's'}. Moved back to Scheduled.`);
    setSelectedIds(new Set());
  };

  const handleConfirmBulkDelete = () => {
    const count = selectedLoans.length;
    selectedLoans.forEach((loan) => deleteLoan(loan.id));
    toast(`${count} custody record${count === 1 ? '' : 's'} deleted.`);
    setSelectedIds(new Set());
    setShowBulkDelete(false);
  };

  /* ── Pickup flow ────────────────────────────────── */

  const handleRevertPickup = (loan) => {
    revertPickup(loan.id);
    toast(`Pickup reverted for ${loan.assignee || 'loan'}. Record moved back to Scheduled.`);
  };

  const handleToggleReady = async (loan) => {
    const ready = !loan.readyForPickup;
    try {
      await setLoanReadyForPickup(loan.id, ready);
      const label = loan.assetCode || loan.knoxId || 'Schedule';
      toast(ready ? `${label} is marked ready for pickup` : `${label} is no longer marked ready`);
    } catch (error) { toast(error.message); }
  };

  /* ── Return & Archive flow ──────────────────────── */

  // Accepts a single loan or an array of loans
  const handleOpenReturn = (loanOrLoans) => {
    const list = Array.isArray(loanOrLoans) ? loanOrLoans : [loanOrLoans];
    if (!list.length) return;
    setReturnTargets(list);
    const nowTime = nowLocalIso();
    setReturnTime(nowTime);

    if (list.length === 1) {
      const loan = list[0];
      setReturnForm(createLoanReturnForm(loan, nowTime));
    } else {
      setReturnForm((prev) => ({
        ...prev,
        bulkLaptopCodes: Object.fromEntries(list.map((loan) => [
          loan.id,
          loan.returnedEquipment?.Laptop ?? loan.assetCode ?? loan.equipment?.Laptop ?? '',
        ])),
      }));
    }
  };

  const updateReturnField = (field, val) => {
    setReturnForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleConfirmReturn = () => {
    if (!returnTargets || !returnTargets.length) return;
    if (returnTargets.length === 1) {
      const loan = returnTargets[0];
      const timestamp = returnForm.returnDate || returnTime || nowLocalIso();
      const { details, missingItems } = buildLoanReturnDetails(loan, returnForm);
      returnLoan(loan.id, timestamp, details);
      toast(missingItems.length ? `Return recorded with missing items: ${missingItems.join(', ')}` : `Laptop and accessories returned & archived (${loan.assetCode})`);
    } else {
      const timestamp = returnTime || nowLocalIso();
      returnTargets.forEach((loan) => {
        const returnedLaptopCode = String(returnForm.bulkLaptopCodes?.[loan.id] || '').trim();
        const equipment = loan.equipment || {};
        const returnedEquipment = buildReturnedEquipment({
          ...equipmentQuantitiesToForm(loan.returnedEquipment || equipment),
          returnedLaptopCode,
          others: loan.returnedEquipment?.Others ?? loan.others ?? '',
        });
        const issuedEquipment = { ...equipment, Laptop: loan.assetCode || equipment.Laptop || '' };
        returnLoan(loan.id, timestamp, {
          returnedEquipment,
          returnedAssetCode: returnedLaptopCode,
          returnStatus: getReturnStatus(issuedEquipment, returnedEquipment),
          note: loan.note || '',
        });
      });
      toast(`${returnTargets.length} return records processed`);
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      returnTargets.forEach((l) => next.delete(l.id));
      return next;
    });
    setReturnTargets(null);
  };

  const handleRevertReturn = (loan) => {
    unarchiveLoan(loan.id);
    toast(`Return reverted for ${loan.assignee || 'record'}. Record moved back to its Assigned or Loans tab.`);
  };

  /* ── Record Deletion flow ───────────────────────── */

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteLoan(deleteTarget.id);
    toast(`Loan record for ${deleteTarget.assignee || 'assignee'} has been deleted.`);
    setDeleteTarget(null);
  };

  /* ── TXT / Excel import ────────────────────────── */

  const handleImportFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      let rows;
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const { readXlsx } = await import('../lib/xlsx');
        rows = await readXlsx(file);
      } else {
        rows = parseDelimitedText(await file.text());
      }

      const type = detectFileType(rows);
      if (type === 'equipments') {
        throw new Error('This file contains equipment master records. Please import it on the Assets or Exchange page.');
      }

      const result = parseLoansText(rows, db.assets, db.loans);
      if (!result.loans.length) {
        throw new Error('The file contains no valid loan rows');
      }

      const isExisting = (inc) => findLoanMatchIndex(db.loans, inc) >= 0;

      const updatedCount = result.loans.filter(isExisting).length;
      setImportPreview({
        fileName: file.name,
        ...result,
        newCount: result.loans.length - updatedCount,
        updatedCount,
      });
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    const syncRes = await mergeImportData({
      assets: importPreview.synthesizedAssets || [],
      loans: importPreview.loans,
    });
    let msg = `Loan import complete: ${importPreview.newCount} added, ${importPreview.updatedCount} updated` +
      (importPreview.synthesizedAssets?.length
        ? `, ${importPreview.synthesizedAssets.length} new laptop${importPreview.synthesizedAssets.length === 1 ? '' : 's'} registered.`
        : '.');
    if (syncRes?.success) {
      msg += ' (Synced to server)';
    }
    toast(msg);
    setImportPreview(null);
  };

  /* ── Export Loans to Excel (1:1 standard format) ─ */

  const handleExportLoans = async () => {
    if (!db.loans.length) {
      toast('No loans to export');
      return;
    }
    const rows = loansToRows(db.loans, db.assets);

    const { makeXlsx, downloadBlob } = await import('../lib/xlsx');
    const workbook = await makeXlsx([LOAN_HEADERS, ...rows]);
    downloadBlob(
      new Blob([workbook], { type: XLSX_MIME }),
      `SPE_IT_Equipment_Loan_List_${todayIso()}.xlsx`,
    );
    toast(`${db.loans.length} custody record${db.loans.length === 1 ? '' : 's'} exported to Excel.`);
  };

  return (
    <>
      {transferTarget && <Modal open onClose={() => setTransferTarget(null)}><LoanTransferForm loan={transferTarget} onClose={() => setTransferTarget(null)} /></Modal>}
      {swapTarget && <Modal open onClose={() => setSwapTarget(null)}><LoanSwapForm loan={swapTarget} onClose={() => setSwapTarget(null)} /></Modal>}
      <div className="assignment-toolbar">
        <select className="assignment-view-select filter" aria-label="Assignment records"
          value={activeView.key} onChange={(event) => setCategory(event.target.value)}>
          {LOAN_VIEWS.map(({ key, label }) => (
            <option key={key} value={key}>{label} ({viewCount(key)})</option>
          ))}
        </select>
        <nav className="loan-tabs" aria-label="Assignment records">
          {LOAN_VIEWS.map(({ key, label, dot, alert, description }) => {
            const active = activeView.key === key;
            const total = key === 'ready' ? cabinetAssets.length : loanGroups[key].length;
            const count = viewCount(key);
            const title = count !== total ? `${description} ${count} of ${total} match the search.` : description;
            return <button type="button" key={key} aria-pressed={active} title={title}
              className={`loan-tab${active ? " active" : ""}${active && alert ? " overdue-tab" : ""}${alert && total ? " tab-has-alert" : ""}`}
              onClick={() => setCategory(key)}>
              {dot && <span className={`category-dot ${dot}`} aria-hidden="true">●</span>}
              {label}
              <span className={`loan-tab-count${alert && total ? " overdue-tab-count" : ""}`}>{count}</span>
            </button>;
          })}
        </nav>
        <div className="view-header-actions">
          {!cabinetView && <>
          <button
            className={`button ${editMode ? 'secondary' : 'ghost'}`}
            aria-pressed={editMode}
            title={editMode ? 'Click a row to edit its details' : 'Edit assignment details directly from a row'}
            onClick={() => setEditMode((previous) => !previous)}
          >
            {editMode ? '✓ Done' : '✎ Edit'}
          </button>
          <button
            id="loan-import-btn"
            className="button ghost"
            onClick={() => fileRef.current?.click()}
            title="Import SPE_IT_Equipment_Loan_List_Example.txt or XLSX"
          >
            ↑ Import<span className="file-format-label"> TXT / Excel</span>
          </button>
          <button
            id="loan-export-btn"
            className="button ghost"
            onClick={handleExportLoans}
            title="Export loans to 1:1 Excel spreadsheet"
          >
            ↓ Export<span className="file-format-label"> Excel</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={`.txt,.tsv,.csv,.xlsx,${XLSX_MIME}`}
            className="hidden-field"
            onChange={handleImportFile}
          />
          </>}
          <button className="button" onClick={() => setShowCreate(true)}>
            + Schedule pickup
          </button>
          <RowCountSelect value={pageSize} onChange={setPageSize} />
        </div>
      </div>

      {cabinetView ? <section className="panel" aria-label="Laptops in IT Cabinet">
        <AssetRegisterTable assets={visibleCabinet} pageSize={pageSize} resetKey={cabinetSearch}
          onEditAsset={setCabinetAssetId}
          filters={<SearchBar id="cabinet-search" searchTerm={cabinetSearch} onSearchChange={setCabinetSearch}
            placeholder="Search IT Cabinet laptops by asset number, serial number, or holder" />} />
        {cabinetAssetId && <Modal open size="wide" onClose={() => setCabinetAssetId(null)}>
          <AssetForm assetId={cabinetAssetId} onClose={() => setCabinetAssetId(null)} />
        </Modal>}
      </section> : <section className="panel">
        <SearchBar
          id="loan-search-input"
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchField={searchField}
          onSearchFieldChange={setSearchField}
          searchFieldOptions={LOAN_SEARCH_FIELDS}
          placeholder="Search Knox ID, assignee name, PC asset #, location, IP address, note..."
        />

        {hasSearch && (
          <div className="loan-search-meta">
            <span>
              Showing <strong>{displayedLoans.length}</strong> of <strong>{totalCategoryCount}</strong> loan{totalCategoryCount === 1 ? '' : 's'}
              {searchField !== 'All fields' ? ` matching in ${searchField}` : ''}
              {` under ${activeView.label}`}
            </span>
            <button
              type="button"
              className="loan-search-clear-link"
              onClick={() => setSearchTerm('')}
            >
              Clear search
            </button>
          </div>
        )}

        {displayedLoans.length === 0 && hasSearch && filteredAllLoans.length > 0 && (
          <div className="loan-search-cross-category-hint">
            <span>
              💡 No matches in <strong>{activeView.label}</strong>. Found{' '}
              <strong>{filteredAllLoans.length}</strong> matching record{filteredAllLoans.length === 1 ? '' : 's'} across other categories:
            </span>
            <div className="cross-category-links">
              {LOAN_VIEWS.filter(({ key }) => key !== category && filteredGroups[key]?.length > 0).map(({ key, label }) => (
                <button key={key} type="button" className="btn-hint-category" onClick={() => setCategory(key)}>
                  {label} ({filteredGroups[key].length})
                </button>
              ))}
            </div>
          </div>
        )}

        {isSelectableTab && displayedLoans.length > 0 && (
          <div className={`loan-bulk-toolbar ${selectedLoans.length ? 'has-selection' : ''}`}>
            <span className="loan-bulk-toolbar-info">
              {selectedLoans.length
                ? `${selectedLoans.length} of ${displayedLoans.length} selected`
                : 'Select loans with the checkboxes to return, revert or delete them.'}
            </span>
            <div className="loan-bulk-toolbar-actions">
              <button
                id="loan-bulk-return-btn"
                className="button secondary"
                disabled={!selectedLoans.length}
                onClick={() => handleOpenReturn(selectedLoans)}
                title="Record return & archive for selected loans"
              >
                ↙ Return{selectedLoans.length ? ` (${selectedLoans.length})` : ''}
              </button>
              <button
                id="loan-bulk-revert-btn"
                className="button ghost"
                disabled={!selectedLoans.length}
                onClick={handleBulkRevertPickup}
                title="Clear pickup date and move selected loans back to Scheduled"
              >
                ↶ Revert pickup{selectedLoans.length ? ` (${selectedLoans.length})` : ''}
              </button>
              <button
                id="loan-bulk-delete-btn"
                className="button danger"
                disabled={!selectedLoans.length}
                onClick={() => setShowBulkDelete(true)}
                title="Permanently delete selected custody records"
              >
                🗑 Delete{selectedLoans.length ? ` (${selectedLoans.length})` : ''}
              </button>
            </div>
          </div>
        )}
        <LoanTable
          key={category}
          columnWidths={columnWidths}
          onColumnResize={(key, width) => setColumnWidths((previous) => previous[key] === width ? previous : { ...previous, [key]: width })}
          initialSort={activeView.sort || DEFAULT_LOAN_SORT}
          scheduled={category === 'scheduled'}
          showPickupReadiness={category === 'scheduled' || category === 'all'}
          hideReturnDate={category === 'overdue'}
          showLocation
          showLastModified={category === 'all'}
          pageSize={pageSize}
          paginationKey={`${searchField}:${searchTerm}`}
          onTransferLoan={setTransferTarget}
          onSwapLoan={setSwapTarget}
          loans={displayedLoans}
          assets={db.assets}
          editMode={editMode}
          onPickupLoan={setPickupTarget}
          onToggleReady={handleToggleReady}
          onRevertPickup={handleRevertPickup}
          onReturnLoan={handleOpenReturn}
          onRevertReturn={handleRevertReturn}
          onDeleteLoan={(loan) => setDeleteTarget(loan)}
          onEditFullLoan={(id) => setEditLoanId(id)}
          selectable={isSelectableTab}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAll={handleToggleSelectAll}
          emptyMessage={
            hasSearch ? (
              <div className="loan-search-empty">
                <p>
                  No loans match &ldquo;<strong>{searchTerm}</strong>&rdquo;
                  {searchField !== 'All fields' ? ` in ${searchField}` : ''} under{' '}
                  <strong>{activeView.label}</strong>.
                </p>
                <button
                  type="button"
                  className="button ghost small-btn"
                  onClick={() => setSearchTerm('')}
                >
                  Clear search
                </button>
              </div>
            ) : category === 'unreturned' ? 'No equipment is currently marked as unreturned.' : undefined
          }
        />
      </section>}

      <LoanPickupModal loan={pickupTarget} onClose={() => setPickupTarget(null)} />

      {/* Return & Archive timestamp modal (single or bulk) */}
      <Modal open={returnTargets !== null} size={returnTargets?.length === 1 ? 'wide' : undefined} onClose={() => setReturnTargets(null)}>
        {returnTargets && returnTargets.length === 1 && (
          <LoanReturnForm loan={returnTargets[0]} form={returnForm} onChange={updateReturnField} onConfirm={handleConfirmReturn} onClose={() => setReturnTargets(null)} />
        )}

        {/* Multi-loan bulk return dialog */}
        {returnTargets && returnTargets.length > 1 && (
          <div className="return-dialog">
            <h2>
              Record return &amp; archive
              {` (${returnTargets.length} laptops)`}
            </h2>
            <p className="modal-intro">
              Confirm the laptop received for each record. Clear an asset number if the laptop was not returned, or select a different laptop if it was substituted.
            </p>

            <div className="timestamp-dialog-card">
              <ul className="bulk-delete-list">
                {returnTargets.map((l) => (
                  <li key={l.id}>
                    <strong>{l.assetCode}</strong> <code>{l.knoxId || '—'}</code>
                    <span className="bulk-delete-meta">
                      {' '}— {l.assignee || 'Unknown'}, picked up {readableLoanDate(l.pickupDate) || '—'}
                    </span>
                    <div className="field" style={{ marginTop: '8px' }}>
                      <label className="return-item-checkbox"><input type="checkbox" checked={Boolean(returnForm.bulkLaptopCodes?.[l.id])}
                        onChange={(event) => setReturnForm((prev) => ({
                          ...prev,
                          bulkLaptopCodes: { ...(prev.bulkLaptopCodes || {}), [l.id]: event.target.checked ? prev.bulkLaptopCodes?.[l.id] || l.assetCode || l.equipment?.Laptop || '' : '' },
                        }))} /> Laptop returned</label>
                      <label htmlFor={`bulk-return-laptop-${l.id}`}>Returned laptop asset number</label>
                      <AssetAutocomplete
                        id={`bulk-return-laptop-${l.id}`}
                        categoryFilter={PC_CATEGORIES}
                        allowCustom
                        value={returnForm.bulkLaptopCodes?.[l.id] || ''}
                        onChange={(value) => setReturnForm((prev) => ({
                          ...prev,
                          bulkLaptopCodes: { ...(prev.bulkLaptopCodes || {}), [l.id]: value },
                        }))}
                        placeholder="Select returned laptop, or clear if missing"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <TimestampField id="returnTimeInput" label="Return timestamp" value={returnTime} onChange={setReturnTime} />

            <div className="form-actions">
              <button
                type="button"
                className="button ghost"
                onClick={() => setReturnTargets(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button btn-return"
                style={{ padding: '9px 18px', fontWeight: 700 }}
                onClick={handleConfirmReturn}
              >
                Confirm return &amp; archive ({returnTargets.length})
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Deletion Confirmation Modal (Loaned tab) */}
      <Modal open={showBulkDelete} size="sm" onClose={() => setShowBulkDelete(false)}>
        <div className="delete-dialog">
          <h2>Delete {selectedLoans.length} custody record{selectedLoans.length === 1 ? '' : 's'}</h2>
          <p className="modal-intro">
            Are you sure you want to permanently delete the selected custody record{selectedLoans.length === 1 ? '' : 's'}? This action cannot be undone.
          </p>
          <div className="timestamp-dialog-card">
            <ul className="bulk-delete-list">
              {selectedLoans.map((l) => (
                <li key={l.id}>
                  <strong>{l.assetCode}</strong> <code>{l.knoxId || '—'}</code>
                  <span className="bulk-delete-meta"> — {l.assignee || 'Unknown'}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="form-actions">
            <button type="button" className="button ghost" onClick={() => setShowBulkDelete(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="button danger-btn"
              style={{ background: '#be665a', borderColor: '#be665a', color: 'white' }}
              onClick={handleConfirmBulkDelete}
            >
              Delete permanently
            </button>
          </div>
        </div>
      </Modal>

      {/* TXT / Excel Loan Import Preview Modal */}
      <Modal open={importPreview !== null} size="wide" onClose={() => setImportPreview(null)}>
        {importPreview && (
          <div className="import-preview">
            <h2>Import loans from file</h2>
            <p className="modal-intro">
              <code>{importPreview.fileName}</code> — review the custody records found in the file before applying.
            </p>

            <div className="import-stats">
              <div className="import-stat ok">
                <strong>{importPreview.newCount}</strong>
                <span>new loans to add</span>
              </div>
              <div className={`import-stat ${importPreview.updatedCount > 0 ? 'warn' : 'muted'}`}>
                <strong>{importPreview.updatedCount}</strong>
                <span>existing loans to update</span>
              </div>
              <div className="import-stat muted">
                <strong>{importPreview.synthesizedAssets?.length || 0}</strong>
                <span>unknown laptops to register</span>
              </div>
            </div>

            <div className="table-wrap import-preview-table" style={{ maxHeight: '380px', overflow: 'auto' }}>
              <ResizableTable style={{ whiteSpace: 'nowrap', fontSize: '11px' }}>
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Name</th>
                    <th>Knox ID</th>
                    <th>Rental Location</th>
                    <th>IP</th>
                    <th>Start Date</th>
                    <th>Pickup Date</th>
                    <th>End Date</th>
                    <th>Return Date</th>
                    <th>Laptop</th>
                    <th>Charging Adapter</th>
                    <th>Charging Cable</th>
                    <th>Dongle</th>
                    <th>Keyboard</th>
                    <th>Mouse</th>
                    <th>Monitor</th>
                    <th>Ethernet cable</th>
                    <th>others</th>
                    <th>Note</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {importPreview.loans.map((l, idx) => {
                    const eq = l.equipment || {};
                    const isReturned = Boolean(l.returnDate);
                    const statusLabel = isReturned ? 'Returned' : l.pickupDate ? 'Loaned' : 'Scheduled';
                    return (
                      <tr key={l.id || idx}>
                        <td>{l.no || idx + 1}</td>
                        <td><strong>{l.assignee || '—'}</strong></td>
                        <td><code>{l.knoxId || '—'}</code></td>
                        <td>{l.location || '—'}</td>
                        <td><code>{l.ip || '—'}</code></td>
                        <td>{readableLoanDate(l.startDate) || '—'}</td>
                        <td>{readableLoanDate(l.pickupDate) || '—'}</td>
                        <td>{readableLoanDate(getLoanEndDate(l)) || '—'}</td>
                        <td>{readableLoanDate(l.returnDate) || '—'}</td>
                        <td><strong>{l.assetCode}</strong></td>
                        <td>{eq.Adapter ?? '1'}</td>
                        <td>{eq.Cable ?? '1'}</td>
                        <td>{eq.Dongle ?? '0'}</td>
                        <td>{eq.Keyboard ?? '0'}</td>
                        <td>{eq.Mouse ?? '0'}</td>
                        <td>{eq.Monitor ?? '0'}</td>
                        <td>{eq['Ethernet cable'] ?? '0'}</td>
                        <td>{l.others || '—'}</td>
                        <td>{l.note || '—'}</td>
                        <td>
                          <span className={`status ${statusClass(statusLabel)}`}>
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </ResizableTable>
            </div>

            <div className="form-actions">
              <button type="button" className="button ghost" onClick={() => setImportPreview(null)}>
                Cancel
              </button>
              <button id="loan-import-confirm" type="button" className="button" onClick={handleConfirmImport}>
                Import {importPreview.loans.length} loan{importPreview.loans.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Deletion Confirmation Modal */}
      <Modal open={deleteTarget !== null} onClose={() => setDeleteTarget(null)}>
        {deleteTarget && (
          <div className="delete-dialog">
            <h2>Delete custody record</h2>
            <p className="modal-intro">
              Are you sure you want to permanently delete this custody record? This action cannot be undone.
            </p>

            <div className="timestamp-dialog-card">
              <dl>
                <dt>Assignee:</dt>
                <dd><strong>{deleteTarget.assignee || 'Unknown'}</strong></dd>
                <dt>Knox ID:</dt>
                <dd><code>{deleteTarget.knoxId || '—'}</code></dd>
                <dt>Laptop:</dt>
                <dd>{deleteTarget.assetCode}</dd>
                <dt>Status:</dt>
                <dd>{deleteTarget.returnDate ? 'Returned' : deleteTarget.pickupDate ? 'Loaned' : 'Scheduled'}</dd>
              </dl>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="button ghost"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button danger-btn"
                style={{ background: '#be665a', borderColor: '#be665a', color: 'white' }}
                onClick={handleConfirmDelete}
              >
                Delete permanently
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Create loan modal */}
      <Modal open={showCreate} size="wide" onClose={() => setShowCreate(false)}>
        <LoanForm
          defaultAssigneeType="Business traveler"
          onClose={() => setShowCreate(false)}
          onSuccess={(loan) => {
            setCategory(loan.pickupDate ? 'loaned' : 'scheduled');
          }}
        />
      </Modal>

      {/* Edit loan modal (fallback / full edit from expanded row) */}
      <Modal open={editLoanId !== null} size="loan-edit" onClose={() => setEditLoanId(null)}>
        {editLoanId && (
          <EditLoanForm loanId={editLoanId} onClose={() => setEditLoanId(null)} />
        )}
      </Modal>
    </>
  );
}

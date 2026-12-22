import ResizableTable from "../components/ResizableTable";
import { useAuth } from '../hooks/useAuth';
import { useState, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import { STATUSES, XLSX_MIME } from '../lib/constants';
import { todayIso, statusClass } from '../lib/utils';
import { DEFAULT_ASSET_HEADERS, parseAssetRows, assetsToRows } from '../lib/assetExcel';
import { parseDelimitedText } from '../lib/txtImport';
import { loadAssetExportHeaders, saveAssetExportHeaders } from '../lib/db';
import useAssetSelection from '../hooks/useAssetSelection';
import { RowCountSelect, SelectionCount } from '../components/Pagination';
import AssetRegisterTable from '../components/AssetRegisterTable';
import { assetCategoryOptions, assetCategoryKey } from '../lib/assetCategoryOptions';
import AssetLocationList from '../components/AssetLocationList';
import FilterSelect from '../components/FilterSelect';
import SearchBar from '../components/SearchBar';
import Modal from '../components/Modal';
import AssetForm from '../components/AssetForm';
import BatchEditForm from '../components/BatchEditForm';
import ChangeOwnerModal from '../components/ChangeOwnerModal';
import { isMesEquipment, MES_ASSET_HEADERS } from '../lib/equipmentSchema';
import { sortDirectoryOptions } from '../lib/directoryOptions';

const SEARCH_FIELDS = ['All fields', 'Asset number', 'Category', 'Holder', 'Location', 'Department', 'Serial number'];

export default function AssetsPage({ mes = false }) {
  const { db, deleteAssets, importAssets, verifyAndSyncAssets } = useDb();
  const toast = useToast();
  const { user } = useAuth();
  const canDeleteAssets = user?.role === 'ADMIN';
  const fileRef = useRef(null);
  const [searchParams] = useSearchParams();
  const [pageSize, setPageSize] = useState(15);
  const [view, setView] = useState('assets');
  const [filterCategory, setFilterCategory] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchField, setSearchField] = useState('All fields');
  const [filterStatus, setFilterStatus] = useState(() => searchParams.get('status') || 'All statuses');

  useEffect(() => {
    const s = searchParams.get('status');
    if (s) {
      setFilterStatus(s);
    }
    const location = searchParams.get('location');
    if (location) {
      setSearchField('Location');
      setSearchTerm(location);
    }
  }, [searchParams]);

  // Passive verification and synchronization with loan records
  useEffect(() => {
    verifyAndSyncAssets();
  }, [verifyAndSyncAssets]);
  const [editAssetId, setEditAssetId] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const { selectedIds, setSelectedIds, handleToggleSelect, handleToggleSelectAll, handleRangeSelect } = useAssetSelection();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingAssets, setDeletingAssets] = useState(false);
  const [showBatchEdit, setShowBatchEdit] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [ownerTargetAsset, setOwnerTargetAsset] = useState(null);

  const registerAssets = useMemo(() => db.assets.filter((asset) => isMesEquipment(asset) === mes), [db.assets, mes]);

  const categoryOptions = useMemo(() => assetCategoryOptions(db.categories, registerAssets, { mes }), [db.categories, registerAssets, mes]);
  const statusOptions = sortDirectoryOptions([...new Set([...STATUSES, ...(db.statuses || []).map((item) => item.name), ...registerAssets.map((asset) => asset.status)].filter(Boolean))]);
  const selectCategory = (category) => {
    if (category === filterCategory) return;
    setFilterCategory(category);
    setSelectedIds(new Set());
  };
  useEffect(() => {
    if (filterCategory !== null && !categoryOptions.some((category) => category.key === filterCategory)) {
      setFilterCategory(null);
      setSelectedIds(new Set());
    }
  }, [filterCategory, categoryOptions, setSelectedIds]);

  const filtered = useMemo(() => {
    return registerAssets.filter((asset) => {
      const searchable = {
        'All fields': `${asset.code} ${asset.category} ${asset.location} ${asset.department || ''} ${asset.owner} ${asset.serial}`,
        'Asset number': asset.code,
        Category: asset.category,
        Holder: asset.owner,
        Location: asset.location,
        Department: asset.department,
        'Serial number': asset.serial,
      }[searchField] || '';
      return (
        searchable.toLowerCase().includes(searchTerm.toLowerCase()) &&
        (filterStatus === 'All statuses' || asset.status === filterStatus) &&
        (filterCategory === null || assetCategoryKey(asset.category) === filterCategory)
      );
    });
  }, [registerAssets, searchTerm, searchField, filterStatus, filterCategory]);

  /* ── Bulk delete handlers ────────────────────── */

  const selectedAssets = useMemo(() => {
    return db.assets.filter((a) => selectedIds.has(a.id));
  }, [db.assets, selectedIds]);

  const handleConfirmBulkDelete = async () => {
    if (!canDeleteAssets || deletingAssets) return;
    setDeletingAssets(true);
    try {
      const ids = [...selectedIds];
      await deleteAssets(ids);
      toast(ids.length + (ids.length === 1 ? ' asset deleted.' : ' assets deleted.'));
      setSelectedIds(new Set());
      setShowDeleteConfirm(false);
    } catch (error) { toast(error.message || 'Could not delete assets.'); }
    finally { setDeletingAssets(false); }
  };

  /* ── Excel import / export ───────────────────── */

  const handleImportFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      let rows;
      if (file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.tsv') || file.name.toLowerCase().endsWith('.csv')) {
        const text = await file.text();
        rows = parseDelimitedText(text);
      } else {
        const { readXlsx } = await import('../lib/xlsx');
        rows = await readXlsx(file);
      }
      const result = parseAssetRows(rows, db.assets);
      if (!result.added.length && !result.duplicates.length) {
        throw new Error('The file contains no valid asset rows');
      }
      const imported = [...result.added, ...result.duplicates];
      if (imported.some((asset) => isMesEquipment(asset) !== mes)) {
        throw new Error(`This register accepts ${mes ? 'MES equipment only. Use Assets for other equipment.' : 'non-MES equipment only. Use MES for MES records.'}`);
      }
      setImportPreview({ fileName: file.name, ...result });
      setOverwriteDuplicates(false);
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  };

  const [overwriteDuplicates, setOverwriteDuplicates] = useState(false);

  const handleConfirmImport = async () => {
    const freshCount = importPreview.added.length;
    const overwriteCount = overwriteDuplicates ? importPreview.duplicates.length : 0;
    const assetsToImport = overwriteDuplicates
      ? [...importPreview.added, ...importPreview.duplicates]
      : importPreview.added;

    if (!mes && importPreview.importedHeaders && importPreview.importedHeaders.length > 0) {
      saveAssetExportHeaders(importPreview.importedHeaders);
    }

    const syncRes = await importAssets(assetsToImport, overwriteDuplicates);

    if (!syncRes?.success) {
      toast(`Import is saved in this browser but was not synced to the server: ${syncRes?.error || 'Server unavailable'}`);
      return;
    }

    let msg = '';
    if (freshCount > 0 && overwriteCount > 0) {
      msg = `${freshCount} added, ${overwriteCount} updated from Excel.`;
    } else if (freshCount > 0) {
      msg = `${freshCount} asset${freshCount === 1 ? '' : 's'} added from Excel.`;
    } else if (overwriteCount > 0) {
      msg = `${overwriteCount} existing asset${overwriteCount === 1 ? '' : 's'} overwritten from Excel.`;
    } else {
      msg = 'No assets changed.';
    }
    msg += ' (Synced to server)';
    toast(msg);
    setImportPreview(null);
    setOverwriteDuplicates(false);
  };

  const handleExport = async () => {
    if (!filtered.length) {
      toast('No assets to export');
      return;
    }
    const savedHeaders = loadAssetExportHeaders();
    const legacyHeaders = ['Host Name', 'Serial Number', 'Status', 'Issued Knox ID', 'Issued Date'];
    const isLegacyFormat = Array.isArray(savedHeaders)
      && savedHeaders.length === legacyHeaders.length
      && savedHeaders.every((header, index) => String(header).trim().toLowerCase() === legacyHeaders[index].toLowerCase());
    const headers = mes ? MES_ASSET_HEADERS : isLegacyFormat ? DEFAULT_ASSET_HEADERS : (savedHeaders || DEFAULT_ASSET_HEADERS);
    const { makeXlsx, downloadBlob } = await import('../lib/xlsx');
    const workbook = await makeXlsx(assetsToRows(filtered, headers, { appendOptionalColumns: !mes }));
    downloadBlob(new Blob([workbook], { type: XLSX_MIME }), `SPE_${mes ? "MES_" : ""}Equipments_${todayIso()}.xlsx`);
    toast(`${filtered.length} asset${filtered.length === 1 ? '' : 's'} exported.`);
  };

  const locationView = mes && view === 'locations';
  const resetKey = JSON.stringify([searchTerm, searchField, filterStatus, filterCategory, view]);
  const columnFilters = {
    category: {
      value: filterCategory === null ? '' : `category:${filterCategory}`,
      allValue: '',
      onChange: (value) => selectCategory(value ? value.slice('category:'.length) : null),
      options: [
        { value: '', label: 'All categories' },
        ...categoryOptions.map(({ key, name, count }) => ({ value: `category:${key}`, label: `${name} (${count})` })),
      ],
    },
    status: {
      value: filterStatus,
      allValue: 'All statuses',
      onChange: setFilterStatus,
      options: ['All statuses', ...statusOptions].map((status) => ({ value: status, label: status })),
    },
  };
  const searchControls = <SearchBar
    searchTerm={searchTerm}
    onSearchChange={setSearchTerm}
    searchField={searchField}
    onSearchFieldChange={setSearchField}
    searchFieldOptions={SEARCH_FIELDS}
  >
    {locationView && <>
      <FilterSelect label="Category" filter={columnFilters.category} />
      <FilterSelect label="Status" filter={columnFilters.status} />
    </>}
  </SearchBar>;

  return (
    <>
      <div className="view-header asset-register-header">
        <div className="asset-register-summary">
          <p>{filtered.length} of {registerAssets.length} {mes ? "MES equipment records" : "assets"} shown</p>
          <SelectionCount count={selectedIds.size} onClear={() => setSelectedIds(new Set())} />
        </div>
        <div className="view-header-actions">
          {selectedIds.size > 0 && (
            <>
              <button
                className="button secondary"
                onClick={() => setShowBatchEdit(true)}
              >
                ✎ Batch edit ({selectedIds.size})
              </button>
              {canDeleteAssets && <button
                className="button danger"
                onClick={() => setShowDeleteConfirm(true)}
              >
                🗑 Delete ({selectedIds.size})
              </button>}
            </>
          )}
          <button id="asset-import-btn" className="button ghost" onClick={() => fileRef.current?.click()} title={mes ? "Import MES equipment TXT or XLSX" : "Import equipment TXT or XLSX"}>
            ↑ Import<span className="file-format-label"> TXT / Excel</span>
          </button>
          <button id="asset-export-btn" className="button ghost" onClick={handleExport}>
            ↓ Export<span className="file-format-label"> Excel</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={`.txt,.tsv,.csv,.xlsx,${XLSX_MIME}`}
            className="hidden-field"
            onChange={handleImportFile}
          />
          <button className="button" onClick={() => setShowNew(true)}>+ Add asset</button>
          <RowCountSelect value={pageSize} onChange={setPageSize} />
        </div>
      </div>

      {mes && <div className="loan-tabs" aria-label="MES views">
        {[["assets", "Assets"], ["locations", "Location"]].map(([key, label]) => <button type="button" key={key}
          className={`loan-tab${view === key ? " active" : ""}`} aria-pressed={view === key}
          onClick={() => { setView(key); setSelectedIds(new Set()); }}>{label}</button>)}
      </div>}

      <section className="panel">
        {locationView ? <>
          {searchControls}
          <AssetLocationList pageSize={pageSize} resetKey={resetKey} assets={filtered} onEditAsset={setEditAssetId}
            onChangeOwner={setOwnerTargetAsset} />
        </> : <AssetRegisterTable
          assets={filtered}
          filters={searchControls}
          columnFilters={columnFilters}
          pageSize={pageSize} resetKey={resetKey}
          onEditAsset={setEditAssetId}
          onChangeOwner={(asset) => setOwnerTargetAsset(asset)}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAll={handleToggleSelectAll}
          onRangeSelect={handleRangeSelect}
        />}
      </section>

      <Modal open={showNew || editAssetId !== null} size="wide" onClose={() => { setShowNew(false); setEditAssetId(null); }}>
        {(showNew || editAssetId !== null) && (
          <AssetForm
            assetId={editAssetId}
            defaultCategory={mes ? "MES PC" : "Laptop"}
            onClose={() => { setShowNew(false); setEditAssetId(null); }}
            onOpenChangeOwner={(asset) => setOwnerTargetAsset(asset)}
          />
        )}
      </Modal>

      {/* Change Owner Modal */}
      <Modal open={ownerTargetAsset !== null} onClose={() => setOwnerTargetAsset(null)}>
        {ownerTargetAsset && (
          <ChangeOwnerModal
            asset={ownerTargetAsset}
            onClose={() => setOwnerTargetAsset(null)}
            onDone={() => setOwnerTargetAsset(null)}
          />
        )}
      </Modal>

      {/* Batch Edit Modal */}
      <Modal open={showBatchEdit} onClose={() => setShowBatchEdit(false)}>
        <BatchEditForm
          selectedAssets={selectedAssets}
          onClose={() => setShowBatchEdit(false)}
          onDone={() => setSelectedIds(new Set())}
        />
      </Modal>

      {/* Bulk Deletion Confirmation Modal */}
      <Modal open={canDeleteAssets && showDeleteConfirm} size="sm" onClose={() => setShowDeleteConfirm(false)}>
        <div className="delete-dialog">
          <h2>Delete {selectedAssets.length} asset{selectedAssets.length > 1 ? 's' : ''}</h2>
          <p className="modal-intro">
            Are you sure you want to permanently delete the selected asset{selectedAssets.length > 1 ? 's' : ''}? This action cannot be undone.
          </p>

          <div className="timestamp-dialog-card">
            <ul className="bulk-delete-list">
              {selectedAssets.map((a) => (
                <li key={a.id}>
                  <strong>{a.code}</strong>
                  <span className="bulk-delete-meta"> — {a.category}, {a.status}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="button ghost"
              onClick={() => setShowDeleteConfirm(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button danger-btn"
              style={{ background: '#be665a', borderColor: '#be665a', color: 'white' }}
              onClick={handleConfirmBulkDelete} disabled={deletingAssets}
            >
              {deletingAssets ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Excel Import Preview Modal */}
      <Modal open={importPreview !== null} size="wide" onClose={() => { setImportPreview(null); setOverwriteDuplicates(false); }}>
        {importPreview && (
          <div className="import-preview">
            <h2>Import assets from Excel</h2>
            <p className="modal-intro">
              <code>{importPreview.fileName}</code> — review the assets found in the workbook before applying.
            </p>

            <div className="import-stats">
              <div className="import-stat ok">
                <strong>{importPreview.added.length}</strong>
                <span>new to add</span>
              </div>
              <div className={`import-stat ${importPreview.duplicates.length > 0 ? (overwriteDuplicates ? 'alert' : 'warn') : 'muted'}`}>
                <strong>{importPreview.duplicates.length}</strong>
                <span>{overwriteDuplicates ? 'to overwrite' : 'already exist (skip)'}</span>
              </div>
              <div className="import-stat muted">
                <strong>{importPreview.invalid}</strong>
                <span>missing asset number (skipped)</span>
              </div>
            </div>

            {importPreview.duplicates.length > 0 && (
              <div className="import-conflict-box">
                <div className="conflict-header">
                  <strong>⚠️ Existing Assets Detected ({importPreview.duplicates.length})</strong>
                  <p>Some asset numbers in this file already exist in your inventory.</p>
                </div>
                <div className="conflict-options">
                  <label className="conflict-radio-label">
                    <input
                      type="radio"
                      name="conflictAction"
                      checked={!overwriteDuplicates}
                      onChange={() => setOverwriteDuplicates(false)}
                    />
                    <span>
                      <strong>Skip existing</strong> — keep existing asset details intact and only add new records
                    </span>
                  </label>
                  <label className="conflict-radio-label">
                    <input
                      type="radio"
                      name="conflictAction"
                      checked={overwriteDuplicates}
                      onChange={() => setOverwriteDuplicates(true)}
                    />
                    <span>
                      <strong>Overwrite existing</strong> — update matching asset records with the details from Excel
                    </span>
                  </label>
                </div>
                <p className="import-duplicates-codes">
                  Matching codes: {importPreview.duplicates.map((d) => d.code).join(', ')}
                </p>
              </div>
            )}

            {/* Table of new assets to add */}
            {importPreview.added.length > 0 && (
              <>
                <div className="preview-subheading">
                  <strong>New assets to be created ({importPreview.added.length})</strong>
                </div>
                <div className="table-wrap import-preview-table">
                  <ResizableTable>
                    <thead>
                      <tr><th>Code</th><th>Serial</th><th>Status</th><th>Holder</th><th>Issued</th></tr>
                    </thead>
                    <tbody>
                      {importPreview.added.map((a) => (
                        <tr key={a.id}>
                          <td><strong>{a.code}</strong></td>
                          <td>{a.serial || '—'}</td>
                          <td><span className={`status ${statusClass(a.status)}`}>{a.status}</span></td>
                          <td>{a.owner || '—'}</td>
                          <td>{a.issuedDate || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </ResizableTable>
                </div>
              </>
            )}

            {/* Table of duplicates when overwrite is enabled */}
            {overwriteDuplicates && importPreview.duplicates.length > 0 && (
              <>
                <div className="preview-subheading" style={{ marginTop: '14px' }}>
                  <strong style={{ color: '#be665a' }}>Existing assets to be updated ({importPreview.duplicates.length})</strong>
                </div>
                <div className="table-wrap import-preview-table">
                  <ResizableTable>
                    <thead>
                      <tr><th>Code</th><th>Incoming Serial</th><th>Incoming Status</th><th>Incoming Holder</th><th>Incoming Issued</th></tr>
                    </thead>
                    <tbody>
                      {importPreview.duplicates.map((a) => (
                        <tr key={a.id}>
                          <td><strong>{a.code}</strong></td>
                          <td>{a.serial || '—'}</td>
                          <td><span className={`status ${statusClass(a.status)}`}>{a.status}</span></td>
                          <td>{a.owner || '—'}</td>
                          <td>{a.issuedDate || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </ResizableTable>
                </div>
              </>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="button ghost"
                onClick={() => { setImportPreview(null); setOverwriteDuplicates(false); }}
              >
                Cancel
              </button>
              <button
                id="asset-import-confirm"
                type="button"
                className={`button ${overwriteDuplicates && importPreview.duplicates.length > 0 ? 'secondary' : ''}`}
                disabled={!importPreview.added.length && (!overwriteDuplicates || !importPreview.duplicates.length)}
                onClick={handleConfirmImport}
              >
                {overwriteDuplicates && importPreview.duplicates.length > 0
                  ? (importPreview.added.length > 0
                    ? `Add ${importPreview.added.length} & Overwrite ${importPreview.duplicates.length}`
                    : `Overwrite ${importPreview.duplicates.length} asset${importPreview.duplicates.length === 1 ? '' : 's'}`)
                  : `Add ${importPreview.added.length} new asset${importPreview.added.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

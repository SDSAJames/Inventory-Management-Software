import ResizableTable from "../components/ResizableTable";
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';

const savedAt = (value) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString();
};

const sizeUnits = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function formatBackupSize(bytes) {
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < sizeUnits.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${sizeFormat.format(size)} ${sizeUnits[unit]}`;
}

function BackupFolderPicker({ initialDirectory, onClose, onSelect }) {
  const [requestedFolder, setRequestedFolder] = useState(initialDirectory);
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.exchange.getDailyBackupFolders(requestedFolder).then((result) => {
      if (!active) return;
      if (!Array.isArray(result.folders)) throw new Error('Could not load server folders.');
      setListing(result);
    }).catch((failure) => {
      if (active) setError(failure.message || 'Could not load server folders.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [requestedFolder]);

  return <Modal open onClose={onClose}>
    <h2>Browse server folders</h2>
    <div className="backup-folder-navigation" aria-label="Folder navigation" role="group">
      <button type="button" className="button ghost" onClick={() => setRequestedFolder(null)}
        disabled={loading || requestedFolder === null}>Root folders</button>
      <button type="button" className="button ghost" onClick={() => setRequestedFolder(listing.parent)}
        disabled={loading || !listing?.parent}>Up</button>
      {error && requestedFolder !== '' && <button type="button" className="button ghost"
        onClick={() => setRequestedFolder('')}>Saved folder</button>}
      {listing?.directory && <code className="backup-folder-path">{listing.directory}</code>}
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    <div aria-busy={loading}>
      {loading ? <p className="view-subtitle" role="status">Loading folders…</p> : listing?.folders.length ? (
        <ul className="backup-folder-list" aria-label="Folders">
          {listing.folders.map(({ name, path }) => <li key={path}>
            <button type="button" className="button ghost" onClick={() => setRequestedFolder(path)}>{name}</button>
          </li>)}
        </ul>
      ) : listing && <p className="view-subtitle">No folders here.</p>}
    </div>
    <div className="form-actions">
      <button type="button" className="button ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="button" disabled={loading || !listing?.directory}
        onClick={() => onSelect(listing.directory)}>Use this folder</button>
    </div>
  </Modal>;
}

function DailyBackups({ refresh }) {
  const toast = useToast();
  const [backups, setBackups] = useState([]);
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [localRefresh, setLocalRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [listError, setListError] = useState('');
  const [lastError, setLastError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const pages = usePagination(backups.length, 10, `${refresh}:${settings?.directory || ''}`);
  const form = draft || settings;
  const directory = form?.directory.trim() || '';
  const settingsChanged = Boolean(settings && (form.enabled !== settings.enabled || directory !== settings.directory));
  const controlsDisabled = !settings || loading || saving;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    api.exchange.getDailyBackups().then((result) => {
      if (!active) return;
      if (!Array.isArray(result.backups)) throw new Error('Could not load daily backups.');
      setSettings(result.settings || null);
      setBackups(result.backups);
      setListError(result.listError || '');
      setLastError(result.lastError || '');
    }).catch((failure) => {
      if (active) setLoadError(failure.message || 'Could not load daily backups.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh, localRefresh]);

  const updateDraft = (changes) => {
    setDraft((previous) => ({ ...(previous || settings), ...changes }));
    setSaveError('');
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    if (controlsDisabled || !settingsChanged || !directory) return;
    setSaving(true);
    setSaveError('');
    try {
      const result = await api.exchange.updateDailyBackupSettings({ enabled: form.enabled, directory });
      if (!result.settings) throw new Error('Could not save daily backup settings.');
      setSettings(result.settings);
      setDraft(null);
      setLocalRefresh((value) => value + 1);
      toast('Daily backup settings saved');
    } catch (failure) {
      setSaveError(failure.message || 'Could not save daily backup settings.');
    } finally {
      setSaving(false);
    }
  };

  const deleteFile = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.exchange.deleteDailyBackupFile(deleteTarget);
      setBackups((files) => files.filter((file) => file.path !== deleteTarget.path));
      setDeleteTarget(null);
      setLocalRefresh((value) => value + 1);
      toast('Backup file deleted');
    } catch (failure) {
      setDeleteError(failure.message || 'Could not delete backup file.');
      if (failure.status === 404 || failure.status === 409) setLocalRefresh((value) => value + 1);
    } finally {
      setDeleting(false);
    }
  };

  return <section className="panel admin-panel">
    <div className="panel-heading daily-backup-heading">
      <h3>Daily database backups</h3>
      <button type="button" className="button ghost" disabled={!editing && (loading || !backups.length)}
        onClick={() => setEditing((value) => !value)}>{editing ? 'Done' : 'Edit'}</button>
    </div>
    <form className="admin-toolbar daily-backup-toolbar" onSubmit={saveSettings}>
      <div className="field">
        <label htmlFor="daily-backup-folder">Backup folder on server</label>
        <div className="daily-backup-folder-field">
          <input id="daily-backup-folder" type="text" value={form?.directory || ''} placeholder="Absolute folder path"
            onChange={(event) => updateDraft({ directory: event.target.value })} required spellCheck={false} disabled={controlsDisabled} />
          <button type="button" className="button ghost" aria-haspopup="dialog" disabled={controlsDisabled}
            onClick={() => setBrowsing(true)}>Browse</button>
        </div>
      </div>
      <button type="button" role="switch" aria-checked={Boolean(form?.enabled)} disabled={controlsDisabled}
        className={`pickup-readiness-toggle daily-backup-toggle${form?.enabled ? ' is-ready' : ''}`}
        onClick={() => updateDraft({ enabled: !form.enabled })}>
        <span className="pickup-readiness-track" aria-hidden="true"><span /></span>
        Daily backup
      </button>
      <button type="submit" className="button" disabled={controlsDisabled || !settingsChanged || !directory}>
        {saving ? 'Saving…' : 'Save settings'}
      </button>
    </form>
    {saveError && <p className="admin-error" role="alert">{saveError}</p>}
    {(loadError || listError || lastError) && <p className="admin-error" role="alert">{loadError || listError || lastError}</p>}
    <div className="admin-table-wrap backup-history-wrap" aria-busy={loading} tabIndex={0} role="region" aria-label="Daily backups">
      <ResizableTable className="admin-table backup-history-table daily-backup-table" aria-label="Daily database backup files">
        <thead><tr><th scope="col">Saved</th><th scope="col">Server file path</th><th scope="col" className="daily-backup-size">Size</th>
          {editing && <th scope="col" className="daily-backup-file-action">Action</th>}</tr></thead>
        <tbody>
          {backups.slice(pages.start, pages.end).map((backup) => <tr key={backup.path}>
            <td><time dateTime={backup.createdAt}>{savedAt(backup.createdAt)}</time></td>
            <td><code>{backup.path}</code></td>
            <td className="daily-backup-size"><span title={`${backup.sizeBytes.toLocaleString()} bytes`}>{formatBackupSize(backup.sizeBytes)}</span></td>
            {editing && <td className="daily-backup-file-action">
              <button type="button" className="button danger" disabled={loading || saving}
                aria-label={`Delete backup for ${backup.day}`}
                onClick={() => { setDeleteError(''); setDeleteTarget(backup); }}>Delete</button>
            </td>}
          </tr>)}
          {!backups.length && <tr><td colSpan={editing ? 4 : 3}>{loading ? 'Loading daily backups…' : loadError || listError ? 'Use Refresh history to try again.' : 'No daily backup files found.'}</td></tr>}
        </tbody>
      </ResizableTable>
    </div>
    {!loading && pages.pages > 1 && <Pagination {...pages} label="Daily backup pages" />}
    {browsing && <BackupFolderPicker initialDirectory={directory === settings?.directory ? '' : directory}
      onClose={() => setBrowsing(false)}
      onSelect={(selectedDirectory) => { updateDraft({ directory: selectedDirectory }); setBrowsing(false); }} />}
    <Modal open={Boolean(deleteTarget)} onClose={() => { if (!deleting) setDeleteTarget(null); }}>
      {deleteTarget && <>
        <h2>Delete backup file?</h2>
        {deleteError && <p className="admin-error" role="alert">{deleteError}</p>}
        <p><code className="backup-folder-path">{deleteTarget.path}</code></p>
        <p>This permanently deletes the backup file from the server.</p>
        <div className="form-actions">
          <button type="button" className="button ghost" disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button type="button" className="button danger" disabled={deleting} onClick={deleteFile}>
            {deleting ? 'Deleting…' : 'Delete backup file'}
          </button>
        </div>
      </>}
    </Modal>
  </section>;
}

export default function BackupsPage() {
  const { user } = useAuth();
  const { setDb } = useDb();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const historyPages = usePagination(history.length, 10, refresh);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setLoading(true);
    setHistoryError('');
    api.exchange.getBackupStatus().then((result) => {
      if (active) setHistory(result.history || (result.latestBackup ? [result.latestBackup] : []));
    }).catch((failure) => { if (active) setHistoryError(failure.message || 'Could not load restore point history.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAdmin, refresh]);

  const createBackup = async (event) => {
    event.preventDefault();
    if (busy || loading) return;
    setBusy(true);
    setError('');
    try {
      await api.exchange.createBackup(description);
      setDescription('');
      setRefresh((value) => value + 1);
      toast('Restore point created');
    } catch (failure) { setError(failure.message || 'Could not create restore point.'); }
    finally { setBusy(false); }
  };

  const restore = async () => {
    if (!restoreTarget || busy) return;
    setBusy(true);
    setError('');
    let restored = false;
    try {
      await api.exchange.revertData(restoreTarget.id);
      restored = true;
      const [snapshot, categories, statuses] = await Promise.all([
        api.exchange.exportData(), api.directory.getCategories(), api.directory.getStatuses(),
      ]);
      if (!snapshot?.success || !snapshot.db) throw new Error('Could not reload the restored records.');
      setDb((previous) => ({ ...previous, ...snapshot.db, categories: categories.categories || [], statuses: statuses.statuses || [] }));
      toast('Database restored successfully');
    } catch (failure) {
      setError(restored ? 'The database was restored, but the page could not reload the records. Refresh the application before continuing.' : failure.message || 'Could not restore database.');
    } finally {
      if (restored) { setRestoreTarget(null); setRefresh((value) => value + 1); }
      setBusy(false);
    }
  };

  const deleteBackup = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.exchange.deleteBackup(deleteTarget.id);
      setHistory((previous) => previous.filter((snapshot) => snapshot.id !== deleteTarget.id));
      toast('Restore point deleted');
      setDeleteTarget(null);
    } catch (failure) { setError(failure.message || 'Could not delete restore point.'); }
    finally { setBusy(false); }
  };

  if (!isAdmin) return <p className="admin-error" role="alert">Admin access is required.</p>;
  return <div className="admin-page">
    <div className="view-header">
      <p className="view-subtitle">Create restore points and recover inventory records. Automatic restore points are saved before imports and restores.</p>
      <button type="button" className="button ghost" disabled={busy || loading} onClick={() => setRefresh((value) => value + 1)}>Refresh history</button>
    </div>
    {(historyError || (error && !restoreTarget && !deleteTarget)) && <p className="admin-error" role="alert">{error || historyError}</p>}
    <DailyBackups refresh={refresh} />
    <section className="panel admin-panel">
      <form className="admin-toolbar" onSubmit={createBackup}>
        <div className="field"><label htmlFor="backup-note">Restore point note (optional)</label>
          <input id="backup-note" value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} placeholder="Before inventory changes" disabled={busy} /></div>
        <button type="submit" className="button" disabled={busy || loading}>{busy && !restoreTarget ? 'Creating…' : 'Create restore point'}</button>
      </form>
    </section>
    <section className="panel admin-panel">
      <div className="panel-heading"><div><h3>Database history</h3><p className="view-subtitle">{loading ? 'Loading restore points…' : `${history.length} recent restore point${history.length === 1 ? '' : 's'}`} · Newest first · Up to 50</p></div></div>
      <div className="admin-table-wrap backup-history-wrap" aria-busy={loading} tabIndex={0} role="region" aria-label="Database history">
        <ResizableTable className="admin-table backup-history-table"><thead><tr><th scope="col">Saved</th><th scope="col">Restore point</th><th scope="col">Action</th></tr></thead>
          <tbody>{history.slice(historyPages.start, historyPages.end).map((snapshot) => <tr key={snapshot.id}>
            <td><time dateTime={snapshot.created_at}>{savedAt(snapshot.created_at)}</time></td>
            <td>{snapshot.description || 'Database restore point'}</td>
            <td><div className="backup-history-actions">
              <button type="button" className="button ghost" disabled={busy || loading} onClick={() => { setError(''); setRestoreTarget(snapshot); }}>Restore</button>
              <button type="button" className="button danger" disabled={busy || loading} onClick={() => { setError(''); setDeleteTarget(snapshot); }}>Delete</button>
            </div></td>
          </tr>)}
          {!history.length && <tr><td colSpan={3}>{loading ? 'Loading history…' : historyError ? 'History could not be loaded. Use Refresh history to try again.' : 'No restore points yet. Create one above or import inventory to save one automatically.'}</td></tr>}</tbody>
        </ResizableTable>
      </div>
      {!loading && historyPages.pages > 1 && <Pagination {...historyPages} label="Restore point pages" />}
    </section>
    <Modal open={Boolean(restoreTarget)} onClose={() => { if (!busy) setRestoreTarget(null); }}>
      {restoreTarget && <div>
        <h2>Restore database?</h2>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <p><strong>{restoreTarget.description || 'Database restore point'}</strong></p>
        <p>Saved {savedAt(restoreTarget.created_at)}</p>
        <p>Inventory records will be replaced with this restore point. The current database is saved as another restore point first. User accounts are kept.</p>
        <div className="form-actions"><button type="button" className="button ghost" disabled={busy} onClick={() => setRestoreTarget(null)}>Cancel</button>
          <button type="button" className="button danger" disabled={busy} onClick={restore}>{busy ? 'Restoring…' : 'Restore database'}</button></div>
      </div>}
    </Modal>
    <Modal open={Boolean(deleteTarget)} onClose={() => { if (!busy) setDeleteTarget(null); }}>
      {deleteTarget && <div>
        <h2>Delete restore point?</h2>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <p><strong>{deleteTarget.description || 'Database restore point'}</strong></p>
        <p>Saved {savedAt(deleteTarget.created_at)}</p>
        <p>This permanently deletes the selected restore point. It does not change the current inventory.</p>
        <div className="form-actions"><button type="button" className="button ghost" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button type="button" className="button danger" disabled={busy} onClick={deleteBackup}>{busy ? 'Deleting…' : 'Delete restore point'}</button></div>
      </div>}
    </Modal>
  </div>;
}

import DateInput from './DateInput';
import EquipmentQuantityInput from './EquipmentQuantityInput';
import AssigneeFields from './AssigneeFields';
import { useState } from 'react';
import { api } from '../lib/api';
import { useDb } from '../hooks/useDb';
import { TRANSFER_ITEMS, transferableEquipment } from '../../shared/loanTransfer.js';
import { isLoanReturned, tracksEndDate } from '../../shared/loanRules.js';
import { todayIso, nowLocalIso } from '../lib/utils';
import DirectorySelect from './DirectorySelect';
import TransferDateTimeInput from './TransferDateTimeInput';
export default function LoanTransferForm({ loan, onClose }) {
  const { db, setDb } = useDb();
  const equipment = transferableEquipment(loan.equipment, loan.assetCode, loan.others);
  const items = TRANSFER_ITEMS.filter((key) => equipment[key] && String(equipment[key]) !== '0');
  const [selection, setSelection] = useState({});
  const [knoxId, setKnoxId] = useState('');
  const [assignee, setAssignee] = useState('');
  const [assigneeType, setAssigneeType] = useState('Business traveler');
  const [location, setLocation] = useState(loan.location || '');
  const [scheduleId, setScheduleId] = useState('');
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState('');
  const [transferDate, setTransferDate] = useState(nowLocalIso);
  const schedules = db.loans.filter((record) => {
    if (record.pickupDate || isLoanReturned(record) || record.id === loan.id) return false;
    const recordKnox = String(record.knoxId || '').trim().toLowerCase();
    const sourceKnox = String(loan.knoxId || '').trim().toLowerCase();
    const sameKnox = recordKnox && sourceKnox && recordKnox === sourceKnox;
    const sameNameWithoutTwoKnoxIds = (!recordKnox || !sourceKnox) && String(record.assignee || '').trim().toLowerCase() === String(loan.assignee || '').trim().toLowerCase();
    return !sameKnox && !sameNameWithoutTwoKnoxIds;
  });
  const scheduleQuery = scheduleSearch.trim().toLowerCase();
  const matchingSchedules = schedules.filter((record) => [record.knoxId, record.assignee].some((value) => String(value || '').toLowerCase().includes(scheduleQuery)));
  const selectedSchedule = schedules.find((record) => record.id === scheduleId);
  const selectedOutsideSearch = selectedSchedule && !matchingSchedules.some((record) => record.id === scheduleId);
  const scheduleLabel = (record) => `${record.knoxId} — ${record.assignee || 'Unnamed recipient'} — ${record.assigneeType || 'Business traveler'} — ${record.startDate?.slice(0, 10) || 'No scheduled date'}`;
  const selectSchedule = (id) => {
    setScheduleId(id);
    const record = schedules.find((item) => item.id === id);
    setKnoxId(record?.knoxId || ''); setAssignee(record?.assignee || '');
    setAssigneeType(record?.assigneeType || 'Business traveler');
    setLocation(record?.location || loan.location || '');
    setStartDate(record?.startDate?.slice(0, 10) || todayIso());
    setEndDate(record?.endDate?.slice(0, 10) || '');
    setError('');
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (!transferDate || Number.isNaN(Date.parse(transferDate))) { setError('Enter transfer date and time as MM/DD/YYYY HH:mm.'); return; }
    setBusy(true);
    try {
      await api.loans.transfer(loan.id, { knoxId, assignee, assigneeType, location, selection, scheduleId: scheduleId || undefined, startDate, endDate, transferDate: new Date(transferDate).toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      const result = await api.exchange.exportData();
      setDb((previous) => ({ ...previous, ...result.db })); onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <form className="equipment-transfer-form" onSubmit={submit}><h2>Transfer equipment</h2>
    <p className="modal-intro">Choose the recipient and the equipment to transfer.</p>
    <div className="form-grid transfer-schedule-fields">
      <div className="field">
        <label htmlFor="equipment-transfer-date">Transfer date &amp; time *</label>
        <TransferDateTimeInput id="equipment-transfer-date" required value={transferDate} onChange={setTransferDate} />
      </div>
      <div className="field">
        <label htmlFor="transfer-schedule-search">Search pickup schedules by Knox ID or name</label>
        <input id="transfer-schedule-search" type="search" value={scheduleSearch} onChange={(e) => setScheduleSearch(e.target.value)} placeholder="Enter all or part of a Knox ID or name" autoComplete="off" spellCheck={false} aria-controls="transfer-schedule" />
        <span className="field-hint" role="status">{matchingSchedules.length ? `${matchingSchedules.length} matching schedule${matchingSchedules.length === 1 ? '' : 's'}` : 'No matching pickup schedules.'}{selectedOutsideSearch ? ' Your selected schedule is retained below.' : ''}</span>
      </div>
      <div className="field">
        <label htmlFor="transfer-schedule">Recipient / pickup schedule</label>
        <select id="transfer-schedule" value={scheduleId} onChange={(e) => selectSchedule(e.target.value)}>
          <option value="">New recipient record</option>
          {selectedOutsideSearch && <option value={selectedSchedule.id}>Selected: {scheduleLabel(selectedSchedule)}</option>}
          {matchingSchedules.map((record) => <option key={record.id} value={record.id}>{scheduleLabel(record)}</option>)}
        </select>
      </div>
      {scheduleId && <p className="field-hint field full">This schedule will move to Active with a pickup timestamp and “Pickup by transfer.” Planned equipment is replaced by the items actually transferred.</p>}
    </div>
    <div className="form-grid">
      <fieldset className="form-grid field full" disabled={Boolean(scheduleId)}>
        <AssigneeFields form={{ assigneeType, assignee, knoxId }} includeIp={false} idPrefix="transfer-"
          onChange={(field, value) => ({ assigneeType: setAssigneeType, assignee: setAssignee, knoxId: setKnoxId })[field](value)} />
      </fieldset>
      <DirectorySelect allowCustom id="transfer-location" label="Location" options={db.locations} value={location}
        onChange={(event) => setLocation(event.target.value)} />
      <div className="field">
        <label htmlFor="transfer-start">Start date{tracksEndDate(assigneeType) ? ' *' : ''}</label>
        <DateInput id="transfer-start" type="date" required={tracksEndDate(assigneeType)} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </div>
      {tracksEndDate(assigneeType) && <div className="field">
        <label htmlFor="transfer-end">End date *</label>
        <DateInput id="transfer-end" type="date" required min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </div>}
    </div>
    <button type="button" className="button ghost" onClick={() => setSelection(Object.fromEntries(items.map((key) => [key, String(equipment[key])])))}>Select all</button>
    <button type="button" className="button ghost" onClick={() => setSelection({})}>Clear all</button>
    <div className="equipment-grid">{items.map((key) => <div className="field" key={key}><label><input type="checkbox" checked={Boolean(selection[key])} onChange={(e) => setSelection((previous) => ({ ...previous, [key]: e.target.checked ? String(equipment[key]) : '' }))} /> {key === 'Dongle' ? 'USB Dongle' : key} ({equipment[key]})</label>{selection[key] && !['Laptop', 'Monitor', 'Monitor2'].includes(key) && Number.isFinite(Number(equipment[key])) && <EquipmentQuantityInput aria-label={`${key} quantity to transfer`} min="1" max={Number(equipment[key])} value={selection[key]} onChange={(e) => setSelection((previous) => ({ ...previous, [key]: e.target.value }))} />}</div>)}</div>
    {error && <p role="alert">{error}</p>}<div className="form-actions"><button type="button" className="button ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Transferring…' : 'Transfer selected items'}</button></div></form>;
}

import { useState } from 'react';
import { DEFAULT_LOCATION } from '../../shared/referenceData.js';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import { buildLoanEquipment, equipmentQuantitiesToForm, getLoanEndDate, tracksEndDate, updateLoanFormField } from '../lib/loanEquipment';
import { readableTransferNote } from '../lib/transferNotes';
import { nowLocalIso, todayIso } from '../lib/utils';
import DateInput from './DateInput';
import EquipmentAccessoryList from './EquipmentAccessoryList';
import EquipmentRequestFields from './EquipmentRequestFields';
import LoanDirectoryFields from './LoanDirectoryFields';
import LoanSummary from './LoanSummary';
import Modal from './Modal';
import TimestampField from './TimestampField';

function createPickupForm(loan) {
  const equipment = loan.equipment || {};
  const requestPc = Boolean(equipment.RequestedPC || loan.assetCode);
  return {
    pickupDate: nowLocalIso(),
    assetCode: loan.assetCode || equipment.Laptop || '',
    assigneeType: loan.assigneeType,
    requestPc,
    requestMonitor: Boolean(equipment.RequestedMonitor || equipment.Monitor || equipment.Monitor2),
    startDate: (loan.startDate || loan.loanDate || todayIso()).slice(0, 10),
    endDate: getLoanEndDate(loan).slice(0, 10),
    location: loan.location || DEFAULT_LOCATION,
    department: loan.department || '',
    ...equipmentQuantitiesToForm(equipment, { Adapter: Number(requestPc), Cable: Number(requestPc) }),
    others: loan.others || '',
    note: readableTransferNote(loan.note || loan.purpose || ''),
  };
}

function PickupEditor({ loan, onClose }) {
  const { db, pickupLoan } = useDb();
  const toast = useToast();
  const [form, setForm] = useState(() => createPickupForm(loan));
  const [saving, setSaving] = useState(false);
  const updateField = (field, value) => setForm((previous) => updateLoanFormField(previous, field, value));

  const confirm = async () => {
    if (saving) return;
    const assetCode = form.assetCode.trim();
    if (form.requestPc && !assetCode) return toast('Select the PC being picked up');

    if (form.monitor2 && form.monitor2.trim().toLowerCase() === form.monitor?.trim().toLowerCase()) {
      return toast('Choose two different monitors');
    }
    setSaving(true);
    try {
      await pickupLoan(loan.id, form.pickupDate || nowLocalIso(), {
        assetCode,
        startDate: form.startDate,
        loanDate: form.startDate,
        endDate: form.endDate,
        dueDate: form.endDate,
        location: form.location,
        department: form.department,
        equipment: {
          ...(loan.equipment || {}),
          ...buildLoanEquipment(form, assetCode),
          RequestedPC: form.requestPc,
          RequestedMonitor: form.requestMonitor,
        },
        others: form.others,
        note: form.note,
      });
    } catch (error) {
      toast(error.message || 'Could not record pickup');
      setSaving(false);
      return;
    }

    toast(`Device and accessories picked up for ${loan.assignee || 'assignee'}`);
    onClose();
  };

  return <Modal open size="wide" onClose={() => { if (!saving) onClose(); }}>
  <div className="pickup-dialog">
    <div className="modal-header-section"><h2>Record equipment pickup</h2></div>
    <LoanSummary loan={{ ...loan, assetCode: form.assetCode }} location={form.location} />

    <div className="pickup-modal-sections">
      <div className="pickup-modal-panel">
        <div className="panel-title-row"><h4>Schedule &amp; pickup timing</h4></div>
        <TimestampField id="modal-pickupDate" label="Actual pickup timestamp" value={form.pickupDate}
          onChange={(value) => updateField('pickupDate', value)} required />
        <div className="form-grid pickup-timing-fields">
          <div className="field">
            <label htmlFor="modal-startDate">Planned start date</label>
            <DateInput id="modal-startDate" type="date" value={form.startDate} onChange={(event) => updateField('startDate', event.target.value)} />
          </div>
          {tracksEndDate(loan.assigneeType) && <div className="field">
            <label htmlFor="modal-endDate">Planned due date</label>
            <DateInput id="modal-endDate" type="date" value={form.endDate} onChange={(event) => updateField('endDate', event.target.value)} />
          </div>}
          <LoanDirectoryFields form={form} onChange={updateField} locations={db.locations} departments={db.departments} idPrefix="pickup-" />
        </div>
        <div className="field handover-note">
          <label htmlFor="modal-pickupNote">Pickup notes</label>
          <textarea id="modal-pickupNote" rows={2} value={form.note} onChange={(event) => updateField('note', event.target.value)}
            placeholder="Handover condition or requests" />
        </div>
      </div>
      <div className="pickup-modal-panel">
        <div className="panel-title-row"><h4>Equipment handed over</h4></div>
        <EquipmentRequestFields form={form} onChange={updateField} />
        <EquipmentAccessoryList pcField="assetCode" form={form} onChange={updateField} idPrefix="pickup-accessory-" monitorSearch />
      </div>
    </div>

    <div className="form-actions">
      <button type="button" className="button ghost" onClick={onClose} disabled={saving}>Cancel</button>
      <button type="button" className="button btn-pickup" onClick={confirm} disabled={saving}>{saving ? 'Recording pickup…' : 'Confirm pickup'}</button>
    </div>
  </div>
  </Modal>;
}

export default function LoanPickupModal({ loan, onClose }) {
  return loan ? <PickupEditor key={loan.id} loan={loan} onClose={onClose} /> : null;
}

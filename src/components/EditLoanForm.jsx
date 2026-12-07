import { useState } from 'react';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import { updateLoanFormField, tracksEndDate } from '../lib/loanEquipment';
import { createLoanForm, loanFormErrors, buildLoanFormData, createLoanReturnForm, buildLoanReturnDetails } from '../lib/loanForms';
import LoanDirectoryFields from './LoanDirectoryFields';
import LoanEquipmentSection from './LoanEquipmentSection';
import AssigneeFields from './AssigneeFields';
import EquipmentRequestFields from './EquipmentRequestFields';
import IPAddressFields from './IPAddressFields';
import LoanDateFields from './LoanDateFields';
import LoanNoteFields from './LoanNoteFields';
import TimestampField from './TimestampField';
import ReturnedEquipmentFields from './ReturnedEquipmentFields';
import { canRecordReturn, isLoanReturned } from '../../shared/loanRules.js';
import { nowLocalIso } from '../lib/utils';

export default function EditLoanForm({ loanId, onClose }) {
  const { db, updateLoan } = useDb();
  const loan = db.loans.find((l) => l.id === loanId);
  return loan ? <LoanEditor key={loan.id} loan={loan} db={db} updateLoan={updateLoan} onClose={onClose} /> : null;
}

function LoanEditor({ loan, db, updateLoan, onClose }) {
  const toast = useToast();
  const equipment = loan.equipment || {};

  const [form, setForm] = useState(() => createLoanForm(loan));
  const pickupLocked = Boolean(loan.pickupDate && isLoanReturned(loan)) || Boolean(form.pickedUp && form.returnDate);
  const hasRecordedReturn = loan.status !== 'Transferred' && Boolean(loan.returnDate || loan.returnedDate || loan.status === 'Returned');
  const [returnedChanged, setReturnedChanged] = useState(false);
  const [returnedForm, setReturnedForm] = useState(() => createLoanReturnForm(loan, loan.returnDate || loan.returnedDate || ''));
  const issuedDraft = { ...loan, ...buildLoanFormData(form, { equipment, includeReturn: true }) };

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = updateLoanFormField(prev, field, value);
      return field === 'assigneeType' && value !== 'Employee' ? { ...next, department: '' } : next;
    });
  };

  const togglePickup = (event) => {
    const pickedUp = event.target.checked;
    setForm((previous) => ({
      ...previous,
      pickedUp,
      pickupDate: pickedUp ? previous.pickupDate || nowLocalIso() : '',
    }));
  };

  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const errors = loanFormErrors(form, { confirmPickup: true });
    if (Object.keys(errors).length) return toast(Object.values(errors)[0]);
    if (form.returnDate && (!canRecordReturn(loan) || (!form.pickupDate && !loan.returnDate && !loan.returnedDate))) return toast('Record pickup before returning equipment');
    const changes = buildLoanFormData(form, { equipment, includeReturn: true });
    if (hasRecordedReturn && (form.returnDate || (!loan.returnDate && !loan.returnedDate)) && (loan.returnedEquipment != null || returnedChanged)) {
      const { details } = buildLoanReturnDetails({ ...loan, ...changes }, returnedForm);
      changes.returnedEquipment = details.returnedEquipment;
      changes.returnStatus = details.returnStatus;
    }

    const assetUpdates = {
      code: form.assetCode,
      owner: form.assignee,
      location: form.location,
    };

    setSaving(true);
    try {
      await updateLoan(loan.id, changes, assetUpdates);
      toast('Loan updated');
      onClose();
    } catch (error) { toast(error.message || 'Could not save loan'); }
    finally { setSaving(false); }
  };

  return (
    <>
      <div className="modal-header-section loan-edit-heading">
        <h2>{tracksEndDate(form.assigneeType) ? 'Edit loan' : 'Edit assignment'}</h2>
        <p className="modal-intro">
          Update the assignment or loan details. Pickup and return can be added here after creation.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-grid loan-edit-grid">
          <div className="loan-edit-options">
            <AssigneeFields form={form} onChange={updateField} fieldKeys={['assigneeType']} includeIp={false} />
            <div className="loan-edit-request-group">
              <EquipmentRequestFields form={form} onChange={updateField} labelFirst />
            </div>
            <div className="loan-edit-pickup">
              <label className="pickup-confirmation-control"
                title={pickupLocked ? 'A return or transfer references this pickup' : form.pickedUp ? 'Uncheck to put the record back in Scheduled' : undefined}>
                <span>Picked up</span>
                <input id="edit-pickedUp" type="checkbox" checked={form.pickedUp} onChange={togglePickup} disabled={pickupLocked} />
              </label>
              {form.pickedUp && <TimestampField id="pickupDate" label="Pickup timestamp" value={form.pickupDate} required
                onChange={(pickupDate) => setForm((previous) => ({ ...previous, pickupDate }))} />}
            </div>
          </div>
          <div className="loan-edit-details">
            <AssigneeFields form={form} onChange={updateField} fieldKeys={['assignee', 'knoxId']} includeIp={false} />
            <div className="loan-edit-dates">
              <LoanDateFields form={form} onChange={updateField} />
            </div>
            <LoanDirectoryFields form={form} onChange={updateField} locations={db.locations} departments={db.departments} idPrefix="edit-" />
            <IPAddressFields form={form} onChange={updateField} optional />
          </div>
          {canRecordReturn(loan) && (form.pickedUp || hasRecordedReturn) && <div className="loan-edit-return">
            <TimestampField id="returnDate" label="Return timestamp" hint="(Clear to revert to Loaned)" value={form.returnDate}
              onChange={(value) => updateField('returnDate', value)} onClear={() => updateField('returnDate', '')} />
          </div>}

          <LoanEquipmentSection form={form} onChange={updateField} locations={db.locations} idPrefix="edit-" showRequests={false} />

          {hasRecordedReturn && (form.returnDate || (!loan.returnDate && !loan.returnedDate)) && <section className="field full">
            <h3>Returned quantities</h3>
            <p className="field-hint">Correct the PC, monitor and quantities actually received. Use 0 or leave a device blank for missing items. Issued equipment above stays separate.</p>
            <ReturnedEquipmentFields loan={issuedDraft} form={returnedForm} idPrefix="edit-returned-"
              onChange={(field, value) => { setReturnedChanged(true); setReturnedForm((previous) => ({ ...previous, [field]: value })); }} />
          </section>}

          <LoanNoteFields form={form} onChange={updateField} compact />
        </div>

        <div className="form-actions">
          <button type="button" className="button ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="button" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </>
  );
}

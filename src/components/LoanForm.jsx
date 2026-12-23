import { custodyStatusForBorrower } from '../../shared/loanRules.js';
import { useState, useRef } from 'react';
import { nowLocalIso } from '../lib/utils';
import { useDb } from '../hooks/useDb';
import { useToast } from '../hooks/useToast';
import { updateLoanFormField, tracksEndDate } from '../lib/loanEquipment';
import { createLoanForm, loanFormErrors, buildLoanFormData } from '../lib/loanForms';
import LoanScheduleFields from './LoanScheduleFields';
import { DEFAULT_LOCATION } from '../../shared/referenceData.js';
import { QUANTITY_FIELDS } from '../../shared/equipment.js';

function scheduleId() {
  return `loan-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
}

function updateSchedule(form, field, value) {
  const next = updateLoanFormField(form, field, value);
  if (field === 'pickedUp') next.pickupDate = value ? form.pickupDate || nowLocalIso() : '';
  if (field === 'assigneeType' && value !== 'Employee') next.department = '';
  return next;
}

export default function LoanForm({ onClose, defaultAssigneeType = 'Business traveler', initialStartDate, onSuccess }) {
  const { db, addLoan, addLoans } = useDb();
  const toast = useToast();

  const [form, setForm] = useState(() => {
    const initial = createLoanForm(undefined, defaultAssigneeType);
    return initialStartDate ? { ...initial, startDate: initialStartDate } : initial;
  });
  const [additionalSchedules, setAdditionalSchedules] = useState([]);
  const primaryScheduleId = useRef(null);
  const canAddUsers = form.assigneeType === 'Employee' || ['Business traveler', 'Secondee'].includes(form.assigneeType);

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateField = (field, val) => {
    setForm((previous) => updateSchedule(previous, field, val));
    const errorKey = { ipSubnet: 'ip', ipNumber: 'ip', pickedUp: 'pickupDate' }[field] || field;
    if (errors[errorKey]) {
      setErrors((prev) => ({ ...prev, [errorKey]: null }));
    }
    if (submitError) {
      setSubmitError('');
    }
  };
  const appendSchedule = () => {
    const { assigneeType, location, startDate, endDate, requestPc, requestMonitor, others } = form;
    const quantities = Object.fromEntries(QUANTITY_FIELDS.map(({ key }) => [key, form[key]]));
    const id = scheduleId();
    setAdditionalSchedules((previous) => [...previous, {
      id,
      form: { ...createLoanForm(undefined, assigneeType), location, startDate, endDate, requestPc, requestMonitor, ...quantities, others },
    }]);
    setSubmitError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const validation = { assets: db.assets, validateDevices: true, confirmPickup: true };
    const newErrors = loanFormErrors(form, validation);

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const firstError = Object.values(newErrors)[0];
      setSubmitError(`Please fill in required fields: ${firstError}`);
      toast(firstError);

      if (newErrors.knoxId) document.getElementById('knoxId')?.focus();
      else if (newErrors.assetCode) document.getElementById('assetCode')?.focus();
      else if (newErrors.monitor) document.getElementById('monitorAssetCode')?.focus();
      return;
    }

    for (const [index, schedule] of additionalSchedules.entries()) {
      const [firstError] = Object.values(loanFormErrors(schedule.form, validation));
      if (firstError) {
        setSubmitError(`Additional user ${index + 1}: ${firstError}`);
        return;
      }
    }

    setSubmitError('');
    let loanData = buildLoanFormData(form);
    if (additionalSchedules.length) {
      primaryScheduleId.current ??= scheduleId();
      setSaving(true);
      try {
        const [primary] = await addLoans([
          { ...loanData, id: primaryScheduleId.current },
          ...additionalSchedules.map((schedule) => ({ ...buildLoanFormData(schedule.form), id: schedule.id })),
        ]);
        loanData = primary;
        toast(`Saved ${additionalSchedules.length + 1} records`);
      } catch (error) {
        setSubmitError(error.message || 'Could not save the schedules');
        return;
      } finally {
        setSaving(false);
      }
    } else {
      const { assetCode, assignee, assigneeType, department, knoxId, location, pickupDate } = loanData;
      const assetUpdates = assetCode && pickupDate
        ? { code: assetCode, location: department || location || DEFAULT_LOCATION, owner: assignee, status: custodyStatusForBorrower(assigneeType) }
        : null;
      const newEmployee = assignee && assigneeType === 'Employee'
        ? { name: assignee, department, position: assigneeType, knoxId }
        : null;
      addLoan(loanData, assetUpdates, newEmployee);
      const recordType = tracksEndDate(assigneeType) ? 'Loan' : 'Assignment';
      toast(pickupDate ? `${recordType} recorded with pickup date` : `${recordType} scheduled successfully`);
    }

    onSuccess?.(loanData);
    onClose();
  };

  return (
    <div className="loan-entry">
      <div className="modal-header-section">
        <h2>Record assignment or loan</h2>
        <p className="modal-intro">
          Assign equipment to an employee or loan it to a business traveler, secondee, contractor, or VIP. Knox ID is optional for VIPs. Leave Picked up unchecked to schedule equipment without changing inventory.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {submitError && (
          <div className="modal-warning-banner" role="alert">
            <span className="warning-icon">⚠️</span>
            <span>{submitError}</span>
          </div>
        )}

        <fieldset className="form-grid primary-schedule-section" disabled={saving}>
          <LoanScheduleFields form={form} onChange={updateField} errors={errors} locations={db.locations} departments={db.departments} />

          {(canAddUsers || additionalSchedules.length > 0) && <div className="field full">
            {additionalSchedules.map((schedule, index) => <section className="additional-schedule-form" key={schedule.id}>
              <div className="additional-schedule-heading">
                <h3>Additional {schedule.form.assigneeType.toLowerCase()} {index + 1}</h3>
                <button type="button" className="button ghost" onClick={() => {
                  setAdditionalSchedules((previous) => previous.filter((entry) => entry.id !== schedule.id));
                  setSubmitError('');
                }}>Remove user</button>
              </div>
              <div className="form-grid">
                <LoanScheduleFields idPrefix={`${schedule.id}-`} form={schedule.form} locations={db.locations} departments={db.departments}
                  onChange={(field, value) => {
                    setAdditionalSchedules((previous) => previous.map((entry) => entry.id === schedule.id ? { ...entry, form: updateSchedule(entry.form, field, value) } : entry));
                    setSubmitError('');
                  }} />
              </div>
            </section>)}
            {canAddUsers && <button type="button" className="button ghost add-schedule-user" onClick={appendSchedule}>+ Add user</button>}
          </div>}
        </fieldset>

        <div className="form-actions">
          <button type="button" className="button ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={saving}>
            {saving ? 'Saving…' : additionalSchedules.length ? 'Save schedules' : form.pickupDate ? 'Record pickup' : 'Schedule pickup'}
          </button>
        </div>
      </form>
    </div>
  );
}

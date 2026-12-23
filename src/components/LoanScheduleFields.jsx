import AssigneeFields from './AssigneeFields';
import LoanDateFields from './LoanDateFields';
import TimestampField from './TimestampField';
import LoanDirectoryFields from './LoanDirectoryFields';
import LoanEquipmentSection from './LoanEquipmentSection';
import LoanNoteFields from './LoanNoteFields';

export default function LoanScheduleFields({ form, onChange, locations, departments, errors = {}, idPrefix = '' }) {
  const pickupId = `${idPrefix}pickedUp`;
  const pickupDateId = `${idPrefix}pickupDate`;
  return <>
    <AssigneeFields idPrefix={idPrefix} form={form} onChange={onChange} errors={errors} />
    <LoanDateFields idPrefix={idPrefix} form={form} onChange={onChange} errors={errors} />
    <div className="field">
      <label htmlFor={pickupId}>Pickup confirmation</label>
      <label className="pickup-confirmation-control">
        <input id={pickupId} type="checkbox" checked={form.pickedUp} onChange={(event) => onChange('pickedUp', event.target.checked)} /> Picked up
      </label>
    </div>
    {form.pickedUp && <div className="field full">
      <TimestampField id={pickupDateId} label="Pickup timestamp" value={form.pickupDate} onChange={(value) => onChange('pickupDate', value)} required />
      {errors.pickupDate && <span className="field-error-msg">{errors.pickupDate}</span>}
    </div>}
    <LoanDirectoryFields idPrefix={idPrefix} form={form} onChange={onChange} locations={locations} departments={departments} />
    <LoanEquipmentSection idPrefix={idPrefix} form={form} onChange={onChange} locations={locations} errors={errors} />
    <LoanNoteFields idPrefix={idPrefix} form={form} onChange={onChange} compact />
  </>;
}

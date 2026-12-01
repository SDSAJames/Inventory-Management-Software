import AssigneeFields from './AssigneeFields';
import LoanDateFields from './LoanDateFields';
import DateInput from './DateInput';
import LoanDirectoryFields from './LoanDirectoryFields';
import LoanEquipmentSection from './LoanEquipmentSection';
import LoanNoteFields from './LoanNoteFields';

export default function AdditionalTravelerForm({ index, form, onChange, onRemove, locations, departments }) {
  const prefix = `additional-traveler-${index}-`;
  const set = (field) => (event) => onChange(field, event.target.value);
  return <section className="additional-traveler-form">
    <div className="additional-traveler-heading"><h3>Additional business traveler {index + 1}</h3><button type="button" className="button ghost" onClick={onRemove}>Remove user</button></div>
    <div className="form-grid">
      <AssigneeFields idPrefix={prefix} form={form} onChange={onChange} />
      <LoanDateFields idPrefix={prefix} form={form} onChange={onChange} />
      <div className="field"><label htmlFor={`${prefix}pickedUp`}>Pickup confirmation</label><label className="pickup-confirmation-control"><input id={`${prefix}pickedUp`} type="checkbox" checked={form.pickedUp} onChange={(event) => onChange('pickedUp', event.target.checked)} /> Picked up</label></div>
      {form.pickedUp && <div className="field"><label htmlFor={`${prefix}pickupDate`}>Pickup date</label><DateInput id={`${prefix}pickupDate`} type="date" value={form.pickupDate} onChange={set('pickupDate')} /></div>}
      <LoanDirectoryFields idPrefix={prefix} form={form} onChange={onChange} locations={locations} departments={departments} />
      <LoanEquipmentSection idPrefix={prefix} form={form} onChange={onChange} locations={locations} />
      <LoanNoteFields idPrefix={prefix} form={form} onChange={onChange} compact />
    </div>
  </section>;
}

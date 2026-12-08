import ScheduleDueDateInput from './ScheduleDueDateInput';
import DateInput from './DateInput';
import { tracksEndDate } from '../lib/loanEquipment';

export default function LoanDateFields({ form, onChange, errors = {}, idPrefix = '' }) {
  const startField = (
    <div className="field"><label htmlFor={`${idPrefix}startDate`}>Start / Scheduled date</label>
      <DateInput id={`${idPrefix}startDate`} type="date" value={form.startDate} onChange={(event) => onChange('startDate', event.target.value)} />
    </div>
  );
  if (!tracksEndDate(form.assigneeType)) return startField;

  const DueDateInput = form.pickupDate ? DateInput : ScheduleDueDateInput;
  return <div className="loan-schedule-dates">
    {startField}
    <div className="field"><label htmlFor={`${idPrefix}endDate`}>Due date</label>
      <DueDateInput id={`${idPrefix}endDate`} value={form.endDate}
        className={errors.endDate ? 'invalid-input' : ''} onChange={(event) => onChange('endDate', event.target.value)} />
      {errors.endDate && <span className="field-error-msg">{errors.endDate}</span>}
    </div>
  </div>;
}

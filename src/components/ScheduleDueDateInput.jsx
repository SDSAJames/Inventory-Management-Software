import DateInput from './DateInput';

/** Scheduled due dates use the same month / day / year controls as other forms. */
export default function ScheduleDueDateInput({ id, value = '', disabled, className, onChange, ...props }) {
  return <DateInput {...props} id={id} value={value} disabled={disabled} className={className} onChange={onChange} aria-label="Due date" />;
}

export default function CalendarDayFilters({ options, value, onChange }) {
  return <div className="calendar-day-tabs" role="group" aria-label="Day schedule filters">
    {options.map(({ key, label, count }) => <button key={key} type="button"
      className={`loan-tab${value === key ? ' active' : ''}`} aria-pressed={value === key}
      onClick={() => onChange(key)}>
      {label} <span className="loan-tab-count">{count}</span>
    </button>)}
  </div>;
}

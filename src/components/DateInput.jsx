import { useEffect, useRef, useState } from 'react';

const currentYear = () => String(new Date().getFullYear());

function splitDateValue(value, showSeconds) {
  const [date = '', time = ''] = String(value || '').split('T');
  const [year, month = '', day = ''] = date.split('-');
  const [hour = '', minute = '', second = ''] = time.split(':');
  return {
    month,
    day,
    year: year || currentYear(),
    hour,
    minute,
    second: showSeconds ? second : '',
  };
}

function completeValue(parts, withTime, withSeconds, min, max) {
  if (!/^\d{4}$/.test(parts.year) || !/^\d{1,2}$/.test(parts.month) || !/^\d{1,2}$/.test(parts.day)) return '';
  const dateValue = `${parts.year}-${parts.month.padStart(2, '0')}-${parts.day.padStart(2, '0')}`;
  const date = new Date(`${dateValue}T00:00:00Z`);
  if (parts.year === '0000' || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) return '';
  if (dateValue < String(min || '0001-01-01').slice(0, 10) || dateValue > String(max || '9999-12-31').slice(0, 10)) return '';
  if (!withTime) return dateValue;
  if (!/^\d{1,2}$/.test(parts.hour) || !/^\d{1,2}$/.test(parts.minute)) return '';
  const hour = Number(parts.hour), minute = Number(parts.minute), second = Number(parts.second || 0);
  if (hour > 23 || minute > 59 || second > 59) return '';
  return `${dateValue}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}${withSeconds ? `:${String(second).padStart(2, '0')}` : ''}`;
}

/** Date fields use a predictable, keyboard-friendly month / day / year order. */
export default function DateInput({ type = 'date', id, min, max, value = '', onChange, className = '', required = false, disabled = false, step, placeholder, ...props }) {
  const withTime = type === 'datetime-local';
  const withSeconds = withTime && (String(step) === '1' || String(value).split('T')[1]?.split(':').length > 2);
  const pickerRef = useRef(null);
  const emittedValue = useRef(value);
  const [parts, setParts] = useState(() => splitDateValue(value, withSeconds));

  useEffect(() => {
    if (value !== emittedValue.current) {
      emittedValue.current = value;
      setParts(splitDateValue(value, withSeconds));
    }
  }, [value, withSeconds]);

  const emitValue = (nextParts) => {
    const nextValue = completeValue(nextParts, withTime, withSeconds, min, max);
    emittedValue.current = nextValue;
    onChange?.({ target: { value: nextValue } });
  };

  const updatePart = (key, rawValue, maxLength) => {
    if (!/^\d*$/.test(rawValue) || rawValue.length > maxLength) return;
    const nextParts = { ...parts, [key]: rawValue };
    setParts(nextParts);
    emitValue(nextParts);
  };

  const label = props['aria-label'] || props['aria-labelledby'] || 'Date';
  const fieldNames = { month: 'month', day: 'day', year: 'year', hour: 'hour', minute: 'minute', second: 'second' };
  const segment = (key, caption, maxLength, widthClass = '') => <input
    id={key === 'month' ? id : undefined}
    className={`date-input-part ${widthClass}`}
    type="text"
    inputMode="numeric"
    autoComplete="off"
    maxLength={maxLength}
    placeholder={caption}
    aria-label={`${label} ${fieldNames[key]}`}
    required={required}
    disabled={disabled}
    value={parts[key]}
    onFocus={(event) => event.currentTarget.select()}
    onChange={(event) => updatePart(key, event.target.value, maxLength)}
  />;

  const pickerValue = withTime ? value : value;
  return <div className={`date-input-control ${className}`}>
    {segment('month', 'MM', 2)}<span aria-hidden="true">/</span>
    {segment('day', 'DD', 2)}<span aria-hidden="true">/</span>
    {segment('year', 'YYYY', 4, 'date-input-year')}
    {withTime && <>
      <span className="date-input-date-time-separator" aria-hidden="true">·</span>
      {segment('hour', 'HH', 2)}<span aria-hidden="true">:</span>
      {segment('minute', 'MM', 2)}
      {withSeconds && <><span aria-hidden="true">:</span>{segment('second', 'SS', 2)}</>}
    </>}
    <button type="button" className="date-input-picker-button" aria-label={props['aria-label'] || 'Choose date'} disabled={disabled}
      onClick={() => {
        try { pickerRef.current?.showPicker?.(); }
        catch { pickerRef.current?.focus(); pickerRef.current?.click(); }
      }}>▦</button>
    <input {...props} ref={pickerRef} className="date-input-native-picker" tabIndex={-1} aria-hidden="true" type={type}
      value={pickerValue} min={min || (withTime ? '0001-01-01T00:00' : '0001-01-01')} max={max || (withTime ? '9999-12-31T23:59:59.999' : '9999-12-31')}
      step={step} placeholder={placeholder} disabled={disabled} onChange={(event) => {
        emittedValue.current = event.target.value;
        setParts(splitDateValue(event.target.value, withSeconds));
        onChange?.(event);
      }} />
  </div>;
}

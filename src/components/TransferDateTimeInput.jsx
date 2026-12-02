import { useEffect, useRef, useState } from 'react';
import DateInput from './DateInput';

function formatTransferDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return match ? `${match[2]}/${match[3]}/${match[1]} ${match[4]}:${match[5]}` : '';
}

function parseTransferDate(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!match) return '';
  const [, monthText, dayText, yearText, hourText, minuteText] = match;
  const month = Number(monthText), day = Number(dayText), year = Number(yearText), hour = Number(hourText), minute = Number(minuteText);
  const dateText = `${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(`${dateText}T00:00:00Z`);
  if (year < 1 || month < 1 || month > 12 || day < 1 || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateText || hour > 23 || minute > 59) return '';
  return `${dateText}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function TransferDateTimeInput({ id, value, onChange, required = false }) {
  const emitted = useRef(value);
  const [text, setText] = useState(() => formatTransferDate(value));

  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(formatTransferDate(value));
    }
  }, [value]);

  const updateText = (nextText) => {
    setText(nextText);
    const nextValue = parseTransferDate(nextText);
    emitted.current = nextValue;
    onChange(nextValue);
  };

  const selectDate = (event) => {
    const nextValue = event.target.value;
    emitted.current = nextValue;
    setText(formatTransferDate(nextValue));
    onChange(nextValue);
  };

  return <div className="transfer-date-time-control">
    <input id={id} type="text" autoComplete="off" spellCheck={false}
      placeholder="MM/DD/YYYY HH:mm" aria-label="Transfer date and time (month/day/year hour:minute)"
      aria-describedby={`${id}-format`} required={required} value={text}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => updateText(event.target.value)} />
    <DateInput className="transfer-native-picker" type="datetime-local" value={value} onChange={selectDate} aria-label="Choose transfer date and time" />
    <span id={`${id}-format`} className="field-hint">Type month/day/year and 24-hour time, e.g. 12/02/2026 14:30.</span>
  </div>;
}

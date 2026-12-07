const requests = [
  { key: 'requestPc', label: 'Laptop / PC' },
  { key: 'requestMonitor', label: 'Monitor' },
];

export default function EquipmentRequestFields({ form, onChange, labelFirst = false }) {
  return <fieldset className="loan-equipment-requests"><legend>Equipment requested</legend>
    {requests.map(({ key, label }) => <label key={key}>
      {labelFirst && <span>{label}</span>}
      <input type="checkbox" checked={Boolean(form[key])} onChange={(event) => onChange(key, event.target.checked)} />
      {!labelFirst && <span>{label}</span>}
    </label>)}
  </fieldset>;
}

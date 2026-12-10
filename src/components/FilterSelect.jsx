export default function FilterSelect({ label, filter }) {
  const selected = filter.options.find((option) => option.value === filter.value);
  const active = Boolean(selected && filter.value !== filter.allValue);
  const accessibleLabel = `Filter by ${label}`;

  return <span className="column-filter-control" data-filtered={active}>
    <select aria-label={accessibleLabel} title={selected ? `${accessibleLabel} (${selected.label})` : accessibleLabel}
      value={filter.value} onChange={(event) => filter.onChange(event.target.value)}>
      {filter.options.map(({ value, label: optionLabel }) => <option key={value} value={value}>{optionLabel}</option>)}
    </select>
  </span>;
}

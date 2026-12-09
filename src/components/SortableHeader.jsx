export default function SortableHeader({ column, sort, onSort, filter }) {
  const active = sort.key === column.key;
  const selected = filter?.options.find((option) => option.value === filter.value);
  const filterLabel = `Filter by ${column.label}`;
  const sortButton = <button type="button" className="text-button" onClick={() => onSort(column.key)} title={'Sort by ' + (column.sortLabel || column.label) + (active && sort.dir === 'asc' ? ' descending' : ' ascending')}>
      {column.label} <span aria-hidden="true">{active ? sort.dir === 'asc' ? '▲' : '▼' : '↕'}</span>
    </button>;
  return <th style={column.style} aria-sort={active ? sort.dir === 'asc' ? 'ascending' : 'descending' : 'none'}>
    {filter ? <div className="filterable-column-heading">
      {sortButton}
      <span className="column-filter-control" data-filtered={selected && filter.value !== filter.allValue}>
        <select aria-label={filterLabel} title={selected ? `${filterLabel} (${selected.label})` : filterLabel}
          value={filter.value} onChange={(event) => filter.onChange(event.target.value)}>
          {filter.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </span>
    </div> : sortButton}
  </th>;
}

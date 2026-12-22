import FilterSelect from './FilterSelect';

export default function SortableHeader({ column, sort, onSort, filter }) {
  const active = sort.key === column.key;
  const sortTitle = 'Sort by ' + (column.sortLabel || column.label) + (active && sort.dir === 'asc' ? ' descending' : ' ascending');
  const sortButton = <button type="button" className="text-button" onClick={() => onSort(column.key)} title={sortTitle} aria-label={filter ? sortTitle : undefined}>
      {!filter && column.label} <span aria-hidden="true">{active ? sort.dir === 'asc' ? '▲' : '▼' : '↕'}</span>
    </button>;
  return <th role="columnheader" data-fit-content={column.fitContent || undefined} style={column.style} aria-sort={active ? sort.dir === 'asc' ? 'ascending' : 'descending' : 'none'}>
    {filter ? <div className="filterable-column-heading">
      <FilterSelect label={column.label} filter={filter} heading />
      {sortButton}
    </div> : sortButton}
  </th>;
}

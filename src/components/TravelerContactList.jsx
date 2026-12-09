import ResizableTable from "./ResizableTable";
import { useMemo, useState } from 'react';
import { normalizeDateToIso, readableLoanDate } from '../lib/utils';
import { getLoanEndDate } from '../lib/loanEquipment';
import { sortTableRows } from '../lib/tableSort';
import KnoxIdClipboard from './KnoxIdClipboard';
import Pagination from './Pagination';
import SortableHeader from './SortableHeader';
import usePagination from '../hooks/usePagination';

const contactColumns = [
  { key: 'knoxId', label: 'Knox ID' },
  { key: 'assignee', label: 'Assignee' },
  { key: 'assetCode', label: 'PC asset #' },
  { key: 'location', label: 'Location' },
  { key: 'endDate', label: 'Due date' },
];

export default function TravelerContactList({ records, title, description, emptyMessage, reasonLabel = 'Follow-up reason', onEdit }) {
  const [sort, setSort] = useState({ key: null, dir: 'asc' });
  const rows = useMemo(() => sort.key ? sortTableRows(records, sort, (loan, key) => {
    if (key === 'endDate') return normalizeDateToIso(getLoanEndDate(loan));
    if (key === 'followUpReason') return loan.daysLeft ?? loan.followUpReason;
    return loan[key];
  }) : records, [records, sort]);
  const sortBy = (key) => setSort((previous) => ({ key, dir: previous.key === key && previous.dir === 'asc' ? 'desc' : 'asc' }));
  const pagination = usePagination(rows.length, 10, [title, sort.key, sort.dir]);
  return <section className="panel">
    <div className="panel-heading"><h3>{title} ({records.length})</h3></div>
    <p className="view-subtitle">{description}</p>
    <KnoxIdClipboard records={records} label={`${title} Knox IDs`} />
    <div className="table-wrap"><ResizableTable className="loan-table"><thead><tr>
      {contactColumns.map((column) => <SortableHeader key={column.key} column={column} sort={sort} onSort={sortBy} />)}
      <SortableHeader column={{ key: 'followUpReason', label: reasonLabel }} sort={sort} onSort={sortBy} />
      <th>Action</th>
    </tr></thead>
      <tbody>{rows.slice(pagination.start, pagination.end).map((loan) => <tr key={loan.id}><td>{loan.knoxId || 'Missing Knox ID'}</td><td>{loan.assignee}</td><td>{loan.assetCode || '—'}</td><td>{loan.location}</td><td>{readableLoanDate(getLoanEndDate(loan)) || '—'}</td><td>{loan.followUpReason}</td><td><button type="button" className="text-button" onClick={() => onEdit(loan.id)}>View / edit</button></td></tr>)}
      {!records.length && <tr><td colSpan={7}>{emptyMessage}</td></tr>}</tbody></ResizableTable></div>
    {pagination.pages > 1 && <Pagination {...pagination} label="Traveler contact pages" />}
  </section>;
}

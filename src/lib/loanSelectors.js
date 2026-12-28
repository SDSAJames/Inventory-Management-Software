import { isPendingPickup } from '../../shared/loanLocations.js';
import { getLoanStatus } from './utils.js';
import { getMissingReturnItems, tracksEndDate } from './loanEquipment.js';

export const LOAN_SEARCH_FIELDS = [
  'All fields',
  'Assignee / Name',
  'Knox ID',
  'Laptop / Asset #',
  'Location',
  'IP address',
  'Department',
  'Note / Purpose',
];

export function filterLoan(loan, term, field) {
  if (!term || !term.trim()) return true;
  return matchesLoan(loan, term.toLowerCase().trim().split(/\s+/), field);
}

function matchesLoan(loan, terms, field) {
  let searchable = '';
  switch (field) {
    case 'Assignee / Name':
      searchable = loan.assignee || '';
      break;
    case 'Knox ID':
      searchable = loan.knoxId || '';
      break;
    case 'Laptop / Asset #':
      searchable = `${loan.assetCode || ''} ${loan.equipment?.Laptop || ''}`;
      break;
    case 'Location':
      searchable = loan.location || '';
      break;
    case 'IP address':
      searchable = loan.ip || '';
      break;
    case 'Department':
      searchable = loan.department || '';
      break;
    case 'Note / Purpose':
      searchable = `${loan.note || ''} ${loan.purpose || ''}`;
      break;
    case 'All fields':
    default: {
      const laptop = loan.assetCode || loan.equipment?.Laptop || '';
      const accessories = loan.equipment
        ? Object.entries(loan.equipment)
            .map(([k, v]) => `${k} ${v}`)
            .join(' ')
        : '';
      const status = getLoanStatus(loan);
      const missingEquipment = getMissingReturnItems(loan.equipment || {}, loan.returnedEquipment || {}).join(' ');
      searchable = `${loan.assignee || ''} ${loan.knoxId || ''} ${laptop} ${loan.location || ''} ${loan.ip || ''} ${loan.department || ''} ${loan.note || ''} ${loan.purpose || ''} ${loan.others || ''} ${loan.assigneeType || ''} ${status} ${accessories} ${loan.returnStatus || ''} ${missingEquipment}`;
      break;
    }
  }

  const lower = searchable.toLowerCase();
  return terms.every((t) => lower.includes(t));
}

export function isUnreturnedLoan(loan, status = getLoanStatus(loan)) {
  if (loan.status === 'Transferred') return false;
  return status === 'Overdue' && (
    loan.returnStatus === 'Partial' || Boolean(loan.returnParentId) ||
    Boolean(loan.transferParentId) || loan.equipment?.PickupMethod === 'Transfer'
  );
}

/** Keep tab grouping and counts on the same lifecycle rules. */
export function groupLoans(loans = []) {
  const groups = { scheduled: [], assigned: [], loaned: [], overdue: [], returned: [], unreturned: [], all: loans };
  const statusKeys = { Scheduled: 'scheduled', Loaned: 'loaned', Overdue: 'overdue', Returned: 'returned' };
  for (const loan of loans) {
    const status = getLoanStatus(loan);
    if (status === 'Loaned' && !tracksEndDate(loan.assigneeType)) {
      groups.assigned.push(loan);
    } else {
      groups[statusKeys[status]].push(loan);
    }
    if (isUnreturnedLoan(loan, status)) groups.unreturned.push(loan);
  }
  groups.ready = groups.scheduled.filter((loan) => loan.readyForPickup && isPendingPickup(loan));
  return groups;
}

export function filterLoanGroups(groups, term, field) {
  if (!term?.trim()) return groups;
  const terms = term.toLowerCase().trim().split(/\s+/);
  // A record can appear in several tabs. Build its searchable text only once.
  const matches = new Set(groups.all.filter((loan) => matchesLoan(loan, terms, field)));
  return Object.fromEntries(Object.entries(groups).map(([key, loans]) => [
    key, loans.filter((loan) => matches.has(loan)),
  ]));
}

/** Unknown URL tabs use the complete list, including object prototype names. */
export function getLoanGroup(groups, category) {
  return Object.hasOwn(groups, category) ? groups[category] : groups.all;
}

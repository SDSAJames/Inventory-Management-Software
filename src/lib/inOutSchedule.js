import { isLoanReturned } from '../../shared/loanRules.js';
import { normalizeDateToIso } from './utils.js';

export function filterCalendarRecords(records, hideReturned = false) {
  return hideReturned ? records.filter((record) => !record.isReturned && !isLoanReturned(record)) : records;
}

export function indexInOutSchedule(records, { hidePickedUp = false, requirePickupForReturn = false } = {}) {
  const outgoingByDate = new Map(), incomingByDate = new Map(), pickedUpByDate = new Map();
  const add = (map, date, record) => { if (!map.has(date)) map.set(date, []); map.get(date).push(record); };
  for (const record of records) {
    const pickupDay = !hidePickedUp && normalizeDateToIso(record.pickupDate);
    if (pickupDay) add(pickedUpByDate, pickupDay, record);
    if (record.outIso && !record.hasPickup && !record.pickupDate && record.status !== 'Active' && !record.isReturned && !isLoanReturned(record)) add(outgoingByDate, record.outIso, record);
    if (record.inIso && (!requirePickupForReturn || record.isReturned || record.hasPickup || record.pickupDate)) {
      add(incomingByDate, record.inIso, record);
    }
  }
  return { outgoingByDate, incomingByDate, pickedUpByDate };
}

export function scheduleForDay(index, dateStr, matches) {
  const records = (map) => {
    const list = map.get(dateStr) || [];
    return matches ? list.filter(matches) : list;
  };
  return {
    dateStr,
    outgoing: records(index.outgoingByDate),
    incoming: records(index.incomingByDate),
    pickedUp: records(index.pickedUpByDate),
  };
}

function calendarFilter({ location = 'ALL', search = '', requester = 'ALL', type = 'ALL', includeDepartment = false }) {
  const query = search.trim().toLowerCase();
  const name = requester.toLowerCase();
  if (!query && location === 'ALL' && requester === 'ALL' && type === 'ALL') return null;
  const contains = (value) => String(value || '').toLowerCase().includes(query);
  return (loan) => {
    if (type !== 'ALL' && loan.userType !== type) return false;
    if (requester !== 'ALL' && loan.assignee.toLowerCase() !== name) return false;
    if (location !== 'ALL' && loan.location !== location) return false;
    return !query || contains(loan.assignee) || contains(loan.knoxId) || contains(loan.assetCode)
      || contains(loan.location) || (includeDepartment && (contains(loan.department) || contains(loan.userTypeLabel)));
  };
}

export function emptyRequesterCounts() {
  return { travelers: 0, employees: 0, contractors: 0, vips: 0, secondees: 0 };
}

export function countRequester(counts, loan) {
  if (loan.isTraveler) counts.travelers += 1;
  else if (loan.userType === 'Contractor') counts.contractors += 1;
  else if (loan.userType === 'VIP') counts.vips += 1;
  else if (loan.userType === 'Secondee') counts.secondees += 1;
  else counts.employees += 1;
}

/** Keep adjacent days available to the grid and modal, but out of the monthly totals. */
export function scheduleForMonth(index, days, filters = {}) {
  const matches = calendarFilter(filters);
  const byDate = new Map();
  const stats = {
    outgoingCount: 0, incomingCount: 0, pickedUpCount: 0, overdueCount: 0, completedReturns: 0,
    requesters: emptyRequesterCounts(),
  };
  for (const { dateStr, isCurrentMonth } of days) {
    const day = scheduleForDay(index, dateStr, matches);
    byDate.set(dateStr, day);
    if (!isCurrentMonth) continue;
    stats.outgoingCount += day.outgoing.length;
    stats.incomingCount += day.incoming.length;
    stats.pickedUpCount += day.pickedUp.length;
    for (const loan of day.outgoing) countRequester(stats.requesters, loan);
    for (const loan of day.pickedUp) countRequester(stats.requesters, loan);
    for (const loan of day.incoming) {
      countRequester(stats.requesters, loan);
      if (loan.isOverdue) stats.overdueCount += 1;
      if (loan.isReturned) stats.completedReturns += 1;
    }
  }
  stats.returningCount = stats.incomingCount - stats.overdueCount - stats.completedReturns;
  stats.total = stats.outgoingCount + stats.incomingCount + stats.pickedUpCount;
  return { byDate, stats };
}

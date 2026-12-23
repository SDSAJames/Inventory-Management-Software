import CalendarWeekdays from './CalendarWeekdays';
import { CHECKOUT_ARROW, RETURN_ARROW, formatCalendarDayTitle } from '../lib/calendarDates.js';
import './calendarSchedule.css';

const borrowerLabels = { Contractor: 'CTR', VIP: 'VIP', Secondee: 'SEC', 'Business traveler': 'BZTR', Employee: 'SPE' };

function eventChip(loan, kind, showBorrower) {
  if (kind === 'pickup') {
    return <span key={`pickup-${loan.id}`} className="cal-chip returned-chip" title={`Picked up: ${loan.knoxId || loan.assignee} · ${loan.assetCode || 'No PC'}`}>
      <span className="chip-icon" aria-hidden="true">✓</span>
      <span className="chip-name">Picked up · {loan.knoxId || loan.assignee}</span>
    </span>;
  }

  const checkout = kind === 'checkout';
  const state = checkout ? 'incoming' : loan.isReturned ? 'returned' : loan.isOverdue ? 'overdue' : 'returning';
  const label = checkout ? 'Checkout' : loan.isReturned ? 'Returned' : loan.isOverdue ? 'Overdue' : 'Due';
  const icon = { incoming: CHECKOUT_ARROW, returned: '✓', overdue: '!', returning: RETURN_ARROW }[state];
  const detail = showBorrower || !checkout ? loan.assetCode : loan.location;
  const titleParts = [`${label}: ${loan.assignee}`, showBorrower && loan.userTypeLabel, loan.assetCode, loan.location].filter(Boolean);

  return <span key={`${kind}-${loan.id}`} className={`cal-chip ${state}-chip`} title={titleParts.join(' · ')}>
    <span className="chip-icon" aria-hidden="true">{icon}</span>
    {showBorrower && borrowerLabels[loan.userType] && <span className={`chip-user-badge ${loan.isTraveler ? 'traveler' : 'employee'}`}>{borrowerLabels[loan.userType]}</span>}
    <span className="chip-name">{loan.assignee}</span>
    {detail && <span className="chip-loc">· {detail}</span>}
  </span>;
}

export default function CalendarMonthGrid({ days, today, getEvents, onOpenDay, showBorrower = false, previewLimit = 4 }) {
  return <div className="calendar-grid-wrapper">
    <CalendarWeekdays />
    <div className="calendar-days-grid">
      {days.map(({ dateStr, dayNum, isCurrentMonth }) => {
        const { outgoing, incoming, pickedUp } = getEvents(dateStr);
        const groups = [
          { kind: 'pickup', records: pickedUp },
          { kind: 'checkout', records: outgoing },
          { kind: 'return', records: incoming },
        ];
        const count = groups.reduce((total, { records }) => total + records.length, 0);
        const hasOverdue = incoming.some((loan) => loan.isOverdue);
        const preview = groups.flatMap(({ kind, records }) => records.slice(0, 2).map((loan) => ({ loan, kind }))).slice(0, previewLimit);
        const remaining = count - preview.length;
        const isToday = dateStr === today;
        const title = `${formatCalendarDayTitle(dateStr)}, ${count} ${count === 1 ? 'event' : 'events'}`;

        return <button key={dateStr} type="button" className={[
          'calendar-day-cell', isCurrentMonth ? 'current-month' : 'other-month',
          isToday && 'is-today', hasOverdue && 'has-overdue', count > 0 && 'has-events',
        ].filter(Boolean).join(' ')} onClick={() => onOpenDay(dateStr)} title={title} aria-label={title} aria-current={isToday ? 'date' : undefined}>
          <span className="cal-day-header">
            <span className={`cal-day-number${isToday ? ' today-pill' : ''}`}>{dayNum}</span>
            <span className="cal-day-indicators">
              {pickedUp.length > 0 && <span className="cal-count-indicator picked-up" title={`${pickedUp.length} picked up`}>✓{pickedUp.length}</span>}
              {outgoing.length > 0 && <span className="cal-count-indicator incoming" title={`${outgoing.length} scheduled checkouts`}>{CHECKOUT_ARROW}{outgoing.length}</span>}
              {incoming.length > 0 && <span className={`cal-count-indicator returning${hasOverdue ? ' alert' : ''}`} title={`${incoming.length} returns`}>{RETURN_ARROW}{incoming.length}</span>}
            </span>
          </span>
          <span className="cal-chips-container">
            {preview.map(({ loan, kind }) => eventChip(loan, kind, showBorrower))}
            {remaining > 0 && <span className="cal-more-chip">+{remaining} more</span>}
          </span>
        </button>;
      })}
    </div>
  </div>;
}

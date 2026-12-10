import CalendarDayFilters from './CalendarDayFilters';
import CalendarDayScheduleTable from './CalendarDayScheduleTable';
import CalendarMonthGrid from './CalendarMonthGrid';
import CalendarNavigation from './CalendarNavigation';
import { indexInOutSchedule, filterCalendarRecords } from '../lib/inOutSchedule.js';
import CalendarVisibilityFilters from './CalendarVisibilityFilters';
import { useCalendarVisibility } from '../hooks/useCalendarVisibility.js';
import { useState, useMemo } from 'react';
import { normalizeDateToIso, todayIso } from '../lib/utils';
import { getLoanEndDate } from '../lib/loanEquipment';
import Modal from './Modal';
import { calendarMonthPrefix, formatCalendarDayTitle as formatDayTitle } from '../lib/calendarDates.js';
import { useCalendarMonth } from '../hooks/useCalendarMonth.js';

export default function TravelerCalendar({
  travelers = [],
  editingLoanId,
  onEditTraveler,
  onReturnTraveler,
  onRecordTraveler,
  locations = [],
  selectedLocation = 'ALL',
  onSelectLocation,
}) {
  // Calendar view month & year (defaults to today's month/year)
  const today = todayIso();
  const {
    currentYear, currentMonth, calendarDays, setCurrentYear, setCurrentMonth,
    handlePrevMonth, handleNextMonth, handleGoToday,
  } = useCalendarMonth();

  // Filter state
  const [searchFilter, setSearchFilter] = useState('');
  const {
    hideReturned, setHideReturned, hidePickedUp, setHidePickedUp,
    eventTypeFilter, setEventTypeFilter, dayModalFilter, setDayModalFilter,
  } = useCalendarVisibility('business-travelers-calendar-visibility-v1');

  // Day detail modal state
  const [selectedDay, setSelectedDayData] = useState(null);

  /* ── Index travelers by dates ────────────────────────────── */
  const { outgoingByDate: incomingByDate, incomingByDate: returningByDate, pickedUpByDate } = useMemo(() => indexInOutSchedule(filterCalendarRecords(travelers, hideReturned).map((traveler) => ({
    ...traveler,
    outIso: normalizeDateToIso(traveler.startDate || traveler.pickupDate || traveler.loanDate),
    inIso: traveler.isReturned ? normalizeDateToIso(traveler.returnDate || traveler.returnedDate || getLoanEndDate(traveler)) : traveler.hasPickup || traveler.pickupDate ? normalizeDateToIso(getLoanEndDate(traveler)) : '',
  })), { hidePickedUp }), [travelers, hideReturned, hidePickedUp]);
  const returnType = (traveler) => traveler.isReturned ? 'returned' : traveler.isOverdue ? 'overdue' : 'returning';
  const query = searchFilter.trim().toLowerCase();
  const matchesFilters = (traveler) => {
    if (selectedLocation !== 'ALL' && traveler.location !== selectedLocation) return false;
    return !query || [traveler.assignee, traveler.knoxId, traveler.assetCode, traveler.location].some((value) => String(value || '').toLowerCase().includes(query));
  };
  const selectedDayData = selectedDay ? {
    dateStr: selectedDay.dateStr,
    incoming: (incomingByDate.get(selectedDay.dateStr) || []).filter(matchesFilters),
    returning: (returningByDate.get(selectedDay.dateStr) || []).filter(matchesFilters),
    pickedUp: (pickedUpByDate.get(selectedDay.dateStr) || []).filter(matchesFilters),
  } : null;


  const selectedReturns = (selectedDayData?.returning || []).filter((t) => dayModalFilter === 'all' || returnType(t) === dayModalFilter);
  const dayOptions = selectedDayData ? [
    { key: 'all', label: 'All', count: selectedDayData.incoming.length + selectedDayData.returning.length + selectedDayData.pickedUp.length },
    { key: 'incoming', label: 'Scheduled departures', count: selectedDayData.incoming.length },
    ...['returning', 'returned', 'overdue'].map((key) => ({
      key,
      label: { returning: 'Returning', returned: 'Returned', overdue: 'Overdue' }[key],
      count: selectedDayData.returning.filter((loan) => returnType(loan) === key).length,
    })),
    ...(!hidePickedUp ? [{ key: 'pickedup', label: 'Picked up', count: selectedDayData.pickedUp.length }] : []),
  ] : [];


  /* ── Monthly metrics ─────────────────────────────────────── */
  const monthStats = useMemo(() => {
    const prefix = calendarMonthPrefix(currentYear, currentMonth);
    let incomingCount = 0;
    let returningCount = 0;
    let overdueCount = 0;
    let completedReturns = 0;

    const filterFn = matchesFilters;

    incomingByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        incomingCount += list.filter(filterFn).length;
      }
    });

    let pickedUpCount = 0;
    pickedUpByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        const filtered = list.filter(matchesFilters);
        pickedUpCount += filtered.length;

      }
    });

    returningByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        const filtered = list.filter(filterFn);
        returningCount += filtered.filter((t) => !t.isReturned && !t.isOverdue).length;
        filtered.forEach((t) => {
          if (t.isOverdue) overdueCount += 1;
          if (t.isReturned) completedReturns += 1;
        });
      }
    });

    return {
      incomingCount,
      returningCount,
      overdueCount,
      completedReturns,
      total: incomingCount + returningCount + overdueCount + completedReturns + pickedUpCount,
      pickedUpCount,
    };
  }, [currentYear, currentMonth, incomingByDate, returningByDate, pickedUpByDate, selectedLocation, searchFilter]);

  /* ── Open day detail modal ───────────────────────────────── */
  const handleOpenDay = (dateStr) => {
    setSelectedDayData({ dateStr });
    setDayModalFilter('all');
  };

  return (
    <div className="traveler-calendar-card">
      {/* ── Calendar Toolbar Header ─────────────────────────── */}
      <div className="calendar-toolbar">
        <CalendarNavigation currentYear={currentYear} currentMonth={currentMonth} setCurrentYear={setCurrentYear} setCurrentMonth={setCurrentMonth} handlePrevMonth={handlePrevMonth} handleNextMonth={handleNextMonth} handleGoToday={handleGoToday} idPrefix="traveler-calendar-" />

        {/* ── Filters & Search ──────────────────────────────── */}
        <div className="calendar-controls-group">
          <CalendarVisibilityFilters hideReturned={hideReturned} setHideReturned={setHideReturned} hidePickedUp={hidePickedUp} setHidePickedUp={setHidePickedUp} />
          {!hidePickedUp && <button type="button" className={`cal-filter-pill ${eventTypeFilter === 'pickedup' ? 'active' : ''}`} onClick={() => setEventTypeFilter(eventTypeFilter === 'pickedup' ? 'all' : 'pickedup')}>Picked up ({monthStats.pickedUpCount})</button>}
          {/* Search box */}
          <div className="calendar-search-wrap">
            <span className="cal-search-icon">🔍</span>
            <input
              type="search"
              aria-label="Filter calendar events"
              className="calendar-search-input"
              placeholder="Search traveler or laptop..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </div>

          {/* Event type filter pills */}
          <div className="calendar-type-pills">
            <button
              type="button"
              className={`cal-filter-pill ${eventTypeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('all')}
            >
              All Events ({monthStats.total})
            </button>
            <button
              type="button"
              className={`cal-filter-pill incoming-pill ${eventTypeFilter === 'incoming' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('incoming')}
            >
              <span className="pill-dot incoming-dot" />
              📥 Incoming ({monthStats.incomingCount})
            </button>
            <button
              type="button"
              className={`cal-filter-pill returning-pill ${eventTypeFilter === 'returning' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('returning')}
            >
              <span className="pill-dot returning-dot" />
              📤 Returning ({monthStats.returningCount})
            </button>
          </div>

          {['returned', 'overdue'].map((type) => <button type="button" key={type} className={`cal-filter-pill ${eventTypeFilter === type ? 'active' : ''}`} onClick={() => setEventTypeFilter(type)}>{type === 'returned' ? 'Returned' : 'Overdue'} ({type === 'returned' ? monthStats.completedReturns : monthStats.overdueCount})</button>)}
          {/* Location filter dropdown if locations exist */}
          {locations.length > 0 && onSelectLocation && (
            <select
              aria-label="Filter by destination location"
              className="calendar-select location-select"
              value={selectedLocation}
              onChange={(e) => onSelectLocation(e.target.value)}
            >
              <option value="ALL">📍 All Locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  📍 {loc}
                </option>
              ))}
            </select>
          )}

          {onRecordTraveler && (
            <button
              type="button"
              className="button small-btn"
              onClick={() => onRecordTraveler()}
              title="Record new business travel schedule"
            >
              + Add Traveler
            </button>
          )}
        </div>
      </div>

      {/* ── Month Overview Summary Bar ──────────────────────── */}
      <div className="calendar-stats-bar">
        <div className="cal-stat-item">
          <span className="cal-stat-label">Month Total:</span>
          <strong className="cal-stat-val">{monthStats.total} schedules</strong>
        </div>
        <div className="cal-stat-item incoming">
          <span className="cal-stat-badge incoming-badge">📥 Incoming</span>
          <strong className="cal-stat-val">{monthStats.incomingCount} travelers departing / pickup</strong>
        </div>
        <div className="cal-stat-item returning">
          <span className="cal-stat-badge returning-badge">📤 Returning</span>
          <strong className="cal-stat-val">{monthStats.returningCount} expected returns</strong>
        </div>
        <div className="cal-stat-item"><span className="cal-stat-badge">✓ Returned</span><strong className="cal-stat-val">{monthStats.completedReturns} completed returns</strong></div>
        {monthStats.overdueCount > 0 && (
          <div className="cal-stat-item overdue">
            <span className="cal-stat-badge overdue-badge">⚠️ Overdue</span>
            <strong className="cal-stat-val">{monthStats.overdueCount} delayed returns</strong>
          </div>
        )}
      </div>

      <CalendarMonthGrid days={calendarDays} today={today} onOpenDay={handleOpenDay} getEvents={(date) => ({
        outgoing: eventTypeFilter === 'all' || eventTypeFilter === 'incoming' ? (incomingByDate.get(date) || []).filter(matchesFilters) : [],
        incoming: eventTypeFilter === 'incoming' || eventTypeFilter === 'pickedup' ? []
          : (returningByDate.get(date) || []).filter((loan) => matchesFilters(loan) && (eventTypeFilter === 'all' || returnType(loan) === eventTypeFilter)),
        pickedUp: eventTypeFilter === 'all' || eventTypeFilter === 'pickedup' ? (pickedUpByDate.get(date) || []).filter(matchesFilters) : [],
      })} />

      {selectedDayData && (
        <Modal open={!editingLoanId} size="wide" className="day-schedule-modal" onClose={() => setSelectedDayData(null)}>
          <header className="day-modal-header">
            <h2 className="day-modal-title">{formatDayTitle(selectedDayData.dateStr)}</h2>
            <CalendarDayFilters value={dayModalFilter} onChange={setDayModalFilter} options={dayOptions} />
          </header>
          <div className="day-modal-toolbar">
            <CalendarVisibilityFilters hideReturned={hideReturned} setHideReturned={setHideReturned} hidePickedUp={hidePickedUp} setHidePickedUp={setHidePickedUp} />
            {onRecordTraveler && <button className="button small-btn" type="button" onClick={() => {
              setSelectedDayData(null);
              onRecordTraveler(selectedDayData.dateStr);
            }}>+ Schedule Traveler</button>}
          </div>
          <div className="day-modal-content-stream">
            {(dayModalFilter === 'all' || dayModalFilter === 'pickedup') && (
              <CalendarDayScheduleTable title="Picked up" kind="pickup" records={selectedDayData.pickedUp} showIp onEdit={onEditTraveler} />
            )}
            {(dayModalFilter === 'all' || dayModalFilter === 'incoming') && (
              <CalendarDayScheduleTable title="Scheduled departures" kind="checkout" records={selectedDayData.incoming} showIp onEdit={onEditTraveler} />
            )}
            <CalendarDayScheduleTable title="Equipment returns" kind="return" records={selectedReturns} showIp
              onEdit={onEditTraveler}
              onReturn={onReturnTraveler && ((loan) => { setSelectedDayData(null); onReturnTraveler(loan); })} />
            {!dayOptions.find(({ key }) => key === dayModalFilter)?.count && <p className="empty">No schedules match this view.</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

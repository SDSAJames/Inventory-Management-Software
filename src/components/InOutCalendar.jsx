import CalendarMonthGrid from './CalendarMonthGrid';
import CalendarDayFilters from './CalendarDayFilters';
import CalendarDayScheduleTable from './CalendarDayScheduleTable';
import { enrichCustodyRecords } from '../lib/custodyRecords';
import CalendarNavigation from './CalendarNavigation';
import { indexInOutSchedule, scheduleForMonth, filterCalendarRecords, countRequester, emptyRequesterCounts } from '../lib/inOutSchedule.js';
import CalendarVisibilityFilters from './CalendarVisibilityFilters';
import { useCalendarVisibility } from '../hooks/useCalendarVisibility.js';
import { useState, useMemo } from 'react';
import { todayIso } from "../lib/utils";
import Modal from './Modal';
import { CHECKOUT_ARROW, RETURN_ARROW, formatCalendarDayTitle as formatDayTitle } from '../lib/calendarDates.js';
import { useCalendarMonth } from '../hooks/useCalendarMonth.js';

export default function InOutCalendar({
  loans = [],
  assets = [],
  locations = [],
  onEditLoan,
  onReturnLoan,
  onRecordLoan,
  onPickupLoan,
  editingLoanId = null,
  initialRequesterType = 'ALL',
  initialRequester = 'ALL',
}) {
  const today = todayIso();
  const {
    currentYear, currentMonth, calendarDays, setCurrentYear, setCurrentMonth,
    handlePrevMonth, handleNextMonth, handleGoToday,
  } = useCalendarMonth();

  // Filter state
  const [requesterTypeFilter, setRequesterTypeFilter] = useState(initialRequesterType); // 'ALL' | borrower type
  const [selectedRequester, setSelectedRequester] = useState(initialRequester); // 'ALL' | specific name
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const {
    hideReturned, setHideReturned, hidePickedUp, setHidePickedUp,
    eventTypeFilter, setEventTypeFilter, dayModalFilter, setDayModalFilter,
  } = useCalendarVisibility('in-out-calendar-visibility-v1');

  // Day detail modal state
  const [selectedDay, setSelectedDayData] = useState(null);

  /* ── 2. Enrich loans with asset details & normalization ──────── */
  const enrichedLoans = useMemo(() => enrichCustodyRecords(loans, assets), [loans, assets]);

  /* ── 3. Extract unique requesters for dropdown ──────────────── */
  const { uniqueRequesters, requesterCounts } = useMemo(() => {
    const requesterCounts = { ...emptyRequesterCounts(), all: enrichedLoans.length };
    const map = new Map();
    enrichedLoans.forEach((l) => {
      countRequester(requesterCounts, l);
      const name = l.assignee.trim();
      if (!name) return;
      if (!map.has(name)) {
        map.set(name, {
          name,
          userType: l.userType,
          userTypeLabel: l.userTypeLabel,
          count: 0,
        });
      }
      map.get(name).count += 1;
    });

    const uniqueRequesters = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    return { uniqueRequesters, requesterCounts };
  }, [enrichedLoans]);

  const scheduleIndex = useMemo(() => indexInOutSchedule(
    filterCalendarRecords(enrichedLoans, hideReturned), { hidePickedUp },
  ), [enrichedLoans, hideReturned, hidePickedUp]);
  const { byDate, stats: monthStats } = useMemo(() => scheduleForMonth(scheduleIndex, calendarDays, {
    location: selectedLocation, search: searchFilter,
    requester: selectedRequester, type: requesterTypeFilter, includeDepartment: true,
  }), [scheduleIndex, calendarDays, selectedLocation, searchFilter, selectedRequester, requesterTypeFilter]);
  const selectedDayData = selectedDay && byDate.get(selectedDay);
  const dayOptions = selectedDayData ? [
    { key: 'all', label: 'All', count: selectedDayData.outgoing.length + selectedDayData.incoming.length + selectedDayData.pickedUp.length },
    { key: 'outgoing', label: 'Out / Checkout', count: selectedDayData.outgoing.length },
    { key: 'incoming', label: 'In / Return', count: selectedDayData.incoming.length },
    ...(!hidePickedUp ? [{ key: 'pickedup', label: 'Picked up', count: selectedDayData.pickedUp.length }] : []),
  ] : [];
  const dayModalEditItems = selectedDayData && onEditLoan ? [
    ...(dayModalFilter === 'all' || dayModalFilter === 'outgoing' ? selectedDayData.outgoing : []),
    ...(dayModalFilter === 'all' || dayModalFilter === 'incoming' ? selectedDayData.incoming : []),
    ...(!hidePickedUp && (dayModalFilter === 'all' || dayModalFilter === 'pickedup') ? selectedDayData.pickedUp : []),
  ] : [];

  const handleOpenDay = (dateStr) => {
    setSelectedDayData(dateStr);
    setDayModalFilter('all');
  };

  return (
    <div className="traveler-calendar-card in-out-calendar-root">
      {/* ── Calendar Toolbar Header ─────────────────────────── */}
      <div className="calendar-toolbar">
        {/* Navigation & Month Jump */}
        <CalendarNavigation currentYear={currentYear} currentMonth={currentMonth} setCurrentYear={setCurrentYear} setCurrentMonth={setCurrentMonth} handlePrevMonth={handlePrevMonth} handleNextMonth={handleNextMonth} handleGoToday={handleGoToday} idPrefix="in-out-calendar-" />

        {/* Action button */}
        {onRecordLoan && (
          <div className="calendar-header-actions">
            <button
              type="button"
              className="button small-btn"
              onClick={() => onRecordLoan()}
              title="Record new equipment checkout schedule"
              id="record-in-out-schedule-btn"
            >
              + Record In/Out Schedule
            </button>
          </div>
        )}
      </div>

      {/* ── Filters Bar (Requester Type, Individual User, Event Flow, Location, Search) ── */}
      <div className="calendar-filters-bar">
        <CalendarVisibilityFilters hideReturned={hideReturned} setHideReturned={setHideReturned} hidePickedUp={hidePickedUp} setHidePickedUp={setHidePickedUp} />
          {!hidePickedUp && <button type="button" className={`cal-filter-pill ${eventTypeFilter === 'pickedup' ? 'active' : ''}`} onClick={() => setEventTypeFilter(eventTypeFilter === 'pickedup' ? 'all' : 'pickedup')}>Picked up ({monthStats.pickedUpCount})</button>}
        {/* Primary Filter: Requester Type Buttons */}
        <div className="filter-block">
          <label className="filter-block-label">Requester Type:</label>
          <div className="calendar-type-pills">
            <button
              type="button"
              className={`cal-filter-pill ${requesterTypeFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => {
                setRequesterTypeFilter('ALL');
                setSelectedRequester('ALL');
              }}
              title="Display requests from all personnel (employees, business travelers and contractors)"
            >
              All User Types ({requesterCounts.all})
            </button>
            <button
              type="button"
              className={`cal-filter-pill traveler-pill ${requesterTypeFilter === 'Business traveler' ? 'active' : ''}`}
              onClick={() => {
                setRequesterTypeFilter('Business traveler');
                setSelectedRequester('ALL');
              }}
              title="Filter to only mobile Business Travelers"
            >
              <span className="pill-dot traveler-dot" />
              💼 Business Travelers ({requesterCounts.travelers})
            </button>
            <button
              type="button"
              className={`cal-filter-pill employee-pill ${requesterTypeFilter === 'Employee' ? 'active' : ''}`}
              onClick={() => {
                setRequesterTypeFilter('Employee');
                setSelectedRequester('ALL');
              }}
              title="Filter to only standard SPE Employees"
            >
              <span className="pill-dot employee-dot" />
              🏢 SPE Employees ({requesterCounts.employees})
            </button>
            <button type="button" className={`cal-filter-pill ${requesterTypeFilter === 'Contractor' ? 'active' : ''}`}
              onClick={() => { setRequesterTypeFilter('Contractor'); setSelectedRequester('ALL'); }}>Contractors ({requesterCounts.contractors})</button>
            <button type="button" className={`cal-filter-pill ${requesterTypeFilter === 'VIP' ? 'active' : ''}`}
              onClick={() => { setRequesterTypeFilter('VIP'); setSelectedRequester('ALL'); }}>VIPs ({requesterCounts.vips})</button>
            <button type="button" className={requesterTypeFilter === 'Secondee' ? 'cal-filter-pill active' : 'cal-filter-pill'}
              onClick={() => { setRequesterTypeFilter('Secondee'); setSelectedRequester('ALL'); }}>Secondees ({requesterCounts.secondees})</button>
          </div>
        </div>

        {/* Secondary Filter: Specific Individual Requester */}
        <div className="filter-block">
          <label htmlFor="requester-dropdown-select" className="filter-block-label">
            Specific Requester:
          </label>
          <select
            id="requester-dropdown-select"
            className="calendar-select requester-select"
            value={selectedRequester}
            onChange={(e) => setSelectedRequester(e.target.value)}
            aria-label="Filter by specific individual requester"
          >
            <option value="ALL">👤 All Individuals ({uniqueRequesters.length} staff)</option>
            {uniqueRequesters
              .filter((r) => requesterTypeFilter === 'ALL' || r.userType === requesterTypeFilter)
              .map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} ({r.userTypeLabel} • {r.count} request{r.count === 1 ? '' : 's'})
                </option>
              ))}
          </select>
        </div>

        {/* Flow Direction Filter (All, Out/Checkout, In/Return) */}
        <div className="filter-block">
          <label className="filter-block-label">Schedule Event:</label>
          <div className="calendar-type-pills">
            <button
              type="button"
              className={`cal-filter-pill ${eventTypeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('all')}
              title="Show both Outgoing and Incoming schedules"
            >
              All In & Out ({monthStats.total})
            </button>
            <button
              type="button"
              className={`cal-filter-pill incoming-pill ${eventTypeFilter === 'outgoing' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('outgoing')}
              title="Show equipment Checkouts and Departures"
            >
              {CHECKOUT_ARROW} Out / Checkout ({monthStats.outgoingCount})
            </button>
            <button
              type="button"
              className={`cal-filter-pill returning-pill ${eventTypeFilter === 'incoming' ? 'active' : ''}`}
              onClick={() => setEventTypeFilter('incoming')}
              title="Show equipment Returns and Check-ins"
            >
              {RETURN_ARROW} In / Return ({monthStats.incomingCount})
            </button>
          </div>
        </div>

        {/* Location Dropdown Filter */}
        {locations.length > 0 && (
          <div className="filter-block">
            <label htmlFor="location-dropdown-select" className="filter-block-label">
              Location:
            </label>
            <select
              id="location-dropdown-select"
              aria-label="Filter by destination location"
              className="calendar-select location-select"
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
            >
              <option value="ALL">📍 All Locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  📍 {loc}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Real-time search box */}
        <div className="filter-block search-block">
          <label className="filter-block-label">Keyword Search:</label>
          <div className="calendar-search-wrap">
            <span className="cal-search-icon">🔍</span>
            <input
              type="search"
              aria-label="Filter calendar events by requester, knox id, or laptop"
              className="calendar-search-input"
              placeholder="Filter requester, knox ID, laptop..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ── Active Filters Notification Pill ────────────────── */}
      {(requesterTypeFilter !== 'ALL' || selectedRequester !== 'ALL' || selectedLocation !== 'ALL' || searchFilter || eventTypeFilter !== 'all') && (
        <div className="calendar-active-filters-bar">
          <span className="active-filters-title">Active Filter:</span>
          {requesterTypeFilter !== 'ALL' && (
            <span className="filter-tag">
              Type: {requesterTypeFilter}
              <button type="button" onClick={() => setRequesterTypeFilter('ALL')}>×</button>
            </span>
          )}
          {selectedRequester !== 'ALL' && (
            <span className="filter-tag">
              Requester: 👤 {selectedRequester}
              <button type="button" onClick={() => setSelectedRequester('ALL')}>×</button>
            </span>
          )}
          {eventTypeFilter !== 'all' && (
            <span className="filter-tag">
              Flow: {eventTypeFilter === 'pickedup' ? 'Picked up' : eventTypeFilter === 'outgoing' ? `${CHECKOUT_ARROW} Out / Checkout` : `${RETURN_ARROW} In / Return`}
              <button type="button" onClick={() => setEventTypeFilter('all')}>×</button>
            </span>
          )}
          {selectedLocation !== 'ALL' && (
            <span className="filter-tag">
              Location: 📍 {selectedLocation}
              <button type="button" onClick={() => setSelectedLocation('ALL')}>×</button>
            </span>
          )}
          {searchFilter && (
            <span className="filter-tag">
              Query: &ldquo;{searchFilter}&rdquo;
              <button type="button" onClick={() => setSearchFilter('')}>×</button>
            </span>
          )}
          <button
            type="button"
            className="clear-all-filters-btn"
            onClick={() => {
              setRequesterTypeFilter('ALL');
              setSelectedRequester('ALL');
              setEventTypeFilter('all');
              setSelectedLocation('ALL');
              setSearchFilter('');
            }}
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* ── Month Overview Summary Bar ──────────────────────── */}
      <div className="calendar-stats-bar in-out-stats-bar">
        <div className="cal-stat-item">
          <span className="cal-stat-label">Month Total:</span>
          <strong className="cal-stat-val">{monthStats.total} schedule events</strong>
        </div>
        <div className="cal-stat-item incoming">
          <span className="cal-stat-badge incoming-badge">{CHECKOUT_ARROW} Out / Checkout</span>
          <strong className="cal-stat-val">{monthStats.outgoingCount} scheduled / departures</strong>
        </div>
        <div className="cal-stat-item returning">
          <span className="cal-stat-badge returning-badge">{RETURN_ARROW} In / Return</span>
          <strong className="cal-stat-val">{monthStats.incomingCount} scheduled / returns</strong>
        </div>
        {monthStats.overdueCount > 0 && (
          <div className="cal-stat-item overdue">
            <span className="cal-stat-badge overdue-badge">⚠️ Overdue</span>
            <strong className="cal-stat-val">{monthStats.overdueCount} delayed returns</strong>
          </div>
        )}
        <div className="cal-stat-item requester-mix">
          <span className="cal-stat-label">Requester Mix:</span>
          <span className="requester-mix-pill traveler-mix">
            💼 {monthStats.requesters.travelers} Business Traveler
          </span>
          <span className="requester-mix-pill employee-mix">
            🏢 {monthStats.requesters.employees} SPE Employee / {monthStats.requesters.contractors} Contractor / {monthStats.requesters.vips} VIP / {monthStats.requesters.secondees} Secondee
          </span>
        </div>
      </div>

      <CalendarMonthGrid days={calendarDays} today={today} showBorrower onOpenDay={handleOpenDay} getEvents={(date) => {
        const { outgoing, incoming, pickedUp } = byDate.get(date);
        return {
          outgoing: eventTypeFilter === 'all' || eventTypeFilter === 'outgoing' ? outgoing : [],
          incoming: eventTypeFilter === 'all' || eventTypeFilter === 'incoming' ? incoming : [],
          pickedUp: eventTypeFilter === 'all' || eventTypeFilter === 'pickedup' ? pickedUp : [],
        };
      }} />

      {/* ── Day Detail Modal Dialog ─────────────────────────── */}
      {selectedDayData && (
        <Modal
          open={Boolean(selectedDayData) && !editingLoanId}
          size="wide"
          className="in-out-day-modal"
          onClose={() => setSelectedDayData(null)}
        >
          <header className="day-modal-header">
            <h2 className="day-modal-title">{formatDayTitle(selectedDayData.dateStr)}</h2>
            <CalendarDayFilters options={dayOptions} value={dayModalFilter} onChange={setDayModalFilter} />
          </header>

          <div className="day-modal-toolbar">
            <CalendarVisibilityFilters hideReturned={hideReturned} setHideReturned={setHideReturned} hidePickedUp={hidePickedUp} setHidePickedUp={setHidePickedUp} />
            <div className="day-modal-toolbar-actions">
              {dayModalEditItems.map((loan, index) => {
                const person = loan.assignee && loan.assignee !== 'Unknown Staff' ? loan.assignee : loan.knoxId || `Schedule ${index + 1}`;
                return (
                  <button
                    key={`day-edit-${loan.id}`}
                    type="button"
                    className="button small-btn ghost calendar-edit-action"
                    title={`Edit schedule for ${person}${loan.knoxId ? ` (${loan.knoxId})` : ''}`}
                    aria-label={`Edit schedule for ${person}${loan.knoxId ? ` (${loan.knoxId})` : ''}`}
                    onClick={() => onEditLoan(loan.id)}
                  >
                    ✎ Edit {person}
                  </button>
                );
              })}
              {onRecordLoan && <button type="button" className="button small-btn" onClick={() => { const date = selectedDayData.dateStr; setSelectedDayData(null); onRecordLoan(date); }}>+ Add Schedule</button>}
            </div>
          </div>

          <div className="day-modal-content-stream">
            {!hidePickedUp && (dayModalFilter === 'all' || dayModalFilter === 'pickedup') && (
              <CalendarDayScheduleTable title="Picked up" kind="pickup" records={selectedDayData.pickedUp}
                showBorrower showEdit={false} onEdit={onEditLoan} />
            )}
            {(dayModalFilter === 'all' || dayModalFilter === 'outgoing') && (
              <CalendarDayScheduleTable title="Outgoing checkouts" kind="checkout" records={selectedDayData.outgoing}
                showBorrower showEdit={false} onEdit={onEditLoan}
                onPickup={onPickupLoan && ((id) => { onPickupLoan(id, todayIso()); setSelectedDayData(null); })} />
            )}
            {(dayModalFilter === 'all' || dayModalFilter === 'incoming') && (
              <CalendarDayScheduleTable title="Incoming returns" kind="return" records={selectedDayData.incoming}
                showBorrower showEdit={false} onEdit={onEditLoan}
                onReturn={onReturnLoan && ((loan) => { setSelectedDayData(null); onReturnLoan(loan); })} />
            )}
            {!dayOptions.find(({ key }) => key === dayModalFilter)?.count && <p className="empty">No schedules match this view.</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

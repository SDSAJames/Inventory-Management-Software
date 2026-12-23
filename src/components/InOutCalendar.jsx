import CalendarMonthGrid from './CalendarMonthGrid';
import CalendarDayFilters from './CalendarDayFilters';
import CalendarDayScheduleTable from './CalendarDayScheduleTable';
import { enrichCustodyRecords } from '../lib/custodyRecords';
import CalendarNavigation from './CalendarNavigation';
import { indexInOutSchedule, scheduleForDay, filterCalendarRecords } from '../lib/inOutSchedule.js';
import CalendarVisibilityFilters from './CalendarVisibilityFilters';
import { useCalendarVisibility } from '../hooks/useCalendarVisibility.js';
import { useState, useMemo } from 'react';
import { todayIso } from "../lib/utils";
import { getLoanEndDate } from "../lib/loanEquipment";
import Modal from './Modal';
import { CHECKOUT_ARROW, RETURN_ARROW, calendarMonthPrefix, formatCalendarDayTitle as formatDayTitle } from '../lib/calendarDates.js';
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
  const uniqueRequesters = useMemo(() => {
    const map = new Map();
    enrichedLoans.forEach((l) => {
      const name = l.assignee.trim();
      if (!name) return;
      if (!map.has(name)) {
        map.set(name, {
          name,
          knoxId: l.knoxId || '',
          department: l.department || '',
          userType: l.userType,
          userTypeLabel: l.userTypeLabel,
          count: 0,
        });
      }
      map.get(name).count += 1;
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [enrichedLoans]);

  // Distinct counts for filter badges
  const requesterCounts = useMemo(() => {
    let travelerCount = 0;
    let employeeCount = 0;
    let contractorCount = 0;
    let vipCount = 0, secondeeCount = 0;
    enrichedLoans.forEach((l) => {
      if (l.isTraveler) travelerCount += 1;
      else if (l.userType === 'Contractor') contractorCount += 1;
      else if (l.userType === 'VIP') vipCount += 1;
      else if (l.userType === 'Secondee') secondeeCount += 1;
      else employeeCount += 1;
    });
    return {
      all: enrichedLoans.length,
      travelers: travelerCount,
      employees: employeeCount,
      contractors: contractorCount,
      vips: vipCount, secondees: secondeeCount,
    };
  }, [enrichedLoans]);

  /* ── 4. Unified Filtering Function ─────────────────────────── */
  const matchesFilters = (loan) => {
    // Requester Type filter
    if (requesterTypeFilter !== 'ALL') {
      if (loan.userType !== requesterTypeFilter) return false;
    }

    // Specific Requester individual filter
    if (selectedRequester !== 'ALL') {
      if (loan.assignee.toLowerCase() !== selectedRequester.toLowerCase()) return false;
    }

    // Location filter
    if (selectedLocation !== 'ALL') {
      if (loan.location !== selectedLocation) return false;
    }

    // Search query filter
    const query = searchFilter.toLowerCase().trim();
    if (query) {
      const match =
        String(loan.assignee || '').toLowerCase().includes(query) ||
        String(loan.knoxId || '').toLowerCase().includes(query) ||
        String(loan.assetCode || '').toLowerCase().includes(query) ||
        String(loan.location || '').toLowerCase().includes(query) ||
        String(loan.department || '').toLowerCase().includes(query) ||
        String(loan.userTypeLabel || '').toLowerCase().includes(query);
      if (!match) return false;
    }

    return true;
  };

  /* ── 5. Index Outgoing & Incoming events by Date ────────────── */
  const scheduleIndex = useMemo(() => indexInOutSchedule(filterCalendarRecords(enrichedLoans, hideReturned), { hidePickedUp }), [enrichedLoans, hideReturned, hidePickedUp]);
  const { outgoingByDate, incomingByDate, pickedUpByDate } = scheduleIndex;
  const selectedDayData = selectedDay ? scheduleForDay(scheduleIndex, selectedDay.dateStr, matchesFilters) : null;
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


  /* ── 7. Monthly Summary Metrics ─────────────────────────────── */
  const monthStats = useMemo(() => {
    const prefix = calendarMonthPrefix(currentYear, currentMonth);
    let outgoingCount = 0;
    let incomingCount = 0;
    let overdueCount = 0;
    let completedReturns = 0;
    let travelerEvents = 0;
    let employeeEvents = 0;
    let contractorEvents = 0;
    let vipEvents = 0, secondeeEvents = 0;

    outgoingByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        const filtered = list.filter(matchesFilters);
        outgoingCount += filtered.length;
        filtered.forEach((l) => {
          if (l.isTraveler) travelerEvents += 1;
          else if (l.userType === 'Contractor') contractorEvents += 1; else if (l.userType === 'VIP') vipEvents += 1; else if (l.userType === 'Secondee') secondeeEvents += 1; else employeeEvents += 1;
        });
      }
    });

    let pickedUpCount = 0;
    pickedUpByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        const filtered = list.filter(matchesFilters);
        pickedUpCount += filtered.length;
        filtered.forEach((loan) => { if (loan.isTraveler) travelerEvents += 1; else if (loan.userType === 'Contractor') contractorEvents += 1; else if (loan.userType === 'VIP') vipEvents += 1; else if (loan.userType === 'Secondee') secondeeEvents += 1; else employeeEvents += 1; });
      }
    });

    incomingByDate.forEach((list, dateStr) => {
      if (dateStr.startsWith(prefix)) {
        const filtered = list.filter(matchesFilters);
        incomingCount += filtered.length;
        filtered.forEach((l) => {
          if (l.isOverdue) overdueCount += 1;
          if (l.isReturned) completedReturns += 1;
          if (l.isTraveler) travelerEvents += 1;
          else if (l.userType === 'Contractor') contractorEvents += 1; else if (l.userType === 'VIP') vipEvents += 1; else if (l.userType === 'Secondee') secondeeEvents += 1; else employeeEvents += 1;
        });
      }
    });

    return {
      outgoingCount,
      incomingCount,
      overdueCount,
      completedReturns,
      travelerEvents,
      employeeEvents,
      contractorEvents,
      vipEvents, secondeeEvents,
      total: outgoingCount + incomingCount + pickedUpCount,
      pickedUpCount,
    };
  }, [currentYear, currentMonth, outgoingByDate, incomingByDate, pickedUpByDate, requesterTypeFilter, selectedRequester, selectedLocation, searchFilter]);

  /* ── 8. Open Day Detail Modal ───────────────────────────────── */
  const handleOpenDay = (dateStr) => {
    setSelectedDayData({ dateStr });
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
            💼 {monthStats.travelerEvents} Business Traveler
          </span>
          <span className="requester-mix-pill employee-mix">
            🏢 {monthStats.employeeEvents} SPE Employee / {monthStats.contractorEvents} Contractor / {monthStats.vipEvents} VIP / {monthStats.secondeeEvents} Secondee
          </span>
        </div>
      </div>

      <CalendarMonthGrid days={calendarDays} today={today} showBorrower onOpenDay={handleOpenDay} getEvents={(date) => {
        const { outgoing, incoming, pickedUp } = scheduleForDay(scheduleIndex, date, matchesFilters);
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

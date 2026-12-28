# StarPlus Energy Asset Management System — Patch Notes & Changelog

All notable changes, architectural updates, and state engine revisions for the **StarPlus Energy Asset Management System (SPE-AMS)** are documented in this file.

This file is generated from [`src/data/patchHistory.js`](src/data/patchHistory.js). Update that release history and `package.json`, then run `npm run docs:sync`.

The project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.44.3] — 2026-12-28

### Responsive Assignment Columns

Assignments & Pickups fits columns to visible content and shares extra space across the table. Return and Undo stay side by side in Unreturned, even on smaller screens.

---

## [1.44.2] — 2026-12-28

### Wider Knox ID Column

Assignments & Pickups gives Knox IDs more room and adjusts the column to the longest matching ID. You can still drag the header edge to set your own width.

---

## [1.44.1] — 2026-12-28

### Faster Inventory Updates and Accurate Partial Returns

Large imports, inventory refreshes and calendar filters reuse matching records. Returning a monitor alone keeps the unchecked laptop with its borrower and preserves its ownership history.

#### Highlights
- Asset and loan previews share spreadsheet handling and resolve equipment regardless of file order.
- Transfers and two-way swaps use the same item picker. Swaps keep unselected equipment with its owner.
- Pickup keeps the registered PC number. Reverting a pickup releases the laptop and monitors while preserving subsequent handovers.

---

## [1.44.0] — 2026-12-23

### Secondee Loans and Partial Returns

Loan two monitors to a secondee, record the pickup hour and minute, and select or clear all returned items. Partial returns split immediately. Remaining items enter Unreturned only after their due date.

---

## [1.43.2] — 2026-12-23

### Ready List Based on Pickup Readiness

Ready shows pending pickups marked ready, regardless of equipment location or whether a laptop has been assigned.

---

## [1.43.1] — 2026-12-23

### Scheduled Pickup Controls in Ready

Use the Scheduled columns and pickup controls in Ready. Open unscheduled laptops directly from their Asset button.

---

## [1.43.0] — 2026-12-22

### Ready Laptops in IT Cabinet

Find all IT Cabinet laptops in Ready beside Scheduled. Marking a pickup ready moves its registered laptop to IT Cabinet.

---

## [1.42.1] — 2026-12-22

### More Space in Asset Filter Menus

Add padding, clearer selection highlights, and room for long options in the Category and Status menus in Assets and MES.

---

## [1.42.0] — 2026-12-22

### In Cabinet Pickup List

The first tab in Assignments & Pickups shows scheduled equipment marked ready. Confirm pickup or turn off Ready to remove a record from In Cabinet.

---

## [1.41.2] — 2026-12-22

### Compact Category and Status Headers

Open the dropdown directly from the Category or Status heading in Assets and MES. The selected value replaces the heading, and the adjacent arrow sorts the column.

---

## [1.41.1] — 2026-12-21

### Responsive Workspace and Record Forms

Use the Menu button on phones and tablets. On phones, switch assignment views with the record selector and see the borrower beside the row actions.

#### Highlights
- Overview charts, calendars, filters, and page controls adjust to the available space.
- Asset and loan forms reflow on smaller screens. Expanded assignment details stay in view while you scroll across the sheet.
- Backup, directory, and account controls fit narrower windows.

---

## [1.41.0] — 2026-12-18

### Browse Backup Folders and Delete Backup Files

Browse server folders or type a backup destination. Use Edit to delete a selected daily backup file after confirming its path.

---

## [1.40.0] — 2026-12-17

### Daily Backup Settings

Enable or disable daily database backups and choose their server folder from Backup & Restore.

---

## [1.39.0] — 2026-12-17

### Daily Database Backup Files

Save a full SQLite backup once per server-local day. Backup & Restore lists each saved file with its timestamp, server path, and size.

---

## [1.38.7] — 2026-12-17

### Fit Overview Asset Number and Location Columns

Size Asset number and Location to the visible contents and give the remaining width to Latest change.

---

## [1.38.6] — 2026-12-16

### Cover Scrolling Rows and Remove Overview Panel Padding

Cover scrolling rows at the top edge of sticky headers and remove the outer padding from the Overview records panel.

---

## [1.38.5] — 2026-12-16

### Pin List Headers and Expand Overview Records

Keep list table headers visible above scrolling rows across the app. Fill the Overview records panel and let Latest change use the remaining width.

---

## [1.38.4] — 2026-12-16

### Keep Assignment Table Headers Visible

Keep column headers visible while scrolling through the Assignments & Pickups table.

---

## [1.38.3] — 2026-12-14

### Restore Rows per Page for Assignments

Restore the Rows per page selector in Assignments & Pickups with choices of 10, 15, 20, and 30. Changing the size returns the table to page one.

---

## [1.38.2] — 2026-12-11

### Simplify Calendar Direction Filters

Remove the extra colored dots beside the checkout and return filter arrows in both calendar views.

---

## [1.38.1] — 2026-12-11

### Consistent Calendar Arrows and Traveler Badges

Label business travelers BZTR in the calendar and use the same checkout and return arrows in the grid, filters, and monthly summaries.

---

## [1.38.0] — 2026-12-11

### Suggest the Next Asset Number by Category

Prefill Add asset with the next available number in the selected category. Keep manually entered numbers and show save conflicts in the form.

---

## [1.37.5] — 2026-12-10

### Compact Overview Quick Actions

Reduce the vertical padding inside Overview quick-action buttons and tighten the spacing above the row.

---

## [1.37.4] — 2026-12-10

### Keep Equipment in Custody After Partial Transfers

Preserve the sender’s remaining assigned or loaned equipment when splitting a transfer, including equipment stored in older records. Remove the black click outline from Overview charts.

---

## [1.37.3] — 2026-12-10

### Simplify Asset Register Filters

Move category selection into the dropdowns for Assets and MES. Show the active Category and Status choices, keep category counts, and make both filters available beside search in MES Location view.

---

## [1.37.2] — 2026-12-09

### Compact Workspace and Shared Schedule Tables

Use compact spreadsheet tables in both calendars, prefill new schedules from a selected day, and return to that day after editing. Group asset search and column controls, improve keyboard navigation, and share route definitions, pickup components, and SQLite schema setup.

---

## [1.37.1] — 2026-12-09

### Keep Directory Button Labels Together

Keep + Add and other Directory card button labels on a single line.

---

## [1.37.0] — 2026-12-09

### Filter Assets from Column Headers

Add Category and Status filter dropdowns to the asset register headers. Align assignment tabs and actions on one toolbar row when space allows.

---

## [1.36.1] — 2026-12-09

### Move Assignment Help to the Page Title

Show the Assignments & Pickups explanation when hovering over the page title.

---

## [1.36.0] — 2026-12-09

### Choose Asset Register Columns

Show serial numbers and let users choose visible columns in the asset registers. Keep the category menu scrollable within one row and fit date inputs inside the Asset Details form.

---

## [1.35.2] — 2026-12-09

### Space Pagination Buttons

Add matching space between First and Previous and between Next and Last across the shared pagination controls.

---

## [1.35.1] — 2026-12-09

### Compact Tables and Asset Mix Filtering

Fit data tables to their contents and show matching assets when an Asset Mix category is selected in Overview.

---

## [1.35.0] — 2026-12-09

### Resize Columns Across Data Tables

Extend column resizing to asset and traveler tables, calendar day grids, administrative history, and import previews. Tighten Action and Ready in Assignments & Pickups.

---

## [1.34.0] — 2026-12-09

### Adjust Assignment Column Widths

Resize Assignments & Pickups columns by dragging their header borders. Keep PC and monitor requests on one line.

---

## [1.33.1] — 2026-12-09

### Track Outstanding Equipment After Transfers

Track overdue or partially returned equipment under the transfer recipient. Copy equipment requests and accessory quantities to additional schedule cards.

---

## [1.33.0] — 2026-12-08

### Sort Business Traveler Lists

Sort the Business Travelers roster, follow-up, and reminder lists by clicking column headers. Hide Department for contractors to make room for their IP address.

---

## [1.32.2] — 2026-12-08

### Keep Loan Schedule Dates Together

Keep Start and Due date side by side or stacked in one column in create and edit forms, including additional schedule cards.

---

## [1.32.1] — 2026-12-08

### Compact Employee Assignment Fields

Hide Due date for employees so Department and IP address fit with the assignment details on desktop. Hide Department for VIPs.

---

## [1.32.0] — 2026-12-08

### Schedule Multiple Employees

Add complete employee schedules from the same form used to schedule business travelers.

#### Highlights
- Copy the primary location, start date, and equipment requests into new employee cards.
- Give the IP address inputs enough room to show their full placeholders.

---

## [1.31.10] — 2026-12-04

### Distinguish Pickup and Equipment Options

Put labels before their checkboxes in the loan editor and use tinted borders to distinguish pickup and equipment options.

---

## [1.31.9] — 2026-12-04

### Center and Reorganize the Loan Editor

Center the loan editor vertically and arrange its fields in two compact desktop rows.

#### Highlights
- Place Picked up alongside the equipment requests.
- Group borrower details, dates, rental location and IP address below.

---

## [1.31.8] — 2026-12-04

### Narrower Loan Edit Dialog

Size the edit dialog to the compact fields.

#### Highlights
- Use the narrower editor in Assignments & Pickups, Business Travelers and In & Out Calendar.

---

## [1.31.7] — 2026-12-04

### Align the Loan Editor Fields

Group identity, dates and pickup into predictable rows in the loan editor.

#### Highlights
- Keep the Picked up checkbox in the same spot in both states.
- Align Start and Due date and shorten the PC and monitor fields.

#### Assignment and loan editing

- Place equipment requests beside Assignee type and keep Start and Due date side by side.
- Keep the pickup timestamp beside the fixed checkbox when the row has room.
- Cap the PC and monitor search widths so equipment fields stay compact.

---

## [1.31.6] — 2026-12-04

### Pickup Checkbox and Compact Loan Editing

Show pickup status directly in the loan editor and fit timestamps and equipment fields into fewer rows.

#### Highlights
- Use Picked up to record or undo a pickup from the edit form.
- Keep accessory counts compact and center the dialog close icon.

#### Assignment and loan editing

- Show the editable pickup timestamp and Current time action when Picked up is checked.
- Undo both PC and monitor custody when a pickup is reverted through the edit form.
- Keep equipment request checkboxes beside their labels and give asset searches more space than quantity fields.
- Center the close icon in shared dialogs.

---

## [1.31.5] — 2026-12-04

### Shorter Forms and Pages

Use available width to show more controls and records with less vertical scrolling.

#### Highlights
- Widen entry dialogs and lay out fields in more columns when space allows.
- Page through long operational lists and release notes.

#### Compact layout

- Fit more fields on each row in asset, assignment, pickup, return, transfer and account forms.
- Use shorter calendar rows and arrange import and export cards side by side when space allows.
- Show shorter record pages while keeping all matching records available through page controls.

---

## [1.31.4] — 2026-12-03

### Fix Overlapping Text in Calendar Day Details

Align outgoing schedule status and pickup readiness with the Status heading in the In & Out Calendar.

#### Highlights
- Keep the status and readiness switch clear of the borrower name.
- Let long equipment labels wrap within their column.

#### In & Out Calendar

- Place the outgoing status and compact readiness switch in the Status column.
- Keep long equipment tags within their cell and allow horizontal scrolling on narrow displays.

---

## [1.31.3] — 2026-12-03

### Spreadsheet Style for Assignments & Pickups

Make assignment and pickup records easier to scan with tighter cells, light gridlines and fewer repeated labels.

#### Highlights
- Show pickup readiness with the switch alone in the Ready column.
- Use plain dates and display a sort arrow only on the sorted column.

#### Assignments & Pickups

- Narrow the Ready column and use the switch position to indicate pickup readiness.
- Use light gridlines and shorter rows. Show a dash where a timestamp is unavailable.
- Keep the pickup method and the list of outstanding items in the expanded row.
- Support keyboard controls for sorting and expanding records.

---

## [1.31.2] — 2026-12-02

### Compact Custody Tables and Return Summaries

Reduce whitespace in assignment tables and show only equipment quantities that were actually returned.

#### Highlights
- Use compact fixed-width columns for custody records.
- Hide zero and blank values from returned-equipment summaries.

#### Assignments & Pickups

- Tighten column widths and cell padding so assignment tables use less horizontal space.
- Keep table content readable with horizontal scrolling when the compact table exceeds the viewport.

#### Return Details

- Omit zero and blank quantities from the read-only returned-equipment summary while retaining zero values in the return form.

---

## [1.31.1] — 2026-12-02

### Reconcile Partial Returns and Fix All Records Columns

Keep returned equipment, outstanding items, asset ownership history and table columns consistent.

#### Highlights
- Convert older partial-return records into linked returned and unreturned records.
- Remove the duplicate Last modified column in All records.

#### Partial Returns

- On startup, back up and split legacy partial-return records that still contain both returned and outstanding equipment.
- Reconcile returned device ownership and add missing return history when the same borrower still holds the registered asset.
- Match returned asset tags without case sensitivity so a checked-in laptop or monitor is not left on the unreturned record.

#### Assignments & Pickups

- Render the Last modified column once in All records, keeping each row aligned with its header.

---

## [1.31.0] — 2026-12-02

### Delete Restore Points and Fork Partial Returns

Allow admins to remove selected restore points and immediately separate returned and outstanding items.

#### Highlights
- Delete restore points after confirmation.
- Keep the returned record and outstanding equipment record separate in the UI.

#### Backup & Restore

- Add a confirmed admin-only delete action for individual restore points.
- Record restore point deletion in the audit log.

#### Partial Returns

- Fork partial returns in the browser cache into a completed Returned record and a linked active or overdue record, matching the server split.
- Replace the temporary outstanding row with the persisted linked record after the server confirms the return.

---

## [1.30.0] — 2026-12-02

### Record Server Access for Forensic Review

Audit API requests with client and response details, and show recent activity to admins.

#### Highlights
- Record user, client IP, route, status, response time and browser agent for API requests.
- Review the latest access requests and recorded actions in User Management.

#### Security & User Management

- Record API request method, path, response status, duration, client IP, remote address and browser agent, including denied requests and login attempts.
- Show recent request and saved-action audit events to admins without storing request bodies, passwords or query strings.
- Keep the Last access date label tied to the most recent successful sign-in.

---

## [1.29.2] — 2026-12-02

### Label User Last Access Date

Label the recorded most recent sign-in timestamp as the user’s last access date.

#### Highlights
- Show Last access date in User Management.
- Clarify that the timestamp reflects the latest successful sign-in.

#### User Management

- Rename the Last sign in column to Last access date and clarify its sign-in timestamp meaning.

---

## [1.29.1] — 2026-12-02

### Unify Outstanding Equipment in Unreturned

Use one Unreturned tab for remaining equipment after partial returns and transfers.

#### Highlights
- Remove the redundant Return Residue tab.
- Keep all partial-return and partial-transfer residue together in Unreturned.

#### Assignments & Pickups

- Show one Unreturned tab for equipment remaining after partial returns or transfers.

---

## [1.29.0] — 2026-12-02

### Track Partial Return and Transfer Residue

Add a Return Residue tab and include partially transferred equipment in Unreturned.

#### Highlights
- Find remaining items after a partial return in Return Residue.
- Track partial-transfer source records in Unreturned.

#### Assignments & Pickups

- Add a Return Residue tab for active or overdue records that contain the items left after a partial return.
- Include active source records with linked partial-transfer events in Unreturned.
- Keep transfer links on partial-transfer source rows so residue remains traceable.

#### Overview

- Reset the asset table to page 1 when switching between location and dashboard filter views.

---

## [1.28.0] — 2026-12-02

### Show Last Modified in All Assignment Records

Add a sortable modification timestamp to the All records table in Assignments & Pickups.

#### Highlights
- See each record’s last saved change date and time.
- Mark legacy records without a saved timestamp as Not recorded.

#### Assignments & Pickups

- Add a sortable Last modified column to All records using each loan record’s saved activity timestamp.
- Display Not recorded when an older record has no modification timestamp.

---

## [1.28.0] — 2026-12-02

### Replace Date Segments on Focus

Select existing date input values on focus so new typing overwrites them immediately.

#### Highlights
- Overwrite month, day, year and time segments by typing.
- Apply the same behavior to transfer date/time entry.

#### Date Entry

- Select the focused date/time segment contents to make replacement typing direct and predictable.

---

## [1.28.0] — 2026-12-02

### Clarify Transfer Dates and Equipment Change History

Allow direct transfer date entry and show individual equipment changes in Overview activity.

#### Highlights
- Type transfer date/time as MM/DD/YYYY HH:mm.
- Show equipment differences as named values such as Keyboard: 0 → 1.

#### Transfer and Overview

- Add a visible manual date/time field to equipment transfers and retain the date picker.
- Expand equipment JSON activity into individual labeled changes, preserving zero values and avoiding raw JSON summaries.

---

## [1.27.7] — 2026-12-01

### Drill into Asset Locations and Standardize Asset Dates

Filter Overview assets by clicked location and use the shared date controls in asset details.

#### Highlights
- Click a location to list its assets.
- Use matching date fields for issue, purchase and warranty dates.

#### Overview and Asset Details

- Make location chart segments and legend entries filter the Overview asset table, with an option to clear the selection.
- Carry selected locations into the full asset register.
- Replace free-text purchase and warranty dates with the shared date input used for issue dates.

---

## [1.27.6] — 2026-12-01

### Improve Traveler Form Sections and Date Entry

Improve date segment visibility and distinguish traveler form sections.

#### Highlights
- Make month, day and year readable and editable.
- Copy Laptop/PC and Monitor request choices to added travelers.

#### Assignment Forms

- Correct date segment sizing and text color so the year is fully visible and editable.
- Add distinct backgrounds to the primary schedule and additional traveler cards.
- Remove user-type guidance from the Due date field label.
- Initialize new traveler forms with the primary Laptop/PC and Monitor request choices.

---

## [1.27.5] — 2026-12-01

### Move Additional Travelers After Primary Form

Place all added traveler cards after the primary traveler fields and keep Add user at the end.

#### Highlights
- Keep primary schedule fields together.
- Add more travelers after the complete primary assignment form.

#### Business Traveler Scheduling

- Move the additional traveler list and Add user control below the primary assignment, pickup, location, equipment and notes fields.

---

## [1.27.4] — 2026-12-01

### Place Add User After Traveler Forms

Move the Add user control below the complete additional traveler cards.

#### Highlights
- Keep the add action at the end of the traveler list.
- Leave each traveler’s schedule and equipment fields together.

#### Business Traveler Scheduling

- Position Add user after all additional traveler forms so it does not interrupt their fields.

---

## [1.27.3] — 2026-12-01

### Give Added Travelers Complete Schedule Forms

Provide each additional traveler with independent dates, pickup, location, and equipment fields.

#### Highlights
- Keep the copied schedule period and location as defaults.
- Choose equipment independently for each traveler.

#### Business Traveler Scheduling

- Show complete identity, date, pickup, location, equipment and notes fields for each additional traveler.
- Initialize each added traveler with the primary schedule location and date range while keeping equipment selection independent.
- Validate and save each traveler as a separate schedule record.

---

## [1.27.2] — 2026-12-01

### Add Shared-Trip Business Traveler Schedules

Add additional business traveler schedules that reuse the main traveler’s location and date period.

#### Highlights
- Add traveler users from the assignment or loan form.
- Hide Department for Business travelers.

#### Business Traveler Scheduling

- Add additional business travelers with the same location and scheduled start and due dates as the primary form.
- Save each additional traveler as a separate schedule with independent identity and no duplicated equipment assignment.
- Hide Department when Business traveler is selected.

---

## [1.27.1] — 2026-12-01

### Standardize Keyboard-Friendly Date Fields

Make date entry consistent across the app, with month, day and year in predictable Tab order.

#### Highlights
- Tab through month, day, year, then time when present.
- Prefill the current year in blank date fields, including equipment transfers.

#### Date Entry

- Replace locale-dependent date segments with shared month / day / year fields and retain the native calendar picker.
- Use the same date control for scheduled due dates, transfer windows, assignments, returns and asset forms.
- Show the current year in blank date fields without saving an incomplete date.

---

## [1.27.0] — 2026-11-30

### Add VIP Custody and Laptop Variant Search

Add VIP loans without a Knox ID, clarify employee-only departments, and include laptop subtypes in assignment search.

#### Highlights
- Make Knox ID optional for VIPs and include VIPs in calendar filtering.
- Disable Department for non-Employees.
- Update laptop and monitor locations on pickup and find Laptop subtype assets such as SPE-0037A in assignment pickers.

#### Assignments & Pickups

- Add VIP as a dated loan borrower type; Knox ID is optional in create, edit and transfer flows.
- Keep Department visible but disabled for Business traveler, Contractor and VIP records; only Employee records can save a department.
- Match Laptop category variants in asset pickers and device validation so specific laptop types remain searchable.
- Preserve VIP borrower identity in spreadsheet exports and provide a VIP filter in In & Out Calendar.
- Update every registered device in a pickup, including the monitor, to the owner location using case-insensitive asset matching.

---

## [1.26.1] — 2026-11-25

### Track Edited Custody and Employee Departments

Record owner changes for active laptop and monitor custody and restrict departments to employees.

#### Highlights
- Log owner changes from active-loan edits and pickup reversals.
- Show and save departments only for Employee records.

#### Asset Custody

- Write ownership-history events when editing the owner of active custody, including its registered monitor; retain return and pickup-reversal events.
- Restrict department values to Employee assignments in create, edit, and pickup flows, with server-side enforcement.

---

## [1.26.0] — 2026-11-24

### Search Swap Users and Refine Custody Actions

Find active swap partners quickly and improve the expanded custody action layout.

#### Highlights
- Search active users by name, Knox ID, or type.
- Keep action buttons aligned and readable in expanded records.

#### Assignments & Pickups

- Replace the long active-user dropdown in equipment swaps with a searchable, selectable result list.
- Place expanded custody actions on a dedicated wrapping row so labels remain readable.

---

## [1.25.0] — 2026-11-24

### Add Two-Way Equipment Swap

Swap selected equipment between two active users while each keeps unselected items.

#### Highlights
- Choose items independently for each user.
- Update both custody records and ownership history together.

#### Assignments & Pickups

- Add a Swap equipment action for active custody records, supporting selected devices and accessory quantities in both directions.
- Keep unselected equipment with its current user and record a shared swap reference in both custody notes.

---

## [1.24.29] — 2026-11-24

### Restore Day Details and Follow Owner Location

Return to the selected day after editing a schedule and place handed-over assets with their owner.

#### Highlights
- Keep the daily schedule open behind its edit form.
- Set assigned and loaned asset locations to the owner’s department at handover.

#### In & Out Calendar

- Preserve the selected day while opening a schedule editor, then restore its daily details when the editor closes.

#### Asset Custody

- Update laptop, monitor, and directly assigned asset locations to the owner’s department when available, using the rental or selected location as a fallback.
- Keep rental location on the schedule record while assets move to their owner’s department location at handover.

---

## [1.24.28] — 2026-11-20

### Move Schedule Editing to Day Toolbar

Place per-schedule edit controls beside the day visibility toggles for easier access.

#### Highlights
- Identify each edit button by its schedule owner.
- Keep Add Schedule in the same toolbar row.

#### In & Out Calendar

- Move the visible schedule edit actions out of the horizontally scrolling table and into the toolbar beside Hide picked up and Hide returned.
- Label each edit action with the associated person or Knox ID and keep Add Schedule with the toolbar actions.

---

## [1.24.27] — 2026-11-20

### Fix Blank Calendar Details

Fix the Equipment row renderer so opening a calendar day no longer crashes.

#### Highlights
- Keep asset and accessory entries renderable in the combined Equipment cell.

#### In & Out Calendar

- Return Equipment entries in the key/value pair shape consumed by schedule rows.

---

## [1.24.26] — 2026-11-20

### Compact Calendar Equipment Columns

Move asset details into Equipment, reduce table width, and standardize row typography.

#### Highlights
- Show asset number and model alongside equipment details.
- Use consistent compact text across the schedule rows.

#### In & Out Calendar

- Remove the separate Asset column and include its number and model as an Asset tag in Equipment.
- Reduce table minimum widths and cell spacing after consolidating columns.
- Use consistent 12px typography for table row data and equipment tags.

---

## [1.24.25] — 2026-11-20

### Simplify Calendar Schedule Details

Hide empty schedule sections, remove redundant incoming status and asset tags, and make edit actions easier to see.

#### Highlights
- Keep the Incoming table focused on useful fields.
- Use a clear outlined Edit Schedule button.

#### In & Out Calendar

- Do not render empty Outgoing, Incoming, or Picked up sections.
- Remove the blank Status column from incoming rows and show only Overdue or Returned badges beside the due date.
- Omit equipment tags that duplicate the asset number already displayed in its own column.
- Style Edit Schedule as a compact outlined button aligned in its action cell.

---

## [1.24.24] — 2026-11-20

### Align Calendar Actions and Close Control

Align row actions with the Actions column and refine the day-detail close button.

#### Highlights
- Position row actions at the start of their table cell.
- Use a compact square close control with clear hover feedback.

#### In & Out Calendar

- Align schedule action buttons with the Actions column instead of shifting them to the right.
- Restyle the selected-day close control and reserve header space so it does not overlap filters.

---

## [1.24.23] — 2026-11-20

### Align Compact Calendar Details

Keep every incoming schedule field aligned in one table row and remove the descriptive calendar subtitle.

#### Highlights
- Align asset, location, due date, equipment, and actions with their headers.
- Reduce vertical space above the calendar.

#### In & Out Calendar

- Keep all schedule fields on one aligned grid row, including returned-date details.
- Remove the explanatory subtitle beneath the calendar page title for a more compact layout.

---

## [1.24.22] — 2026-11-20

### Streamline In & Out Calendar

Remove summary cards, make schedule rows open their edit form, and omit the redundant Due Today status.

#### Highlights
- Give the calendar more room by removing top KPI cards.
- Open schedules from the row while preserving the Edit Schedule action.

#### In & Out Calendar

- Remove the top summary cards from the calendar page.
- Open a schedule’s edit form when its table row is clicked or keyboard activated; keep row action buttons independent.
- Omit Due Today from incoming rows because the selected date already shows that context.

---

## [1.24.21] — 2026-11-20

### Remove Redundant Due-Today Status

Avoid repeating the selected day as a Due Today status in In & Out calendar rows.

#### Highlights
- Keep Overdue and Returned statuses visible.
- Use the day heading to convey that equipment is due today.

#### In & Out Calendar

- Omit the Due Today status from incoming calendar rows because the selected date already provides that context.

---

## [1.24.20] — 2026-11-20

### Expanded Calendar Table Columns

Show borrower identity and due dates in dedicated calendar columns and widen the detail window.

#### Highlights
- Separate name, Knox ID, borrower type, and department.
- Give the day-detail modal more room for the expanded table.

#### In & Out Calendar

- Display Name, Knox ID, Borrower, Department, Status, Asset, Location, and Due date as separate columns.
- Widen the selected-day dialog and allow horizontal scrolling when the viewport cannot fit every table column.

---

## [1.24.19] — 2026-11-20

### Remove Repeated Calendar Row Labels

Make calendar details read like a compact table by removing repeated labels and aligning row actions.

#### Highlights
- Use column headers instead of repeating labels in every row.
- Align Edit and Return actions in a fixed column.

#### In & Out Calendar

- Remove repeated asset, location, date, and equipment labels and hide redundant requester-type badges in day rows.
- Align row actions and remove the overdue explanatory text already conveyed by the status column.

---

## [1.24.18] — 2026-11-20

### Version Dropdown and Calendar Table Rows

Choose patch-history versions from a compact dropdown and scan calendar day schedules in aligned table rows.

#### Highlights
- Replace crowded version chips with one dropdown.
- Add shared column headings and aligned schedule fields in calendar day details.

#### Release History and Calendar

- Show unique release versions in dropdowns on the Patch History page and release notes modal.
- Display In & Out day schedule contents under Person, Status, Asset, Location, Dates, Equipment, and Actions columns.

---

## [1.24.17] — 2026-11-20

### Spreadsheet-Style Calendar Details

Align calendar schedule details into compact table-like rows.

#### Highlights
- Line up person, asset, location, and date information.
- Reduce card padding and repeated visual framing.

#### In & Out Calendar

- Display selected-day schedule contents as compact, aligned rows for spreadsheet-like scanning.

---

## [1.24.16] — 2026-11-20

### Show Calendar Schedule Action in Day Details

Place Add Schedule in the In & Out selected-day details where it is easy to find.

#### Highlights
- Show the action inside the open day dialog.
- Keep it visible when the selected date already has schedules.

#### In & Out Calendar

- Move Add Schedule from the calendar toolbar into selected-day details so it is visible alongside that date’s schedule contents.

---

## [1.24.15] — 2026-11-20

### Add Schedules from Calendar Days

Start a traveler or In & Out schedule directly from any selected calendar day.

#### Highlights
- Add schedule actions to calendar day details.
- Open schedule creation without leaving the calendar.

#### Calendar Scheduling

- Make the Schedule Traveler action available on populated and empty Business Travelers dates.
- Add an Add Schedule action to In & Out calendar day details.

---

## [1.24.14] — 2026-11-20

### Remember In & Out Calendar Filters

The In & Out Calendar remembers its visibility toggles in the browser.

#### Highlights
- Keep Hide returned and Hide picked up choices after reload.
- Store In & Out preferences separately from Business Travelers.

#### In & Out Calendar

- Persist Hide returned and Hide picked up choices in local browser storage for the In & Out Calendar.

---

## [1.24.13] — 2026-11-20

### Compact Calendar Details and Saved Filters

Calendar day details use less space, and Business Travelers visibility toggles persist in the browser.

#### Highlights
- Reduce repeated labels in calendar day details.
- Remember Hide returned and Hide picked up choices on Business Travelers.

#### Calendar

- Tighten calendar day detail rows and remove repeated field labels for a more compact view.
- Persist Business Travelers Hide returned and Hide picked up settings in local browser storage.

---

## [1.24.12] — 2026-11-20

### Split Partial Return Records

Separate checked-in equipment from outstanding equipment after partial returns, with links between the records.

#### Highlights
- Show received items on a completed Returned record.
- Keep outstanding items on a linked active or overdue record.

#### Partial Returns

- Split partial loan returns into a completed record for received equipment and a follow-up record for items still held.
- Preserve return links through API responses, exports, and database restores.
- Apply the same split when a registered device is checked into IT custody from asset ownership actions.

---

## [1.24.11] — 2026-11-20

### Linked Partial Transfer Records

Split partial equipment transfers into a closed transfer record and a remaining source loan, linked to the recipient record.

#### Highlights
- Keep remaining equipment on the original owner’s active loan.
- Track transferred items through linked source, transfer, and recipient records.

#### Equipment Transfers

- Create an archived Transferred record for the selected equipment when only part of a loan is transferred.
- Keep the source loan active with its remaining equipment and link the transfer record to the recipient custody record.
- Expose transfer lineage in loan records so each device can be traced through successive owners.

---

## [1.24.10] — 2026-11-19

### Aligned Return Controls

Keep returned asset number inputs on the same row as their selection controls and give accessory names more room.

#### Highlights
- Align the device checkbox, label, and asset input in one row.
- Use a compact count field for accessory quantities.

#### Return Forms

- Keep the laptop and monitor checkboxes, labels, and asset number inputs aligned on a single row.
- Give accessory names more width and size quantity inputs for the usual one-digit counts.

---

## [1.24.9] — 2026-11-19

### Compact Return Item Layout

Return devices and accessories use full-width rows in a more compact, easy-to-scan layout.

#### Highlights
- Give each return item its own full-width row.
- Keep the returned checkbox and quantity field aligned for quick review.

#### Return Forms

- Display device and accessory return controls as compact full-width rows, with a responsive stacked layout on narrow screens.

---

## [1.24.8] — 2026-11-19

### Reliable Knox Clipboard and Return Selection

Copy Knox ID lists reliably, review overdue traveler equipment, and mark each returned item clearly.

#### Highlights
- Copy Knox IDs in the requested semicolon list format from Overdue Only.
- Select returned items and identify outstanding registered devices by asset number.

#### Knox ID Clipboard

- Use the Clipboard API when available and a selected-text fallback when it is not.
- Copy a semicolon-separated Knox ID list from the Business Travelers Overdue Only view.

#### Return Tracking

- Select returned devices and accessories with checkboxes; adjust returned accessory quantities as needed.
- Show registered asset numbers alongside missing laptop and monitor labels.

---

## [1.24.5] — 2026-11-19

### Returned Sorting and Transfer Location

The Returned tab starts with the latest return, and equipment transfers let you choose the new location.

#### Highlights
- Sort returned records by return date, newest first.
- Set a destination location when transferring equipment during pickup.

#### Returned Records

- Default the Returned tab to return date descending while preserving each tab’s own initial sorting.

#### Equipment Transfers

- Choose a Directory location or type a new one when transferring equipment from the pickup table.
- Save the destination location to the recipient record and transferred registered assets.

---

## [1.24.4] — 2026-11-18

### Easier Category Browsing and Page Navigation

Long category menus now continue on another line when needed. First and Last buttons let you jump to either end of a paged list.

#### Highlights
- See more categories without horizontal scrolling.
- Jump straight to the first or last page.

#### Asset Categories

- When category buttons do not fit beside the selected-row count, they wrap onto another line so the full menu stays visible.

#### Page Navigation

- Use First or Last to move directly to the beginning or end of asset and location lists.

---

## [1.24.2] — 2026-11-18

### Compact Register Category Row

Keep category filters beside the selected-row count with tighter spacing for compact register headers.

#### Highlights
- Keep the category menu and selected-row count on one compact row.
- Allow category choices to scroll within the available width on small screens.

#### Register Layout

- Tighten category tab spacing and let the category menu scroll horizontally within the selected-row line.
- Keep the row count readable while preserving access to every category on compact screens.

---

## [1.24.1] — 2026-11-17

### Knox Identity & Compact Register Header

Use Knox ID as the account identity, restrict operator self-service to passwords and compact the asset category menu.

#### Highlights
- Use one Knox ID field for account identity.
- Allow operators to change only their own password.
- Place category choices beside the selected-row count.

#### Account Permissions

- Remove separate username and Knox ID inputs from account forms and synchronize identity values when an admin changes them.
- Show operator account details read-only and enforce password-only self-service in the API.
- Keep current-password verification for self-service password changes and admin management of account details.

#### Register Layout

- Move the shared Assets/MES category menu onto the selected-row count line, keeping filters and record counts available.
- Let long category pools scroll within the header and wrap action controls on smaller screens.

---

## [1.24.0] — 2026-11-17

### Admin Tools & My Profile

Separate admin backup and account management, add profile editing, and restrict asset deletion to admins.

#### Highlights
- Add Backup & Restore and User Management menus for admins.
- Open My Profile from the user name and remove the Corporate Intranet badge.
- Allow only admins to delete Assets and MES equipment.

#### Backup & Restore

- Move restore history from Data Exchange to a dedicated admin page with manual restore points, refresh and confirmed restore.
- Keep the newest 50 restore points in a compact contained table, with visible dates, descriptions and error/loading states.
- Enforce real admin accounts for backup history, creation and restore APIs, including optional-auth deployments.

#### Accounts & Profile

- Let admins create and edit accounts, reset operator passwords and remove accounts while protecting their own access.
- Let signed-in users edit their own profile and change their password with current-password verification.
- Preserve saved passwords, profiles and deleted accounts across restarts instead of reapplying environment account settings.

#### Asset Permissions

- Restrict single and bulk asset deletion to admins in the API and shared Assets/MES interface, including undo actions that remove assets.
- Wait for successful server deletion before removing local records, and display failures without claiming success.

---

## [1.23.1] — 2026-11-17

### Newest Pickups First

Default Assigned and Loans to pickup date descending.

#### Highlights
- Show the latest equipment pickups first in Assigned and Loans.

#### Custody Sorting

- Initialize Assigned and Loans with pickup date descending when entering either tab; keep manual column sorting available.
- Keep start date ascending for the other custody tabs and place missing dates last.

---

## [1.23.0] — 2026-11-17

### Category Browsing & Returned-item Editing

Browse asset registers by category and correct the item quantities recorded on returned assignments and loans.

#### Highlights
- Add All, Laptop, Monitor and other current category choices above the asset records.
- Correct returned items from Edit full details on returned custody records.

#### Category Browsing

- Build naturally sorted category choices from Directory and the current register, with asset counts and an All option.
- Combine category, search and status filters before sorting, pagination, location grouping and export.
- Clear row selection and restart pagination when switching category, while retaining separate Assets and MES scopes.

#### Returned-item Corrections

- Edit returned quantities and device references separately from issued equipment on returned assignment and loan records.
- Reuse shared return controls, save corrected return details and recalculate Partial or Complete so Unreturned reflects the saved items.
- Keep schedules and active records on the pickup/return workflow and preserve custody of equipment already reassigned.
- Record returned-equipment corrections in Recently updated even when the return remains Partial.

---

## [1.22.0] — 2026-11-17

### Distinct Dashboard Counts & Current Travelers

Separate assignment, loan, overdue, unreturned and maintenance counts, and show unique current business travelers.

#### Highlights
- Split asset statuses and outstanding custody into individual dashboard cards.
- Count current business travelers once per Knox ID.

#### Dashboard Breakdown

- Show individual counts for assigned assets, loaned assets, overdue loans, unreturned records, broken assets and assets under repair.
- Reuse custody tab grouping for overdue and unreturned records, including missing accessories without a registered PC.
- Open the matching asset subset or custody tab from each card and keep the recent records table full width.

#### Current Business Travelers

- Reuse one current-person counter in Overview, the sidebar and Business Travelers, deduplicating trimmed case-insensitive Knox IDs.
- Count active, overdue and partial-return custody; exclude scheduled pickups, completed returns, transfers, employees and contractors.
- Use a real name only when Knox ID is absent and distinguish current people from historical record totals.

---

## [1.21.0] — 2026-11-17

### Calendar Pickup Visibility

Add a shared Hide picked up option to both equipment calendars, enabled by default.

#### Highlights
- Hide completed pickup events by default.
- Control pickup and return visibility in the calendar and its day details.

#### Calendar Visibility

- Add Hide picked up beside Hide returned in In & Out and Business Travelers calendars and their day-detail dialogs.
- Reuse shared visibility state and controls so changes immediately update the calendar, open day records and event counts.
- Hide pickup events while preserving upcoming returns and overdue reminders for equipment still in custody.

---

## [1.20.4] — 2026-11-17

### Compact Location List & Test Cleanup

Fold the Asset locations list by default and remove the completed whitespace test code.

#### Highlights
- Show five location entries by default, with Show more and Show less controls.
- Remove the four directory whitespace tests after successful validation.

#### Overview Locations

- Fold the location legend to its first five entries on opening; expand to see all locations and collapse again.
- Keep every location in the diagram and its totals while reusing the shared chart interactions.

#### Maintenance

- Remove the dedicated directory-field test file and the new whitespace checks in the shared component and API test files.
- Keep the shared runtime trimming behavior and the existing regression suite.

---

## [1.20.3] — 2026-11-17

### Consistent Directory Field Trimming

Remove leading and trailing whitespace from Rental location and Department across shared workflows.

#### Highlights
- Trim directory fields on leaving the input and when saving.
- Preserve spaces between words and keep blank schedules blank.

#### Directory Values

- Reuse shared whitespace handling for asset and assignment forms, pickup, ownership transfer, bulk changes and imports.
- Trim dropdown choices and search text, including pasted tabs and outer whitespace, without interrupting spaces typed between words.
- Normalize cached record fields and inherited transfer values so padded data does not propagate to new records.

---

## [1.20.2] — 2026-11-16

### Compact Overview Summary

Place the summary cards beside the Overview charts for a tighter dashboard.

#### Highlights
- Move the four summary cards to the right of the diagrams.
- Keep Recently updated full width below the dashboard.

#### Overview Layout

- Arrange summary cards in a compact two-by-two grid beside Asset mix and Asset locations on wide screens.
- Adapt the cards and charts to smaller screens while retaining clickable filters and chart interactions.

---

## [1.20.1] — 2026-11-16

### Full-width Overview Records

Move the asset dashboard above Recently updated so records use the full page width.

#### Highlights
- Place category and location diagrams above the records.
- Give Recently updated the entire content width.

#### Overview Layout

- Show Asset mix and Asset locations side by side on wide screens and stack them on smaller screens.
- Keep shared diagram interactions, quick actions, record sorting, pagination and selection available.

---

## [1.20.0] — 2026-11-16

### Interactive Asset Diagrams & Independent Storage Locations

Make both Overview distributions interactive and preserve manually selected locations for IT custody.

#### Highlights
- Show Asset mix as a diagram with hover and keyboard feedback.
- Keep IT Department custody independent of the selected storage room.

#### Interactive Diagrams

- Reuse one distribution diagram for Asset mix and Asset locations, with counts and percentages.
- Highlight hovered or focused segments and matching legend entries; dim other segments and show detail text.
- Support keyboard focus, Enter/Space, legend clicks and reduced-motion preferences.

#### Storage Locations

- Preserve manual location changes when the holder remains IT Department, including Damaged or Retired assets.
- Keep selected storage rooms through full and partial saves, batch updates, historical-return reconciliation and server restart.
- Keep actual returns defaulting to IT Office and repairs directed to service center.

---

## [1.19.1] — 2026-11-16

### Responsive Overview Layout

Keep the recent-update table and asset charts within the viewport.

#### Highlights
- Contain wide tables inside their panels and keep Asset mix and location diagrams visible.

#### Responsive Layout

- Allow grid tracks and panels to shrink so wide activity columns scroll inside the table instead of pushing charts offscreen.
- Give Overview charts a bounded desktop column and stack panels below 1200px.
- Correct main-content width limits as the sidebar changes size; use a compact, non-sticky navigation header on phones.
- Wrap panel and account actions and long chart labels on narrow layouts.

---

## [1.19.0] — 2026-11-16

### Assignment Activity, Editor Attribution & Location Diagram

Link assignment edits to Overview, show the editor, and correct employee status and unknown dates.

#### Highlights
- Show borrower-type edits and who saved them in Overview.
- Keep employees Assigned and preserve unknown activity times.
- Add an asset-location diagram and start-date ascending sorting for Assignments & Pickups.

#### Recent Updates

- Record assignment and pickup field changes independently from asset status, including Business traveler to Contractor edits.
- Capture the authenticated editor with request-isolated context and show a sortable Changed by column alongside the saved time.
- Link the newest recorded assignment change to its PC and monitor. Preserve editor and timestamp metadata through export, restore and undo.
- Keep missing or date-only update times undated and after dated records in the default recent list. Maintenance, reconciliation and restore do not invent recent activity.

#### Custody and Overview

- Share one borrower custody rule across creation, full editing, return reverts, transfer, import and reconciliation: Employee means Assigned; dated borrower types mean On loan.
- Preserve existing unknown update dates during reconciliation and hide earlier unattributed employee-to-loan reconciliation artifacts from recent activity.
- Show a location distribution diagram with asset counts and percentages alongside the category mix, including repair and unspecified locations.
- Default Assignments & Pickups tables to start date ascending, with undated rows last and manual sorting available.

---

## [1.18.0] — 2026-11-13

### Contractor Loans & Detailed Overview Updates

Add Contractor borrowers with due dates and make Overview asset updates specific.

#### Highlights
- Combine Laptop variants in Asset mix.
- Show changed fields, before/after values and a saved local timestamp in Overview.
- Add Contractor to borrower forms, transfers and In & Out Calendar.

#### Overview

- Group Laptop, Laptop(others), Laptop(vendor A) and other parenthesized Laptop variants into one chart total without renaming inventory categories.
- Record the latest actual asset change transactionally in database metadata, including ownership, status, location and other editable fields.
- Show the latest change details and local date/time through seconds. Old records without recorded detail/time are labeled explicitly.
- Keep metadata stable on no-op saves and reads, refresh it after saved writes, and preserve it through undo and snapshot restore.

#### Contractor Borrowers

- Add a distinct Contractor option to shared create, edit and transfer forms, and display its own borrower label.
- Share due-date retention, validation, overdue checks and On loan custody rules with business travelers, while employee assignments remain indefinite.
- Require reviewed start/end dates for contractor transfers; add contractor filtering and counts in In & Out Calendar.
- Preserve Contractor in JSON backup/restore and existing spreadsheet imports/exports using Contractor in the Business Traveler/type column; legacy 1/0 values remain supported.

---

## [1.17.5] — 2026-11-13

### Consistent MES Register Columns

Apply the Assets column layout to MES and its location asset lists.

#### Highlights
- Use Asset number, Category, Status, Current holder, Department and Location in both registers.

#### Shared Register Layout

- Use one shared register table wrapper for Assets, MES and expanded MES location lists.
- Show sortable Department and omit Modification date in those views.

---

## [1.17.4] — 2026-11-13

### Asset Register Column Order

Arrange Assets columns as Asset number, Category, Status, Current holder, Department and Location.

#### Highlights
- Place Current holder before Department and Location in the asset register.

#### Asset Register

- Keep sortable headers and their row values aligned in the requested order.

---

## [1.17.3] — 2026-11-13

### Asset Register Department Column

Display Department beside Location in Assets instead of Modification date.

#### Highlights
- Sort and search asset departments directly in the register.

#### Asset Register

- Show Department after Location and before Current holder in the Assets page.
- Hide Modification date in that table; use the shared table column options.
- Include Department in the register search fields and all-fields search.

---

## [1.17.2] — 2026-11-13

### Link Saved Departments to Directory

Keep Directory departments linked to asset assignments and pickup history.

#### Highlights
- Automatically register departments saved on assets, assignment/pickup records and employees.

#### Department References

- Backfill missing Directory departments from existing records on server startup without rewriting historical records.
- Use transactional database triggers across create, edit, pickup, transfer and import writes; trim outer spaces and avoid duplicate department names.
- Refresh shared client department choices immediately from saved record state.
- Show assignment/pickup history counts and protect referenced departments from rename or deletion, even without a current asset.
- Restore Directory departments before operational snapshot records so restore preserves reference IDs.

---

## [1.17.1] — 2026-11-13

### Checkbox Range Drag Fix

Allow multi-row selection by dragging from one row checkbox to another.

#### Highlights
- Fix checkbox-origin range gestures in the shared Overview, Assets and MES table.

#### Row Selection

- Allow row checkboxes to start range drags while keeping other interactive controls independent.
- Select or clear the visible range according to the starting checkbox, without an extra toggle on release.
- Keep normal clicks, Shift-click, Space activation and paginated selection working.

---

## [1.17.0] — 2026-11-13

### Paged Registers & Shared Row Selection

Page Overview, Assets and MES records with shared row-count and selection controls.

#### Highlights
- Default to 15 rows per page; choose 10, 15, 20 or 30 at the top right.
- Show the selected-row count at the top left and retain selections across pages.

#### Pagination and Selection

- Add Previous/Next navigation with record ranges and page counts. Sort the complete filtered list before rendering a page.
- Reset pagination after filter, sort or page-size changes and clamp to a valid page after records are removed.
- Keep Overview recent records ordered by modification date and page the full list rather than limiting it to five records.
- Paginate MES location groups and expanded asset lists while retaining complete per-location totals.
- Share multi-row selection across all three pages. Select-all affects the current page and preserves selections on other pages.
- Support drag and Shift-click ranges on the visible page without opening asset details, and provide Clear selection.
- Keep exports scoped to all matching records, independent of the current page.

---

## [1.16.1] — 2026-11-13

### Searchable Asset Department

Type to search Directory departments when creating or editing an asset.

#### Highlights
- Reuse the editable Directory dropdown in standard and MES asset dialogs.

#### Asset Forms

- Filter department options while typing, select with the mouse or keyboard, and reopen the complete list.
- Preserve the current department, custom typing, clearing and the existing + Add action.

---

## [1.16.0] — 2026-11-13

### MES Location View

Rename MES navigation and add equipment counts and asset browsing by location.

#### Highlights
- Use the MES page Assets and Location tabs to manage equipment and review its distribution.

#### MES Locations

- Rename the sidebar entry and page heading to MES.
- Show each occupied MES location with total asset count and a count for every equipment category.
- Expand a location to browse its sortable asset list and open existing edit or ownership-transfer dialogs.
- Apply the same search and status filters to location counts and equipment lists; keep counts current when assets change.

---

## [1.15.0] — 2026-11-13

### Dedicated MES Management & Shared Asset Sorting

Separate MES equipment management while reusing the asset register and improving directory dropdowns.

#### Highlights
- Manage MES equipment from its own navigation page.
- Sort asset columns in either direction; reopen the department dropdown to see all choices.

#### Equipment Registers

- Add MES Equipment at /mes; the standard Assets page shows non-MES inventory. Both use the same saved assets, editing, ownership transfer and bulk actions.
- Scope register imports and exports to the selected equipment group; MES Excel exports use the eleven-column MES layout.
- Reuse sortable headers and natural ordering for asset number, category, status, location, current holder and modification date. Asset number defaults to ascending.
- Reopening a shared editable directory dropdown clears its search filter so all departments are available without discarding the typed value.

---

## [1.14.1] — 2026-11-12

### Preserve Typing During Background Refresh

Keep unsaved asset edits when the periodic server refresh replaces saved records.

#### Highlights
- Retain typed form values across background syncs instead of resetting the form every 15 seconds.

#### Shared Record Drafts

- Use a shared draft hook and merge helper to refresh untouched fields while retaining edits against the previous saved baseline.
- Apply saved ownership changes to custody fields without discarding unrelated notes, serial numbers or other typing.
- Reset the draft when switching records; background refresh does not clear validation messages or the selected asset tab.
- Add component coverage for same-record refresh, transfer synchronization and switching to another asset.

---

## [1.14.0] — 2026-11-12

### MES Equipment Import & Excel Export

Support the MES equipment register with separate Issued Knox ID and Issued Name columns.

#### Highlights
- Import SPE_MES_Equipments_example.txt or matching XLSX through Data Exchange and the existing asset import workflow.
- Export MES inventory to SPE_MES_Equipments_YYYY-MM-DD.xlsx using the same eleven-column layout.

#### MES Register

- Reuse equipment column mapping and parsers; preserve Asset Number, Asset Type, Serial Number, Purchase Date, Status, Issued Knox ID, Issued Name, Issued Date, Department, Location and Notes.
- Persist issued name and issue date in optional asset columns and retain them through database export and restore.
- Clear outdated issue metadata when the holder changes. Include MES Monitor in monitor searches.
- Combine standard and MES equipment files in the batch preview instead of replacing the previous equipment file.
- Verify the supplied sample through TXT parsing, database reload and a generated Excel workbook round trip.

---

## [1.13.0] — 2026-11-12

### Revert the Last Saved Inventory Change

Add a shared Revert last change control for the most recent successful inventory write.

#### Highlights
- Review the latest change, its author and save time before reverting it from the top bar.
- Restore linked assets, loans, ownership history and directory data together, then refresh the displayed records.

#### Last-Change Undo

- Track successful changes from asset, loan, directory and exchange routes through one shared server middleware.
- Persist a single undo checkpoint separately from import restore points. Failed writes, reads and no-ops do not replace it.
- Verify the review ID and current database state before restoring in a transaction; retain the checkpoint if restoration fails.
- Operators can undo their own latest change; administrators can undo the latest shared change. Security accounts and audit history are not restored.
- Offer one-level undo for new writes after this update. Undo consumes its checkpoint and does not act as redo or restore older changes.

---

## [1.12.4] — 2026-11-12

### Start Menu Pages at the Top

Reset page scroll when opening or switching menu pages.

#### Highlights
- Open each menu page at the top instead of retaining the previous page scroll position.

#### Navigation

- Centralize route scroll handling in AppShell for initial load and pathname changes.
- Reset window and main-content scrolling before paint, and disable automatic browser scroll restoration while the shell is mounted.
- Keep within-page tab and search changes from triggering a route scroll reset.

---

## [1.12.3] — 2026-11-12

### Preserve Transferred Sender Records When Editing

Keep completed transfers closed when correcting sender records and persist explicitly cleared laptop references.

#### Highlights
- Editing a transferred sender keeps Transferred status instead of recalculating Overdue.
- Save an explicitly empty PC field without restoring the previous laptop reference.

#### Transfer Corrections

- Preserve completed-transfer status and archive state in API reads and edits; do not reassign transferred equipment back to the sender.
- If correcting an erroneous PC association removes the final outstanding item after transfer, close the sender as Transferred.
- Release an incorrect old PC association only when no other active custody holds it and its owner matches the corrected sender; record the correction separately from physical returns.
- Wait for database confirmation in full and inline loan edits, apply the returned record to the cache, and retain failed edits for retry.

---

## [1.12.2] — 2026-11-12

### Transfer Schedule Search by Name or Knox ID

Find pickup schedules by either recipient name or Knox ID when transferring equipment.

#### Highlights
- Search with all or part of a Knox ID or assignee name, ignoring case and surrounding search whitespace.

#### Equipment Transfers

- Expand the existing search and update its label and placeholder.
- Retain the selected schedule when the search changes, and continue excluding completed pickups and returns.

---

## [1.12.1] — 2026-11-12

### Show the Full Prefilled Due Year

Prevent compact loan-form styles from clipping the scheduled due-date segments.

#### Highlights
- Display the complete current year, month/day placeholders and calendar picker in scheduled due dates.

#### Due Date Layout

- Use dedicated, nonshrinking date-segment widths and override general form input padding.
- Keep year-only drafts separate from saved due dates until a valid month and day are entered.

---

## [1.12.0] — 2026-11-12

### Blank Schedule Locations & Year-Prefilled Due Dates

Preserve empty rental locations on pending pickups and prefill only the year for scheduled due-date entry.

#### Highlights
- Leave a scheduled location blank instead of defaulting to IT Office or the selected asset location.
- Prefill the current year in scheduled due dates while saving no date until month and day are completed.

#### Schedule Data

- Share pending-pickup location rules across form payloads, create/edit APIs, import, summaries and calendar enrichment.
- Preserve blank locations through save, reload and editing; retain existing post-pickup location defaults.

#### Due Date Entry

- Reuse ScheduleDueDateInput for new and edited pending schedules, with separate MM/DD/YYYY segments and a native calendar picker.
- Keep the current-year draft separate from saved data. Emit an ISO date only when every part forms a valid calendar date.
- Retain four-digit years, optional due dates and existing completed values.

---

## [1.11.2] — 2026-11-12

### Four-Digit Year Input Limits

Use shared date inputs to limit years to four digits throughout asset and custody forms.

#### Highlights
- Cap native date and date-time fields at year 9999 and reject longer typed or pasted years.

#### Shared Date Input

- Reuse DateInput for asset issue dates, loan creation/editing, inline edits, pickup dates and ownership/equipment transfers.
- Preserve clearing, required fields, earlier date limits and date-time values. Purchase and warranty text fields retain DD-MM-YYYY entry.

---

## [1.11.1] — 2026-11-12

### Shared Quantity Normalization

Normalize accessory counts consistently across forms, imports, transfers and API save paths.

#### Highlights
- Convert 01 to 1 and 00 to 0 for accessory counts while keeping asset tags and free text unchanged.
- Reuse the same quantity input and normalization rule in create, edit, pickup, return and transfer windows.

#### Shared Equipment Counts

- Centralize quantity-field metadata and canonical digit formatting in shared/equipment.js.
- Normalize loaded drafts, form payloads, API records and imports; preserve PC/monitor leading zeros and Others / Peripherals text.
- Replace the separate transfer number input with EquipmentQuantityInput and normalize transferred quantities.
- Verify direct API create/edit/pickup/return writes store canonical counts and retain historical descriptive values.
- Use UUIDs for loan-created employees to avoid rapid-create collisions, and make the ownership-history regression independent of the current date.

---

## [1.11.0] — 2026-11-10

### Seven-Day Traveler Reminders & Overdue Sorting

Prepare return reminders for equipment due within seven days and sort overdue traveler records.

#### Highlights
- Open Reminder for business travelers with picked-up equipment due today through seven calendar days ahead.
- Copy unique Knox IDs as knoxidA;knoxidB; using the same shared contact list as Follow-up.
- Hide Location distribution in Follow-up and Reminder, and sort Overdue Only columns ascending or descending.

#### Traveler Contact Lists

- Share clipboard, manual-copy fallback, record table and view/edit actions across reminder and follow-up views.
- Exclude scheduled pickups, returned records, employees, overdue dates and missing due dates from Reminder. Sort reminders by nearest due date using calendar-day arithmetic.

#### Overdue Sorting

- Sort No, Traveler, Location, Asset Number, Due Date, Overdue By and Knox IP through keyboard-accessible header buttons.
- Default to earliest due date; use numeric duration and natural text comparisons, with missing values last.

---

## [1.10.1] — 2026-11-10

### Keep Deployment Separate from Inventory Data

Remove automatic operational-data imports and reseeding after reloads and server restarts.

#### Highlights
- Keep npm run build limited to generating application files in dist.
- Never upload a cached browser database automatically or reinsert sample assets and loans into empty tables.

#### Data Preservation

- Accept successful server snapshots, including empty collections, as authoritative without triggering an import.
- Start missing or unreadable browser caches with empty operational records and stop injecting sample assets on reload.
- Retain schema, account and reference-data initialization while removing sample asset, loan and employee seeding.
- Verify edited loan end dates survive repeated startup and empty operational tables remain empty.

---

## [1.10.0] — 2026-11-10

### Calendar Pickup Information & Day Return Filters

Show actual pickup events in both calendars and synchronize Hide returned inside day details.

#### Highlights
- See completed pickups on the actual pickup date in Business Travelers and In & Out calendars.
- Use the same compact pickup row and Hide returned switch in both day dialogs.

#### Calendar Pickup Events

- Share pickup indexing and detail rows with recipient, Knox ID, actual pickup time, PC, monitor and location.
- Add Picked up calendar and day filters and include actual pickups in event counts.
- Keep pending schedules separate from completed pickups. Hide returned removes completed-return records from grid events, counts and open day details through the same state.

---

## [1.9.4] — 2026-11-10

### Allow Pickup Without an Unavailable Monitor

Complete pickup when a requested monitor could not be provided.

#### Highlights
- Leave the monitor asset field blank at pickup even when Monitor was requested in the schedule.

#### Pickup Validation

- Remove the blocking monitor-selection message in the pickup form and API.
- Preserve the original monitor request while recording only equipment actually handed over.

---

## [1.9.3] — 2026-11-10

### Repair Returns to IT Custody

Treat Under repair as a return to IT Department followed by service-center custody.

#### Highlights
- Selecting Under repair sets Current holder to IT Department and Location to service center.
- Close previous device custody and record the IT return for single and bulk status changes.

#### Repair Custody

- Share repair holder, department and location rules across form entry, normalization and persistence.
- Preserve Under repair status, clear the employee department, and retain missing accessories as partial returns.
- Use unique history IDs when creating pickups to prevent rapid loan creation from colliding.

---

## [1.9.2] — 2026-11-10

### Compact Calendar Rows & Stable Saved Ownership

Fit calendar details into tighter rows and prevent stale background refreshes from replacing saved ownership on screen.

#### Highlights
- Size calendar row sections to their content and keep actions beside recipient, readiness, equipment and dates where space permits.
- Discard background snapshots started before a newer local database change, including successful ownership transfers.

#### Calendar Layout

- Reuse compact spacing in both calendar day dialogs. Wrap long values and stack sections on smaller screens without clipping details or actions.

#### Ownership Synchronization

- Keep independently saved transfers visible when an older background refresh completes. No parent asset Save changes is required for a confirmed transfer.

---

## [1.9.1] — 2026-11-10

### Persistent Ownership Transfers & Cleaner Calendar Details

Keep ownership transfers saved independently of the asset form and simplify scheduled calendar rows.

#### Highlights
- Remove the redundant Scheduled badge and Pickup readiness label; retain the Ready / Not ready toggle.
- Close previous device custody in the ownership-transfer transaction so reconciliation cannot restore the old holder.

#### Ownership Persistence

- Save transfers directly to the database without requiring Save changes in the parent asset window.
- Check in only the transferred device from previous active custody; preserve outstanding accessories as partial returns.
- Use unique employee IDs to prevent collisions during rapid ownership changes.

#### Calendar Details

- Hide Scheduled text for pending pickups in both calendar day dialogs while keeping the shared readiness toggle.

---

## [1.9.0] — 2026-11-10

### Traveler Follow-up & Calendar Readiness

Collect overdue and unreturned traveler recipients, distinguish calendar return stages, and improve transfer handovers.

#### Highlights
- Use the Business Travelers Follow-up tab to copy unique Knox IDs as knoxid_1;knoxid_2; for email follow-up.
- Filter traveler calendar events by Incoming, Returning, Returned or Overdue.
- View and toggle pickup readiness in both calendar day detail windows.
- Transfer actual equipment over the selected schedule plan and immediately refresh current-holder details after ownership changes.

#### Traveler Follow-up

- List overdue travelers and partial returns with equipment outstanding using the existing custody grouping rules.
- Copy trimmed, case-insensitively deduplicated Knox IDs with semicolon separators and a trailing semicolon. Offer selectable text when clipboard access fails.

#### Calendar & Transfers

- Separate expected, completed and overdue returns in calendar filters and counts; keep unpicked schedules out of expected returns.
- Reuse the pickup-readiness switch in calendar day details and update the shared custody record.
- Replace planned schedule equipment with the actual transferred items without requiring a separate schedule edit.
- Resynchronize open asset forms when saved ownership changes, including blank-owner returns to IT Department at IT Office.

---

## [1.8.1] — 2026-11-06

### Day-First Asset Dates & Location in Every Custody Tab

Use DD-MM-YYYY for asset lifecycle date entry and show sortable locations throughout Assignments & Pickups.

#### Highlights
- Enter and edit purchase and warranty expiration dates in DD-MM-YYYY format for every asset type.
- See and sort Location in Scheduled, Assigned, Loans, Overdue, Returned, Unreturned and All records.

#### Asset Dates

- Convert day-first form entries to ISO calendar dates before saving; validate calendar dates and warranty ordering using the same format.
- Keep existing stored dates and import date conventions intact.

#### Assignments & Pickups

- Reuse the sortable Location column in every tab, including matching inline edits and expanded row spans.

---

## [1.8.0] — 2026-11-06

### Shared Workflows, Directory Merging & Clearer Equipment Handover

Reuse common controls across assignment, calendar, and traveler modules; add linked location renaming and merging, consistent pickup readiness, and a compact equipment handover UI.

#### Highlights
- Shared forms and return dialogs keep field changes consistent across modules.
- Rename or merge locations and update all linked assets and assignment or loan records together.
- Group PC and monitor searches with accessory quantities; remove special keyboard/mouse highlighting and 0/1 buttons.
- Use IT Office as the default location and IT Department as the owner.

#### Shared Components & Equipment Entry

- Share recipient, date, note, directory, timestamp, equipment-request, quantity and summary controls across create, edit, pickup, transfer and return windows.
- Use a common return form in Assignments & Pickups, Business Travelers and Calendar, including missing-accessory quantities and partial returns.
- Centralize equipment field metadata, device keys, default owner values, form initialization, validation and payload builders.
- Share calendar navigation and record presentation; control table columns explicitly instead of hiding numbered columns with CSS.
- Record accessory quantities as nonnegative whole numbers. Default charging adapter and cable to 1 when PC is requested and reset them to 0 when unchecked; keep Others / Peripherals as text.
- Offer directory choices and custom typing for rental location and department; leave Department blank for new schedules.
- Group PC and monitor asset-number fields in the handover equipment panel, followed by equal-weight accessory quantity inputs and a peripherals text field.

#### Directory Management & Location Integrity

- Add Directory search and ascending/descending name sorting; sort directory dropdown options ascending by default.
- Allow in-use locations to be renamed through Select and Edit. Update every matching asset and assignment or loan location in one transaction.
- Merge into an existing destination location, retain its ID, remove the old entry, and update linked records and the browser cache together.
- Trim leading and trailing whitespace while preserving spaces between words. Normalize legacy location names consistently for counts and asset browsing.
- Delete unused stale/cache-only locations without a location-not-found error; stop rental history from recreating deleted directory entries.
- Keep Directory panel headings and Add/Select controls visible while each card list scrolls. Save Directory edits with Enter.
- Preserve manually saved Asset Register locations through reconciliation. Migrate legacy default locations to IT Office while keeping IT Department as the owner.

#### Pickup, Calendar & Custody Records

- Use the same Ready / Not ready switch in Scheduled and All records. Hide readiness actions after pickup or return.
- Add a sortable Location column to All records and default new transfer recipients to Business traveler while respecting the selected schedule type.
- Provide a shared Hide returned checkbox in both calendars, updating events, counts and day details together.
- Treat a standalone PC value of 1 as a quantity/request rather than an asset number; retain the record without registering or tracking asset 1.
- Treat a blank new ownership holder as a return to IT. Record selected transfer dates and display fixed, readable custody timestamps without regenerating dates while viewing history.
- Display a matching Knox ID alongside the asset current holder when available.

#### Verification & Release Maintenance

- Pass 74 automated checks covering custody, imports, location merging/deletion, shared form round trips, partial returns, calendar filtering and table alignment.
- Validate the production build and preserve lazy-loaded route and spreadsheet modules.
- Require version, patch-note and affected-document updates with each completed code change; regenerate release metadata using npm run docs:sync.

---

## [1.7.0] — 2026-11-05

### Assignments & Pickups, Reliable Asset History & Schedule Rows

Separate employee assignments from traveler loans, fulfill pickup schedules by transfer, and keep asset dates, current holders, and ownership history consistent.

#### Highlights
- Assignments & Pickups: Shared scheduling with separate Assigned and Loans sections, pickup readiness, and borrower type.
- Transfer to schedule: Search by Knox ID, review traveler dates, and fulfill an existing pickup schedule in place.
- Asset integrity: Persist asset-number edits, record returns to IT, and repair missing history for existing Available assets.
- Schedule rows: Full-width entries in both calendar day dialogs; completed pickups leave pending schedules.

#### Pickup Scheduling & Calendar Layout

- Place Action, Pickup readiness, and Borrower type first in Scheduled; keep employee and traveler pickup requests together.
- Hide pickup date in Record assignment or loan until the Picked up checkbox beside Due date is checked.
- Hide return time when editing a scheduled record and reject returns before pickup through full edit, direct return, and mixed bulk return requests.
- Hide return time in expanded Scheduled rows as well as full editing. Omit the return-date column and expanded return time in Overdue; return-date records cannot be overdue.
- Display full-width schedule rows in both In & Out and Business Travelers day dialogs, with responsive layouts for smaller windows.
- Remove picked-up, returned, and transferred records from pending pickup rows and counts; refresh open-day contents from current records.

#### Equipment Transfers & Readable Times

- Select a new recipient or an existing pickup schedule. Search schedules by full or partial Knox ID without losing the current selection.
- Require valid start and end dates for business traveler recipients and preserve employee assignment semantics.
- Fulfill the selected schedule without creating a duplicate recipient record; record actual transferred items, clear readiness, and mark Pickup by transfer.
- Keep source custody and ownership history while updating registered PC and monitor ownership atomically.
- Display UTC transfer timestamps in local time without milliseconds or Z suffixes; use readable holder details and time-zone labels in new notes.
- Render older generated transfer notes without exposing internal record IDs, while preserving stored history.

#### Asset Dates, Renaming & Directory Browsing

- Provide optional Purchase date and Warranty expiration date for every asset type, accepting MM-DD-YYYY entry and retaining ISO storage.
- Validate calendar dates and warranty ordering; preserve dates through editing, TXT/XLSX exchange, backups, and restores.
- Add the warranty database column automatically and include warranty data in spreadsheet exports when populated.
- Persist asset-number changes and update linked custody, equipment, returned-device, and ownership-history references in the same transaction.
- Reject duplicate asset numbers and keep failed saves open with an error message.
- Open matching assets by clicking a Directory status, category, department, or location; search and edit asset details from that list.
- Prevent a drag beginning inside a dialog from dismissing it when the pointer ends on the backdrop.

#### IT Custody & Ownership History

- Treat clearing Current holder or selecting Available as a return to IT department, recording the previous holder and return time.
- Move returned devices to IT Department while preserving the Under repair service-center rule.
- Update linked pickup records for the returned device without falsely returning other issued equipment.
- Repair blank or stale holders and missing IT-custody history on existing Available records once. Identify reconciliation time when the original return date is unknown.
- Represent the latest current holder in Ownership History even if an older entry already names that holder.

---

## [1.6.0] — 2026-11-04

### Loan Equipment Transfers & Complete Pickup Workflows

Transfer all or part of a loan to another owner, carry equipment requests through pickup, and share business rules across the client and server.

#### Highlights
- Equipment transfers: Select all items or individual quantities for a new owner, with linked loan records and device ownership history.
- Scheduled pickups: Include employee schedules, show assignees, and hide pickup, return, and status columns during scheduling.
- Pickup details: Edit requested PC and monitor flags and select actual device asset numbers at handover.
- Locations: Use IT Department as the default and automatically assign service center to assets under repair.

#### Loan Scheduling, Pickup & Returns

- Keep employee and traveler records without pickup dates in Scheduled, including requests whose planned dates have passed.
- Display Assignee in the loan table and hide pickup date, return date, and status columns in the Scheduled tab.
- Accept manually typed rental locations alongside Directory suggestions in the add and full edit forms.
- Carry requested PC and monitor flags into full details and Confirm pickup; provide PC and monitor asset selectors at handover.
- Save the selected PC asset number during pickup and wait for the server response before confirming success.
- Display all recorded returned quantities, including USB Dongle, monitor, Ethernet cable, and other items.

#### Equipment Transfers

- Expand a picked-up outstanding loan and choose Transfer equipment; enter a different owner Knox ID and optional name.
- Select all equipment or specific items and quantities. Retain remaining items on the source loan and create a linked custody record for transferred items.
- Update ownership history for registered PCs and monitors. Archive fully transferred source records with a Transferred label without recording a physical return.
- Validate available quantities and apply loan, asset, and ownership history updates atomically, rolling back on failure.

#### Shared Rules, Location Defaults & Reliability

- Extract shared loan rules, equipment schemas, import mappings, calendar helpers, form controls, Directory panels, and server serializers.
- Rename legacy Head Office locations to IT Department on startup, import, and restore; merge duplicate default entries.
- Automatically register service center and assign it to Under repair assets across single and batch edits, imports, restores, and reconciliation.
- Preserve repair state during ongoing loan edits and returns; an explicit new pickup follows the handover transition.
- Preserve physical spreadsheet column positions when headers contain blanks and handle custom status names safely during export.
- Add regression checks for shared behavior, loan transfers, quantity conservation, ownership history, and transactional rollback.

---

## [1.5.0] — 2026-11-02

### Flexible Loan Recording, Reliable Imports & Restore History

Record loans with only a Knox ID, enter pickups directly, search PC and monitor assets by type, and merge repeat imports using shared loan identity rules.

#### Highlights
- Loan Recording: Knox ID is the only required field; assignee name and PC asset number are optional. Enter a pickup date to record an existing handover directly.
- Equipment Search: Search laptops, MES PCs, and PCs in the PC field; monitor search accepts registered monitor assets.
- Reliable Imports: Preview, local merging, and server imports share loan matching rules so regenerated import IDs do not create repeated records.
- Restore History: Browse saved database restore points and restore a selected snapshot.

#### Loan Recording & Display

- Display and sort by PC asset number in the Loans table instead of displaying a row sequence number.
- Allow schedules without a full name or PC assignment; avoid creating empty asset and employee records.
- An optional pickup date records the handover immediately and updates the linked PC custody state.
- Filter PC suggestions to Laptop, MES PC, and PC categories, and monitor suggestions to Monitor and Monitors categories.

#### Import Matching & Duplicate Cleanup

- Share identity matching between the import preview, client merge, and server import using record IDs, asset/person identifiers, and start, pickup, or return dates.
- Use a unique asset/person fallback when only one side lacks start and pickup dates; retain separate dated records when no match is established.
- Preserve blank imported start dates instead of substituting the import date, and report added and updated loan counts separately on the server.
- Remove exact duplicate loan records during imports and server startup. Startup cleanup saves a restore point before clearing start dates later than the return date on records without a pickup date and removing resulting duplicates.

#### Directory, Data Exchange & Loading

- Manage custom asset statuses from the Asset & Organization Directory and add statuses from asset forms.
- Support the revised 10-column SPE equipment register, including asset type, purchase date, department, location, and notes.
- Show database restore point history and allow restoration by snapshot ID, saving the current state before restoration.
- Load route pages, patch history dialogs, and spreadsheet processing on demand to reduce the initial JavaScript bundle.

---

## [1.4.0] — 2026-10-27

### Partial Return Tracking, Pickup Readiness & Directory Management

Track missing equipment after a partial return, mark scheduled equipment ready for pickup, and manage asset categories, departments, and locations from the Directory page.

#### Highlights
- Unreturned Loans: Review partial returns in a dedicated Loans section and see which issued accessories remain outstanding.
- Ready for Pickup: Mark scheduled loan equipment as prepared for incoming personnel.
- Directory Management: Add, select, edit, and bulk-delete categories, departments, and locations; values in use by assets are protected.
- Version Governance: Application metadata is sourced from package.json (v1.4.0).

#### Partial Return Tracking

- Added a dedicated Unreturned section in Loans for partial returns, including loans that are not overdue.
- Record actual returned accessory counts separately from the issued equipment checklist and display outstanding items in the loan list and details.

#### Scheduled Pickup Readiness

- Operators can mark scheduled equipment ready for pickup by an incoming employee and clear the flag when the equipment is picked up.

#### Directory Management

- Added selection, select-all, edit, and bulk-delete controls for asset categories, departments, and locations.
- Values referenced by assets are visibly marked in use and protected from editing or deletion.

#### Documentation & Versioning

- Updated package metadata and synchronized documentation to v1.4.0.
- Updated README, Software Design Document, Technical Specification, and patch notes for this release.

---

## [1.3.0] — 2026-10-26

### Loan Search, Flexible Custody Updates & Asset Multi-Selection

Expanded loan management with searchable and filterable records, editable equipment details during pickup and return, and drag selection for faster asset register batch operations.

#### Highlights
- Loan Search & Filters: Search loan records across all fields or target assignee, Knox ID, asset, location, IP address, department, and notes; narrow results by loan status.
- Pickup & Return Updates: Review and edit accessory counts and loan details as equipment is handed over or returned, with changes persisted by the server.
- Asset Register Drag Selection: Select multiple asset rows with a drag gesture to streamline existing batch actions.
- Version Governance: Bumped the application, server health/export metadata, and documentation to v1.3.0.

#### Loan Search & Filtering

- Added a loan search bar with selectable search fields for assignee, Knox ID, laptop/asset number, location, IP address, department, and note/purpose, plus an all-fields option.
- Added loan status filtering to help operators isolate scheduled, active, overdue, and returned records.

#### Pickup & Return Details

- Pickup and return workflows can update the itemized equipment checklist and supporting loan details alongside their respective custody dates.
- Persisted pickup and return edits through the loans API while retaining the existing asset custody and audit-history workflows.

#### Asset Register Selection

- Added drag-to-select interaction across asset table rows for efficient multi-record batch operations.

#### Documentation & Versioning

- Bumped package metadata, client version, server health response, and exchange export metadata to v1.3.0.
- Synchronized the README, Software Design Document, Technical Specification, and patch notes with this release.

---

## [1.2.2] — 2026-10-21

### Vite Proxy Network Stability & Full-Stack Development Orchestration

Resolved Vite HTTP proxy ECONNREFUSED network errors, hardened IPv4 proxy routing to 127.0.0.1, introduced graceful HTTP 503 proxy offline interceptors, and added single-command full-stack development orchestration via concurrently.

#### Highlights
- Vite HTTP Proxy Stability: Eliminated ECONNREFUSED AggregateError proxy crashes on background polls (/api/auth/me and /api/exchange/export).
- Direct IPv4 Loopback Routing: Configured Vite proxy target to http://127.0.0.1:5000, eliminating Windows dual-stack IPv6 [::1] DNS resolution latency and connection refusal.
- Graceful Backend Offline Handling: Added configure error interceptor in vite.config.js returning a clean HTTP 503 JSON response when the backend server is stopped.
- Single-Command Full-Stack Orchestration: Integrated concurrently and added npm run dev:all to run both the Express API server and Vite frontend dev server simultaneously.

#### Vite Dev Server & Proxy Configuration

- Direct IPv4 Target: Updated proxy target in vite.config.js from http://localhost:5000 to http://127.0.0.1:5000, ensuring immediate connection to Node's IPv4 server listener without IPv6 ::1 loopback ambiguity.
- Proxy Error Interception: Configured proxy.on("error") handler to intercept ECONNREFUSED events and respond with HTTP 503 Service Unavailable, preventing uncaught Node.js stack traces in terminal consoles.

#### Development Workflow & Tooling

- Added npm run dev:all script utilizing concurrently to orchestrate npm run server:dev and npm run dev side-by-side in a single console window.
- Updated project documentation with clear local development workflows (single-command vs dual-terminal options).

#### In & Out Calendar Module

- Separated In & Out Calendar into a dedicated top-level sidebar menu item (/calendar).
- Displays device loan/custody schedules for all user types, covering both standard SPE employees and business travelers.
- Integrated requester filtering controls: toggle by user type (All, Business Traveler, SPE Employee) or select a specific individual requester.
- Interactive 42-day month grid with visual chips, indicators, and complete day schedule inspection drawers.

#### System Documentation & Version Governance

- Bumped project version to v1.2.2 in package.json, server/index.js, exchange router, and client constants.
- Synchronized README.md, Software Design Document (SDD), Technical Specification, and PATCH_NOTES.md.

---

## [1.2.1] — 2026-10-09

### Exclusive Calendar Focus View, Frontend Patch History & Versioning Calibration

Calibrated Semantic Versioning progression to standard patch increments, added an exclusive Calendar-only view mode for the Business Travelers page, introduced in-app patch history inspection per version, and synchronized all technical documentation.

#### Highlights
- Exclusive Calendar View: When calendar view is selected, KPI cards and location distribution panels are hidden to dedicate full screen exclusively to the schedule calendar.
- Frontend Patch History Modal: In-app release notes viewer per version accessible directly via the TopBar version pill and Sidebar footer.
- Semantic Versioning Calibration: Restrained minor version jumps by adhering to SemVer patch increments (1.2.x) for iterative UI polish and view state refinements.
- System Documentation Sync: Synchronized PATCH_NOTES.md, README.md, Technical Specification, and Software Design Document.

#### Business Travelers Module

- Exclusive Calendar View Mode: When "Calendar View" is active, the KPI stat cards, Location Distribution matrix, and Roster tables are cleanly omitted, presenting solely the monthly schedule calendar.
- Maintained view toggle controls so operators can seamlessly switch between "Calendar View", "Roster List", "Overdue Only", and "All Sections".
- Preserved all calendar interactions: month navigation, location filtering, search, and day assignment inspection drawers.

#### Frontend Patch History Viewer

- Added interactive Patch History Modal with multi-version tabs, per-version inspection, change categorization, and keyword search.
- Integrated clickable trigger into the TopBar version pill (v1.2.1) with hover micro-animations.
- Integrated clickable trigger into the Sidebar footer for convenient global access from any application page.
- Included full release notes history from initial prototype v0.1.0 through current v1.2.1.

#### Versioning Policy & Documentation

- Calibrated version increment cadence to strictly follow Semantic Versioning (Major.Minor.Patch) so version numbers do not advance prematurely for incremental refinements.
- Updated project README.md, Software Design Document (SDD), and Technical Specification to v1.2.1.

---

## [1.2.0] — 2026-10-07

### TXT File Import Extracted from Excel & Preserved 1:1 Excel Export

Standardized system import engine to ingest tab-delimited text (.txt) files exported directly from Excel for both Equipment Master Register and IT Equipment Loan List, while maintaining 1:1 Excel OpenXML export capabilities.

#### Highlights
- Primary TXT File Import Architecture for SPE_Equipments_example.txt and SPE_IT_Equipment_Loan_List_Example.txt
- Universal client-side multiline and quoted field delimited parser
- Interactive pre-flight import preview modal with tabbed inspection
- Preserved 1:1 reference Excel exports with full OpenXML schema parity

#### Data Ingestion Architecture

- Ingests tab-delimited text files (.txt) extracted from Excel, supporting BOM headers, CRLF linebreaks, and multiline quotes.
- Automatic signature detection recognizes Equipment Master vs Loan List files.
- Batch multi-file ingestion parses equipment registers and loan records in tandem.
- Pre-flight preview modal supports Merge & Sync or Full Database Replacement modes.

#### Spreadsheet Interoperability

- Maintained client-side OpenXML .xlsx export with 19-column loan schema and equipment master schema.
- Quick import buttons on Assets and Loans tables accept .txt files natively.

---

## [1.1.1] — 2026-10-07

### Full Screen Roster Mode & Specific URL Routing

Enhanced Business Traveler roster tracking with 1-click full-screen mode, sticky column headers, and explicit /business-travelers route naming.

#### Highlights
- Full-body expanded roster mode with Escape key and background scroll locking
- Sticky column headers maintaining reference during deep vertical scrolling
- Specific URL routing to /business-travelers with backward compatibility redirection

#### Business Traveler Usability

- Added 1-click "Full Screen Roster" toggle expanding the roster table across the entire viewport.
- Persistent search, status filters, and + Record Traveler dispatch button in full screen.
- Refactored route path from /travelers to /business-travelers with seamless redirect.

---

## [1.1.0] — 2026-10-07

### Dedicated Business Travelers Management Module & Location Matrix

Launched dedicated Business Travelers management module tracking mobile personnel, field deployments, location distribution matrix, and custody return workflows.

#### Highlights
- Sidebar navigation item for Business Travelers with live active count badge
- Fleet metrics: Active in Field, Travel Locations, Scheduled Trips, Total Travelers
- Where They Are location distribution matrix with 1-click site filtering
- One-click return confirmation flow routing equipment back to IT as Available

#### Mobile Workforce Management

- Dedicated /business-travelers page with enterprise briefcase navigation icon.
- Location distribution cards tracking custody across deployment facilities.
- Direct return flow updating asset custody back to IT department.

---

## [1.0.0] — 2026-10-07

### Official Production Baseline Release

Official baseline release featuring StarPlus Energy rebrand, compact UI architecture, state machine engine, and corporate intranet multi-host deployment.

#### Highlights
- StarPlus Energy corporate palette and geometric hexagon brand mark
- Corporate intranet operation with zero external cloud dependencies or remote fonts
- Reconciled lifecycle state machine engine across assets and loans
- High-density UI with ~32px compact topbar and scroll-free modal forms
- Direct click-to-transfer ownership badges on asset register

#### Branding & Architecture

- Implemented official brand colors (#1449d6, #0a2547, #f8fafc, #e2e8f0, #141519).
- Eliminated all remote CDN and external font dependencies in favor of native system font stack.
- Reconciled asset and loan lifecycle state reconciliation engine.
- Pure client-side zero-dependency OpenXML export generator.

---

## [0.2.0] — 2026-09-18

### Prototype Iteration: Knox ID & Custody Tracking

Prototype iteration adding corporate directory Knox ID integration, IP address tracking, accessory checklists, and ownership audit history.

#### Highlights
- Knox ID integration across employee records and device loan entries
- IP address assignment field (105.101.x.x) for laptop custody
- Itemized equipment accessory checklist (adapters, cables, dongles, peripherals)
- Initial asset ownership history audit timeline

#### Prototype Extensions

- Integrated Knox ID fields into custody records.
- Added IP prefix validation and accessory tracking.
- Built initial client-side XLSX generation.

---

## [0.1.0] — 2026-08-10

### Initial Concept Prototype

Initial concept prototype establishing the local asset index register, basic checkout/return tracking, and browser local storage persistence.

#### Highlights
- Asset index register for laptops, monitors, and peripherals
- Basic internal checkout and return custody workflows
- Executive dashboard counters and organization directory
- Local workstation browser storage persistence

#### Foundation

- Initial local data model and storage schema.
- Prototype dashboard and asset catalog.

---

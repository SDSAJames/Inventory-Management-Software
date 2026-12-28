# StarPlus Energy Asset Management System (v1.44.3)

> **High-reliability IT equipment asset index and custody management portal.**  
> Built for StarPlus Energy operations deployed on a corporate intranet server, accessible by workstations across the company network with centralized SQLite database persistence, tab-delimited TXT data import (extracted from Excel), 1:1 Excel XLSX export interoperability, and real-time state synchronization.

---

## Overview

The **StarPlus Energy Asset Management System (SPE-AMS)** serves as the central operational index for corporate IT hardware, laptops, peripherals, and device loans. The system is engineered to run on a **corporate intranet web server**, binding to all network interfaces (`0.0.0.0:5000`) so staff across the corporate network can access the central portal from their workstations with zero external internet dependencies, remote fonts, or telemetry.

### Core Highlights
- **Overview dashboard** shows the asset mix and location charts above Recently updated. The summary cards move below the charts when space is limited. Use **Show more** to reveal additional categories or locations.
- **Shared Workflow Components**: Create/edit, transfer, pickup and return windows reuse common controls, equipment metadata and form builders. See the shared-implementation map in [Software Design Document.md](Software%20Design%20Document.md#31-shared-ui-and-workflow-ownership).
- **Corporate Intranet Multi-Host Network Architecture**: Hosted centrally on the intranet server and accessible from any workstation or host on the corporate network (`http://<server-ip>:5000`). Zero external cloud dependencies, no remote CDN scripts, and zero telemetry. All fonts use the native operating system typography stack.
- **Centralized SQLite Database**: Uses Node.js's native high-performance SQLite engine (`node:sqlite`) in WAL mode (`server/data/inventory.db`). All client workstations share the exact same synchronized database in real time with client-side offline cache resilience.
- **Corporate Brand Identity**: Built in accordance with StarPlus Energy design standards featuring Corporate Blue (`#1449d6`), Deep Navy (`#0a2547`), Slate (`#141519`), and the geometric SVG hexagon brand mark.
- **Patch notes** opens release history from the sidebar or compact Menu. Releases use patch increments for refinements and minor increments for new features.
- **Dedicated Calendar-Only Focus View**: Operators can toggle the Business Travelers module into an exclusive Calendar View that omits KPI stat cards and location panels to display solely the monthly schedule calendar.
- **Tab-Delimited TXT Import Engine**: Fast, robust client-side parser specifically designed for text files extracted from Excel. Equipment registers use `Asset Number`, `Asset Type`, `Serial Number`, `Purchase Date`, `Status`, `Issued Knox ID`, `Issued Date`, `Department`, `Location`, and `Notes`; loan lists retain their workbook columns. Supports multiline quoted headers, BOM stripping, date normalization (handling Excel serials and `1/0/1900` nulls), and auto-detecting file signatures.
- **Excel OpenXML Export**: Pure client-side `.xlsx` generator exporting the equipment register in its 10-column SPE format and maintaining 19-column parity with corporate loan spreadsheets, backed by automated pre-import restore snapshots.
- **States Version 1.0.0 State Engine**: Strict operational states (`Available`, `Assigned`, `On loan`, `Damaged`, `Under repair`, `Retired`) with invariant validation.
- **Passive Verification & Sync Service**: Background synchronization engine that automatically reconciles loan checkouts and returns with the asset inventory register without manual user intervention.
- **Return to IT Department Workflow**: Returned assets use owner **IT Department** and default location **IT Office**, with status **Available** unless maintenance or retirement rules apply. Prior custody remains in the audit history.
- **Direct Click-to-Transfer**: Clicking an asset holder's badge in the table opens the **Change Ownership Modal** directly, eliminating redundant table action columns.

---

## Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Backend & Web Server** | **Node.js 22+ & Express 5** | High-performance HTTP API & static SPA server |
| **Database** | **SQLite (`node:sqlite`)** | Embedded persistent database in WAL mode (`server/data/inventory.db`) |
| **Network Architecture** | **Corporate Intranet (`0.0.0.0:5000`)** | Multi-host intranet connectivity with dynamic CORS for LAN subnets |
| **Frontend Framework** | **React 19** (`^19.0.0`) | Modern component model with concurrent rendering & optimistic UI |
| **Bundler & Dev Server** | **Vite 6** (`^6.0.0`) | Lightning-fast HMR and optimized production build |
| **Routing** | **React Router 7** (`^7.0.0`) | Client-side Single Page Application routing with Express SPA fallback |
| **Styling** | **Vanilla CSS** | Design tokens via CSS variables; zero runtime CSS-in-JS or Tailwind |
| **Typography** | **System Font Stack** | Native OS fonts (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto...`) |
| **Client Cache** | **Browser Storage** | LocalStorage backup cache for fast load and offline resilience |
| **Data Exchange Engine** | **Delimited Text Parser & OpenXML Generator** | In-browser Excel TXT extraction parser and zero-dependency `.xlsx` exporter |

---

## Application Views

In **Add asset**, the selected category suggests the next number. For example, if the highest monitor number is SPE-6549, the form suggests SPE-6550. You can type your own asset number.

On phones and tablets, open **Menu** to choose a page or read **Patch notes**. Selecting a page or pressing Escape closes the menu. The initials beside **Sign Out** open your profile. Use Tab to reach the skip link or move through a dialog. Press Escape to return focus to the opener when it is still available.

1. **Operations Dashboard (`/`)**: Fleet KPIs (Available, Assigned, On loan, Issues, Overdue), category and location mix breakdowns, and quick filtered lists. Selecting another location or dashboard filter starts its asset list on page 1.
2. **Asset Register (`/assets`)**: Search, filters, and the Columns selector share a toolbar when space allows. Non-MES hardware inventory with sortable column headers (asset number ascending by default), multi-column filtering, drag-to-select rows, bulk status updates, admin-only asset deletion, and direct click-to-transfer ownership badges. Direct assignments place an asset at its owner's department location when available. Supports TXT and XLSX imports.
3. **Assignments & Pickups (`/loans`)**: Manage employee laptop assignments and business-traveler equipment checkouts together. Knox ID is the only required field when adding a schedule; assignee name and PC asset number are optional. Check Picked up to reveal the pickup date and record a handover directly. At handover, assigned assets including laptops and monitors move to the borrower's department location; the schedule retains its rental location, which is the fallback when no department is recorded. Search laptops, MES PCs, and PCs in the PC field, and registered monitors in the monitor field. Use Edit in the toolbar to open the full editor when selecting a row. The table displays PC asset numbers and supports search, status filters, a shared pickup-readiness toggle, a sortable Location column in every tab, compact resizable columns, return details, and an **Unreturned** tab for overdue items remaining after a partial return and for overdue equipment held by transfer recipients. Return forms let operators select returned devices and accessories with checkboxes, enter received asset numbers, and adjust accessory quantities. A partial return splits the received items into a completed record and the remaining items into a linked active or overdue record. On startup, older unsplit partial returns are backed up and converted to the same linked records, with returned device custody history reconciled when safe. Read-only return summaries show only nonzero received quantities; zero values remain available in return forms to record missing items. Device selection and asset inputs align on one row; accessory names have room beside compact count fields.
4. **In & Out Calendar (`/calendar`)**: Business traveler chips show **BZTR**. The calendar grid, filters, and monthly summary use ↓ for checkout and ↑ for return. The direction filters show the arrow, label, and count. Unified schedule tracking hardware checkouts (Out) and returns (In) across all user types (SPE employees and business travelers), without summary cards or an explanatory subtitle above the calendar. Add Schedule fills the start date with the selected calendar day. Day details use a compact, resizable table with Name, Knox ID, Borrower, Department, Location, a Ready switch for outgoing schedules, due or pickup time, Equipment, and available Actions. Asset numbers and models appear as Asset tags within Equipment; empty schedule sections are hidden. Incoming rows show only meaningful Overdue or Returned badges beside the due date. Row text uses consistent compact typography. Per-schedule Edit buttons, labeled by person or Knox ID, share a toolbar row with visibility toggles and Add Schedule; clicking a table row also opens its edit form. Closing the editor returns to the same day details. The day-detail close control stays clear of the filter tabs. Features real-time filtering by requester type (`Business traveler` vs `SPE employee`), individual requester selection, flow direction (`Out / Checkout` vs `In / Return`), location, keyword search, and shared **Hide picked up** (on by default) and **Hide returned** switches that update events, counts and day details. Calendar visibility choices persist independently in the browser for this page and Business Travelers.
5. **Business Travelers (`/business-travelers`)**: Dedicated mobile workforce custody; features focused **Calendar View**, **Roster List** with 1-click full-screen mode, **Overdue Only** urgent triage with a copyable `knox_a;knox_b;knox_c;` list and outstanding equipment labels (including registered asset numbers), location distribution breakdown, and direct return workflows. Calendar visibility toggles are remembered in the browser. The day dialog uses the shared schedule table and reopens on the same date after editing. Scheduling from that dialog prefills the start date.
6. **Asset & Organization Directory (`/directory`)**: Manage asset categories, statuses, departments, and locations. Add custom statuses here or from asset forms. Search and sort directory entries, and manage them with Select, Edit and bulk deletion. Rename in-use locations to update linked asset and assignment/loan records; an existing destination name merges the locations. Deletion is restricted to unused values. Card headings stay pinned while lists scroll, and + Add fits on one line.
7. **Data Exchange (`/exchange`)**: Tab-delimited TXT import, reference-format `.xlsx` export and interactive preview. Restore point history is managed separately in Backup & Restore. Loan imports share matching rules with the preview and client merge to update existing records even when import IDs change.
8. **Patch History & Changelog (`/patch-history` and `/changelog`)** provides a version dropdown, keyword search, release type filters, and detailed notes.
9. **Backup & Restore (`/backups`, admin only)**: Create a manual inventory restore point, refresh the history, restore a selected snapshot, or permanently delete a selected restore point after confirmation. A compact contained table shows up to 50 restore points, newest first. Restoring inventory does not change user accounts. The Daily database backups table lists the saved time, absolute server file path, and size for each full SQLite backup.
10. **User Management (`/users`, admin only)**: Search, create, edit and delete accounts, assign Admin/Operator roles, reset passwords, review each account’s last access date (most recent successful sign-in), and inspect recent server access and activity logs with client IPs. Request bodies and passwords are not logged.
11. **My Profile (`/profile`)**: Click your name in the top bar to view your account. Username and Knox ID are one account identity, shown as a single **Knox ID** field. Admins can edit their Knox ID, name and job title; operators see read-only account details and can change only their own password, using the current password and a new password of at least six characters.

---

### Automatic database backups

Open **Backup & Restore → Daily database backups** to turn daily backups on or off. Choose a server folder with **Browse** or enter its full path. Select **Save settings** to apply the change. The server uses the saved settings on its next check within a minute and after restart. The initial folder comes from `BACKUP_DIR` or defaults to the `backups` folder beside the active database. Choose a folder outside the public frontend directory that the server can write to.

When enabled, the server saves one full SQLite file per server-local day in the selected folder and retries failed backups at the next check. The table lists files in that folder. Earlier files remain in their original folders. Select **Edit**, click **Delete** on a file, and confirm its full path to remove it from the server. Deleting today’s backup pauses automatic backups for that folder until the next server-local day.

To recover the full database from a daily file, stop all server instances using DB_PATH. Preserve the live database and any WAL or shared-memory sidecar files together in a separate folder. Copy the selected backup to DB_PATH and restart the server. Recovery from a daily file includes the saved accounts and audit history.

### Asset and custody workflows

In **Record assignment or loan**, the **Picked up** checkbox sits beside Due date. Keep it unchecked for a schedule; checking it reveals the pickup date. Scheduled full-detail editing omits return time, and return actions require a completed pickup. The In & Out day view uses full-width rows and removes picked-up or completed records from outgoing schedules, with counts and open-day details refreshed from current records. The outgoing Status column includes a compact pickup readiness switch. Long values wrap within their cells, and the table scrolls horizontally on narrow screens.

At handover or direct assignment, the assigned assets' location follows the recorded owner department; a loan schedule keeps its rental location for reference. When no department is available at handover, the rental location is used as the asset location.

Click a Directory status, category, department, or location to open its matching asset list. Search the list and open an asset to edit its location or other details; saving returns to the refreshed list. Use Select to rename or delete unused directory values. Asset number edits persist and update linked custody and ownership-history references together; duplicate numbers are rejected and failed saves keep the form open.

All asset types include optional **Purchase date** and **Warranty expiration date**. Enter and view these dates as **DD-MM-YYYY**; for example, `07-10-2023` means 7 October 2023. Dates are stored internally as ISO calendar dates. The warranty date must be on or after the purchase date when both are supplied. Dates persist through editing, database backup/restore, and equipment import/export; exports append a warranty column when a recorded value needs it. Restart the backend after upgrading to add the warranty database column automatically.

Returned devices move to **IT Department**. The existing **Under repair → service center** location rule remains in effect, and the original rental location remains on the custody record.

Clearing an existing asset's **Current holder** and saving records a return to **IT Department** in Ownership History, including the previous holder and timestamp. The linked pickup records the returned device so synchronization keeps it in IT custody. Other devices and accessories remain outstanding until checked in.

**Available** means IT custody: the current holder is **IT Department**, including after single or bulk status changes. Startup repairs existing Available records with blank or stale holders and fills missing ownership history once. When an earlier return date is unknown, the added entry identifies the custody reconciliation time rather than claiming a historical return date.

**Assignments & Pickups** brings employee laptop assignments and business-traveler equipment checkouts together. Both use the same Scheduled pickup list; picked-up employee equipment appears under **Assigned**, while business-traveler checkouts appear under **Loans**. Return records capture the laptop asset number actually received, including missing or substituted laptops. Hover over the page title to read the overview. The tabs and page actions share one toolbar row when space allows. The existing `/loans` address continues to open this page.

Drag a column header’s right edge to resize it in data tables, including asset registers, traveler lists, calendar day details, and history tables. Data tables size their default columns to the content. Assignments & Pickups fits columns to visible values and shares spare width across the table. On small screens, text can wrap and the table scrolls horizontally. Return and Undo stay together. A focused resize handle also responds to the Left and Right arrow keys. Requested equipment appears on one line in the PC asset column. In Assignments & Pickups, Knox ID automatically widens for longer IDs. Drag the header edge to override the suggested width.

Employee and traveler requests without a pickup remain in the Assignments & Pickups **Scheduled** tab. Its columns begin with Action, **Ready**, and Borrower type. The Ready column in Scheduled and All records shows a switch for equipment awaiting pickup. Scheduled omits pickup, return, and status columns. Expanded Scheduled details and scheduled full editing omit return time. Overdue also omits the return date column and expanded return time. Rental locations offer Directory suggestions and accept typed values. Requested PC and monitor flags can be edited in full details and confirmed alongside actual asset numbers during pickup.

For an outstanding picked-up loan, expand its row and choose **Transfer equipment**. Select all items or individual items and quantities, then enter the new owner's Knox ID, optional name and destination location. The location defaults to the source loan or selected pickup schedule and can be chosen from Directory suggestions or typed. Transfers create a linked recipient custody record and ownership history for registered devices. A partial transfer also creates an archived **Transferred** record containing only the moved items, while the sender keeps the remaining equipment under their assignment or loan. This also applies to older records with device details stored only in the equipment list. The records retain transfer links so each asset can be traced across owners. A fully transferred source is archived with a **Transferred** label. Transfers do not record a physical return.

Choose **Recipient / pickup schedule** to fulfill an existing schedule by transfer. Review the loaded recipient and dates before confirming. Business travelers require valid start and end dates, with the end on or after the start. The selected schedule receives the actual transferred equipment and pickup timestamp, clears its readiness flag, and moves out of Scheduled. Expand the assignment row to see **Pickup by transfer** beside the pickup time. Planned quantities are replaced by the actual handover; a different preselected PC or monitor must be corrected on the schedule first.

### Import matching and cleanup

Repeat loan imports match existing IDs first, then asset and Knox ID/name with start, pickup, or return dates. If only one side lacks start and pickup dates, an asset/person match is used only when there is a single candidate. Blank imported start dates remain blank.

Imports remove exact duplicate records. On server startup, cleanup first saves a database restore point, clears impossible start dates later than the return date on records without a pickup date, and removes exact duplicates. Records with differing details remain available for review. Restart the server to apply startup cleanup; its backup appears in the admin Backup & Restore history.

## Development & Server Deployment

### Prerequisites
- Node.js (v22+ recommended for native `node:sqlite`)
- Modern web browser across corporate workstations (Chrome, Edge, Firefox, Safari)

### Production Server Deployment (Corporate Intranet)

```bash
# 1. Install dependencies
npm install

# 2. Build production frontend bundle into dist/
npm run build

# 3. Start central intranet server (hosts web portal & API)
npm start
# or: npm run server
```

The server binds to `0.0.0.0:5000` and displays:
- **Local Access**: `http://localhost:5000`
- **Corporate Intranet URL**: `http://<server-ip>:5000` (e.g. `http://10.37.41.33:5000`)
- **System Health & DB Stats**: `http://<server-ip>:5000/api/health`

Any workstation on the corporate network can navigate to `http://<server-ip>:5000` to access the portal. All changes are immediately saved to the centralized SQLite database on the server.

**Accounts and permissions:** Asset deletion, including bulk deletion in Assets and MES, requires a signed-in admin account. Operators retain asset editing, import and export. Backup & Restore and User Management also require a real saved admin account, even when `AUTH_OPTIONAL` permits other intranet operations. Initial environment accounts are provisioned only once on a new database; existing accounts are adopted, and later profile, role, password and deletion changes survive restart. Environment settings do not overwrite managed accounts. Account forms show one Knox ID rather than separate username and Knox ID inputs. An explicit identity edit updates both stored identifiers; existing differing identifiers remain unchanged during password-only saves. The top bar opens My Profile from your name; the former Corporate Intranet badge has been removed.

### Local Development Mode

**Option A — Single Command (Recommended):**
```bash
npm run dev:all
```
*Runs both the backend API server (port 5000) and the Vite dev server (port 5173) concurrently in one terminal.*

**Option B — Two Terminals:**
```bash
# Terminal 1: Backend server with hot watch (port 5000)
npm run server:dev

# Terminal 2: Vite dev server with HMR (port 5173)
npm run dev
```

---

### Validation and Shared Code

Run `npm test` for regression checks and `npm run build` for the production frontend. Database tests use in-memory SQLite.

Shared functions and controls own repeated business rules, import mappings, loan fields, directory panels, calendars, and server serializers. See **Technical Specification → 2.1 Shared Modules and Change Ownership** for the module map and asset location rules.

## Documentation

- **Release source of truth**: `package.json` owns the application version and `src/data/patchHistory.js` owns release notes. After changing either, run `npm run docs:sync` to update generated patch notes and documentation version metadata.
- **[Software Design Document (SDD)](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/Software%20Design%20Document.md)**: Product scope, business rules, corporate palette, state transitions, and user workflows.
- **[Technical Specification](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/Technical%20Specification.md)**: Component architecture, data schemas, passive reconciliation algorithm, and OpenXML mapping.
- **[Patch Notes](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/PATCH_NOTES.md)**: Comprehensive release history and changelog.

Business Travelers includes a **Follow-up** tab for overdue equipment, including overdue partial returns. **Copy Knox IDs** copies unique recipients as `knoxid_1;knoxid_2;...;` for email follow-up; the list is also selectable manually. Its calendar distinguishes **Incoming**, **Returning**, **Returned**, and **Overdue**, and both calendar day dialogs expose the shared pickup-readiness toggle. Transfers into a schedule replace its planned equipment with the actual transferred items. Open asset forms refresh Current holder after ownership changes, including returns to IT Department at IT Office.

Ownership changes are saved when **Confirm Ownership Change** succeeds; closing the parent asset window without saving does not undo the transfer. Previous device custody is checked in while missing accessories remain outstanding.

Calendar day dialogs use compact rows. Background refreshes discard older snapshots when a newer local database change has occurred, so a confirmed ownership transfer stays visible without saving the parent asset form.

Changing an asset to **Under repair** returns custody to **IT Department**, clears the employee department, and sets Location to **service center**. Saving a single or bulk change records the return and checks in that device from active custody; missing accessories remain outstanding.

A scheduled monitor request does not require a monitor at actual pickup. Leave its asset field blank if none can be provided; the request remains recorded, and no monitor is assigned.

Both Business Travelers and In & Out calendars show **Picked up** events on the actual pickup date. Open a date to see the shared pickup row with recipient, pickup time, PC, monitor and location. **Hide picked up** is enabled by default in both calendars and is available beside **Hide returned** in the toolbar and each day dialog. The controls stay synchronized with visible events and counts. Showing or hiding pickup events leaves upcoming returns and overdue entries available.

**Build and data preservation:** `npm run build` generates frontend code in `dist`; it does not import TXT files or replace the SQLite database. Keep the existing database and its configured `DB_PATH` when deploying code. Reloads never upload browser cache automatically, and server restarts do not repopulate sample assets, loans or employees. Missing browser caches start empty; a successful server snapshot is authoritative even when it contains no records. Import data explicitly through Data Exchange; admins restore inventory through Backup & Restore.

Business Travelers **Reminder** lists picked-up business-traveler equipment due today through the next **7 calendar days**, nearest due date first. Copy unique recipients as `knoxidA;knoxidB;` with **Copy Knox IDs**, or select the displayed text manually. Follow-up and Reminder share the same contact-list UI and hide Location distribution. **Overdue Only** lists which equipment items are still out; click a data-column header to change the sort. It starts with the earliest due date. Click a column header in Roster List, Follow-up, or Reminder to sort all matching records. Click again to reverse the order. Travel Dates in the roster sorts by start date.

Accessory counts use one shared normalization rule across create, edit, pickup, return and transfer: `01` becomes `1`, and `00` becomes `0`. The same rule applies when saving through the API or importing records. PC and monitor asset numbers retain leading zeros; Others / Peripherals stays text. Existing stored records are not bulk-rewritten during upgrades.

Date and date-time fields limit the year to four digits, up to 9999, across asset and custody forms. Existing date limits and optional-field clearing still apply. Purchase and warranty fields keep their DD-MM-YYYY format.

Pending pickup schedules preserve a blank Rental location through saving, editing and calendar display; they do not inherit IT Office or the asset location. Scheduled due-date fields prefill the current year while leaving month/day blank. The due date remains empty in saved data until all three parts form a valid date; the calendar picker is also available.

Scheduled due-date segments reserve enough width to display the full current year and MM/DD placeholders in compact loan forms. Year-only drafts still save no due date.

When transferring equipment to a pickup schedule, search by all or part of either the **Knox ID or assignee name**. Search ignores case; the selected schedule remains selected when the search changes.

**Secondee loans** use the business traveler fields, including a required Knox ID and an optional due date. Choose up to two different monitor asset numbers. Checking **Picked up** fills in the local date, hour and minute. Edit the timestamp before saving if needed.

**Select all** restores the issued devices, quantities and peripherals. **Unselect all** clears the return selection so you can check just the items received. A partial return keeps the remaining equipment on a linked record with its original due date.

For example, if a borrower brings back only a monitor, select just that monitor. The laptop stays with the borrower and its ownership history remains unchanged.

When you type a PC number during pickup, the saved loan uses the capitalization from the asset register. **Revert pickup** returns the laptop and monitors to IT and leaves devices with a later borrower in place. The page confirms the reversal after the server saves it.

In **Data Exchange**, you can select an equipment file and a loan file in either order. The preview checks the equipment list before creating placeholders for missing assets.

**Correcting returned quantities:** In Assignments & Pickups, open a returned record and choose **Edit full details** to correct its returned PC/monitor and accessory quantities. This section appears only after a return has been recorded. Saving recalculates Complete or Partial return status and refreshes the Unreturned list; it corrects the historical return without moving equipment from its current holder.

Editing a completed transfer sender preserves **Transferred** status and does not move equipment back from the receiver. Explicitly clearing an incorrect PC reference remains saved. If a correction after partial transfer leaves no equipment outstanding, the sender closes as Transferred. Loan edits wait for database confirmation; failed saves remain open for retry.

Opening or switching menu pages starts at the top. Changing a tab or search within the same page keeps its current scroll position.

**Revert last change** in the top bar undoes the most recent successful inventory save made after this update. Review the action, author and time, then confirm. Linked assets, custody records and directory changes are restored together. One undo is available; failed/no-op saves leave it intact, and undo consumes it. Operators can undo their own latest change when it does not remove assets; undoing asset creation or another change that removes assets requires a saved admin account. Admins can undo the latest shared change. A newer or externally changed database state requires reviewing the latest action again. Import restore history, security accounts and audit logs remain separate. Restart the backend after upgrading to enable the undo checkpoint table and endpoints.

**MES equipment register:** Data Exchange accepts `data/SPE_MES_Equipments_example.txt` and matching `.xlsx` files. Its 11 columns are Asset Number, Asset Type, Serial Number, Purchase Date, Status, Issued Knox ID, Issued Name, Issued Date, Department, Location and Notes. Issued Name is preserved separately from the Knox ID. Use **Export XLSX MES Equipments** to download MES assets in this layout as `SPE_MES_Equipments_YYYY-MM-DD.xlsx`. MES assets are identified by their MES asset type or MES-prefixed register number; MES Monitor is available in monitor searches. Restart the backend once after upgrading to add the optional issue metadata columns. Existing records are preserved, and importing remains an explicit action.

Unsaved asset typing stays in place during background refresh. Untouched fields can refresh from the database, while saved ownership transfers update custody fields without clearing unrelated notes or serial edits. Opening a different asset starts its own draft.

**MES (`/mes`):** Manage MES PCs, monitors and other MES equipment separately from the standard Assets page. Both registers share the same records, editing, ownership and bulk actions. Imports must match the selected register; MES exports use the eleven-column MES Excel format. Editable department and location dropdowns show the full Directory list on focus or reopening, support typing to filter, and scroll through longer lists.

In Assets and MES, click **Category** or **Status** to filter. The selected value replaces the heading and appears on a blue background. Choose **All categories** or **All statuses** to clear it. Use the separate sort arrow to reorder rows. The dropdown for a hidden column moves beside search, where both filters also appear in MES Location view. Category options show counts for the current register, including unused Directory categories and uncategorized equipment when present. Category, status, and search combine across pagination, exports, and MES location counts. Changing category clears the row selection and returns to page one. The open menus give each option extra padding and highlight the current selection in browsers that support customizable dropdowns.

On the MES page, switch between **Assets** and **Location**. Each occupied location shows its total assets and counts by equipment type. Click its row to browse and edit the equipment there. Category, search and status filters apply to the counts and lists.

Asset add/edit dialogs, including MES, use a searchable Department dropdown. Type to filter Directory entries, choose with the mouse or arrow keys and Enter, or enter a custom department. Reopen the dropdown to see all choices; + Add still creates a Directory entry.

**Rows per page:** Overview, Assets, MES, and Assignments & Pickups show 15 rows per page by default. Choose 10, 15, 20 or 30 with **Rows per page** at the top right, then use First, Previous, Next or Last below the records. List table headers stay visible and cover the rows scrolling beneath them. On Overview, the records table reaches the panel edges. Asset number and Location fit the visible contents, and Latest change fills the remaining space. Extra space separates the buttons in each pair. Search, filters and sorting apply to the full matching list. MES Location rows and expanded asset lists also use the selected page size; location totals include every matching asset. Exports include all matching assets.

The top left shows the selected-row count. Use checkboxes, drag across rows, or Shift-click a range on the current page. Select-all affects only that page; selections on other pages remain. Use Clear selection to deselect everything.

Start a drag directly on a row checkbox and release over another checkbox to select the range. Starting on an already selected checkbox clears the dragged range. A normal click still toggles only that row.

**Directory field spacing:** Rental location and Department remove leading and trailing spaces when leaving the field and saving. Spaces between words remain unchanged. The same behavior applies to shared forms, pickup, transfers, bulk asset changes and imports; a blank scheduled location stays blank.

**Department links:** Saving a department on an asset, assignment/pickup record or employee automatically registers it in Directory. Dropdown choices refresh from the same saved data. Departments referenced by historical assignment/pickup records remain In use and show their record count, even after equipment returns. Restart the backend after upgrading to register missing departments from existing history and enable automatic database linking; history itself is preserved.

The Assets and MES registers, including expanded MES location asset lists, show Asset number, Serial number, Category, Status, Current holder, Department and Location. Use **Columns** to hide or show optional columns. Serial number and Department support sorting and search.

**Overview updates:** Asset mix combines parenthesized Laptop variants (including Laptop(others) and Laptop(vendor A)) under Laptop without changing their saved categories. The asset list shows the latest actual change, before/after values, and its saved local date/time through seconds. Older records without this metadata are marked as details or time not recorded. Restart the backend after upgrading to enable automatic change recording; existing history is preserved.

**Contractor and VIP borrowers:** Choose Contractor or VIP in assignment/loan creation, editing or transfer. Both have due dates, overdue handling and On loan equipment custody like business travelers. VIP does not require a Knox ID and has a dedicated In & Out Calendar filter. A schedule still changes inventory only after pickup. These borrower types remain distinct from Employee and Business traveler; the Business Travelers page retains its traveler scope. Spreadsheet exports preserve Contractor and VIP as named borrower types, while legacy 1/0 values still represent traveler/employee. Assignment and loan forms show Department for employees.

**Date entry:** Date controls use month, day, year Tab order throughout assignment, return, asset and transfer forms. Blank dates show the current year, and datetime controls continue from date segments into time segments. The calendar picker remains available.

Click or Tab into a date segment to select its current value; typing immediately replaces that segment.

**Overview location drilldown:** Click a location in the Asset locations chart or legend to filter the Overview asset table to that location. Use **Show all locations** to clear the filter, or open the filtered asset register.

**Overview change history:** The Latest change column expands equipment updates into named item changes and before/after values, such as **Keyboard: 0 → 1**, instead of showing the raw equipment JSON.

**Transfer date/time:** Enter the date and 24-hour time directly as `MM/DD/YYYY HH:mm`, or use the adjacent calendar picker.

**Schedule multiple users.** In **Record assignment or loan**, select **Employee (Internal)** or **Business traveler** and use **Add user** below the schedule fields. New cards copy the primary user’s location, scheduled date, Laptop / PC and Monitor requests, accessory quantities, and other peripherals. Enter each card’s asset numbers separately. Business travelers also inherit the due date. Enter each recipient’s details and equipment separately. Employee cards include Department. Use **Save schedules** to save the group as individual records.

**Assignment tables** use a compact grid with plain dates and a dash for missing timestamps. The active sort column shows a direction arrow. All records includes a sortable **Last modified** column with the saved modification date and time. Expand a row using its Knox ID to see pickup and outstanding equipment details. Assignment and traveler lists, accounts, server activity, restore points and release notes use page controls to keep long lists short.

**Compact forms** use more columns on wider screens and wrap on narrow screens. Pickup and return notes sit beside the equipment checklist when there is room. Calendar week rows are shorter, and import and export cards sit side by side as space allows.

In **Edit loan** or **Edit assignment**, check **Picked up** to fill in the current timestamp. Edit it directly or use **Current time** beside the input. Unchecking an active pickup and saving moves it back to **Scheduled**. Returned and transferred records keep their recorded pickup status.

The compact edit dialog is centered vertically. Assignee type, equipment requests, and Picked up share the first row on wide screens. Tinted borders set the pickup and equipment checkboxes apart from text fields, and each label appears before its checkbox. The borrower, dates, rental location and IP address follow. Start and Due date appear side by side in create and edit forms, including additional schedule cards. The dates stack in one column when space is limited. Employee assignments hide Due date, leaving room for Department and IP address on the same desktop row. In narrow fields, the IP address prefix can wrap above the subnet and number inputs so both placeholders fit. The PC and monitor searches use compact widths.

**Recent assignment updates and editors:** Overview shows the newest asset or linked assignment/pickup change, including borrower-type edits such as Business traveler → Contractor, its saved time, and **Changed by** (signed-in name and Knox ID/username). Earlier records without an editor show Not recorded. Changes without a recorded time, including legacy date-only values, display no date and follow dated records in the default recent list. Automatic reconciliation and restore do not stamp today onto old records.

Employee custody stays **Assigned** through editing, return reverts and reconciliation; business travelers and contractors use **On loan**. Overview also shows an **Asset locations** diagram with counts and percentages alongside Asset mix. Assignments & Pickups defaults to **Pickup date descending** in Assigned and Loans, **End date ascending** in Overdue, **Return date descending** in Returned, and **Start date ascending** in the other tabs. Switching tabs restores that tab's default sort. Undated rows remain last; headers still allow manual sorting. Restart the backend once after upgrading to enable assignment change tracking and editor capture for subsequent saves.

**Ready** shows scheduled pickups with the Ready switch on, even without a laptop. Turning the switch off or completing pickup removes the record from Ready. Marking a pickup ready still moves its registered laptop to IT Cabinet. Turning readiness off leaves the location unchanged.

**Working on a smaller screen**

In **Assignments & Pickups**, use the dropdown above the sheet to switch between Scheduled, Assigned, Loans, and the other views. Counts reflect the current search. Knox ID and Assignee appear near the row actions on phones. Scroll within a wide sheet to see its other columns. Open a row to read its details without scrolling sideways.

Asset and loan forms arrange fields according to the available width. Scroll inside a long dialog to reach its remaining fields and save controls.

On narrow calendars, each day shows counts for checkouts, returns, and completed pickups when visible. Select a date to see the people and equipment for that day.

**Overview counts:** Separate cards show Total assets, Available now, Assigned assets, Loaned assets, Broken assets and Under repair. Select an Asset Mix category, location, or status card to filter the table below the dashboard. Laptop includes the variants grouped in Asset Mix. Overdue loans and Unreturned records show separate record counts and open the matching Assignments & Pickups tab, including records containing only accessories. Only overdue balances from partial returns and overdue transfer recipients appear in Unreturned.

**Current business travelers:** Overview, the sidebar badge and Business Travelers use the same count of distinct people currently holding equipment. It includes picked-up active/overdue loans and partial returns with outstanding items, including accessories. Multiple records for one Knox ID count once, ignoring case and outer spaces; a real name is used only when Knox ID is absent. Schedules, full returns, completed transfers, employees and contractors are excluded. This people count is separate from loan and unreturned record totals.

**Interactive asset diagrams:** Overview shows both Asset mix and Asset locations as diagrams. Hover a segment or legend entry to highlight it and see the count and percentage; keyboard focus and Enter/Space offer the same details. Both charts share the same interaction behavior. Asset locations shows up to five legend entries initially; choose **Show more** to see all locations or **Show less** to fold the list again. The diagram and totals always include every location.

**IT custody and storage:** An asset can be held by IT Department while located in IT Storage room or another Directory location. Changing that location persists through saving, synchronization and restart, including Damaged and Retired equipment. A real return still defaults to IT Office; Under repair still requires service center.

Active custody details include a separate Swap equipment action. Select items in both directions; unselected equipment stays with its user, and registered device ownership history is updated.

Equipment swap partner selection is searchable by assignee name, Knox ID, or borrower type. Expanded custody actions wrap beneath the borrower header for better alignment.

Changing the owner on an active assignment or loan records the new owner for both laptop and monitor assets. At pickup, both registered devices follow the owner's location, including an Employee's department, even if a monitor asset number differs in letter case. Returns and pickup reversals are also recorded in ownership history. Only employee records can store a department. VIP records do not require a Knox ID. Laptop category variants remain searchable in assignment pickers.

# StarPlus Energy Asset Management System — Technical Specification

| Metadata | Details |
| :--- | :--- |
| **Specification Version** | **v1.44.3** |
| **System Name** | StarPlus Energy Asset Management System (SPE-AMS) |
| **Specification Status** | Approved / Production Architecture |
| **Release Date** | December 28, 2026 |
| **Target Runtime** | Corporate Intranet Server & Modern Browsers (Chromium 100+, Firefox 100+, Safari 16+) |
| **Source Repository** | [Inventory-Management-Software](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software) |
| **Related Documents** | [Software Design Document.md](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/Software%20Design%20Document.md), [PATCH_NOTES.md](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/PATCH_NOTES.md) |

---

## 1. Technology Stack Architecture

The system is engineered as a **Corporate Intranet Client-Server Application**, hosted centrally on an intranet server (`0.0.0.0:5000`) and accessible to multiple workstations across the corporate network, with centralized SQLite database persistence, background multi-host synchronization, and local browser cache resilience.

```mermaid
graph TD
    subgraph Corporate Network Workstations ["Corporate Network Workstations"]
        ClientA["Intranet Workstation A"]
        ClientB["Intranet Workstation B"]
    end

    subgraph CentralServerTier ["Central Intranet Server: Node.js / Express 5"]
        Server["Express Server on 0.0.0.0:5000"]
        SPAFallback["Static Client Dist & SPA Fallback"]
        APIRouter["REST API Routes /api/*"]
        SQLite[("Native SQLite DB inventory.db")]
    end

    ClientA <-->|HTTP / CORS LAN| Server
    ClientB <-->|HTTP / CORS LAN| Server
    Server --> SPAFallback
    Server --> APIRouter
    APIRouter --> SQLite
```

### 1.1 Stack Specification

| Tier | Technology | Version | Purpose & Rationale |
| :--- | :--- | :--- | :--- |
| **Server & HTTP** | **Node.js & Express** | `^5.3.0` | High-performance server binding to `0.0.0.0:5000` with LAN CORS and static SPA hosting. |
| **Database** | **SQLite (`node:sqlite`)** | Native Node.js | Centralized embedded database in WAL mode (`server/data/inventory.db`) with full transactional persistence. |
| **UI Library** | **React** | `^19.0.0` | Declarative UI rendering, modern hooks (`useCallback`, `useMemo`), optimistic mutations. |
| **DOM Renderer** | **React DOM** | `^19.0.0` | Client-side DOM mounting and tree reconciliation. |
| **Build Tooling** | **Vite** | `^6.0.0` | Sub-second cold starts, Hot Module Replacement (HMR), tree-shaken static production bundling. |
| **Vite Plugin** | **@vitejs/plugin-react** | `^4.3.0` | Fast Refresh transform pipeline. |
| **Client Routing** | **React Router** | `^7.0.0` | Lightweight declarative SPA routing (`BrowserRouter`, `Routes`, `Route`, `useNavigate`, `useLocation`). |
| **Styling** | **Vanilla CSS** | Standard CSS3 | CSS Custom Properties (`--blue: #1449d6`, `--ink: #141519`, etc.), responsive flexbox/grid. No Tailwind runtime or precompiler dependencies. |
| **Typography** | **System Font Stack** | Native OS | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto...` ensuring clean native rendering without remote font downloads. |
| **Client Cache** | **LocalStorage Engine** | Web Storage API | Client-side snapshot cache for instantaneous initial paint and offline network disconnection fallback. |
| **Spreadsheet Engine** | **Native OpenXML** | Custom ES Module | Zero-dependency pure JavaScript `.xlsx` parser/generator utilizing raw ZIP/DEFLATE OpenXML structures. |

---

## 2. Component Architecture & Directory Structure

```
Inventory-Management-Software/
├── index.html                   # HTML entry point (clean system typography, zero CDNs)
├── package.json                 # Project manifest (version sourced from package.json)
├── vite.config.js               # Vite 6 configuration with React plugin & loopback IPv4 proxy
├── server/                      # Shared Corporate Intranet Express & SQLite Backend
│   ├── index.js                 # Express 5 server binding to 0.0.0.0:5000, LAN CORS, SPA fallback
│   ├── config.js                # Server configuration (port, host, dbPath, admin & operator accounts)
│   ├── db/
│   │   ├── database.js          # Native SQLite startup, WAL mode, seed, audit & snapshots
│   │   └── schema.js            # Table setup and additive schema upgrades
│   ├── middleware/
│   │   └── auth.js              # Authentication & JWT/cookie token verification
│   └── routes/
│       ├── assets.js            # Hardware inventory CRUD, batch operations, ownership transfer
│       ├── loans.js             # Custody checkouts, pickups, returns, accessory tracking
│       ├── directory.js         # Employees, departments, locations, transfer reasons
│       ├── stats.js             # Fleet KPIs and audit logs
│       ├── exchange.js          # Full DB export, TXT import with rollback snapshot, and revert
│       └── auth.js              # User login, logout, profile, and user management
├── src/
│   ├── main.jsx                 # Application entry point
│   ├── App.jsx                  # HashRouter and context providers
│   ├── appRoutes.jsx            # Shared route paths, aliases, titles, and navigation metadata
│   ├── index.css                # StarPlus Energy design system, tokens, and utility classes
│   ├── components/
│   │   ├── AppShell.jsx         # Global layout shell (Sidebar + Main panel + PatchHistoryModal + Toast)
│   │   ├── Sidebar.jsx          # Responsive navigation, brand mark, and Patch Notes
│   │   ├── TopBar.jsx           # Compact title, account controls, and undo action
│   │   ├── InOutCalendar.jsx    # Unified in/out schedule calendar with requester filtering & day inspection
│   │   ├── PatchHistoryModal.jsx# In-app release notes viewer per version with search & filtering
│   │   ├── TravelerCalendar.jsx # Monthly schedule calendar with location filtering & day inspection
│   │   ├── Modal.jsx            # Accessible overlay modal dialog with backdrop dismiss
│   │   ├── AssetTable.jsx       # Interactive data grid, drag selection, batch actions, click-to-transfer badges
│   │   ├── AssetForm.jsx        # Asset registration and editing modal form
│   │   ├── ChangeOwnerModal.jsx # Direct ownership transfer dialog with custom reasons
│   │   ├── LoanForm.jsx         # Internal loan checkout form with equipment checklist
│   │   ├── StatCard.jsx         # High-level KPI metric card with icon & status styling
│   │   ├── BarChart.jsx         # Category distribution chart
│   │   └── Toast.jsx            # Non-blocking feedback notification toast
│   ├── pages/
│   │   ├── OverviewPage.jsx     # Executive dashboard, KPIs, quick filters, category mix
│   │   ├── AssetsPage.jsx       # Hardware inventory register, multi-column search, batch operations
│   │   ├── LoansPage.jsx        # Searchable custody records, editable pickup/return details, overdue tracking
│   │   ├── CalendarPage.jsx     # Dedicated In & Out Calendar with multi-tier requester filtering
│   │   ├── BusinessTravelersPage.jsx # Mobile workforce roster list, overdue triage, location matrix
│   │   ├── DirectoryPage.jsx    # Employees with Knox IDs, departments, facility locations
│   │   └── ExchangePage.jsx     # TXT import (extracted from Excel) & 1:1 Excel export (.xlsx)
│   ├── hooks/
│   │   ├── useDb.jsx            # Database context hook providing data access, sync & mutations
│   │   └── useToast.jsx         # Toast notification dispatch hook
│   ├── lib/
│   │   ├── api.js               # Enterprise REST API client (Fetch wrapper with Bearer token & cookies)
│   │   ├── assetExcel.js        # Equipment register column mapping & row serialization
│   │   ├── assetIntegrity.js    # States Version 1.0.0 state machine, passive sync, history engine
│   │   ├── constants.js         # APP_VERSION (derived from package.json), status enums, Excel headers, default reasons
│   │   ├── db.js                # LocalStorage engine, import backup snapshots, transfer reasons cache
│   │   ├── txtImport.js         # Delimited text parser & format detector for TXT extracted from Excel
│   │   ├── utils.js             # Date formatters (ISO, readable), ID generators, sanitizers
│   │   └── xlsx.js              # Pure JavaScript OpenXML (.xlsx) builder and parser
│   └── data/
│       ├── patchHistory.js      # Structured release notes data per version (SemVer 2.0.0)
│       └── seed.js              # Sample fixtures and reference defaults; operational samples are not automatically loaded
```

---

### 2.1 Shared Modules and Change Ownership

Update the shared module for a rule or field mapping, then import it at each caller instead of copying the implementation.

| Module | Responsibility |
| :--- | :--- |
| `shared/referenceData.js` | Default asset statuses, transfer reasons, and location names used by both application tiers. |
| `shared/assetRules.js` | Location normalization, repair destinations, and asset status transitions during loan edits and returns. |
| `shared/assetDates.js`, `shared/dateTime.js` | Calendar-date validation and explicit DD-MM-YYYY form / MM-DD-YYYY legacy import conversion; local display of zoned timestamps without changing their stored instant. |
| `shared/assetReferences.js`, `shared/assetReturns.js` | Exact device-reference renaming and per-device return accounting across linked custody records. |
| `shared/loanRules.js`, `shared/loanIdentity.js` | Returned-loan detection, traveler classification, and import matching identities. |
| `src/lib/equipmentSchema.js`, `spreadsheetValues.js` | Equipment column aliases, status translations, header lookup, and spreadsheet value parsing shared by TXT and XLSX paths. |
| `src/lib/loanEquipment.js`, `loanSelectors.js` | Checklist mappings, partial returns/transfers, loan grouping, and search. |
| `src/lib/calendarDates.js`, `src/hooks/useCalendarMonth.js` | Calendar date calculations and month navigation. |
| `CalendarMonthGrid`, `CalendarDayScheduleTable`, `CalendarDayFilters` | Shared keyboard-accessible month cells, resizable day rows, and selected-day filters. |
| `LoanPickupModal`, `LoanDetailsRow` | Pickup confirmation and expanded custody details used by the assignment page. |
| `server/db/schema.js` | Reusable, idempotent SQLite schema setup for startup and in-memory integration fixtures. |
| `src/lib/inOutSchedule.js`, `transferNotes.js` | Pending pickup indexes shared by both calendars and readable presentation of legacy generated transfer notes. |
| `src/components/DirectoryPanel.jsx`, `DirectorySelect.jsx`, `LoanEquipmentFields.jsx`, `IPAddressFields.jsx` | Reusable directory and loan form controls. Directory card button labels stay on one line. |
| `src/lib/databaseLocations.js` | Immutable location normalization for browser cache, imports, restores, and state updates. |
| `server/lib/assetRows.js`, `loanRows.js` | Shared database row serialization; explicit API and export profiles retain their respective defaults. |
| `server/lib/assetLocations.js`, `assetLoans.js`, `loanDuplicates.js` | Transactional location migration, custody resets, and exact duplicate loan cleanup. |
| `server/lib/assetCustody.js`, `assetReferences.js`, `assetReturns.js`, `assetDates.js` | Idempotent IT-custody history repair, transactional reference updates, linked device returns, and additive date-column migration. |

The default location is **IT Office**, distinct from the **IT Department** owner. Legacy **Head Office** and **IT Department** location labels normalize to IT Office on startup, import, and restore. Assets with status **Under repair** always use **service center**, which is registered in the location directory automatically. Single and batch asset forms display this destination without allowing it to be overridden while the repair status is selected. Editing an ongoing loan or returning custody preserves a repair recorded on its asset; an explicit new pickup follows the normal handover transition. At direct assignment or handover, an assigned asset's location follows its owner's department when present. A loan's rental location remains on the custody record and is used as the asset-location fallback when no department is recorded.

Run `npm test` for the built-in Node.js regression suite. Tests cover shared rules, import mappings, calendar dates, loan identities and grouping, serializers, and database migration rollback using in-memory SQLite. Run `npm run build` to check the complete frontend. Browser-local date formatting and server UTC dates retain their separate purposes.

---

## 3. Data Schema & Models (Schema Version 1.0.0)

### 3.1 Asset Master Record (`Asset`)

Purchase and warranty expiration dates are available for every asset category. Forms display and accept `DD-MM-YYYY` (for example, `07-10-2023` for 7 October 2023). AssetForm passes the explicit entry format for display, validation and serialization; import and API conventions retain their existing behavior. Shared date helpers convert values to `YYYY-MM-DD` for storage and validate calendar dates and warranty ordering without timezone shifts. Existing ISO inputs remain supported.

```typescript
interface Asset {
  id: string;                      // UUID primary key (crypto.randomUUID())
  code: string;                    // Master Asset Code (e.g., "SPE-1001", "SPE-1002")
  name: string;                    // Display name (e.g., "ThinkPad T14s Gen 3")
  category: string;                // "Laptop" | "Desktop" | "Monitor" | "Peripherals"
  model: string;                   // Hardware model string
  serial: string;                  // Manufacturer serial number
  status: AssetStatus;             // "Available" | "Assigned" | "On loan" | "Damaged" | "Under repair" | "Retired"
  location: string;                // Facility / Room (e.g., "HQ - Storage Room 2B", "Kokomo Plant")
  purchaseDate?: string;           // Optional purchase date for any asset type (ISO storage)
  warrantyExpirationDate?: string; // Optional warranty end date for any asset type (ISO storage)
  owner: string;                   // Current holder name (Employee Name or "IT Department")
  department: string;              // Assigned department (e.g., "Engineering", "Quality Control")
  condition: string;               // "New" | "Good" | "Fair" | "Needs Maintenance"
  notes: string;                   // General administrative notes
  issuedDate?: string;             // Date asset was issued to current owner
  updated: string;                 // ISO date string of last modification ("YYYY-MM-DD")
  ownershipHistory: OwnershipEntry[]; // Chronological audit trail
}
```

### 3.2 Ownership History Entry (`OwnershipEntry`)

```typescript
interface OwnershipEntry {
  id: string;                      // UUID primary key
  date: string;                    // Timestamp of event ("YYYY-MM-DD HH:mm:ss")
  previousOwner: string;           // Prior holder (e.g., "John Doe", "IT Department", or "None")
  newOwner: string;                // Incoming holder (e.g., "Jane Smith" or "IT Department")
  location?: string;               // Physical location at time of transfer
  department?: string;             // Department at time of transfer
  reason: string;                  // Standardized or custom transfer reason
  notes?: string;                  // Contextual handover notes
}
```

### 3.3 Internal Loan Record (`Loan`)

```typescript
interface Loan {
  id: string;                      // UUID primary key
  assetCode: string;               // Asset.code reference; may be empty when scheduling
  assignee: string;                // Optional borrower name, stored as an empty string if skipped
  knoxId: string;                  // Only required field in the add form and create API
  department: string;              // Borrower's department; asset destination at handover when available
  location: string;                // Checkout facility / rental location retained on this record
  ip: string;                      // Assigned static or leased IP ("105.101.x.x")
  startDate: string;               // Agreement start date ("YYYY-MM-DD")
  pickupDate?: string;             // May be supplied on creation to record handover directly
  endDate: string;                 // Scheduled return due date ("YYYY-MM-DD")
  returnDate?: string;             // Actual date hardware was returned to IT
  status: LoanStatus;              // "Scheduled" | "Active" | "Returned" | "Overdue" | "Transferred"
  equipment: EquipmentChecklist;   // Itemized accessories
  returnedEquipment?: EquipmentChecklist; // Actual returned quantities, displayed for any recorded return
  returnStatus?: 'Partial' | 'Complete'; // Return completeness independently of loan due date/status
  readyForPickup?: boolean;        // Scheduled loan preparation flag
  others?: string;                 // Miscellaneous items
  note?: string;                   // Custody instructions
  isArchived?: boolean;            // Soft-archive flag for returned or fully transferred loans
}

interface EquipmentChecklist {
  Laptop?: string;                 // Actual PC asset number; may be blank during scheduling
  RequestedPC?: boolean;           // PC requested before asset assignment
  RequestedMonitor?: boolean;      // Monitor requested before asset assignment
  Adapter: number;                 // Power adapter count
  Cable: number;                   // Power cable count
  Dongle: number;                  // USB-C / Display adapter count
  Keyboard: number;                // External keyboard count
  Mouse: number;                   // External mouse count
  Monitor: number | string;        // Legacy count or registered monitor asset code
  'Ethernet cable': number;        // RJ45 patch cable count
}
```

---

## 4. States Version 1.0.0 & State Machine Architecture

### 4.1 Asset States Taxonomy

```
+-------------------------------------------------------------------------+
|                        STATES VERSION 1.0.0                             |
+------------------+-----------------------+------------------------------+
| State Code       | Semantics             | Holder Constraint            |
+------------------+-----------------------+------------------------------+
| Available        | Available in IT custody | IT Department             |
| Assigned         | Dedicated allocation  | Named employee / department  |
| On loan          | Temporary checkout    | Active loan assignee         |
| Damaged          | Defective / offline   | IT Department / Reporting    |
| Under repair     | Active maintenance    | IT Department / Vendor       |
| Retired          | Decommissioned asset  | Decommissioned Archive       |
+------------------+-----------------------+------------------------------+
```

### 4.2 Passive Verification & Sync Service Algorithm

The application does not depend on manual user triggers to reconcile data consistency. Instead, integrity reconciliation executes across both architectural tiers:
- **Client Tier (`src/lib/assetIntegrity.js`)**: `reconcileAllAssets()` runs passively whenever the client mounts, mutates local state, regains window focus, or completes a 15-second background sync.
- **Server Tier (`server/db/database.js`)**: `reconcileAllAssetsInDb()` runs directly within the shared SQLite database during server boot, loan checkout/pickup, return processing, and data exchange imports (`/api/exchange/import`), writing normalized states directly to the database.

```mermaid
flowchart TD
    Start["Passive Sync Triggered"] --> Iterate["Iterate Through All Assets"]
    Iterate --> CheckLoan{"Asset has Active Loan?"}
    
    CheckLoan -- Yes (Picked up, unreturned) --> SetOnLoan["Set Status: On loan<br>Holder: Loan Assignee<br>Location: Loan Location"]
    CheckLoan -- No --> CheckCurrentStatus{"Current Status == On loan?"}
    
    CheckCurrentStatus -- Yes --> FreeFromLoan["Check if Asset has Employee Holder"]
    FreeFromLoan -- Has Employee Holder --> SetAssigned["Set Status: Assigned"]
    FreeFromLoan -- No Employee Holder --> SetAvailable["Set Status: Available<br>Holder: IT Department"]
    
    CheckCurrentStatus -- No --> CheckReturnedLoan{"Asset Loan was Returned?"}
    CheckReturnedLoan -- Yes --> CheckHolder{"Holder is empty or pool?"}
    CheckHolder -- Yes --> NormIT["Set Holder: IT Department<br>Set Status: Available"]
    CheckHolder -- No --> CheckHolderInvariant
    
    CheckReturnedLoan -- No --> CheckHolderInvariant{"Asset has Employee Holder<br>AND Status == Available?"}
    CheckHolderInvariant -- Yes --> FixAssigned["Enforce Status: Assigned"]
    CheckHolderInvariant -- No --> CheckAssignedWithoutHolder{"Status == Assigned<br>AND No Holder?"}
    CheckAssignedWithoutHolder -- Yes --> FixAvailable["Set Status: Available<br>Holder: IT Department"]
    CheckAssignedWithoutHolder -- No --> NextAsset["Proceed to Next Asset"]
    
    SetOnLoan --> NextAsset
    SetAssigned --> NextAsset
    SetAvailable --> NextAsset
    NormIT --> NextAsset
    FixAssigned --> NextAsset
    FixAvailable --> NextAsset
    NextAsset --> Finish["Commit Reconciled State to Shared SQLite DB & Local Cache"]
```

### 4.3 Return Workflow Specification
When a loan is returned via `returnLoan(loanId)`:
1. `loan.returnDate` is stamped with the current date (`todayIso()`).
2. `loan.status` transitions to `'Returned'`.
3. The associated asset is retrieved:
   - `asset.owner` is set strictly to `'IT Department'`.
   - `asset.department` is cleared (`''`).
   - `asset.status` transitions to `'Available'` while preserving Damaged, Under repair, Retired, or legacy Disposed maintenance states.
   - `asset.location` becomes `IT Office`; Under repair equipment retains its automatic `service center` destination.
   - An `ownershipHistory` entry is created:
     ```javascript
     createOwnershipEntry({
       previousOwner: loan.assignee,
       newOwner: 'IT Department',
       reason: 'Returned to IT Department',
       notes: `Loan completed. Returned on ${todayIso()}`
     })
     ```
4. The passive verification service validates that no other active loans exist for this asset code and commits the transaction.

Scheduled records cannot be returned through full edit, direct return, or bulk return before pickup. Historical return records remain editable. Clearing an existing holder or explicitly selecting Available records IT custody and a persistent history event; linked pickup records check in only the affected device, preserving outstanding equipment. Startup and exchange restoration repair older Available records with missing IT custody/history once, labeling observation time when the historical return date is unknown.

`POST /api/loans/:id/return` uses shared equipment accounting to store the received items on a completed Returned row and create a linked active/overdue row with only outstanding items. Returned asset tags are matched case-insensitively before asset custody and ownership history are updated. At startup, the server snapshots and converts legacy partial-return rows that have no return links; it reconciles returned-device ownership only when the recorded borrower still holds the asset and no other active custody exists.

The Scheduled table and expanded details omit return information. Overdue omits the return-date column and expanded return time, and return-date records are grouped as Returned before overdue classification.

### 4.4 Pending Schedule Presentation

Both `InOutCalendar.jsx` and `TravelerCalendar.jsx` use the pending pickup index in `src/lib/inOutSchedule.js`. Their open-day dialogs derive lists from current records instead of keeping copied event arrays. Pickup, return, or transfer removes the pending pickup event and updates counts. In & Out day details use a compact scrollable table with aligned identity, outgoing status, location, due-date, equipment, and action columns. Asset number and model are included in the Equipment cell. Incoming rows omit the mostly blank Status column and show Overdue or Returned beside the due date. Zero-result sections are not rendered. Grid placement keeps each value in its assigned cell. Outgoing status and the compact, accessible pickup readiness switch occupy the Status cell. Long values wrap within their cells, and the grid scrolls horizontally when it exceeds the dialog width. Returned-date details stay in the due-date cell, and row typography is standardized. Per-schedule edit actions appear in the visibility toolbar, labeled with their associated person or Knox ID, while row activation also opens the edit form. The day-detail close control is compact and reserved from the filter header. The calendar page omits summary cards and the explanatory subtitle, while incoming rows omit the redundant Due Today label. Both calendar templates use full-width rows with responsive inner details. Scheduled entries cannot offer return actions.

---

## 5. Direct Ownership Transfer Engine

The Assets table allows instantaneous ownership reassignment by clicking directly on the holder badge:

1. **Trigger**: User clicks `<button className="badge-clickable">` showing the current holder name.
2. **Modal Presentation**: `ChangeOwnerModal.jsx` mounts with target asset metadata pre-populated.
3. **Data Inputs**:
   - **New Owner**: Typeahead or manual input of employee name or `"IT Department"`.
   - **Department**: Optional department affiliation.
   - **Effective Date**: Defaults to current ISO timestamp.
   - **Transfer Reason**: Standard dropdown selection or custom text.
   - **Notes**: Operational commentary.
4. **Execution (`changeAssetOwner(assetId, transferData)`)**:
   - Updates `asset.owner` and `asset.department`.
   - If the new owner is blank or `newOwner === 'IT Department'`, records IT custody and enforces `status: 'Available'`.
   - If `newOwner !== 'IT Department'`, enforces `status: 'Assigned'`.
   - Appends audit entry to `asset.ownershipHistory` retaining `previousOwner`.
   - Persists state to the shared SQLite database via `api.assets.transfer` (recording audit entry in `ownership_history` and logging to `audit_logs`), updates local storage cache, and broadcasts toast notification.

---

### 5.1 Loan Equipment Transfers

`POST /api/loans/:id/transfer` accepts `knoxId`, optional `assignee`, `assigneeType`, `startDate`, `endDate`, optional `scheduleId`, and a `selection` object keyed by equipment storage names. The source must have a pickup date and remain outstanding. The new Knox ID must differ from the source owner. Business travelers and contractors require valid start and end dates with end on or after start. A selected schedule supplies recipient identity and default dates and must still await pickup. `shared/loanTransfer.js` validates device identities and quantities and splits transferred equipment from remaining custody.

`server/lib/loanTransfer.js` uses a SQLite savepoint to create the destination record or fulfill the selected schedule in place, update the source, and record ownership changes for registered PCs and monitors. A partial transfer creates a separate archived `Transferred` loan row containing only the moved equipment; the original row retains its borrower, dates, and remaining equipment. The transfer form and server share equipment lookup so older records with device or peripheral details only in the equipment list keep those items in the split. `transfer_group_id`, `transfer_parent_id`, and `transfer_recipient_id` connect the source, transfer event, and recipient rows; the public loan serializer exposes these links for asset-level tracing. Unreturned includes overdue partial returns and overdue transfer recipients identified by their parent link or transfer pickup method. A transfer alone leaves the source equipment in its existing custody lifecycle. Any failure rolls back all writes. A supplied destination location is normalized, added to the Directory if needed, and saved on the recipient record and transferred registered assets. A fully transferred source uses stored status `Transferred` and `isArchived = 1`; its table label remains Transferred in the archived lifecycle group. The transfer leaves actual return dates blank. The destination records pickup at transfer time with reviewed dates and recipient rental context. Fulfilling a schedule preserves its ID and notes, replaces planned quantities with actual transferred equipment, clears readiness, and sets `equipment.PickupMethod` to `Transfer`. The expanded assignment row displays Pickup by transfer beside its pickup time. Employee destinations have no due date.

`LoanTransferForm.jsx` provides select-all, individual item selection, numeric quantities, and a Directory-backed custom location field. It defaults to the source or selected schedule location, requires server success, and reloads the shared database before dismissing. `Confirm pickup` persists the selected PC code in both the loan asset reference and equipment checklist. Requested PC and monitor flags are retained across schedule, full edit, and pickup; rental location inputs accept Directory suggestions or manual text.

## 6. Native OpenXML Spreadsheet Engine (`lib/xlsx.js`)

To guarantee 100% offline air-gapped capability without external npm libraries or network CDNs, the application bundles a native OpenXML engine.

### 6.1 Package Architecture
The engine constructs valid ZIP-compressed OpenXML packages containing:
- `[Content_Types].xml`: Declares workbook and sheet content types.
- `_rels/.rels`: Package relationship graph.
- `xl/workbook.xml`: Sheet registry and namespaces.
- `xl/_rels/workbook.xml.rels`: Worksheet target mappings.
- `xl/worksheets/sheet1.xml`: Cell table data with row/column coordinate references.
- `xl/styles.xml`: StarPlus Energy enterprise styling (Corporate Blue headers, borders, font definitions).
- `xl/sharedStrings.xml`: Deduplicated string lookup table.

### 6.2 1:1 Schema Mapping Table

| Export Column | XML Cell Type | Source Property | Fallback / Formatting |
| :--- | :--- | :--- | :--- |
| `no` | Number | `index + 1` | `1, 2, 3...` |
| `Name` | String | `loan.assignee` | `""` |
| `Knox ID` | String | `loan.knoxId` | `""` |
| `Rental Location` | String | `asset.location \|\| loan.location` | `""` |
| `IP` | String | `loan.ip` | `""` |
| `Start Date` | String | `loan.startDate` | `YYYY-MM-DD` |
| `Pickup Date` | String | `loan.pickupDate` | `YYYY-MM-DD` |
| `End Date` | String | `loan.endDate` | `YYYY-MM-DD` |
| `Return Date` | String | `loan.returnDate` | `YYYY-MM-DD` |
| `Laptop` | String | `loan.assetCode` | `SPE-XXXX` |
| `Charging Adapter` | Number | `loan.equipment.Adapter` | Default `1` |
| `Charging Cable` | Number | `loan.equipment.Cable` | Default `1` |
| `Dongle` | Number | `loan.equipment.Dongle` | Default `0` |
| `Keyboard` | Number | `loan.equipment.Keyboard` | Default `0` |
| `Mouse` | Number | `loan.equipment.Mouse` | Default `0` |
| `Monitor` | Number | `loan.equipment.Monitor` | Default `0` |
| `Ethernet cable` | Number | `loan.equipment['Ethernet cable']` | Default `0` |
| `others` | String | `loan.others` | `""` |
| `Note` | String | `loan.note` | `""` |

### 6.3 Shared Data Exchange & Transactional Backup Engine (`server/routes/exchange.js`)

The system implements a centralized data exchange engine backed by transactional SQLite operations and audit logging:

1. **Full Database Export (`GET /api/exchange/export`)**:
   - Queries and packages all master records (`assets`, `ownership_history`, `loans`, `employees`, `departments`, `locations`, `transfer_reasons`) into a structured JSON payload.
   - Powers the client's automated multi-host synchronization (15-second polling interval and window focus events in `useDb.jsx`).

2. **Transactional Ingestion with Automated Snapshot (`POST /api/exchange/import`)**:
   - Accepts parsed asset and loan datasets extracted from `.txt` or `.xlsx` files.
   - Before executing writes, triggers `createSnapshot()` to serialize the current database state into the `import_backups` table with a unique timestamped identifier (`snap-<timestamp>`).
   - Executes mutations inside a SQLite transaction (`BEGIN TRANSACTION ... COMMIT`):
     - Inserts or updates assets based on code parity.
     - Automatically creates and records initial or overwrite history entries in `ownership_history`.
     - Resolves loan identity through `shared/loanIdentity.js`, preserving matched IDs before upserting JSON accessory checklists and soft-archive flags. The preview and client merge use the same matcher.
     - Matches exact IDs first, then asset/person identifiers and start, pickup, or return dates. When only one side lacks start/pickup dates, a single candidate is required for the asset/person fallback.
     - Preserves blank imported start dates and removes exact duplicates; the response reports imported and updated loan counts separately.
   - Automatically invokes `reconcileAllAssetsInDb()` immediately after commit to validate and enforce all States v1.0.0 rules.
   - Records an `IMPORT_DATA` event in `audit_logs` tracking snapshot ID, imported counts, and actor identity. If an error is encountered, the transaction triggers an automatic `ROLLBACK`.

3. **Admin Backup & Restore (`/backups`, inventory snapshots)**:
   - Dedicated admin history replaces the restore section in Data Exchange. The page supports manual snapshot creation, refresh, confirmed restoration and confirmed deletion; the contained table shows the newest 50 entries first. `GET /api/exchange/backup-status` supplies history, `POST /api/exchange/revert` accepts a selected `snapshotId` (or the latest snapshot when omitted), and `DELETE /api/exchange/backup/:id` removes one restore point. These actions require a real persisted admin account; deletions are recorded in `audit_logs`.
   - Executes an atomic rollback within `BEGIN TRANSACTION ... COMMIT`: wipes working tables (`ownership_history`, `assets`, `loans`, `employees`, `departments`, `locations`) and re-populates them with the exact snapshot dataset.
   - Saves current inventory before restoration and refreshes the shared cache afterward. Security users, passwords, roles and account initialization metadata are outside inventory snapshots and restoration.
   - The daily backup scheduler checks the saved enable setting and destination at startup and every minute. SQLite creates a consistent copy including committed WAL changes in a temporary file before publishing the dated file. Older supported Node versions use `VACUUM INTO`. The admin-only `GET /api/exchange/daily-backups` route returns the settings and file metadata for the selected directory. `PUT /api/exchange/daily-backups/settings` validates the server destination and persists both settings in `app_metadata`. The admin folder browser lists subdirectories for navigation. File deletion validates the displayed date, path, size, and timestamp against the file in the configured directory and records the deletion in the audit log. If the administrator deletes today’s file, the scheduler resumes daily backups in that folder on the next server-local day.

4. **Startup Duplicate Repair**:
   - Database initialization saves a restore point when cleanup is needed, clears start dates later than return dates on records without pickup dates, and removes exact duplicates using the shared semantic comparison.
   - Duplicate comparison excludes IDs and creation timestamps and canonicalizes equipment JSON. Records with differing details are retained.

5. **Loan Entry & Equipment Search**:
   - `POST /api/loans` requires Knox ID; empty asset and assignee strings are accepted. Empty asset and employee records are not created.
   - The add form can record pickup immediately. On handover, the laptop and monitor asset locations follow the borrower's department; the rental location remains on the loan record and is used as a fallback when no department is recorded. PC suggestions are filtered to Laptop, MES PC, and PC; monitor suggestions and submitted monitor codes must refer to Monitor/Monitors inventory records.
   - The Loans table displays and sorts PC asset numbers, replacing the sequence-number column.

---

## 7. Performance & Build Metrics

Production assets are generated by `npm run build`. Route pages use lazy imports and Suspense; the patch history modal and spreadsheet processing load on demand. This keeps those features out of the initial JavaScript bundle.

Use the current Vite build output for chunk sizes and gzip estimates. Bundle sizes and build duration vary by release and environment; the project does not claim a measured initial-paint guarantee.

---

## 8. Patch History Architecture & Layout Guarantees

### 8.1 Access Pattern
The patch history system is accessible via:
1. **Interactive Global Modal (`PatchHistoryModal.jsx`)**:
   - Open **Patch notes** in the sidebar or compact Menu from any page.
   - On larger screens the release cards scroll independently of the filters. A narrow or short dialog scrolls the filters and cards together to leave space for reading the notes.
2. **Dedicated Full-Page Route (`PatchHistoryPage.jsx`)**:
   - Routed at `/patch-history` and `/changelog` for direct deep-linking when needed.

### 8.2 Layout Overflow & Obscurity Prevention
- The desktop sidebar scrolls independently. At viewport widths up to 960px, a Menu button exposes the same navigation in a wrapping grid. Its `aria-expanded` state controls visibility. Escape restores focus to the button.
- **Card Flex-Shrink Prevention**: `.patch-card`, `.patch-card-header`, and `.patch-card-body` are configured with `flex-shrink: 0 !important; min-height: min-content !important;`. This prevents CSS flexbox from squishing cards into flat horizontal lines when multiple versions are expanded, allowing the cards to render at full natural height with an active vertical scrollbar on `.patch-cards-stream`.
- The main flex item and grid tracks can shrink below the intrinsic width of their tables. Table wrappers scroll locally and retain sticky headers. The active dialog owns scrolling while open and its height is limited by the dynamic viewport.
- Ready filters Scheduled by `readyForPickup` and `isPendingPickup` independently of asset location. On a transition to ready, the server saves readiness and the linked laptop location together. Other equipment stays in place. Laptops under repair must remain at the service center.

- At widths up to 660px the assignment selector and the desktop tabs share the same record groups and search counts. A media query listener moves borrower columns and their headers together without resetting sorting, pagination, or row expansion. The expanded detail card uses the sheet container's available width and stays visible as the user scrolls horizontally.
- **Exclusive Calendar View**: On `/business-travelers`, activating Calendar View cleanly hides KPI stat cards, location breakdown lists, overdue blocks, and roster tables, ensuring the schedule calendar receives 100% of the focus area.


## 9. Shared Workflow Contracts & Release Maintenance

- Directory location rename accepts names or IDs. It updates asset and assignment/loan references atomically; naming an existing destination merges into that entry and preserves its ID. Trim outer whitespace, preserve internal spaces, and reject deletion while assets use a location. Historical rental records do not recreate deleted directory values.
- New transfer recipients default to Business traveler; selecting a pickup schedule retains its borrower type. Transfer windows persist the selected effective timestamp. Ownership history uses saved dates rather than generating a new date during rendering.
- Shared pickup/return forms group PC and monitor asset-number fields with accessory quantity inputs. Quantities are whole numbers at least zero; adapter/cable default to 1 only when PC is requested. Others / Peripherals is text. A standalone PC value of 1 denotes a quantity/request and is not tracked as an asset number.
- Scheduled and All records share the pickup-readiness switch; readiness is inapplicable after pickup or return. Every custody tab includes the shared sortable Location column. Calendar Hide returned filters the event index used by grid cells, summary counts and open-day details.
- Common form initialization, validation, payload creation and partial-return accounting live in src/lib/loanForms.js. Equipment metadata lives in shared/equipment.js; defaults live in shared/referenceData.js. The design document lists component ownership.
- Every completed code update includes a SemVer increment, a new structured release-history entry and affected-document updates. npm run docs:sync generates patch notes and synchronizes manifest, lockfile and document metadata; previous releases remain unchanged.

### Traveler follow-up and transfer synchronization

`src/lib/travelerFollowUp.js` uses `groupLoans` for overdue and partial-return eligibility. Recipient output excludes blank IDs, deduplicates case-insensitively, sorts IDs, and appends `;` after every recipient. Clipboard failure leaves a read-only selectable list available. Traveler calendar return filters distinguish future/current expected returns, actual returns and overdue picked-up equipment; pending pickups do not produce return events. `CalendarPickupReadiness` uses the shared `PickupReadiness` control and `setLoanReadyForPickup` in both day dialogs. Scheduled transfer equipment is replaced rather than checked against the plan; existing transaction rollback and recipient/date validation remain enforced. AssetForm resynchronizes its draft when the saved asset object changes, so ownership transfers update open details immediately.

The asset-transfer endpoint applies `recordHolderReturn` for both returns to IT and changes to another holder, inside the same asset/history transaction. Responses include affected loans for cache synchronization. Employee creation uses UUID-based IDs. Regression coverage transfers without an asset PUT, reads a fresh export and reconciles it, verifying that the new holder persists and missing accessories remain outstanding. The Business Travelers day view omits the Scheduled badge for pending pickups.

`DbProvider` captures the current database revision before background export requests and rejects the response if a local state write occurred before completion. This prevents pre-transfer snapshots from overwriting the saved holder in the browser cache. Calendar row CSS shares content-sized flex regions in both calendar modules, with wrapping values, compact actions and an 850px breakpoint for details wrapping.

`normalizeAvailableAsset` also enforces IT custody for Under repair. `getHolderReturnChanges` recognizes a repair status change even when a stale employee holder is supplied. Single and bulk asset writes check in the affected device through `recordHolderReturn`, clear department, retain maintenance status and service-center location, and record ownership changes. Regression coverage exercises both write paths, fresh exports and reconciliation while verifying accessory shortages remain partial.

Both pickup form and pickup API permit RequestedMonitor=true with an empty Monitor field. This records the request without forcing an unavailable monitor assignment; PC validation remains unchanged. Regression coverage confirms pickup succeeds and retains the request with no monitor asset assignment.

`indexInOutSchedule` adds `pickedUpByDate` using the normalized actual pickup timestamp; `scheduleForDay` returns filtered `pickedUp` records along with pending outgoing and incoming returns. Both calendar modules render CalendarPickedUpSection and support Picked up filters. CalendarReturnFilter is a shared accessible switch with role=switch and aria-checked; toolbar and modal instances update the same hideReturned state. Regression coverage verifies date placement, return exclusion and restoration, and custom day filtering.

### Build and restart data preservation

The build script remains vite build and has no database or TXT-import hooks. DbProvider no longer invokes exchange.importData during background refresh; all successful exports replace cached collections even when empty. loadDb uses an empty operational database for absent/corrupt cache entries, and cached assets are not supplemented with samples. seedDefaultData initializes reference defaults and calls a one-time account bootstrap, but does not reseed assets, loans or employees. Startup regression tests use a temporary DB_PATH and separate processes to verify edited end_date values and intentionally empty tables survive restarts. Keep DB_PATH and SQLite files separate from frontend deployment artifacts.

`travelerReminders` excludes non-travelers, pending pickups and returned records, normalizes due/end dates and compares UTC calendar-day indices to the supplied local today date. Inclusive daysLeft 0..7 are sorted ascending. TravelerContactList and Business Travelers Overdue Only reuse knoxRecipientList and shared clipboard handling, with a selected-text fallback when clipboard writes fail; the list is semicolon-separated and ends in a semicolon. Overdue Only displays missing equipment labels computed by getMissingReturnItems, including registered laptop and monitor asset numbers, and defaults to end date ascending. Roster, follow-up, reminder, and overdue lists use SortableHeader and sortTableRows with independent sort state. Sorting applies to all matching rows before pagination and resets to page one. In Overdue Only, due dates sort chronologically, overdue duration numerically, and missing values last. Location distribution is hidden for followup and reminder view modes.

QUANTITY_FIELDS excludes asset fields. normalizeEquipmentQuantity strips leading zeros from digit-only strings without numeric conversion; normalizeEquipmentQuantities applies it only to count keys, preserving numeric types and legacy descriptions. The record normalizer handles issued and returned equipment at API/import/serialization boundaries. Shared form adapters and payload builders use the same functions. EquipmentQuantityInput notifies forms with canonical digits, permits empty editing, and is reused by transfer quantities. Tests cover input callbacks, payloads, identifiers, transfers and raw SQLite values for create, edit, pickup and return.

DateInput wraps native date and datetime-local controls with a maximum of 9999-12-31 (end of day for timestamps), preserves stricter supplied maxima and existing minima, and ignores nonempty change values without a four-digit ISO year prefix. Clearing remains supported. Shared component tests cover both input types, rejection/restoration, clearing, valid edits and caller-provided minimum dates.

shared/loanLocations.js exposes isPendingPickup and getLoanLocation for camelCase/API and SQLite rows. Empty pending locations remain empty; completed custody keeps the existing default. ScheduleDueDateInput initializes month/day as empty and year from local todayIso, accepts up to four year digits, validates the complete date against an ISO calendar round trip, and emits an empty string for incomplete or invalid dates. Its native DateInput picker fills all segments; existing complete values are preserved. Regression tests cover blank location through create/edit/list/import and calendar enrichment, plus year-only, incomplete and invalid due-date drafts.

ScheduleDueDateInput assigns dedicated date-part and year classes. Scoped CSS gives month/day 3.5ch and year 5.5ch nonshrinking widths, removes inherited horizontal padding, and reserves 30px for the native picker. Date validation and persistence behavior are unchanged.

LoanTransferForm matches its trimmed, lowercased schedule query against both knoxId and assignee using partial substring matching. Existing eligibility checks and selectedOutsideSearch handling are reused. Component coverage exercises name and ID searches, exclusion of picked-up records and selection retention.

loanAssetCodeForUpdate gives an explicitly supplied assetCode or equipment.Laptop precedence even when empty; omitted references preserve existing values. Loan PUT retains Transferred/is_archived and skips active asset synchronization for completed transfers. Transfer provenance in the saved note plus no remaining equipment also completes a corrected partial-transfer sender. The serializer retains Transferred status, and shared returned checks treat transferred records as closed. updateLoan awaits the API, applies its loan/assets response, and full/inline editors keep drafts when saving fails. Integration tests cover full-transfer sender edits, receiver custody preservation, partial-transfer PC correction, exports and repeated edits.

AppShell uses useLocation().pathname and useLayoutEffect to reset window and main-content scroll instantly on initial mount and route changes. It temporarily sets history.scrollRestoration to manual and restores the previous value on unmount. Query-only and within-page state changes do not trigger the pathname effect.

### Saved-change undo contract

server/lib/savedChangeUndo.js centralizes working-table capture, SHA-256 state fingerprints, checkpoint storage, eligibility and transactional restore. initDatabase creates saved_change_undo as a single-slot persistent table. trackSavedChanges wraps successful JSON responses for POST/PUT/PATCH/DELETE on operational routers; reads, failed responses and unchanged working data do not replace the slot. GET /api/changes/latest returns review metadata and availability; POST /api/changes/undo requires changeId and authentication. BEGIN IMMEDIATE guards the expected ID, author/admin rule and after-state fingerprint; deferred foreign keys support linked-table restoration, and errors roll back both data and slot consumption. The top-bar UndoSavedChange component confirms the action then refreshes export, categories and statuses into the shared cache. Import backup records, security users and audits are excluded. Regression tests cover linked restore, stale IDs, external writes, authorization, failed/no-op writes and failed-restore rollback.

### Returned-quantity corrections

Return forms show checkboxes for returned devices alongside their labels and asset inputs on the same row. Accessory names use a wider column beside compact quantity inputs. Missing registered devices are identified by asset number in outstanding-item labels. When a return is partial, `splitReturnedEquipment` divides issued quantities and device references: the original row becomes a completed Returned record containing received items, and a new active or overdue row contains only outstanding items. The client cache applies the same split immediately, then replaces its temporary outstanding row with the linked row returned by the server. `return_group_id`, `return_parent_id`, and `return_remaining_id` link both rows and are included in API, export, and restore data. Asset-holder check-ins use the same split operation. The full-detail custody editor reuses these controls, shown only for an actual recorded return rather than a schedule or active loan. Loan PUT accepts corrected returnedEquipment checklists and persists them with the edited record. Historical return corrections preserve current inventory custody instead of replaying a handover or reclaiming equipment from a later owner.

### MES equipment format

MES_ASSET_HEADERS in equipmentSchema.js defines the eleven-column order from SPE_MES_Equipments_example.txt. Issued Name has its own header alias and model field; both parseAssetRows and parseEquipmentsText use that mapping. ensureAssetColumns adds issued_name and issued_date without replacing asset records, and saveAssetIssuedFields handles camelCase import or raw snapshot values. formatAssetRow emits issuedName/issuedDate. MES export calls assetsToRows with MES headers and appendOptionalColumns=false before the existing makeXlsx writer; standard exports append Issued Name only when needed to preserve populated values. isMesEquipment recognizes MES categories and MES/MESPC/MESM register prefixes. Tests read the supplied sample, verify exact headers and owner/name/date values, generate and read an actual XLSX, and exercise SQLite import/reload and holder-change invalidation.

mergeRecordDraft compares draft fields against the previous saved baseline, updating only untouched or explicitly forced fields; structurally equal object values do not trigger replacements. useRecordDraft tracks record identity and baseline through a ref and merges on record refresh. AssetForm forces custody fields when saved ownership changes, and resets validation only on assetId changes. Component tests enable effect/dependency handling and verify typed notes/serial values survive refreshed object identities, ownership transfer updates custody, and switching assets resets the draft.

### MES register routing and shared sorting

`/assets` and `/mes` render keyed instances of `AssetsPage`, with a `mes` prop controlling the shared `isMesEquipment` predicate, scoped counts, import validation and Excel headers. MES creation defaults to MES PC. Register navigation resets selection and open dialogs; both operate on the same asset IDs and database APIs. `AssetTable` uses `SortableHeader` and `sortTableRows`, including sorted display order for range selection. `DirectoryCombobox` clears its transient filter on focus/reopening; choosing an option closes the list and preserves editable custom values. Regression tests cover register partitioning, natural sorting/selection and the complete Edit Loan department list after filtering.

### Shared register filters

AssetsPage owns the category and status filter state for each register. SortableHeader uses FilterSelect in heading mode with a native select over the column name or selected value. An independently labeled button handles sorting. AssetTable moves the filter into its toolbar when the corresponding column is hidden. MES Location uses the same controls in its search toolbar with full option labels. A CSS feature query enables padded options and selected states using the native customizable select picker. Other browsers retain their standard menus.

Category choices merge scoped Directory categories with categories present in the register. Matching trims spaces, ignores case, and retains distinct saved category names. All categories and Uncategorized use separate select values. Counts come from the register before search and status filtering. Filters are applied before pagination, location grouping, and export. Category changes clear row selection.

### MES location distribution

`AssetLocationList` groups the filtered MES records by the shared effective asset location, trimming outer whitespace and matching names case-insensitively. Repair assets use service center. Each group includes total and per-category counts and expands to the existing `AssetTable`. Group counts derive on render from current inventory without stored aggregates. The MES view switch clears bulk selection; standard asset register behavior is unchanged.

AssetForm renders Department through DirectorySelect with allowCustom and Directory options plus the saved department if absent from the Directory. Its optional labelAction slot retains the permission-controlled + Add button in the label row. The selector updates the existing draft and save payload; matching and keyboard behavior stay shared with loan forms.

### Shared pagination and asset selection

`usePagination` derives a bounded page, record range and navigation from total count, page size and a reset key; filters, sort or size changes begin at page one and deletions clamp the visible page. Shared Pagination controls include First/Last jumps and Previous/Next steps, with a 16px gap within each button pair. `AssetTable` memoizes whole-result sorting before slicing and rendering page rows; Overview initializes sorting to modification date descending. `Pagination`, `RowCountSelect` and `SelectionCount` supply shared controls. Overview, Assets, MES, and Assignments & Pickups default to 15 rows per page and allow 10, 15, 20, or 30; Directory tables remain unpaged unless opted in. List tables use bounded scroll areas and an opaque sticky header group. Separate table borders and an opaque layer at the top edge cover rows that scroll beneath the header. Overview uses flex rows with shared column widths. Asset number and Location are measured from the header and visible rows, capped at 220px by default, and can still be resized manually. Latest change grows to fill the remaining space. `AssetLocationList` uses the same paginator for location groups and passes size to the expanded table, without slicing assets before counting.

Assignments & Pickups sorts the full filtered result before showing 12 rows per page. The selection checkbox applies to the entire filtered result. Traveler lists and restore history show ten rows per page, account and activity lists show eight, and the release notes page shows six entries. Traveler clipboard actions use the complete result across pages.

`useAssetSelection` shares toggle, page-select and range handlers. Page-select merges/removes only visible IDs. AssetTable resolves drag/Shift-click ranges against visible order and suppresses the edit click after selection gestures. Anchor indices reset on page, size, filter or sort changes. Pagination does not change cached data loading or server export behavior. Regression coverage includes ordering before slicing, page reset/clamping, cross-page selection counts, and range gestures.

Checkbox-origin gestures: AssetTable identifies data-row-selection inputs as valid range starts. A gesture ref tracks movement independently of render timing; range writes use the starting selection intent. Checkbox change/click handlers suppress the trailing activation after dragging. A window mouseup listener clears pending gestures even outside the table. Regression tests cover checkbox-to-checkbox select/clear on page two and subsequent click/Space activation.

### Automatic department registration

`ensureDepartmentDirectory` installs AFTER INSERT and AFTER UPDATE OF department triggers on assets, loans and employees, and backfills distinct saved department names during initDatabase. Trigger inserts ignore blank values, trim outer spaces and check case-insensitive existing names, participating in the caller transaction. `departmentReferences` guards Directory rename/delete using all three tables. Snapshot restore loads department references before inserting records so triggers reuse saved IDs.

The shared `departmentDirectoryNames` collector merges explicit Directory names with saved record departments and sorts/deduplicates them. DbProvider applies it on initial cache load and every shared state update, making choices visible immediately across modules. Directory department rows also show assignment/pickup history counts and mark historical or employee references In use. Tests cover legacy backfill, transactional rollback, duplicate prevention, history-only protection, pickup-to-export linking and restore under unique department constraints.

AssetRegisterTable enables the serial and department columns and the Columns menu in Assets, MES, and MES location drilldowns. AssetTable uses the same visible-column list for headers and cells. Hiding the active sort column restores the default asset-number sort.

AssetForm increments the largest final numeric sequence in the selected category, preserving its prefix, zero padding, and letter suffix. It skips asset numbers already used anywhere in the inventory and uses the year-based AST format when the category has no numbered records. Asset creation waits for server confirmation so a duplicate number reported at save time leaves the form open.

### Asset activity and Overview presentation

ensureAssetActivity adds latest_change JSON and changed_at TEXT to assets and installs insert/update triggers. Watched business fields produce one old/new delta array and a UTC timestamp from SQLite; reads, unchanged writes and metadata-only updates do not replace it. Asset API/export mapping exposes latestChange and changedAt. Write responses refresh metadata in the client, while snapshots and raw undo retain saved metadata. Overview's shared table sorts by the recorded change timestamp and presents a local timestamp through seconds; legacy date-only values explicitly indicate missing time. assetMix groups Laptop and parenthesized Laptop variants without mutating model categories.

### Batch inventory processing

Inventory reconciliation groups custody events by normalized device code once per batch. It selects the latest eligible event by pickup or return time, breaking ties by creation time. Asset lists load ownership history in one query and retain the requested asset order. Restore snapshots retain the original database fields.

Loan imports match by record ID first, then by asset, borrower and date. A dated row can match an undated row only when the asset and borrower identify one candidate. Each saved row updates the batch lookup so later rows see the change.

### Borrower identity and due-date policy

Secondee records use the dated loan workflow. Monitor and Monitor2 identify separate devices for custody, transfers, swaps and returns. Excel exports append Monitor 2 to preserve existing column positions. Pickup confirmation records local time to the minute. Partial returns preserve the original due date on the linked balance and return the formatted record directly to the client.

shared/loanRules.js exports BORROWER_TYPES, borrowerType, requiresKnoxId and tracksEndDate. isBusinessTravelerType remains a strict traveler predicate for traveler-specific views. Due-date handling across client forms, grouping, overdue checks, custody status, server serialization and transfers uses tracksEndDate, true for Secondee, Contractor, VIP and Business traveler. VIP does not require a Knox ID. Department is accepted only for Employee records; shared assignment and loan forms render Department for employees. Calendar presentation uses distinct borrower labels and type filters. The loan spreadsheet type column preserves Secondee, Contractor and VIP alongside legacy 1/0 and named type values. Asset category matching accepts Laptop subtypes for general Laptop selectors, including autocomplete and validation. Pickup synchronizes owner location for all registered devices, including monitors, using case-insensitive asset-number matching.

DateInput renders keyboard-accessible month / day / year segments, with datetime fields continuing into hour and minute (and seconds when configured). Blank date values initialize their year from the local current year but do not emit a saved value until all required segments are valid. Its native picker remains available. ScheduleDueDateInput shares the same control.

Date segments and the transfer date text field select their current values on focus to support direct overwrite typing.

Overview passes location selection from the location distribution chart and legend into its asset table filter. The full Assets page accepts a `location` query parameter as its initial Location search. Asset issued, purchase and warranty dates all use DateInput, with legacy asset date strings normalized before display. Asset-form text input styles exclude the date segments and native picker so the shared date control owns their sizing.

`latestAssetChange` expands loan equipment JSON changes into item-level differences using equipment labels and zero defaults for quantities. The transfer date field accepts `MM/DD/YYYY HH:mm`, validates calendar/time ranges, and retains a calendar picker.

`LoanForm` uses the same schedule fields for primary and additional employee or business traveler cards. Each new card copies the primary location, start date, applicable due date, device request flags, accessory quantities, and other peripherals. Device asset numbers remain independently entered. Each card has independent identity, equipment and pickup fields. `POST /api/loans/batch-create` creates the records in one transaction. Retries use the same record IDs so a committed batch can be acknowledged without duplicating its records or ownership history.

The Assignments & Pickups toolbar groups lifecycle tabs and actions in a wrapping flex row. `LoanTable` uses compact default column widths, reduced cell padding, and fine gridlines. Shared header separators resize columns by pointer or arrow keys. Native data tables start at their content width and measure the displayed columns before applying a colgroup on resize. Calendar day dialogs use the same native table and column sizing as other data tables. Equipment cells combine asset identifiers with nonzero quantities. The selected day stays in calendar state during editing and supplies the initial start date when creating a schedule from the day dialog. Width adjustments apply across tabs while the page is open, and the table scrolls horizontally when needed. The Ready column uses the compact pickup readiness switch with an accessible name and on/off state. Sort buttons support keyboard input, and the active column shows the direction arrow. Missing timestamps appear as a dash, including missing `changedAt` values in the All records Last modified column. Expanded details show pickup by transfer and the outstanding equipment list. Returned equipment summaries in expanded details filter zero and blank values. Return forms use zero to record quantities not received. Knox ID uses the longest ID in the filtered tab before pagination. The automatic Knox ID minimum ranges from 152 to 288 pixels. LoanTable measures the visible rows without expanded details and observes the scroll container width. Flexible columns grow toward their natural widths before sharing surplus space evenly. Manual widths take priority within the resize limits. The Action column reserves enough space for its controls.

`EditLoanForm` initializes the Picked up checkbox from the saved timestamp. Checking it fills the current local timestamp and enables the date fields. The edit request continues to use `pickupDate` for custody changes. A saved pickup on a returned or transferred record locks the checkbox while allowing timestamp corrections. When an active pickup is reverted, the server returns each issued device that still belongs to that custody record to IT and includes it in the edit response.

The edit form groups the borrower type, equipment requests and pickup controls in its first desktop row. The checkbox groups use tinted borders and label-first controls in the editor. A responsive grid below holds the borrower identity, dates, rental location and IP address. Shared schedule date fields keep Start and Due date within the same grid item across create and edit forms. The group stacks its fields if it cannot fit two columns. Employee assignments use a single date field so Department and IP address fit on the desktop row. The shared IP address field keeps both trailing octet inputs together and wraps the fixed prefix above them when needed. Asset search widths are capped in this form. All loan edit entry points use a vertically centered dialog whose width is capped at 1000px and constrained by the viewport. Long forms scroll within the dialog.

### Assignment activity attribution and date integrity

ensureLoanActivity reuses the asset activity trigger builder for assignment fields, including assignee_type. Both tables carry latest_change, changed_at and changed_by. withActivityActor uses AsyncLocalStorage and connection-registered SQLite functions to record the authenticated editor within the mutation transaction, isolated across concurrent requests. APIs/export serialize the metadata, and restoration preserves it. assetsWithCustodyActivity links the most recent dated assignment event to its PC/monitor without modifying custody. AssetTable shows sortable Changed by, Latest change and Changed at columns in Overview.

withoutActivityTracking isolates maintenance, snapshot restore and undo from real edits. Server and client reconciliation preserve unknown update dates; recordedActivityTime accepts complete recorded timestamps and treats absent/date-only values as unknown. Default recent sorting uses epoch values with missing times last. Earlier unattributed employee-to-loan status artifacts are filtered from the presentation when inconsistent with current employee custody. custodyStatusForBorrower supplies the shared Assigned/On loan policy, including full edit and return-revert paths.

### Overview location diagram and assignment ordering

assetLocationMix aggregates current inventory locations using shared location normalization and repair rules. DistributionChart, reused by Asset mix and LocationDistribution, renders an accessible SVG ring with count/percentage legend; empty locations remain Unspecified. Assignments & Pickups keys LoanTable by category so each tab starts with its own default sort: pickupDate/desc for Assigned and Loans, endDate/asc for Overdue, returnDate/desc for Returned, and startDate/asc for other tabs. Missing dates sort last, and the header cycle can reset to that tab's initial order. Tests cover borrower-type edits with unchanged asset status, isolated editor identity, restore, unknown timestamps, repeated restart/reconciliation, employee full editing and return reverts, location totals and sorting.

### Responsive grid and table sizing

The Overview dashboard uses its panel width for layout. Above 1030px, two charts and a three-column summary grid share one row. At 1030px and below, the summary moves beneath the charts. At 620px and below, each chart occupies its own row with its legend beside it. Category and location legends initially show five entries each. The records panel spans the full available width below the dashboard.

### Overview metrics and current traveler identity

Inventory metrics independently count all assets and the Available, Assigned, On loan, Damaged and Under repair statuses; Damaged is labeled Broken assets in the dashboard, with custom Broken-status assets included in that same card. Asset metric actions set the Overview table filter. Location selection filters that same table, and changing either location or card filter resets pagination to page 1 instead of carrying the old view's page. Overdue and Unreturned record metrics reuse groupLoans and navigate to /loans?tab=overdue and /loans?tab=unreturned, respectively. They count records rather than matched asset codes, retaining accessory-only records and including overdue transfer recipients and overdue partial-return balances in the Unreturned metric.

The shared currentTravelerCount selector supplies Overview, the sidebar badge and Business Travelers. It selects Business traveler records with actual pickup and active/overdue custody, or Partial returns that still have outstanding items, then deduplicates people by trimmed, case-insensitive Knox ID. A real assignee name is the fallback only for a missing ID; anonymous placeholders are not identities. Scheduled, fully returned or transferred records and Employee/Contractor borrower types are excluded. Counts derive from saved records and existing lifecycle rules, without fabricating identity or date values.

### Diagram interactions and storage edit persistence

DistributionChart renders individual SVG arc paths so pointer hit regions match segments. Shared active-label state controls stroke width, dimming, center count, legend highlight and detail text. The paths and legend buttons support hover/focus and Enter/Space; CSS respects prefers-reduced-motion. LocationDistribution is a thin wrapper over this shared chart and supplies collapsedLegendLimit=5. DistributionChart optionally slices only its visible legend entries while collapsed; the SVG segments, total and percentage calculations retain the complete item set. If the item count exceeds the limit, a Show more / Show less button controls expansion with aria-expanded and aria-controls linking it to the legend. Asset mix keeps its complete legend by default.

getHolderReturnChanges distinguishes unchanged IT custody from a real return and resolves omitted owner values against the saved owner. Bulk Available updates use the same return decision instead of always moving already IT-held equipment to the default room. Client/server historical-return reconciliation preserves saved nonempty locations; repair routing and explicit return endpoints retain their established destinations. Regression tests exercise diagram feedback, form payloads, full/partial/bulk API saves, export and repeated process restart.

### Directory whitespace normalization

shared/directoryFields.js supplies trimDirectoryValue and non-mutating trimDirectoryFields for location/department properties. DirectorySelect trims and deduplicates options before sorting, trims the query for matching and commits trimmed input on blur. Shared loan builders and asset payloads also trim on submission, so keyboard submission does not depend on blur. Cache normalization, asset custody normalization, bulk updates, transfer inheritance, exchange imports and loan serialization reuse the rule. Partial updates preserve omitted keys; backup restore and undo continue to preserve stored history. Controlled input behavior, internal spaces, blank schedules, partial updates, API save paths and imports were verified using isolated databases before removing the whitespace-specific test code.

### Account management, profile and destructive permissions

`/users` and `/backups` are wrapped by AdminRoute and their navigation entries are hidden from operators. Server requireAdminAccount resolves req.user.id against the users table and requires its saved ADMIN role, so the synthetic AUTH_OPTIONAL identity is insufficient. DELETE /api/assets/:id and POST /api/assets/batch-delete use this same guard; AssetsPage hides deletion controls for non-admins while retaining selection, batch editing, import and export.

GET/POST /api/auth/users, PUT /api/auth/users/:id and DELETE /api/auth/users/:id provide admin account management. The public-user projection includes `last_login`, updated on successful authentication and displayed in User Management as Last access date; it represents sign-in time, not each request or page view. The same admin page shows the latest 100 API request and saved-action audit events. A request event records method, path without query string, response status, duration, client IP, socket remote address, forwarded-for value, browser agent and authenticated actor where available. Failed login attempts include the attempted account identifier. Request bodies, passwords and query strings are not stored. API access details are written to `audit_logs` and exposed through the admin-only `/api/stats/audit-logs` endpoint. Account forms expose a single Knox ID identity: username is its compatibility alias, not an independently editable user field. Explicit identity writes synchronize username and knox_id. Legacy differing values are preserved unless identity is explicitly changed, including during password-only saves; there is no blanket account-identity migration. Account creation and password reset enforce at least six characters; passwords are bcrypt hashes at rest. Public-user field selection excludes password_hash, and audit payloads record only identity/role metadata and whether a password changed. Existing safeguards prevent deleting the signed-in account or removing the final admin.

`/profile` loads GET /api/auth/me and saves only the authenticated account through PUT /api/auth/me. Admins may edit Knox ID, full name and title, but cannot change role or another account through this endpoint. Operators see profile details read-only; profile-field payloads are rejected with 403 and only currentPassword/newPassword changes are allowed. A password change verifies currentPassword before replacing the hash, enforces the same six-character minimum, and preserves saved identity values when no identity update is requested. The shared authUser mapper and useAuth update the in-memory session/cache after a profile save, and the top-bar account button opens this route. The Corporate Intranet badge is no longer rendered.

seedInitialAccounts uses a savepoint and app_metadata.accounts_initialized marker. A fresh database with no users provisions the configured initial accounts once; an existing users table is adopted and marked without changing records. Once marked, restarts preserve managed account updates and deletions instead of reapplying environment credentials. Inventory restore and last-change undo do not restore users or this marker.

### Shared calendar visibility

Both calendar views share the checkout and return arrows in the month grid, filters, and summaries. The month direction filters display the shared arrow beside the label and count.

useCalendarVisibility supplies hidePickedUp=true and hideReturned=false to each calendar, owns month/day event-type filters, and resets picked-up-only filters when pickup events are hidden. CalendarVisibilityFilters reuses the existing switch control in toolbars and day dialogs. indexInOutSchedule accepts a hidePickedUp option that suppresses only the pickup-date index; outgoing and incoming return indexing remain intact. Both calendars derive grid events, monthly counts and selected-day data from these indexes, with hideReturned filtering applied independently before indexing.

Returned equipment corrections also participate in loan activity metadata: returned_equipment_json is watched alongside return_status, so quantity changes that remain Partial still record the editor and fixed change time.

The saved-change undo availability check also detects asset IDs that would be removed by rollback and requires a persisted ADMIN account before allowing that undo. This keeps asset-deletion permissions consistent with direct and bulk deletion.

POST /api/loans/:id/swap accepts a counterpart record ID and separate equipment selections for both users. It updates both custody records, asset owners and ownership history within one SQLite savepoint.

The equipment swap UI filters active counterpart records by assignee, Knox ID, and borrower type; expanded detail actions wrap in a separate responsive row.

Active loan edits record owner changes for assigned laptop and monitor assets; return and pickup-reversal workflows record transitions back to IT. Loan department is retained only for Employee records, with server-side sanitization.

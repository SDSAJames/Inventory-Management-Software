# StarPlus Energy Asset Management System — Software Design Document (SDD)

| Metadata | Details |
| :--- | :--- |
| **Document Version** | **v1.44.3** |
| **System Name** | StarPlus Energy Asset Management System (SPE-AMS) |
| **Document Status** | Approved / Production Specification |
| **Release Date** | December 28, 2026 |
| **Target Environment** | Corporate Intranet Server (Multi-Host Network Deployment) |
| **Tech Stack** | Node.js 22+, Express 5, SQLite (`node:sqlite`), React 19, Vite 6, React Router 7, Vanilla CSS |
| **Related Documents** | [Technical Specification.md](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/Technical%20Specification.md), [PATCH_NOTES.md](file:///c:/Users/Developer/Documents/workspace/Inventory-Management-Software/PATCH_NOTES.md) |

---

## 1. Executive Summary & Document Purpose

The **StarPlus Energy Asset Management System (SPE-AMS)** is a high-reliability, corporate intranet internal inventory and custody management web application designed for StarPlus Energy IT operations. 

The application serves as the **single source of truth** for company hardware (laptops, monitors, peripherals, and network accessories), replacing ad-hoc spreadsheets while maintaining 100% bidirectional data interoperability with corporate Excel workbooks (`.xlsx`) and sharing persistent data across all intranet workstations.

### Core Business Pillars
1. **Asset as Master Record**: Every physical device carries a unique asset code (`SPE-XXXX` or serial number) that remains perpetual regardless of reassignments, temporary loans, maintenance cycles, or returns.
2. **Corporate Intranet Operation**: Deployed centrally on the corporate network (`0.0.0.0:5000`) with zero dependencies on external cloud APIs, remote CDNs, or external typography services (Google Fonts). All assets, styling, and data storage operate strictly within the company network.
3. **Deterministic State Lifecycle & Passive Sync**: A strict state machine enforces valid operational states (`Available`, `Assigned`, `On loan`, `Damaged`, `Under repair`, `Retired`) supported by a non-intrusive background verification engine that actively reconciles custody states.
4. **Unified Custody & Return Lineage**: Full chronological tracking of ownership transfers. When an asset is returned from custody, it is formally received by the **IT Department**, returning its status to **Available** while preserving its prior holder lineage.

---

## 2. Brand Identity & Design System

The application incorporates the formal StarPlus Energy corporate brand guidelines:

### 2.1 Corporate Palette

| Role | Color Name | Hex Code | Usage |
| :--- | :--- | :--- | :--- |
| **Primary** | Corporate Blue | `#1449d6` | Key actions, active states, brand mark, active navigation |
| **Primary Dark** | Deep Navy | `#0a2547` | Headings, brand contrast accents |
| **Primary Light** | Soft Blue Tint | `#eef4ff` | Badges, selection highlights, version pill |
| **Background** | Clean Neutral | `#f8fafc` | Main application shell background |
| **Surface** | Pure White | `#ffffff` | Content panels, cards, data tables, modals |
| **Borders** | Slate Line | `#e2e8f0` | Dividers, card boundaries, table cell borders |
| **Typography** | Slate Ink | `#141519` | High-contrast body text and titles |
| **Muted Ink** | Slate Gray | `#64748b` | Subtitles, labels, metadata, secondary icons |
| **Success** | Emerald | `#10b981` | Available status, healthy indicators, offline status dot |
| **Warning** | Amber | `#f59e0b` | On loan badges, scheduled loans |
| **Danger** | Crimson | `#ef4444` | Damaged assets, overdue loan alerts, destructive actions |

### 2.2 Corporate Mark & Typography
- **Geometric Hexagon SVG Mark**: Custom inline vector hexagon glyph representing StarPlus Energy's battery and clean energy engineering identity.
- **Air-Gapped Typography Stack**: Native system font stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Helvetica Neue", Arial, sans-serif`). Zero external network requests to Google Fonts or Typekit, guaranteeing consistent, instantaneous rendering in offline and intranet environments.
- **High-Density Compact Layout**: An ultra-compact topbar (~32px height) eliminating wasted vertical space and maximizing the viewable area for large asset tables and inventory grids. Redundant greeting banners have been eliminated in favor of a clean enterprise header.

---

## 3. Technology Stack & Architecture

```mermaid
graph TD
    subgraph Workstations ["Corporate Intranet Workstations"]
        UI["React 19 + React Router 7 Presentation Layer"]
        Context["DbContext & useDb Hook"]
        APIClient["lib/api.js REST API Client"]
        Integrity["assetIntegrity.js State Engine"]
        ClientCache["lib/db.js LocalStorage Cache"]
        ExcelEngine["lib/xlsx.js Native OpenXML Engine"]
        TxtParser["lib/txtImport.js Delimited Text Parser"]

        UI --> Context
        Context --> Integrity
        Context --> ClientCache
        Context --> APIClient
        Context --> ExcelEngine
        Context --> TxtParser
    end

    subgraph CentralServer ["Central Intranet Server: Node.js 22+ & Express 5 on 0.0.0.0:5000"]
        Server["Express Server & LAN CORS Middleware"]
        StaticSPA["Static Client Dist & SPA Fallback"]
        AuthMiddleware["middleware/auth.js JWT Auth"]

        subgraph APIRouters ["REST API Routers"]
            AssetsRoute["/api/assets"]
            LoansRoute["/api/loans"]
            DirectoryRoute["/api/directory"]
            StatsRoute["/api/stats"]
            ExchangeRoute["/api/exchange (Import, Export, Revert)"]
            AuthRoute["/api/auth"]
        end

        ServerStateEngine["reconcileAllAssetsInDb State Engine"]
        SnapshotEngine["createSnapshot Transaction Engine"]
        AuditEngine["logAudit & Audit Logger"]

        subgraph SQLitePersistence ["Shared Native SQLite Database: node:sqlite in WAL Mode"]
            DB[("server/data/inventory.db")]
            T_Assets[("assets")]
            T_Loans[("loans")]
            T_History[("ownership_history")]
            T_Backups[("import_backups")]
            T_Audit[("audit_logs")]
            T_Ref[("employees, departments, locations, users")]

            DB --- T_Assets
            DB --- T_Loans
            DB --- T_History
            DB --- T_Backups
            DB --- T_Audit
            DB --- T_Ref
        end
    end

    APIClient <-->|HTTP REST / LAN CORS| Server
    Server --> StaticSPA
    Server --> AuthMiddleware
    AuthMiddleware --> APIRouters
    APIRouters --> ServerStateEngine
    APIRouters --> SnapshotEngine
    APIRouters --> AuditEngine
    ServerStateEngine --> DB
    SnapshotEngine --> DB
    AuditEngine --> DB
    APIRouters --> DB
```

| Layer | Component | Specification | Rationale |
| :--- | :--- | :--- | :--- |
| **Backend & Web Server** | Node.js 22+ & Express 5 (`express: ^5.3.0`) | High-performance HTTP API & static SPA server binding to `0.0.0.0:5000` | Multi-host intranet connectivity, LAN CORS, JWT auth, and centralized REST endpoints (`/api/assets`, `/api/loans`, `/api/directory`, `/api/stats`, `/api/exchange`). |
| **Shared Database Engine** | SQLite (`node:sqlite`) | Native Node.js embedded database in WAL mode (`server/data/inventory.db`) | Central single source of truth across all intranet workstations with ACID compliance, transaction rollback snapshots (`import_backups`), and zero external database server daemons. |
| **Frontend Framework** | React 19 (`react: ^19.0.0`) | Modern component model, hooks, concurrent rendering & optimistic UI | Fast client-side rendering with real-time background synchronization (15s polling and focus re-sync) against the central Express server. |
| **Bundler & Dev Proxy** | Vite 6 (`vite: ^6.0.0`) | Lightning-fast HMR and optimized production bundle | Dev proxy targeting `http://127.0.0.1:5000` with graceful 503 error interception when the backend server is offline. |
| **Routing** | React Router 7 (`react-router-dom: ^7.0.0`) | SPA client-side route handling with Express wildcard fallback | Instant view switching across Overview, Assets, Loans, Calendar, Business Travelers, Directory, Exchange. |
| **Styling** | Vanilla CSS Design Tokens | Native CSS variables, zero runtime CSS-in-JS | Complete layout flexibility, no Tailwind dependencies, 100% offline air-gapped styling. |
| **Client Cache & Resilience** | Browser Web Storage (`lib/db.js`) | LocalStorage snapshot cache | Sub-millisecond initial paint, local snapshot buffering, and seamless offline fallback during network disconnections. |
| **Spreadsheet & TXT Engine** | Pure JS OpenXML & Delimited Text Parser | Native ZIP/DEFLATE generator (`lib/xlsx.js`) & TXT parser (`lib/txtImport.js`) | In-browser Excel TXT extraction parser and 1:1 `.xlsx` workbook generation with zero third-party cloud or binary dependencies. |
| **Dev Orchestration** | Concurrently (`concurrently: ^10.0.6`) | Single-command full-stack startup (`npm run dev:all`) | Simultaneously launches Express API server and Vite dev server with colored prefix logging. |

---

### 3.1 Shared UI and workflow ownership

Pages compose shared controls and own only their view state, filters, and workflow entry points. Change the shared implementation when a field or behavior appears in multiple modules.

| Concern | Implementation to change | Consumers |
| :--- | :--- | :--- |
| Default owner, default location, statuses | `shared/referenceData.js` | Browser forms, custody rules, server writes and migrations |
| Equipment keys, labels, descriptions and device types | `shared/equipment.js` | Entry forms, pickup/return checklists, details, transfers and return accounting |
| Form initialization, validation and payloads | `src/lib/loanForms.js` | Create/edit forms and equipment-return entry points |
| Custody presentation, asset lookup and calendar dates | `src/lib/custodyRecords.js` | Traveler roster and equipment calendar |
| Recipient, dates, notes and timestamps | `AssigneeFields`, `LoanDateFields`, `LoanNoteFields`, `TimestampField` | Create/edit, transfers and handover/return windows |
| Location and department choices | `LoanDirectoryFields` and `DirectorySelect` | Create/edit, pickup and ownership transfer |
| Equipment requests and quantities | `EquipmentRequestFields`, `LoanEquipmentSection`, `EquipmentAccessoryList`, `EquipmentQuantityInput` | Create/edit and pickup/return windows |
| Single-record equipment returns | `LoanReturnForm` and `LoanReturnModal` | Assignments & Pickups, Business Travelers and Calendar; bulk selection remains in its page |
| Pickup readiness and tabular custody records | `PickupReadiness` and `LoanTable` | All custody tabs share a sortable Location column; Scheduled and All records share pickup readiness. Visibility is explicit rather than based on CSS column positions. Columns adapt to the visible records and available space. The longest filtered Knox ID sets a shared minimum across pages. Action buttons stay on one line. |
| Calendar navigation and weekday headings | `CalendarNavigation`, `CalendarWeekdays` and `useCalendarMonth` | Both custody calendars |

`shared/` modules contain no React or database dependencies. Server adapters retain transactions and audit writes; shared metadata and pure rules define the common values. Historical release notes and saved snapshots retain their original content.

Regression checks cover shared form round trips, explicit zero quantities, exact PC/monitor identifiers, partial returns, timestamp callbacks, calendar navigation, and table header/cell alignment across tabs. Run `npm test` and `npm run build` after changing shared code.

## 4. States Version & State Machine Specification (v1.0.0)

### 4.1 Asset States Definition (States Schema v1.0.0)

The system recognizes exactly six mutually exclusive operational states for all hardware items:

| Status | Code | Description | Permitted Current Holder |
| :--- | :--- | :--- | :--- |
| **Available** | `Available` | Asset is in storage/fleet, tested, and ready for immediate deployment or checkout. | Strictly `IT Department`; legacy blank holders are repaired |
| **Assigned** | `Assigned` | Asset is assigned to a specific employee or department for day-to-day work duties. | Must be a named employee or department |
| **On loan** | `On loan` | Asset is out on active temporary custody under a formal loan agreement. | Must match the active loan's `assignee` |
| **Damaged** | `Damaged` | Asset has reported physical or functional defects; held for evaluation. | `IT Department` or reporting employee |
| **Under repair** | `Under repair` | Asset is actively undergoing internal repair or external vendor service. | `IT Department` or Vendor |
| **Retired** | `Retired` | Asset decommissioned, disposed of, or parted out; retained for audit history. | Decommissioned archive |

### 4.2 State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> Available: Asset Registered
    
    Available --> Assigned: Assign to Employee / Dept
    Available --> On_loan: Check Out on Loan (Pickup)
    Available --> Damaged: Defect Reported
    Available --> Retired: Decommissioned
    
    Assigned --> Available: Return to IT Department
    Assigned --> On_loan: Handover to Loan
    Assigned --> Damaged: Defect Reported
    Assigned --> Under_repair: Maintenance
    
    On_loan --> Available: Loan Returned (Holder to IT Department)
    On_loan --> Damaged: Defect on Return
    
    Damaged --> Under_repair: Sent for Servicing
    Under_repair --> Available: Repair Completed (Holder to IT Department)
    Under_repair --> Retired: Beyond Economic Repair
    
    Retired --> [*]
```

### 4.3 State Invariants & Business Transition Rules

1. **Active Holder Invariant**:
   - If an asset has an assigned employee or department holder (`owner != ''` and `owner != 'IT Department'`), its status **cannot** be `Available`. The system automatically normalizes the status to `Assigned` (or `On loan` if tied to an active checkout).
   - At direct assignment or equipment handover, the asset location follows the holder's department when present. Loan schedules retain their checkout/rental location independently.
   - If an asset is marked `Available`, its holder is normalized to `IT Department` (or empty).
2. **Return to IT Department Workflow**:
   - When any asset is returned from an assignment or loan checkout:
     - The holder is explicitly set to **`IT Department`**.
     - The status transitions to **`Available`** (unless flagged as damaged).
     - An immutable entry is appended to the asset's `ownershipHistory`, recording the previous borrower as `previousOwner`, `IT Department` as `newOwner`, the return timestamp, and the reason `"Returned to IT Department"`.
3. **Passive Verification & Sync Service**:
   - Rather than requiring manual administrative triggers, a passive background integrity service runs automatically during database initialization and state mutations across both client and server tiers:
     - **Frontend Client (`src/lib/assetIntegrity.js` via `useDb.jsx`)**: `reconcileAllAssets()` continuously reconciles local state upon initialization, loan pickup/return, periodic polling (every 15s), and window focus.
     - **Shared Backend Server (`server/db/database.js`)**: `reconcileAllAssetsInDb()` runs directly against the SQLite database during server boot, loan checkout/pickup, return processing, and data exchange imports (`/api/exchange/import`), committing synchronized state updates across all connected intranet hosts.
   - It continuously reconciles loan records against the asset register:
     - If an active loan is picked up and unreturned, the asset status is enforced as `On loan`, its holder reflects the loan record, and its location follows the borrower's department (falling back to the rental location). The loan record continues to retain the rental location.
     - When all loans for an asset are returned, the asset is automatically freed from `On loan` status and restored to `Available` held by `IT Department`.
     - Normalizes legacy references (e.g. `"pool"`, `"returned to pool"`) directly to `"IT Department"`.
4. **Direct Ownership Transfer**:
   - Clicking on any holder badge in the Assets table directly launches the **Change Ownership Modal**, eliminating the need for a redundant "Actions" column in the table layout.
   - Provides selectable standardized reasons (*"Reassigned to new staff"*, *"New Hire onboarding"*, *"Department Transfer"*, *"Returned to IT Department"*, *"Temporary Handover"*, *"Repaired & Reassigned"*) alongside custom entry.

---

## 5. Unified Ownership History Architecture

Every asset maintains a nested, chronological `ownershipHistory` array:

```json
{
  "id": "e9f1a234-8c90-4e2b-a132-7589d6b45a90",
  "code": "SPE-1002",
  "name": "ThinkPad T14s Gen 3",
  "category": "Laptop",
  "owner": "IT Department",
  "department": "",
  "status": "Available",
  "location": "HQ - Storage Room 2B",
  "updated": "2026-10-07",
  "ownershipHistory": [
    {
      "id": "hist-101",
      "date": "2026-10-07 14:15:00",
      "previousOwner": "Sarah Connor",
      "newOwner": "IT Department",
      "reason": "Returned to IT Department",
      "notes": "Project completed, clean condition"
    },
    {
      "id": "hist-100",
      "date": "2026-03-15 09:00:00",
      "previousOwner": "IT Department",
      "newOwner": "Sarah Connor",
      "reason": "Department Transfer",
      "notes": "Engineering allocation"
    }
  ]
}
```

The system dynamically merges permanent assignments with internal loan checkout/return events via `getAssetEffectiveOwnershipHistory()`, ensuring an unbroken audit trail from initial registration to decommissioning.

---

## 6. Data Exchange Engine (TXT Import & 1:1 Excel Export)

To maximize interoperability with corporate spreadsheet workflows, the application standardizes on tab-delimited text (`.txt`) imports extracted directly from Excel, while preserving exact 1:1 OpenXML `.xlsx` exports.

### 6.1 Supported Import Formats (TXT Extracted from Excel)
The client-side parser (`src/lib/txtImport.js`) runs 100% offline and automatically recognizes:
1. **Equipment Inventory Master (`SPE_Equipments_example.txt`)**:
   - `Asset Number`, `Asset Type`, `Serial Number`, `Purchase Date`, `Status`, `Issued Knox ID`, `Issued Date`, `Department`, `Location`, and `Notes`. Legacy equipment headers remain supported by the parser.
   - Automatically maps statuses (`Issued` ➔ `Assigned`, `Broken` ➔ `Damaged`, `Available` ➔ `Available`).
2. **IT Equipment Loan List (`SPE_IT_Equipment_Loan_List_Example.txt`)**:
   - `Start Date`, `Pickup Date`, `End Date`, `Return Date`, `Laptop`, itemized accessories (`Adapter`, `Cable`, `Dongle`, `Keyboard`, `Mouse`, `Monitor`, `Ethernet cable`), and notes.
   - Accurately parses multiline quoted fields (e.g. `"Charging \r\nAdapter"`), BOM marks, and normalizes Excel null dates (`1/0/1900`).
   - Automatically correlates laptop asset codes with equipment holder records to ensure borrower identities remain consistent.
3. **Batch Multi-File Ingestion**:
   - Allows administrators to upload both files in tandem; the engine cross-references equipment serials and active loans before synchronizing to the shared Express/SQLite database via `/api/exchange/import` and updating the local client cache.

### 6.2 1:1 Reference Excel Exports
Export functionality continues to generate native OpenXML `.xlsx` workbooks:
- `SPE_IT_Equipment_Loan_List_YYYY-MM-DD.xlsx` with exact 1:1 column parity matching the corporate loan register.
- `SPE_Equipments_YYYY-MM-DD.xlsx` matching the equipment master structure.

### 6.3 Shared Database Snapshot & One-Click Revert Architecture
To safeguard corporate records against accidental overwrites or malformed text files during data imports, the system implements a dual-layer transactional snapshot and rollback mechanism:
1. **Server-Side Transactional Snapshot (`createSnapshot` & `import_backups`)**:
   - Prior to executing import mutations via `POST /api/exchange/import`, the Express exchange router automatically calls `createSnapshot()`, generating an immutable JSON snapshot of all current assets, loans, ownership histories, employees, departments, and locations, stamped with a unique snapshot ID (`snap-<timestamp>`) and stored in the SQLite `import_backups` table.
   - The import is executed within a strict database transaction (`BEGIN TRANSACTION ... COMMIT`). If an unhandled exception or parsing error occurs, the server rolls back (`ROLLBACK`) with zero data corruption.
   - An audit record is logged to `audit_logs` capturing the snapshot ID, number of imported assets, updated records, and loans.
2. **Client-Side Snapshot Buffering (`IMPORT_BACKUP_KEY`)**:
   - Concurrently, the frontend client caches a pre-import snapshot to `localStorage` under `IMPORT_BACKUP_KEY` via `saveImportBackup()`.
3. **Admin Backup & Restore (`/backups`)**:
   - Restore history and management actions live in the dedicated admin menu, separate from Data Exchange imports/exports. Admins can create a manual restore point, refresh the history, confirm restoration of a selected snapshot, or permanently delete a selected point after confirmation.
   - A compact contained table lists up to 50 restore points in newest-first order, with separate confirmed Restore and Delete actions for each point.
   - The Express server saves current inventory before restoring a selected snapshot transactionally; the client reloads the restored inventory. Accounts, roles and passwords remain unchanged by inventory restoration.
   - Admins can enable or disable daily backups and browse or type the server folder from Backup & Restore. The daily backup table has an Edit mode for confirming and deleting an individual file. The server saves one full SQLite file per local day when enabled. The Daily database backups table shows completion time, absolute server path, and file size for the selected folder. Full database recovery uses the file on the server.

### 6.4 Loan Identity & Duplicate Repair

The preview, client merge, and server importer use `shared/loanIdentity.js`. Matching first uses an existing record ID, then asset and Knox ID/name with start, pickup, or return dates. If only one side lacks start and pickup dates, matching falls back to an asset/person pair only when a single candidate exists. Imported blank start dates remain blank rather than becoming the import date.

Imports remove exact duplicate records. Startup cleanup creates a restore point before clearing start dates later than a return date on records without pickup dates and removing exact duplicates. Cleanup retains records with differing details; import matching updates the matched row while preserving its database ID.

---

## 7. User Interface Layout & Views

The desktop sidebar and compact Menu share the same routes, counts, role checks, and Patch notes control. The compact menu opens in the page flow and closes on navigation or Escape. The account control retains access to the profile when only the initials fit. Dialogs keep keyboard focus on the active dialog, prevent background scrolling, and return focus to the previous control when it remains available.

1. **Operations Dashboard (`/`)**:
   - Separate asset KPI cards for Total assets, Available now, Assigned assets, Loaned assets, Broken assets and Under repair, plus distinct Overdue loans, Unreturned records and Current business travelers counts.
   - Interactive category and location distribution diagrams with counts and percentages.
   - Asset cards filter the full-width Recently updated table by the corresponding asset status. Selecting a category or location filters the same table to its assets. The laptop category includes its charted variants. Switching the active filter resets pagination to page 1. Overdue and Unreturned record cards navigate to the matching Assignments & Pickups tab.
2. **Asset Register (`/assets`)**:
   - Complete inventory data grid with multi-column filtering (Status, Category, Location, Search term across all fields).
   - Category and Status use the heading itself as the dropdown label. An active selection replaces that label. Each column retains an independent sort arrow. Search and column controls share the row above the register when space allows. The open dropdown can grow wider than the compact heading to accommodate padded option labels.
   - Click and drag row selection with bulk status updates; single and bulk asset deletion in Assets/MES is restricted to admins in both the UI and API. Operators retain editing and import/export.
   - Interactive holder badges: clicking an owner opens the **Change Ownership Modal** directly.
   - Purchase and warranty expiration dates apply to every asset type and accept DD-MM-YYYY entry, converted to ISO before submission without changing existing stored dates or import conventions. Date validation and persistence cover asset editing, imports, exports, and restores.
   - Asset-number edits update linked custody and ownership-history references atomically; failed saves remain open with an error.
   - Clearing Current holder or selecting Available records IT custody and ownership history. Existing missing history is reconciled once with an explicit observation-time note when the original return date is unknown.
3. **Assignments & Pickups (`/loans`)**:
   - Employee laptop handovers are assignments; business traveler handovers are loans. Both share the Scheduled pickup list; picked-up employees appear under Assigned and business travelers under Loans. At pickup, laptop and monitor locations follow the borrower's department, while the custody record retains the rental location. Return records capture the laptop asset number actually received. Navigation and page headings use Assignments & Pickups at `/loans`. The page title carries the overview tooltip. Tabs and actions share a compact row on wide screens and wrap on narrower screens. Activating a row in Edit mode opens the full record editor.
   - Knox ID is the only required field in the add form; full name and PC assignment are optional. A Picked up checkbox beside Due date reveals the pickup-date field for an existing handover.
   - PC search includes Laptop, MES PC, and PC categories; monitor search accepts registered Monitor/Monitors assets. The main table displays PC asset numbers instead of sequence numbers.
   - Active, Scheduled, Overdue, Returned, and Unreturned (overdue partial returns and overdue transfer pickups) custody views.
   - Employee and traveler requests without pickup dates remain in Scheduled. Scheduled rows show Assignee and omit pickup date, return date, and status columns.
   - Scheduled columns start with Action, Ready, and Borrower type. The compact Ready column in Scheduled and All records shows only the pickup readiness switch for pending pickups. Return time is hidden from expanded Scheduled details and scheduled full editing. Overdue omits the return-date column and expanded return time; records with a return date cannot be overdue.
   - Transfers can fulfill an existing schedule selected by Knox ID. Traveler recipients require reviewed start and end dates. Pickup timestamps display in local time, and generated notes use readable recipient details.
   - Equipment transfers accept a destination location and apply it to the recipient custody record and registered transferred assets.
   - Rental location accepts typed values with Directory suggestions. Full editing and pickup retain the requested PC and monitor checkboxes; pickup assigns actual PC and monitor asset numbers.
   - Pickup confirmation includes an editable local time. Secondees use the traveler form with an additional monitor search. Return forms support Select all and Unselect all and use checkboxes to select returned devices and accessories, with asset fields aligned on the device row and accessory counts in compact fields beside wider item labels. A partial return forks the received equipment into a completed Returned record and remaining items into a linked active or overdue record; the browser cache shows the same split while the server saves it. Startup backs up and converts legacy partial-return records that were not split, then reconciles device ownership history when the recorded borrower still owns the returned device and no later active custody supersedes it. Unreturned includes overdue partial-return balances and overdue equipment held by transfer recipients. Transfer history stays linked to the source and recipient. Missing registered laptops and monitors display their asset numbers. Returned-equipment summaries omit zero and blank quantities while return forms retain zero controls for unreturned items. Assignment tables start with compact column widths, including narrower Action and Ready columns. Data tables use content-sized columns and compact cell padding. Drag a header border to adjust a column. Requested equipment fits on one line, and the table scrolls horizontally when needed. Edit full details exposes the shared returned-equipment controls only for records with an actual return. Corrections recalculate Complete/Partial status and refresh outstanding-item membership while preserving current asset custody.
   - Expand a picked-up outstanding loan to transfer all items or selected quantities to another owner. A different Knox ID is required; assignee name is optional. A partial transfer creates an archived Transferred record for moved items, keeps the original owner and Assigned or Loans view for equipment still held, subject to the original due date, and links both records to the recipient custody record and device ownership history. Fully transferred sources are archived as Transferred without a physical return.
   - One-click **"Confirm Pickup"** and **"Return Asset"** workflows.
   - Search across loan fields with selectable field and status filters.
   - Editable accessory checklist and supporting loan details during pickup and return.
   - Mark scheduled incomer equipment as ready for pickup; track returned accessory quantities separately and list overdue balances in Unreturned.
4. **In & Out Calendar (`/calendar`)**:
   - Universal schedule calendar tracking hardware checkouts (Out / Departure) and returns (In / Return) across all enterprise personnel. The grid, filters, and summary use matching arrows for both directions. Each direction filter shows its arrow, label, and count.
   - Encompasses all requester types, displaying both standard SPE Employees and mobile Business Travelers.
   - Multi-tier filtering: filter by Requester Type (`Business traveler` vs `SPE employee`), select an individual requester from a categorized dropdown, filter by flow direction (`Out` vs `In`), or search by keyword. Hide-returned and hide-picked-up preferences persist separately from Business Travelers.
   - The page opens directly on the calendar without summary cards or a descriptive subtitle. Its day-detail table keeps Name, Knox ID, Borrower, Department, Location, Ready for outgoing schedules, the applicable date, Equipment, and available Actions aligned in one compact row. Asset number and model are included in Equipment. Empty schedule sections are hidden; incoming rows show only meaningful Overdue or Returned badges beside the due date. Row text uses consistent compact typography. Per-schedule Edit actions share a toolbar row with visibility toggles and Add Schedule, while clicking a schedule row also opens its edit form; closing the editor restores the selected day's details. Incoming rows do not repeat Due Today. Picked-up and completed records leave outgoing schedules; return actions require pickup.
   - Outgoing schedules show only the switch in the Ready column. Long values wrap within their cells, and narrow windows can scroll across the table. Adding a schedule from a day dialog uses that day as the initial start date.
5. **Business Travelers (`/business-travelers`)**:
   - Dedicated mobile workforce custody and field deployment management (accessible via `/business-travelers` with automatic `/travelers` redirection).
   - Its day dialog uses the same resizable schedule table as In & Out. Pending arrivals exclude completed pickups and refresh while the dialog is open. Closing an editor returns to the selected day.
   - **Exclusive Calendar View Mode**: Operators selecting **"Calendar View"** see solely the monthly schedule calendar (`TravelerCalendar.jsx`), omitting KPI stat cards and location panels for an uncluttered planning experience.
   - **"How Many They Are"**: Real-time KPI statistics include Current business travelers using the same distinct-person rule as Overview, alongside record-based scheduled pickups and overdue loans. A person with several records counts once in the current-traveler card.
   - **"Where They Are"**: Interactive location distribution grid grouping travelers by deployment facility (Kokomo Plant, Regional Office, Detroit Center, IT Office) with one-click filtering.
   - **Overdue Only**: Lists the equipment still outstanding on each overdue traveler record, includes registered asset numbers when available, and starts with the earliest end date. Copy its Knox IDs as `knox_a;knox_b;knox_c;` using the clipboard control. Calendar hide-returned and hide-picked-up preferences persist in the browser; day details use compact rows.
   - **Full-Screen Full-Body Roster Mode**: 1-click toggle expanding the complete mobile workforce roster across the viewport with sticky column headers and Escape key exit.
   - **Mobile Workforce Roster**: Searchable, filterable table detailing traveler names, Knox IDs, deployed hardware/IP, assignment duration, and countdown badges. The roster, follow-up, reminder, and overdue tables have independent column sorting.
   - **Integrated Workflows**: Direct Return confirmation returning hardware to IT Department, trip editor, and new business traveler dispatch recording.
6. **Asset & Organization Directory (`/directory`)**:
   - Manage asset categories, statuses, departments, and locations. Custom statuses can also be added from asset forms. Search and A–Z/Z–A sorting apply across the Directory; dropdowns default to ascending order.
   - Keep each card heading and its Add/Select actions visible while the list scrolls. Button labels stay on one line. Enter submits reference-value edits. Trim outer whitespace while preserving internal spaces.
   - In-use categories and departments remain protected. In-use locations can be renamed or merged into an existing location, updating all matching asset and assignment/loan location references in one transaction. Only unused values can be deleted.
   - Clicking any Directory value opens its matching asset list. Operators can search and edit those assets, then return to the refreshed list; reference-value protection remains separate.
   - IT Office is the default location; IT Department is the owner. Legacy Head Office and IT Department location values are normalized during startup, import, and restore. Under repair assets automatically use service center, with the location locked in single and batch asset forms while that status is selected.
7. **Data Exchange (`/exchange`)**:
   - Tab-delimited text (`.txt`) import extracted from Excel (`SPE_Equipments_example.txt` & `SPE_IT_Equipment_Loan_List_Example.txt`).
   - Interactive preview modal with pre-flight record validation and Merge vs Replace options.
   - Reference-format `.xlsx` OpenXML export maintaining 1:1 column parity.
   - Import/export remains separate from the dedicated admin Backup & Restore view.
8. **Patch History & Release Notes (`PatchHistoryModal.jsx` & `PatchHistoryPage.jsx`)**:
   - The release notes viewer opens from the sidebar or compact Menu. The dedicated routes are `/patch-history` and `/changelog`.
   - Pinned modal header and filter controls with internal single-scroll stream (`.patch-cards-stream`), preventing clipped headers and double scrollbars.
   - Per-version tabbed navigation, real-time keyword search, change type filtering (`All Types`, `Patches`, `Minor`, `Major`), and structured release highlights.
9. **Backup & Restore (`/backups`, admin only)**:
   - Manual restore-point creation, refresh, confirmed restoration and confirmed deletion in a bounded newest-first history table. Inventory restoration does not restore security accounts.
10. **User Management (`/users`, admin only)**:
   - Account creation, editing, deletion, role assignment and password reset. The account table shows each user's last access date from the latest successful sign-in and a recent server access/activity table with request IPs. Passwords have a six-character minimum; account management requires a real persisted admin account.
11. **My Profile (`/profile`)**:
   - The top-bar account name opens the signed-in profile. Admins may edit account details; operators see those details read-only and may change only their own password with the current password. Username is the Knox ID, represented by one identity field. The Corporate Intranet badge is removed.

---

### Account lifecycle and authorization

Admin-only menus and asset deletion are enforced by server authorization as well as UI visibility. An anonymous optional-auth intranet identity cannot perform these operations: the server resolves a real persisted account and checks its current Admin role. User responses contain public profile fields only, and audits record account actions without passwords or password hashes. Profile-field writes from operators are rejected by the API; their permitted self-service operation is password change with current-password verification.

Account creation, admin editing and admin self-profile use a single Knox ID identity. Explicit identity changes synchronize the stored username and Knox ID. Older records with differing values are not silently migrated, and password-only changes preserve those identifiers.

Initial environment account provisioning runs once for a new installation. Existing accounts are adopted without overwriting managed profiles, roles or passwords. An initialization marker prevents restarts from recreating deleted users or resetting credentials. Inventory backup and restore remain separate from this account lifecycle.

## 8. Non-Functional Guarantees

| Requirement | Implementation & Standard |
| :--- | :--- |
| **Air-Gap Compliance** | 100% offline. No telemetry, no external CSS/JS CDNs, no Google Fonts, no remote analytics. |
| **Performance** | Instantaneous search and filter response (< 50ms) via in-memory React state indexing and SQLite WAL indexing (`idx_assets_code`, `idx_loans_asset_code`, etc.). |
| **Compatibility** | Tested on Chromium (Edge, Chrome) and Firefox across Windows 10/11 enterprise workstations. |
| **Data Safety & Shared Persistence** | Centralized ACID transaction persistence via native SQLite (`node:sqlite`) in WAL mode with server-side rollback snapshots (`import_backups` table), foreign key enforcement, audit logging (`audit_logs`), and local browser cache resilience. |
| **Deployment & Orchestration** | Central intranet server (`npm start` or `npm run server` on `0.0.0.0:5000`) hosting both static SPA bundles (`dist/`) and shared SQLite database, or single-command local development (`npm run dev:all`). |

---

### Separate equipment registers

The Assets and MES Equipment navigation entries partition one inventory by MES category or register prefix. They share the register workflow, asset dialogs and table rather than duplicating records or management logic. All asset-table columns support ascending and descending natural sorting; asset number ascending is the initial order. Editable Directory choices reopen with the complete list while retaining the current field value.

The MES page adds Assets and Location views over the same filtered inventory. Location rows show total and per-category counts; expanding a row uses the shared sortable asset table and existing edit/transfer dialogs. Only locations containing matching MES equipment are listed. Counts refresh from inventory state after edits.

Asset creation and editing reuse the editable Directory department selector, including typing to filter, keyboard selection, retained custom values and the existing add-to-Directory action. The same asset dialog serves both registers.

New asset drafts suggest the next number for the selected category. Selecting a different category refreshes the suggestion until the operator edits the number.

### Register filters

Assets and MES display the selected Category and Status in compact dropdowns. Active filters use a tinted background. When a filterable column is hidden or MES is grouped by location, its dropdown appears beside search. Category choices come from Directory and the current register, with counts calculated before search and status filtering. Distinct Laptop categories and unused Directory choices remain available.

All categories is the initial selection. Category, search, and status filters combine before sorting, pagination, exports, and MES location grouping. Choosing a category clears row selection and resets paging.

### Paged asset browsing and selection

Overview, Assets, MES, and Assignments & Pickups share page-size controls and pagination. Changing the size returns to page one. List tables keep their column headers pinned above the scrolling rows. The Overview records panel has no outer padding. Its table reaches the panel edges. Asset number and Location fit the visible records and Latest change uses the remaining width. The default is 15 rows, with 10, 15, 20 and 30 available in the top-right selector. First and Last jump to the beginning or end. Previous and Next move one page at a time. The two button pairs use matching spacing and stay together when pagination wraps. Filtering and sorting precede page slicing so every record remains reachable. Overview recent records retain modification-date ordering across pages. MES location groups and their expanded lists are paged while totals remain complete. Selection spans pages, with a top-left count and explicit clear action; header selection and range selection operate on visible rows. Exports continue to use all matching records.

Range selection can start from a row checkbox as well as a non-interactive row cell. The starting selection determines whether the dragged range is selected or cleared; the release click is suppressed so the endpoint is not toggled twice.

### Department reference integrity

Departments are shared reference values across assets, assignment/pickup history and employees. New saved values register automatically in the Directory as part of the same database transaction. Startup registers missing references from existing records without changing history. Directory usage checks include historical custody and employee references, preventing rename or deletion of referenced values. Client dropdowns and Directory entries derive their choices from the same shared name collector.

The shared Assets and MES register table, including MES location drilldowns, places Serial number next to Asset number. The Columns menu shows or hides optional data columns. Category and Status headers offer dropdown filters alongside their sort buttons. Serial number and Department participate in sorting and register search.

### Overview activity and borrower types

Overview groups parenthesized Laptop category variants for chart presentation only. Its asset list shows each asset's latest field changes and a fixed saved timestamp. Existing records with no recorded detail are identified explicitly. Activity metadata participates in the same write transaction and survives database restore and undo.

Secondee, Contractor and VIP are borrower identities alongside Employee and Business traveler. Employees retain indefinite assignment rules; secondees, contractors, VIPs and business travelers share due-date loan behavior, including overdue checks and transfer date validation. VIP does not require a Knox ID. Department is limited to Employee records. Borrower identity stays separate from due-date eligibility so labels, filters and spreadsheet round trips remain distinct. Laptop category subtypes match general Laptop selectors so all laptop assets can be assigned by asset number. A pickup synchronizes both the laptop and registered monitor to the owner's location.

Shared date entry uses month, day and year controls in Tab order, followed by time controls where applicable. Blank controls show the current year without persisting partial values; the native calendar picker remains available.

Focusing a date/time segment selects its current text so direct typing overwrites the existing value.

Overview location chart selections filter the asset table to all assets at that location. The full asset register can open with the location search preset. Asset issue, purchase and warranty dates share the same date-entry component, with compact segments and one border per field.

Overview activity expands equipment changes into labeled before/after values and preserves numeric zero. Equipment transfers accept manually typed month/day/year and 24-hour time alongside the native picker.

The assignment and loan form supports group scheduling for employees and business travelers. The primary schedule appears first, followed by additional cards and **Add user**. Each new card starts with shared scheduling and equipment request values and gives each person their own identity, pickup, equipment and notes. Employees have an editable department. The group saves together, with an individual record for each recipient.

Assignment tables use tighter cells and light gridlines. A direction arrow marks the active sort column, and a dash marks missing timestamps. All records shows and sorts by the saved loan modification timestamp. Expanded rows show pickup by transfer and itemized outstanding equipment where applicable.

Shared dialogs use the available screen width so asset and custody forms can place more fields side by side. Pickup and return dialogs place notes with the timing fields and fit equipment controls into multiple columns where space allows. Form fields wrap on narrow screens, and dialogs scroll when their content exceeds the available height. Calendar rows and Exchange cards use less vertical space. Assignment lists, traveler tables, administration tables and release notes provide page controls.

The compact loan editor is centered vertically. Its desktop layout places equipment requests and **Picked up** beside Assignee type, with the borrower, schedule dates, location and IP address below. The two checkbox groups have tinted borders and place their labels before the controls. Loan forms keep Start and Due date together in a responsive group, including on additional schedule cards. The employee editor shows Start date, Department, and IP address together on wide screens. Contractors keep their IP address on the same desktop row as their schedule and rental location. A checked record needs a valid timestamp to save. Reverting an active pickup keeps the scheduled equipment and releases the linked PC and monitor when that loan still holds them. The equipment row uses narrow quantity fields and bounded asset search widths.

### Assignment activity, unknown dates and location distribution

Recent updates combine the latest real asset change with activity on linked assignment/pickup records, including borrower type changes that leave asset status unchanged. Each saved activity includes the authenticated editor and fixed timestamp. No-op writes, maintenance and restore preserve earlier activity. Unknown times remain undated and sort after recorded times in the default recent list; editor details are not invented for legacy records.

A shared custody policy keeps employee equipment Assigned and business-traveler/contractor equipment On loan through editing and reconciliation. Overview adds a location distribution diagram with counts and percentages next to its category mix. Assignments & Pickups initializes Assigned and Loans to pickup date descending, Overdue to end date ascending, Returned to return date descending, and other tabs to start date ascending. Entering a tab initializes its table with that tab's default while keeping manual sort controls and undated rows last.

### Responsive Overview containment

Scheduled remains the initial view. Ready follows it on desktop and mobile and shares its columns, search and pickup actions. Membership depends only on pending pickup and readiness.

Transfers and swaps share one equipment picker, with independent selections for each borrower in a swap. The browser and server use the same device list for custody checks, including both monitor slots. An explicit return selection determines which devices move back to IT. Devices left with the borrower retain their ownership history.

Both calendars reuse filtered day records for the month grid and the selected day's details. Days from adjacent months remain available to open, while monthly counts include only the displayed month.

Wide sheets scroll within their panels. The assignment view selector and tabs share one active view, search, and count for each record group. Small screens place Knox ID and Assignee next to the action and readiness controls. An expanded record uses the visible sheet width, allowing the operator to read it from any horizontal scroll position.

Overview stacks its summary below the charts as space narrows. Each chart stays beside its legend, with the first five categories or locations visible initially. Summary cards retain three columns and prioritize counts and labels on phones. Quick actions wrap below the dashboard. Record forms group related fields and move controls onto new rows as space decreases.

### Dashboard count semantics

Asset counts are derived from inventory status: Available, Assigned, On loan, Damaged (displayed as Broken assets) and Under repair, alongside Total assets. Overdue loans and Unreturned records are independent record counts using the same lifecycle grouping as Assignments & Pickups; an overdue transfer recipient may appear in both counts. Records with no tracked PC or monitor still count when accessories remain. These record cards open the corresponding tab instead of filtering assets.

Current business travelers is a distinct-person count shared by Overview, the sidebar badge and Business Travelers. Only business travelers with actual picked-up active or overdue equipment, or partial returns with outstanding items, qualify. Identity uses a trimmed, case-insensitive Knox ID with a real-name fallback only when ID is absent. Schedules, full returns, transfers, employees and contractors are excluded. Multiple qualifying custody records contribute one person; missing identities and event dates are not invented.

### Interactive distributions and independent storage

Overview category and location distributions share one diagram component. Segment and legend hover/focus highlight the same item and expose its count and percentage; keyboard and reduced-motion behavior are supported. The location legend initially shows at most five entries, with Show more and Show less controls when additional locations exist. Folding affects the legend only; every location remains represented in the diagram, counts and percentages.

Custody holder and physical storage are independent. Saving unchanged IT Department custody preserves the selected location, including maintenance states other than the required repair destination. Historical return records do not relocate equipment during reconciliation; actual returns still choose the default destination.

### Directory field whitespace

Rental location and Department use a shared outer-whitespace policy across entry, editing, pickup, transfer and import. Inputs retain spaces during typing, then trim when focus leaves; save paths apply the same rule independently. Internal spaces remain meaningful, whitespace-only values become empty, and omitted fields in partial updates remain omitted. Client record normalization and transfer inheritance prevent padded values propagating. Existing blank schedule-location rules remain in force.

### Calendar event visibility

In & Out and Business Travelers calendars share the same visibility controls and initial state: pickup events hidden, returned records visible. Toolbar and open day-dialog controls use one state per calendar, so event rows and totals update together. Pickup visibility affects pickup events only; return schedules and overdue reminders for equipment already picked up remain visible. Returned-record filtering remains independent.

## 9. Version Control & History

Release notes are maintained in the structured history at [src/data/patchHistory.js](src/data/patchHistory.js). Run `npm run docs:sync` to regenerate the in-app history, patch notes, and document version metadata. The current release is **v1.44.3**.

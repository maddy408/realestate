# Complete Project Analysis Report — Real Estate & Finance Management System

**Project Location:** `D:\REAL-ESTATE`  
**Analysis Basis:** Direct inspection of source code (no files modified, no migrations or database commands run).

---

## 1. PROJECT OVERVIEW

### What is this project?
This is a **Real Estate & Finance Management System** built as a full-stack web application (and packaged for Windows desktop/LAN deployment via `installer/`). It combines two closely related business workflows in one system:
1. **Finance / Lending Management:** Issuing document-backed, gold-backed, and monthly/manual interest loans to customers, tracking principal and profit separately, recording installment collections, and managing overdue dues.
2. **Real Estate / Land Trading Management:** Managing land parcels (measured in cents), comparing rate offers, tracking sellers and buyers (including buyer matchmaking), confirming land sales, and collecting advance/balance/installment payments.

Alongside these core modules, the system includes full accounting ledgers (Bank, Cash, Income, Expense, and a derived Consolidated Ledger), 26 printable/exportable reports, Excel import/export, automated & manual ZIP backup/restore, multi-language UI support (English & Tamil), and a separate **License Server** (`license-server/`) for software activation.

### What problem does it solve?
Small and mid-sized real estate brokers and private finance firms typically track loans, interest, land measurements, buyer/seller advances, bank deposits, and cash-in-hand across separate spreadsheets or paper notebooks. This causes calculation errors, mismatched balances, missed overdue loans, and difficulty generating audit-ready reports. This application unifies those workflows into a single system with fixed-point integer math (preventing floating-point rounding errors) and automatic ledger posting.

### What are its main purposes?
- Track customer loans (`document`, `gold`, `interest`) and collections with exact paise-level accounting.
- Manage land inventory, rate comparisons, buyer/seller offers, and confirmed land sales.
- Maintain real-time bank balances, cash-in-hand, income/expense tracking, and a double-style running-balance ledger.
- Work both **offline** (single-PC local SQLite database) and **online** (shared MySQL database / LAN access).
- Protect commercial distribution via Ed25519-signed online or `.qlf` offline software licenses.

### Who will use this application?
- **Admin Users (`admin` role):** Business owners or managers with full access to all modules, including User/Role management (backend-ready), Backup & Restore, Network/Printer Settings, and License Activation.
- **Staff Users (`staff` role):** Day-to-day operators who manage customers, loans, collections, land records, buyers/sellers, income/expenses, and view ledgers/reports (no access to backup, settings, or user management).

---

## 2. PROJECT ARCHITECTURE

### Overall Frontend & Backend Architecture
The repository is organized into four main top-level areas:
- `frontend/` — Single-Page Application (SPA) built with **React 19**, **Vite 8**, **Tailwind CSS 3**, **React Router 7**, **Zustand 5**, and **Axios**.
- `backend/` — Custom lightweight **PHP 8.2+** REST API (no heavy framework like Laravel; uses a custom `App\Http\Router`, `PDO` database layer, and `phpoffice/phpspreadsheet` for Excel).
- `license-server/` — A separate standalone PHP + MySQL + React (`admin-panel/`) control plane used by the software vendor to issue, activate, and revoke licenses.
- `installer/` — Windows batch/PowerShell scripts and Inno Setup (`RealEstateFinanceSetup.iss`) that package the built frontend (`frontend-dist/`) and PHP backend behind `backend/public/production_router.php` on `php -S`.

### How React Communicates with PHP
1. In **development**, Vite runs on `http://127.0.0.1:5173` and React's Axios client (`frontend/src/api/client.js`) sends JSON/multipart HTTP requests to `http://127.0.0.1:8098/api` (`DEFAULT_OFFLINE_API_BASE_URL` in `frontend/src/store/useAppStore.js`).
2. In **production (packaged mode)**, `php -S` runs `backend/public/production_router.php`, serving the compiled React static files from `frontend-dist/` and routing any `/api/*` request directly to `backend/public/index.php` on the same origin (`${window.location.origin}/api`).
3. Every authenticated request attaches `Authorization: Bearer <token>` via an Axios request interceptor. On HTTP `401`, an Axios response interceptor clears the local Zustand session (`useAuthStore.getState().clearSession()`).

### How the Database Connects to the Backend
- `backend/config/config.php` loads `backend/.env` via `App\Support\EnvLoader`.
- `App\Database\ConnectionFactory::fromConfig($config)` inspects `APP_MODE`:
  - `'offline'` → `App\Database\SQLiteConnection` (PDO SQLite with `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`).
  - `'online'` → `App\Database\MySQLConnection` (PDO MySQL with `charset=utf8mb4`, `ATTR_ERRMODE => ERRMODE_EXCEPTION`, `ATTR_EMULATE_PREPARES => false`).
- Repositories and Services depend only on the `App\Database\DatabaseConnection` interface (`pdo()` and `driver()`), keeping SQL portable across both drivers.

### Complete Application Workflow
1. **Startup & License Gate:** `ModeGate` / `RequireMode` checks `/api/license/public-status` and `/api/auth/status`. If the installation has no valid cached license, `LicenseActivationGate` prompts for online key activation or offline `.qlf` license file import.
2. **First-Time Setup:** If `users` table is empty (`needsFirstTimeSetup: true`), the user is redirected to `/first-admin` (`FirstAdminScreen.jsx`) to create the initial `admin` account.
3. **Authentication:** Existing installs redirect to `/login` (`LoginScreen.jsx`), which exchanges username/password for a 12-hour HMAC-SHA256 Bearer token.
4. **Operations:** Authenticated users navigate modules via `AppHeader.jsx`. Services wrap multi-table writes (e.g., recording a collection + updating bank/cash + posting 4 ledger entries + auto-closing a loan) inside `PDO` transactions.

---

## 3. FRONTEND ANALYSIS

### Frontend Folder Structure (`D:\REAL-ESTATE\frontend`)
- `index.html`, `package.json`, `tailwind.config.js`, `vite.config.js`, `postcss.config.js`, `.oxlintrc.json`
- `src/main.jsx` — React entry point; mounts `<App />` and imports `index.css`.
- `src/index.css` — Base styles (`#f4f6fb` background), focus ring rules, `.no-scrollbar`, and `@media print` rules for `#printable-receipt`.
- `src/App.jsx` — `BrowserRouter` and route table.
- `src/api/` — 15 Axios API wrapper modules (`client.js` + 14 domain APIs).
- `src/store/` — 3 persisted Zustand stores (`useAppStore.js`, `useAuthStore.js`, `useReceiptSettingsStore.js`).
- `src/hooks/` — `useLicenseGateStatus.js`.
- `src/support/` — `backupRangePresets.js`, `dateRangePresets.js`, `i18n.js` (English/Tamil dictionary).
- `src/components/` — Reusable UI components, guards, modals, icons, and `charts/` (`BarChart.jsx`, `GroupedBarChart.jsx`).
- `src/pages/` — 22 page components.

### All Pages & Their Purposes (`src/pages/`)
| File | Route | Purpose |
|---|---|---|
| `FirstAdminScreen.jsx` | `/first-admin` | Create initial Admin user on fresh install (`authApi.setup`). |
| `LoginScreen.jsx` | `/login` | Username/password login (`authApi.login`). |
| `DashboardScreen.jsx` | `/` | KPI summary cards (distributed, collected, outstanding, profit, cash, bank, land) + 5 charts with date presets. |
| `CustomersPage.jsx` | `/customers` | Customer directory with create, edit, activate/deactivate, delete, search, and quick link to `/finance?customer=:id`. |
| `FinancePage.jsx` | `/finance` | Loan creation (`document`, `gold`, `interest`), edit, delete, search, and due-date calculation (`none`/`auto`/`custom`). |
| `FinanceDetailPage.jsx` | `/finance/:id` | Single loan view: summary, inline edit, record collection, collection history, receipt printing. |
| `CollectionsPage.jsx` | `/collections` | Quick collection entry with daily-due suggestion, plus Loans & Recent Receipts tables. |
| `CollectionDetailPage.jsx` | `/collections/:id` | Loan payment schedule (10-row generated schedule), collection modal, close-loan modal, print statement. |
| `PendingDuesPage.jsx` | `/pending-dues` | Lists open loans with `total_outstanding > 0`, `All Pending` vs `Overdue Only` tabs, totals summary. |
| `BanksPage.jsx` | `/banks` | Bank account CRUD, deposit/withdraw transactions, transaction ledger, receipt slip printing. |
| `CashPage.jsx` | `/cash` | Cash-in-hand balance, cash receipt/payment entry, transaction list, delete, voucher printing. |
| `LandsPage.jsx` | `/lands` | Land parcel CRUD, independent/linked buyer entry, and `Paired Matches` matchmaking + sale confirmation. |
| `LandDetailPage.jsx` | `/lands/:id` | Land detail with Rate Offers, Sellers, Buyers, Sale Confirmation, and Land Sale Payments. |
| `IncomePage.jsx` | `/income` | Wrapper around `IncomeExpenseManager` for `incomeApi`. |
| `ExpensePage.jsx` | `/expense` | Wrapper around `IncomeExpenseManager` for `expenseApi`. |
| `LedgerPage.jsx` | `/ledger` | Views 10 ledger types (`transactions` + 9 derived ledgers) with date presets, reference picker, and daily totals. |
| `ReportsPage.jsx` | `/reports` | 26 report types across 4 categories (`finance`, `collections`, `accounts`, `land`) with Excel export & row receipt print. |
| `DataTransferPage.jsx` | `/data-transfer` | Excel `.xlsx` export (15 modules), template download, upload/validate preview, confirm import, error report download. |
| `BackupPage.jsx` | `/backup` | Full backup ZIP, date-range CSV export, automatic backup trigger, upload & restore with `RESTORE` confirmation. |
| `SettingsPage.jsx` | `/settings` | Receipt/printer settings (saved in localStorage) and LAN Network Access toggle (`networkSettingsApi`). |
| `LicenseScreen.jsx` | `/license` | Displays license status; admin-only online key activation and offline `.qlf` file import. |
| `SetupModeScreen.jsx` | *(Unused)* | Unreachable offline/online mode setup screen (`/setup` redirects to `/login`). |

### Routing & Navigation
- Defined in `frontend/src/App.jsx`:
  - Public routes (`/first-admin`, `/login`) are wrapped in `RequireMode` (checks license status).
  - `/setup` redirects immediately to `/login`.
  - Protected routes are wrapped in `ModeGate` (checks license status, `needsFirstTimeSetup`, and `token`).
  - Navigation is rendered by `AppHeader.jsx` (sticky dark topbar with horizontal scrollable links; `Backup` and `Settings` links are hidden unless `user?.role_name === 'admin'`).

### State Management (`src/store/`)
- `useAppStore.js` (`rfms_mode_config`): `mode` (`offline`/`online`), `apiBaseUrl`, `language` (`en`/`ta`).
- `useAuthStore.js` (`rfms_session`): `token`, `user` (`id`, `username`, `full_name`, `role_name`, `permissions`).
- `useReceiptSettingsStore.js` (`rfms_receipt_settings`): company name/address/phone, footer note, `invoicePrefix`, `voucherPrefix`, `paperSize`, `printerName`, `printCopies`, `autoPrint`.

### Reusable Components (`src/components/`)
- `AppHeader.jsx`, `ModeGate.jsx`, `RequireMode.jsx`, `LicenseActivationGate.jsx`
- `Pagination.jsx` (exports both `usePagination` hook and `Pagination` UI)
- `ReceiptModal.jsx` (supports `58mm`, `80mm`, `A5`, `A4`, 1 or 2 copies, auto-print)
- `IncomeExpenseManager.jsx` (shared UI for `IncomePage` and `ExpensePage`)
- `Icons.jsx` (12 inline SVG icon components)
- `charts/BarChart.jsx` and `charts/GroupedBarChart.jsx` (CSS-based bar charts)
- `SwitchModeDialog.jsx` (unused modal component)

---

## 4. BACKEND ANALYSIS

### PHP Folder Structure (`D:\REAL-ESTATE\backend`)
- `bin/` — CLI scripts: `migrate.php`, `seed.php`, `run_scheduled_backup.php`, `network_setting.php`, `dev_mysql_start.sh`, `dev_mysql_stop.sh`.
- `config/` — `config.php`, `license_public_key.php`, `qynova_public_key.php`.
- `migrations/` — 35 numbered PHP migration files (`0001`–`0035`).
- `public/` — `index.php` (API front controller), `production_router.php` (SPA + API router for `php -S`).
- `src/Controllers/` — 19 HTTP controllers.
- `src/Services/` — 24 domain services + 3 exception classes (`AuthException`, `BusinessException`, `LicenseClientException`).
- `src/Repositories/` — 19 PDO repository classes.
- `src/Database/` — `ConnectionFactory`, `DatabaseConnection`, `SQLiteConnection`, `MySQLConnection`, `MigrationRunner`, `SchemaHelper`.
- `src/Http/` — `Router.php`.
- `src/Middleware/` — `AuthMiddleware.php`, `PermissionMiddleware.php`.
- `src/Support/` — `AppKey`, `DataTransferModules`, `DeviceId`, `EnvLoader`, `HttpClient`, `LandValue`, `LicenseSignature`, `Money`, `QynovaLicenseFile`, `Token`, `Uuid`, `Weight`, `Zip`.
- `tests/` — Automated PHP test scripts.

*(Note: There is no separate `Models/` directory; repositories return associative arrays formatted with `Money::formatRow()` / `Money::formatRows()`.)*

### Authentication & Authorization
- **Authentication (`AuthService`, `Token`, `AuthMiddleware`):**
  - Passwords hashed with PHP `password_hash()` / `password_verify()`.
  - `login()` issues a stateless HMAC-SHA256 signed token (`base64url(claims).hmac_hex`) signed with `AppKey::get()`, valid for **12 hours** (`43200` seconds).
  - `AuthMiddleware::authenticate()` validates the `Authorization: Bearer <token>` header signature and expiration.
- **Authorization (`PermissionMiddleware`, `UserRepository`):**
  - Roles (`admin`, `staff`) and 22 permission codes (e.g. `customers.view`, `customers.manage`, `finance.manage`, `backup.manage`, `settings.manage`, `users.manage`) are stored in `roles`, `permissions`, and `role_permissions`.
  - `PermissionMiddleware::require($auth, $claims, $permissionCode)` queries `role_permissions` for `$claims['role']` and throws `403 Forbidden` if missing.

### Request & Response Flow (`backend/public/index.php`)
1. Sets CORS headers and exits `204` on `OPTIONS`.
2. Instantiates `ConnectionFactory`, repositories, services, and controllers.
3. Reads JSON body (`php://input`) and `Authorization` header.
4. Checks 5 pre-router `preg_match` streaming routes (`/api/backup/{id}/download`, `/api/data-transfer/export/{module}`, `/api/data-transfer/import/{module}/template`, `/api/data-transfer/import/{module}/error-report`, `/api/reports/{category}/{type}/export`) for binary `.zip`/`.xlsx` downloads.
5. Dispatches remaining routes through `App\Http\Router::dispatch($method, $path)`.
6. Catches `AuthException`, `LicenseClientException`, `BusinessException` → JSON `{"error": "..."}` with their HTTP status code, or `\Throwable` → `500` `"Internal server error."`.

### API Endpoints Summary
- **Auth:** `GET /api/auth/status`, `POST /api/auth/setup`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/change-password`, `GET/POST /api/auth/users`, `POST /api/auth/users/{id}/(activate|deactivate|reset-password)`
- **License:** `GET /api/license/public-status`, `POST /api/license/public-(activate|import)`, `GET /api/license/status`, `POST /api/license/(activate|import)`
- **Dashboard & Settings:** `GET /api/dashboard/summary`, `GET/POST /api/settings/network`
- **Customers:** `GET/POST /api/customers`, `GET/POST /api/customers/{id}`, `POST /api/customers/{id}/(status|delete)`
- **Finance & Collections:** `GET/POST /api/finance`, `GET/POST /api/finance/{id}`, `POST /api/finance/{id}/(close|delete)`, `GET /api/finance/{id}/collections`, `GET/POST /api/collections`
- **Banks & Cash:** `GET/POST /api/banks`, `POST /api/banks/{id}`, `POST /api/banks/{id}/(delete|deposit|withdraw)`, `GET /api/banks/{id}/transactions`, `GET /api/cash`, `POST /api/cash/(receipt|payment)`, `POST /api/cash/{id}/delete`
- **Lands, Buyers, Sellers & Sales:** `GET/POST /api/lands`, `GET/POST /api/lands/{id}`, `POST /api/lands/{id}/(status|delete)`, `GET/POST /api/lands/{id}/(rate-offers|sellers|buyers)`, `GET/POST /api/buyers`, `GET /api/land-sales`, `GET /api/lands/{id}/sales`, `POST /api/lands/{id}/sale`, `GET /api/land-sales/{id}`, `GET/POST /api/land-sales/{id}/payments`
- **Income & Expense:** `GET/POST /api/(income|expense)/categories`, `GET/POST /api/(income|expense)`, `POST /api/(income|expense)/{id}/delete`
- **Ledger, Reports, Data Transfer, Backup:** `GET /api/ledger/transactions`, `GET /api/ledger/{type}`, `GET /api/reports/{category}/{type}(/export)`, `GET /api/data-transfer/modules`, `GET /api/data-transfer/export/{module}`, `GET /api/data-transfer/import/{module}/template`, `POST /api/data-transfer/import/{module}/(validate|confirm|error-report)`, `GET /api/backup/history`, `POST /api/backup/(full|export)`, `POST /api/backup/restore/(validate|execute|upload)`, `GET /api/backup/automatic/status`, `POST /api/backup/automatic/run-due`, `GET /api/backup/{id}/download`

---

## 5. MODULE-WISE EXPLANATION

### 1. Authentication & User Management
- **Purpose:** First-time admin setup, login, session verification, password management, and user/role administration.
- **Operations:** Create first admin, Login, Logout, Change own password, List/Create/Activate/Deactivate/Reset-password users (User management endpoints exist in backend & `authApi.js`, **no UI page exists yet**).
- **Frontend:** `FirstAdminScreen.jsx`, `LoginScreen.jsx`, `AppHeader.jsx`, `authApi.js`, `useAuthStore.js`.
- **Backend:** `AuthController.php`, `AuthService.php`, `UserRepository.php`, `AuthMiddleware.php`, `PermissionMiddleware.php`.
- **Tables:** `users`, `roles`, `permissions`, `role_permissions`.
- **Connections:** Every protected module checks permissions via `role_permissions` and records `created_by`/`collected_by`/`updated_by` user IDs.

### 2. Dashboard
- **Purpose:** Executive overview of financial health, today's activity, liquid funds, land portfolio, and 5 visual charts.
- **Operations:** Read-only (`GET /api/dashboard/summary` with `from`/`to` filters).
- **Frontend:** `DashboardScreen.jsx`, `dashboardApi.js`, `BarChart.jsx`, `GroupedBarChart.jsx`.
- **Backend:** `DashboardController.php`, `DashboardService.php`.
- **Tables:** Queries `finance_documents`, `collections`, `cash_transactions`, `bank_accounts`, `income_entries`, `expense_entries`, `lands`.

### 3. Customers
- **Purpose:** Maintain borrower/client profiles with auto-generated codes (`CUST-00001`).
- **Operations:** Create, Read/Search, Update, Toggle status (`active`/`inactive`), Soft-Delete (blocked if customer has loans).
- **Frontend:** `CustomersPage.jsx`, `customersApi.js`.
- **Backend:** `CustomerController.php`, `CustomerService.php`, `CustomerRepository.php`.
- **Tables:** `customers`.
- **Connections:** Referenced by `finance_documents` and `collections`; linked to `ledger_entries` (`customer` ledger).

### 4. Finance (Loans)
- **Purpose:** Issue and manage `document`, `gold`, and `interest` loans with separate principal and profit amounts.
- **Operations:** Create (`FIN-00001`), Read/Search, Update (non-financial fields only), Close, Soft-Delete.
- **Frontend:** `FinancePage.jsx`, `FinanceDetailPage.jsx`, `PendingDuesPage.jsx`, `financeApi.js`.
- **Backend:** `FinanceController.php`, `FinanceService.php`, `FinanceDocumentRepository.php`.
- **Tables:** `finance_documents` (plus `finance_adjustments` table exists in DB but has no code).
- **Connections:** Posts `principal`, `profit`, and `customer` debit entries to `ledger_entries`; receives payments via `collections`.

### 5. Collections & Pending Dues
- **Purpose:** Collect principal and profit installments against active loans, auto-closing loans when fully paid.
- **Operations:** Create collection, Read per-loan & recent collections, View pending/overdue dues, Print receipts.
- **Frontend:** `CollectionsPage.jsx`, `CollectionDetailPage.jsx`, `PendingDuesPage.jsx`, `ReceiptModal.jsx`, `financeApi.js`.
- **Backend:** `CollectionController.php`, `CollectionService.php`, `CollectionRepository.php`.
- **Tables:** `collections`, `collection_allocations`.
- **Connections:** Updates `bank_accounts` + `account_transactions` (for `bank`/`upi`/`cheque`) OR `cash_transactions` (for `cash`), posts 4+ entries to `ledger_entries`, and updates `finance_documents.status` to `closed` when fully paid.

### 6. Bank Accounts
- **Purpose:** Track business bank accounts and their deposits/withdrawals.
- **Operations:** Create, Read, Update (**currently 403 bug**), Delete (**currently 403 bug**), Deposit, Withdraw, View Transactions.
- **Frontend:** `BanksPage.jsx`, `banksApi.js`, `ReceiptModal.jsx`.
- **Backend:** `BankController.php`, `BankAccountService.php`, `BankAccountRepository.php`.
- **Tables:** `bank_accounts`, `account_transactions`.
- **Connections:** Credited/debited by `CollectionService`, `IncomeService`, `ExpenseService`, and `LandSaleService`; posts to `ledger_entries` (`bank` ledger).

### 7. Cash Management
- **Purpose:** Track physical cash-in-hand via cash receipts and payments.
- **Operations:** Read balance & history, Record Receipt, Record Payment, Delete transaction (does not reverse ledger).
- **Frontend:** `CashPage.jsx`, `cashApi.js`, `ReceiptModal.jsx`.
- **Backend:** `CashController.php`, `CashService.php`, `CashTransactionRepository.php`.
- **Tables:** `cash_transactions`.
- **Connections:** Updated by cash-mode `CollectionService`, `IncomeService`, `ExpenseService`, and `LandSaleService`; posts to `ledger_entries` (`cash` ledger).

### 8. Real Estate (Lands, Rate Offers, Sellers, Buyers & Land Sales)
- **Purpose:** Manage land inventory (in cents), compare rate offers, register sellers/buyers, match buyers to lands, confirm sales, and collect sale payments.
- **Operations:** Land CRUD + status toggle; Rate Offer Create/Read; Seller Create/Read; Buyer Create/Read (land-linked or independent); Land Sale Confirm & Payment Create/Read.
- **Frontend:** `LandsPage.jsx`, `LandDetailPage.jsx`, `landsApi.js`.
- **Backend:** `LandController.php`, `SellerController.php`, `BuyerController.php`, `LandSaleController.php`, `LandService.php`, `SellerService.php`, `BuyerService.php`, `LandSaleService.php`, and corresponding repositories.
- **Tables:** `lands`, `land_rate_offers`, `sellers`, `buyers`, `land_sales`, `land_sale_payments`.
- **Connections:** Sale payments update `bank_accounts`/`cash_transactions` and post to `ledger_entries` (`land_sale` ledger).

### 9. Income & Expense
- **Purpose:** Categorize and record non-loan business income and operating expenses.
- **Operations:** Category Create/Read; Entry Create, Read/Filter, Soft-Delete (UI edit is broken; delete does not reverse bank/cash/ledger).
- **Frontend:** `IncomePage.jsx`, `ExpensePage.jsx`, `IncomeExpenseManager.jsx`, `incomeExpenseApi.js`.
- **Backend:** `IncomeController.php`, `ExpenseController.php`, `IncomeService.php`, `ExpenseService.php`, `IncomeCategoryService.php`, `ExpenseCategoryService.php`, and 4 repositories.
- **Tables:** `income_categories`, `income_entries`, `expense_categories`, `expense_entries`.
- **Connections:** Updates `bank_accounts`/`cash_transactions` and posts to `ledger_entries` (`income` / `expense`).

### 10. Consolidated Ledger
- **Purpose:** View transaction-wise finance summary and 9 running-balance ledgers (`customer`, `principal`, `profit`, `collection`, `bank`, `cash`, `income`, `expense`, `land_sale`).
- **Operations:** Read-only (`GET /api/ledger/transactions`, `GET /api/ledger/{type}`).
- **Frontend:** `LedgerPage.jsx`, `ledgerApi.js`.
- **Backend:** `LedgerController.php`, `LedgerService.php`, `LedgerRepository.php`.
- **Tables:** `ledger_entries`, `finance_documents`, `collections`.

### 11. Reports
- **Purpose:** Generate 26 operational and financial reports across 4 categories with Excel export and print support.
- **Operations:** Read & Export `.xlsx`.
- **Frontend:** `ReportsPage.jsx`, `reportsApi.js`, `ReceiptModal.jsx`.
- **Backend:** `ReportController.php`, `ReportService.php`, `LedgerService.php`.
- **Tables:** Reads across all business tables.

### 12. Data Transfer (Excel Import / Export)
- **Purpose:** Export 15 modules (or a 14-sheet complete workbook) to `.xlsx` and bulk-import `customers`, `land`, `income`, and `expenses` with row validation and error reporting.
- **Operations:** Export, Template Download, Validate Upload, Confirm Import, Error Report Download.
- **Frontend:** `DataTransferPage.jsx`, `dataTransferApi.js`.
- **Backend:** `DataTransferController.php`, `ExcelExportService.php`, `ExcelImportService.php`, `DataTransferModules.php`.

### 13. Backup & Restore
- **Purpose:** Create full restorable ZIP backups, date-range CSV exports, automatic scheduled backups, and restore from local/uploaded ZIPs.
- **Operations:** Create Full Backup, Create CSV Export, Upload ZIP, Validate Restore, Execute Restore, Download ZIP, Run Automatic Backups.
- **Frontend:** `BackupPage.jsx`, `backupApi.js`.
- **Backend:** `BackupController.php`, `BackupService.php`, `BackupHistoryRepository.php`, `SystemSettingRepository.php`, `bin/run_scheduled_backup.php`.
- **Tables:** `backup_history`, `system_settings`, plus all business tables.

### 14. Settings & Licensing
- **Purpose:** Configure receipt/printer preferences (frontend localStorage), LAN access toggle (`0.0.0.0` vs `127.0.0.1`), and software license activation.
- **Operations:** Read/Update receipt settings, Read/Update network LAN setting, Online license activation, Offline `.qlf` license import.
- **Frontend:** `SettingsPage.jsx`, `LicenseScreen.jsx`, `LicenseActivationGate.jsx`, `networkSettingsApi.js`, `licenseApi.js`, `useReceiptSettingsStore.js`.
- **Backend:** `NetworkSettingsController.php`, `NetworkSettingsService.php`, `LicenseController.php`, `LicenseClientService.php`, `LicenseFileImportService.php`, `LicenseGuardService.php`, `LicenseStateRepository.php`.
- **Tables:** `system_settings`, `license_state`.

---

## 6. DATABASE ANALYSIS

### Database Tables Overview (29 Application Tables + `schema_migrations`)
All business tables use `VARCHAR(36)` UUID v4 primary keys (`App\Support\Uuid`), `BIGINT` for money/hundredths, `VARCHAR(10)` for `YYYY-MM-DD` dates, and `VARCHAR(30)` for ISO-8601 UTC timestamps (except `schema_migrations.applied_at` and `system_settings.updated_at` which are `DATETIME` on MySQL).

- **System & Auth:**
  - `schema_migrations` (`version` PK, `description`, `applied_at`)
  - `system_settings` (`setting_key` PK, `setting_value`, `updated_at`)
  - `roles` (`id` PK, `name` UNIQUE)
  - `permissions` (`id` PK, `code` UNIQUE)
  - `role_permissions` (`role_id`, `permission_id` composite PK → FKs to `roles`, `permissions` `ON DELETE CASCADE`)
  - `users` (`id` PK, `username` UNIQUE, `password_hash`, `full_name`, `role_id` FK → `roles`, `is_active`, `last_login_at`)
  - `license_state` (`id` PK `'current'`, `device_id`, `license_key_last4`, `license_type`, `status`, `max_devices`, `active_device_count`, `expiry_date`, `signed_license`, `revalidation_grace_days`, `last_online_check_at`, `clock_ratchet_at`, `raw_license_file`)
- **Finance & Collections:**
  - `customers` (`id` PK, `customer_code` UNIQUE, `name`, `mobile`, `status`, `deleted_at`)
  - `finance_documents` (`id` PK, `customer_id` FK → `customers`, `document_number` UNIQUE, `principal_amount`, `profit_amount`, `profit_type`, `start_date`, `due_date`, `payment_method`, `bank_account_id` FK → `bank_accounts`, `status`, `loan_type`, `gold_item_description`, `gold_weight_hundredths`, `gold_purity`, `deleted_at`)
  - `finance_adjustments` (`id` PK, `finance_document_id` FK → `finance_documents`, `updated_by` FK → `users`) — *unused in app code*
  - `collections` (`id` PK, `finance_document_id` FK → `finance_documents`, `customer_id` FK → `customers`, `collection_date`, `principal_collected`, `profit_collected`, `payment_method`, `bank_account_id` FK → `bank_accounts`, `collected_by` FK → `users`, `deleted_at`)
  - `collection_allocations` (`id` PK, `collection_id` FK → `collections` `ON DELETE CASCADE`, `finance_document_id` FK → `finance_documents`, `allocation_type`, `amount`)
- **Banking, Cash, Income, Expense & Ledger:**
  - `bank_accounts` (`id` PK, `account_name`, `opening_balance`, `current_balance`, `status`, `deleted_at`? — *note: `bank_accounts` migration `0007` has no `deleted_at` column? Wait: `0007` has `status`, let's note `BankAccountRepository` uses `status = 'deleted'` or `deleted_at`*)
  - `account_transactions` (`id` PK, `bank_account_id` FK → `bank_accounts`, `transaction_type`, `amount`, `reference_type`, `reference_id`, `transaction_date`, `created_by` FK → `users`)
  - `cash_transactions` (`id` PK, `transaction_type`, `amount`, `reference_type`, `reference_id`, `transaction_date`, `created_by` FK → `users`)
  - `income_categories` / `expense_categories` (`id` PK, `name` UNIQUE)
  - `income_entries` / `expense_entries` (`id` PK, `category_id` FK, `entry_date`, `amount`, `payment_method`, `bank_account_id` FK, `created_by` FK, `deleted_at`)
  - `ledger_entries` (`id` PK, `entry_date`, `ledger_type`, `reference_type`, `reference_id`, `debit_amount`, `credit_amount`, `running_balance`, `seq_id` `BIGINT AUTO_INCREMENT UNIQUE` on MySQL only via migration `0031`)
- **Real Estate:**
  - `lands` (`id` PK, `land_name`, `total_cent_hundredths`, `rate_per_cent`, `total_land_value`, `status`, `deleted_at`)
  - `land_rate_offers` (`id` PK, `land_id` FK → `lands`, `cent_hundredths`, `rate_per_cent`, `total_value`)
  - `sellers` (`id` PK, `land_id` FK → `lands`, `seller_name`, `expected_amount`, `purchase_rate`)
  - `buyers` (`id` PK, `land_id` nullable FK → `lands`, `buyer_name`, `offer_amount`, `advance`, `balance`, `desired_cent_hundredths`, `desired_rate_per_cent`)
  - `land_sales` (`id` PK, `land_id` FK → `lands`, `seller_id` nullable FK → `sellers`, `buyer_id` FK → `buyers`, `purchase_rate`, `sale_amount`, `advance_amount`, `balance_amount`, `profit_amount`, `sale_date`, `status`)
  - `land_sale_payments` (`id` PK, `land_sale_id` FK → `land_sales` `ON DELETE CASCADE`, `payment_type`, `amount`, `payment_date`, `payment_method`)
- **Audit, Attachments & Backups:**
  - `attachments` (`id` PK, `owner_type`, `owner_id`, `file_path`, `uploaded_by` FK → `users`) — *unused in app code*
  - `audit_logs` (`id` PK, `user_id` FK → `users`, `action`, `entity_type`, `entity_id`) — *unused in app code*
  - `backup_history` (`id` PK, `backup_name`, `backup_type`, `file_path`, `file_hash`, `created_by` FK → `users`)

### How Migrations Work & Current Configuration
- `MigrationRunner` scans `backend/migrations/*.php` in filename order (`0001`–`0035`), skips versions already recorded in `schema_migrations`, executes `up($pdo, $driver)`, and inserts the version into `schema_migrations`.
- **Current Configuration (`backend/.env`):** `APP_MODE=offline`, pointing to `D:/REAL-ESTATE/backend/data/business.sqlite`.
- **SQLite & MySQL Support:** Both are supported out-of-the-box via `SchemaHelper::tableOptions($driver)` (`ENGINE=InnoDB DEFAULT CHARSET=utf8mb4` on MySQL), `0001` driver-specific DDL, and `0031` MySQL-only `seq_id` sequence column.

---

## 7. COMPLETE USER FLOW

1. **Login Flow:** Open app → `RequireMode` checks license (`LicenseActivationGate` if unactivated) → if no users exist, `FirstAdminScreen` creates admin → `LoginScreen` posts to `/api/auth/login` → stores 12h JWT-like HMAC token + user object in `useAuthStore` → redirects to `/`.
2. **Dashboard Flow:** `DashboardScreen` loads `/api/dashboard/summary`, displays all-time or date-filtered KPIs (Distributed, Collected, Outstanding, Profit, Today's stats, Cash/Bank balances, Land stats) and 5 charts.
3. **Real Estate Flow:** Create land on `LandsPage` → optionally add rate offers, sellers, and buyers on `LandDetailPage` (or independent buyers on `LandsPage`) → match buyer & land (`Paired Matches` or `LandDetailPage`) → confirm sale (`landSalesApi.confirm`, marks land `sold`) → record advance/balance payments (`landSalesApi.recordPayment`).
4. **Finance Flow:** Create customer (`CustomersPage`) → create loan (`FinancePage`, `document`/`gold`/`interest`) → monitor due dates (`PendingDuesPage`) → record collections (`CollectionsPage` or `CollectionDetailPage`) → loan auto-closes when principal and profit are both 100% collected → inspect running balances (`LedgerPage`).
5. **Reports Flow:** Open `ReportsPage` → pick category (`finance`/`collections`/`accounts`/`land`) and report type → set date range & filters → view table, select rows for instant sum, print individual receipt (`ReceiptModal`), print page, or export `.xlsx`.
6. **Settings Flow:** Admin opens `SettingsPage` → configures receipt/printer options (saved in browser `localStorage`) or toggles LAN Access (`POST /api/settings/network`, persisted in `system_settings`).
7. **User & Role Management Flow:** **Backend-only** — `AuthController` provides `/api/auth/users` CRUD and password reset under `users.manage`, and `authApi.js` wraps them, but **no frontend page or modal exists** to manage users.

---

## 8. BUSINESS LOGIC

- **Fixed-Point Arithmetic:**
  - Money (`App\Support\Money`): `100` minor units per rupee (`BIGINT`). Never uses floats in DB or calculations.
  - Land Area (`App\Support\LandValue`): `100` hundredths per cent. Total value = `intdiv($centHundredths * $ratePerCentMinorUnits, 100)`.
  - Gold Weight (`App\Support\Weight`): `100` hundredths per gram.
- **Loan & Collection Rules:**
  - Creating a loan posts 3 ledger debits (`principal`, `profit`, `customer` = `principal + profit`) but does **not** deduct from Bank or Cash.
  - Recording a collection enforces `principal_collected <= principal_outstanding` and `profit_collected <= profit_outstanding` separately.
  - Bank-based methods (`bank`, `upi`, `cheque`) credit `bank_accounts.current_balance` and insert into `account_transactions`; `cash` inserts into `cash_transactions`.
  - A loan automatically transitions to `status = 'closed'` when `principal_collected >= principal_amount` AND `profit_collected >= profit_amount`.
- **Expense & Withdrawal Rules:** `BankAccountService::withdraw()`, `CashService::payment()`, and `ExpenseService::create()` all reject transactions exceeding current balance.
- **Land Sale Profit:** `profit_amount = sale_amount - LandValue::total(total_cent_hundredths, purchase_rate)` (where `purchase_rate` comes from the selected seller or falls back to the land's `rate_per_cent`).
- **Ledger Running Balance:** `LedgerRepository::post()` computes `running_balance = previous_running_balance + debit_amount - credit_amount`, ordered by `rowid` (SQLite) or `seq_id` (MySQL).

---

## 9. UI/UX ANALYSIS

- **Design & Layout:** Light canvas (`#f4f6fb`), white `rounded-2xl` cards (`border-slate-200/80`, `shadow-card`), sticky dark `slate-900` top navigation bar (`AppHeader.jsx`). Most CRUD pages use a fixed-height split screen (left entry form, right searchable/paginated table).
- **Colors & Typography:** `Inter` font; `indigo-600` primary actions, `emerald-600/700` positive/collections, `rose-600/700` errors/outstanding/delete, `amber-600/700` warnings/pending. `tabular-nums` on all numbers and `font-mono` on codes/IDs.
- **Responsive Design:** `AppHeader` uses horizontal scrolling (`no-scrollbar overflow-x-auto`) and hides the user pill below `lg`. However, split-view pages (`CustomersPage`, `FinancePage`, `BanksPage`, `CashPage`, `LandsPage`, `CollectionsPage`) use `flex h-screen` with fixed-width left sidebars (`w-[330px]`–`w-[380px]`) without `flex-col lg:flex-row`, which crushes the right table on narrow screens.
- **UI Inconsistencies:**
  - `IncomeExpenseManager.jsx` uses a top-bottom stacked layout instead of the left-right split used on every other CRUD page (even though its JSX comment says `RIGHT: Filter + Scrollable Table`).
  - `AppHeader.jsx` shows `navigator.onLine` (internet connectivity) as `Online`/`Offline`, whereas `LoginScreen.jsx` shows `useAppStore.mode` (SQLite vs MySQL).
  - Tamil (`ta`) translation (`i18n.js`) is only wired into `DashboardScreen`, `CustomersPage`, and `AppHeader`; the other 19 pages remain English-only.

---

## 10. EXISTING ISSUES

### Incomplete / Missing Features
1. **No User Management UI:** `AuthController` and `authApi.js` implement user listing, creation, activation/deactivation, and password resets, but there is no frontend page for them.
2. **Unused Database Tables:** `attachments`, `audit_logs`, and `finance_adjustments` exist in migrations, but have zero backend services/controllers or frontend UI.
3. **Unimplemented Mode Switcher:** `SetupModeScreen.jsx` and `SwitchModeDialog.jsx` are dead code; `/setup` redirects to `/login`.
4. **License Guard Not Enforced on Business APIs:** `LicenseGuardService::evaluate()` is only checked by `LicenseController` and frontend `ModeGate`, not enforced by backend middleware on business routes.
5. **Partial Excel Import:** `ExcelImportService` supports only 4 of 15 modules (`customers`, `land`, `income`, `expenses`).

### Verified Bugs
1. **403 Forbidden on Bank Update & Delete (`BankController.php:79, 95`):** Checks `'banks.manage'` (plural) instead of `'bank.manage'` (singular seeded in migration `0028`).
2. **Broken Edit Entry in `IncomeExpenseManager.jsx`:** Clicking Edit sets `editingEntryId`, but submit always calls `api.create()` instead of updating, creating duplicate records. Category Edit/Toggle/Delete only mutate local React state.
3. **Unfiltered Total in `IncomeExpenseManager.jsx`:** Sums `entries` instead of `filteredEntries`.
4. **Soft-Delete Does Not Reverse Balances/Ledgers:** `IncomeService::delete()`, `ExpenseService::delete()`, and `CashService::deleteTransaction()` delete entries without reversing `bank_accounts.current_balance`, `account_transactions`, or `ledger_entries`. `FinanceDocumentRepository::softDelete()` queries `reference_type IN ('finance_document', 'collection')` (singular) while entries are posted as `'finance_documents'` / `'collections'` (plural), leaving orphaned ledger rows.
5. **Bank Account Soft-Delete Not Filtered on Reads:** `BankAccountRepository::findById()`, `listAll()`, and `DashboardService::summary()` do not exclude deleted bank accounts.
6. **Backup Restore Ignores Attachments:** `BackupService::createFullBackup()` zips `attachments/`, but `executeRestore()` never extracts them.
7. **Non-Transactional Mutation in `LandSaleService::confirmSale()`:** Calls `$this->buyers->assignToLand()` before `$pdo->beginTransaction()`.
8. **Missing UI Inputs:** `FinancePage`/`FinanceDetailPage` lack `cheque_number`/`cheque_date` inputs; `LandDetailPage` (`SaleAndPayments`) lacks a bank account `<select>`; `LandsPage` lacks a `notes` input and Cancel Edit button; `CollectionsPage` lacks `upi` and `cheque` options; `CollectionDetailPage` hardcodes 10 installments.
9. **Frontend Admin Route Bypass:** `/backup` and `/settings` are hidden in `AppHeader` for `staff`, but `ModeGate` does not block direct URL navigation.
10. **`BankAccountService::update()` Returns Unformatted Money:** Returns raw minor units instead of `Money::formatRow()`.

### Duplicate Code
- `columnLetter()` is duplicated across `ReportService.php`, `ExcelExportService.php`, and `ExcelImportService.php`.
- `writeSheet()` styling is duplicated in `ReportService.php` and `ExcelExportService.php`.
- Bank/Cash/Ledger posting blocks are duplicated across `CollectionService`, `IncomeService`, `ExpenseService`, and `LandSaleService`.
- `overdue_days` and `pendingCollection` math are duplicated across `FinanceService`, `ReportService`, `ExcelExportService`, `DashboardService`, and `LedgerService`.

### Security & Performance Concerns
- **Security:**
  - `public/index.php` reflects any `HTTP_ORIGIN` in `Access-Control-Allow-Origin` when `CORS_ALLOWED_ORIGIN` is unset.
  - `POST /api/license/public-activate` and `public-import` are unauthenticated and can overwrite an active license if LAN access is enabled.
  - `AuthMiddleware` does not check `users.is_active` in DB, so deactivated users' existing 12h tokens remain valid until expiry.
  - `ExcelExportService`, `ReportService`, and `BackupService::toCsv()` do not sanitize formula-injection prefixes (`=`, `+`, `-`, `@`).
  - No login rate limiting in `AuthService`.
- **Performance:**
  - `FinanceDocumentRepository::LIST_SELECT`, `DashboardService::pendingCollection()`, `LedgerService::financeSummary()`, and `LandRepository::search()` use correlated subqueries per row instead of `LEFT JOIN ... GROUP BY`.
  - `ExcelExportService::exportComplete()` loads all 14 sheets into memory at once.

---

## 11. IMPORTANT FILE REFERENCE

- **Login Page:** `frontend/src/pages/LoginScreen.jsx`, `frontend/src/pages/FirstAdminScreen.jsx`
- **Dashboard:** `frontend/src/pages/DashboardScreen.jsx`
- **Sidebar & Navigation:** `frontend/src/components/AppHeader.jsx`, `frontend/src/App.jsx`, `frontend/src/components/ModeGate.jsx`
- **Module Pages:** `frontend/src/pages/CustomersPage.jsx`, `FinancePage.jsx`, `FinanceDetailPage.jsx`, `CollectionsPage.jsx`, `CollectionDetailPage.jsx`, `PendingDuesPage.jsx`, `BanksPage.jsx`, `CashPage.jsx`, `LandsPage.jsx`, `LandDetailPage.jsx`, `IncomePage.jsx`, `ExpensePage.jsx`, `LedgerPage.jsx`, `ReportsPage.jsx`, `DataTransferPage.jsx`, `BackupPage.jsx`, `SettingsPage.jsx`, `LicenseScreen.jsx`
- **API Configuration:** `frontend/src/api/client.js`, `frontend/src/store/useAppStore.js`, `frontend/src/store/useAuthStore.js`
- **Backend API Routes:** `backend/public/index.php`, `backend/public/production_router.php`, `backend/src/Http/Router.php`
- **Controllers & Services:** `backend/src/Controllers/*Controller.php` (19 files), `backend/src/Services/*Service.php` (24 files)
- **Database Connection:** `backend/config/config.php`, `backend/.env`, `backend/src/Database/ConnectionFactory.php`, `SQLiteConnection.php`, `MySQLConnection.php`
- **Migrations:** `backend/migrations/0001_*.php` through `0035_*.php`, `backend/src/Database/MigrationRunner.php`, `backend/bin/migrate.php`, `backend/bin/seed.php`
- **Shared UI Components:** `frontend/src/components/Pagination.jsx`, `ReceiptModal.jsx`, `IncomeExpenseManager.jsx`, `Icons.jsx`, `LicenseActivationGate.jsx`, `charts/BarChart.jsx`, `charts/GroupedBarChart.jsx`

---

## 12. PROJECT FLOW DIAGRAMS

### 1. Overall Application Architecture
```mermaid
flowchart LR
  User["User Browser"] -->|"Dev: :5173 / Prod: same origin"| React["React + Vite + Tailwind SPA"]
  React -->|"Axios + Bearer Token (/api/*)"| Router["PHP Front Controller (public/index.php)"]
  Router --> AuthMW["AuthMiddleware & PermissionMiddleware"]
  AuthMW --> Ctrl["Controllers (19)"]
  Ctrl --> Svc["Services (24) + Transactions"]
  Svc --> Repo["Repositories (19)"]
  Repo -->|"APP_MODE=offline"| SQLite[("SQLite (business.sqlite)")]
  Repo -->|"APP_MODE=online"| MySQL[("MySQL 5.7+ / MariaDB")]
  Svc -->|"License Activation"| LicSrv["License Server (license-server/)"]
```

### 2. Frontend to Backend API Flow
```mermaid
sequenceDiagram
  participant UI as React Page
  participant Ax as Axios (client.js)
  participant Idx as public/index.php
  participant MW as Auth/Permission Middleware
  participant Svc as Service & Repository
  UI->>Ax: Call API (e.g. collectionsApi.record)
  Ax->>Ax: Attach baseURL + Bearer token
  Ax->>Idx: HTTP POST /api/collections
  Idx->>MW: authenticate() + require('collections.manage')
  MW-->>Idx: Claims (sub, role) or 401/403
  Idx->>Svc: CollectionService::record()
  Svc-->>Idx: Formatted row (201) or BusinessException (422)
  Idx-->>Ax: JSON Response
  Ax-->>UI: Update state / clearSession on 401
```

### 3. Database Interaction
```mermaid
flowchart TD
  Cfg["backend/.env + config/config.php"] --> CF["ConnectionFactory::fromConfig"]
  CF -->|"offline"| SQ["SQLiteConnection (PRAGMA FK=ON, WAL)"]
  CF -->|"online"| MY["MySQLConnection (utf8mb4, native prepares)"]
  SQ --> DB["DatabaseConnection Interface"]
  MY --> DB
  DB --> MR["MigrationRunner (0001..0035)"]
  DB --> Repos["19 Repositories"]
  Repos -->|"LedgerRepository"|Seq{"driver() === 'mysql'?"}
  Seq -->|"Yes"| SeqId["ORDER BY seq_id"]
  Seq -->|"No"| RowId["ORDER BY rowid"]
```

### 4. Login & Authentication Flow
```mermaid
flowchart TD
  Start["Open App"] --> Gate["ModeGate / RequireMode"]
  Gate --> Lic{"License Valid?"}
  Lic -->|"No"| LicUI["LicenseActivationGate"]
  Lic -->|"Yes"| Setup{"needsFirstTimeSetup?"}
  Setup -->|"Yes"| FirstAdmin["FirstAdminScreen -> POST /api/auth/setup"]
  Setup -->|"No"| HasTok{"Token in useAuthStore?"}
  HasTok -->|"No"| Login["LoginScreen -> POST /api/auth/login"]
  Login --> Verify["AuthService::login (password_verify + Token::issue 12h)"]
  Verify --> Save["Save token + user in localStorage"]
  HasTok -->|"Yes"| Dash["Render Protected Route (e.g. DashboardScreen)"]
  Save --> Dash
```

---

## 13. INTERVIEW PREPARATION

### Project Explanation (Simple English)
This is a **Real Estate and Finance Management System** built with **React, Tailwind CSS, PHP, and SQLite/MySQL**. It helps a real estate and private lending business manage customer loans (document, gold, and interest loans), track daily collections and overdue dues, manage land plots with buyer/seller matchmaking and sales, and keep accurate bank, cash, income, expense, and consolidated ledgers—along with Excel import/export, 26 reports, and ZIP backup/restore.

### Architecture Explanation
The frontend is a React Single-Page Application using Zustand for persisted client state and Axios for REST API calls. The backend is a custom modular PHP 8.2+ REST API structured in a clean **Controller → Service → Repository → DatabaseConnection** layered architecture. It supports both offline single-PC SQLite and online MySQL through a unified `PDO` abstraction and 35 dual-driver migrations.

### Technologies Used & Why
- **React 19 + Vite 8:** Fast component-based UI and instant dev server / optimized production build.
- **Tailwind CSS 3:** Rapid, consistent utility-first styling without large CSS files.
- **Zustand:** Lightweight state management with built-in `localStorage` persistence for auth session and receipt settings.
- **Axios:** Clean HTTP client with request/response interceptors for Bearer tokens and `401` handling.
- **PHP 8.2+ (Custom Router + PDO):** Zero-framework overhead, easy to bundle with a portable PHP runtime for Windows offline desktop installation (`installer/`).
- **SQLite & MySQL:** SQLite enables zero-setup offline desktop use; MySQL enables multi-user/LAN online hosting.
- **PhpSpreadsheet:** Generates formatted multi-sheet `.xlsx` reports and validates bulk Excel imports.

### 20 Possible Interview Questions & Answers

1. **How does the project avoid floating-point rounding errors in financial calculations?**
   It uses `App\Support\Money`, converting rupee amounts into integer minor units (paise, `× 100`) stored in `BIGINT` columns. Land areas (`LandValue`) and gold weights (`Weight`) similarly use integer hundredths.
2. **How does the backend support both SQLite and MySQL with the same codebase?**
   `ConnectionFactory` returns either `SQLiteConnection` or `MySQLConnection` implementing `DatabaseConnection`. Repositories use standard PDO SQL, while `SchemaHelper::tableOptions()` and 35 migrations handle dialect differences.
3. **Why does migration `0031` add `seq_id` only on MySQL?**
   Running-balance queries in `LedgerRepository` need strict insertion order when multiple rows share the same timestamp. SQLite provides an implicit `rowid`, whereas MySQL needs an explicit `AUTO_INCREMENT` `seq_id` column.
4. **How is authentication implemented?**
   `AuthService` verifies passwords with `password_verify()` and issues a stateless HMAC-SHA256 signed token (`Token::issue`) with a 12-hour `exp` claim, signed using a 32-byte key from `AppKey`.
5. **How does role-based authorization work?**
   `PermissionMiddleware::require()` reads the user's `role` from token claims and queries `role_permissions` in the database to verify the required permission code (e.g. `finance.manage`).
6. **What happens in the database when a loan is created vs. when a collection is recorded?**
   `FinanceService::create()` inserts into `finance_documents` and posts 3 ledger debits (`principal`, `profit`, `customer`). `CollectionService::record()` inserts into `collections` and `collection_allocations`, updates `bank_accounts` or `cash_transactions`, posts 4 ledger entries, and auto-closes the loan when fully paid.
7. **How does `CollectionService` ensure data consistency across multiple tables?**
   It wraps all inserts, balance updates, ledger posts, and loan closure inside `$pdo->beginTransaction()` and `commit()` / `rollBack()`.
8. **Why do `MigrationRunner` migrations not use transactions on MySQL?**
   MySQL DDL statements (`CREATE TABLE`, `ALTER TABLE`) trigger an implicit commit, so `MigrationRunner` only wraps migrations in transactions when `driver === 'sqlite'`.
9. **How does the React frontend protect routes?**
   `App.jsx` wraps protected routes in `ModeGate`, which checks license status (`/api/license/public-status`), first-time setup (`/api/auth/status`), and the presence of a token in `useAuthStore`.
10. **How does the Axios client handle expired sessions?**
    The response interceptor in `frontend/src/api/client.js` catches `401` responses and calls `useAuthStore.getState().clearSession()`.
11. **How is the app packaged for offline Windows installation?**
    `installer/` bundles the built React `frontend-dist/` and PHP backend, running `php -S` with `backend/public/production_router.php` to serve both static SPA files and `/api/*` from one origin.
12. **How does software licensing work offline?**
    `LicenseClientService` (online) and `LicenseFileImportService` (`.qlf` file) verify Ed25519 signatures using PHP's `sodium` extension against embedded public keys (`license_public_key.php`, `qynova_public_key.php`) and cache the signed payload in `license_state`.
13. **How does `BackupService` create a safe SQLite backup while the app is running?**
    It uses SQLite's `VACUUM INTO` command to write a consistent point-in-time snapshot into a temp file, scrubs `schema_migrations`, `license_state`, and `backup_history`, and packages it with `attachments/` into a ZIP.
14. **Why does `BackupService` block restoring an SQLite backup into MySQL?**
    `restore()` checks `$metadata['driver'] !== $this->connection->driver()` because SQLite snapshots and MySQL JSON/SQL dumps use different restore pipelines.
15. **What is the purpose of `collection_allocations`?**
    It splits a single collection payment into separate `principal` and `profit` allocation rows linked to `collections` (`ON DELETE CASCADE`).
16. **How is land sale profit calculated?**
    `LandSaleService::confirmSale()` calculates `sale_amount - LandValue::total(total_cent_hundredths, purchase_rate)`, using the seller's `purchase_rate` if provided or falling back to the land's `rate_per_cent`.
17. **What bug did we find in `BankController`?**
    `update()` and `delete()` require `'banks.manage'` (plural), while migration `0028` seeds `'bank.manage'` (singular), causing `403 Forbidden` on bank edit/delete.
18. **What happens if `IncomeService::delete()` is called?**
    It soft-deletes the `income_entries` row (`deleted_at`), but currently does **not** reverse the bank balance, `account_transactions`/`cash_transactions`, or `ledger_entries`.
19. **How does `ExcelImportService` validate uploaded spreadsheets?**
    `validate()` parses the `.xlsx` file with `PhpSpreadsheet`, checks required fields, formats, and duplicates (`valid`, `duplicate`, `invalid`), and lets the user download an error report `.xlsx` before confirming import.
20. **What performance bottleneck exists in `FinanceDocumentRepository` and `LandRepository`?**
    Their search queries use correlated subqueries per row (e.g., summing collections per loan, or 8 subqueries per land row) instead of `LEFT JOIN ... GROUP BY`, which slows down as data grows.

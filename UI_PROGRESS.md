# Koodu UI progress

> Historical log. See [README.md](README.md) for current setup, migration chain and
> verification commands. Counts and deployment notes below describe the state at the time
> of each entry.

### Employee profiles and trip roles

- Drivers are people: the separate Drivers master was removed and existing driver records,
  vehicle assignments, trips and salary payments are migrated to `employees`.
- Trips record **Driver**, optional **Co-driver** and optional **Loader / helper**, validated
  as distinct active people while preserving inactive historical crew on edits.
- Admin → People & employees opens a URL-backed person profile
  (`/admin?section=employees&person=<id>`) with trip history filtered by role, crew shown as
  "With", monthly attendance, and driver-pay summary/payment history.
- Fleet trip forms/details/history and Driver pay now use the unified people roster; trip
  details and attendance report link back to person profiles.
- Coverage: PGlite migration/conversion and role tests, cloud-store trip-role round-trip,
  demo utility tests, and happy-dom profile component tests.

## Current phase
The user explicitly authorized Supabase database/auth integration and supplied their project
URL/public keys. The existing Mumbai project is now named Koodu. Database migrations are
tracked in `supabase/migrations/`; all 18 public tables use RLS and are covered by PGlite
tests. Real HTTP sign-in and business-data
checks pass. Web/Android callbacks, email confirmation and minimum password length are configured.
See `SUPABASE_SETUP.md` and the rewritten README. No service-role key is stored in the app.
This later request supersedes the original frontend-only restriction for this work.
Phase 7 (a general UI audit) is not being added.

### Signup email-limit fix

- Live Auth logs confirmed `over_email_send_rate_limit` (HTTP 429). The default Supabase
  sender has a 2-emails/hour quota, with no custom SMTP configured.
- At the user's explicit request, set `mailer_autoconfirm=true`; the public Auth settings
  endpoint confirms automatic confirmation is enabled. New signups no longer need email delivery.
  Email addresses are temporarily unverified; configure custom SMTP before restoring verification.
- Signup reads public settings and selects a transient implicit SDK client for automatic
  confirmation, then adopts its session into the main secure client. Confirmation/recovery
  use the existing PKCE client. No private Supabase credentials enter client code.
- Email quota and unauthorized-recipient errors now have specific, useful messages.
- Account tests now have 7 cases, plus 4 registration-flow cases covering both modes,
  secure session adoption, provider rejection and failed settings requests.

### Supabase integration — current status

- 18 public tables, farm membership/RLS, private counters, reference and financial constraints.
- Authenticated read-only table grants; three atomic bootstrap/snapshot/mutation RPCs.
- Per-farm locks, revision checks, request receipts and durable device journals protect retries.
- Existing module mutations await confirmed results; errors preserve drafts. Demo fixtures
  remain behind explicit `VITE_DATA_MODE=demo`, with no silent production fallback.
- Real email/password sign-in, confirmation/recovery callbacks, account sign-out and role checks.
- Android Keystore-encrypted session/request storage and account-bound app lock. Bridge logging disabled.
- Database tests: 11 passing checks in real PostgreSQL via PGlite/test-only Auth stubs.
- Cloud store: 9 passing checks, including response loss/reload/idempotence/stale devices.
- Account state: 5 passing checks using controlled Auth responses, not live provider Auth.
- Original business/appearance suite: 49 passing tests. Native derivation/cooldown tests pass.
- Final local verification: 65 components/5 Svelte modules compile for client and server
  without warnings/errors; all 74 JavaScript checks and native security tests pass.
  Web and Android debug builds pass. These checks preceded the project configuration below.
- The local Vite server is available at `http://127.0.0.1:5174/`. Configured routes return
  HTTP 200 and no longer display the unconfigured setup screen.
- Project configuration added from user-supplied credentials: only URL/publishable key in
  ignored `.env.local`; the unused legacy anon/service-role keys are not persisted. A configured
  web build and Android debug APK pass with the same environment. Both web/native asset
  scans confirm the configured URL/public key and zero embedded service-role JWTs.
- Twelve live HTTP checks pass: real password sign-in and separate empty farms; employee
  attendance/reports; sales/collections; purchases/payments; fleet expenses/pay; advances/ledger;
  persisted session/data restoration; anonymous/direct-write/cross-farm denial; server-side
  overpayment rejection; simultaneous revision conflict and idempotent replay; staff/viewer
  permissions; token refresh/local sign-out. The isolated QA accounts/farms were removed.
- Recovery-token verification, password changes and allowlisted web/native redirect destinations
  pass using admin-generated links without email delivery. Actual email PKCE delivery and
  physical-device/native callback interaction remain unverified; default Supabase mail is retained.
- Security advisors flag only the three intentionally authenticated SECURITY DEFINER API functions.
  The platform event trigger's API execution grants were revoked in the second migration.
  Performance advice is limited to unused indexes on the new database; FK indexes are retained.
- Deployment versions: `20261127124654_koodu.sql` and
  `20261127124655_restrict_platform_trigger.sql`. Tests now load all migration files.
- Private management token stays in ignored `.env.local` without a `VITE_` prefix. A configured
  production build confirms that token is absent from browser assets. No admin password is seeded.
- Real Android emulator sign-in reached the first-login protection prompt; native app-passcode
  setup succeeded and opened attendance using the live, initially empty farm. Android resolves
  the configured custom callback URI to MainActivity. The cold-start restore run was interrupted
  for the user's requested cleanup, so it is not marked passed.
- The temporary mobile QA user and its farm were deleted on request. The emulator's app data
  was cleared and its process stopped. A live query confirms zero remaining QA users and zero
  employee test records. No permanent administrator login was created.
- Empty attendance now explains how to add employees to a fresh workspace and links owners/admins
  to the existing Employees section, instead of suggesting filters when there are no employees.
- Compatible dependency updates applied. Audit retains 3 findings (one high/two low) in
  SvelteKit 2 dependencies; npm proposes breaking SvelteKit 3 updates. No clean-audit claim.

Earlier sections below describe the original UI/demo work and are historical where they
refer to in-memory-only data or sample authentication. Supabase integration is the current scope.

## Source of truth and scope
Read the complete `prompt.md` and all 3 pages of `pigfarm_srs.pdf`.
The starting folder contained no application or dependencies.
Frontend UI only; JavaScript, Svelte 5, SvelteKit, plain CSS and a shared line icon set.
Work stays within the current project. No unrelated user folders or documents are needed.

## Phases and approvals
| Phase | Scope / SRS reference | Status |
| --- | --- | --- |
| 0 | Responsive shell, tokens, shared controls and state previews | Implemented; explicitly approved by user |
| 1 | Mock single-admin login; task/payment/vehicle/driver/expense masters (2.1) | Implemented; explicitly approved by user |
| 2 | Check-in with primary task, notes and history (2.2) | Implemented; explicitly approved by user |
| 3 | Weight-based sales, payments and dues (2.3) | Implemented; explicitly approved by user |
| 4 | Trips, destinations, expenses and salary owed (2.4) | Implemented; explicitly approved by user |
| 5 | Purchases, rent, vendor payments and payables (2.5) | Implemented; explicitly approved by user |
| 6 | Unified daily receipts, spending and distinct advances (2.6) | Implemented; awaiting approval |
| 7 | Final consistency, accessibility and responsive audit | Not started |

Completed implementations: Phases 0–6. Approved phases: Phases 0–5.
The user approved Phase 0 with “i liked the ui and continue to the next module”.
The user subsequently approved Phase 1 and authorized Phase 2 with “move to next module”.
The happy/sad pig face requests were steering for Phase 2. The user then explicitly approved
Phase 2 and authorized Phase 3 with “lets move to next module”. The next “move to next module”
approved Phase 3 and authorized Phase 4. The next request approved Phase 4 and authorized
Phase 5. The latest “do next phase” approved Phase 5 and authorized Phase 6.
Phase 7 has not been authorized.

## Implemented Admin UI
- `/login`: username/password, show password, required-field and credential feedback,
  client-only mock login. The subsequent UI cleanup removed exposed credentials/autofill,
  demo session controls and preview wording; the existing validation and sign-in form remain.
- `/admin`: task types, payment modes and expense categories; add, edit, search,
  active/inactive filters, confirmation before deactivation and success/error feedback.
- Vehicle master with editable driver assignment and a simple driver reference list.
- Shared context-owned mock records with stable IDs, duplicate-name/registration checks,
  and session-memory updates. Refresh resets the demo.
- User-requested Employees section at `/admin?section=employees`: add staff by name, search
  by name/code and edit names. A unique stable EMP code is assigned automatically; new staff
  appear immediately in daily attendance and check-in choices. Name edits retain attendance links.
  This is a staff reference list, without employee login, payroll or additional HR workflows.
- Driver deactivation requires reassignment of active vehicles as a demo consistency guard.
- The fleet page reuses these master records. Purchases and daily reporting are separate phases.
- `?section=fleet` and other valid section values now open the relevant Admin tab on client mount.

## Implemented Employee Attendance UI (SRS 2.2)
- `/attendance`: Daily attendance and History views, using the existing shell and controls.
- Native date selection and a Today action; checked-in / remaining employee totals.
- Fictional six-employee roster with name/code search and attendance-status filters.
- Quick row check-in prefills the employee; the global check-in action offers employee selection.
- A required primary task dropdown uses shared Admin task IDs and active task types.
- Optional accomplishment notes up to 500 characters; editable after check-in.
- Record details show employee, date, primary task, status and full notes.
- Editing preserves employee/date identity; removal uses confirmation and restores check-in eligibility.
- Duplicate employee/date entries, invalid dates, missing employee/task and overlong notes are rejected.
- Historical notes can retain an existing inactive task reference; new entries require an active task.
- History combines inclusive date ranges, task filtering and employee/code/task/activity search.
- History also has a whole-month Calendar view with Monday-first weeks, month picker, previous/next
  month and Today. Each day shows its unfiltered employee-present count; selecting a date displays
  that day's employees, primary tasks and notes below, with existing View/Edit actions.
- The calendar marks today and selection, supports arrow/Home/End/PageUp/PageDown keyboard
  navigation, handles leap years and month boundaries, and labels empty dates as no check-ins recorded.
  Search/task filters apply to the selected day's list; counts stay unfiltered and Reset keeps the date.
- User-requested Employee report view: choose an employee by name/code and review attendance,
  primary tasks and full work-accomplishment notes, with the existing View/Edit record actions.
- Periods: Past week (today plus the previous six days), Current month (first through last day),
  and Custom date range with inclusive endpoints and required/reversed/invalid-date feedback.
- Summary covers the selected employee and period: distinct days present, days with work notes
  and distinct task types. Name/code and explicit start/end dates accompany the report.
- Print report invokes the browser print dialog for the displayed employee and date range.
  Print styling includes Koodu branding, summary and full notes, hides shell/navigation,
  filters and action buttons, uses a table even on mobile, and repeats table headers across pages.
  Styles are scoped to the mounted report; print preview and physical/PDF output are unverified here.
- The tab and heading are now “Employee report”. Custom print design adds a Koodu letterhead,
  forest-green/muted-pink accent rule, bordered employee/period panel, generated-on date, three
  summary boxes, a labelled work-log section, shaded table headings/alternate rows and a compact footer.
  At the user's request, manual signature lines were replaced with a computer-generated report note:
  “Generated electronically by Admin. No handwritten signature required.” This is attribution,
  not a cryptographic digital signature. The generated date refreshes before button or keyboard printing.
  A named print page uses zero outer margins to suppress native browser title/URL/page indicators;
  report content has 12mm inner padding. These extra document elements remain hidden on screen.
  Latest rename/design checks: all 63 components compile without warnings, static build succeeds,
  and attendance serves HTTP 200 with the renamed tab. Print preview remains unverified.
- Invalid ranges, no-match states, initial loading, inline form errors and success/error toasts.
- Date-relative fixtures seed on the browser's local date once per preview session. No SSR date mismatch.
- Tables become cards at phone widths; forms use existing native-dialog bottom sheets.
- The initial fixed roster has been extended with the user-requested Admin employee list.
  No payroll, overtime, leave or check-out policy was added.
- Active/Checked in status uses a small happy pig; Inactive/Not checked in uses a sad pig.
  The requested cute treatment has rounded ears, soft pink cheeks and visible text labels.
  These shared indicators also replace dots on Admin record status badges; record behavior is unchanged.

## Implemented Sales UI (SRS 2.3)
- `/sales`: weight-based pig sales, existing/new customer selection, optional contact details,
  editable sale records and sale notes. No animal inventory or tax policy was introduced.
- Total weight in kg and price per kg calculate the sale total. This is frontend demo arithmetic
  using two-decimal inputs and integer paise, not a final production financial policy.
- New sales support zero, partial or full initial payment. A positive payment requires an
  active payment mode from Admin; initial collections use the sale date.
- New sale → Payment at sale now includes “Use full balance”, matching Record collection's
  action. It fills the sale total into the initial payment, clearing an old amount error;
  invalid/zero totals disable it. Payment mode remains required for a positive receipt.
- Later collections have their own date, amount, payment mode and optional note.
  Separate `salePayments` records preserve collection dates for future daily reporting.
- Derived Paid / Partially paid / Pending badges, received amounts and outstanding balances.
- Sales list/cards and sale details now use cute pig payment icons: happy for Paid, straight-mouth
  neutral for Partially paid, sad for Pending. Labels and status colours remain visible. The shared
  payment badge opts into pig icons in Sales and, at the user's subsequent request, Purchases.
- Sale details include customer information, weight, rate, total, dues and collection history.
- Incorrect demo collections can be removed after confirmation; totals and status recompute.
  No actual payment, refund or gateway interaction occurs.
- Overpayments, zero/negative or over-precision collections, invalid dates and inactive modes
  are rejected. Collection dates cannot precede the sale in this demonstration.
- Sale edits preserve collection IDs and amounts. Totals cannot fall below recorded receipts,
  and a sale date cannot move after one of its existing collections.
- New customer creation and initial collection are committed only after entry validation.
- History supports inclusive sale-date ranges, customer/code/contact/note search and payment
  status filters, including an Outstanding only view.
- Summary figures reconcile for the displayed sales: total = received + outstanding;
  Pending settlements counts all sales with a remaining balance. Received includes all
  collections against those displayed sales, not only receipts within their sale-date range.
- No-match, invalid-range, initial loading, inline validation, live calculations and toast states.
- Shared Input now permits undefined bindings for empty numeric fields. Existing text fields
  retain their behavior. Svelte MCP autofixer checked this specific runtime fix: no issues.
- Sales opts into responsive record cards below 1000px; the shared table's default remains
  the original 600px card breakpoint for previously approved modules.

## Implemented Fleet UI (SRS 2.4)
- `/fleet`: Trip history, vehicle register and Driver pay views; shared Admin vehicles/drivers.
- Log/edit dated trips with destination, driver and notes. A vehicle's active assigned driver
  prefills new trips; saved trip driver IDs are retained after master assignments change.
- Fuel, driver food, tolls and other expenses have separate stable IDs, category IDs and dates.
  Editing a trip updates its expense dates/amounts; clearing an amount removes that expense.
- Agreed driver pay is entered manually per trip. Blank stays unknown, separate from explicit zero.
  Known payable sums agreed trip pay less recorded salary payments. Unset pay remains flagged.
- Salary payments have their own date, active payment mode and amount. No rate, per-day,
  per-km, overtime or final salary policy was invented.
- Trip edits/reassignment/removal cannot leave salary payments above known agreed pay.
  Valid trip removal confirms and removes linked expenses; salary payments stay separate.
- Historical inactive assignments remain editable; new assignments require active vehicles/drivers.
- Vehicle/driver/date/text filtering, record details, removal confirmations, empty/error/loading/toast states.
- Overview includes all trips; trip list filters apply only to that list. Trip expenses exclude salary payments.
- Mobile cards, native date controls and existing bottom-sheet forms. Admin deep links open the relevant tab.
- Phase 4 check/build passed; the current 27-test regression suite includes six fleet scenarios.

## Implemented Purchase UI (SRS 2.5)
- `/purchases`: Purchase history and Vendor payables, with shared payment modes and expense categories.
- Simple feed and supplies entries, operational expenses, existing/new vendor/payee details,
  amounts, optional bill/period references and notes. No stock or warehouse functionality.
- Operational expenses use an expense category and may be marked recurring. Each entry is one
  occurrence; no future charge or automatic payment is generated.
- “Log another occurrence” opens a fresh dated draft with prior details, without copying payments.
  The user reviews date/reference and must save it explicitly.
- Initial zero/partial/full payments; later dated vendor payments update paid amounts, dues and status.
- Purchase details show supplier/contact, type, category, recurring flag, notes and payment history.
- Purchase list/cards and details now use the same happy/straight-mouth/sad pig status icons as
  Sales for Paid / Partially paid / Pending, preserving visible labels and colours.
- Vendor balances aggregate all purchase/expense entries; View unpaid opens the correct filtered history.
- Text/status search plus optional date/vendor/type filters. More filters collapse to keep the main UI simple.
- Amount/required-field/category/mode/date/overpayment validation; edits cannot undercut recorded payments.
  Historical inactive categories can be retained on existing entries; new operating entries require active tags.
- Vendor creation is atomic with entry validation. Incorrect demo payments can be removed after confirmation.
- Summary reconciles total recorded = paid + outstanding. Operating expenses are a subset of the total.
  Only dated `vendorPayments` represent actual mock outflows for later reporting; unpaid bills do not.
- Record cards, native dates, mobile bottom sheets and loading/empty/error/success states reuse existing UI.
- Phase 5 does not implement daily reporting, automated recurrence, inventory, forecasting or payment gateways.

## Implemented Daily Expense Report (SRS 2.6)
- `/expenses`: Daily report and all-date Cash advances views; linked from desktop/mobile navigation.
- Date picker, previous/next day and Today actions. The daily summary covers the selected whole day;
  search and optional type/source/category/payment-mode filters affect the transaction list and its subtotals.
- Shared records are normalized by source and stable transaction ID: dated sales receipts in;
  dated vendor payments, trip expenses and actual driver salary payments out. No disconnected totals.
- Summary shows money in, money out, net cash flow and separate advance movements. An expandable
  explanation reconciles recorded expenses, advance funding, direct payments and today's advances.
- Customer dues and vendor payables are shown separately as of the selected date, excluding later
  receipts/payments. Unpaid invoices and agreed-but-unpaid salaries never count as cash movement.
- Add/edit/remove dated cash advances given or received, with person/business, purpose, amount,
  shared payment mode and optional note. Incoming advances remain distinct from sales receipts.
- Match outgoing advances to existing expense/payment records; partial funding is supported.
  The advance counts as outflow on its date; the expense adds only its unfunded remainder on its date.
  Matching never creates or modifies source expenses/payments, including across different dates.
- Match validation prevents over-allocation, duplicate pairs, income matching, incoming-advance
  matching and expenses dated before the advance. Edits protect existing matches and active modes.
- Changed/deleted source expenses trigger review warnings. Applied funding is capped at current
  available amounts, avoiding negative cash outflow; match details show requested and applied values.
- Removal confirmation cascades advance matches only; original source records remain intact.
- Transaction details show category, mode, recorded amount, advance funding and source module links.
  Fleet expense modes remain explicitly “Not recorded” because the approved Fleet forms did not capture them.
- One sample outgoing advance uses an actual trip fuel expense, initialized once per session.
  Report initialization preserves earlier module edits. Example day: ₹47,000 in, ₹21,200 out,
  ₹25,800 net; a ₹1,000 advance against ₹1,100 fuel is counted once.
- Reuses the simplified controls, responsive cards below 1000px, bottom-sheet forms and existing
  Koodu branding. Filters and optional cash breakdown collapse to keep everyday use simple.
- No new dependencies, backend, real payment, persistence, or Phase 7 audit were introduced.

## User-requested cleanup of demo presentation
- Root `/` now redirects to `/attendance` through a prerenderable SvelteKit page load.
- Removed the UI foundation navigation entry and four component/demo specimen files.
  All mock fixture files remain, including the now-unused foundation specimen data file.
- Removed Demo workspace/header badges, development/phase messaging, redundant footer page
  labels, reset-on-refresh banners, demo session buttons and login credential/autofill controls.
- Login uses standard Sign in labels. Module metadata, loading text, forms, confirmations,
  success messages and printed report footer use normal business-facing language.
- Kept business modules, branding, responsive navigation, shared controls, all mock records,
  financial validation, destructive confirmations, date filters and print/report functionality.
- Mock record descriptions/notes were preserved. Only reference-section help text in the
  Admin fixture/config file changed; actual mock master records are unchanged.
- This cleanup does not implement backend services, actual authentication or data persistence.
  It is authorized UI revision work; no additional business module or Phase 7 audit was started.

## User-requested appearance settings
- Added `/settings` and a separate Settings navigation entry on desktop, collapsed sidebar and mobile.
- Dark mode switch applies immediately across the app, including login, native form controls,
  calendars, tables, loading/empty/error states, badges, dialogs, toasts and business modules.
- Replaced fixed light screen colours with shared semantic tokens. Dark mode keeps the forest
  green and muted pink identity, with readable text and status colours on dark surfaces.
- “Oink mode” is the user-selected name for the pig-icon preference. It switches
  Admin/attendance/sales/purchase status badges between existing expressive pig faces and simple
  dots. Labels and colours remain; the logo is unaffected. Oink mode defaults to on.
- Both switches use native button keyboard behavior with role=switch, aria-checked, descriptions,
  focus rings, 44px targets and reduced-motion support.
- Appearance-only localStorage keys `koodu-theme` and `koodu-pig-icons` remember preferences.
  Business mock data remains memory-only. Storage failures allow session changes with accurate feedback.
- The small `static/appearance-init.js` bootstrap restores theme/icon attributes before rendering.
  Root-scoped `Appearance` state keeps settings/navigation transitions consistent without shared SSR state.
- Dark tokens are inside a screen media query; print reports retain their existing light design.
- Manual theme changes now use a 240ms colour fade for surfaces, text, borders, shadows and icons.
  The temporary transition attribute is removed after 300ms, restarted safely on repeated toggles,
  and cleared on Settings teardown. Initial preference restoration is immediate; reduced-motion
  users get an instant switch. Layout dimensions are not animated; print styles are unaffected.
- No dependencies, business rules, authentication, backend or additional business modules were added.

## User-requested Capacitor Android conversion
- Added Capacitor 8.5.2 core, CLI and Android, plus the App 8.1.1 plugin. The native
  project is in `android/`, with app ID `com.koodu.farm` and launcher label **കൂട്**.
- `npm run android:sync` builds a separate SvelteKit SPA in `build-native/` and syncs
  it into Android. The regular prerendered website still builds into `build/`.
  No development server URL is configured in Capacitor.
- Added project-local SDK/JDK discovery and Gradle caches; `npm run android:apk`
  builds a debug APK and copies it to `artifacts/koodu-debug.apk`. Android Studio
  opens through `npm run android:open`. See `ANDROID_SETUP.md`.
- Kept the current logo unchanged in the web bundle and copied it unchanged into
  padded native launcher/splash XML resources. No business modules or data rules changed.
- Native Android Back handles open dialogs, navigation history and minimising at
  the root. System bar style follows appearance preferences; safe-area spacing
  supports edge-to-edge Android layouts.
- Employee report printing uses a local Java `KooduPrint` Capacitor plugin backed
  by Android's print service. Browser printing retains `window.print()`.
- Restricted Android CLI bootstrap and the system's Java 26 required using the
  installed SDK tools and JDK 21 directly. Gradle 8.14.3 then hit a Windows cache
  move error; wrapper 9.1.0 built the APK successfully with AGP 8.13.0.
- Verification: 61 Svelte components and 2 Svelte modules compile cleanly; all 49
  existing tests pass; website and native web builds pass; Capacitor Doctor passes.
  APK inspection confirms API 24 minimum/API 36 target, the Malayalam label and
  all 62 native web files matching their built sources byte for byte. Both native
  and web logo bytes match the supplied `static/logo.png`.
- An isolated API 36.1 emulator was created inside the ignored project cache, using
  the already installed SDK system image. The APK installed and loaded attendance
  with its records and expressive status icons. Employee report selection opened
  Android's A4 print preview with the existing design, logo, full notes and generated date.
- Initial visual testing found a native action bar covering mobile navigation;
  the launch theme now uses AndroidX SplashScreen initialization and a no-action-bar theme.
- The updated APK shows the mobile logo/header correctly. Navigation into Settings
  and Android Back to attendance were tested. Native inset backgrounds previously
  stayed light in dark mode; `KooduAppearance` now follows the CSS surface color
  alongside the system bar icon style.
- The latest APK restores dark mode after a cold start with emulator networking
  disabled; system bar backgrounds and icons match correctly. The existing remote
  Malayalam font stylesheet now loads without blocking first paint; offline/system
  font fallbacks remain, and the original English typography is unchanged.
- Android Back also dismissed the navigation drawer and minimised the app at
  the root screen in the emulator. Physical printer output and other Android
  versions/devices have not been tested.
- Final `npm run android:apk`: successful; final APK signature verification passes.
  Installed the delivered APK again with emulator Wi-Fi/mobile networking disabled:
  attendance renders, saved dark mode restores, and switching back to light mode
  updates both native system bars and the app correctly. The final web build also passes.
- Restarted the existing Vite preview after native/web builds and verified attendance
  and Settings return HTTP 200 at `http://127.0.0.1:5174/`. Native output/cache folders
  are excluded from its file watcher. The isolated emulator was stopped after testing.
- Business records/login remain frontend-only; appearance preferences remain local.
  Physical-device checks and release signing/store publication are still separate work.

## User-requested footer cleanup
- Removed the bottom Koodu/“Farm management, simplified.” footer from the shared
  workspace and the login page, including its unused styles and print selector.
- Kept bottom safe-area spacing on page content after removing the footer.
- Moved the breadcrumb chevron inside the desktop-only label so the mobile logo
  and Malayalam wordmark have no trailing arrow suggesting another action.
- Header/sidebar branding and the employee report's separate print design remain.
- Svelte compiler verification passes with zero errors or warnings; native assets
  are rebuilt and synced for Android.
- Website and Android APK builds pass. All eight live pages return successfully
  without the removed footer; the updated APK contains the current native web assets.

## User-requested Android app lock
- Added a native app lock only to the Capacitor Android build. First mobile use
  opens the existing sample sign-in; successful sign-in offers optional six-digit
  passcode setup. The first-sign-in marker is stored natively for this device.
- Settings → App lock contains passcode on/off, setup/change and biometric unlock.
  Settings actions require the current passcode once enabled. Disabling the passcode
  also disables biometrics. Cancelling leaves settings unchanged.
- Native masked number fields keep PIN entry outside the JavaScript bridge,
  browser storage and logs. Random salt + PBKDF2 + Android Keystore HMAC protect the
  verifier; computations run on a worker thread. Android 24/25 have a compatible KDF fallback.
- The native gate hides the WebView on background/cold launch. Android Back cannot
  dismiss it. Protected screens/dialogs block screenshots and recents previews.
  Printing requires an unlocked foreground app. Relevant preferences are excluded
  from cloud/device-transfer backups because Keystore keys stay on the device.
- Five failures trigger a 30-second cooldown, increasing to a five-minute maximum.
  Failure counts/deadlines survive process restarts and use the monotonic clock
  plus boot count. Lock/setup dialogs keep their retry feedback current.
- AndroidX Biometric 1.1.0 uses an authentication-bound AES-GCM Keystore key with
  a system BiometricPrompt CryptoObject. Enabling requires the current app passcode
  and a successful biometric operation. Cancellation/failed scans never unlock.
  Missing hardware/enrollment and temporary unavailability have passcode fallback;
  changed enrollment requires biometric setup again.
- Fixed native unlock keyboard insets found during emulator testing. Controls
  remain reachable while the number keypad is open. Website controls/login behavior
  remain unchanged; the mobile security panel is absent from web output.
- `npm run check`: 62 components / 3 Svelte modules compile cleanly. Existing 49
  business/appearance tests pass. Four native unit tests cover PIN format, KDF
  salt/password changes, input wiping, Android 24 fallback and retry escalation.
- Android and website builds pass. Emulator testing has verified first sign-in,
  setup/mismatch handling, background locking, wrong PIN rejection, cooldown and
  process restart persistence, native biometric enrollment/enablement, failed scans,
  cancellation to the passcode gate, and successful passcode fallback. A protected
  screenshot was black, as expected. Full verification continues below when complete.
- This adds a local device lock. Sample account authentication and memory-only
  business data remain unchanged. Recovery and release limitations are in `ANDROID_SETUP.md`.

## Branding and design decisions
- Primary name: **കൂട്**. English technical name: **Koodu**.
- The full logo lockup now uses a compact lowercase **koodu.** English line beneath the
  Malayalam wordmark, replacing “FARM MANAGEMENT” at the user's request. Its refined layout
  pairs a 26px Malayalam wordmark with a short alignment rule, a spaced forest-green English
  name and a muted pink full stop, with balanced spacing from the pig mark. Small/compact
  variants retain their existing layout; the supplied pig logo asset is unchanged.
  Compiler checks pass; the current Computer Use helper reports a missing native pipe, so
  this refinement has not been visually inspected in the live browser.
- Use the current user-supplied `static/logo.png` unchanged as the logo source.
  The same PNG is used for browser and touch icons. The user replaced this file with
  a transparent image; do not overwrite it from the older root `logo.png`.
- Rechecked the current logo: 1024×1024, SHA-256 prefix `1d2ff056`. The earlier wide-image
  crop was inappropriate for this replacement. Remove all crop/zoom/translation rules.
  Display the entire PNG with `object-fit: contain` in a 56px desktop/login box and
  40px mobile/collapsed-sidebar box. Its transparent padding gives approximately 42px
  and 30px of visible artwork respectively. Asset URLs use the new hash for fresh loading.
- Shared Brand component pairs the pig face with a 600-weight Noto Sans Malayalam
  wordmark; no Malayalam letter spacing. `lang="ml"` marks the name.
- Noto Sans Malayalam is requested through Google Fonts, with Malayalam-capable system
  fallbacks. English UI typography stays Segoe UI / system sans-serif.
- Brand placements: desktop sidebar, collapsed sidebar mark, mobile header and drawer,
  login header, page titles and application metadata.
- Optional tagline: “Farm management, simplified.” No application-wide translation.
- Retain forest green, muted pink, warm neutral surfaces and restrained borders.
- Shadcn-inspired treatment uses existing CSS components, not an installed shadcn/Tailwind stack.
  Semantic tokens, outline/secondary/ghost buttons, inset segmented controls and subtle shadows.
- Per the latest simplification request, remove decorative summaries, repeated callouts and
  marketing copy. Admin presents heading, controls and records; login is a focused single form.
- Preserve all existing form behavior, mock records and demo credentials during rebranding.
- Native dialogs provide focus containment, Escape dismissal and focus return; mobile bottom sheets.
- Minimum 44px action targets, mobile record cards, safe-area spacing and reduced-motion CSS.
- No backend, real authentication, external business integrations or persistence.
- Future reporting must distinguish actual receipts from outstanding dues, and avoid counting
  advances twice. No salary formula is defined by the SRS.

## Shared components and files
`Button`, `Input`, `Select`, `Checkbox`, `Switch`, `Badge`, `SegmentedControl`, `Modal`,
`EmptyState`, `Loading`, `Toast`, `ResponsiveTable`, `Icon`, `Brand`, `Navigation`,
`AppShell`, `Textarea`, `PigFace`, `StatusBadge`;
`MasterDataPanel`, `FleetPanel`, `EmployeePanel`, `DailyRoster`, `AttendanceHistory`, `AttendanceCalendar`, `AttendanceEditor`,
`AttendanceDetails`, `EmployeeWorkReport`; employee-report date/filter helpers in
`src/lib/utils/attendance-report.js` and print styles in `src/lib/styles/employee-report.css`.
Sales components: `SalesList`, `SaleEditor`, `SaleDetails`, `CollectionEditor`, `PaymentStatus`.
Sales fixtures: `src/lib/mock/sales.js`; calculations and validation: `src/lib/utils/sales.js`.
Fleet components: `TripHistory`, `VehicleRegister`, `DriverPayPanel`, `TripEditor`, `TripDetails`,
`SalaryPaymentEditor`, `DriverPayDetails`; fixtures/utilities in `src/lib/mock/fleet.js` and `src/lib/utils/fleet.js`.
Purchase components: `PurchaseList`, `PurchaseEditor`, `PurchaseDetails`, `VendorPaymentEditor`,
`VendorPayables`; fixtures/utilities in `src/lib/mock/purchases.js` and `src/lib/utils/purchases.js`.
Report components: `TransactionList`, `TransactionDetails`, `AdvanceList`, `AdvanceEditor`,
`AdvanceDetails`, `AdvanceMatchEditor`; fixtures/utilities in `src/lib/mock/report.js` and
`src/lib/utils/report.js`, styles in `src/lib/styles/report.css`.
Fixtures: `src/lib/mock`. Context/state: `src/lib/stores`.
Appearance: `src/lib/stores/appearance.svelte.js`, `src/lib/utils/appearance.js`,
`static/appearance-init.js`, and the `/settings` route.
CSS tokens: `src/lib/styles/global.css`. Admin styles: `src/lib/styles/admin.css`.
Configurable INR, kg and DD/MM/YYYY display helpers: `src/lib/utils/format.js`.

## Verification performed
- Latest `npm run check`: 61 components and 2 Svelte modules compile for client/server,
  with zero component errors or warnings.
- Latest `npm run build`: success; static output in `build/`.
- `npm run test:demo`: 49 passing tests. Coverage includes independent context state, master edits,
  active counts, driver IDs, formatting, single-seed attendance, required active tasks, duplicate
  protection, identity-preserving edits, historical inactive tasks, notes length, removal/recheck-in,
  combined history filtering, date boundaries and master task renaming. Sales coverage adds
  fixture reconciliation, exact paise calculations, pending/partial/full payment transitions,
  atomic invalid entries, customer creation, overpayment/date/mode guards, safe sale edits,
  collection removal and filtered financial summaries.
- Three calendar cases cover whole-month alignment, leap years, safe month navigation and
  counts/selected-date records after check-in and removal. Two employee cases cover unique codes,
  same-name staff, validation, isolation, linked check-in and history after renaming.
- Three employee-report cases cover week/year/month/leap boundaries, inclusive custom ranges,
  invalid ranges, stable employee IDs despite duplicate names, full multiline notes, and updated
  summaries after note edits, employee/task renames and check-in removal.
- Four appearance cases exercise the actual compiled preference class and early bootstrap:
  independent preference persistence/restoration, unknown values, blocked storage and text contrast.
  Main text, muted text, navigation labels, actions and status labels meet 4.5:1 in both palettes.
  This token check is not a full rendered accessibility or viewport audit.
- `/settings` serves HTTP 200 with both labelled role=switch controls. All existing route checks
  and `/appearance-init.js` return 200; static output includes Settings and the bootstrap file.
- Latest attendance HTTP check: 200 with the correct title. Production CSS retains the report's
  print rules and repeated-header styling; this static check does not verify rendered print output.
- Fleet tests cover fixture totals, unset-vs-zero pay, atomic trip validation, stable expense IDs/dates,
  historical assignments, salary guards, removal cascades, payment modes and combined filters.
- Purchase tests cover fixture/vendor reconciliation, partial/pending payments, single recurring occurrences,
  vendor creation, atomic invalid entries, active/historical categories, payment/date/amount guards,
  safe edits, history filters, payment removal and unpaid-bill separation from spending.
- Ten report cases in `tests/report-cases.mjs` exercise the actual compiled state: ledger reconciliation,
  initialization preserving edits, payment-date/as-of cutoffs, advance direction and amount validation,
  funding limits, cross-day matching, stale/missing expense review, safe removal and combined filters.
  Duplicate source IDs count once; identical IDs in different modules remain separate transactions.
- Svelte MCP analysis was run on the initial 20 components: no issues; optional suggestions
  about native-dialog DOM references/effects were reviewed. The user subsequently requested
  autofixer use only when needed; clean compiler results did not require additional calls.
- Local HTTP checks on `/`, `/admin`, `/login`, `/attendance`, `/sales`, `/fleet`, `/purchases` and `/expenses`: all return 200.
  Following the cleanup, `/` redirects to Attendance. All eight URL checks serve successfully
  and contain no foundation link, demo badge, demo-login shortcut or frontend/prototype banner.
  Attendance serves the correct title, active navigation and initial loading state; its daily
  fixtures initialize on client mount. HTTP checks do not verify browser hydration or interactions.
  Sales likewise serves its expected title, navigation and initial loading state before client seeding.
  Fleet and purchases likewise serve their expected page titles, active navigation and initial loading states.
  Expenses serves the correct title, active navigation, logo URL and initial loading state before client seeding.
- Cute pig expressions were visually inspected from a rendered SVG preview of the actual
  compiled `PigFace` component. This is an icon check, not a viewport or browser UI test.
- Served `/logo.png`: 200; byte-for-byte match with the supplied file.
- Source audit: no TypeScript files, authored API routes or future module routes.

## Limitations and known issues
- Chrome and Edge headless launch failed due to Windows IPC permissions. Browser console,
  viewport layout, full form interactions, keyboard focus and screen-reader output are not
  verified in a rendered browser here. CSS is authored for 360/390/430/768/1024/1440px;
  do not describe those viewport tests as passed.
- Google Fonts requires network access for Noto Sans Malayalam; system fallbacks are supplied.
  Cross-device font rendering still needs visual review.
- The cached Svelte Vite plugin reports experimental Vite 8 support and deprecation warnings.
  The pinned stack builds successfully and avoids blocked esbuild helper processes. No dependency
  source files were patched. See README for the local tooling setup.
- Demo login remains intentionally open and non-secure; the original sample credentials stay unchanged.
- Employees start from a fictional roster and can be added/renamed in Admin. Employee and
  attendance changes remain session-memory only.

## Live preview and pending feedback
Server: **http://localhost:5174/** (also http://127.0.0.1:5174/).
Admin: `/admin`. Demo login: `/login`. Employee attendance: `/attendance`. Sales: `/sales`.
Fleet: `/fleet`. Purchase history: `/purchases`. Daily expense report: `/expenses`. Appearance settings: `/settings`.
Await feedback on Phase 6 — Daily Expense Report.
Next proposed phase, after explicit approval: Phase 7 — Final UI Consistency and Responsive Review.
This would review layouts, accessibility, navigation, forms and visual consistency across approved modules.
Do not implement it until approved; a style or branding request does not authorize the next phase.


## Advance payment usability update — 27 November 2026

- Record an advance without choosing or creating an expense first; saving returns to its balance list.
- Record staff/driver spending directly from an advance, with optional payee, category and notes.
- Select an advance when recording a supplier purchase or vendor payment; use its balance automatically or adjust the funded amount. Any additional new payment is shown separately, including in purchase details.
- Remaining balances combine direct spending and linked supplier payments. Server-side limits, atomic saves and idempotent retries prevent overspending or duplicate cash outflows. Existing-expense linking remains secondary.
- Navigation labels are now Money & advances and Farm setup. Advance filters are collapsed initially; success messages dismiss automatically. Shared dialogs keep headers/actions visible and scroll their content.
- Deployed migration: 20261127140033_advance_spending.sql; advance_expenses is the nineteenth RLS-protected public table. A rolled-back live database journey verified spending, mixed supplier funding and overspend rejection with no retained QA rows.
- Local validation: 51 demo, 15 database, 10 cloud-store, 7 account and 4 registration checks. Actual Android Chrome sample-data UI journeys verified saving a standalone advance, recording spending and funding a supplier purchase with an extra payment.
- Final verification: 67 components and 5 Svelte modules compile with zero warnings/errors. Web and debug APK builds pass; all 65 packaged native web files match their build sources, with the configured cloud public key and no private management token. Live grants show 19/19 RLS tables, zero direct client write grants and no client execution of the private mutation core.
- Local development server restarted at http://127.0.0.1:5174 after the builds. Isolated preview server/emulator were stopped after testing.


## GSAP interface motion — 27 November 2026

- Added GSAP 3.14.2 for staggered page headings, summary cards and panels; new tab panels also enter smoothly. Login, dialogs, mobile drawer and notifications have short fade/slide entrances.
- Motion uses transforms and opacity, respects system reduced-motion preferences and print media, clears inline styles on completion and reverts scoped animations on navigation/unmount. Existing appearance transitions remain intact.
- Validation: all 67 components and 5 Svelte modules compile without warnings/errors; web and Android APK builds passed. DOM runtime checks exercised page/dynamic-panel entrance, completed-style cleanup, unmount, dialog close, notifications and reduced-motion skip. New full rendered viewport review was not completed in this update.


## Clear completion actions and full collection default — 27 November 2026

- Sale, collection, purchase/vendor payment, trip and driver-payment saves now open a completion summary with Done as its sole footer action. Reopening from history retains explicit edit/payment actions with Done as the primary closing action.
- New sales default Amount received to the calculated sale total, tracking weight/rate changes until manually overridden. Partial amounts, zero and cleared fields stay under user control; Use full balance restores the automatic full amount. Existing-sale edits preserve collection history.
- Validation: 67 components and 5 Svelte modules compiled without warnings. Mounted-component DOM checks exercised full defaults, recalculation, partial/zero overrides, shortcut reset, a partial sale save ending with only Done, and payment access from history.
- All 51 demo regression checks, web build and Android APK build passed. Packaged assets match native build sources; local server restarted on port 5174.


## Entry confirmation toasts — 27 November 2026

- Every existing entry save notification now stays visible above its completion dialog. Toasts move into the active dialog for accessibility and use a manual popover top layer where supported, with a fallback for older WebViews.
- Every notification has a sequence number, so repeated identical saves refresh a single toast and restart its 4.5-second success timer. Errors remain until dismissed. No new notification is shown before the save succeeds.
- Mounted-component checks passed for modal visibility, repeated saves without duplicate toasts, restoring toasts when a dialog closes, manual dismissal, success auto-dismiss, persistent errors and unmount cleanup. Compiler validation passed with no warnings.
- Final web and Android APK builds passed. Both fallback and simulated popover lifecycle checks passed; packaged native assets match the build. Local app restarted on port 5174.


## Running balance register — 27 November 2026

- Money & advances now opens a Balance register with opening balance, signed credits/debits and closing balance for the selected date. Each transaction displays the balance after that entry, in date/saved-time order with stable ID ordering for legacy rows without timestamps.
- Credits use + and debits use the minus sign; both use the red theme token as requested. The layout retains mobile cards and desktop columns.
- Opening balances carry forward all earlier recorded cash movements. Balances are computed before display filters; funded advance spending does not reduce cash twice. The page identifies these as recorded cash balances rather than bank balances.
- Added two regression checks for historical carry-forward, same-day ordering, negative balances, zero extra advance spending, filter-invariant balances, invalid dates, empty days and avoiding source mutation.
- Final validation: all 53 demo/regression checks passed; 67 components and 5 Svelte modules compile without warnings. Web and Android APK builds passed, packaged assets match their sources and local preview was restarted on port 5174.


## Edit and Done completion flow — 27 November 2026

- Saved sale, purchase and trip summaries now offer Edit entry alongside Done. Subsequent collection/payment actions stay out of completion footers. Driver-payment summaries retain Done and existing trip-edit links.
- Sales, purchase/vendor-payment, trip and driver-payment confirmation messages are deferred until Done is pressed. Opening records from history does not emit a false save confirmation; errors remain immediate.
- Success toasts stay for 3 seconds, then fade out over 250 ms using GSAP. Reduced motion dismisses directly. New notifications cancel an older timer/fade; errors stay until dismissed.
- Mounted-component checks verified Edit entry/Done, no toast before Done, notification after Done, the 3-second visible interval and fade, repeated notices, modal cleanup and persistent errors. Compiler validation passed without warnings.
- Final web and Android builds passed; packaged native assets verified and local development server restarted on port 5174.


## GSAP skills motion pass — 27 November 2026

- Reviewed all eight GSAP skills: core, frameworks, performance, plugins, React, ScrollTrigger, timeline and utilities. Applied the seven relevant implementation guides; React hooks are not installed in this Svelte application.
- Page entrances use a timeline to lead with headings and stagger summary cards/panels. Responsive travel distances and capped stagger durations use GSAP utilities. Fleet overview cards and outstanding balances are included.
- ScrollTrigger is lazy loaded and registered once for lower panels. Content remains visible before a scroll trigger fires or if its module cannot load. New content schedules a debounced refresh; removed panels and route changes clean up triggers. Native scrolling remains unchanged.
- Shared buttons provide short pointer/keyboard press feedback and fine-pointer hover feedback. Disabled states clear motion. Segmented controls animate selection changes for pointer and keyboard use.
- Motion stays on transforms/opacity, batches layout reads, respects reduced-motion/print settings and cleans up observers, timers and contexts. Existing Done-triggered 3-second toasts and business calculations remain intact.
- Validation: runtime checks covered lazy plugin registration, a simulated ScrollTrigger enter callback, print completion, cleanup, disabled controls, tab selection and reduced motion. Existing mounted sale/Done behavior and motion lifecycle checks passed. All 67 components and 5 Svelte modules compile without warnings. Full rendered viewport/physical-device review was not completed for this pass.
- Web and Android builds passed; all 66 native web assets match their packaged APK counterparts. Cloud configuration is retained and the private management token is absent. Local server restarted on port 5174.


## Long-page CSS scroll snapping — 27 November 2026

- Added document-level smooth scrolling and vertical proximity snapping to workspace section boundaries: top bar, page headings, summaries, panels and outstanding balances. Short pages retain their normal layout; long tables are not split into individual row snap targets.
- The top bar is a snap target to preserve the normal top-of-page position. Snap stop remains normal, allowing users to skip sections. Safe-area-aware scroll padding gives section headings space.
- Snapping and smooth scrolling pause for open dialogs and focused input/select/textarea fields. Both are enabled only for screen users without reduced-motion preferences; login, modal content scrolling and printed reports are not snap containers.
- CSS-only change; no business data, page dimensions or scrolling event handlers changed. Compiler validation passed with no warnings; touch/physical-device scroll feel remains to be reviewed.
- Web and final Android builds passed. Both outputs include the same smooth scrolling, proximity snap and top-bar target rules; packaged APK assets match native sources. Local server restarted successfully on port 5174.


## Android immersive fullscreen — 27 November 2026

- Hidden system bars configured at Capacitor startup. MainActivity applies immersive mode on creation, resume and regained focus, with transient bars available by edge swipe. Native app-lock/configuration windows also request fullscreen, preserving existing secure-window and inset handling.
- Android APK build and native security unit tests passed. Installed on the isolated emulator and visually confirmed hidden status/navigation bars on login after returning from the home screen. The emulator initially showed a System UI startup timeout; choosing Wait allowed it to recover and the app rendered normally. No real account or farm data was changed.


## Phone readability and attendance corrections — 28 November 2026

- Added a roster Check out action that explicitly undoes an accidental check-in, with confirmation and permission checks. It returns the employee to Not checked in for that date; it does not track end-of-shift time. Existing removal RPC updates reports and allows re-check-in.
- Shared phone buttons now use 54px minimum touch targets and 16px labels. Mobile labels/body copy, status captions, cards and navigation are larger. Modal headers, content padding, footer actions, form columns and label/value alignment have been adjusted for narrow screens.
- Oink mode defaults off in the early bootstrap and hydrated store, including absent/invalid/blocked storage. Explicit saved on/off preferences are preserved.
- Validation: all 53 regression checks passed, including updated appearance defaults; mounted attendance checks verified cancel/undo and return to check-in. All 67 components and 5 Svelte modules compile without warnings.
- Reviewed the roster, check-in form and undo dialog in Android Chrome at 411px; buttons measured 54px with 16px labels. Layout also passed 320px overflow checks. Preview used isolated sample data and did not alter real attendance.
- Final web and Android builds passed. All 66 packaged native web files match build sources; local server restarted on port 5174.


## Consistent phone typography and alignment — 28 November 2026

- Consolidated the mobile overrides into mobile.css: 15px body/action text, 14px captions and 19–20px headings. Inputs retain 16px text and buttons retain 54px touch targets.
- Replaced 202 legacy 9–13px font declarations with shared mobile tokens and original desktop fallbacks. Previously missed reference labels, calculation rows, payment notes, helper text and footers now share the mobile scale. Print styles retain their fallback sizes.
- Mobile cards use stable label/value grid columns, amounts align right, and row actions occupy a full-width area. Modal footers use equal-width columns; a lone or third final action spans the row. Modal details and calculation values align in consistent columns.
- Validation: 67 components and 5 Svelte modules compile without warnings; all 53 regression checks pass.
- Android Chrome review confirmed 15px body/buttons and 14px captions, with no rendered text below 14px on the attendance and sales screens checked. Card/detail alignment and equal-width modal actions were visually reviewed. Sale forms passed overflow checks at 320px and 411px. Sample data only; no real records changed.
- Web and Android builds passed, packaged assets match their native build sources, and local preview restarted successfully on port 5174.


## Attendance action colours — 28 November 2026

- Roster Check in actions now use the filled green primary button. Check out actions in the roster/details use the filled red danger button, matching the undo confirmation. Existing header/form check-in actions remain green. Both themes retain their existing accessible colour tokens and large touch targets.
- All 67 components and 5 Svelte modules compile without warnings.

## Fixed-bar scroll snap offsets - 30 November 2026

- Mobile scroll padding now follows measured header/action-bar heights. Removed the fixed header as a snap target and added an invisible end-of-content snap point so the last content can settle above the bottom CTA. Reduced extra control scroll margins that compounded the header offset.
- Component checks and web/Android builds passed. On-device snap verification remains pending.


## Shared record-card alignment — 28 November 2026

- Moved label/value positioning into ResponsiveTable and removed competing global card overrides. All card breakpoints use stable columns, top-aligned rows and vertically grouped values. Explicit column metadata right-aligns monetary/quantity fields in cards and desktop tables. Actions use full-width rows.
- Applied numeric alignment to fleet trips/driver pay, sales, purchases/vendor payables, advances and the balance register. Vehicle trip-history actions also use their own row.
- Trip detail expense rows and the total now share one padded register, keeping labels and monetary values on the same edges.
- Verified fresh styles in Android Chrome: fleet, sales, purchases, attendance and money-register layouts passed 320px, 411px and 768px overflow/alignment checks. Trip expense values and total share their measured right edge. The 768px attendance view uses its existing table layout. All 67 components and 5 Svelte modules compile without warnings. Sample data only; no real records changed.
- Final web and Android builds passed; packaged assets match native build sources. Local preview restarted after compilation to load fresh component styles.


## Shared record text and attendance footer cleanup — 28 November 2026

- Shared cards use 16px names/amounts, 15px detail values and 14px labels/references, including tablet cards. Desktop tables use 14px rows and 13px headers. Existing alignment and touch targets remain.
- Removed daily/history attendance footers and moved Reset filters/Add employees into the filter controls. Employee report footer is print-only.
- All 67 components and 5 Svelte modules compile without warnings.
- Web and Android builds passed; packaged native assets verified. Local server restarted on port 5174.

## First-row label and name alignment - 28 November 2026

- Shared mobile/tablet record cards now keep the first field in the same label/value columns as the remaining fields. Names appear first, with record references and links beneath them, so Vendor / payee aligns with the vendor name.
- Modal detail lists align labels and values from the top, including multiline employee names and secondary codes.
- Validation: 67 components and 5 Svelte modules compile without warnings. Android Chrome checks passed at 320px, 411px and 768px across fleet, sales, purchases, attendance, money register and admin cards. Vendor label/name and attendance modal rows were visually checked; attendance rows align at 320px and 411px. Isolated sample data only.
- Web and Android builds passed. Packaged native assets verified and local server restarted on port 5174.

## Purchase history and money record text alignment - 28 November 2026

- Replaced top-of-box alignment with first-text-baseline alignment in shared card rows. Labels now align with names and amounts even when their font sizes differ or labels wrap.
- Purchase history, balance-register and advance links now render names/purposes before their references in the document itself, including desktop tables. Purchase/money record links start at the top and use the table body type size; vendor/person values have explicit text wrappers.
- Validation: all 67 components and 5 Svelte modules compile without warnings. Android Chrome baseline probes measured zero label/value baseline difference in purchase history, balance-register and advance cards at 320px, 411px and 768px. Desktop primary values aligned at 1280px; all 12 layouts passed overflow checks. Advance cards were visually reviewed. Sample data only.
- Web and Android builds passed. All 66 native web files match the APK; cloud configuration is retained and the private token is absent from delivered assets. Local site restarted on port 5174.

## Shared mobile navigation and contextual action bar - 28 November 2026

- Pushed the preceding mobile fixes to main as 3ef2dce after scanning all 66 staged files for configured credentials and excluded files; no findings.
- Added the shared mobile layout contract in src/lib/navigation/layout.js. AppShell fixes navigation at the top and a two-button action bar at the bottom on phone/tablet widths. Safe-area spacing and content padding keep records reachable. Desktop controls retain their existing positions; login remains separate.
- The small icon action opens navigation and retains a 48px minimum width. The main action is 56px tall and receives the current page's existing action, disabled/loading state and permissions via Button.mobileAction. Original page buttons are hidden only in mobile layouts. Setup actions follow the active section; settings offers Back to attendance.
- Mobile toasts sit above the action bar; the new fixed layout is screen-only and excluded from printed reports.
- Validation: 67 components and 5 Svelte modules compile without warnings. Android Chrome checked all seven workspace pages at 320px, 411px and 768px (21 layouts): fixed header/footer positions, correct CTA labels, minimum touch dimensions and no horizontal overflow. Sales, purchases, fleet, advances and setup CTAs opened their existing dialogs, and the small action opened navigation. Sample data only.

## Contextual secondary actions and mobile content gutters - 28 November 2026

- Replaced the bottom menu action with contextual search for the active page: employees, sales, purchase/vendor records, fleet, transactions/advances and setup records. Search opens collapsed filter panels and focuses the current view's search field; employee reports focus the employee selector. Settings toggles dark mode through the existing switch, preserving its transition. Navigation stays in the header.
- Content uses safe-area-aware 20px side gutters. Header and bottom bar heights are measured, with additional top/bottom spacing so wrapped CTA text and device insets cannot cover the page. Main children can shrink and wrap within the available width.
- All components compile without warnings. Android Chrome checked 21 page/width combinations at 320px, 411px and 768px: no horizontal overflow, 20px gutters and at least 51px clearance above the bottom bar. All seven secondary actions worked; the advance search expanded its collapsed filter panel. Sample data only.
- Web and Android builds passed. All 66 APK web assets match their native sources; private credentials are absent. Local site restarted on port 5174.

## Single mobile bottom action - 28 November 2026

- Removed the secondary bottom button and its search/theme shortcut configuration and handler. The existing page-specific primary CTA now fills the bottom bar in one column. Fixed navigation and content gutters remain.
- All 67 components and 5 Svelte modules compile without warnings.

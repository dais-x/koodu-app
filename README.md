# Koodu

**കൂട്** is a farm management app built with Svelte 5, SvelteKit, JavaScript and
plain CSS, with a Capacitor Android application. The existing forest green/pink,
shadcn-inspired interface and supplied `static/logo.png` are retained.

## Backend status

Supabase is deployed to the user's **Koodu** project in Mumbai. The database migrations,
18 tables, RLS, atomic operations and email/password Auth are configured. Web/Android callback
URLs and eight-character minimum passwords are set. Email confirmation is temporarily
disabled at the user's request after the built-in email quota blocked signup; new accounts
sign in immediately. Configure custom SMTP and re-enable confirmation before public rollout.
`.env.local` supplies the project URL/public key; the management token stays private and
is never included in the app. See [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

The default application requires configured Supabase and real email/password authentication.
It never silently switches to mock records when the backend is missing.

## Run locally

Use Node 22.13 or later:

```sh
npm ci
```

Create `.env.local` using `.env.example`, replacing the project URL and publishable key
after cloud provisioning. Never put a secret/service-role key in a `VITE_` variable.

```sh
npm run dev -- --port 5174 --strictPort
```

Open **http://127.0.0.1:5174/**. Without backend configuration, a setup screen appears.
Changing environment variables requires restarting Vite and rebuilding packaged apps.

## Existing modules

- `/admin` — Farm setup: reference lists, people directory with per-person trip/attendance/pay profiles,
  vehicles and regular driver assignment.
- `/attendance` — daily check-in, confirmed undo for accidental check-ins, list/calendar history and printable employee reports.
- `/sales` — weight-based sales, collections and outstanding balances.
- `/fleet` — trips with driver, co-driver and loader roles, expenses and manually agreed driver pay.
- `/purchases` — feed, supplies, operational costs and vendor payments.
- `/expenses` — Money & advances: running cash balance register, advances and later spending.
- `/settings` — Dark mode, Oink mode, account sign-out and Android app lock.
- `/login` — Supabase sign-in, account creation and password recovery.

Authenticated accounts receive a private empty farm on first sign-in, unless already assigned
to a farm. Basic task/payment/category lists are created; fictional business records are
not imported. Team membership uses trusted backend administration. Employee attendance
records are separate from sign-in accounts.

## Implementation

- `supabase/migrations/20261127124654_koodu.sql`: normalized tables, row-level security,
  role checks and atomic RPCs. Browser clients cannot write tables directly.
- `supabase/migrations/20261127140033_advance_spending.sql`: direct advance spending and
  atomic supplier-funding wrapper. `20261217000000_people_manual_transactions.sql`: people
  tags/details, manual transactions and edit actions. `20261223000000_sale_pig_weights.sql`:
  per-pig weights, discount kg and adjusted sale totals. `20261224000000_employee_trip_roles.sql`:
  drivers become people, existing fleet/salary links are preserved, and trips store driver,
  co-driver and loader. Migrations are forward-only and deployed in timestamp order; the
  mutation RPC is intentionally layered through private wrappers, so add new behavior in a
  new migration instead of editing applied files.
- `src/lib/stores/cloud-farm.svelte.js`: database data for the existing modules. Saves wait
  for confirmation. Durable request IDs protect retries; stale devices must refresh.
- Official Supabase SDK authentication. Browser sessions use local storage. Android
  sessions and pending requests use encrypted Android Keystore storage; bridge logging
  is disabled. PINs and server secrets never enter browser storage.
- Financial/reference validation runs on the server and in the interface. Money uses
  integer paise. Reports derive cash flow from actual receipts/payments.
- Advances save immediately without an existing expense. Record staff/driver spending from
  an advance later, or select its balance while saving a supplier purchase/payment. Partial
  advance funding plus a new payment is supported; cash outflow is counted once. Linking an
  already recorded expense remains optional. The advance-spending migration is deployed.
- Optional Android six-digit passcode and strong biometrics remain device locks after
  account sign-in. Setup/change/on/off are in Settings. See [ANDROID_SETUP.md](ANDROID_SETUP.md).
- GSAP provides sequenced page/card entrances, scroll reveals, button/tab feedback,
  dialog/drawer and notification motion. Animations
  respect reduced-motion preferences, clear inline styles and clean up on navigation.
- Dark mode and Oink mode remain local preferences. Oink mode defaults off unless explicitly enabled.
  Phone controls use large touch targets and readable type. Reports print in the light palette.
  The report's Admin attribution is presentation text, not a cryptographic signature.

## Explicit sample preview

Original mock fixtures remain available for UI review. Set `VITE_DATA_MODE=demo` in
`.env.local`, restart Vite or rebuild Android assets. Only this mode accepts
**admin / PiguDemo!26**. Its business changes reset on reload and are never uploaded.
Return to `VITE_DATA_MODE=supabase` for real use.

## Verification

```sh
npm run lint
npm run check
npm test
npm run build
npm run android:test
npm run android:apk
```

`lint` runs ESLint over JavaScript, Svelte components and tests. `check` compiles authored
components/modules for client and server and reports both passes' warnings. `npm test` runs
`test:demo`, `test:database`, `test:cloud` and `test:ui`. Database tests execute the actual
migrations in PGlite (PostgreSQL in WebAssembly), with test-only Auth/JWT stubs. Cloud-store
tests use the same SQL through a test transport for mapping, lost responses, durable retries,
stale devices, storage failures and sign-out. Account tests use controlled Auth responses.
The 60 demo checks cover business calculations and appearance. `test:ui` runs Vitest with
happy-dom against shared Svelte components and the employee profile. CI runs lint, check, tests and build on pushes
and pull requests. Native tests cover passcode derivation and retry policy.

Web output: `build/`. Native assets: `build-native/`. Debug APK: `artifacts/koodu-debug.apk`.
Live HTTP checks additionally verify real password sign-in/session restoration, all existing
business modules, reporting totals, cross-farm isolation, role checks, direct-write denial,
overpayment rejection, simultaneous writes and idempotent retries. Isolated test accounts
are removed afterward. Recovery tokens, password updates and allowed redirect destinations
were verified without sending emails. Supabase's default email sender remains configured;
actual inbox delivery and physical-device review are not verified. The advance entry,
spending and supplier-funding journeys were exercised in an isolated Android Chrome preview,
including responsive layouts; no real business records were changed for these checks.
See [UI_PROGRESS.md](UI_PROGRESS.md).

`npm audit --omit=dev` reports zero runtime vulnerabilities. The full dev-only audit still
reports transitive advisories in the retained SvelteKit/Capacitor toolchain (including
`tar`, `cookie` and `plist`). Compatible lockfile updates were applied; npm proposes a
SvelteKit 3 or CLI major upgrade for the remainder, which is not applied. This app uses a
static adapter and no remote functions/enhanced server forms.

## Scaling notes

The current sync model loads the whole farm on open and after each confirmed mutation;
filtering and report calculations run client-side. This keeps atomic server-side validation
simple and is sized for one farm's operational history. If a farm grows to large multi-year
histories, move report filtering to paginated RPCs or send incremental changes while
keeping the existing revision and receipt guarantees.

# Koodu Supabase setup

## Deployment status

The user's existing project is now named **Koodu**, in Mumbai (`ap-south-1`). The initial
schema, trigger-hardening and advance-spending migrations are deployed and recorded in Supabase history:

- `20261127124654_koodu.sql`
- `20261127124655_restrict_platform_trigger.sql`
- `20261127140033_advance_spending.sql`

There are 19 public tables, all with RLS, and three authenticated business RPCs. The user's
URL/publishable key are configured in ignored `.env.local`. The private, non-`VITE_`
`SUPABASE_ACCESS_TOKEN` is used only for deployment/administration. No service-role key is
stored in project files. A service credential was used transiently for isolated test-account
administration, with no credentials logged or bundled. No permanent administrator/password
has been seeded. The real administrator should create/confirm an account through `/login`.

Auth is configured with an eight-character minimum password, local
Site URL `http://127.0.0.1:5174`, and the three exact web/Android redirects listed below.
The default Supabase email sender is retained; SMTP credentials were not supplied. Before
public deployment, set the real website Site URL, add its callback, and verify email delivery.

Email confirmation is **temporarily disabled by explicit user request** after live logs
confirmed `over_email_send_rate_limit` and the built-in sender's 2-emails/hour limit.
New accounts receive a session immediately; email addresses are not verified during this
period. The app checks public Auth settings before signup, uses a transient implicit client
when automatic confirmation is enabled, and adopts that session into the main secure client.
PKCE remains enabled for confirmation/recovery flows. Configure custom SMTP, verify delivery,
then set `mailer_autoconfirm=false` to restore email verification. Password recovery still
needs email delivery and remains subject to the sender's limit.

## Provision and configure

1. For future changes, use Supabase management access/CLI against the existing project.
   Do not create a duplicate project. Project API keys cannot apply arbitrary migrations.
2. The existing migrations are already applied; do not run them again over populated tables.
   Add new numbered migration files for future schema changes.
3. Keep email/password authentication enabled; restore email confirmation when custom SMTP
   is configured. Set the deployed website
   origin as Site URL when available. Allow exact callback URLs:
   - `http://127.0.0.1:5174/login` for this local preview.
   - `http://localhost:5174/login` if that hostname is used.
   - `com.koodu.farm://auth/callback` for Android confirmation and password recovery.
   - The deployed website's `/login` URL when known.
4. Configure an appropriate production email sender/SMTP service; verify confirmation and
   recovery delivery before depending on them.
5. Create ignored `.env.local` with only public frontend configuration:

   ```dotenv
   VITE_DATA_MODE=supabase
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
   ```

   Legacy `VITE_SUPABASE_ANON_KEY` is also accepted. Secret/service-role keys are rejected
   by the build. Public keys appear in app bundles; authenticated grants/RLS enforce access.
6. Restart Vite. Build the website and run `npm run android:apk` to embed the same project
   configuration. Existing APKs do not pick up `.env.local` changes automatically.
7. The real administrator creates an account using their own email/password. While email
   confirmation is temporarily disabled, registration signs in immediately.
   There is no seeded production password. Sample credentials work only in explicit demo mode.

## Data and access

The migration defines farms/members, task/payment/expense masters, drivers, vehicles,
employees, attendance, customers, sales, vendors, purchases, trips, financial transactions,
advances, direct advance expenses, matches and operation receipts. Composite foreign keys prevent cross-farm links.
Reference counters stay private. Basic reference lists are seeded, with no fake business data.

All public tables use RLS. Members read their farm; anonymous clients cannot read records
or execute business RPCs. Direct client writes are revoked. `koodu_mutate` verifies the
role, locks the farm transaction, checks the expected revision and validates references
and financial limits. Request receipts prevent duplicate payments. `koodu_snapshot` returns
authorized data; `koodu_bootstrap` initializes an account's farm.

Owners/admins manage references/employees. Staff record business operations; viewers cannot
write. The frontend cannot edit membership. For an additional team user, trusted project
administration inserts the intended farm/user membership and role before that user's first
sign-in/bootstrap. Never put a service key in the app. Employees are separate from Auth users.

Advances do not require an existing expense. `saveAdvanceExpense` records later spending in
`advance_expenses` and reduces the available balance. `savePurchase` and `recordVendorPayment`
can use `advanceId` and an optional `advanceAmount`; payment creation and advance allocation
commit together. The server rejects overspending, dates before the advance and cross-farm
references. Direct spending and supplier payments share the same available balance. Editing
or removing them recalculates it; cash outflow remains on the original advance date.

Optional advance matches describe funding without inserting duplicate source expenses. Changed or
deleted source expenses preserve reviewable matches, with applied funding capped to valid
available amounts. Sales/vendor receipts cannot exceed source totals; salary payments cannot
exceed known agreed trip pay. Historical references remain intact.

## Interrupted saves and device storage

Before mutation, the app stores the request ID, user/farm, revision, action and payload.
An uncertain response blocks further changes and offers **Confirm pending save**. Retrying
uses the original ID, so a committed operation is not repeated. Stale devices must close
the draft, refresh and review current values before saving.

Android encrypts Auth sessions and this journal with AES-GCM and a device Keystore key;
preferences are excluded from backups/device transfer. The website uses browser local
storage. Sign-out clears session/in-memory data; pending requests remain tied to the
original account for reconciliation after sign-in. Resolve uncertain saves before clearing
app/browser storage, since clearing storage removes their retry identifiers.

PINs/biometrics protect the local UI and do not replace Supabase authorization. A different
signed-in account receives fresh lock setup. Forgotten PIN recovery currently requires
clearing app storage and signing in again, after resolving pending saves. Confirmed business
records stay in Supabase.

## Required live verification

- Inspect database/security advisors, grants, RLS and RPC exposure.
- Sign up, confirm, sign in and sign out with isolated QA accounts. Test password recovery
  on web and Android, including callback allowlists, email delivery and PKCE exchange.
- Verify empty initial business lists. Add employee/check-in, sale/receipt, purchase/payment,
  trip/expense/salary and advance/match records. Reload and check another client and reports.
- Use a second farm to verify isolation through the real public HTTP API; check anonymous
  access, direct-write denial and staff/viewer permissions.
- Send simultaneous writes at the same revision; one must reject as stale. Replay a committed
  request; row counts/totals must not change. Interrupt a payment response and reconcile after restart.
- Verify encrypted native sessions, cold-start PIN/biometrics, account changes and callback
  delivery without logging credentials. Remove only QA records created for these checks.

PGlite and controlled Auth tests cannot replace cloud/device checks. The APK is a debug
artifact. Production email, backup and recovery configuration remain deployment tasks.

## Live verification completed

Twelve live checks passed through the public HTTP API using temporary confirmed QA accounts:
password sign-in/empty separate farms; employees/attendance/report notes; sale and collections;
purchase/vendor payments; trip expenses/driver pay; advance funding without double counting;
fresh-client session/data restoration; anonymous/direct-write/cross-farm denial; server-side
overpayment protection; simultaneous stale-revision rejection and idempotent replay; staff/viewer
permissions; real token refresh and local sign-out. Those accounts/farms were removed by exact
QA IDs. Recovery token verification, password changes and allowlisted web/native destinations
also passed using admin-generated links, without mailing external addresses. Admin-generated
links use the implicit flow; actual email PKCE delivery remains a separate check.

Supabase security advisors report the three intentionally authenticated `SECURITY DEFINER`
RPCs for review. They have explicit authorization checks and empty search paths, and direct
table writes are revoked. The platform event-trigger function no longer grants API execution.
There are no anonymous-function or missing-RLS findings. Performance advisors show only unused
index information on the new database; foreign-key indexes are retained.

The advance-spending migration additionally passed a live, rolled-back transaction: an advance
of ₹500 funded ₹200 of later spending and ₹300 of a ₹400 supplier payment; additional spending
was rejected. The transaction removed all its temporary QA rows through rollback. Local tests
cover direct spending edits/removal, atomic supplier allocation/replay, insufficient funds,
shared balance protection, permissions and cross-farm isolation.

References: [migrations](https://supabase.com/docs/guides/local-development/database-migrations),
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[database functions](https://supabase.com/docs/guides/database/functions),
[password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword).

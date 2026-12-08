# Unibyte Archive - technical handoff

## Architecture and release state

The application is Next.js 16 App Router on Vercel. The feature branch uses Supabase Auth and Postgres; the current production deployment still uses Firebase until the cutover commit is deployed. Google Drive stores exam files. Supabase Storage is not used. Public visitors browse LMD/ING, year, semester, module and exam links. Contributors create accounts, confirm email and submit Drive links. Staff reviews submissions; approval adds an archive exam and XP, rejection stores a reason. Owner manages staff, plans and audit history.

The new Supabase Auth accounts are separate from Firebase accounts. No Firebase password or UID is reused as a Supabase credential. Firebase archive records were copied with legacy identifiers for reconciliation. Firebase remains a rollback source until production verification finishes.

## Source map

| Area | Source | Data |
| --- | --- | --- |
| Public archive | `src/app/[system]/**`, `src/lib/supabase/archive.ts` | `archive_modules`, `archive_exams` |
| Contributor portal | `src/app/contribute`, `src/app/api/submissions` | `submissions`, `contributor_profiles` |
| Staff portal | `src/app/admin`, `src/app/api/admin/**` | reviews, leaderboard administration |
| Owner portal | `src/app/owner`, `src/app/api/owner/**` | `staff_accounts`, `owner_plans`, `audit_events` |
| Auth/session | `src/lib/supabase/**`, `src/proxy.ts`, `src/app/auth/**` | Supabase Auth cookies |
| Migrations | `supabase/migrations/**`, `scripts/apply-supabase-migrations.mjs` | Postgres schema and RPCs |
| Legacy transfer | `scripts/migrate-firebase-to-supabase.mjs` | Read-only Firebase source |

## Permissions and data integrity

`SUPABASE_OWNER_USER_IDS` is the root owner UUID allowlist, stored only in server configuration. The owner must have a confirmed Supabase email. Staff roles live in `staff_accounts` with an `active` flag. Every protected route checks Supabase `getUser()` and the role on each request. UI visibility is not an authorization boundary.

| Role | Capabilities |
| --- | --- |
| Owner | All staff, archive, review, leaderboard and plan functions; audit overview; staff PDF |
| Admin | Module/exam management, review, analytics and leaderboard |
| Reviewer | List, approve and reject submissions |
| Operations | Read analytics |
| Contributor | View own submissions/stats and submit after email confirmation |
| Anonymous | Read public archive and leaderboard |

All application tables have RLS enabled. Browser `anon` and `authenticated` roles have no table access except `healthcheck` read. The Next.js server uses `SUPABASE_SECRET_KEY` only after checking identity and role. Mutation RPCs are granted only to `service_role`; they commit the data change and audit event in one Postgres transaction. Audit rows remain editable by project administrators, so external immutable export is required for forensic retention.

`/api/owner/staff` creates or grants a named account and returns a one-time password setup link. The owner can download a three-page A4 PDF for the account from `/owner`. Page 1 is the cover, page 2 has account details and the temporary setup link when freshly created, and page 3 has role-specific guidance and rules. The PDF is generated on demand, never stored by the app, returned with `private, no-store`, and should be delivered privately. Older staff PDFs omit the expired setup link. No password is printed.

## Environment

Production and Preview Vercel are configured with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, sensitive `SUPABASE_SECRET_KEY`, and `SUPABASE_OWNER_USER_IDS`. The local `.env.local` also holds DB migration credentials and the legacy Firebase credentials. Never expose `SUPABASE_SECRET_KEY`, the database password or service-role JWT in `NEXT_PUBLIC_*`, GitHub Actions, source or client logs. Production Firebase variables remain only for rollback; remove them after a stable cutover and backup.

Supabase Auth URL Configuration: Site URL `https://archive.unibyteclub.tech`; redirect URLs include `/auth/callback` and `/auth/reset-password`. This was configured on 2026-12-08 and verified by generating a link whose redirect host is the production domain. The new owner account exists but its email is **not confirmed**; owner access remains denied until the owner opens a fresh private verification link and sets a password. The Firebase owner email was also unverified, so do not bypass this gate.

## Migration and verification

Schema migrations through `20261208175453_fix_contribution_delete_counts.sql` were applied via the TLS-verified Session pooler. The runner records checksums in private `archive_internal.migrations`; it does not update Supabase CLI migration history. Do not run `supabase db push` until history is baselined. The latest migration keeps contributor counts aligned with remaining submissions after an admin deletes one, while preserving the 30-second anti-spam cooldown. Data transfer copied 52 modules, 24 exams, one legacy contributor statistic, 17 legacy audit events and 39 page-view rows; there were no historical submissions or staff rows. Direct browser REST reads of application tables returned 401 while `healthcheck` returned 200.

Local production build, TypeScript and ESLint passed. A local HTTP end-to-end run passed owner authorization, staff creation, three-page PDF generation, reviewer login, owner plan create/update, two contributor submissions, approval, rejection with visible reason, leaderboard update, staff disable and denial after disable. Headless Edge also completed both real Supabase magic-link and recovery-link redirects through the browser callback, confirmed email, set a password, verified the Next.js server session, and signed in with the new password. Temporary accounts, submissions and plan were removed; audit events remain by design. `npm audit` reported zero vulnerabilities on 2026-12-08.

The repeatable checks are `node scripts/e2e-supabase.mjs --apply`, `node scripts/e2e-auth-callback.mjs --apply`, and `node scripts/e2e-auth-callback.mjs --apply --recovery`. They create and remove temporary Supabase users, use the live database, and leave audit events. Run only against an intended test project or with an approved maintenance window.

## Before public cutover

1. Deploy a Preview from the migration branch. Repeat signup, submission, staff PDF, review and all role denials in the browser, including mobile layout. The local test used admin-created test accounts and did not test real email delivery.
2. Confirm owner email using a newly generated link after the new code is live. Never rely on the old link if it has expired. Verify `/owner` access and PDF generation in Production.
3. Back up the Supabase database and verify the 52/24 archive records and Drive links on Preview. Keep Firebase data available for rollback.
4. Resend has verified `unibyteclub.tech`, Namify DNS has the required sending records, and Supabase custom SMTP has sent a real signup email. [Token-hash email templates](AUTH-EMAIL-TEMPLATES.md) are configured; the second live signup confirmed email and opened the contributor dashboard across browsers. Finish the live recovery-link test at the club address. Also set DB backup/restore, budget alerts, audit export and incident contacts. A public analytics endpoint can be spammed; add a Vercel rate rule before high traffic.
5. Rotate the database password, secret key and legacy service-role JWT shared during setup, update Vercel and local env, then redeploy. Preserve the publishable key as public.
6. Run Supabase security/performance advisors from a dashboard account with access. The connected integration lacked access to this project, so the advisor output was not available here.

The GitHub Actions keepalive reads one `healthcheck` row every eight hours using only the public publishable key. The manual run passed. This can reduce Free-plan inactivity pauses, but it does not guarantee uptime; a paid plan is the production reliability option.

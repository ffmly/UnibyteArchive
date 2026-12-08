# Unibyte Archive - technical handoff

## Architecture and release state

The application is Next.js 16 App Router on Vercel. Production uses Supabase Auth and Postgres since the 2026-12-08 release at commit `ef9f246`. Google Drive stores exam files. Supabase Storage is not used. Public visitors browse LMD/ING, year, semester, module and exam links. Contributors create accounts, confirm email and submit Drive links. Staff reviews submissions; approval adds an archive exam and XP, rejection stores a reason. Owner manages staff, plans and audit history.

The new Supabase Auth accounts are separate from Firebase accounts. No Firebase password or UID is reused as a Supabase credential. Firebase archive records were copied with legacy identifiers for reconciliation. Firebase remains a temporary rollback source while post-launch verification continues.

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

Supabase Auth URL Configuration: Site URL `https://archive.unibyteclub.tech`; redirect URLs include the Production callback and exact Preview callback URLs. This was configured on 2026-12-08 and verified by generating links for both hosts. The owner account's email was changed at the user's request without changing its UUID. Supabase shows the address as confirmed. The owner opened `/owner` in Preview, and a one-time production login verified the owner dashboard and overview API.

## Migration and verification

Schema migrations through `20261208175453_fix_contribution_delete_counts.sql` were applied via the TLS-verified Session pooler. The runner records checksums in private `archive_internal.migrations`; it does not update Supabase CLI migration history. Do not run `supabase db push` until history is baselined. The latest migration keeps contributor counts aligned with remaining submissions after an admin deletes one, while preserving the 30-second anti-spam cooldown. Data transfer copied 52 modules, 24 exams, one legacy contributor statistic, 17 legacy audit events and 39 page-view rows; there were no historical submissions or staff rows. Direct browser REST reads of application tables returned 401 while `healthcheck` returned 200.

Local production build, TypeScript and ESLint passed. A local HTTP end-to-end run passed owner authorization, staff creation, three-page PDF generation, reviewer login, owner plan create/update, two contributor submissions, approval, rejection with visible reason, leaderboard update, staff disable and denial after disable. Headless Edge also completed both real Supabase magic-link and recovery-link redirects through the browser callback, confirmed email, set a password, verified the Next.js server session, and signed in with the new password. Temporary accounts, submissions and plan were removed; audit events remain by design. `npm audit` reported zero vulnerabilities on 2026-12-08.

The repeatable checks are `node scripts/e2e-supabase.mjs --apply`, `node scripts/e2e-auth-callback.mjs --apply`, and `node scripts/e2e-auth-callback.mjs --apply --recovery`. They create and remove temporary Supabase users, use the live database, and leave audit events. Run only against an intended test project or with an approved maintenance window.

## Post-launch follow-up

1. Preview passed real email signup, cross-browser confirmation, password recovery, contributor submission and reviewer approval/rejection. Production smoke tests passed home, LMD, ING, archive and leaderboard reads and unauthenticated API denials. A one-time owner login reached `/owner` and its overview API returned 200. Check staff PDF and role denials again on the final deployment, including mobile layout.
2. Continue to monitor production signup, review decisions, Drive links and error logs with named staff. The production owner dashboard works; generate and privately deliver the first named staff PDF.
3. Production API reads returned 52 modules and 24 exams. The owner reported completing a database backup, but restore was not independently verified. Free-plan projects have no automatic backups; store a manual dump off-site and test restoration, or upgrade to a plan with backups. Keep Firebase data available for rollback. See [Supabase database backups](https://supabase.com/docs/guides/platform/backups).
4. Resend has verified `unibyteclub.tech`, Namify DNS has the required sending records, and Supabase custom SMTP has sent real signup and recovery emails. [Token-hash email templates](AUTH-EMAIL-TEMPLATES.md) are configured. Set budget alerts, audit export and incident contacts. A public analytics endpoint can be spammed; the Vercel integration could not access firewall configuration, so its proposed rate rule remains unapplied.
5. At the user's request, launch proceeded with the existing credentials shared during setup. Create a replacement `sb_secret` API key, update `SUPABASE_SECRET_KEY` in both Vercel environments and `.env.local`, redeploy and test, then revoke the old `sb_secret`. Change the database password and update the local migration connection. The runtime uses the new publishable/secret keys, so disable the exposed legacy `anon` and `service_role` API keys after verifying no external client still needs them. Rotate the Resend API key and update Supabase Auth SMTP. Do not put replacement keys in Git or chat. See [Supabase API key rotation](https://supabase.com/docs/guides/security/rotate-leaked-api-keys).
6. Run Supabase security/performance advisors from a dashboard account with access. The connected integration lacked access to this project, so the advisor output was not available here.

The GitHub Actions keepalive reads one `healthcheck` row every eight hours using only the public publishable key. The manual run passed. This can reduce Free-plan inactivity pauses, but it does not guarantee uptime; a paid plan is the production reliability option.

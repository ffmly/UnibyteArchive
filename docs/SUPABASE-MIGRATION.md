# Firebase → Supabase migration

## Current state (2026-12-08)

The production website still uses Firebase. Supabase code, schema and the keepalive workflow are staged locally; do not switch Vercel environment variables or remove Firebase yet. The migration dry run found 52 modules, 24 embedded exams, no submissions or staff, one legacy contributor statistics row, 17 audit events and 39 analytics rows. The Firebase source is read-only during migration.

The team chose **new Supabase Auth accounts**. Firebase passwords and UIDs will not become Supabase login credentials. Historical contributor and audit records keep their Firebase UIDs in `legacy_*` fields. New contributor scores start with their new Supabase accounts; historical stats remain archived separately. Existing staff and owner must create new Supabase accounts and receive roles after identity verification.

## Target configuration

1. The selected project is `ohjqnodpjldysngggdox` (`https://ohjqnodpjldysngggdox.supabase.co`). Its Auth and server secret endpoints responded successfully. The connected Supabase dashboard integration does not have permission to this project, so schema changes require the project's Session pooler connection string or dashboard access.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and server-only `SUPABASE_SECRET_KEY` locally and in the target Vercel environment. Add the new owner's Supabase Auth UUID to `SUPABASE_OWNER_USER_IDS` after that account exists. Never prefix the secret key with `NEXT_PUBLIC_`.
3. Download the project CA certificate from Supabase Dashboard → Database Settings → SSL Configuration. Run `node scripts/apply-supabase-migrations.mjs <path-to-prod-ca-2021.crt>` using the supplied Session pooler host. The script verifies TLS and records migration checksums in the private `archive_internal.migrations` table. Then run Supabase security and performance advisors. Every exposed application table has RLS enabled and no browser policies. `healthcheck` is the only public SELECT policy.
   This direct migration runner does not update Supabase CLI migration history. Do not run `supabase db push` against the same project until the history is baselined or these migrations will be replayed.
4. Run `node scripts/migrate-firebase-to-supabase.mjs` first. After reviewing the counts, run it with `--apply` against the selected project. It upserts by legacy IDs so a retry is safe; verify row counts and spot-check several archive links before cutover.
5. Replace Firebase Auth, session routes and Firestore calls with Supabase Auth and server-only database calls. Use verified `getClaims()`/`getUser()` server-side, never a cookie or user-editable metadata for authorization. Preserve owner/admin/reviewer/operations boundaries and all audit events.
6. Test signup, email verification, submission, approval/rejection, leaderboard XP, staff onboarding/disable, owner plans, and archive routes in Preview. Switch Vercel Production only after a complete pass and a backup. Retain Firebase data as a rollback source until reconciliation is complete.

## Keepalive workflow

`.github/workflows/supabase-keepalive.yml` performs one read of the RLS-protected `healthcheck` row every eight hours and can be run manually. Set GitHub repository variable `SUPABASE_URL` and repository secret `SUPABASE_PUBLISHABLE_KEY`, then run it with `workflow_dispatch` once and confirm success. It never uses the secret/service role key. This job only starts working after the schema is deployed and the workflow reaches the default branch. The repository variable and secret were configured on 2026-12-08.

Supabase says Free projects may pause after a week of low activity, and a few daily database requests usually help but **do not guarantee** continued service. A paid plan avoids inactivity pausing for a production service. See [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

## Open decisions and checks

- The user supplied the project URL, publishable, legacy anon, service-role and secret keys, database password and Session pooler host. All are in ignored `.env.local`; only the URL and publishable key are configured for the GitHub Actions keepalive. The Supabase CA certificate is still needed to verify TLS before sending the database password.
- The new Supabase owner will use the current Firebase owner's email. The UID changes, and the new account still needs email confirmation and the `SUPABASE_OWNER_USER_IDS` setting.
- Configure Supabase Auth site URL, redirect allowlist, email confirmation and production email delivery before inviting users.
- Set project backups, budget alerts and audit export/retention. Keep the Supabase secret key out of GitHub Actions.
- Do not push this incomplete migration to `main` while Vercel auto-deploys the Firebase production site.

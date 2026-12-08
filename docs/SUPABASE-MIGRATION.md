# Firebase → Supabase migration

## Current state (2026-12-08)

The production website still uses Firebase. Supabase code is on the migration branch, while the keepalive workflow is already on `main`. The schema and data are applied in Supabase. The transfer copied 52 modules, 24 exams, no submissions or staff, one legacy contributor statistics row, 17 audit events and 39 analytics rows. The Firebase source is read-only during migration.

The team chose **new Supabase Auth accounts**. Firebase passwords and UIDs will not become Supabase login credentials. Historical contributor and audit records keep their Firebase UIDs in `legacy_*` fields. New contributor scores start with their new Supabase accounts; historical stats remain archived separately. Existing staff and owner must create new Supabase accounts and receive roles after identity verification.

## Target configuration

1. The selected project is `ohjqnodpjldysngggdox` (`https://ohjqnodpjldysngggdox.supabase.co`). The connected Supabase dashboard integration does not have permission to this project; schema changes used the TLS-verified Session pooler.
2. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, server-only `SUPABASE_SECRET_KEY`, and `SUPABASE_OWNER_USER_IDS` are configured locally and in Vercel Production/Preview. Never prefix the secret key with `NEXT_PUBLIC_`.
3. The project CA certificate was provided. `node scripts/apply-supabase-migrations.mjs <path-to-prod-ca-2021.crt>` applied migrations through `20261208175453_fix_contribution_delete_counts.sql` using verified TLS and recorded checksums in `archive_internal.migrations`. Run Supabase security and performance advisors from a dashboard account with access. Every exposed application table has RLS enabled and no browser policies. `healthcheck` is the only public SELECT policy.
   This direct migration runner does not update Supabase CLI migration history. Do not run `supabase db push` against the same project until the history is baselined or these migrations will be replayed.
4. The transfer script ran with `--apply` and can be retried because it upserts by legacy ID. Verify row counts and spot-check Drive links before cutover.
5. App reads and Auth now use Supabase. Staff roles are checked server-side; owner UID is an environment allowlist. Owner operations, reviews and archive mutations write audit rows in the same Postgres transaction.
6. Local HTTP end-to-end tests passed submission, approval/rejection, leaderboard, staff onboarding/disable, owner plans and PDF. Headless Edge also passed real Supabase magic/recovery link redirects and password setup. Browser Preview testing and real email delivery remain before Production cutover. Keep Firebase data as rollback until reconciliation completes.

## Keepalive workflow

`.github/workflows/supabase-keepalive.yml` performs one read of the RLS-protected `healthcheck` row every eight hours and can be run manually. Set GitHub repository variable `SUPABASE_URL` and repository secret `SUPABASE_PUBLISHABLE_KEY`, then run it with `workflow_dispatch` once and confirm success. It never uses the secret/service role key. This job only starts working after the schema is deployed and the workflow reaches the default branch. The repository variable and secret were configured on 2026-12-08.

Supabase says Free projects may pause after a week of low activity, and a few daily database requests usually help but **do not guarantee** continued service. A paid plan avoids inactivity pausing for a production service. See [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

## Open decisions and checks

- The user supplied the project URL, publishable, legacy anon, service-role and secret keys, database password and Session pooler host. All are in ignored `.env.local`; only URL and publishable key are in GitHub Actions. A CA certificate was used for the DB connection.
- The new Supabase owner account uses the Firebase owner's email and has an unconfirmed address. Owner access stays denied until a private verification link is opened. `SUPABASE_OWNER_USER_IDS` is already set locally and in Vercel.
- Supabase Auth Site URL and redirect allowlist were configured and verified. Custom SMTP is required for public sign-up because Supabase's built-in sender only delivers to project-team addresses. Test delivery to a non-team address before cutover.
- Resend Free is the chosen sender (3,000 emails/month, 100/day as listed on 2026-12-08). `unibyteclub.tech` is verified in Resend. The registrar and DNS interface are Namify/Get.tech; its default `get-tech.*.orderbox-dns.com` nameservers now appear at the `.tech` registry, and its DKIM, SPF, MX and DMARC records have been observed through a public resolver. Other resolvers may still cache the earlier mixed Orderbox/Vercel delegation. Use From `archive@unibyteclub.tech`; `unibyte@lagh-univ.dz` remains the club contact address. In Supabase Auth SMTP settings: host `smtp.resend.com`, port `465`, username `resend`, password is the restricted Resend send API key, sender email `archive@unibyteclub.tech`. Do not put the key in app source or Vercel. Custom SMTP and real delivery tests remain pending. See [Resend pricing](https://resend.com/pricing) and [Resend SMTP settings](https://resend.com/changelog/smtp-service).
- Custom SMTP is configured and a real Preview signup sent email to the club inbox. The default email template's PKCE code link failed to create a session in a different browser; the [token-hash templates](AUTH-EMAIL-TEMPLATES.md) were then applied. A second real signup confirmed the email and opened the contributor dashboard across browsers. A real password recovery email was requested; link completion is pending. Preview is protected by Vercel Authentication; test with an authorized Vercel session or a short-lived share link.
- Remote Preview UI tests submitted two requests and a reviewer approved one and rejected the other with a reason. Repeated test cleanup exposed stale `submitted_count` and `rejected_count` values after deletion. Migration `20261208175453_fix_contribution_delete_counts.sql` now decrements the matching counts while retaining the 30-second anti-spam cooldown. The migration was applied to the live project; direct tests passed approved/rejected deletion, archive removal and denial of anonymous RPC access. The club test account is the only contributor profile and will be removed after recovery verification.
- Set project backups, budget alerts and audit export/retention. Keep the Supabase secret key out of GitHub Actions.
- Do not push this incomplete migration to `main` while Vercel auto-deploys the Firebase production site.

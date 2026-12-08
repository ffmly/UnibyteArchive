# Unibyte Archive

Next.js archive for LMD and engineering exams. Students browse past exams, create contributor accounts, submit Google Drive links, follow reviews and earn XP. Staff validate submissions. The owner manages staff access, plans and audit history, and can download a three-page account PDF for each staff member.

## Stack

- Next.js 16 App Router on Vercel
- Supabase Auth and Postgres
- Google Drive links for exam files (no Supabase Storage)
- GitHub Actions healthcheck every eight hours

The migration branch uses Supabase. Production stays on the prior Firebase deployment until the cutover is approved and the release checks pass. Historical Firebase records were transferred; new Auth accounts start in Supabase.

## Local setup

1. Run `npm install`.
2. Copy `.env.example` to `.env.local`. For app runtime fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SUPABASE_OWNER_USER_IDS`. Never put the secret key in a `NEXT_PUBLIC_*` variable or Git.
3. Apply the SQL migrations using a verified Supabase CA certificate and the Session pooler: `node scripts/apply-supabase-migrations.mjs <certificate-path>`. The project in this repository already has these migrations applied. Do not run `supabase db push` until migration history is baselined.
4. Set Supabase Auth Site URL and allow `/auth/callback` plus `/auth/reset-password` redirects. Keep email confirmation enabled and configure custom SMTP before inviting public users.
5. Run `npm run dev`.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
```

The repeatable HTTP and browser E2E scripts are described in [the technical handoff](docs/TECHNICAL-HANDOFF.md). They create temporary users and modify the configured Supabase project, so run them only against an intended test environment with `--apply`.

## Project documents

- [Technical handoff](docs/TECHNICAL-HANDOFF.md)
- [Migration status and cutover steps](docs/SUPABASE-MIGRATION.md)
- [Team launch plan](docs/TEAM-LAUNCH-PLAN.md)
- [Private staff handoff template](docs/STAFF-ACCOUNT-HANDOFF-TEMPLATE.md)

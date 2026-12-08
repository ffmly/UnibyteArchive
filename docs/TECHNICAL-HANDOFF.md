# Unibyte Archive — technical handoff

## Purpose and architecture

Unibyte Archive publishes past university exams. Visitors browse LMD/ING → year → semester → module. Contributors register with Firebase Authentication, verify email, and submit Google Drive links. Staff review requests. Approved items enter Firestore `exams`; contributor statistics feed the leaderboard and XP. The application is Next.js App Router on Vercel with Firebase Auth and Firestore through the Admin SDK on the server. Firebase Storage is not used.

## Source map

| Area | Location | Data |
| --- | --- | --- |
| Public archive | `src/app/[system]/**`, `src/lib/data.ts` | `exams` |
| Contributor portal | `src/app/contribute`, `src/app/api/submissions` | `submissions`, `contributorStats` |
| Staff portal | `src/app/admin`, `src/app/api/admin/**`, `src/app/api/exams`, `src/app/api/modules` | reviews, modules, analytics |
| Owner portal | `src/app/owner`, `src/app/api/owner/**` | staff, plans, audit and aggregate data |
| Auth and access | `src/lib/auth.ts`, `src/app/api/auth`, `src/app/api/session` | Firebase Auth, signed session cookie |
| Security logs | `src/lib/audit-log.ts` | `auditLogs` |

## Access model

`FIREBASE_OWNER_UIDS` is the root owner allowlist, configured in Vercel Production. It takes precedence over `FIREBASE_ADMIN_UIDS`. Owner access cannot be assigned from the UI. The prior admin UID `RoDOhDi2kpNncBvjGMlxH8ZaMmC3` is configured locally and in Vercel Production as the intended owner. `FIREBASE_ADMIN_UIDS` remains a bootstrap admin allowlist; remove UID duplication there after owner production access is verified. Staff created by the owner live in Firestore `staff/{uid}` with role and active flag. `admin` manages archive and reviews, `reviewer` approves/rejects only, `operations` reads analytics. Disabled staff fail server checks; role changes revoke Firebase refresh tokens. Owner routes check the UID allowlist and Firebase account status on every request.

All browser Firestore reads/writes are denied by `firestore.rules`; server Admin SDK bypasses those rules and must enforce access. Cookies are HTTP-only, Secure in production, SameSite=Lax, and use a `__Host-` name. Mutations check Origin/Fetch Metadata. UI hiding is never the sole permission control. Dashboard-created staff must verify email. Legacy environment-managed owner/admin UIDs retain access without email verification for continuity; the existing owner account currently reports `emailVerified=false`, so verify its address through the normal Firebase flow before launch.

## Collections and ownership

| Collection | Documents | Writers |
| --- | --- | --- |
| `exams` | module metadata and embedded exam links | admin/owner, approved review transaction |
| `submissions` | contributor proposals and review decision | contributor create, reviewer/admin/owner review |
| `contributorStats` | counts and leaderboard | server actions only |
| `analytics` | aggregate page views | public tracker server route |
| `staff` | role, active state, login time | owner and staff login route |
| `ownerPlans` | title, time, responsible UID, status | owner |
| `auditLogs` | actor, action, target, outcome, time, IP hash | server only |

Audit logs cover staff login/logout and management, planning, review, archive mutations, and leaderboard actions. Staff management, owner plans, contributor submissions, review decisions/deletions, module and exam changes, and leaderboard resets commit their audit records in the same Firestore transaction or batch as the data change. Login/logout metadata is logged separately. Logs are not an immutable external ledger: a Firebase project administrator can edit Firestore. Export logs to a separate append-only sink and set retention/alerts before claiming forensic completeness.

## Environment and deployment

Copy `.env.example` into `.env.local` for development. Put Firebase Admin private key only in server environment and Vercel Secret, never `NEXT_PUBLIC_*`. Required server keys: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_OWNER_UIDS`, `FIREBASE_ADMIN_UIDS`; `AUDIT_LOG_SALT` is strongly recommended. Public Firebase Auth keys and `NEXT_PUBLIC_APP_URL` are also documented in `.env.example`. Changing Vercel environment variables requires a new deployment. Protect the GitHub main branch and Vercel project settings. Rotate the previously shared service account key before launch and use least-privilege credentials if possible.

## Staff onboarding

Owner signs in at `/admin`, opens `/owner`, creates a named staff account, and copies the one-time email-verification and password-setting links into a private channel for that person. The owner verifies recipient identity out of band. Links are shown once and are not stored in Firestore. If the site domain is not yet in Firebase Auth Authorized domains, links fall back to Firebase's default action page; staff then visits `/admin` manually. Staff signs in at `/admin`; owner can change role or disable access. For an existing Firebase Auth user, the grant action uses that user and generates a reset link. Never put action links in the shared technical document or Git.

## Release checklist

1. Firebase Auth Email/Password signup and direct action-link generation for `archive.unibyteclub.tech` passed on 2026-12-08. Direct Firestore REST reads were denied with HTTP 403 both anonymously and with an owner Firebase ID token, matching the deny-all browser rules.
2. Set owner UID and all server secrets in Vercel Production, then redeploy. Confirm `/owner` is inaccessible to contributor/admin UIDs and accessible to the intended owner.
3. Repeat the live dummy-user flow on staging once Preview is configured. The production flow passed on 2026-12-08: signup, email verification, submission, approval, rejection with reason, contributor dashboards, public archive, leaderboard XP, staff onboarding/disable, and owner plan creation/update. Test records and users were removed afterward; audit events remain.
4. Review `npm audit --omit=dev`, TypeScript, ESLint, production build, and production runtime logs. All four local checks passed on 2026-12-08; `npm audit --omit=dev --audit-level=moderate` reported zero vulnerabilities. Check production runtime logs after each release.
5. Configure Firebase budget alerts, Vercel request/rate limits, backup/export policy, audit retention, incident contact, and a rollback deployment.

## Known launch blockers and limits

- Dependency audit initially returned 2 critical and 8 moderate advisories. The lockfile was updated to Next.js 16.5.0 and patched transitive dependencies; `npm audit --omit=dev` reported zero vulnerabilities on 2026-12-08. Re-run it for each release.
- The owner UID and a random `AUDIT_LOG_SALT` were added to Vercel Production on 2026-12-06. Public routes, unauthenticated owner boundary, owner sign-in, authenticated owner overview, plan creation/update, staff onboarding, reviewer permissions and disabled-account revocation passed live tests on 2026-12-08. The user added the site domain to Firebase Auth Authorized domains; direct action-link generation then passed. Contributor signup, verification, submission, approval/rejection, dashboard, archive, leaderboard XP, and deletion also passed live tests with temporary data. Preview has not been configured.
- Full Cloudflare security-audit-skill execution requires an OS-enforced offline sandbox and independent verifier agents; the current host has not demonstrated those controls. See the separate audit report.
- Anonymous analytics writes can incur Firestore cost. Configure a Vercel Firewall rate rule or aggregate server-side before a high-traffic launch. The Vercel connector could not read this project's firewall settings and the CLI was not installed during this review; reconnect with firewall access to configure it.
- Audit retention, external export and alerting still need operational setup. The source commits the main data changes and audit events together, but the Firebase project administrators can edit both.
- Existing Google Drive links are syntactically checked; availability, ownership, safe content, and public sharing still require reviewer verification.

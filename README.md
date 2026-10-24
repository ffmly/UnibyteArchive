# Unibyte Archive

Production-oriented Next.js archive for LMD and engineering exams. Students can create a contributor account, submit a Google Drive file, follow its review status, read rejection feedback, and appear on the public honor board after approval.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill every value.
3. In Firebase Authentication, enable **Email/Password** sign-in.
4. Add `localhost` and the production domain to Authentication > Settings > Authorized domains.
5. Create the admin user in Firebase Authentication and copy its UID into `FIREBASE_ADMIN_UIDS`.
6. Deploy `firestore.rules` (or paste it in Firestore Rules) so browsers cannot access the database directly.
7. If this is a fresh Firestore project, run `npx ts-node --skip-project scripts/seed-firestore.ts` once.
8. Run `npm run dev`.

## Environment variables

Server-only values come from Firebase Console > Project settings > Service accounts:

```env
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project-id.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
FIREBASE_ADMIN_UIDS=firebase-auth-uid-1,firebase-auth-uid-2
```

Public Firebase Authentication configuration comes from Project settings > General > Your apps > Web app:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_APP_ID=1:...:web:...
```

`NEXT_PUBLIC_*` values are intentionally visible in the browser; they are identifiers, not admin secrets. Never expose `FIREBASE_PRIVATE_KEY` or a service account JSON file.

## Production deployment

Add all eight environment variables to Vercel for Production and Preview. Keep the three Admin SDK values and `FIREBASE_ADMIN_UIDS` as Secret variables. Use a separate Firebase project for untrusted preview deployments when possible.

Before release, run:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

The application stores `exams`, `submissions`, `contributorStats`, and `analytics` in Firestore. Contributor submissions are reviewed server-side; approval and leaderboard counters update in a Firestore transaction. Direct browser access to every Firestore document is denied by `firestore.rules`.

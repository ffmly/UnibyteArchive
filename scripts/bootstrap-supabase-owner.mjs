import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local', quiet: true });
if (!process.argv.includes('--apply')) throw new Error('Pass --apply to create the new owner account');
const firebaseUid = (process.env.FIREBASE_OWNER_UIDS || '').split(',')[0]?.trim();
if (!firebaseUid || !process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error('Firebase owner UID and Supabase admin configuration are required');
}
const firebaseApp = initializeApp({ credential: cert({
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
}) });
const oldOwner = await getAuth(firebaseApp).getUser(firebaseUid);
if (!oldOwner.email) throw new Error('Firebase owner has no email');
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
let user = null;
for (let page = 1; page <= 100; page++) {
  const result = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (result.error) throw result.error;
  user = result.data.users.find((item) => item.email?.toLowerCase() === oldOwner.email.toLowerCase()) || null;
  if (user || result.data.users.length < 1000) break;
}
if (!user) {
  const result = await supabase.auth.admin.createUser({ email: oldOwner.email,
    password: randomBytes(48).toString('base64url'), email_confirm: false,
    user_metadata: { display_name: oldOwner.displayName || 'Owner' } });
  if (result.error || !result.data.user) throw result.error || new Error('Supabase owner creation failed');
  user = result.data.user;
}
const envFile = '.env.local';
const current = readFileSync(envFile, 'utf8');
const line = `SUPABASE_OWNER_USER_IDS=${user.id}`;
const updated = /^SUPABASE_OWNER_USER_IDS=.*$/m.test(current)
  ? current.replace(/^SUPABASE_OWNER_USER_IDS=.*$/m, line)
  : `${current.trimEnd()}\n${line}\n`;
writeFileSync(envFile, updated);
const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL || 'https://archive.unibyteclub.tech'}/auth/callback?next=/auth/reset-password`;
const link = await supabase.auth.admin.generateLink({ type: 'magiclink', email: oldOwner.email,
  options: { redirectTo } });
if (link.error || !link.data.properties?.action_link) throw link.error || new Error('Could not create owner verification link');
mkdirSync('tmp', { recursive: true });
writeFileSync('tmp/owner-onboarding-link.txt', `${link.data.properties.action_link}\n`, { mode: 0o600 });
console.log(JSON.stringify({ ownerUid: user.id, emailConfirmed: Boolean(user.email_confirmed_at),
  onboardingLinkFile: 'tmp/owner-onboarding-link.txt' }));

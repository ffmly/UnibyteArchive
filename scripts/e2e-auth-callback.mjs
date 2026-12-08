import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright-core';

dotenv.config({ path: '.env.local', quiet: true });
if (!process.argv.includes('--apply')) throw new Error('Pass --apply to test real Supabase Auth links');
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const email = `codex-browser-${randomBytes(5).toString('hex')}@example.invalid`;
const oldPassword = randomBytes(24).toString('base64url');
const newPassword = randomBytes(24).toString('base64url');
const mode = process.argv.includes('--recovery') ? 'recovery' : 'magiclink';
let userId, server, browser;
try {
  const created = await admin.auth.admin.createUser({ email, password: oldPassword, email_confirm: mode === 'recovery' });
  if (created.error) throw created.error;
  userId = created.data.user.id;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3301'], {
    env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let log = '';
  server.stdout.on('data', (part) => { log += part.toString(); });
  server.stderr.on('data', (part) => { log += part.toString(); });
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch('http://127.0.0.1:3301/auth/callback')).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (server.exitCode !== null) throw new Error(`Next server failed: ${log.slice(-1000)}`);
  const link = await admin.auth.admin.generateLink({ type: mode, email,
    options: { redirectTo: 'https://archive.unibyteclub.tech/auth/callback?next=/auth/reset-password' } });
  if (link.error) throw link.error;
  const verified = await fetch(link.data.properties.action_link, { redirect: 'manual' });
  if (verified.status !== 303) throw new Error(`Supabase verification returned ${verified.status}`);
  const local = new URL(verified.headers.get('location'));
  local.protocol = 'http:';
  local.host = '127.0.0.1:3301';
  browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  const page = await browser.newPage();
  await page.goto(local.toString(), { waitUntil: 'networkidle' });
  await page.waitForURL('**/auth/reset-password', { timeout: 20000 });
  await page.getByLabel('New password').fill(newPassword);
  await page.getByRole('button', { name: 'Save password' }).click();
  await page.getByText('Password saved.', { exact: false }).waitFor({ timeout: 20000 });
  const appSession = await page.request.get('http://127.0.0.1:3301/api/session');
  const appSessionData = await appSession.json();
  if (!appSessionData.authenticated || appSessionData.user?.email !== email) {
    throw new Error('Next.js did not receive the Supabase browser session');
  }
  const user = await admin.auth.admin.getUserById(userId);
  if (user.error || !user.data.user.email_confirmed_at) throw new Error('Email was not confirmed');
  const login = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const signedIn = await login.auth.signInWithPassword({ email, password: newPassword });
  if (signedIn.error) throw signedIn.error;
  console.log(`PASS browser ${mode} callback, email confirmation and password setup`);
} finally {
  if (browser) await browser.close();
  if (server) { server.kill(); await new Promise((resolve) => setTimeout(resolve, 1000)); }
  if (userId) await admin.auth.admin.deleteUser(userId);
}

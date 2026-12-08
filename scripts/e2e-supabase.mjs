import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { PDFDocument } from 'pdf-lib';

dotenv.config({ path: '.env.local', quiet: true });
if (!process.argv.includes('--apply')) throw new Error('Pass --apply to run E2E checks against the configured Supabase project');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });
const testRun = randomBytes(5).toString('hex');
const password = randomBytes(24).toString('base64url');
const base = 'http://127.0.0.1:3300';
const created = [];
const submissions = [];
let planId = null, server, ownerId = null;

async function createUser(kind) {
  const email = `codex-${kind}-${testRun}@example.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true,
    user_metadata: { display_name: `Codex ${kind}` } });
  if (error) throw error;
  created.push(data.user.id);
  return { id: data.user.id, email };
}

async function login(email) {
  let cookies = [];
  const auth = createServerClient(url, publicKey, { cookies: {
    getAll: () => cookies,
    setAll: (items) => { for (const item of items) {
      cookies = cookies.filter((cookie) => cookie.name !== item.name);
      cookies.push(item);
    } },
  } });
  const { error } = await auth.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return () => cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

async function call(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(base + path, { method,
    headers: { ...(cookie ? { Cookie: cookie() } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const type = response.headers.get('content-type') || '';
  return { status: response.status, data: type.includes('json') ? await response.json() : await response.arrayBuffer(),
    type };
}
function assert(result, status, label) {
  if (result.status !== status) throw new Error(`${label}: expected ${status}, got ${result.status}: ${JSON.stringify(result.data).slice(0,500)}`);
  console.log('PASS', label);
}

try {
  const owner = await createUser('owner');
  ownerId = owner.id;
  const contributor = await createUser('contributor');
  const contributor2 = await createUser('contributor2');
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3300'], {
    env: { ...process.env, SUPABASE_OWNER_USER_IDS: `${owner.id},${process.env.SUPABASE_OWNER_USER_IDS || ''}` },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let log = '';
  server.stdout.on('data', (part) => { log += part.toString(); });
  server.stderr.on('data', (part) => { log += part.toString(); });
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(base + '/api/exams')).ok) break; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (server.exitCode !== null) throw new Error(`Next server exited: ${log.slice(-1000)}`);
  const ownerCookie = await login(owner.email);
  const contributorCookie = await login(contributor.email);
  const contributor2Cookie = await login(contributor2.email);
  assert(await call('/api/auth', { cookie: ownerCookie }), 200, 'owner session');
  assert(await call('/api/owner/overview', { cookie: ownerCookie }), 200, 'owner overview');
  assert(await call('/api/owner/overview', { cookie: contributorCookie }), 403, 'contributor denied owner');
  const archive = await call('/api/exams');
  assert(archive, 200, 'public archive');
  if (archive.data.length !== 52) throw new Error('Archive count mismatch');
  const subject = archive.data[0];
  const staff = await call('/api/owner/staff', { method: 'POST', cookie: ownerCookie,
    body: { name: 'Codex Reviewer', email: `codex-reviewer-${testRun}@example.invalid`, role: 'reviewer' } });
  assert(staff, 200, 'owner creates reviewer');
  created.push(staff.data.uid);
  const pdf = await call('/api/owner/staff/pdf', { method: 'POST', cookie: ownerCookie,
    body: { uid: staff.data.uid, onboardingLink: staff.data.passwordResetLink } });
  assert(pdf, 200, 'owner generates staff PDF');
  if ((await PDFDocument.load(pdf.data)).getPageCount() !== 3) throw new Error('PDF does not have three pages');
  const pdfDenied = await call('/api/owner/staff/pdf', { method: 'POST', cookie: contributorCookie,
    body: { uid: staff.data.uid } });
  assert(pdfDenied, 403, 'contributor denied staff PDF');
  const change = await admin.auth.admin.updateUserById(staff.data.uid, { password });
  if (change.error) throw change.error;
  const reviewerCookie = await login(`codex-reviewer-${testRun}@example.invalid`);
  assert(await call('/api/admin/submissions', { cookie: reviewerCookie }), 200, 'reviewer submissions');
  const startsAt = new Date(Date.now() + 3600_000).toISOString();
  const plan = await call('/api/owner/plans', { method: 'POST', cookie: ownerCookie,
    body: { title: 'Codex E2E plan', description: 'Temporary test plan', startAt: startsAt, endAt: startsAt, assigneeUid: staff.data.uid } });
  assert(plan, 201, 'owner creates plan'); planId = plan.data.id;
  assert(await call('/api/owner/plans', { method: 'PATCH', cookie: ownerCookie,
    body: { id: planId, status: 'done' } }), 200, 'owner updates plan');
  for (const [index, cookie] of [contributorCookie, contributor2Cookie].entries()) {
    const driveId = `CodexE2E${testRun}${index}`;
    const submission = await call('/api/submissions', { method: 'POST', cookie,
      body: { system: subject.system, academicYear: subject.year, semester: subject.semester,
        moduleName: subject.module, examYear: '2025', university: 'Test University',
        driveUrl: `https://drive.google.com/file/d/${driveId}/view`, contributorName: `Codex Tester ${index}` } });
    assert(submission, 201, `contributor ${index} submits`);
    submissions.push(submission.data.id);
  }
  assert(await call('/api/admin/submissions', { method: 'PATCH', cookie: reviewerCookie,
    body: { id: submissions[0], decision: 'approved' } }), 200, 'reviewer approves');
  assert(await call('/api/admin/submissions', { method: 'PATCH', cookie: reviewerCookie,
    body: { id: submissions[1], decision: 'rejected', rejectionReason: 'Wrong exam year for selected module.' } }), 200, 'reviewer rejects with reason');
  const dashboard = await call('/api/submissions', { cookie: contributor2Cookie });
  assert(dashboard, 200, 'contributor dashboard');
  if (dashboard.data.submissions[0].rejectionReason !== 'Wrong exam year for selected module.') throw new Error('Missing rejection reason');
  const leaderboard = await call('/api/leaderboard');
  assert(leaderboard, 200, 'leaderboard');
  if (!leaderboard.data.find((entry) => entry.uid === contributor.id && entry.approvedCount === 1)) throw new Error('Leaderboard update missing');
  assert(await call('/api/owner/staff', { method: 'PATCH', cookie: ownerCookie,
    body: { uid: staff.data.uid, role: 'reviewer', active: false } }), 200, 'owner disables reviewer');
  assert(await call('/api/admin/submissions', { cookie: reviewerCookie }), 401, 'disabled reviewer denied');
  console.log('E2E completed successfully');
} finally {
  for (const id of submissions) {
    if (ownerId) await admin.rpc('delete_contribution', {
      p_actor_id: ownerId, p_actor_email: '', p_submission_id: id,
    });
  }
  if (planId) await admin.from('owner_plans').delete().eq('id', planId);
  for (const id of created.reverse()) await admin.auth.admin.deleteUser(id);
  if (server) { server.kill(); await new Promise((resolve) => setTimeout(resolve, 1000)); }
}

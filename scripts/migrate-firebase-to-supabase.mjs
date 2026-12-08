import dotenv from 'dotenv';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local', quiet: true });

const apply = process.argv.includes('--apply');
const requiredFirebase = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
for (const key of requiredFirebase) {
  if (!process.env[key]) throw new Error(`Missing ${key}`);
}

const app = initializeApp({ credential: cert({
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
}) });
const firebase = getFirestore(app);
const collections = ['exams', 'submissions', 'contributorStats', 'staff', 'ownerPlans', 'auditLogs', 'analytics'];
const source = Object.fromEntries(await Promise.all(collections.map(async (collection) => {
  const snapshot = await firebase.collection(collection).get();
  return [collection, snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))];
})));
const examCount = source.exams.reduce((count, module) => count + (Array.isArray(module.exams) ? module.exams.length : 0), 0);
console.log('Firebase inventory:', Object.fromEntries(collections.map((key) => [key, source[key].length])), 'embeddedExams:', examCount);

const moduleKey = (system, year, semester, name) => [system, year, semester, name].join('\u0000');
const moduleKeys = new Set(source.exams.map((item) => moduleKey(item.system, item.year, item.semester, item.module)));
const orphanSubmissions = source.submissions.filter((item) => !moduleKeys.has(moduleKey(item.system, item.academicYear, item.semester, item.moduleName)));
if (orphanSubmissions.length) throw new Error(`${orphanSubmissions.length} submissions refer to missing modules; resolve before migration`);
if (source.staff.length) throw new Error('Legacy staff rows exist; create new Supabase Auth accounts and assign roles manually before cutover');

if (!apply) {
  console.log('Dry run complete. No Supabase writes. Pass --apply after configuring the target project and applying the schema.');
  process.exit(0);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseSecret) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required for --apply');
const supabase = createClient(supabaseUrl, supabaseSecret, { auth: { autoRefreshToken: false, persistSession: false } });
const iso = (value) => Number(value) > 0 ? new Date(Number(value)).toISOString() : new Date().toISOString();
const nullableIso = (value) => Number(value) > 0 ? new Date(Number(value)).toISOString() : null;
const upsert = async (table, rows, onConflict) => {
  if (!rows.length) return [];
  const { data, error } = await supabase.from(table).upsert(rows, { onConflict }).select();
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`${table}: ${data.length} rows upserted`);
  return data;
};

const migratedModules = await upsert('archive_modules', source.exams.map((item) => ({
  legacy_firebase_id: item.id,
  system: item.system,
  academic_year: item.year,
  semester: item.semester,
  name: item.module,
  created_at: iso(item.createdAt),
})), 'legacy_firebase_id');
const byLegacyId = new Map(migratedModules.map((item) => [item.legacy_firebase_id, item.id]));
const byKey = new Map(source.exams.map((item) => [moduleKey(item.system, item.year, item.semester, item.module), byLegacyId.get(item.id)]));

await upsert('archive_exams', source.exams.flatMap((module) => (module.exams || []).map((exam) => ({
  module_id: byLegacyId.get(module.id),
  exam_year: String(exam.year || ''),
  university: String(exam.university || ''),
  drive_id: String(exam.drive_id || ''),
  contributor_name: exam.contributorName || null,
  legacy_contributor_uid: exam.contributorUid || null,
}))), 'module_id,drive_id');

await upsert('legacy_contributor_stats', source.contributorStats.map((item) => ({
  firebase_uid: item.id,
  display_name: item.displayName || 'Contributor',
  submitted_count: Number(item.submittedCount || 0),
  approved_count: Number(item.approvedCount || 0),
  rejected_count: Number(item.rejectedCount || 0),
  last_submitted_at: nullableIso(item.lastSubmittedAt),
  updated_at: nullableIso(item.updatedAt),
})), 'firebase_uid');

await upsert('submissions', source.submissions.map((item) => ({
  legacy_firebase_id: item.id,
  legacy_contributor_uid: item.contributorUid || null,
  contributor_name: item.contributorName || 'Contributor',
  contributor_email: item.contributorEmail || null,
  module_id: byKey.get(moduleKey(item.system, item.academicYear, item.semester, item.moduleName)),
  system: item.system,
  academic_year: item.academicYear,
  semester: item.semester,
  module_name: item.moduleName,
  exam_year: item.examYear,
  university: item.university,
  drive_id: item.driveId,
  status: item.status || 'pending',
  rejection_reason: item.rejectionReason || null,
  legacy_reviewer_uid: item.reviewedBy || null,
  created_at: iso(item.createdAt),
  updated_at: iso(item.updatedAt),
  reviewed_at: nullableIso(item.reviewedAt),
})), 'legacy_firebase_id');

await upsert('owner_plans', source.ownerPlans.map((item) => ({
  legacy_firebase_id: item.id,
  title: item.title,
  description: item.description || '',
  legacy_assignee_uid: item.assigneeUid || null,
  starts_at: iso(item.startAt),
  ends_at: iso(item.endAt || item.startAt),
  status: item.status || 'planned',
  legacy_creator_uid: item.createdBy || null,
  created_at: iso(item.createdAt),
  updated_at: iso(item.updatedAt),
})), 'legacy_firebase_id');

await upsert('audit_events', source.auditLogs.map((item) => ({
  id: item.id,
  legacy_actor_uid: item.actorUid || null,
  actor_email: item.actorEmail || null,
  action: item.action,
  target_type: item.targetType,
  target_id: item.targetId || '',
  result: item.result || 'success',
  metadata: item.metadata || {},
  ip_hash: item.ipHash || null,
  user_agent: item.userAgent || null,
  request_id: item.requestId || null,
  created_at: iso(item.createdAt),
})), 'id');

await upsert('page_views', source.analytics.map((item) => ({
  pathname: item.pathname || item.id,
  view_count: Number(item.count || 0),
  updated_at: iso(item.updatedAt),
})), 'pathname');

for (const [table, expected] of [
  ['archive_modules', source.exams.length], ['archive_exams', examCount],
  ['legacy_contributor_stats', source.contributorStats.length], ['submissions', source.submissions.length],
  ['owner_plans', source.ownerPlans.length], ['audit_events', source.auditLogs.length], ['page_views', source.analytics.length],
]) {
  const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
  if (error || count !== expected) throw new Error(`${table} count mismatch: expected ${expected}, got ${count}, error ${error?.message || 'none'}`);
}
console.log('Migration verified by row counts. Firebase data was not modified.');

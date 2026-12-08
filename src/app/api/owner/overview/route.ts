import { NextResponse } from 'next/server';
import { requireSupabaseOwner } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { viewSubmission } from '@/lib/supabase/mappers';

const timestamp = (value: string | null) => value ? Date.parse(value) : null;

export async function GET() {
  if (!(await requireSupabaseOwner())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const admin = createAdminSupabase();
    const [modules, exams, profiles, submissions, pending, approved, rejected, staff, logs, plans, views, recent] = await Promise.all([
      admin.from('archive_modules').select('*', { count: 'exact', head: true }),
      admin.from('archive_exams').select('*', { count: 'exact', head: true }),
      admin.from('contributor_profiles').select('*', { count: 'exact', head: true }),
      admin.from('submissions').select('*', { count: 'exact', head: true }),
      admin.from('submissions').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
      admin.from('submissions').select('*', { count: 'exact', head: true }).eq('status', 'approved'),
      admin.from('submissions').select('*', { count: 'exact', head: true }).eq('status', 'rejected'),
      admin.from('staff_accounts').select('*').order('created_at', { ascending: false }).limit(500),
      admin.from('audit_events').select('*').order('created_at', { ascending: false }).limit(100),
      admin.from('owner_plans').select('*').order('starts_at', { ascending: true }).limit(200),
      admin.from('page_views').select('view_count').limit(1000),
      admin.from('submissions').select('*').order('created_at', { ascending: false }).limit(25),
    ]);
    for (const result of [modules, exams, profiles, submissions, pending, approved, rejected, staff, logs, plans, views, recent]) {
      if (result.error) throw result.error;
    }
    return NextResponse.json({
      counts: { modules: modules.count || 0, exams: exams.count || 0, contributors: profiles.count || 0,
        staff: (staff.data || []).filter((row) => row.active).length, submissions: submissions.count || 0,
        views: (views.data || []).reduce((sum, row) => sum + Number(row.view_count || 0), 0),
        pending: pending.count || 0, approved: approved.count || 0, rejected: rejected.count || 0 },
      staff: (staff.data || []).map((row) => ({ uid: row.user_id, email: row.email, name: row.name,
        role: row.role, active: row.active, lastLoginAt: timestamp(row.last_login_at) })),
      logs: (logs.data || []).map((row) => ({ id: row.id, actorUid: row.actor_user_id || row.legacy_actor_uid,
        actorEmail: row.actor_email, action: row.action, targetType: row.target_type,
        targetId: row.target_id, result: row.result, createdAt: timestamp(row.created_at), metadata: row.metadata })),
      plans: (plans.data || []).map((row) => ({ id: row.id, title: row.title, description: row.description,
        assigneeUid: row.assignee_user_id, startAt: timestamp(row.starts_at), endAt: timestamp(row.ends_at), status: row.status })),
      recentSubmissions: (recent.data || []).map((row) => viewSubmission(row)),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Owner overview failed', error);
    return NextResponse.json({ error: 'Overview unavailable' }, { status: 500 });
  }
}

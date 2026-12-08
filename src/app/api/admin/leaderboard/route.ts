import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { getContributorLevel, xpFromApproved } from '@/lib/contributor-rewards';
import { cleanText } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  if (!(await requireSupabaseStaff(['owner', 'admin']))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { data, error } = await createAdminSupabase().from('contributor_profiles').select('*')
      .order('approved_count', { ascending: false }).limit(500);
    if (error) throw error;
    return NextResponse.json((data || []).map((row) => {
      const approvedCount = Number(row.approved_count || 0), xp = xpFromApproved(approvedCount);
      return {
        uid: row.user_id, displayName: row.display_name, approvedCount,
        submittedCount: row.submitted_count, rejectedCount: row.rejected_count,
        lastSubmittedAt: row.last_submitted_at ? Date.parse(row.last_submitted_at) : null,
        updatedAt: row.updated_at ? Date.parse(row.updated_at) : null,
        xp, level: getContributorLevel(xp),
      };
    }), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Admin leaderboard read failed', error);
    return NextResponse.json({ error: 'Failed to load leaderboard' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const action = cleanText(body.action, 30);
    const admin = createAdminSupabase();
    const actor = { p_actor_id: staff.user.id, p_actor_email: staff.user.email || '' };
    if (action === 'reset_user') {
      const uid = cleanText(body.uid, 100);
      if (!uid) return NextResponse.json({ error: 'User UID is required' }, { status: 400 });
      const { error } = await admin.rpc('reset_contributor_score', { ...actor, p_user_id: uid });
      if (error?.message?.includes('CONTRIBUTOR_NOT_FOUND')) return NextResponse.json({ error: 'Contributor not found' }, { status: 404 });
      if (error) throw error;
      revalidatePath('/leaderboard');
      return NextResponse.json({ success: true, message: 'Contributor score reset.' });
    }
    const rpc = action === 'clear' ? 'clear_leaderboard' : action === 'recalculate' ? 'recalculate_leaderboard' : null;
    if (!rpc) return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    const { error } = await admin.rpc(rpc, actor);
    if (error) throw error;
    revalidatePath('/leaderboard');
    return NextResponse.json({ success: true, message: action === 'clear' ? 'Leaderboard cleared.' : 'Leaderboard recalculated.' });
  } catch (error) {
    console.error('Leaderboard action failed', error);
    return NextResponse.json({ error: 'Operation failed' }, { status: 500 });
  }
}

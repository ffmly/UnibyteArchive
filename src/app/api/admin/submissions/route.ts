import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { viewSubmission } from '@/lib/supabase/mappers';
import { cleanText } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET(request: Request) {
  if (!(await requireSupabaseStaff(['owner', 'admin', 'reviewer']))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const status = new URL(request.url).searchParams.get('status');
    let query = createAdminSupabase().from('submissions').select('*').order('created_at', { ascending: false }).limit(250);
    if (status && ['pending', 'approved', 'rejected'].includes(status)) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json((data || []).map(viewSubmission), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Submission review list failed', error);
    return NextResponse.json({ error: 'Failed to load submissions' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin', 'reviewer']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const id = cleanText(body.id, 100), decision = cleanText(body.decision, 20);
    const rejectionReason = cleanText(body.rejectionReason, 500);
    if (!id || !['approved', 'rejected'].includes(decision)) return NextResponse.json({ error: 'Invalid review decision' }, { status: 400 });
    if (decision === 'rejected' && rejectionReason.length < 5) return NextResponse.json({ error: 'A clear rejection reason is required' }, { status: 400 });
    const { error } = await createAdminSupabase().rpc('review_contribution', {
      p_reviewer_id: staff.user.id, p_reviewer_email: staff.user.email || '',
      p_submission_id: id, p_decision: decision, p_rejection_reason: decision === 'rejected' ? rejectionReason : null,
    });
    if (error?.message?.includes('SUBMISSION_NOT_FOUND')) return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    if (error?.message?.includes('ALREADY_REVIEWED')) return NextResponse.json({ error: 'Submission was already reviewed' }, { status: 409 });
    if (error?.message?.includes('MODULE_NOT_FOUND')) return NextResponse.json({ error: 'The selected module no longer exists' }, { status: 409 });
    if (error) throw error;
    revalidatePath('/', 'layout'); revalidatePath('/leaderboard');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Submission review failed', error);
    return NextResponse.json({ error: 'Failed to review submission' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { id } = await request.json();
    if (typeof id !== 'string' || !id) return NextResponse.json({ error: 'Missing submission ID' }, { status: 400 });
    const { error } = await createAdminSupabase().rpc('delete_contribution', {
      p_actor_id: staff.user.id, p_actor_email: staff.user.email || '', p_submission_id: id,
    });
    if (error?.message?.includes('SUBMISSION_NOT_FOUND')) return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    if (error) throw error;
    revalidatePath('/', 'layout'); revalidatePath('/leaderboard');
    return NextResponse.json({ success: true, message: 'Submission deleted' });
  } catch (error) {
    console.error('Submission deletion failed', error);
    return NextResponse.json({ error: 'Failed to delete submission' }, { status: 500 });
  }
}

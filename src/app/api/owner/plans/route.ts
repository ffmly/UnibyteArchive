import { NextResponse } from 'next/server';
import { requireSupabaseOwner } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { cleanText } from '@/lib/submissions';

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireSupabaseOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const title = cleanText(body.title, 160), description = cleanText(body.description, 1000);
    const assigneeUid = cleanText(body.assigneeUid, 100);
    const startAt = Date.parse(body.startAt), endAt = body.endAt ? Date.parse(body.endAt) : startAt;
    if (!title || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt < startAt) {
      return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
    }
    if (assigneeUid) {
      const { data, error } = await createAdminSupabase().from('staff_accounts').select('user_id')
        .eq('user_id', assigneeUid).eq('active', true).maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: 'Responsible staff member not found' }, { status: 400 });
    }
    const { data, error } = await createAdminSupabase().rpc('create_owner_plan', {
      p_actor_id: owner.user.id, p_actor_email: owner.user.email || '', p_title: title,
      p_description: description, p_assignee_id: assigneeUid || null,
      p_starts_at: new Date(startAt).toISOString(), p_ends_at: new Date(endAt).toISOString(),
    });
    if (error) throw error;
    return NextResponse.json({ id: data }, { status: 201 });
  } catch (error) {
    console.error('Plan creation failed', error);
    return NextResponse.json({ error: 'Could not create plan' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireSupabaseOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const id = cleanText(body.id, 100), status = cleanText(body.status, 20);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !['planned', 'in_progress', 'done', 'cancelled'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    const { error } = await createAdminSupabase().rpc('change_owner_plan_status', {
      p_actor_id: owner.user.id, p_actor_email: owner.user.email || '', p_plan_id: id, p_status: status,
    });
    if (error?.message?.includes('PLAN_NOT_FOUND')) return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Plan update failed', error);
    return NextResponse.json({ error: 'Could not update plan' }, { status: 500 });
  }
}

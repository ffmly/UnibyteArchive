import { NextResponse } from 'next/server';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { createServerSupabase } from '@/lib/supabase/server';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  const staff = await requireSupabaseStaff();
  return NextResponse.json({ authenticated: Boolean(staff), role: staff?.role || null, isOwner: staff?.role === 'owner' },
    { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff();
  if (!staff) return NextResponse.json({ error: 'This account has no active staff access' }, { status: 403 });
  const admin = createAdminSupabase();
  const { error: auditError } = await admin.from('audit_events').insert({
    actor_user_id: staff.user.id,
    actor_email: staff.user.email || null,
    action: 'auth.staff_login',
    target_type: 'session',
    target_id: staff.user.id,
  });
  if (auditError) return NextResponse.json({ error: 'Could not record staff login' }, { status: 500 });
  if (staff.role !== 'owner') {
    await admin.from('staff_accounts').update({ last_login_at: new Date().toISOString() }).eq('user_id', staff.user.id);
  }
  return NextResponse.json({ success: true, role: staff.role });
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff();
  if (staff) {
    await createAdminSupabase().from('audit_events').insert({
      actor_user_id: staff.user.id,
      actor_email: staff.user.email || null,
      action: 'auth.staff_logout',
      target_type: 'session',
      target_id: staff.user.id,
    });
  }
  const client = await createServerSupabase();
  const { error } = await client.auth.signOut();
  if (error) return NextResponse.json({ error: 'Could not sign out' }, { status: 500 });
  return NextResponse.json({ success: true });
}

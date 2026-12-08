import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireSupabaseOwner } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { cleanText } from '@/lib/submissions';

const roles = ['admin', 'reviewer', 'operations'];
const ownerIds = () => (process.env.SUPABASE_OWNER_USER_IDS || '').split(',').map((id) => id.trim());

async function findUserByEmail(email: string) {
  const admin = createAdminSupabase();
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((item) => item.email?.toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
  throw new Error('User search limit reached');
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireSupabaseOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const email = cleanText(body.email, 254).toLowerCase();
    const name = cleanText(body.name, 100);
    const role = cleanText(body.role, 20);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !roles.includes(role)) {
      return NextResponse.json({ error: 'Valid name, email and role required' }, { status: 400 });
    }
    const admin = createAdminSupabase();
    let user = await findUserByEmail(email);
    let created = false;
    if (!user) {
      const result = await admin.auth.admin.createUser({ email, password: randomBytes(48).toString('base64url'),
        email_confirm: true, user_metadata: { display_name: name } });
      if (result.error || !result.data.user) throw result.error || new Error('User creation failed');
      user = result.data.user;
      created = true;
    }
    if (ownerIds().includes(user.id)) return NextResponse.json({ error: 'Protected owner account' }, { status: 409 });
    const { error } = await admin.rpc('upsert_staff_account', { p_actor_id: owner.user.id,
      p_actor_email: owner.user.email || '', p_user_id: user.id, p_email: email, p_name: name,
      p_role: role, p_active: true, p_created: created });
    if (error) throw error;
    const redirectTo = new URL('/auth/callback?next=/auth/reset-password', process.env.NEXT_PUBLIC_APP_URL || request.url).toString();
    const link = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
    if (link.error || !link.data.properties?.action_link) throw link.error || new Error('Onboarding link failed');
    return NextResponse.json({ uid: user.id, created, passwordResetLink: link.data.properties.action_link,
      verificationLink: null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Staff creation failed', error);
    return NextResponse.json({ error: 'Could not create staff account' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireSupabaseOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const uid = cleanText(body.uid, 100), role = cleanText(body.role, 20);
    if (!/^[0-9a-f-]{36}$/i.test(uid) || uid === owner.user.id || ownerIds().includes(uid)) {
      return NextResponse.json({ error: 'Protected account' }, { status: 403 });
    }
    if (!roles.includes(role) || typeof body.active !== 'boolean') {
      return NextResponse.json({ error: 'Invalid role or state' }, { status: 400 });
    }
    const { error } = await createAdminSupabase().rpc('change_staff_account', { p_actor_id: owner.user.id,
      p_actor_email: owner.user.email || '', p_user_id: uid, p_role: role, p_active: body.active });
    if (error?.message?.includes('STAFF_NOT_FOUND')) return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Staff update failed', error);
    return NextResponse.json({ error: 'Could not update staff' }, { status: 500 });
  }
}

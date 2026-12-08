import { NextResponse } from 'next/server';
import { getSupabaseUser, requireSupabaseStaff } from '@/lib/supabase/access';
import { createServerSupabase } from '@/lib/supabase/server';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ authenticated: false }, { headers: { 'Cache-Control': 'no-store' } });
  const staff = await requireSupabaseStaff();
  return NextResponse.json({
    authenticated: true,
    user: {
      uid: user.id,
      email: user.email || '',
      name: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Contributor',
      emailVerified: Boolean(user.email_confirmed_at),
      isAdmin: staff?.role === 'owner' || staff?.role === 'admin',
      isOwner: staff?.role === 'owner',
      staffRole: staff?.role || null,
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  return NextResponse.json({ success: true, emailVerified: Boolean(user.email_confirmed_at) });
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const client = await createServerSupabase();
  const { error } = await client.auth.signOut();
  if (error) return NextResponse.json({ error: 'Could not sign out' }, { status: 500 });
  return NextResponse.json({ success: true });
}

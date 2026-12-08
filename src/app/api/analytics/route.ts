import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  if (!(await requireSupabaseStaff(['owner', 'admin', 'operations']))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { data, error } = await createAdminSupabase().from('page_views').select('pathname,view_count').limit(1000);
    if (error) throw error;
    return NextResponse.json(Object.fromEntries((data || []).map((row) => [row.pathname, Number(row.view_count)])),
      { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Failed to read analytics', error);
    return NextResponse.json({ error: 'Failed to read analytics' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  try {
    const { pathname } = await request.json();
    if (typeof pathname !== 'string' || pathname.length > 300 || !pathname.startsWith('/') ||
      pathname.startsWith('//') || pathname.startsWith('/admin') || pathname.startsWith('/owner') ||
      pathname.startsWith('/api') || pathname.startsWith('/images')) {
      return NextResponse.json({ ignored: true });
    }
    const { error } = await createAdminSupabase().rpc('increment_page_view', { p_pathname: pathname === '/' ? 'Home' : pathname });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to track page view', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

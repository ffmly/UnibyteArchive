import { NextResponse } from 'next/server';
import { requireSupabaseOwner } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { makeStaffHandbookPdf } from '@/lib/staff-handbook-pdf';

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  if (!(await requireSupabaseOwner())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const uid = typeof body.uid === 'string' ? body.uid : '';
    if (!/^[0-9a-f-]{36}$/i.test(uid)) return NextResponse.json({ error: 'Invalid account' }, { status: 400 });
    const { data, error } = await createAdminSupabase().from('staff_accounts').select('user_id,name,email,role')
      .eq('user_id', uid).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Staff account not found' }, { status: 404 });
    const onboardingLink = typeof body.onboardingLink === 'string' && body.onboardingLink.length < 2000 &&
      body.onboardingLink.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify?`)
      ? body.onboardingLink : undefined;
    const pdf = await makeStaffHandbookPdf({ name: data.name, email: data.email, role: data.role,
      uid: data.user_id, onboardingLink });
    return new NextResponse(Buffer.from(pdf), { headers: {
      'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="unibyte-staff-${uid}.pdf"`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) {
    console.error('Staff PDF generation failed', error);
    return NextResponse.json({ error: 'Could not generate PDF' }, { status: 500 });
  }
}

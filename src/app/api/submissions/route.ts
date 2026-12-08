import { NextResponse } from 'next/server';
import { getSupabaseUser } from '@/lib/supabase/access';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { viewSubmission } from '@/lib/supabase/mappers';
import { cleanText, extractGoogleDriveId } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const admin = createAdminSupabase();
    const [submissions, profile] = await Promise.all([
      admin.from('submissions').select('*').eq('contributor_user_id', user.id).order('created_at', { ascending: false }).limit(250),
      admin.from('contributor_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    ]);
    if (submissions.error) throw submissions.error;
    if (profile.error) throw profile.error;
    return NextResponse.json({
      submissions: (submissions.data || []).map(viewSubmission),
      stats: {
        submittedCount: profile.data?.submitted_count || 0,
        approvedCount: profile.data?.approved_count || 0,
        rejectedCount: profile.data?.rejected_count || 0,
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Contributor dashboard failed', error);
    return NextResponse.json({ error: 'Failed to load dashboard' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!user.email_confirmed_at) return NextResponse.json({ error: 'Verify your email before submitting' }, { status: 403 });
  try {
    const body = await request.json();
    const system = cleanText(body.system, 10), academicYear = cleanText(body.academicYear, 50);
    const semester = cleanText(body.semester, 10), moduleName = cleanText(body.moduleName, 120);
    const examYear = cleanText(body.examYear, 20), university = cleanText(body.university, 160);
    const contributorName = cleanText(body.contributorName || user.user_metadata?.display_name || user.email?.split('@')[0], 60);
    const driveId = extractGoogleDriveId(body.driveUrl);
    if (!['LMD', 'ING'].includes(system) || !academicYear || !semester || !moduleName || !examYear || !university || !contributorName || !driveId) {
      return NextResponse.json({ error: 'Please provide valid values and a Google Drive file link' }, { status: 400 });
    }
    const admin = createAdminSupabase();
    const { data: module, error: findError } = await admin.from('archive_modules').select('id')
      .eq('system', system).eq('academic_year', academicYear).eq('semester', semester).eq('name', moduleName).maybeSingle();
    if (findError) throw findError;
    if (!module) return NextResponse.json({ error: 'The selected module no longer exists' }, { status: 404 });
    const { data: id, error } = await admin.rpc('submit_contribution', {
      p_user_id: user.id, p_email: user.email || '', p_name: contributorName,
      p_module_id: module.id, p_exam_year: examYear, p_university: university, p_drive_id: driveId,
    });
    if (error?.message?.includes('RATE_LIMITED')) return NextResponse.json({ error: 'Please wait 30 seconds before sending another file' }, { status: 429 });
    if (error?.code === '23505') return NextResponse.json({ error: 'This Drive file was already submitted' }, { status: 409 });
    if (error) throw error;
    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (error) {
    console.error('Submission creation failed', error);
    return NextResponse.json({ error: 'Failed to send submission' }, { status: 500 });
  }
}

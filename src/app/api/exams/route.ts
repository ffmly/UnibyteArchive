import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { getSupabaseArchiveData } from '@/lib/supabase/archive';
import { cleanText, extractGoogleDriveId } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
  try {
    return NextResponse.json(await getSupabaseArchiveData(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Archive read failed', error);
    return NextResponse.json({ error: 'Archive unavailable' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const system = cleanText(body.system, 10);
    const year = cleanText(body.year, 50);
    const semester = cleanText(body.semester, 10);
    const moduleName = cleanText(body.moduleName, 120);
    const examYear = cleanText(body.examYear, 20);
    const university = cleanText(body.university, 160);
    const driveId = extractGoogleDriveId(body.drive_id);
    if (!['LMD', 'ING'].includes(system) || !year || !/^S\d{1,2}$/.test(semester) || !moduleName || !examYear || !university || !driveId) {
      return NextResponse.json({ error: 'Valid module, exam year, university and Drive link required' }, { status: 400 });
    }
    const admin = createAdminSupabase();
    const { data: module, error: findError } = await admin.from('archive_modules').select('id')
      .eq('system', system).eq('academic_year', year).eq('semester', semester).eq('name', moduleName).maybeSingle();
    if (findError) throw findError;
    if (!module) return NextResponse.json({ error: 'Parent subject does not exist. Add it first.' }, { status: 404 });
    const { error } = await admin.rpc('create_archive_exam', {
      p_actor_id: staff.user.id, p_actor_email: staff.user.email || '', p_module_id: module.id,
      p_exam_year: examYear, p_university: university, p_drive_id: driveId,
    });
    if (error?.code === '23505') return NextResponse.json({ error: 'Exam already exists in this subject' }, { status: 409 });
    if (error) throw error;
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true, message: 'Exam added successfully!' });
  } catch (error) {
    console.error('Exam creation failed', error);
    return NextResponse.json({ error: 'Could not add exam' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const driveId = extractGoogleDriveId(body.drive_id);
    if (!driveId) return NextResponse.json({ error: 'Google Drive ID is required' }, { status: 400 });
    const admin = createAdminSupabase();
    const { data: exams, error: findError } = await admin.from('archive_exams').select('id,module_id').eq('drive_id', driveId);
    if (findError) throw findError;
    const system = cleanText(body.system, 10), year = cleanText(body.year, 50);
    const semester = cleanText(body.semester, 10), moduleName = cleanText(body.moduleName, 120);
    let target: (typeof exams)[number] | undefined = exams?.[0];
    if (system && year && semester && moduleName) {
      const { data: module } = await admin.from('archive_modules').select('id')
        .eq('system', system).eq('academic_year', year).eq('semester', semester).eq('name', moduleName).maybeSingle();
      target = exams.find((exam) => exam.module_id === module?.id);
    }
    if (!target || (exams && exams.length > 1 && !(system && year && semester && moduleName))) return NextResponse.json({ error: 'Exam not found or module required to disambiguate' }, { status: 404 });
    const { error } = await admin.rpc('delete_archive_exam', {
      p_actor_id: staff.user.id, p_actor_email: staff.user.email || '', p_exam_id: target.id,
    });
    if (error) throw error;
    revalidatePath('/', 'layout');
    revalidatePath('/leaderboard');
    return NextResponse.json({ success: true, message: 'Exam deleted and student leaderboard counter updated!' });
  } catch (error) {
    console.error('Exam deletion failed', error);
    return NextResponse.json({ error: 'Could not delete exam' }, { status: 500 });
  }
}

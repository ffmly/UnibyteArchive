import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { requireSupabaseStaff } from '@/lib/supabase/access';
import { cleanText } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';

function moduleFields(body: Record<string, unknown>) {
  return {
    system: cleanText(body.system, 10), year: cleanText(body.year, 50),
    semester: cleanText(body.semester, 10), moduleName: cleanText(body.moduleName, 120),
  };
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { system, year, semester, moduleName } = moduleFields(await request.json());
    if (!['LMD', 'ING'].includes(system) || !year || !/^S\d{1,2}$/.test(semester) || !moduleName) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }
    const { error } = await createAdminSupabase().rpc('create_archive_module', {
      p_actor_id: staff.user.id, p_actor_email: staff.user.email || '',
      p_system: system, p_year: year, p_semester: semester, p_name: moduleName,
    });
    if (error?.code === '23505') return NextResponse.json({ error: 'Subject already exists in this semester' }, { status: 400 });
    if (error) throw error;
    revalidatePath('/', 'layout');
    return NextResponse.json({ success: true, message: 'Subject added successfully!' });
  } catch (error) {
    console.error('Module creation failed', error);
    return NextResponse.json({ error: 'Could not add subject' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const staff = await requireSupabaseStaff(['owner', 'admin']);
  if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { system, year, semester, moduleName } = moduleFields(await request.json());
    if (!system || !year || !semester || !moduleName) return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    const admin = createAdminSupabase();
    const { data: module, error: findError } = await admin.from('archive_modules').select('id')
      .eq('system', system).eq('academic_year', year).eq('semester', semester).eq('name', moduleName).maybeSingle();
    if (findError) throw findError;
    if (!module) return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
    const { error } = await admin.rpc('delete_archive_module', {
      p_actor_id: staff.user.id, p_actor_email: staff.user.email || '', p_module_id: module.id,
    });
    if (error) throw error;
    revalidatePath('/', 'layout');
    revalidatePath('/leaderboard');
    return NextResponse.json({ success: true, message: 'Subject deleted successfully!' });
  } catch (error) {
    console.error('Module deletion failed', error);
    return NextResponse.json({ error: 'Could not delete subject' }, { status: 500 });
  }
}

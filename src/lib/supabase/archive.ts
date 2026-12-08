import { createAdminSupabase } from './admin';

export type SupabaseArchiveModule = {
  id: string;
  system: string;
  year: string;
  semester: string;
  module: string;
  exams: Array<{ year: string; university: string; drive_id: string }>;
};

export async function getSupabaseArchiveData(): Promise<SupabaseArchiveModule[]> {
  const { data, error } = await createAdminSupabase()
    .from('archive_modules')
    .select('id,system,academic_year,semester,name,archive_exams(exam_year,university,drive_id)')
    .order('created_at', { ascending: true });
  if (error) throw new Error(`Archive query failed: ${error.message}`);
  return (data || []).map((row) => ({
    id: row.id,
    system: row.system,
    year: row.academic_year,
    semester: row.semester,
    module: row.name,
    exams: (row.archive_exams || []).map((exam) => ({
      year: exam.exam_year,
      university: exam.university,
      drive_id: exam.drive_id,
    })),
  }));
}

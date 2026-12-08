import { publicDriveUrl } from '@/lib/submissions';

export function viewSubmission(row: Record<string, unknown>) {
  const driveId = String(row.drive_id || '');
  return {
    id: row.id, contributorUid: row.contributor_user_id, contributorName: row.contributor_name,
    contributorEmail: row.contributor_email, system: row.system, academicYear: row.academic_year,
    semester: row.semester, moduleName: row.module_name, examYear: row.exam_year,
    university: row.university, driveId, driveUrl: publicDriveUrl(driveId),
    status: row.status, rejectionReason: row.rejection_reason,
    createdAt: Date.parse(String(row.created_at)), updatedAt: Date.parse(String(row.updated_at)),
    reviewedAt: row.reviewed_at ? Date.parse(String(row.reviewed_at)) : undefined,
    reviewedBy: row.reviewed_by_user_id || null,
  };
}

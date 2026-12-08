import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { FieldValue, getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/submissions';
import type { Query } from 'firebase-admin/firestore';
import { buildAuditRecord } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET(request: Request) {
    if (!(await requireStaff(['owner', 'admin', 'reviewer']))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const status = new URL(request.url).searchParams.get('status');
        let query: Query = getAdminDb().collection('submissions');
        if (status && ['pending', 'approved', 'rejected'].includes(status)) {
            query = query.where('status', '==', status);
        }
        const snapshot = await query.limit(250).get();
        const submissions: Array<{ id: string; createdAt?: number } & Record<string, unknown>> = snapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as { id: string; createdAt?: number } & Record<string, unknown>))
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        return NextResponse.json(submissions);
    } catch (error) {
        console.error('Failed to load submissions for review:', error);
        return NextResponse.json({ error: 'Failed to load submissions' }, { status: 500 });
    }
}

export async function PATCH(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const staff = await requireStaff(['owner', 'admin', 'reviewer']);
    if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const reviewer = staff.user;
    try {
        const body = await request.json();
        const id = cleanText(body.id, 100);
        const decision = cleanText(body.decision, 20);
        const rejectionReason = cleanText(body.rejectionReason, 500);
        if (!id || !['approved', 'rejected'].includes(decision)) {
            return NextResponse.json({ error: 'Invalid review decision' }, { status: 400 });
        }
        if (decision === 'rejected' && rejectionReason.length < 5) {
            return NextResponse.json({ error: 'A clear rejection reason is required' }, { status: 400 });
        }

        const db = getAdminDb();
        const submissionRef = db.collection('submissions').doc(id);
        const audit = buildAuditRecord({ actor: reviewer, action: 'submission.review', targetType: 'submission', targetId: id, metadata: { decision, rejectionReason }, request });
        await db.runTransaction(async (transaction) => {
            const submissionDoc = await transaction.get(submissionRef);
            if (!submissionDoc.exists) throw new Error('SUBMISSION_NOT_FOUND');
            const submission = submissionDoc.data()!;
            if (submission.status !== 'pending') throw new Error('ALREADY_REVIEWED');

            if (decision === 'approved') {
                const moduleQuery = db.collection('exams')
                    .where('system', '==', submission.system)
                    .where('year', '==', submission.academicYear)
                    .where('semester', '==', submission.semester)
                    .where('module', '==', submission.moduleName)
                    .limit(1);
                const moduleSnapshot = await transaction.get(moduleQuery);
                if (moduleSnapshot.empty) throw new Error('MODULE_NOT_FOUND');
                transaction.update(moduleSnapshot.docs[0].ref, {
                    exams: FieldValue.arrayUnion({
                        year: submission.examYear,
                        university: submission.university,
                        drive_id: submission.driveId,
                        contributorUid: submission.contributorUid,
                        contributorName: submission.contributorName,
                    }),
                });
            }

            const now = Date.now();
            transaction.update(submissionRef, {
                status: decision,
                rejectionReason: decision === 'rejected' ? rejectionReason : FieldValue.delete(),
                reviewedBy: reviewer.uid,
                reviewedAt: now,
                updatedAt: now,
            });
            transaction.set(db.collection('contributorStats').doc(submission.contributorUid), {
                displayName: submission.contributorName,
                approvedCount: FieldValue.increment(decision === 'approved' ? 1 : 0),
                rejectedCount: FieldValue.increment(decision === 'rejected' ? 1 : 0),
                updatedAt: now,
            }, { merge: true });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });

        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        return NextResponse.json({ success: true });
    } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message === 'SUBMISSION_NOT_FOUND') return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
        if (message === 'ALREADY_REVIEWED') return NextResponse.json({ error: 'Submission was already reviewed' }, { status: 409 });
        if (message === 'MODULE_NOT_FOUND') return NextResponse.json({ error: 'The selected module no longer exists' }, { status: 409 });
        console.error('Failed to review submission:', error);
        return NextResponse.json({ error: 'Failed to review submission' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const staff = await requireStaff(['owner', 'admin']);
    if (!staff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const reviewer = staff.user;
    try {
        const body = await request.json();
        const id = cleanText(body.id, 100);
        if (!id) return NextResponse.json({ error: 'Missing submission ID' }, { status: 400 });

        const db = getAdminDb();
        const submissionRef = db.collection('submissions').doc(id);
        await db.runTransaction(async (transaction) => {
            const subDoc = await transaction.get(submissionRef);
            if (!subDoc.exists) throw new Error('SUBMISSION_NOT_FOUND');
            const sub = subDoc.data()!;
            let moduleDoc;
            let statsDoc;
            if (sub.status === 'approved') {
                const moduleQuery = db.collection('exams')
                    .where('system', '==', sub.system)
                    .where('year', '==', sub.academicYear)
                    .where('semester', '==', sub.semester)
                    .where('module', '==', sub.moduleName)
                    .limit(1);
                const modules = await transaction.get(moduleQuery);
                if (modules.empty) throw new Error('MODULE_NOT_FOUND');
                moduleDoc = modules.docs[0];
                if (sub.contributorUid) statsDoc = await transaction.get(db.collection('contributorStats').doc(sub.contributorUid));
            }
            if (moduleDoc) {
                const examsList = moduleDoc.data().exams || [];
                const index = examsList.findIndex((exam: { drive_id?: string; contributorUid?: string; year?: string; university?: string }) =>
                    exam.drive_id === sub.driveId && exam.contributorUid === sub.contributorUid &&
                    exam.year === sub.examYear && exam.university === sub.university);
                if (index < 0) throw new Error('EXAM_NOT_FOUND');
                transaction.update(moduleDoc.ref, { exams: examsList.filter((_: unknown, i: number) => i !== index) });
            }
            if (statsDoc?.exists) transaction.update(statsDoc.ref, {
                approvedCount: Math.max(0, Number(statsDoc.data()?.approvedCount || 0) - 1),
                updatedAt: Date.now(),
            });
            transaction.delete(submissionRef);
            const audit = buildAuditRecord({ actor: reviewer, action: 'submission.delete', targetType: 'submission', targetId: id, metadata: { previousStatus: sub.status }, request });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });

        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        revalidatePath('/api/exams');

        return NextResponse.json({ success: true, message: 'Submission deleted' });
    } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message === 'SUBMISSION_NOT_FOUND') return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
        if (message === 'MODULE_NOT_FOUND' || message === 'EXAM_NOT_FOUND') return NextResponse.json({ error: 'Approved exam could not be matched; no data was deleted' }, { status: 409 });
        console.error('Failed to delete submission:', error);
        return NextResponse.json({ error: 'Failed to delete submission' }, { status: 500 });
    }
}

import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { FieldValue, getAdminAuth, getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { cleanText, extractGoogleDriveId, publicDriveUrl } from '@/lib/submissions';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { buildAuditRecord } from '@/lib/audit-log';

export async function GET() {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const db = getAdminDb();
        const [snapshot, statsDoc] = await Promise.all([
            db.collection('submissions').where('contributorUid', '==', user.uid).get(),
            db.collection('contributorStats').doc(user.uid).get(),
        ]);
        const submissions: Array<{ id: string; createdAt?: number } & Record<string, unknown>> = snapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as { id: string; createdAt?: number } & Record<string, unknown>))
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        const stats = statsDoc.data() || { submittedCount: 0, approvedCount: 0, rejectedCount: 0 };
        return NextResponse.json({ submissions, stats });
    } catch (error) {
        console.error('Failed to load contributor dashboard:', error);
        return NextResponse.json({ error: 'Failed to load dashboard' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    if (!hasFirebaseAdminConfig()) return NextResponse.json({ error: 'Firebase is not configured' }, { status: 503 });
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    let isEmailVerified = Boolean(user.email_verified);
    if (!isEmailVerified) {
        try {
            const liveUser = await getAdminAuth().getUser(user.uid);
            isEmailVerified = Boolean(liveUser.emailVerified);
        } catch {
            isEmailVerified = false;
        }
    }
    if (!isEmailVerified) return NextResponse.json({ error: 'Verify your email before submitting' }, { status: 403 });
    try {
        const body = await request.json();
        const system = cleanText(body.system, 10);
        const academicYear = cleanText(body.academicYear, 50);
        const semester = cleanText(body.semester, 10);
        const moduleName = cleanText(body.moduleName, 120);
        const examYear = cleanText(body.examYear, 20);
        const university = cleanText(body.university, 160);
        const contributorName = cleanText(body.contributorName || user.name || user.email?.split('@')[0], 60);
        const driveId = extractGoogleDriveId(body.driveUrl);

        if (!['LMD', 'ING'].includes(system) || !academicYear || !semester || !moduleName ||
            !examYear || !university || !contributorName || !driveId) {
            return NextResponse.json({ error: 'Please provide valid values and a Google Drive file link' }, { status: 400 });
        }

        const db = getAdminDb();
        const now = Date.now();
        const submissionRef = db.collection('submissions').doc(driveId);
        const statsRef = db.collection('contributorStats').doc(user.uid);
        const audit = buildAuditRecord({ actor: user, action: 'submission.create', targetType: 'submission', targetId: submissionRef.id, metadata: { system, academicYear, semester, moduleName }, request });
        await db.runTransaction(async (transaction) => {
            const [existingSubmission, statsDoc] = await Promise.all([
                transaction.get(submissionRef),
                transaction.get(statsRef),
            ]);
            if (existingSubmission.exists) throw new Error('DUPLICATE_DRIVE_FILE');
            const lastSubmittedAt = Number(statsDoc.data()?.lastSubmittedAt || 0);
            if (now - lastSubmittedAt < 30_000) throw new Error('RATE_LIMITED');

            transaction.create(submissionRef, {
                contributorUid: user.uid, contributorName, contributorEmail: user.email || '',
                system, academicYear, semester, moduleName, examYear, university, driveId,
                driveUrl: publicDriveUrl(driveId), status: 'pending', createdAt: now, updatedAt: now,
            });
            transaction.set(statsRef, {
                uid: user.uid,
                displayName: contributorName,
                submittedCount: FieldValue.increment(1),
                approvedCount: FieldValue.increment(0),
                rejectedCount: FieldValue.increment(0),
                lastSubmittedAt: now,
                updatedAt: now,
            }, { merge: true });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });
        return NextResponse.json({ success: true, id: submissionRef.id }, { status: 201 });
    } catch (error) {
        if (error instanceof Error && error.message === 'DUPLICATE_DRIVE_FILE') return NextResponse.json({ error: 'This Drive file was already submitted' }, { status: 409 });
        if (error instanceof Error && error.message === 'RATE_LIMITED') return NextResponse.json({ error: 'Please wait 30 seconds before sending another file' }, { status: 429 });
        console.error('Failed to create submission:', error);
        return NextResponse.json({ error: 'Failed to send submission' }, { status: 500 });
    }
}

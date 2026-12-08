import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { requireAdmin } from '@/lib/auth';
import { cleanText } from '@/lib/submissions';
import { buildAuditRecord } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';
import type { DocumentSnapshot } from 'firebase-admin/firestore';

export async function POST(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const admin = await requireAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const db = getAdminDb();
        const body = await request.json();
        const system = cleanText(body.system, 10);
        const year = cleanText(body.year, 50);
        const semester = cleanText(body.semester, 10);
        const moduleName = cleanText(body.moduleName, 120);

        if (!['LMD', 'ING'].includes(system) || !year || !/^S\d{1,2}$/.test(semester) || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        const moduleQuery = db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1);
        const created = db.collection('exams').doc();
        const audit = buildAuditRecord({ actor: admin, action: 'module.create', targetType: 'module', targetId: created.id, metadata: { system, year, semester, moduleName }, request });
        await db.runTransaction(async (transaction) => {
            if (!(await transaction.get(moduleQuery)).empty) throw new Error('MODULE_EXISTS');
            transaction.create(created, { system, year, semester, module: moduleName, exams: [], createdAt: Date.now() });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });

        revalidatePath('/', 'layout');
        revalidatePath('/api/exams');
        return NextResponse.json({ success: true, message: 'Subject added successfully!' }, { status: 200 });
    } catch (error) {
        if (error instanceof Error && error.message === 'MODULE_EXISTS') return NextResponse.json({ error: 'Subject already exists in this semester' }, { status: 400 });
        console.error('Error adding subject:', error);
        return NextResponse.json({ error: 'Internal server error while saving subject' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const admin = await requireAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const db = getAdminDb();
        const body = await request.json();
        const system = cleanText(body.system, 10);
        const year = cleanText(body.year, 50);
        const semester = cleanText(body.semester, 10);
        const moduleName = cleanText(body.moduleName, 120);

        if (!system || !year || !semester || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        const snapshot = await db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1)
            .get();

        if (snapshot.empty) {
            return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
        }

        const docRef = snapshot.docs[0].ref;
        await db.runTransaction(async (transaction) => {
            const moduleDoc = await transaction.get(docRef);
            if (!moduleDoc.exists) throw new Error('MODULE_NOT_FOUND');
            const exams: Array<{ drive_id?: string; contributorUid?: string }> = moduleDoc.data()?.exams || [];
            if (exams.length > 100) throw new Error('MODULE_TOO_LARGE');
            const submissions = new Map<string, DocumentSnapshot>();
            for (const exam of exams) {
                if (exam.drive_id && !submissions.has(exam.drive_id)) {
                    submissions.set(exam.drive_id, await transaction.get(db.collection('submissions').doc(exam.drive_id)));
                }
            }
            const decrements = new Map<string, number>();
            for (const [driveId, subDoc] of submissions) {
                const sub = subDoc.data();
                if (!subDoc.exists || sub?.status !== 'approved' || sub?.driveId !== driveId ||
                    sub?.system !== system || sub?.academicYear !== year || sub?.semester !== semester || sub?.moduleName !== moduleName) continue;
                if (sub.contributorUid) decrements.set(sub.contributorUid, (decrements.get(sub.contributorUid) || 0) + 1);
            }
            const stats = new Map<string, DocumentSnapshot>();
            for (const uid of decrements.keys()) stats.set(uid, await transaction.get(db.collection('contributorStats').doc(uid)));
            const now = Date.now();
            for (const [driveId, subDoc] of submissions) {
                const sub = subDoc.data();
                if (!subDoc.exists || sub?.status !== 'approved' || sub?.driveId !== driveId ||
                    sub?.system !== system || sub?.academicYear !== year || sub?.semester !== semester || sub?.moduleName !== moduleName) continue;
                transaction.update(subDoc.ref, { status: 'rejected', rejectionReason: 'Parent module was deleted by an administrator.', updatedAt: now });
            }
            for (const [uid, decrement] of decrements) {
                const statDoc = stats.get(uid);
                if (statDoc?.exists) transaction.update(statDoc.ref, {
                    approvedCount: Math.max(0, Number(statDoc.data()?.approvedCount || 0) - decrement),
                    rejectedCount: Number(statDoc.data()?.rejectedCount || 0) + decrement,
                    updatedAt: now,
                });
            }
            transaction.delete(docRef);
            const audit = buildAuditRecord({ actor: admin, action: 'module.delete', targetType: 'module', targetId: docRef.id, metadata: { system, year, semester, moduleName, examsRemoved: exams.length }, request });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });
        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        revalidatePath('/api/exams');

        return NextResponse.json({ success: true, message: 'Subject deleted successfully!' }, { status: 200 });
    } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message === 'MODULE_NOT_FOUND') return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
        if (message === 'MODULE_TOO_LARGE') return NextResponse.json({ error: 'Delete the exams individually before deleting this module' }, { status: 409 });
        console.error('Error deleting subject:', error);
        return NextResponse.json({ error: 'Internal server error while deleting subject' }, { status: 500 });
    }
}

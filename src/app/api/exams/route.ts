import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { FieldValue, getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { requireAdmin } from '@/lib/auth';
import { cleanText, extractGoogleDriveId } from '@/lib/submissions';
import { buildAuditRecord } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';

// Helper: get all exams docs as array sorted by createdAt
async function getAllExams() {
    const db = getAdminDb();
    const snapshot = await db.collection('exams').orderBy('createdAt', 'asc').get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function GET() {
    if (!hasFirebaseAdminConfig()) return NextResponse.json([]);
    try {
        const data = await getAllExams();
        return NextResponse.json(data, { status: 200 });
    } catch (error) {
        console.error('Error fetching exams:', error);
        return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
    }
}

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
        const examYear = cleanText(body.examYear, 20);
        const university = cleanText(body.university, 160);
        const drive_id = extractGoogleDriveId(body.drive_id);

        if (!['LMD', 'ING'].includes(system) || !year || !/^S\d{1,2}$/.test(semester) || !moduleName || !examYear || !university || !drive_id) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        // Find the parent module document
        const snapshot = await db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1)
            .get();

        if (snapshot.empty) {
            return NextResponse.json({ error: 'Parent subject does not exist. Add it first.' }, { status: 404 });
        }

        const docRef = snapshot.docs[0].ref;
        const audit = buildAuditRecord({ actor: admin, action: 'exam.create', targetType: 'exam', targetId: drive_id, metadata: { moduleId: docRef.id, examYear, university }, request });
        await db.runTransaction(async (transaction) => {
            const moduleDoc = await transaction.get(docRef);
            if (!moduleDoc.exists) throw new Error('MODULE_NOT_FOUND');
            const existing: Array<{ drive_id?: string }> = moduleDoc.data()?.exams || [];
            if (existing.some((exam) => exam.drive_id === drive_id)) throw new Error('EXAM_EXISTS');
            transaction.update(docRef, { exams: FieldValue.arrayUnion({ year: examYear, university, drive_id }) });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });

        revalidatePath('/', 'layout');
        revalidatePath('/api/exams');
        return NextResponse.json({ success: true, message: 'Exam added successfully!' }, { status: 200 });
    } catch (error) {
        if (error instanceof Error && error.message === 'MODULE_NOT_FOUND') return NextResponse.json({ error: 'Parent subject no longer exists' }, { status: 404 });
        if (error instanceof Error && error.message === 'EXAM_EXISTS') return NextResponse.json({ error: 'Exam already exists in this subject' }, { status: 409 });
        console.error('Error saving exam:', error);
        return NextResponse.json({ error: 'Internal server error while saving exam' }, { status: 500 });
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
        const drive_id = extractGoogleDriveId(body.drive_id);

        if (!drive_id) {
            return NextResponse.json({ error: 'Google Drive ID is required' }, { status: 400 });
        }

        // 1. Locate the subject document
        let docRef: FirebaseFirestore.DocumentReference | null = null;
        let docData: FirebaseFirestore.DocumentData | null = null;

        if (system && year && semester && moduleName) {
            const snapshot = await db.collection('exams')
                .where('system', '==', system)
                .where('year', '==', year)
                .where('semester', '==', semester)
                .where('module', '==', moduleName)
                .limit(1)
                .get();
            if (!snapshot.empty) {
                docRef = snapshot.docs[0].ref;
                docData = snapshot.docs[0].data();
            }
        }

        // Fallback: search across all module docs for this drive_id if specific path didn't match
        if (!docRef || !docData) {
            const allModulesSnapshot = await db.collection('exams').get();
            for (const doc of allModulesSnapshot.docs) {
                const list = doc.data().exams || [];
                if (list.some((e: { drive_id?: string }) => e.drive_id === drive_id)) {
                    docRef = doc.ref;
                    docData = doc.data();
                    break;
                }
            }
        }

        if (!docRef || !docData) {
            return NextResponse.json({ error: 'Parent subject or exam not found.' }, { status: 404 });
        }

        const targetRef = docRef;
        const directSubRef = db.collection('submissions').doc(drive_id);
        const legacySubQuery = await db.collection('submissions').where('driveId', '==', drive_id).limit(1).get();
        const legacySubRef = legacySubQuery.docs[0]?.ref;
        await db.runTransaction(async (transaction) => {
            const moduleDoc = await transaction.get(targetRef);
            if (!moduleDoc.exists) throw new Error('MODULE_NOT_FOUND');
            const exams: Array<{ drive_id?: string }> = moduleDoc.data()?.exams || [];
            const filtered = exams.filter((exam) => exam.drive_id !== drive_id);
            if (filtered.length === exams.length) throw new Error('EXAM_NOT_FOUND');
            let subDoc = await transaction.get(directSubRef);
            if (!subDoc.exists && legacySubRef) subDoc = await transaction.get(legacySubRef);
            const sub = subDoc.data();
            const approvedSub = subDoc.exists && sub?.status === 'approved' && sub?.driveId === drive_id;
            const statsRef = approvedSub && sub?.contributorUid ? db.collection('contributorStats').doc(sub.contributorUid) : null;
            const statsDoc = statsRef ? await transaction.get(statsRef) : null;
            const now = Date.now();
            transaction.update(targetRef, { exams: filtered });
            if (approvedSub) transaction.update(subDoc.ref, {
                status: 'rejected', rejectionReason: 'Exam unlinked/removed from archive by administrator.', updatedAt: now,
            });
            if (statsRef && statsDoc?.exists) transaction.update(statsRef, {
                approvedCount: Math.max(0, Number(statsDoc.data()?.approvedCount || 0) - 1),
                rejectedCount: Number(statsDoc.data()?.rejectedCount || 0) + 1,
                updatedAt: now,
            });
            const audit = buildAuditRecord({ actor: admin, action: 'exam.delete', targetType: 'exam', targetId: drive_id, metadata: { moduleId: targetRef.id, contributorUid: sub?.contributorUid || '' }, request });
            transaction.create(db.collection('auditLogs').doc(audit.id), audit);
        });

        // 5. Revalidate pages & cache
        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        revalidatePath('/api/exams');

        return NextResponse.json({ success: true, message: 'Exam deleted and student leaderboard counter updated!' }, { status: 200 });
    } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message === 'MODULE_NOT_FOUND' || message === 'EXAM_NOT_FOUND') return NextResponse.json({ error: 'Parent subject or exam not found' }, { status: 404 });
        console.error('Error deleting exam:', error);
        return NextResponse.json({ error: 'Internal server error while deleting exam' }, { status: 500 });
    }
}

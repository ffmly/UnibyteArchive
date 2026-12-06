import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { FieldValue, getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { requireAdmin } from '@/lib/auth';
import { cleanText, extractGoogleDriveId } from '@/lib/submissions';
import { writeAuditLog } from '@/lib/audit-log';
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

        if (!system || !year || !semester || !moduleName || !examYear || !university || !drive_id) {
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
        await docRef.update({ exams: FieldValue.arrayUnion({ year: examYear, university, drive_id }) });
        await writeAuditLog({ actor: admin, action: 'exam.create', targetType: 'exam', targetId: drive_id, metadata: { moduleId: docRef.id, examYear, university }, request });

        revalidatePath('/', 'layout');
        revalidatePath('/api/exams');
        return NextResponse.json({ success: true, message: 'Exam added successfully!' }, { status: 200 });
    } catch (error) {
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

        const exams: Array<{ drive_id?: string; contributorUid?: string; contributorName?: string } & Record<string, unknown>> = docData.exams || [];
        const targetExam = exams.find((e) => e.drive_id === drive_id);
        const filtered = exams.filter((e) => e.drive_id !== drive_id);

        if (filtered.length === exams.length) {
            return NextResponse.json({ error: 'Exam not found to delete.' }, { status: 404 });
        }

        // 2. Identify contributor and update submission
        let contributorUid = targetExam?.contributorUid;

        // Check submissions collection by driveId doc ID or field
        const submissionRef = db.collection('submissions').doc(drive_id);
        const subDoc = await submissionRef.get();
        let matchedSubRef = subDoc.exists ? submissionRef : null;

        if (!matchedSubRef) {
            const subQuery = await db.collection('submissions').where('driveId', '==', drive_id).limit(1).get();
            if (!subQuery.empty) {
                matchedSubRef = subQuery.docs[0].ref;
                contributorUid = contributorUid || subQuery.docs[0].data().contributorUid;
            }
        } else {
            contributorUid = contributorUid || subDoc.data()?.contributorUid;
        }

        if (matchedSubRef) {
            await matchedSubRef.update({
                status: 'rejected',
                rejectionReason: 'Exam unlinked/removed from archive by administrator.',
                updatedAt: Date.now(),
            });
        }

        // 3. Decrement approvedCount for the contributor
        if (contributorUid) {
            const statsRef = db.collection('contributorStats').doc(contributorUid);
            const statsDoc = await statsRef.get();
            if (statsDoc.exists) {
                const currentApproved = Number(statsDoc.data()?.approvedCount || 0);
                const nextApproved = Math.max(0, currentApproved - 1);
                await statsRef.update({
                    approvedCount: nextApproved,
                    updatedAt: Date.now(),
                });
            }
        }

        // 4. Update the subject doc
        await docRef.update({ exams: filtered });
        await writeAuditLog({ actor: admin, action: 'exam.delete', targetType: 'exam', targetId: drive_id, metadata: { moduleId: docRef.id, contributorUid }, request });

        // 5. Revalidate pages & cache
        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        revalidatePath('/api/exams');

        return NextResponse.json({ success: true, message: 'Exam deleted and student leaderboard counter updated!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting exam:', error);
        return NextResponse.json({ error: 'Internal server error while deleting exam' }, { status: 500 });
    }
}

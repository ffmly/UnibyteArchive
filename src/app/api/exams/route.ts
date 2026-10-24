import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { FieldValue, getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { requireAdmin } from '@/lib/auth';
import { cleanText, extractGoogleDriveId } from '@/lib/submissions';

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
    if (!(await requireAdmin())) {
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

        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, message: 'Exam added successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error saving exam:', error);
        return NextResponse.json({ error: 'Internal server error while saving exam' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    if (!(await requireAdmin())) {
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

        if (!system || !year || !semester || !moduleName || !drive_id) {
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
            return NextResponse.json({ error: 'Parent subject does not exist.' }, { status: 404 });
        }

        const docRef = snapshot.docs[0].ref;
        const docData = snapshot.docs[0].data();
        const exams: Array<{ drive_id?: string } & Record<string, unknown>> = docData.exams || [];

        const filtered = exams.filter((e) => e.drive_id !== drive_id);
        if (filtered.length === exams.length) {
            return NextResponse.json({ error: 'Exam not found to delete.' }, { status: 404 });
        }

        await docRef.update({ exams: filtered });
        revalidatePath('/', 'layout');

        return NextResponse.json({ success: true, message: 'Exam deleted successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting exam:', error);
        return NextResponse.json({ error: 'Internal server error while deleting exam' }, { status: 500 });
    }
}

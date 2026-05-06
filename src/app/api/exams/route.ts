import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { db } from '@/lib/firebase-admin';

async function isAuthenticated() {
    const cookieStore = await cookies();
    const authCookie = cookieStore.get('unibyte_admin_auth');
    return authCookie?.value === 'authenticated';
}

// Helper: get all exams docs as array sorted by createdAt
async function getAllExams() {
    const snapshot = await db.collection('exams').orderBy('createdAt', 'asc').get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function GET() {
    try {
        const data = await getAllExams();
        return NextResponse.json(data, { status: 200 });
    } catch (error) {
        console.error('Error fetching exams:', error);
        return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    if (!(await isAuthenticated())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const body = await request.json();
        const { system, year, semester, moduleName, examYear, university, drive_id } = body;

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
        const docData = snapshot.docs[0].data();
        const exams = docData.exams || [];

        exams.push({ year: examYear, university, drive_id });
        await docRef.update({ exams });

        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, message: 'Exam added successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error saving exam:', error);
        return NextResponse.json({ error: 'Internal server error while saving exam' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    if (!(await isAuthenticated())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const body = await request.json();
        const { system, year, semester, moduleName, drive_id } = body;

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
        const exams: any[] = docData.exams || [];

        const filtered = exams.filter((e: any) => e.drive_id !== drive_id);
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

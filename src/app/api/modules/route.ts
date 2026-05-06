import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { db } from '@/lib/firebase-admin';

async function isAuthenticated() {
    const cookieStore = await cookies();
    const authCookie = cookieStore.get('unibyte_admin_auth');
    return authCookie?.value === 'authenticated';
}

export async function POST(request: Request) {
    // Note: module creation doesn't require auth check in original — keeping same behaviour
    try {
        const body = await request.json();
        const { system, year, semester, moduleName } = body;

        if (!system || !year || !semester || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        // Check if already exists
        const existing = await db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1)
            .get();

        if (!existing.empty) {
            return NextResponse.json({ error: 'Subject already exists in this semester' }, { status: 400 });
        }

        await db.collection('exams').add({
            system,
            year,
            semester,
            module: moduleName,
            exams: [],
            createdAt: Date.now(),
        });

        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, message: 'Subject added successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error adding subject:', error);
        return NextResponse.json({ error: 'Internal server error while saving subject' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    if (!(await isAuthenticated())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const body = await request.json();
        const { system, year, semester, moduleName } = body;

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

        await snapshot.docs[0].ref.delete();
        revalidatePath('/', 'layout');

        return NextResponse.json({ success: true, message: 'Subject deleted successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting subject:', error);
        return NextResponse.json({ error: 'Internal server error while deleting subject' }, { status: 500 });
    }
}

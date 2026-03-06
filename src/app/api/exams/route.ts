import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import fs from 'fs/promises';
import path from 'path';
import { cookies } from 'next/headers';

async function isAuthenticated() {
    const cookieStore = await cookies();
    const authCookie = cookieStore.get('unibyte_admin_auth');
    return authCookie?.value === 'authenticated';
}

export async function GET() {
    try {
        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        let fileContents = '[]';
        try { fileContents = await fs.readFile(dataFilePath, 'utf8'); } catch (err) { }
        return NextResponse.json(JSON.parse(fileContents), { status: 200 });
    } catch (error) {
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

        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        let fileContents = '[]';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) { }

        let examsData: any[] = JSON.parse(fileContents);

        let moduleObjIndex = examsData.findIndex(
            (m: any) => m.system === system && m.year === year && m.semester === semester && m.module === moduleName
        );

        if (moduleObjIndex === -1) {
            return NextResponse.json({ error: 'Parent subject does not exist. Add it first.' }, { status: 404 });
        }

        const newExam = {
            year: examYear,
            university,
            drive_id,
        };

        examsData[moduleObjIndex].exams.push(newExam);
        await fs.writeFile(dataFilePath, JSON.stringify(examsData, null, 2), 'utf8');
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

        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        let fileContents = '[]';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) { }

        let examsData: any[] = JSON.parse(fileContents);

        let moduleObjIndex = examsData.findIndex(
            (m: any) => m.system === system && m.year === year && m.semester === semester && m.module === moduleName
        );

        if (moduleObjIndex === -1) {
            return NextResponse.json({ error: 'Parent subject does not exist.' }, { status: 404 });
        }

        const initialLength = examsData[moduleObjIndex].exams.length;
        examsData[moduleObjIndex].exams = examsData[moduleObjIndex].exams.filter((e: any) => e.drive_id !== drive_id);

        if (examsData[moduleObjIndex].exams.length === initialLength) {
            return NextResponse.json({ error: 'Exam not found to delete.' }, { status: 404 });
        }

        await fs.writeFile(dataFilePath, JSON.stringify(examsData, null, 2), 'utf8');
        revalidatePath('/', 'layout');

        return NextResponse.json({ success: true, message: 'Exam deleted successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting exam:', error);
        return NextResponse.json({ error: 'Internal server error while deleting exam' }, { status: 500 });
    }
}

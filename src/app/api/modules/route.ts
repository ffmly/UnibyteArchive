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

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { system, year, semester, moduleName } = body;

        if (!system || !year || !semester || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        let fileContents = '[]';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) { }

        let examsData: any[] = JSON.parse(fileContents);

        const exists = examsData.some(
            (m: any) => m.system === system && m.year === year && m.semester === semester && m.module === moduleName
        );

        if (exists) {
            return NextResponse.json({ error: 'Subject already exists in this semester' }, { status: 400 });
        }

        examsData.push({
            system,
            year,
            semester,
            module: moduleName,
            exams: [],
        });

        await fs.writeFile(dataFilePath, JSON.stringify(examsData, null, 2), 'utf8');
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

        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        let fileContents = '[]';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) { }

        let examsData: any[] = JSON.parse(fileContents);

        const initialLength = examsData.length;
        examsData = examsData.filter(
            (m: any) => !(m.system === system && m.year === year && m.semester === semester && m.module === moduleName)
        );

        if (examsData.length === initialLength) {
            return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
        }

        await fs.writeFile(dataFilePath, JSON.stringify(examsData, null, 2), 'utf8');
        revalidatePath('/', 'layout');

        return NextResponse.json({ success: true, message: 'Subject deleted successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting subject:', error);
        return NextResponse.json({ error: 'Internal server error while deleting subject' }, { status: 500 });
    }
}

import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

// Lock mechanism for simple file-based concurrent writes
let isWriting = false;

export async function GET() {
    try {
        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'analytics.json');
        let fileContents = '{}';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) {
            // Return empty obj if missing
        }

        return NextResponse.json(JSON.parse(fileContents), { status: 200 });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to read analytics' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    if (isWriting) {
        return NextResponse.json({ error: 'Server busy' }, { status: 429 });
    }

    try {
        const body = await request.json();
        const { pathname } = body;

        // We don't want to track admin or api routes usually
        if (!pathname || pathname.startsWith('/admin') || pathname.startsWith('/api') || pathname.startsWith('/images')) {
            return NextResponse.json({ ignored: true }, { status: 200 });
        }

        isWriting = true;
        const dataFilePath = path.join(process.cwd(), 'src', 'data', 'analytics.json');
        let fileContents = '{}';

        try {
            fileContents = await fs.readFile(dataFilePath, 'utf8');
        } catch (err) { }

        let analyticsData: Record<string, number> = JSON.parse(fileContents);

        // Filter dynamic routes nicely for analytics grouping if needed, otherwise just store path
        const trackPath = pathname === '/' ? 'Home' : pathname;

        if (analyticsData[trackPath]) {
            analyticsData[trackPath] += 1;
        } else {
            analyticsData[trackPath] = 1;
        }

        await fs.writeFile(dataFilePath, JSON.stringify(analyticsData, null, 2), 'utf8');
        isWriting = false;

        return NextResponse.json({ success: true, count: analyticsData[trackPath] }, { status: 200 });
    } catch (error) {
        isWriting = false;
        return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
}

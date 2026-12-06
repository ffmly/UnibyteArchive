import { NextResponse } from 'next/server';
import { FieldValue, getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { requireStaff } from '@/lib/auth';

function analyticsId(pathname: string) {
    return Buffer.from(pathname).toString('base64url').slice(0, 500);
}

export async function GET() {
    if (!(await requireStaff(['owner', 'admin', 'operations']))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        const snapshot = await getAdminDb().collection('analytics').limit(500).get();
        const data: Record<string, number> = {};
        snapshot.docs.forEach((doc) => {
            const value = doc.data();
            data[String(value.pathname || doc.id)] = Number(value.count || 0);
        });
        return NextResponse.json(data);
    } catch (error) {
        console.error('Failed to read analytics:', error);
        return NextResponse.json({ error: 'Failed to read analytics' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    if (!hasFirebaseAdminConfig()) return NextResponse.json({ ignored: true });
    try {
        const { pathname } = await request.json();
        if (typeof pathname !== 'string' || pathname.length > 300 ||
            pathname.startsWith('/admin') || pathname.startsWith('/api') || pathname.startsWith('/images')) {
            return NextResponse.json({ ignored: true });
        }
        const trackPath = pathname === '/' ? 'Home' : pathname;
        await getAdminDb().collection('analytics').doc(analyticsId(trackPath)).set({
            pathname: trackPath,
            count: FieldValue.increment(1),
            updatedAt: Date.now(),
        }, { merge: true });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to track page view:', error);
        return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
}

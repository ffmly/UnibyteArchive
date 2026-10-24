import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAdminAuth } from '@/lib/firebase-admin';
import { isAdminUid, requireAdmin, SESSION_COOKIE, SESSION_DURATION_MS } from '@/lib/auth';

export async function POST(request: Request) {
    try {
        const { idToken } = await request.json();
        if (typeof idToken !== 'string') {
            return NextResponse.json({ error: 'Missing Firebase ID token' }, { status: 400 });
        }

        const decoded = await getAdminAuth().verifyIdToken(idToken);
        if (!isAdminUid(decoded.uid)) {
            return NextResponse.json({ error: 'This account is not an administrator' }, { status: 403 });
        }

        const sessionCookie = await getAdminAuth().createSessionCookie(idToken, { expiresIn: SESSION_DURATION_MS });
        const cookieStore = await cookies();
        cookieStore.set(SESSION_COOKIE, sessionCookie, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: SESSION_DURATION_MS / 1000,
            path: '/',
        });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Admin authentication failed:', error);
        return NextResponse.json({ error: 'Authentication failed' }, { status: 401 });
    }
}

export async function DELETE() {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE);
    return NextResponse.json({ success: true });
}

export async function GET() {
    const admin = await requireAdmin();
    return NextResponse.json({ authenticated: Boolean(admin) });
}

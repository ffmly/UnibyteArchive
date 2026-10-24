import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAdminAuth } from '@/lib/firebase-admin';
import { getSessionUser, isAdminUid, SESSION_COOKIE, SESSION_DURATION_MS } from '@/lib/auth';

export async function POST(request: Request) {
    try {
        const { idToken } = await request.json();
        if (typeof idToken !== 'string') return NextResponse.json({ error: 'Missing Firebase ID token' }, { status: 400 });
        const decoded = await getAdminAuth().verifyIdToken(idToken);
        if (Date.now() / 1000 - decoded.auth_time > 5 * 60) {
            return NextResponse.json({ error: 'Please sign in again' }, { status: 401 });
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
        console.error('Session creation failed:', error);
        return NextResponse.json({ error: 'Authentication failed' }, { status: 401 });
    }
}

export async function DELETE() {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE);
    return NextResponse.json({ success: true });
}

export async function GET() {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ authenticated: false });
    return NextResponse.json({ authenticated: true, user: {
        uid: user.uid,
        email: user.email || '',
        name: user.name || user.email?.split('@')[0] || 'Contributor',
        emailVerified: Boolean(user.email_verified),
        isAdmin: isAdminUid(user.uid),
    } });
}

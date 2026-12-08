import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { requireStaff, resolveStaffAccess, SESSION_COOKIE, SESSION_DURATION_MS } from '@/lib/auth';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { buildAuditRecord, writeAuditLog } from '@/lib/audit-log';

export async function POST(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    try {
        const { idToken } = await request.json();
        if (typeof idToken !== 'string') {
            return NextResponse.json({ error: 'Missing Firebase ID token' }, { status: 400 });
        }

        const decoded = await getAdminAuth().verifyIdToken(idToken, true);
        if (Math.floor(Date.now() / 1000) - decoded.auth_time > 5 * 60) {
            return NextResponse.json({ error: 'Please sign in again before starting an admin session' }, { status: 401 });
        }
        const access = await resolveStaffAccess(decoded.uid);
        if (!access) {
            return NextResponse.json({ error: 'This account has no active staff access' }, { status: 403 });
        }
        const liveUser = await getAdminAuth().getUser(decoded.uid);
        if (liveUser.disabled) return NextResponse.json({ error: 'This account is disabled' }, { status: 403 });
        if (access.source === 'firestore' && !liveUser.emailVerified) {
            return NextResponse.json({ error: 'Verify the staff email before signing in' }, { status: 403 });
        }

        const sessionCookie = await getAdminAuth().createSessionCookie(idToken, { expiresIn: SESSION_DURATION_MS });
        const audit = buildAuditRecord({ actor: decoded, action: 'auth.staff_login', targetType: 'session', targetId: decoded.uid, request });
        if (access.source === 'firestore') {
            const db = getAdminDb();
            const batch = db.batch();
            batch.set(db.collection('staff').doc(decoded.uid), { lastLoginAt: Date.now() }, { merge: true });
            batch.create(db.collection('auditLogs').doc(audit.id), audit);
            await batch.commit();
        } else {
            await getAdminDb().collection('auditLogs').doc(audit.id).create(audit);
        }
        const cookieStore = await cookies();
        cookieStore.set(SESSION_COOKIE, sessionCookie, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: SESSION_DURATION_MS / 1000,
            path: '/',
        });
        return NextResponse.json({ success: true, role: access.role });
    } catch (error) {
        console.error('Admin authentication failed:', error);
        return NextResponse.json({ error: 'Authentication failed' }, { status: 401 });
    }
}

export async function DELETE(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const staff = await requireStaff();
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE);
    if (staff) await writeAuditLog({ actor: staff.user, action: 'auth.staff_logout', targetType: 'session', targetId: staff.user.uid, request });
    return NextResponse.json({ success: true });
}

export async function GET() {
    const staff = await requireStaff();
    return NextResponse.json({
        authenticated: Boolean(staff),
        role: staff?.access.role || null,
        isOwner: staff?.access.role === 'owner',
    });
}

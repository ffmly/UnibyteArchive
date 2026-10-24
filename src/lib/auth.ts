import { cookies } from 'next/headers';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth } from '@/lib/firebase-admin';

export const SESSION_COOKIE = 'unibyte_session';
export const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

export function isAdminUid(uid: string) {
    const adminUids = (process.env.FIREBASE_ADMIN_UIDS || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
    return adminUids.includes(uid);
}

export async function getSessionUser(): Promise<DecodedIdToken | null> {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE)?.value;
    if (!sessionCookie) return null;

    try {
        return await getAdminAuth().verifySessionCookie(sessionCookie, true);
    } catch {
        return null;
    }
}

export async function requireAdmin() {
    const user = await getSessionUser();
    return user && isAdminUid(user.uid) ? user : null;
}

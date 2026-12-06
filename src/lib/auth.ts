import { cookies } from 'next/headers';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const SESSION_COOKIE = process.env.NODE_ENV === 'production'
    ? '__Host-unibyte_session'
    : 'unibyte_session';
export const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

export const STAFF_ROLES = ['admin', 'reviewer', 'operations'] as const;
export type StaffRole = 'owner' | typeof STAFF_ROLES[number];

export type StaffAccess = {
    uid: string;
    role: StaffRole;
    active: boolean;
    source: 'owner_env' | 'admin_env' | 'firestore';
};

function envUidList(name: 'FIREBASE_OWNER_UIDS' | 'FIREBASE_ADMIN_UIDS') {
    return (process.env[name] || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
}

export function isOwnerUid(uid: string) {
    return envUidList('FIREBASE_OWNER_UIDS').includes(uid);
}

export function isBootstrapAdminUid(uid: string) {
    return envUidList('FIREBASE_ADMIN_UIDS').includes(uid);
}

export async function resolveStaffAccess(uid: string): Promise<StaffAccess | null> {
    if (isOwnerUid(uid)) return { uid, role: 'owner', active: true, source: 'owner_env' };
    if (isBootstrapAdminUid(uid)) return { uid, role: 'admin', active: true, source: 'admin_env' };

    const staffDoc = await getAdminDb().collection('staff').doc(uid).get();
    if (!staffDoc.exists) return null;
    const data = staffDoc.data() || {};
    const role = String(data.role || '');
    if (!STAFF_ROLES.includes(role as typeof STAFF_ROLES[number]) || data.active !== true) return null;
    return { uid, role: role as StaffRole, active: true, source: 'firestore' };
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

export async function requireStaff(allowedRoles?: StaffRole[]) {
    const user = await getSessionUser();
    if (!user) return null;
    const access = await resolveStaffAccess(user.uid);
    if (!access || (allowedRoles && !allowedRoles.includes(access.role))) return null;
    const liveUser = await getAdminAuth().getUser(user.uid);
    if (liveUser.disabled || (access.source === 'firestore' && !liveUser.emailVerified)) return null;
    return { user, access };
}

export async function requireAdmin() {
    const staff = await requireStaff(['owner', 'admin']);
    return staff?.user || null;
}

export async function requireOwner() {
    const staff = await requireStaff(['owner']);
    return staff?.user || null;
}

export async function isAdminUid(uid: string) {
    const access = await resolveStaffAccess(uid);
    return access?.role === 'owner' || access?.role === 'admin';
}

import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isBootstrapAdminUid, isOwnerUid, requireOwner, STAFF_ROLES } from '@/lib/auth';
import { buildAuditRecord } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';
import { cleanText } from '@/lib/submissions';

export async function POST(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const email = cleanText(body.email, 254).toLowerCase();
    const name = cleanText(body.name, 100);
    const role = cleanText(body.role, 20);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !STAFF_ROLES.includes(role as typeof STAFF_ROLES[number])) return NextResponse.json({ error: 'Valid name, email and role required' }, { status: 400 });
    let user;
    let created = false;
    try { user = await getAdminAuth().getUserByEmail(email); }
    catch (error) {
      if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
      user = await getAdminAuth().createUser({ email, displayName: name, password: randomBytes(48).toString('base64url'), emailVerified: false });
      created = true;
    }
    if (isOwnerUid(user.uid) || isBootstrapAdminUid(user.uid)) return NextResponse.json({ error: 'Environment-managed account' }, { status: 409 });
    const settings = { url: new URL('/admin', process.env.NEXT_PUBLIC_APP_URL || request.url).toString(), handleCodeInApp: false };
    let passwordResetLink: string;
    let verificationLink: string | null;
    try {
      passwordResetLink = await getAdminAuth().generatePasswordResetLink(email, settings);
      verificationLink = user.emailVerified ? null : await getAdminAuth().generateEmailVerificationLink(email, settings);
    } catch (error) {
      if ((error as { code?: string }).code !== 'auth/unauthorized-continue-uri') throw error;
      passwordResetLink = await getAdminAuth().generatePasswordResetLink(email);
      verificationLink = user.emailVerified ? null : await getAdminAuth().generateEmailVerificationLink(email);
    }
    const now = Date.now();
    const db = getAdminDb();
    const staffRef = db.collection('staff').doc(user.uid);
    const audit = buildAuditRecord({ actor: owner, action: created ? 'staff.create' : 'staff.grant', targetType: 'staff', targetId: user.uid, metadata: { role, email }, request });
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(staffRef);
      transaction.set(staffRef, { email, name, role, active: true, createdBy: existing.data()?.createdBy || owner.uid, createdAt: existing.data()?.createdAt || now, updatedAt: now }, { merge: true });
      transaction.create(db.collection('auditLogs').doc(audit.id), audit);
    });
    return NextResponse.json({ uid: user.uid, created, passwordResetLink, verificationLink }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Staff creation failed', error);
    return NextResponse.json({ error: 'Could not create staff account' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const uid = cleanText(body.uid, 128);
    const role = cleanText(body.role, 20);
    const active = body.active;
    if (!uid || uid === owner.uid || isOwnerUid(uid) || isBootstrapAdminUid(uid)) return NextResponse.json({ error: 'Protected account' }, { status: 403 });
    if (!STAFF_ROLES.includes(role as typeof STAFF_ROLES[number]) || typeof active !== 'boolean') return NextResponse.json({ error: 'Invalid role or state' }, { status: 400 });
    const ref = getAdminDb().collection('staff').doc(uid);
    if (!(await ref.get()).exists) return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    await getAdminAuth().revokeRefreshTokens(uid);
    const db = getAdminDb();
    const audit = buildAuditRecord({ actor: owner, action: active ? 'staff.update' : 'staff.disable', targetType: 'staff', targetId: uid, metadata: { role, active }, request });
    await db.runTransaction(async (transaction) => {
      if (!(await transaction.get(ref)).exists) throw new Error('STAFF_NOT_FOUND');
      transaction.update(ref, { role, active, updatedAt: Date.now(), updatedBy: owner.uid });
      transaction.create(db.collection('auditLogs').doc(audit.id), audit);
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'STAFF_NOT_FOUND') return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    console.error('Staff update failed', error);
    return NextResponse.json({ error: 'Could not update staff' }, { status: 500 });
  }
}

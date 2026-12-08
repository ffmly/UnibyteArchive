import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebase-admin';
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
    const title = cleanText(body.title, 160);
    const description = cleanText(body.description, 1000);
    const assigneeUid = cleanText(body.assigneeUid, 128);
    const startAt = Date.parse(body.startAt);
    const endAt = body.endAt ? Date.parse(body.endAt) : startAt;
    if (!title || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt < startAt) return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
    const db = getAdminDb();
    const doc = db.collection('ownerPlans').doc();
    const audit = buildAuditRecord({ actor: owner, action: 'plan.create', targetType: 'plan', targetId: doc.id, metadata: { title, assigneeUid }, request });
    const batch = db.batch();
    batch.create(doc, { title, description, assigneeUid, startAt, endAt, status: 'planned', createdBy: owner.uid, createdAt: Date.now(), updatedAt: Date.now() });
    batch.create(db.collection('auditLogs').doc(audit.id), audit);
    await batch.commit();
    return NextResponse.json({ id: doc.id }, { status: 201 });
  } catch (error) {
    console.error('Plan creation failed', error);
    return NextResponse.json({ error: 'Could not create plan' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rejected = rejectUntrustedMutation(request);
  if (rejected) return rejected;
  const owner = await requireOwner();
  if (!owner) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const id = cleanText(body.id, 128);
    const status = cleanText(body.status, 20);
    if (!id || !['planned', 'in_progress', 'done', 'cancelled'].includes(status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    const ref = getAdminDb().collection('ownerPlans').doc(id);
    const audit = buildAuditRecord({ actor: owner, action: 'plan.status', targetType: 'plan', targetId: id, metadata: { status }, request });
    await getAdminDb().runTransaction(async (transaction) => {
      if (!(await transaction.get(ref)).exists) throw new Error('PLAN_NOT_FOUND');
      transaction.update(ref, { status, updatedAt: Date.now(), updatedBy: owner.uid });
      transaction.create(getAdminDb().collection('auditLogs').doc(audit.id), audit);
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'PLAN_NOT_FOUND') return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    console.error('Plan update failed', error);
    return NextResponse.json({ error: 'Could not update plan' }, { status: 500 });
  }
}

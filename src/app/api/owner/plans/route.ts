import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { writeAuditLog } from '@/lib/audit-log';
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
    const doc = await getAdminDb().collection('ownerPlans').add({ title, description, assigneeUid, startAt, endAt, status: 'planned', createdBy: owner.uid, createdAt: Date.now(), updatedAt: Date.now() });
    await writeAuditLog({ actor: owner, action: 'plan.create', targetType: 'plan', targetId: doc.id, metadata: { title, assigneeUid }, request });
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
    if (!(await ref.get()).exists) return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    await ref.update({ status, updatedAt: Date.now(), updatedBy: owner.uid });
    await writeAuditLog({ actor: owner, action: 'plan.status', targetType: 'plan', targetId: id, metadata: { status }, request });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Plan update failed', error);
    return NextResponse.json({ error: 'Could not update plan' }, { status: 500 });
  }
}

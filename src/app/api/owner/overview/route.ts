import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebase-admin';

export async function GET() {
  if (!(await requireOwner())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const db = getAdminDb();
    const [modules, submissionCount, pendingCount, approvedCount, rejectedCount, recentSubmissions, contributorCount, staff, logs, plans, analytics] = await Promise.all([
      db.collection('exams').get(), db.collection('submissions').count().get(),
      db.collection('submissions').where('status', '==', 'pending').count().get(),
      db.collection('submissions').where('status', '==', 'approved').count().get(),
      db.collection('submissions').where('status', '==', 'rejected').count().get(),
      db.collection('submissions').orderBy('createdAt', 'desc').limit(25).get(),
      db.collection('contributorStats').count().get(), db.collection('staff').get(),
      db.collection('auditLogs').orderBy('createdAt', 'desc').limit(100).get(),
      db.collection('ownerPlans').orderBy('startAt', 'asc').limit(200).get(),
      db.collection('analytics').limit(500).get(),
    ]);
    return NextResponse.json({
      counts: {
        modules: modules.size,
        exams: modules.docs.reduce((n, d) => n + (Array.isArray(d.data().exams) ? d.data().exams.length : 0), 0),
        contributors: contributorCount.data().count, staff: staff.docs.filter((d) => d.data().active === true).length,
        submissions: submissionCount.data().count, views: analytics.docs.reduce((n, d) => n + Number(d.data().count || 0), 0),
        pending: pendingCount.data().count, approved: approvedCount.data().count, rejected: rejectedCount.data().count,
      },
      staff: staff.docs.map((d) => ({ uid: d.id, ...d.data() })),
      logs: logs.docs.map((d) => ({ id: d.id, ...d.data() })),
      plans: plans.docs.map((d) => ({ id: d.id, ...d.data() })),
      recentSubmissions: recentSubmissions.docs.map((d) => ({ id: d.id, ...d.data() })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Owner overview failed', error);
    return NextResponse.json({ error: 'Overview unavailable' }, { status: 500 });
  }
}

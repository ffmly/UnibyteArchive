import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebase-admin';

export async function GET() {
  if (!(await requireOwner())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const db = getAdminDb();
    const [modules, submissions, contributors, staff, logs, plans, analytics] = await Promise.all([
      db.collection('exams').get(), db.collection('submissions').get(),
      db.collection('contributorStats').get(), db.collection('staff').get(),
      db.collection('auditLogs').orderBy('createdAt', 'desc').limit(100).get(),
      db.collection('ownerPlans').orderBy('startAt', 'asc').limit(200).get(),
      db.collection('analytics').limit(500).get(),
    ]);
    const counts = { pending: 0, approved: 0, rejected: 0 };
    for (const doc of submissions.docs) {
      const status = doc.data().status as keyof typeof counts;
      if (status in counts) counts[status]++;
    }
    return NextResponse.json({
      counts: {
        modules: modules.size,
        exams: modules.docs.reduce((n, d) => n + (Array.isArray(d.data().exams) ? d.data().exams.length : 0), 0),
        contributors: contributors.size, staff: staff.docs.filter((d) => d.data().active === true).length,
        submissions: submissions.size, views: analytics.docs.reduce((n, d) => n + Number(d.data().count || 0), 0),
        ...counts,
      },
      staff: staff.docs.map((d) => ({ uid: d.id, ...d.data() })),
      logs: logs.docs.map((d) => ({ id: d.id, ...d.data() })),
      plans: plans.docs.map((d) => ({ id: d.id, ...d.data() })),
      recentSubmissions: submissions.docs.map((d) => ({ id: d.id, ...d.data() } as { id: string; createdAt?: number; [key: string]: unknown }))
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 25),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Owner overview failed', error);
    return NextResponse.json({ error: 'Overview unavailable' }, { status: 500 });
  }
}

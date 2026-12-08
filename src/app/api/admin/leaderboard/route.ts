import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getContributorLevel, xpFromApproved } from '@/lib/contributor-rewards';
import { cleanText } from '@/lib/submissions';
import { buildAuditRecord } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';

export async function GET() {
    if (!(await requireAdmin())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const db = getAdminDb();
        const snapshot = await db.collection('contributorStats').get();
        const contributors = snapshot.docs.map((doc) => {
            const data = doc.data();
            const approvedCount = Number(data.approvedCount || 0);
            const submittedCount = Number(data.submittedCount || 0);
            const rejectedCount = Number(data.rejectedCount || 0);
            const xp = xpFromApproved(approvedCount);
            return {
                uid: doc.id,
                displayName: String(data.displayName || 'Contributor'),
                approvedCount,
                submittedCount,
                rejectedCount,
                lastSubmittedAt: data.lastSubmittedAt || null,
                updatedAt: data.updatedAt || null,
                xp,
                level: getContributorLevel(xp),
            };
        }).sort((a, b) => b.approvedCount - a.approvedCount);

        return NextResponse.json(contributors);
    } catch (error) {
        console.error('Failed to load admin leaderboard:', error);
        return NextResponse.json({ error: 'Failed to load leaderboard' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const admin = await requireAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const db = getAdminDb();
        const body = await request.json();
        const action = cleanText(body.action, 30);

        if (action === 'clear') {
            const snapshot = await db.collection('contributorStats').get();
            if (snapshot.size > 400) return NextResponse.json({ error: 'Too many contributors for a single reset; use a maintenance job' }, { status: 409 });
            const batch = db.batch();
            snapshot.docs.forEach((doc) => batch.update(doc.ref, { approvedCount: 0, updatedAt: Date.now() }));
            const audit = buildAuditRecord({ actor: admin, action: 'leaderboard.clear', targetType: 'leaderboard', metadata: { affected: snapshot.size }, request });
            batch.create(db.collection('auditLogs').doc(audit.id), audit);
            await batch.commit();

            revalidatePath('/', 'layout');
            revalidatePath('/leaderboard');
            revalidatePath('/api/leaderboard');

            return NextResponse.json({
                success: true,
                message: 'Leaderboard cleared. All contributor scores reset to 0.',
            });
        }

        if (action === 'recalculate') {
            // Recalculate approvedCount for every contributor based strictly on actual exams in archive
            const examsSnapshot = await db.collection('exams').get();
            const liveCounts: Record<string, number> = {};

            examsSnapshot.docs.forEach((doc) => {
                const data = doc.data();
                const examsList: Array<{ drive_id?: string; contributorUid?: string }> = data.exams || [];
                examsList.forEach((exam) => {
                    if (exam.contributorUid) {
                        liveCounts[exam.contributorUid] = (liveCounts[exam.contributorUid] || 0) + 1;
                    }
                });
            });

            const statsSnapshot = await db.collection('contributorStats').get();
            if (statsSnapshot.size > 400) return NextResponse.json({ error: 'Too many contributors for a single recalculation; use a maintenance job' }, { status: 409 });
            const batch = db.batch();
            statsSnapshot.docs.forEach((doc) => batch.update(doc.ref, {
                approvedCount: liveCounts[doc.id] || 0, updatedAt: Date.now(),
            }));
            const audit = buildAuditRecord({ actor: admin, action: 'leaderboard.recalculate', targetType: 'leaderboard', metadata: { affected: statsSnapshot.size }, request });
            batch.create(db.collection('auditLogs').doc(audit.id), audit);
            await batch.commit();

            revalidatePath('/', 'layout');
            revalidatePath('/leaderboard');
            revalidatePath('/api/leaderboard');

            return NextResponse.json({
                success: true,
                message: 'Leaderboard successfully recalculated based on active exams in archive.',
            });
        }

        if (action === 'reset_user') {
            const uid = cleanText(body.uid, 100);
            if (!uid) {
                return NextResponse.json({ error: 'User UID is required' }, { status: 400 });
            }

            const userStatsRef = db.collection('contributorStats').doc(uid);
            const userDoc = await userStatsRef.get();
            if (!userDoc.exists) {
                return NextResponse.json({ error: 'Contributor not found' }, { status: 404 });
            }

            const batch = db.batch();
            batch.update(userStatsRef, { approvedCount: 0, updatedAt: Date.now() });
            const audit = buildAuditRecord({ actor: admin, action: 'leaderboard.reset_user', targetType: 'contributor', targetId: uid, request });
            batch.create(db.collection('auditLogs').doc(audit.id), audit);
            await batch.commit();

            revalidatePath('/', 'layout');
            revalidatePath('/leaderboard');
            revalidatePath('/api/leaderboard');

            return NextResponse.json({
                success: true,
                message: `Reset score for contributor ${userDoc.data()?.displayName || uid}.`,
            });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (error) {
        console.error('Failed to perform leaderboard action:', error);
        return NextResponse.json({ error: 'Operation failed' }, { status: 500 });
    }
}

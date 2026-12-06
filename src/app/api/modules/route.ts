import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { requireAdmin } from '@/lib/auth';
import { cleanText } from '@/lib/submissions';
import { writeAuditLog } from '@/lib/audit-log';
import { rejectUntrustedMutation } from '@/lib/request-security';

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
        const system = cleanText(body.system, 10);
        const year = cleanText(body.year, 50);
        const semester = cleanText(body.semester, 10);
        const moduleName = cleanText(body.moduleName, 120);

        if (!['LMD', 'ING'].includes(system) || !year || !/^S\d{1,2}$/.test(semester) || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        // Check if already exists
        const existing = await db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1)
            .get();

        if (!existing.empty) {
            return NextResponse.json({ error: 'Subject already exists in this semester' }, { status: 400 });
        }

        const created = await db.collection('exams').add({
            system,
            year,
            semester,
            module: moduleName,
            exams: [],
            createdAt: Date.now(),
        });
        await writeAuditLog({ actor: admin, action: 'module.create', targetType: 'module', targetId: created.id, metadata: { system, year, semester, moduleName }, request });

        revalidatePath('/', 'layout');
        revalidatePath('/api/exams');
        return NextResponse.json({ success: true, message: 'Subject added successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error adding subject:', error);
        return NextResponse.json({ error: 'Internal server error while saving subject' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    const rejected = rejectUntrustedMutation(request);
    if (rejected) return rejected;
    const admin = await requireAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const db = getAdminDb();
        const body = await request.json();
        const system = cleanText(body.system, 10);
        const year = cleanText(body.year, 50);
        const semester = cleanText(body.semester, 10);
        const moduleName = cleanText(body.moduleName, 120);

        if (!system || !year || !semester || !moduleName) {
            return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
        }

        const snapshot = await db.collection('exams')
            .where('system', '==', system)
            .where('year', '==', year)
            .where('semester', '==', semester)
            .where('module', '==', moduleName)
            .limit(1)
            .get();

        if (snapshot.empty) {
            return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
        }

        const docRef = snapshot.docs[0].ref;
        const docData = snapshot.docs[0].data();
        const exams: Array<{ drive_id?: string; contributorUid?: string } & Record<string, unknown>> = docData.exams || [];

        // Decrement stats for any contributors whose exams were inside this deleted module
        for (const ex of exams) {
            let uid = ex.contributorUid;
            if (ex.drive_id) {
                const subRef = db.collection('submissions').doc(ex.drive_id);
                const subDoc = await subRef.get();
                if (subDoc.exists) {
                    uid = uid || subDoc.data()?.contributorUid;
                    await subRef.update({
                        status: 'rejected',
                        rejectionReason: 'Parent module was deleted by an administrator.',
                        updatedAt: Date.now(),
                    });
                }
            }
            if (uid) {
                const statsRef = db.collection('contributorStats').doc(uid);
                const statsDoc = await statsRef.get();
                if (statsDoc.exists) {
                    const currentCount = Number(statsDoc.data()?.approvedCount || 0);
                    await statsRef.update({
                        approvedCount: Math.max(0, currentCount - 1),
                        updatedAt: Date.now(),
                    });
                }
            }
        }

        await docRef.delete();
        await writeAuditLog({ actor: admin, action: 'module.delete', targetType: 'module', targetId: docRef.id, metadata: { system, year, semester, moduleName, examsRemoved: exams.length }, request });
        revalidatePath('/', 'layout');
        revalidatePath('/leaderboard');
        revalidatePath('/api/leaderboard');
        revalidatePath('/api/exams');

        return NextResponse.json({ success: true, message: 'Subject deleted successfully!' }, { status: 200 });
    } catch (error) {
        console.error('Error deleting subject:', error);
        return NextResponse.json({ error: 'Internal server error while deleting subject' }, { status: 500 });
    }
}

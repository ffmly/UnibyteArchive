import { NextResponse } from 'next/server';
import { getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { getContributorLevel, getPodiumTitle, xpFromApproved } from '@/lib/contributor-rewards';

export const revalidate = 60;

export async function GET() {
    if (!hasFirebaseAdminConfig()) return NextResponse.json([]);
    try {
        const snapshot = await getAdminDb().collection('contributorStats')
            .orderBy('approvedCount', 'desc')
            .limit(100)
            .get();
        const contributors = snapshot.docs.map((doc, index) => {
            const data = doc.data();
            const approvedCount = Number(data.approvedCount || 0);
            const xp = xpFromApproved(approvedCount);
            return {
                uid: doc.id,
                displayName: String(data.displayName || 'Contributor'),
                approvedCount,
                xp,
                level: getContributorLevel(xp),
                honor: getPodiumTitle(index + 1),
            };
        }).filter((entry) => entry.approvedCount > 0);
        return NextResponse.json(contributors);
    } catch (error) {
        console.error('Failed to load leaderboard:', error);
        return NextResponse.json({ error: 'Failed to load leaderboard' }, { status: 500 });
    }
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { getContributorLevel, getPodiumTitle, xpFromApproved } from '@/lib/contributor-rewards';
import LeaderboardClient, { type LeaderboardEntry } from './LeaderboardClient';

export default async function LeaderboardPage() {
    let contributors: LeaderboardEntry[] = [];

    if (hasFirebaseAdminConfig()) {
        try {
            const snapshot = await getAdminDb().collection('contributorStats')
                .orderBy('approvedCount', 'desc')
                .limit(100)
                .get();

            contributors = snapshot.docs.map((doc, index) => {
                const approvedCount = Number(doc.data().approvedCount || 0);
                const xp = xpFromApproved(approvedCount);
                return {
                    uid: doc.id,
                    displayName: String(doc.data().displayName || 'Contributor'),
                    approvedCount,
                    xp,
                    level: getContributorLevel(xp),
                    honor: getPodiumTitle(index + 1),
                };
            }).filter((item) => item.approvedCount > 0);
        } catch {
            /* The public page remains available if Firestore is temporarily unavailable. */
        }
    }

    return <LeaderboardClient initialContributors={contributors} />;
}

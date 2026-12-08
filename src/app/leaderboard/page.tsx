export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { createAdminSupabase } from '@/lib/supabase/admin';
import { getContributorLevel, getPodiumTitle, xpFromApproved } from '@/lib/contributor-rewards';
import LeaderboardClient, { type LeaderboardEntry } from './LeaderboardClient';

export default async function LeaderboardPage() {
    let contributors: LeaderboardEntry[] = [];

        try {
            const { data, error } = await createAdminSupabase().from('contributor_profiles')
                .select('user_id,display_name,approved_count').gt('approved_count', 0)
                .order('approved_count', { ascending: false }).order('updated_at', { ascending: true }).limit(100);
            if (error) throw error;
            contributors = (data || []).map((row, index) => {
                const approvedCount = Number(row.approved_count || 0);
                const xp = xpFromApproved(approvedCount);
                return {
                    uid: row.user_id,
                    displayName: row.display_name || 'Contributor',
                    approvedCount,
                    xp,
                    level: getContributorLevel(xp),
                    honor: getPodiumTitle(index + 1),
                };
            }).filter((item) => item.approvedCount > 0);
        } catch (error) {
            console.error('Leaderboard read failed', error);
        }

    return <LeaderboardClient initialContributors={contributors} />;
}

import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { getContributorLevel, getPodiumTitle, xpFromApproved } from '@/lib/contributor-rewards';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await createAdminSupabase().from('contributor_profiles')
      .select('user_id,display_name,approved_count').gt('approved_count', 0)
      .order('approved_count', { ascending: false }).order('updated_at', { ascending: true }).limit(100);
    if (error) throw error;
    return NextResponse.json((data || []).map((row, index) => {
      const approvedCount = Number(row.approved_count || 0);
      const xp = xpFromApproved(approvedCount);
      return {
        uid: row.user_id,
        displayName: row.display_name,
        approvedCount,
        xp,
        level: getContributorLevel(xp),
        honor: getPodiumTitle(index + 1),
      };
    }), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Leaderboard read failed', error);
    return NextResponse.json({ error: 'Failed to load leaderboard' }, { status: 500 });
  }
}

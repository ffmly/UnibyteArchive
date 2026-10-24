export const XP_PER_APPROVED_CONTRIBUTION = 100;

const LEVELS = [
    { minXp: 0, name: 'New Contributor', icon: '🌱' },
    { minXp: 300, name: 'Archive Builder', icon: '🧱' },
    { minXp: 700, name: 'Knowledge Scout', icon: '🧭' },
    { minXp: 1500, name: 'Knowledge Guardian', icon: '🛡️' },
    { minXp: 3000, name: 'Archive Legend', icon: '👑' },
] as const;

const PODIUM_TITLES = [
    { title: 'Legend of Unibyte', icon: '👑', color: 'amber' },
    { title: 'Guardian of Knowledge', icon: '🛡️', color: 'slate' },
    { title: 'Star Contributor', icon: '⭐', color: 'orange' },
] as const;

export function xpFromApproved(approvedCount: number) {
    return Math.max(0, approvedCount) * XP_PER_APPROVED_CONTRIBUTION;
}

export function getContributorLevel(xp: number) {
    let levelIndex = 0;
    for (let index = 0; index < LEVELS.length; index += 1) {
        if (xp >= LEVELS[index].minXp) levelIndex = index;
    }
    const level = LEVELS[levelIndex];
    const nextLevel = LEVELS[levelIndex + 1];
    const progress = nextLevel
        ? Math.min(100, Math.round(((xp - level.minXp) / (nextLevel.minXp - level.minXp)) * 100))
        : 100;
    return { ...level, level: levelIndex + 1, nextLevelXp: nextLevel?.minXp ?? null, progress };
}

export function getPodiumTitle(rank: number) {
    return PODIUM_TITLES[rank - 1] || null;
}

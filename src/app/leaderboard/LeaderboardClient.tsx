"use client";

import { useEffect, useState, useCallback } from 'react';
import type { getContributorLevel, getPodiumTitle } from '@/lib/contributor-rewards';

export type LeaderboardEntry = {
    uid: string;
    displayName: string;
    approvedCount: number;
    xp: number;
    level: ReturnType<typeof getContributorLevel>;
    honor: ReturnType<typeof getPodiumTitle>;
};

export default function LeaderboardClient({ initialContributors }: { initialContributors: LeaderboardEntry[] }) {
    const [contributors, setContributors] = useState<LeaderboardEntry[]>(initialContributors);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const refreshData = useCallback(async (showIndicator = false) => {
        if (showIndicator) setIsRefreshing(true);
        try {
            const res = await fetch('/api/leaderboard', {
                cache: 'no-store',
                headers: { 'Cache-Control': 'no-cache' },
            });
            if (res.ok) {
                const fresh = await res.json();
                setContributors(fresh);
            }
        } catch (error) {
            console.error('Failed to auto-refresh leaderboard:', error);
        } finally {
            if (showIndicator) setIsRefreshing(false);
        }
    }, []);

    // 1. Silent sync on mount to ensure fresh data after client-side router navigation
    // 2. Refresh on window focus when user returns to this tab
    // 3. Background periodic sync every 20 seconds
    useEffect(() => {
        let isMounted = true;

        const syncFresh = async () => {
            try {
                const res = await fetch('/api/leaderboard', {
                    cache: 'no-store',
                    headers: { 'Cache-Control': 'no-cache' },
                });
                if (res.ok && isMounted) {
                    const fresh = await res.json();
                    setContributors(fresh);
                }
            } catch {
                /* Ignore silent refresh errors */
            }
        };

        const handleFocus = () => {
            void syncFresh();
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void syncFresh();
            }
        };

        window.addEventListener('focus', handleFocus);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        const interval = window.setInterval(() => {
            void syncFresh();
        }, 20000);

        return () => {
            isMounted = false;
            window.removeEventListener('focus', handleFocus);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.clearInterval(interval);
        };
    }, []);

    return (
        <div className="max-w-4xl mx-auto w-full px-4 py-12">
            <div className="text-center mb-8 relative">
                <p className="text-sm font-bold uppercase tracking-[.25em] text-primary-400">Honor board</p>
                <h1 className="text-4xl md:text-5xl font-bold text-primary-900 mt-2">Unibyte Contributors</h1>
                <p className="text-gray-600 mt-3">The students who keep the archive useful for everyone.</p>

                {/* Live Auto-Sync Status & Refresh Button */}
                <div className="mt-4 inline-flex items-center gap-2 bg-white/80 border border-gray-200/80 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-xs text-gray-500 shadow-xs">
                    <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    <span>Live sync</span>
                    <span className="text-gray-300">·</span>
                    <button
                        onClick={() => void refreshData(true)}
                        disabled={isRefreshing}
                        className="hover:text-primary transition-colors flex items-center gap-1 font-medium disabled:opacity-50"
                        title="Click to check for latest updates"
                    >
                        <span className={`inline-block ${isRefreshing ? 'animate-spin' : ''}`}>⟳</span>
                        <span>{isRefreshing ? 'Updating…' : 'Sync now'}</span>
                    </button>
                </div>
            </div>

            {contributors.length === 0 ? (
                <div className="bg-white border border-primary-100 rounded-3xl shadow-xl p-10 text-center text-gray-500">
                    <p className="text-lg font-medium text-gray-700">The board is waiting for its first contributor.</p>
                    <p className="text-sm text-gray-400 mt-1">Submit an exam and get approved to take the #1 spot!</p>
                </div>
            ) : (
                <>
                    {/* Top 3 Podium Cards */}
                    <div className="grid md:grid-cols-3 gap-4 mb-8">
                        {contributors.slice(0, 3).map((person, index) => (
                            <article
                                key={person.uid}
                                className={`relative overflow-hidden rounded-3xl border p-6 text-center shadow-lg transition-all duration-300 ${
                                    index === 0
                                        ? 'md:-translate-y-3 bg-gradient-to-b from-amber-50 to-white border-amber-300 ring-2 ring-amber-300/30'
                                        : index === 1
                                        ? 'bg-gradient-to-b from-slate-50 to-white border-slate-300'
                                        : 'bg-gradient-to-b from-orange-50 to-white border-orange-300'
                                }`}
                            >
                                <div className="text-5xl mb-2">{person.honor?.icon}</div>
                                <div className="text-xs font-black tracking-widest text-gray-500">
                                    #{index + 1} · {person.honor?.title}
                                </div>
                                <h2 className="text-xl font-black text-primary-900 mt-2 break-words">
                                    {person.displayName}
                                </h2>
                                <div className="inline-flex mt-4 rounded-full bg-primary-900 text-white px-4 py-1.5 font-black text-sm">
                                    {person.xp.toLocaleString()} XP
                                </div>
                                <p className="text-sm text-gray-500 mt-3">
                                    {person.level.icon} Level {person.level.level} · {person.level.name}
                                </p>
                                <p className="text-xs text-gray-400 mt-1">{person.approvedCount} approved exams</p>
                            </article>
                        ))}
                    </div>

                    {/* Complete Rankings List */}
                    <div className="bg-white border border-primary-100 rounded-3xl shadow-xl overflow-hidden">
                        {contributors.map((person, index) => (
                            <div
                                key={person.uid}
                                className={`p-5 transition-colors hover:bg-gray-50/50 ${
                                    index !== contributors.length - 1 ? 'border-b border-gray-100' : ''
                                }`}
                            >
                                <div className="flex items-center gap-4">
                                    <div
                                        className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center font-black ${
                                            index === 0
                                                ? 'bg-amber-300 text-amber-900'
                                                : index === 1
                                                ? 'bg-slate-200 text-slate-700'
                                                : index === 2
                                                ? 'bg-orange-200 text-orange-800'
                                                : 'bg-primary-50 text-primary-700'
                                        }`}
                                    >
                                        {index + 1}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="font-bold text-lg text-gray-900 truncate">
                                            {person.displayName}
                                        </div>
                                        <div className="text-sm text-gray-500">
                                            {person.level.icon} {person.level.name} · {person.approvedCount} contributions
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-xl font-black text-primary-600">
                                            {person.xp.toLocaleString()} XP
                                        </div>
                                        {person.honor && (
                                            <div className="text-xs font-bold text-amber-700">
                                                {person.honor.icon} {person.honor.title}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="ml-15 mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-primary-400 to-amber-400 transition-all duration-500"
                                        style={{ width: `${person.level.progress}%` }}
                                    />
                                </div>
                                <div className="ml-15 mt-1 text-[11px] text-gray-400">
                                    {person.level.nextLevelXp
                                        ? `${person.level.nextLevelXp - person.xp} XP to next level`
                                        : 'Maximum level reached'}
                                </div>
                            </div>
                        ))}
                    </div>

                    <p className="text-center text-sm text-gray-500 mt-5">
                        Every approved exam earns 100 XP. Keep sharing, keep climbing.
                    </p>
                </>
            )}
        </div>
    );
}

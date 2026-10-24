import { getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';
import { getContributorLevel, getPodiumTitle, xpFromApproved } from '@/lib/contributor-rewards';

export const revalidate = 60;

export default async function LeaderboardPage() {
    let contributors: { uid: string; displayName: string; approvedCount: number; xp: number; level: ReturnType<typeof getContributorLevel>; honor: ReturnType<typeof getPodiumTitle> }[] = [];
    if (hasFirebaseAdminConfig()) try {
        const snapshot = await getAdminDb().collection('contributorStats').orderBy('approvedCount', 'desc').limit(100).get();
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
    } catch { /* The public page remains available if Firestore is temporarily unavailable. */ }

    return (
        <div className="max-w-4xl mx-auto w-full px-4 py-12">
            <div className="text-center mb-10">
                <p className="text-sm font-bold uppercase tracking-[.25em] text-primary-400">Honor board</p>
                <h1 className="text-4xl md:text-5xl font-bold text-primary-900 mt-2">Unibyte Contributors</h1>
                <p className="text-gray-600 mt-3">The students who keep the archive useful for everyone.</p>
            </div>
            {contributors.length === 0 ? <div className="bg-white border border-primary-100 rounded-3xl shadow-xl"><p className="p-10 text-center text-gray-500">The board is waiting for its first contributor.</p></div> : <>
                <div className="grid md:grid-cols-3 gap-4 mb-8">
                    {contributors.slice(0, 3).map((person, index) => (
                        <article key={person.uid} className={`relative overflow-hidden rounded-3xl border p-6 text-center shadow-lg ${index === 0 ? 'md:-translate-y-3 bg-gradient-to-b from-amber-50 to-white border-amber-300' : index === 1 ? 'bg-gradient-to-b from-slate-50 to-white border-slate-300' : 'bg-gradient-to-b from-orange-50 to-white border-orange-300'}`}>
                            <div className="text-5xl mb-2">{person.honor?.icon}</div>
                            <div className="text-xs font-black tracking-widest text-gray-500">#{index + 1} · {person.honor?.title}</div>
                            <h2 className="text-xl font-black text-primary-900 mt-2 break-words">{person.displayName}</h2>
                            <div className="inline-flex mt-4 rounded-full bg-primary-900 text-white px-4 py-1.5 font-black">{person.xp.toLocaleString()} XP</div>
                            <p className="text-sm text-gray-500 mt-3">{person.level.icon} Level {person.level.level} · {person.level.name}</p>
                            <p className="text-xs text-gray-400 mt-1">{person.approvedCount} approved exams</p>
                        </article>
                    ))}
                </div>
                <div className="bg-white border border-primary-100 rounded-3xl shadow-xl overflow-hidden">
                    {contributors.map((person, index) => (
                        <div key={person.uid} className={`p-5 ${index !== contributors.length - 1 ? 'border-b border-gray-100' : ''}`}>
                            <div className="flex items-center gap-4">
                                <div className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center font-black ${index === 0 ? 'bg-amber-300 text-amber-900' : index === 1 ? 'bg-slate-200 text-slate-700' : index === 2 ? 'bg-orange-200 text-orange-800' : 'bg-primary-50 text-primary-700'}`}>{index + 1}</div>
                                <div className="flex-1 min-w-0"><div className="font-bold text-lg text-gray-900 truncate">{person.displayName}</div><div className="text-sm text-gray-500">{person.level.icon} {person.level.name} · {person.approvedCount} contributions</div></div>
                                <div className="text-right"><div className="text-xl font-black text-primary-600">{person.xp.toLocaleString()} XP</div>{person.honor && <div className="text-xs font-bold text-amber-700">{person.honor.icon} {person.honor.title}</div>}</div>
                            </div>
                            <div className="ml-15 mt-3 h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-amber-400" style={{ width: `${person.level.progress}%` }} /></div>
                            <div className="ml-15 mt-1 text-[11px] text-gray-400">{person.level.nextLevelXp ? `${person.level.nextLevelXp - person.xp} XP to next level` : 'Maximum level reached'}</div>
                        </div>
                    ))}
                </div>
                <p className="text-center text-sm text-gray-500 mt-5">Every approved exam earns 100 XP. Keep sharing, keep climbing.</p>
            </>}
        </div>
    );
}

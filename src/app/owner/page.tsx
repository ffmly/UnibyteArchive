'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Staff = { uid: string; email: string; name: string; role: string; active: boolean; lastLoginAt?: number };
type Log = { id: string; actorUid: string; actorEmail: string; action: string; targetType: string; targetId: string; result: string; createdAt: number; metadata?: Record<string, unknown> };
type Plan = { id: string; title: string; description: string; assigneeUid: string; startAt: number; endAt: number; status: string };
type Overview = { counts: Record<string, number>; staff: Staff[]; logs: Log[]; plans: Plan[]; recentSubmissions: Array<{ id: string; contributorName?: string; moduleName?: string; status?: string; createdAt?: number }> };

export default function OwnerPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'team' | 'audit' | 'calendar'>('overview');
  const [form, setForm] = useState({ name: '', email: '', role: 'reviewer' });
  const [plan, setPlan] = useState({ title: '', description: '', startAt: '', endAt: '', assigneeUid: '' });
  const [onboarding, setOnboarding] = useState<{ uid: string; passwordResetLink: string; verificationLink: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/overview', { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status === 403 ? 'Owner access required. Sign in at /admin, then set SUPABASE_OWNER_USER_IDS in the server environment.' : 'Could not load owner dashboard');
      setData(await res.json()); setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Load failed'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const mutate = async (url: string, method: 'POST' | 'PATCH', body: object) => {
    setBusy(true); setError('');
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Action failed');
      await load();
      return result;
    } catch (err) { setError(err instanceof Error ? err.message : 'Action failed'); return null; }
    finally { setBusy(false); }
  };
  const downloadStaffPdf = async (uid: string, onboardingLink?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/owner/staff/pdf', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid, onboardingLink }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Could not generate PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `unibyte-staff-${uid}.pdf`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not generate PDF'); }
    finally { setBusy(false); }
  };
  const date = (value?: number) => value ? new Date(value).toLocaleString('fr-DZ') : '—';
  const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

  return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm font-bold uppercase tracking-widest text-blue-700">Unibyte / command center</p><h1 className="text-3xl font-bold">Owner Dashboard</h1><p className="mt-1 text-slate-600">Operations, team access, audit trail and launch plan.</p></div>
        <div className="flex gap-3"><Link className="rounded-lg border bg-white px-4 py-2" href="/admin">Admin workspace</Link><button className="rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => void load()}>Refresh</button></div>
      </div>
      {error && <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">{error} {error.includes('Sign in') && <Link className="underline" href="/admin">Open sign in</Link>}</div>}
      {loading && <p>Loading…</p>}
      {data && <>
        <nav className="mb-6 flex flex-wrap gap-2" aria-label="Owner sections">{(['overview', 'team', 'audit', 'calendar'] as const).map((item) => <button key={item} onClick={() => setTab(item)} className={'rounded-lg px-4 py-2 capitalize ' + (tab === item ? 'bg-blue-700 text-white' : 'bg-white text-slate-700 border')}>{item}</button>)}</nav>
        {tab === 'overview' && <><div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(data.counts).map(([key, value]) => <div className={card} key={key}><p className="text-sm capitalize text-slate-500">{key}</p><p className="mt-2 text-3xl font-bold">{value.toLocaleString()}</p></div>)}</div><div className={card}><h2 className="mb-4 text-xl font-bold">Recent submissions</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Contributor</th><th className="p-2">Module</th><th className="p-2">Status</th><th className="p-2">Submitted</th></tr></thead><tbody>{data.recentSubmissions.map((s) => <tr className="border-t" key={s.id}><td className="p-2">{s.contributorName}</td><td className="p-2">{s.moduleName}</td><td className="p-2">{s.status}</td><td className="p-2">{date(s.createdAt)}</td></tr>)}</tbody></table></div></div></>}
        {tab === 'team' && <div className="grid gap-6 lg:grid-cols-3"><form className={card + ' h-fit'} onSubmit={async (e) => { e.preventDefault(); const result = await mutate('/api/owner/staff', 'POST', form); if (result) { setOnboarding({ uid: result.uid, passwordResetLink: result.passwordResetLink, verificationLink: result.verificationLink }); setForm({ name: '', email: '', role: 'reviewer' }); } }}><h2 className="mb-4 text-xl font-bold">Create staff account</h2><label className="block text-sm">Full name<input required className="mb-3 mt-1 w-full rounded-lg border p-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label><label className="block text-sm">Email<input required type="email" className="mb-3 mt-1 w-full rounded-lg border p-2" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></label><label className="block text-sm">Role<select className="mb-4 mt-1 w-full rounded-lg border p-2" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="admin">Admin</option><option value="reviewer">Reviewer</option><option value="operations">Operations</option></select></label><button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Create / grant access</button>{onboarding && <div className="mt-5 break-all rounded-lg bg-amber-50 p-3 text-sm"><p className="font-bold">One-time onboarding links: deliver privately, then clear this page.</p><p className="mt-2">Set password: {onboarding.passwordResetLink}</p>{onboarding.verificationLink && <p className="mt-2">Verify email: {onboarding.verificationLink}</p>}<button type="button" className="mt-3 rounded bg-blue-700 px-3 py-2 text-white" onClick={() => void downloadStaffPdf(onboarding.uid, onboarding.passwordResetLink)}>Download account PDF</button><button type="button" className="mt-3 ml-3 underline" onClick={() => setOnboarding(null)}>Clear links</button></div>}</form><div className={card + ' lg:col-span-2'}><h2 className="mb-4 text-xl font-bold">Staff and permissions</h2><div className="space-y-3">{data.staff.map((person) => <div key={person.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div><p className="font-semibold">{person.name} <span className={person.active ? 'text-green-700' : 'text-red-700'}>({person.active ? 'active' : 'disabled'})</span></p><p className="text-sm text-slate-500">{person.email} · last login {date(person.lastLoginAt)}</p></div><div className="flex gap-2"><select aria-label={'Role for ' + person.name} className="rounded border p-2" value={person.role} onChange={(e) => void mutate('/api/owner/staff', 'PATCH', { uid: person.uid, role: e.target.value, active: person.active })}><option value="admin">Admin</option><option value="reviewer">Reviewer</option><option value="operations">Operations</option></select><button disabled={busy} className="rounded border px-3" onClick={() => void mutate('/api/owner/staff', 'PATCH', { uid: person.uid, role: person.role, active: !person.active })}>{person.active ? 'Disable' : 'Enable'}</button><button disabled={busy} className="rounded border px-3" onClick={() => void downloadStaffPdf(person.uid)}>PDF</button></div></div>)}</div><p className="mt-4 text-sm text-slate-500">Owner accounts are managed through SUPABASE_OWNER_USER_IDS.</p></div></div>}
        {tab === 'audit' && <div className={card}><h2 className="mb-4 text-xl font-bold">Latest 100 audit events</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Time</th><th className="p-2">Actor</th><th className="p-2">Action</th><th className="p-2">Target</th><th className="p-2">Result</th></tr></thead><tbody>{data.logs.map((log) => <tr key={log.id} className="border-t"><td className="p-2 whitespace-nowrap">{date(log.createdAt)}</td><td className="p-2">{log.actorEmail || log.actorUid}</td><td className="p-2 font-mono">{log.action}</td><td className="p-2">{log.targetType} / {log.targetId}</td><td className="p-2">{log.result}</td></tr>)}</tbody></table></div></div>}
        {tab === 'calendar' && <div className="grid gap-6 lg:grid-cols-3"><form className={card + ' h-fit'} onSubmit={async (e) => { e.preventDefault(); if (await mutate('/api/owner/plans', 'POST', plan)) setPlan({ title: '', description: '', startAt: '', endAt: '', assigneeUid: '' }); }}><h2 className="mb-4 text-xl font-bold">Plan an activity</h2><label className="block text-sm">Title<input required className="mb-3 mt-1 w-full rounded border p-2" value={plan.title} onChange={(e) => setPlan({ ...plan, title: e.target.value })}/></label><label className="block text-sm">Description<textarea className="mb-3 mt-1 w-full rounded border p-2" value={plan.description} onChange={(e) => setPlan({ ...plan, description: e.target.value })}/></label><label className="block text-sm">Starts<input required type="datetime-local" className="mb-3 mt-1 w-full rounded border p-2" value={plan.startAt} onChange={(e) => setPlan({ ...plan, startAt: e.target.value })}/></label><label className="block text-sm">Ends<input type="datetime-local" className="mb-3 mt-1 w-full rounded border p-2" value={plan.endAt} onChange={(e) => setPlan({ ...plan, endAt: e.target.value })}/></label><label className="block text-sm">Responsible<select className="mb-4 mt-1 w-full rounded border p-2" value={plan.assigneeUid} onChange={(e) => setPlan({ ...plan, assigneeUid: e.target.value })}><option value="">Owner / unassigned</option>{data.staff.filter((p) => p.active).map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}</select></label><button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-white">Add to plan</button></form><div className={card + ' lg:col-span-2'}><h2 className="mb-4 text-xl font-bold">Activity calendar</h2><div className="space-y-3">{data.plans.map((item) => <div key={item.id} className="rounded-lg border p-4"><p className="font-semibold">{item.title}</p><p className="text-sm text-slate-600">{date(item.startAt)} → {date(item.endAt)} · {data.staff.find((p) => p.uid === item.assigneeUid)?.name || 'Owner'}</p><p className="my-2 text-sm">{item.description}</p><select aria-label={'Status for ' + item.title} className="rounded border p-1 text-sm" value={item.status} onChange={(e) => void mutate('/api/owner/plans', 'PATCH', { id: item.id, status: e.target.value })}><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></div>)}</div></div></div>}
      </>}
    </div>
  </main>;
}

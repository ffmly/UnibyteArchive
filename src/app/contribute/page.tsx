"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
    createUserWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signOut,
    updateProfile,
} from '@firebase/auth';
import { getFirebaseClientAuth } from '@/lib/firebase-client';
import { getContributorLevel, xpFromApproved } from '@/lib/contributor-rewards';

type SessionUser = { uid: string; email: string; name: string; emailVerified: boolean; isAdmin: boolean };
type Module = { system: string; year: string; semester: string; module: string };
type Submission = {
    id: string; moduleName: string; system: string; academicYear: string; semester: string;
    status: 'pending' | 'approved' | 'rejected'; rejectionReason?: string; createdAt: number; driveUrl: string;
};
type Stats = { submittedCount?: number; approvedCount?: number; rejectedCount?: number };

const initialForm = {
    system: 'LMD', academicYear: 'L1', semester: 'S1', moduleName: '',
    examYear: new Date().getFullYear().toString(), university: 'Ammar Telidji University', driveUrl: '', contributorName: '',
};

export default function ContributePage() {
    const [user, setUser] = useState<SessionUser | null>(null);
    const [loading, setLoading] = useState(true);
    const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
    const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
    const [modules, setModules] = useState<Module[]>([]);
    const [submissions, setSubmissions] = useState<Submission[]>([]);
    const [stats, setStats] = useState<Stats>({});
    const [form, setForm] = useState(initialForm);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const loadDashboard = useCallback(async () => {
        const [sessionRes, modulesRes] = await Promise.all([fetch('/api/session'), fetch('/api/exams')]);
        const session = await sessionRes.json();
        const moduleData = modulesRes.ok ? await modulesRes.json() : [];
        setModules(moduleData);
        if (session.authenticated) {
            setUser(session.user);
            setForm((current) => ({ ...current, contributorName: current.contributorName || session.user.name }));
            const dashboardRes = await fetch('/api/submissions');
            if (dashboardRes.ok) {
                const dashboard = await dashboardRes.json();
                setSubmissions(dashboard.submissions);
                setStats(dashboard.stats);
            }
        } else {
            setUser(null);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => { void loadDashboard().catch(() => setLoading(false)); }, 0);
        return () => window.clearTimeout(timer);
    }, [loadDashboard]);

    const availableYears = useMemo(() => [...new Set(modules.filter((item) => item.system === form.system).map((item) => item.year))], [modules, form.system]);
    const availableSemesters = useMemo(() => [...new Set(modules.filter((item) => item.system === form.system && item.year === form.academicYear).map((item) => item.semester))], [modules, form.system, form.academicYear]);
    const availableModules = useMemo(() => modules.filter((item) => item.system === form.system && item.year === form.academicYear && item.semester === form.semester), [modules, form.system, form.academicYear, form.semester]);
    const contributorXp = xpFromApproved(stats.approvedCount || 0);
    const contributorLevel = getContributorLevel(contributorXp);

    async function handleAuth(event: FormEvent) {
        event.preventDefault();
        setBusy(true); setMessage(null);
        try {
            const auth = getFirebaseClientAuth();
            let credential;
            if (authMode === 'signup') {
                if (authForm.name.trim().length < 2) throw new Error('Choose a public contributor name');
                credential = await createUserWithEmailAndPassword(auth, authForm.email, authForm.password);
                await updateProfile(credential.user, { displayName: authForm.name.trim() });
                await sendEmailVerification(credential.user);
            } else {
                credential = await signInWithEmailAndPassword(auth, authForm.email, authForm.password);
            }
            const idToken = await credential.user.getIdToken(true);
            const response = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }) });
            if (!response.ok) throw new Error((await response.json()).error || 'Could not create session');
            await loadDashboard();
            setMessage({ type: 'success', text: authMode === 'signup' ? 'Account created. Check your inbox to verify your email.' : 'Welcome back!' });
        } catch (error) {
            setMessage({ type: 'error', text: error instanceof Error ? error.message.replace('Firebase: ', '') : 'Authentication failed' });
        } finally { setBusy(false); }
    }

    async function handleLogout() {
        await fetch('/api/session', { method: 'DELETE' });
        try { await signOut(getFirebaseClientAuth()); } catch { /* The server session is already cleared. */ }
        setUser(null); setSubmissions([]); setStats({});
    }

    async function handlePasswordReset() {
        if (!authForm.email) {
            setMessage({ type: 'error', text: 'Enter your email first.' });
            return;
        }
        try {
            await sendPasswordResetEmail(getFirebaseClientAuth(), authForm.email);
            setMessage({ type: 'success', text: 'Password reset email sent.' });
        } catch {
            setMessage({ type: 'error', text: 'Could not send the reset email. Check the address and try again.' });
        }
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault(); setBusy(true); setMessage(null);
        try {
            const response = await fetch('/api/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Submission failed');
            setForm((current) => ({ ...current, driveUrl: '' }));
            setMessage({ type: 'success', text: 'Your exam was sent to the review team.' });
            await loadDashboard();
        } catch (error) {
            setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Submission failed' });
        } finally { setBusy(false); }
    }

    if (loading) return <div className="max-w-6xl mx-auto w-full p-8 text-primary-700">Loading contributor space…</div>;

    if (!user) return (
        <div className="max-w-md mx-auto w-full px-4 py-16">
            <div className="bg-white border border-primary-100 shadow-xl rounded-3xl p-7">
                <p className="text-sm font-bold uppercase tracking-widest text-primary-400">Unibyte Contributors</p>
                <h1 className="text-3xl font-bold text-primary-900 mt-2">{authMode === 'login' ? 'Welcome back' : 'Join the crew'}</h1>
                <p className="text-gray-600 mt-2">Share useful exam resources and earn your place on the honor board.</p>
                {message && <div className={`mt-5 p-3 rounded-xl ${message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{message.text}</div>}
                <form onSubmit={handleAuth} className="space-y-4 mt-7">
                    {authMode === 'signup' && <input required minLength={2} maxLength={60} placeholder="Public contributor name" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} className="w-full border rounded-xl p-3" />}
                    <input required type="email" autoComplete="email" placeholder="Email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className="w-full border rounded-xl p-3" />
                    <input required minLength={8} type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} placeholder="Password (8+ characters)" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className="w-full border rounded-xl p-3" />
                    <button disabled={busy} className="w-full bg-primary text-white rounded-xl p-3 font-bold disabled:opacity-50">{busy ? 'Please wait…' : authMode === 'login' ? 'Sign in' : 'Create contributor account'}</button>
                </form>
                <button onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setMessage(null); }} className="w-full text-primary-600 text-sm font-semibold mt-5">{authMode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}</button>
                {authMode === 'login' && <button onClick={handlePasswordReset} className="w-full text-gray-500 text-sm mt-3">Forgot password?</button>}
            </div>
        </div>
    );

    return (
        <div className="max-w-6xl mx-auto w-full px-4 py-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div><p className="text-sm font-bold uppercase tracking-widest text-primary-400">Unibyte Contributors</p><h1 className="text-4xl font-bold text-primary-900">Hey, {user.name}</h1></div>
                <button onClick={handleLogout} className="text-red-600 border border-red-200 px-4 py-2 rounded-xl">Sign out</button>
            </div>
            {!user.emailVerified && <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-xl mb-6">Verify your email from the link we sent before submitting an exam. Then sign out and back in.</div>}
            {message && <div className={`mb-6 p-4 rounded-xl ${message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{message.text}</div>}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                {[['Sent', stats.submittedCount || 0], ['Approved', stats.approvedCount || 0], ['Rejected', stats.rejectedCount || 0], ['XP', contributorXp]].map(([label, value]) => <div key={String(label)} className="bg-white border rounded-2xl p-4 text-center shadow-sm"><div className="text-3xl font-bold text-primary-700">{value}</div><div className="text-sm text-gray-500">{label}</div></div>)}
            </div>
            <div className="bg-white border rounded-2xl p-4 mb-8 shadow-sm">
                <div className="flex justify-between gap-3 text-sm"><strong>{contributorLevel.icon} Level {contributorLevel.level} · {contributorLevel.name}</strong><span className="text-gray-500">{contributorLevel.nextLevelXp ? `${contributorLevel.nextLevelXp - contributorXp} XP to next level` : 'Maximum level'}</span></div>
                <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-amber-400" style={{ width: `${contributorLevel.progress}%` }} /></div>
            </div>
            <div className="grid lg:grid-cols-[1.15fr_.85fr] gap-8">
                <form onSubmit={handleSubmit} className="bg-white border rounded-3xl p-6 shadow-sm space-y-4">
                    <div><h2 className="text-2xl font-bold text-primary-900">Submit an exam</h2><p className="text-gray-500 text-sm">Use a Google Drive link accessible to anyone with the link.</p></div>
                    <div className="grid sm:grid-cols-3 gap-3">
                        <select value={form.system} onChange={(e) => { const system = e.target.value; const year = modules.find((m) => m.system === system)?.year || ''; const semester = modules.find((m) => m.system === system && m.year === year)?.semester || ''; setForm({ ...form, system, academicYear: year, semester, moduleName: '' }); }} className="border rounded-xl p-3"><option>LMD</option><option>ING</option></select>
                        <select required value={form.academicYear} onChange={(e) => { const academicYear = e.target.value; const semester = modules.find((m) => m.system === form.system && m.year === academicYear)?.semester || ''; setForm({ ...form, academicYear, semester, moduleName: '' }); }} className="border rounded-xl p-3"><option value="">Year</option>{availableYears.map((year) => <option key={year}>{year}</option>)}</select>
                        <select required value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value, moduleName: '' })} className="border rounded-xl p-3"><option value="">Semester</option>{availableSemesters.map((semester) => <option key={semester}>{semester}</option>)}</select>
                    </div>
                    <select required value={form.moduleName} onChange={(e) => setForm({ ...form, moduleName: e.target.value })} className="w-full border rounded-xl p-3"><option value="">Select module</option>{availableModules.map((item) => <option key={item.module}>{item.module}</option>)}</select>
                    <div className="grid sm:grid-cols-2 gap-3"><input required maxLength={20} placeholder="Exam year (e.g. 2025)" value={form.examYear} onChange={(e) => setForm({ ...form, examYear: e.target.value })} className="border rounded-xl p-3" /><input required maxLength={160} placeholder="University" value={form.university} onChange={(e) => setForm({ ...form, university: e.target.value })} className="border rounded-xl p-3" /></div>
                    <input required type="url" placeholder="https://drive.google.com/file/d/..." value={form.driveUrl} onChange={(e) => setForm({ ...form, driveUrl: e.target.value })} className="w-full border rounded-xl p-3" />
                    <input required minLength={2} maxLength={60} placeholder="Name shown on honor board" value={form.contributorName} onChange={(e) => setForm({ ...form, contributorName: e.target.value })} className="w-full border rounded-xl p-3" />
                    <button disabled={busy || !user.emailVerified || availableModules.length === 0} className="w-full bg-primary text-white rounded-xl p-3 font-bold disabled:opacity-50">{busy ? 'Sending…' : 'Send for review'}</button>
                </form>
                <section className="bg-white border rounded-3xl p-6 shadow-sm">
                    <h2 className="text-2xl font-bold text-primary-900 mb-4">Your submissions</h2>
                    <div className="space-y-3 max-h-[560px] overflow-auto">
                        {submissions.length === 0 && <p className="text-gray-500">Nothing submitted yet.</p>}
                        {submissions.map((item) => <div key={item.id} className="border rounded-2xl p-4"><div className="flex justify-between gap-3"><div className="font-bold">{item.moduleName}</div><span className={`text-xs font-bold px-2 py-1 rounded-full ${item.status === 'approved' ? 'bg-green-100 text-green-700' : item.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{item.status}</span></div><div className="text-xs text-gray-500 mt-1">{item.system} · {item.academicYear} · {item.semester} · {new Date(item.createdAt).toLocaleDateString()}</div>{item.rejectionReason && <div className="mt-3 bg-red-50 text-red-700 text-sm p-3 rounded-xl"><strong>Reason:</strong> {item.rejectionReason}</div>}</div>)}
                    </div>
                </section>
            </div>
        </div>
    );
}

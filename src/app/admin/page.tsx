"use client";

import { useState, useEffect } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";
import { signInWithEmailAndPassword, signOut } from "@firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase-client";

type Tab = 'overview' | 'submissions' | 'subjects' | 'exams';
type ReviewSubmission = { id: string; contributorName: string; contributorEmail: string; system: string; academicYear: string; semester: string; moduleName: string; examYear: string; university: string; driveUrl: string; status: string; createdAt: number; rejectionReason?: string };
type ExamRecord = { year: string; university: string; drive_id: string; contributorName?: string };
type SubjectRecord = { id?: string; system: string; year: string; semester: string; module: string; exams?: ExamRecord[] };

export default function AdminDashboard() {
    const [activeTab, setActiveTab] = useState<Tab>('overview');

    // Auth States
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isAuthLoading, setIsAuthLoading] = useState(true);
    const [loginForm, setLoginForm] = useState({ email: '', password: '' });
    const [loginError, setLoginError] = useState('');

    // Data State
    const [analytics, setAnalytics] = useState<Record<string, number>>({});
    const [examsData, setExamsData] = useState<SubjectRecord[]>([]);
    const [reviewSubmissions, setReviewSubmissions] = useState<ReviewSubmission[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(true);

    // Form States
    const [subjectForm, setSubjectForm] = useState({ system: "LMD", year: "L1", semester: "S1", moduleName: "" });
    const [examForm, setExamForm] = useState({ subjectIndex: 0, examYear: new Date().getFullYear().toString(), university: "Ammar Telidji University", drive_id: "" });

    // UI States
    const [status, setStatus] = useState<{ type: 'success' | 'error' | '', message: string }>({ type: '', message: '' });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const lmdYears = ["L1", "L2", "L3", "M1", "M2"];
    const ingYears = ["1st Year (CP1)", "2nd Year (CP2)", "3rd Year (CS1)", "4th Year (CS2)", "5th Year (CS3)"];

    // Auth Persistence Check 
    useEffect(() => {
        const checkAuth = async () => {
            try {
                const res = await fetch('/api/auth');
                const data = await res.json();
                if (data.authenticated) {
                    setIsAuthenticated(true);
                }
            } catch (error) {
                console.error("Auth check failed", error);
            } finally {
                setIsAuthLoading(false);
            }
        };
        checkAuth();
    }, []);

    // Fetch Data
    const fetchData = async () => {
        setIsLoadingData(true);
        try {
            const [analyticsRes, examsRes, submissionsRes] = await Promise.all([
                fetch('/api/analytics'),
                fetch('/api/exams'),
                fetch('/api/admin/submissions')
            ]);

            if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
            if (examsRes.ok) setExamsData(await examsRes.json());
            if (submissionsRes.ok) setReviewSubmissions(await submissionsRes.json());
        } catch (error) {
            console.error("Error fetching data", error);
        } finally {
            setIsLoadingData(false);
        }
    };

    useEffect(() => {
        if (isAuthenticated) {
            const timer = window.setTimeout(() => { void fetchData(); }, 0);
            return () => window.clearTimeout(timer);
        }
    }, [activeTab, isAuthenticated]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoginError('');
        setIsSubmitting(true);
        try {
            const credential = await signInWithEmailAndPassword(getFirebaseClientAuth(), loginForm.email, loginForm.password);
            const idToken = await credential.user.getIdToken(true);
            const res = await fetch('/api/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken })
            });
            if (res.ok) {
                setIsAuthenticated(true);
            } else {
                const data = await res.json();
                setLoginError(data.error || 'Invalid credentials');
            }
        } catch (error) {
            setLoginError(error instanceof Error ? error.message.replace('Firebase: ', '') : 'Network Error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleLogout = async () => {
        await fetch('/api/auth', { method: 'DELETE' });
        try { await signOut(getFirebaseClientAuth()); } catch { /* Session is already cleared. */ }
        setIsAuthenticated(false);
        setLoginForm({ email: '', password: '' });
    };

    const handleReview = async (submission: ReviewSubmission, decision: 'approved' | 'rejected') => {
        const rejectionReason = decision === 'rejected' ? prompt('Give the contributor a clear reason for rejection:')?.trim() : '';
        if (decision === 'rejected' && (!rejectionReason || rejectionReason.length < 5)) return;
        setIsSubmitting(true); setStatus({ type: '', message: '' });
        try {
            const response = await fetch('/api/admin/submissions', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: submission.id, decision, rejectionReason }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Review failed');
            setStatus({ type: 'success', message: decision === 'approved' ? 'Submission approved and published.' : 'Submission rejected with feedback.' });
            await fetchData();
        } catch (error) {
            setStatus({ type: 'error', message: error instanceof Error ? error.message : 'Review failed' });
        } finally { setIsSubmitting(false); }
    };

    const handleSubjectSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });

        try {
            const res = await fetch("/api/modules", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(subjectForm),
            });
            const data = await res.json();
            if (res.ok) {
                setStatus({ type: 'success', message: 'Subject created successfully!' });
                setSubjectForm(prev => ({ ...prev, moduleName: "" }));
                fetchData(); // Refresh
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to add subject' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteSubject = async (subject: SubjectRecord) => {
        if (!confirm(`Are you sure you want to delete ${subject.module}? ALL exams inside it will be lost.`)) return;
        setIsSubmitting(true);
        try {
            const res = await fetch("/api/modules", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ system: subject.system, year: subject.year, semester: subject.semester, moduleName: subject.module }),
            });
            if (res.ok) {
                fetchData(); // Refresh
                setStatus({ type: 'success', message: 'Subject deleted!' });
            } else {
                setStatus({ type: 'error', message: 'Failed to delete.' });
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    const handleExamSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });

        const targetSubject = examsData[examForm.subjectIndex];
        if (!targetSubject) {
            setStatus({ type: 'error', message: 'Please select a subject first.' });
            setIsSubmitting(false);
            return;
        }

        try {
            const payload = {
                system: targetSubject.system,
                year: targetSubject.year,
                semester: targetSubject.semester,
                moduleName: targetSubject.module,
                examYear: examForm.examYear,
                university: examForm.university,
                drive_id: examForm.drive_id
            };

            const res = await fetch("/api/exams", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (res.ok) {
                setStatus({ type: 'success', message: 'Exam linked to subject successfully!' });
                setExamForm(prev => ({ ...prev, drive_id: "" }));
                fetchData(); // Refresh
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to link exam' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteExam = async (subject: SubjectRecord, drive_id: string) => {
        if (!confirm(`Are you sure you want to completely remove this exam from ${subject.module}?`)) return;
        setIsSubmitting(true);
        try {
            const res = await fetch("/api/exams", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ system: subject.system, year: subject.year, semester: subject.semester, moduleName: subject.module, drive_id }),
            });
            if (res.ok) {
                fetchData(); // Refresh
                setStatus({ type: 'success', message: 'Exam detached!' });
            } else {
                setStatus({ type: 'error', message: 'Failed to delete.' });
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isAuthLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-white">
                <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="max-w-md mx-auto w-full px-4 pt-20 pb-40">
                <Breadcrumbs items={[{ label: "Admin Login" }]} />
                <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-8 mt-8 relative overflow-hidden">
                    <div className="absolute -top-32 -right-32 w-64 h-64 bg-primary-100 rounded-full blur-3xl opacity-50 z-0 pointer-events-none"></div>
                    <div className="relative z-10">
                        <h2 className="text-3xl font-bold text-primary-900 mb-2 text-center text-gradient">Unibyte Admin</h2>
                        <p className="text-gray-500 mb-8 text-center text-sm">Sign in to access the secure archive management dashboard.</p>

                        {loginError && (
                            <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm text-center border border-red-100">
                                {loginError}
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Admin email</label>
                                <input type="email" autoComplete="email" required value={loginForm.email} onChange={e => setLoginForm({ ...loginForm, email: e.target.value })} className="w-full border-gray-300 border p-3 rounded-lg focus:ring-primary-500 focus:border-primary-500 outline-none transition-all" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                                <input type="password" autoComplete="current-password" required value={loginForm.password} onChange={e => setLoginForm({ ...loginForm, password: e.target.value })} className="w-full border-gray-300 border p-3 rounded-lg focus:ring-primary-500 focus:border-primary-500 outline-none transition-all" />
                            </div>
                            <button type="submit" disabled={isSubmitting} className="w-full bg-primary hover:bg-primary-hover text-white py-3 rounded-xl font-semibold shadow-md transition-all mt-6 disabled:opacity-50">
                                {isSubmitting ? 'Authenticating...' : 'Sign In'}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    // Helpers for dropdowns
    const currentSubjectYears = subjectForm.system === "LMD" ? lmdYears : ingYears;
    let subjectSemesters: string[] = [];
    if (subjectForm.system === "LMD") {
        switch (subjectForm.year) {
            case "L1": subjectSemesters = ["S1", "S2"]; break;
            case "L2": subjectSemesters = ["S3", "S4"]; break;
            case "L3": subjectSemesters = ["S5", "S6"]; break;
            case "M1": subjectSemesters = ["S1", "S2"]; break;
            case "M2": subjectSemesters = ["S3", "S4"]; break;
            default: subjectSemesters = ["S1", "S2"]; break;
        }
    } else {
        switch (subjectForm.year) {
            case "1st Year (CP1)": subjectSemesters = ["S1", "S2"]; break;
            case "2nd Year (CP2)": subjectSemesters = ["S3", "S4"]; break;
            case "3rd Year (CS1)": subjectSemesters = ["S5", "S6"]; break;
            case "4th Year (CS2)": subjectSemesters = ["S7", "S8"]; break;
            case "5th Year (CS3)": subjectSemesters = ["S9", "S10"]; break;
            default: subjectSemesters = ["S1", "S2"]; break;
        }
    }

    // Calc totals
    const totalViews = Object.values(analytics).reduce((a, b) => a + b, 0);
    const totalSubjects = examsData.length;
    const totalExams = examsData.reduce((acc, curr) => acc + (curr.exams?.length || 0), 0);

    // Sort analytics by highest views
    const topPages = Object.entries(analytics).sort((a, b) => b[1] - a[1]).slice(0, 5);

    return (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
            <Breadcrumbs items={[{ label: "Advanced Admin Console" }]} />

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 mt-8 relative overflow-hidden flex flex-col md:flex-row min-h-[600px]">
                {/* Branding Blob */}
                <div className="absolute -top-32 -right-32 w-64 h-64 bg-primary-100 rounded-full blur-3xl opacity-50 z-0 pointer-events-none"></div>

                {/* Sidebar Navigation */}
                <div className="w-full md:w-64 bg-gray-50 border-r border-gray-100 p-6 z-10 flex flex-col gap-2">
                    <h2 className="text-xl font-bold text-primary-900 mb-6">Admin Panel</h2>
                    <button onClick={() => { setActiveTab('overview'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'overview' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Overview & Analytics</button>
                    <button onClick={() => { setActiveTab('submissions'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'submissions' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Contributor Review ({reviewSubmissions.filter((item) => item.status === 'pending').length})</button>
                    <button onClick={() => { setActiveTab('subjects'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'subjects' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Subject Management</button>
                    <button onClick={() => { setActiveTab('exams'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'exams' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Exam Assignment</button>

                    <button onClick={handleLogout} className="mt-auto text-left px-4 py-3 rounded-xl font-medium text-red-500 hover:bg-red-50 transition-colors">Sign Out</button>
                </div>

                {/* Content Area */}
                <div className="flex-1 p-6 md:p-10 z-10 overflow-y-auto w-full max-w-full">
                    {status.message && (
                        <div className={`p-4 mb-8 rounded-lg ${status.type === 'success' ? 'bg-green-50 text-green-800 border-l-4 border-green-500' : 'bg-red-50 text-red-800 border-l-4 border-red-500'}`}>
                            <p className="font-medium">{status.message}</p>
                        </div>
                    )}

                    {isLoadingData && !examsData.length ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-pulse flex flex-col items-center">
                                <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin mb-4"></div>
                                <span className="text-gray-500 font-medium">Loading Database...</span>
                            </div>
                        </div>
                    ) : (
                        <>
                            {activeTab === 'overview' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Platform Overview</h1>
                                    <p className="text-gray-500 mb-8">High-level metrics and site activity.</p>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-10">
                                        <div className="bg-gradient-to-br from-primary-50 to-white p-6 rounded-2xl border border-primary-100 shadow-sm">
                                            <h3 className="text-primary-800 font-semibold mb-1">Total Page Visits</h3>
                                            <p className="text-4xl font-bold text-primary-600">{totalViews}</p>
                                        </div>
                                        <div className="bg-gradient-to-br from-blue-50 to-white p-6 rounded-2xl border border-blue-100 shadow-sm">
                                            <h3 className="text-blue-800 font-semibold mb-1">Active Subjects</h3>
                                            <p className="text-4xl font-bold text-blue-600">{totalSubjects}</p>
                                        </div>
                                        <div className="bg-gradient-to-br from-green-50 to-white p-6 rounded-2xl border border-green-100 shadow-sm">
                                            <h3 className="text-green-800 font-semibold mb-1">Exams Hosted</h3>
                                            <p className="text-4xl font-bold text-green-600">{totalExams}</p>
                                        </div>
                                    </div>

                                    <h3 className="text-xl font-bold text-gray-800 mb-4 border-b pb-2">Top Visited Pages</h3>
                                    <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
                                        {topPages.length > 0 ? topPages.map(([path, count], i) => (
                                            <div key={path} className={`flex justify-between items-center p-4 ${i !== topPages.length - 1 ? 'border-b border-gray-100' : ''}`}>
                                                <span className="font-mono text-sm text-gray-600">{path}</span>
                                                <span className="bg-primary/10 text-primary font-bold px-3 py-1 rounded-full text-sm">{count} views</span>
                                            </div>
                                        )) : <p className="p-4 text-gray-500">No visits recorded yet.</p>}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'submissions' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Contributor Review</h1>
                                    <p className="text-gray-500 mb-8">Verify the Drive file and metadata before publishing it in the archive.</p>
                                    <div className="space-y-4">
                                        {reviewSubmissions.filter((item) => item.status === 'pending').length === 0 && <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-5">All caught up — there are no pending submissions.</div>}
                                        {reviewSubmissions.filter((item) => item.status === 'pending').map((item) => (
                                            <article key={item.id} className="border rounded-2xl p-5 bg-white shadow-sm">
                                                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                                    <div>
                                                        <h3 className="text-lg font-bold text-gray-900">{item.moduleName} · Exam {item.examYear}</h3>
                                                        <p className="text-sm text-gray-600 mt-1">{item.system} / {item.academicYear} / {item.semester} · {item.university}</p>
                                                        <p className="text-sm text-primary-700 mt-2">By <strong>{item.contributorName}</strong> <span className="text-gray-400">({item.contributorEmail})</span></p>
                                                        <p className="text-xs text-gray-400 mt-1">Submitted {new Date(item.createdAt).toLocaleString()}</p>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2">
                                                        <a href={item.driveUrl} target="_blank" rel="noreferrer" className="border border-primary-200 text-primary-700 px-4 py-2 rounded-xl font-semibold">Open Drive</a>
                                                        <button disabled={isSubmitting} onClick={() => handleReview(item, 'approved')} className="bg-green-600 text-white px-4 py-2 rounded-xl font-semibold disabled:opacity-50">Approve</button>
                                                        <button disabled={isSubmitting} onClick={() => handleReview(item, 'rejected')} className="bg-red-600 text-white px-4 py-2 rounded-xl font-semibold disabled:opacity-50">Reject</button>
                                                    </div>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                    {reviewSubmissions.some((item) => item.status !== 'pending') && <div className="mt-10"><h2 className="text-xl font-bold mb-3">Recent decisions</h2><div className="space-y-2">{reviewSubmissions.filter((item) => item.status !== 'pending').slice(0, 15).map((item) => <div key={item.id} className="flex justify-between gap-3 border rounded-xl p-3 text-sm"><span>{item.contributorName} · {item.moduleName}</span><span className={item.status === 'approved' ? 'text-green-700 font-bold' : 'text-red-700 font-bold'}>{item.status}</span></div>)}</div></div>}
                                </div>
                            )}

                            {activeTab === 'subjects' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Subject Management</h1>
                                    <p className="text-gray-500 mb-8">Create core module categories to attach exams to.</p>

                                    <form onSubmit={handleSubjectSubmit} className="bg-gray-50 p-6 rounded-xl border border-gray-200 mb-10 shadow-inner">
                                        <h3 className="font-bold text-gray-800 mb-4">Create New Subject</h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                                            <select value={subjectForm.system} onChange={(e) => {
                                                const sys = e.target.value;
                                                setSubjectForm({ ...subjectForm, system: sys, year: sys === "LMD" ? "L1" : "1st Year (CP1)", semester: "S1" });
                                            }} className="border p-2.5 rounded-lg">
                                                <option value="LMD">LMD</option><option value="ING">ING</option>
                                            </select>

                                            <select value={subjectForm.year} onChange={(e) => {
                                                const y = e.target.value;
                                                let s = "S1";
                                                if (y === "L2" || y === "M2" || y === "2nd Year (CP2)") s = "S3";
                                                if (y === "L3" || y === "3rd Year (CS1)") s = "S5";
                                                if (y === "4th Year (CS2)") s = "S7";
                                                if (y === "5th Year (CS3)") s = "S9";
                                                setSubjectForm({ ...subjectForm, year: y, semester: s });
                                            }} className="border p-2.5 rounded-lg">
                                                {currentSubjectYears.map(y => <option key={y} value={y}>{y}</option>)}
                                            </select>

                                            <select value={subjectForm.semester} onChange={(e) => setSubjectForm({ ...subjectForm, semester: e.target.value })} className="border p-2.5 rounded-lg">
                                                {subjectSemesters.map(s => <option key={s} value={s}>{s}</option>)}
                                            </select>

                                            <input required type="text" placeholder="Module Name" value={subjectForm.moduleName} onChange={e => setSubjectForm({ ...subjectForm, moduleName: e.target.value })} className="border p-2.5 rounded-lg font-medium" />
                                        </div>
                                        <button disabled={isSubmitting} type="submit" className="bg-primary hover:bg-primary-hover text-white px-6 py-2 rounded-lg font-medium w-full sm:w-auto shadow disabled:opacity-50">
                                            + Add Subject
                                        </button>
                                    </form>

                                    <h3 className="text-xl font-bold text-gray-800 mb-4 border-b pb-2">Existing Subjects</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[500px] overflow-y-auto pr-2 pb-10">
                                        {examsData.map((subj, idx) => (
                                            <div key={idx} className="bg-white border rounded-xl p-4 flex justify-between items-center shadow-sm hover:shadow-md transition-shadow group">
                                                <div>
                                                    <div className="font-bold text-gray-800">{subj.module}</div>
                                                    <div className="text-xs text-gray-500 mt-1">{subj.system} • {subj.year} • {subj.semester}</div>
                                                    <div className="text-xs text-primary font-medium mt-1">{subj.exams?.length || 0} exams linked</div>
                                                </div>
                                                <button onClick={() => handleDeleteSubject(subj)} className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors opacity-0 group-hover:opacity-100" title="Delete Subject">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'exams' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Exam Assignment</h1>
                                    <p className="text-gray-500 mb-8">Attach Google Drive links directly to your configured subjects.</p>

                                    <form onSubmit={handleExamSubmit} className="bg-gray-50 p-6 rounded-xl border border-gray-200 mb-10 shadow-inner">
                                        <h3 className="font-bold text-gray-800 mb-4">Link New Exam</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                            <div className="md:col-span-2">
                                                <label className="block text-sm font-medium text-gray-700 mb-1">Target Subject</label>
                                                <select required value={examForm.subjectIndex} onChange={e => setExamForm({ ...examForm, subjectIndex: Number(e.target.value) })} className="w-full border p-2.5 rounded-lg bg-white font-medium text-primary-900">
                                                    {examsData.map((subj, idx) => (
                                                        <option key={idx} value={idx}>{subj.module} ({subj.system} / {subj.year} / {subj.semester})</option>
                                                    ))}
                                                </select>
                                                {examsData.length === 0 && <p className="text-red-500 text-xs mt-1">No subjects exist! Go to Subject Management first.</p>}
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">Exam Year</label>
                                                <input required type="text" value={examForm.examYear} onChange={e => setExamForm({ ...examForm, examYear: e.target.value })} className="w-full border p-2.5 rounded-lg" />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">University</label>
                                                <input required type="text" value={examForm.university} onChange={e => setExamForm({ ...examForm, university: e.target.value })} className="w-full border p-2.5 rounded-lg" />
                                            </div>

                                            <div className="md:col-span-2">
                                                <label className="block text-sm font-medium text-gray-700 mb-1">Google Drive Share ID</label>
                                                <input required type="text" placeholder="1aBcDeFgH..." value={examForm.drive_id} onChange={e => setExamForm({ ...examForm, drive_id: e.target.value })} className="w-full border p-2.5 rounded-lg font-mono text-sm" />
                                            </div>
                                        </div>
                                        <button disabled={isSubmitting || examsData.length === 0} type="submit" className="bg-primary hover:bg-primary-hover text-white px-6 py-2 rounded-lg font-medium shadow disabled:opacity-50">
                                            Attach Exam to Subject
                                        </button>
                                    </form>

                                    <h3 className="text-xl font-bold text-gray-800 mb-4 border-b pb-2">Recently Attached Exams</h3>
                                    <div className="grid grid-cols-1 gap-3 max-h-[500px] overflow-y-auto pr-2 pb-10">
                                        {examsData.flatMap((subj) =>
                                            (subj.exams || []).map((ex) => ({ ...ex, parent: subj }))
                                        ).reverse().map((examInfo, idx) => (
                                            <div key={idx} className="bg-white border rounded-xl p-4 flex flex-col sm:flex-row justify-between sm:items-center shadow-sm hover:shadow-md transition-shadow gap-4">
                                                <div>
                                                    <div className="font-bold text-gray-800">Exam {examInfo.year} - {examInfo.parent.module}</div>
                                                    <div className="text-sm text-gray-500 mt-1">{examInfo.university}</div>
                                                    <div className="text-xs font-mono text-gray-400 mt-1 truncate max-w-xs">{examInfo.drive_id}</div>
                                                </div>
                                                <div className="flex gap-2">
                                                    <a href={`https://drive.google.com/file/d/${examInfo.drive_id}/view`} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-800 bg-primary/10 hover:bg-primary/20 p-2 rounded-lg transition-colors text-sm font-medium px-4">View</a>
                                                    <button onClick={() => handleDeleteExam(examInfo.parent, examInfo.drive_id)} className="text-red-500 hover:text-white border border-red-200 hover:bg-red-500 p-2 rounded-lg transition-colors text-sm font-medium px-4">Unlink</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

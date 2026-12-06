"use client";

import { useState, useEffect } from "react";
import Breadcrumbs from "@/components/Breadcrumbs";
import { signInWithEmailAndPassword, signOut } from "@firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase-client";
import Link from 'next/link';

type Tab = 'overview' | 'submissions' | 'explorer' | 'subjects' | 'exams' | 'leaderboard';
type ReviewSubmission = {
    id: string;
    contributorUid?: string;
    contributorName: string;
    contributorEmail: string;
    system: string;
    academicYear: string;
    semester: string;
    moduleName: string;
    examYear: string;
    university: string;
    driveId?: string;
    driveUrl: string;
    status: string;
    createdAt: number;
    rejectionReason?: string;
};
type ExamRecord = {
    year: string;
    university: string;
    drive_id: string;
    contributorUid?: string;
    contributorName?: string;
};
type SubjectRecord = {
    id?: string;
    system: string;
    year: string;
    semester: string;
    module: string;
    exams?: ExamRecord[];
};
type LeaderboardContributor = {
    uid: string;
    displayName: string;
    approvedCount: number;
    submittedCount: number;
    rejectedCount: number;
    lastSubmittedAt?: number | null;
    updatedAt?: number | null;
    xp: number;
    level: {
        level: number;
        name: string;
        icon: string;
        progress: number;
    };
};

export default function AdminDashboard() {
    const [isOwner, setIsOwner] = useState(false);
    const [staffRole, setStaffRole] = useState('');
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
    const [leaderboardData, setLeaderboardData] = useState<LeaderboardContributor[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(true);

    // Form States
    const [subjectForm, setSubjectForm] = useState({ system: "LMD", year: "L1", semester: "S1", moduleName: "" });
    const [examForm, setExamForm] = useState({ subjectIndex: 0, examYear: new Date().getFullYear().toString(), university: "Ammar Telidji University", drive_id: "" });

    // Explorer Filter States
    const [filterSystem, setFilterSystem] = useState<string>('ALL');
    const [filterYear, setFilterYear] = useState<string>('ALL');
    const [filterSemester, setFilterSemester] = useState<string>('ALL');
    const [filterSubject, setFilterSubject] = useState<string>('ALL');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [explorerView, setExplorerView] = useState<'exams' | 'uploads'>('exams');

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
                    setIsOwner(Boolean(data.isOwner));
                    setStaffRole(data.role || '');
                    if (data.role === 'reviewer') setActiveTab('submissions');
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
            const [analyticsRes, examsRes, submissionsRes, leaderboardRes] = await Promise.all([
                fetch('/api/analytics'),
                fetch('/api/exams'),
                fetch('/api/admin/submissions'),
                fetch('/api/admin/leaderboard'),
            ]);

            if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
            if (examsRes.ok) setExamsData(await examsRes.json());
            if (submissionsRes.ok) setReviewSubmissions(await submissionsRes.json());
            if (leaderboardRes.ok) setLeaderboardData(await leaderboardRes.json());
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
                const data = await res.json();
                setIsAuthenticated(true);
                setIsOwner(Boolean(data.role === 'owner'));
                setStaffRole(data.role || '');
                if (data.role === 'reviewer') setActiveTab('submissions');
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
        setIsOwner(false);
        setStaffRole('');
        setLoginForm({ email: '', password: '' });
    };

    const handleReview = async (submission: ReviewSubmission, decision: 'approved' | 'rejected') => {
        const rejectionReason = decision === 'rejected' ? prompt('Give the contributor a clear reason for rejection:')?.trim() : '';
        if (decision === 'rejected' && (!rejectionReason || rejectionReason.length < 5)) return;
        setIsSubmitting(true); setStatus({ type: '', message: '' });
        try {
            const response = await fetch('/api/admin/submissions', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: submission.id, decision, rejectionReason })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Review failed');
            setStatus({ type: 'success', message: decision === 'approved' ? 'Submission approved and published to archive.' : 'Submission rejected with feedback.' });
            await fetchData();
        } catch (error) {
            setStatus({ type: 'error', message: error instanceof Error ? error.message : 'Review failed' });
        } finally { setIsSubmitting(false); }
    };

    const handleDeleteSubmission = async (id: string) => {
        if (!confirm('Are you sure you want to completely delete this submission? If it was approved, its points will be removed from the contributor.')) return;
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });
        try {
            const res = await fetch('/api/admin/submissions', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            });
            const data = await res.json();
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: 'Submission deleted successfully.' });
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to delete submission' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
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
                await fetchData();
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
        if (!confirm(`Are you sure you want to delete "${subject.module}"? ALL attached exams will be removed, and contributors will be deducted accordingly.`)) return;
        setIsSubmitting(true);
        try {
            const res = await fetch("/api/modules", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ system: subject.system, year: subject.year, semester: subject.semester, moduleName: subject.module }),
            });
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: 'Subject and attached exams deleted!' });
            } else {
                setStatus({ type: 'error', message: 'Failed to delete subject.' });
            }
        } finally {
            setIsSubmitting(false);
        }
    };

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
                await fetchData();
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
        if (!confirm(`Are you sure you want to delete this exam from "${subject.module}"? If it was submitted by a student, their leaderboard counter will be decremented.`)) return;
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });
        try {
            const res = await fetch("/api/exams", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ system: subject.system, year: subject.year, semester: subject.semester, moduleName: subject.module, drive_id }),
            });
            const data = await res.json();
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: 'Exam deleted! Student counter and leaderboard updated.' });
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to delete exam.' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error while deleting exam.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    // Leaderboard Controls
    const handleClearLeaderboard = async () => {
        if (!confirm('⚠️ Are you sure you want to clear the ENTIRE leaderboard? All contributor scores will be reset to 0.')) return;
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });
        try {
            const res = await fetch('/api/admin/leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'clear' }),
            });
            const data = await res.json();
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: data.message || 'Leaderboard cleared successfully!' });
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to clear leaderboard.' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRecalculateLeaderboard = async () => {
        if (!confirm('Recalculate leaderboard scores? This will sync each contributor\'s score to the exact number of active exams currently hosted in the archive, removing any orphan points from deleted exams.')) return;
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });
        try {
            const res = await fetch('/api/admin/leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'recalculate' }),
            });
            const data = await res.json();
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: data.message || 'Leaderboard recalculated successfully!' });
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to recalculate leaderboard.' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResetUserScore = async (uid: string, name: string) => {
        if (!confirm(`Reset score for "${name}"? They will immediately be removed from the public leaderboard.`)) return;
        setIsSubmitting(true);
        setStatus({ type: '', message: '' });
        try {
            const res = await fetch('/api/admin/leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'reset_user', uid }),
            });
            const data = await res.json();
            if (res.ok) {
                await fetchData();
                setStatus({ type: 'success', message: data.message || `Score reset for ${name}.` });
            } else {
                setStatus({ type: 'error', message: data.error || 'Failed to reset score.' });
            }
        } catch {
            setStatus({ type: 'error', message: 'Network error.' });
        } finally {
            setIsSubmitting(false);
        }
    };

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

    // Helpers for dropdowns in Subject Management Form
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

    // Dynamic Options for Explorer Filter
    const availableSystems = Array.from(new Set(examsData.map((s) => s.system))).filter(Boolean);
    const availableYears = Array.from(new Set(
        examsData
            .filter((s) => filterSystem === 'ALL' || s.system === filterSystem)
            .map((s) => s.year)
    )).filter(Boolean);
    const availableSemesters = Array.from(new Set(
        examsData
            .filter((s) => (filterSystem === 'ALL' || s.system === filterSystem) && (filterYear === 'ALL' || s.year === filterYear))
            .map((s) => s.semester)
    )).filter(Boolean).sort();
    const availableSubjects = Array.from(new Set(
        examsData
            .filter((s) =>
                (filterSystem === 'ALL' || s.system === filterSystem) &&
                (filterYear === 'ALL' || s.year === filterYear) &&
                (filterSemester === 'ALL' || s.semester === filterSemester)
            )
            .map((s) => s.module)
    )).filter(Boolean).sort();

    // Flatten all published exams with parent subject
    const flattenedExams = examsData.flatMap((subj) =>
        (subj.exams || []).map((ex) => ({
            ...ex,
            parent: subj,
        }))
    );

    // Filtered Published Exams
    const filteredExams = flattenedExams.filter((item) => {
        if (filterSystem !== 'ALL' && item.parent.system !== filterSystem) return false;
        if (filterYear !== 'ALL' && item.parent.year !== filterYear) return false;
        if (filterSemester !== 'ALL' && item.parent.semester !== filterSemester) return false;
        if (filterSubject !== 'ALL' && item.parent.module !== filterSubject) return false;
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const matchesModule = item.parent.module.toLowerCase().includes(q);
            const matchesUni = item.university.toLowerCase().includes(q);
            const matchesYear = item.year.toLowerCase().includes(q);
            const matchesContrib = (item.contributorName || '').toLowerCase().includes(q);
            const matchesDrive = item.drive_id.toLowerCase().includes(q);
            if (!matchesModule && !matchesUni && !matchesYear && !matchesContrib && !matchesDrive) return false;
        }
        return true;
    });

    // Filtered Uploads / Submissions
    const filteredUploads = reviewSubmissions.filter((sub) => {
        if (filterSystem !== 'ALL' && sub.system !== filterSystem) return false;
        if (filterYear !== 'ALL' && sub.academicYear !== filterYear) return false;
        if (filterSemester !== 'ALL' && sub.semester !== filterSemester) return false;
        if (filterSubject !== 'ALL' && sub.moduleName !== filterSubject) return false;
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const matchesModule = sub.moduleName.toLowerCase().includes(q);
            const matchesUni = sub.university.toLowerCase().includes(q);
            const matchesYear = sub.examYear.toLowerCase().includes(q);
            const matchesContrib = (sub.contributorName || '').toLowerCase().includes(q);
            const matchesEmail = (sub.contributorEmail || '').toLowerCase().includes(q);
            if (!matchesModule && !matchesUni && !matchesYear && !matchesContrib && !matchesEmail) return false;
        }
        return true;
    });

    // Calc totals
    const totalViews = Object.values(analytics).reduce((a, b) => a + b, 0);
    const totalSubjects = examsData.length;
    const totalExams = examsData.reduce((acc, curr) => acc + (curr.exams?.length || 0), 0);
    const activeContributors = leaderboardData.filter((c) => c.approvedCount > 0).length;

    // Sort analytics by highest views
    const topPages = Object.entries(analytics).sort((a, b) => b[1] - a[1]).slice(0, 5);

    return (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
            <Breadcrumbs items={[{ label: "Advanced Admin Console" }]} />

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 mt-8 relative overflow-hidden flex flex-col md:flex-row min-h-[650px]">
                {/* Branding Blob */}
                <div className="absolute -top-32 -right-32 w-64 h-64 bg-primary-100 rounded-full blur-3xl opacity-50 z-0 pointer-events-none"></div>

                {/* Sidebar Navigation */}
                <div className="w-full md:w-64 bg-gray-50 border-r border-gray-100 p-6 z-10 flex flex-col gap-2 shrink-0">
                    <h2 className="text-xl font-bold text-primary-900 mb-6">Admin Panel</h2>
                    {staffRole !== 'reviewer' && <button onClick={() => { setActiveTab('overview'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'overview' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Overview & Analytics</button>}
                    {staffRole !== 'operations' && <button onClick={() => { setActiveTab('submissions'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'submissions' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Contributor Review ({reviewSubmissions.filter((item) => item.status === 'pending').length})</button>}
                    {staffRole !== 'reviewer' && staffRole !== 'operations' && <>
                    <button onClick={() => { setActiveTab('explorer'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'explorer' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Exams & Uploads</button>
                    <button onClick={() => { setActiveTab('subjects'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'subjects' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Subject Management</button>
                    <button onClick={() => { setActiveTab('exams'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'exams' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Link New Exam</button>
                    <button onClick={() => { setActiveTab('leaderboard'); setStatus({ type: '', message: '' }) }} className={`text-left px-4 py-3 rounded-xl font-medium transition-colors ${activeTab === 'leaderboard' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}>Leaderboard</button>
                    </>}

                    {isOwner && <Link href="/owner" className="rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-700">Owner Dashboard →</Link>}
                    <button onClick={handleLogout} className="mt-auto text-left px-4 py-3 rounded-xl font-medium text-red-500 hover:bg-red-50 transition-colors">Sign Out</button>
                </div>

                {/* Content Area */}
                <div className="flex-1 p-6 md:p-10 z-10 overflow-y-auto w-full max-w-full">
                    {status.message && (
                        <div className={`p-4 mb-8 rounded-lg ${status.type === 'success' ? 'bg-green-50 text-green-800 border-l-4 border-green-500' : 'bg-red-50 text-red-800 border-l-4 border-red-500'}`}>
                            <p className="font-medium">{status.message}</p>
                        </div>
                    )}

                    {isLoadingData ? (
                        <div className="flex items-center justify-center h-64">
                            <div className="animate-pulse flex flex-col items-center">
                                <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin mb-4"></div>
                                <span className="text-gray-500 font-medium">Loading Database...</span>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* OVERVIEW TAB */}
                            {activeTab === 'overview' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Platform Overview</h1>
                                    <p className="text-gray-500 mb-8">High-level metrics and site activity.</p>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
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
                                        <div className="bg-gradient-to-br from-amber-50 to-white p-6 rounded-2xl border border-amber-100 shadow-sm">
                                            <h3 className="text-amber-800 font-semibold mb-1">Ranked Contributors</h3>
                                            <p className="text-4xl font-bold text-amber-600">{activeContributors}</p>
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

                            {/* SUBMISSIONS TAB */}
                            {activeTab === 'submissions' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Contributor Review</h1>
                                    <p className="text-gray-500 mb-8">Verify the Drive file and metadata before publishing it in the archive.</p>
                                    <div className="space-y-4">
                                        {reviewSubmissions.filter((item) => item.status === 'pending').length === 0 && (
                                            <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-5">All caught up — there are no pending submissions.</div>
                                        )}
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
                                                        <a href={item.driveUrl} target="_blank" rel="noreferrer" className="border border-primary-200 text-primary-700 hover:bg-primary-50 px-4 py-2 rounded-xl font-semibold transition-colors">Open Drive</a>
                                                        <button disabled={isSubmitting} onClick={() => handleReview(item, 'approved')} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-xl font-semibold disabled:opacity-50 transition-colors">Approve</button>
                                                        <button disabled={isSubmitting} onClick={() => handleReview(item, 'rejected')} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl font-semibold disabled:opacity-50 transition-colors">Reject</button>
                                                        {staffRole !== 'reviewer' && <button disabled={isSubmitting} onClick={() => handleDeleteSubmission(item.id)} className="border border-gray-200 text-gray-600 hover:bg-gray-100 px-3 py-2 rounded-xl text-sm transition-colors" title="Delete submission record">Delete</button>}
                                                    </div>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                    {reviewSubmissions.some((item) => item.status !== 'pending') && (
                                        <div className="mt-10">
                                            <h2 className="text-xl font-bold mb-3">Recent Decisions</h2>
                                            <div className="space-y-2">
                                                {reviewSubmissions.filter((item) => item.status !== 'pending').slice(0, 15).map((item) => (
                                                    <div key={item.id} className="flex justify-between items-center gap-3 border rounded-xl p-3 text-sm bg-white">
                                                        <div>
                                                            <span className="font-semibold">{item.contributorName}</span> · <span>{item.moduleName}</span> ({item.examYear})
                                                            {item.rejectionReason && <p className="text-xs text-red-500 mt-0.5">Reason: {item.rejectionReason}</p>}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${item.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{item.status}</span>
                                                            {staffRole !== 'reviewer' && <button onClick={() => handleDeleteSubmission(item.id)} className="text-xs text-gray-400 hover:text-red-500 px-2 py-1">Delete</button>}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* EXAMS & UPLOADS DETAILED EXPLORER TAB */}
                            {activeTab === 'explorer' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                        <div>
                                            <h1 className="text-3xl font-bold text-gray-900">Exams & Uploads Explorer</h1>
                                            <p className="text-gray-500 text-sm mt-1">Filter by system, year, semester, and subject to inspect published exams and student uploads.</p>
                                        </div>
                                        <div className="flex bg-gray-100 p-1 rounded-xl shrink-0">
                                            <button
                                                onClick={() => setExplorerView('exams')}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${explorerView === 'exams' ? 'bg-white text-primary shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                                            >
                                                Published Exams ({filteredExams.length})
                                            </button>
                                            <button
                                                onClick={() => setExplorerView('uploads')}
                                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${explorerView === 'uploads' ? 'bg-white text-primary shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                                            >
                                                Student Uploads ({filteredUploads.length})
                                            </button>
                                        </div>
                                    </div>

                                    {/* FILTERS BAR */}
                                    <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 mb-8 shadow-inner">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                                            <div>
                                                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">System</label>
                                                <select
                                                    value={filterSystem}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setFilterSystem(val);
                                                        setFilterYear('ALL');
                                                        setFilterSemester('ALL');
                                                        setFilterSubject('ALL');
                                                    }}
                                                    className="w-full border p-2.5 rounded-xl bg-white text-sm font-medium"
                                                >
                                                    <option value="ALL">All Systems ({availableSystems.join(', ')})</option>
                                                    {availableSystems.map((sys) => <option key={sys} value={sys}>{sys}</option>)}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Academic Year</label>
                                                <select
                                                    value={filterYear}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setFilterYear(val);
                                                        setFilterSemester('ALL');
                                                        setFilterSubject('ALL');
                                                    }}
                                                    className="w-full border p-2.5 rounded-xl bg-white text-sm font-medium"
                                                >
                                                    <option value="ALL">All Years</option>
                                                    {availableYears.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Semester</label>
                                                <select
                                                    value={filterSemester}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setFilterSemester(val);
                                                        setFilterSubject('ALL');
                                                    }}
                                                    className="w-full border p-2.5 rounded-xl bg-white text-sm font-medium"
                                                >
                                                    <option value="ALL">All Semesters</option>
                                                    {availableSemesters.map((sem) => <option key={sem} value={sem}>{sem}</option>)}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Subject / Module</label>
                                                <select
                                                    value={filterSubject}
                                                    onChange={(e) => setFilterSubject(e.target.value)}
                                                    className="w-full border p-2.5 rounded-xl bg-white text-sm font-medium"
                                                >
                                                    <option value="ALL">All Subjects ({availableSubjects.length})</option>
                                                    {availableSubjects.map((mod: string) => <option key={mod} value={mod}>{mod}</option>)}
                                                </select>
                                            </div>
                                        </div>

                                        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between pt-2 border-t border-gray-200">
                                            <div className="relative w-full sm:w-96">
                                                <input
                                                    type="text"
                                                    placeholder="Search exam year, university, module, contributor..."
                                                    value={searchQuery}
                                                    onChange={(e) => setSearchQuery(e.target.value)}
                                                    className="w-full border border-gray-300 rounded-xl px-4 py-2 text-sm bg-white focus:ring-primary focus:border-primary outline-none"
                                                />
                                                {searchQuery && (
                                                    <button onClick={() => setSearchQuery('')} className="absolute right-3 top-2.5 text-xs text-gray-400 hover:text-gray-600">✕ Clear</button>
                                                )}
                                            </div>

                                            <button
                                                onClick={() => {
                                                    setFilterSystem('ALL');
                                                    setFilterYear('ALL');
                                                    setFilterSemester('ALL');
                                                    setFilterSubject('ALL');
                                                    setSearchQuery('');
                                                }}
                                                className="text-xs font-semibold text-primary hover:text-primary-800 transition-colors"
                                            >
                                                Reset All Filters
                                            </button>
                                        </div>
                                    </div>

                                    {/* EXPLORER RESULTS VIEW: PUBLISHED EXAMS */}
                                    {explorerView === 'exams' && (
                                        <div>
                                            <div className="flex justify-between items-center mb-4">
                                                <h3 className="font-bold text-gray-800 text-lg">
                                                    Published Exams
                                                    <span className="ml-2 text-sm font-normal text-gray-500">
                                                        Showing {filteredExams.length} of {flattenedExams.length} exams
                                                    </span>
                                                </h3>
                                            </div>

                                            {filteredExams.length === 0 ? (
                                                <div className="bg-white border rounded-2xl p-10 text-center text-gray-500">
                                                    No published exams found matching the selected filters.
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 gap-3">
                                                    {filteredExams.map((exam, idx) => (
                                                        <div key={`${exam.drive_id}-${idx}`} className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col md:flex-row justify-between md:items-center shadow-sm hover:shadow-md transition-shadow gap-4">
                                                            <div className="space-y-1.5">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="font-bold text-gray-900 text-base">{exam.parent.module}</span>
                                                                    <span className="bg-primary/10 text-primary text-xs font-semibold px-2.5 py-0.5 rounded-full">
                                                                        {exam.parent.system} · {exam.parent.year} · {exam.parent.semester}
                                                                    </span>
                                                                    <span className="bg-gray-100 text-gray-700 text-xs font-bold px-2 py-0.5 rounded">
                                                                        Exam {exam.year}
                                                                    </span>
                                                                </div>

                                                                <p className="text-sm text-gray-600 flex items-center gap-1.5">
                                                                    <span>🏛️</span> {exam.university}
                                                                </p>

                                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                                    {exam.contributorName ? (
                                                                        <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-md font-medium">
                                                                            <span>👤</span> Contributed by <strong>{exam.contributorName}</strong>
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-md">
                                                                            <span>🛡️</span> Added by Administrator
                                                                        </span>
                                                                    )}
                                                                    <span className="font-mono text-gray-400">ID: {exam.drive_id}</span>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <a
                                                                    href={`https://drive.google.com/file/d/${exam.drive_id}/view`}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl font-semibold text-sm transition-colors"
                                                                >
                                                                    Open Drive ↗
                                                                </a>
                                                                <button
                                                                    disabled={isSubmitting}
                                                                    onClick={() => handleDeleteExam(exam.parent, exam.drive_id)}
                                                                    className="px-4 py-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-xl font-semibold text-sm transition-colors disabled:opacity-50"
                                                                >
                                                                    Delete Exam
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* EXPLORER RESULTS VIEW: STUDENT UPLOADS */}
                                    {explorerView === 'uploads' && (
                                        <div>
                                            <div className="flex justify-between items-center mb-4">
                                                <h3 className="font-bold text-gray-800 text-lg">
                                                    Student Uploads / Submissions
                                                    <span className="ml-2 text-sm font-normal text-gray-500">
                                                        Showing {filteredUploads.length} of {reviewSubmissions.length} uploads
                                                    </span>
                                                </h3>
                                            </div>

                                            {filteredUploads.length === 0 ? (
                                                <div className="bg-white border rounded-2xl p-10 text-center text-gray-500">
                                                    No student uploads found matching the selected filters.
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 gap-3">
                                                    {filteredUploads.map((sub) => (
                                                        <div key={sub.id} className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col md:flex-row justify-between md:items-center shadow-sm hover:shadow-md transition-shadow gap-4">
                                                            <div className="space-y-1.5">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="font-bold text-gray-900 text-base">{sub.moduleName}</span>
                                                                    <span className="bg-primary/10 text-primary text-xs font-semibold px-2.5 py-0.5 rounded-full">
                                                                        {sub.system} · {sub.academicYear} · {sub.semester}
                                                                    </span>
                                                                    <span className="bg-gray-100 text-gray-700 text-xs font-bold px-2 py-0.5 rounded">
                                                                        Exam {sub.examYear}
                                                                    </span>
                                                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${sub.status === 'approved' ? 'bg-green-100 text-green-800' : sub.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                                                                        {sub.status}
                                                                    </span>
                                                                </div>

                                                                <p className="text-sm text-gray-600">
                                                                    Submitted by <strong className="text-gray-900">{sub.contributorName}</strong> ({sub.contributorEmail}) · {sub.university}
                                                                </p>

                                                                {sub.rejectionReason && (
                                                                    <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg border border-red-100">
                                                                        Rejection Reason: {sub.rejectionReason}
                                                                    </p>
                                                                )}

                                                                <p className="text-xs text-gray-400">
                                                                    Submitted: {new Date(sub.createdAt).toLocaleString()}
                                                                </p>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                                <a
                                                                    href={sub.driveUrl}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl font-semibold text-sm transition-colors"
                                                                >
                                                                    Open Drive ↗
                                                                </a>
                                                                {sub.status === 'pending' && (
                                                                    <>
                                                                        <button
                                                                            disabled={isSubmitting}
                                                                            onClick={() => handleReview(sub, 'approved')}
                                                                            className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-50"
                                                                        >
                                                                            Approve
                                                                        </button>
                                                                        <button
                                                                            disabled={isSubmitting}
                                                                            onClick={() => handleReview(sub, 'rejected')}
                                                                            className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-50"
                                                                        >
                                                                            Reject
                                                                        </button>
                                                                    </>
                                                                )}
                                                                <button
                                                                    disabled={isSubmitting}
                                                                    onClick={() => handleDeleteSubmission(sub.id)}
                                                                    className="px-3 py-2 border border-gray-200 text-gray-600 hover:bg-gray-100 rounded-xl text-sm transition-colors disabled:opacity-50"
                                                                    title="Delete record"
                                                                >
                                                                    Delete
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* LEADERBOARD MANAGEMENT TAB */}
                            {activeTab === 'leaderboard' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                        <div>
                                            <h1 className="text-3xl font-bold text-gray-900">Leaderboard Management</h1>
                                            <p className="text-gray-500 text-sm mt-1">Manage contributor ranks, reset test accounts, or synchronize scores with actual exams.</p>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                disabled={isSubmitting}
                                                onClick={handleRecalculateLeaderboard}
                                                className="bg-primary hover:bg-primary-hover text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow transition-colors disabled:opacity-50 flex items-center gap-1.5"
                                                title="Recount approved exams based on actual hosted files"
                                            >
                                                <span>🔄</span> Recalculate from Live Exams
                                            </button>
                                            <button
                                                disabled={isSubmitting}
                                                onClick={handleClearLeaderboard}
                                                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow transition-colors disabled:opacity-50 flex items-center gap-1.5"
                                                title="Reset all contributor scores to 0"
                                            >
                                                <span>🗑️</span> Clear Entire Leaderboard
                                            </button>
                                        </div>
                                    </div>

                                    {/* INFO BOX */}
                                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-6 text-sm text-blue-900">
                                        <p className="font-semibold mb-1">💡 How Leaderboard Points Work:</p>
                                        <p className="text-xs text-blue-800 leading-relaxed">
                                            Contributors earn 100 XP per approved exam. If an exam is deleted or unlinked from the archive, the contributor&apos;s score is automatically decremented. Click <strong>&quot;Recalculate from Live Exams&quot;</strong> anytime to resync all counters with active files in the archive, or click <strong>&quot;Reset Score&quot;</strong> next to any user (like your test account) to remove them instantly.
                                        </p>
                                    </div>

                                    {/* CONTRIBUTORS TABLE */}
                                    <div className="bg-white border rounded-2xl overflow-hidden shadow-sm">
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-sm">
                                                <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
                                                    <tr>
                                                        <th className="py-3.5 px-4">Rank</th>
                                                        <th className="py-3.5 px-4">Contributor</th>
                                                        <th className="py-3.5 px-4">Approved Exams</th>
                                                        <th className="py-3.5 px-4">Total XP</th>
                                                        <th className="py-3.5 px-4">Level</th>
                                                        <th className="py-3.5 px-4 text-right">Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {leaderboardData.length === 0 ? (
                                                        <tr>
                                                            <td colSpan={6} className="py-10 text-center text-gray-400">
                                                                No contributor records found in the database.
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        leaderboardData.map((person, idx) => (
                                                            <tr key={person.uid} className={`hover:bg-gray-50/80 transition-colors ${person.approvedCount === 0 ? 'opacity-60 bg-gray-50/30' : ''}`}>
                                                                <td className="py-4 px-4 font-bold">
                                                                    {idx === 0 && person.approvedCount > 0 ? (
                                                                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-100 text-amber-800 font-black">1 👑</span>
                                                                    ) : idx === 1 && person.approvedCount > 0 ? (
                                                                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-black">2 🥈</span>
                                                                    ) : idx === 2 && person.approvedCount > 0 ? (
                                                                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-orange-100 text-orange-800 font-black">3 🥉</span>
                                                                    ) : (
                                                                        <span className="text-gray-400 font-medium ml-2">#{idx + 1}</span>
                                                                    )}
                                                                </td>
                                                                <td className="py-4 px-4">
                                                                    <div className="font-bold text-gray-900">{person.displayName}</div>
                                                                    <div className="text-xs text-gray-400 font-mono truncate max-w-xs">{person.uid}</div>
                                                                </td>
                                                                <td className="py-4 px-4">
                                                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${person.approvedCount > 0 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'}`}>
                                                                        {person.approvedCount} {person.approvedCount === 1 ? 'exam' : 'exams'}
                                                                    </span>
                                                                </td>
                                                                <td className="py-4 px-4 font-mono font-bold text-primary">
                                                                    {person.xp.toLocaleString()} XP
                                                                </td>
                                                                <td className="py-4 px-4">
                                                                    <span className="text-xs font-medium text-gray-600">
                                                                        {person.level.icon} Level {person.level.level} ({person.level.name})
                                                                    </span>
                                                                </td>
                                                                <td className="py-4 px-4 text-right">
                                                                    <button
                                                                        disabled={isSubmitting || person.approvedCount === 0}
                                                                        onClick={() => handleResetUserScore(person.uid, person.displayName)}
                                                                        className="text-xs text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg font-semibold transition-colors disabled:opacity-40"
                                                                        title="Reset this contributor's score to 0"
                                                                    >
                                                                        Reset Score
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* SUBJECT MANAGEMENT TAB */}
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
                                            }} className="border p-2.5 rounded-lg bg-white">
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
                                            }} className="border p-2.5 rounded-lg bg-white">
                                                {currentSubjectYears.map(y => <option key={y} value={y}>{y}</option>)}
                                            </select>

                                            <select value={subjectForm.semester} onChange={(e) => setSubjectForm({ ...subjectForm, semester: e.target.value })} className="border p-2.5 rounded-lg bg-white">
                                                {subjectSemesters.map(s => <option key={s} value={s}>{s}</option>)}
                                            </select>

                                            <input required type="text" placeholder="Module Name" value={subjectForm.moduleName} onChange={e => setSubjectForm({ ...subjectForm, moduleName: e.target.value })} className="border p-2.5 rounded-lg font-medium bg-white" />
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

                            {/* LINK NEW EXAM TAB */}
                            {activeTab === 'exams' && (
                                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Link New Exam</h1>
                                    <p className="text-gray-500 mb-8">Attach Google Drive links directly to your configured subjects.</p>

                                    <form onSubmit={handleExamSubmit} className="bg-gray-50 p-6 rounded-xl border border-gray-200 mb-10 shadow-inner">
                                        <h3 className="font-bold text-gray-800 mb-4">Link Exam to Subject</h3>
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
                                                <input required type="text" value={examForm.examYear} onChange={e => setExamForm({ ...examForm, examYear: e.target.value })} className="w-full border p-2.5 rounded-lg bg-white" />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">University</label>
                                                <input required type="text" value={examForm.university} onChange={e => setExamForm({ ...examForm, university: e.target.value })} className="w-full border p-2.5 rounded-lg bg-white" />
                                            </div>

                                            <div className="md:col-span-2">
                                                <label className="block text-sm font-medium text-gray-700 mb-1">Google Drive Share ID or URL</label>
                                                <input required type="text" placeholder="1aBcDeFgH... or https://drive.google.com/file/d/..." value={examForm.drive_id} onChange={e => setExamForm({ ...examForm, drive_id: e.target.value })} className="w-full border p-2.5 rounded-lg font-mono text-sm bg-white" />
                                            </div>
                                        </div>
                                        <button disabled={isSubmitting || examsData.length === 0} type="submit" className="bg-primary hover:bg-primary-hover text-white px-6 py-2 rounded-lg font-medium shadow disabled:opacity-50">
                                            Attach Exam to Subject
                                        </button>
                                    </form>

                                    <div className="flex justify-between items-center mb-4 border-b pb-2">
                                        <h3 className="text-xl font-bold text-gray-800">Recently Attached Exams</h3>
                                        <button onClick={() => setActiveTab('explorer')} className="text-sm font-semibold text-primary hover:text-primary-800">
                                            Open Detailed Explorer & Filters →
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 max-h-[500px] overflow-y-auto pr-2 pb-10">
                                        {examsData.flatMap((subj) =>
                                            (subj.exams || []).map((ex) => ({ ...ex, parent: subj }))
                                        ).reverse().slice(0, 20).map((examInfo, idx) => (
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

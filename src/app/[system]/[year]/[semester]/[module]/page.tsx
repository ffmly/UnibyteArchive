export const dynamic = 'force-dynamic';
import { getModuleExams } from '@/lib/data';
import Breadcrumbs from '@/components/Breadcrumbs';

export default async function ModulePage({ params }: { params: Promise<{ system: string, year: string, semester: string, module: string }> }) {
    const { system, year, semester, module } = await params;
    const decodedSystem = decodeURIComponent(system).toUpperCase();
    const decodedYear = decodeURIComponent(year);
    const decodedSemester = decodeURIComponent(semester);
    const decodedModule = decodeURIComponent(module);

    const moduleData = await getModuleExams(decodedSystem, decodedYear, decodedSemester, decodedModule);

    if (!moduleData || moduleData.exams.length === 0) {
        return (
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
                <Breadcrumbs items={[
                    { label: decodedSystem, href: `/${system}` },
                    { label: decodedYear, href: `/${system}/${year}` },
                    { label: decodedSemester, href: `/${system}/${year}/${semester}` },
                    { label: decodedModule }
                ]} />
                <div className="text-center py-20 text-xl text-gray-500 bg-white rounded-xl shadow-sm border border-gray-100">
                    No exams found for this module.
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col h-full">
            <Breadcrumbs items={[
                { label: decodedSystem, href: `/${system}` },
                { label: decodedYear, href: `/${system}/${year}` },
                { label: decodedSemester, href: `/${system}/${year}/${semester}` },
                { label: decodedModule }
            ]} />

            <div className="flex items-center justify-between mb-8">
                <h1 className="text-3xl font-bold text-gray-900">{decodedModule} <span className="text-gray-400 font-normal text-2xl">/ Exams</span></h1>
                <span className="bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-semibold">
                    {moduleData.exams.length} {moduleData.exams.length === 1 ? 'Exam' : 'Exams'}
                </span>
            </div>

            <div className="flex flex-col space-y-12">
                {moduleData.exams.map((exam, index) => (
                    <div key={index} className="bg-white rounded-xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.1)] border border-gray-100 overflow-hidden flex flex-col">
                        <div className="bg-white px-6 py-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center space-x-4">
                                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                    </svg>
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-gray-800">Exam {exam.year}</h3>
                                    <p className="text-gray-500 text-sm mt-0.5 flex items-center">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 pb-0.5" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M10.496 2.132a1 1 0 00-.992 0l-7 4A1 1 0 003 8v7a1 1 0 100 2h14a1 1 0 100-2V8a1 1 0 00.496-1.868l-7-4zM6 9a1 1 0 00-1 1v3a1 1 0 102 0v-3a1 1 0 00-1-1zm3 1a1 1 0 012 0v3a1 1 0 11-2 0v-3zm5-1a1 1 0 00-1 1v3a1 1 0 102 0v-3a1 1 0 00-1-1z" clipRule="evenodd" />
                                        </svg>
                                        {exam.university}
                                    </p>
                                </div>
                            </div>
                            <a
                                href={`https://drive.google.com/file/d/${exam.drive_id}/view`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center px-4 py-2.5 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                            >
                                Open in Drive
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 ml-2" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" />
                                    <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
                                </svg>
                            </a>
                        </div>
                        <div className="h-[600px] w-full bg-gray-50 relative border-t border-gray-100">
                            {/* Drive Viewer setup */}
                            {exam.drive_id ? (
                                <iframe
                                    src={`https://drive.google.com/file/d/${exam.drive_id}/preview`}
                                    className="absolute inset-0 w-full h-full border-0"
                                    allow="autoplay"
                                    title={`Exam ${exam.year} - ${exam.university}`}
                                ></iframe>
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-gray-400">
                                    Invalid Drive link
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

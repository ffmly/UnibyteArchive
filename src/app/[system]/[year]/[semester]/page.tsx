export const dynamic = 'force-dynamic';
import { getModules } from '@/lib/data';
import Link from 'next/link';
import Breadcrumbs from '@/components/Breadcrumbs';

export default async function SemesterPage({ params }: { params: Promise<{ system: string, year: string, semester: string }> }) {
    const { system, year, semester } = await params;
    const decodedSystem = decodeURIComponent(system).toUpperCase();
    const decodedYear = decodeURIComponent(year);
    const decodedSemester = decodeURIComponent(semester);

    const modules = await getModules(decodedSystem, decodedYear, decodedSemester);

    if (modules.length === 0) {
        return (
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
                <Breadcrumbs items={[
                    { label: decodedSystem, href: `/${system}` },
                    { label: decodedYear, href: `/${system}/${year}` },
                    { label: decodedSemester }
                ]} />
                <div className="text-center py-20 text-xl text-gray-500 bg-white rounded-xl shadow-sm border border-gray-100">
                    No modules available for this semester yet.
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
            <Breadcrumbs items={[
                { label: decodedSystem, href: `/${system}` },
                { label: decodedYear, href: `/${system}/${year}` },
                { label: decodedSemester }
            ]} />
            <h1 className="text-3xl font-bold text-gray-900 mb-8">{decodedSemester} <span className="text-gray-400 font-normal text-2xl">/ Modules</span></h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {modules.map(mod => (
                    <Link href={`/${system}/${year}/${semester}/${mod.module}`} key={mod.module} className="block group h-full">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 group-hover:shadow-md group-hover:border-primary transition-all duration-200 h-full flex flex-col min-h-[160px]">
                            <div className="flex-1">
                                <h3 className="text-xl font-bold text-gray-800 mb-2 group-hover:text-primary transition-colors">{mod.module}</h3>
                                <p className="text-sm text-gray-500">
                                    {mod.exams.length} {mod.exams.length === 1 ? 'Exam' : 'Exams'} available
                                </p>
                            </div>
                            <div className="mt-4 flex items-center text-primary font-medium">
                                <span>View Exams</span>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-1 transform group-hover:translate-x-1 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </div>
    );
}

export const dynamic = 'force-dynamic';
import { getSemesters } from '@/lib/data';
import Link from 'next/link';
import Breadcrumbs from '@/components/Breadcrumbs';

export default async function YearPage({ params }: { params: Promise<{ system: string, year: string }> }) {
    const { system, year } = await params;
    const decodedSystem = decodeURIComponent(system).toUpperCase();
    const decodedYear = decodeURIComponent(year);
    const semesters = await getSemesters(decodedSystem, decodedYear);

    if (semesters.length === 0) {
        return (
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
                <Breadcrumbs items={[
                    { label: decodedSystem, href: `/${system}` },
                    { label: decodedYear }
                ]} />
                <div className="text-center py-20 text-xl text-gray-500 bg-white rounded-xl shadow-sm border border-gray-100">
                    No data available for this year yet.
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
            <Breadcrumbs items={[
                { label: decodedSystem, href: `/${system}` },
                { label: decodedYear }
            ]} />
            <h1 className="text-3xl font-bold text-gray-900 mb-8">{decodedYear} <span className="text-gray-400 font-normal text-2xl">/ Select Semester</span></h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {semesters.map(semester => (
                    <Link href={`/${system}/${year}/${semester}`} key={semester} className="block group">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 group-hover:shadow-md group-hover:border-primary transition-all duration-200 h-full flex flex-col justify-center min-h-[120px]">
                            <div className="flex items-center justify-between">
                                <span className="text-2xl font-semibold text-gray-800">{decodeURIComponent(semester)}</span>
                                <span className="text-primary opacity-0 group-hover:opacity-100 transition-opacity bg-primary/10 p-2 rounded-full">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
                                    </svg>
                                </span>
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </div>
    );
}

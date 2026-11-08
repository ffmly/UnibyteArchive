import Link from 'next/link';

export default function Navbar() {
    return (
        <nav className="navbar text-primary-900 sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between h-16">
                    <div className="flex items-center">
                        <Link href="/" className="flex-shrink-0 flex items-center font-bold text-xl tracking-wide font-roboto">
                            Unibyte Archive
                        </Link>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
                        <Link href="/contribute" prefetch={false} className="hover:bg-primary-50 px-3 py-2 rounded-md text-sm font-bold transition-colors text-primary-700 hover:text-primary-900 whitespace-nowrap">
                            Contribute
                        </Link>
                        <Link href="/leaderboard" prefetch={false} className="hover:bg-primary-50 px-3 py-2 rounded-md text-sm font-medium transition-colors text-primary-700 hover:text-primary-900 whitespace-nowrap">
                            Honor Board
                        </Link>
                        <Link href="/LMD" className="hover:bg-primary-50 px-3 py-2 rounded-md text-sm font-medium transition-colors text-primary-700 hover:text-primary-900">
                            LMD
                        </Link>
                        <Link href="/ING" className="hover:bg-primary-50 px-3 py-2 rounded-md text-sm font-medium transition-colors text-primary-700 hover:text-primary-900">
                            ING
                        </Link>
                    </div>
                </div>
            </div>
        </nav>
    );
}

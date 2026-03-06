import Link from 'next/link';

export default function Breadcrumbs({ items }: { items: { label: string, href?: string }[] }) {
    return (
        <nav className="flex text-gray-500 text-sm mb-8" aria-label="Breadcrumb">
            <ol className="inline-flex items-center space-x-1 md:space-x-2 whitespace-nowrap overflow-x-auto pb-2 w-full">
                <li className="inline-flex items-center">
                    <Link href="/" className="hover:text-primary transition-colors">Home</Link>
                </li>
                {items.map((item, index) => (
                    <li key={index} className="flex-shrink-0">
                        <div className="flex items-center">
                            <span className="mx-2 text-gray-400">/</span>
                            {item.href ? (
                                <Link href={item.href} className="hover:text-primary transition-colors">
                                    {decodeURIComponent(item.label)}
                                </Link>
                            ) : (
                                <span className="text-gray-800 font-medium">
                                    {decodeURIComponent(item.label)}
                                </span>
                            )}
                        </div>
                    </li>
                ))}
            </ol>
        </nav>
    );
}

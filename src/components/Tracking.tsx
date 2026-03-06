"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export default function Tracking() {
    const pathname = usePathname();

    useEffect(() => {
        if (!pathname) return;

        // Skip tracking these routes entirely
        if (pathname.startsWith('/admin') || pathname.startsWith('/api') || pathname.startsWith('/images')) {
            return;
        }

        const trackVisit = async () => {
            try {
                await fetch('/api/analytics', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ pathname }),
                });
            } catch (error) {
                console.error("Tracking Error:", error);
            }
        };

        // Delay slightly to not block render
        const timer = setTimeout(() => {
            trackVisit();
        }, 500);

        return () => clearTimeout(timer);
    }, [pathname]);

    return null; // This component renders nothing
}

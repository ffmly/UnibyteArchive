import { NextResponse } from 'next/server';

export function isTrustedMutation(request: Request) {
    const origin = request.headers.get('origin');
    const fetchSite = request.headers.get('sec-fetch-site');

    if (origin) {
        try {
            return new URL(origin).origin === new URL(request.url).origin;
        } catch {
            return false;
        }
    }

    if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) return false;
    return true;
}

export function rejectUntrustedMutation(request: Request) {
    return isTrustedMutation(request)
        ? null
        : NextResponse.json({ error: 'Cross-site request rejected' }, { status: 403 });
}

export function requestContext(request: Request) {
    const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    return {
        ip: forwarded || request.headers.get('x-real-ip') || '',
        userAgent: (request.headers.get('user-agent') || '').slice(0, 300),
        requestId: (request.headers.get('x-vercel-id') || '').slice(0, 150),
    };
}

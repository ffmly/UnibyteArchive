import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function POST(request: Request) {
    try {
        const { username, password } = await request.json();

        if (username === 'unibyteadmin' && password === 'unibyteadmin') {
            const cookieStore = await cookies();

            // Basic 24-hour cookie
            cookieStore.set('unibyte_admin_auth', 'authenticated', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                maxAge: 60 * 60 * 24, // 24 hours
                path: '/',
            });

            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    } catch (error) {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE() {
    const cookieStore = await cookies();
    cookieStore.delete('unibyte_admin_auth');
    return NextResponse.json({ success: true });
}

export async function GET() {
    const cookieStore = await cookies();
    const authCookie = cookieStore.get('unibyte_admin_auth');

    if (authCookie && authCookie.value === 'authenticated') {
        return NextResponse.json({ authenticated: true });
    }

    return NextResponse.json({ authenticated: false });
}

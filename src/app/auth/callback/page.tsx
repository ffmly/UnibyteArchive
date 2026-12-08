'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserSupabase } from '@/lib/supabase/browser';

export default function AuthCallbackPage() {
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function finish() {
      const url = new URL(window.location.href);
      const fragment = new URLSearchParams(url.hash.slice(1));
      const next = url.searchParams.get('next');
      const destination = next?.startsWith('/') && !next.startsWith('//') ? next : '/contribute';
      const auth = createBrowserSupabase().auth;
      let authError = url.searchParams.get('error_description') || fragment.get('error_description') || '';
      if (!authError && url.searchParams.has('code')) {
        const result = await auth.exchangeCodeForSession(url.searchParams.get('code')!);
        authError = result.error?.message || '';
      } else if (!authError && fragment.has('access_token') && fragment.has('refresh_token')) {
        const result = await auth.setSession({ access_token: fragment.get('access_token')!,
          refresh_token: fragment.get('refresh_token')! });
        authError = result.error?.message || '';
      } else if (!authError && url.searchParams.has('token_hash')) {
        const type = url.searchParams.get('type');
        if (type === 'signup' || type === 'recovery' || type === 'invite' || type === 'magiclink') {
          const result = await auth.verifyOtp({ token_hash: url.searchParams.get('token_hash')!, type });
          authError = result.error?.message || '';
        }
      }
      window.history.replaceState(null, '', '/auth/callback');
      if (authError) throw new Error(authError);
      const { data: { user }, error: userError } = await auth.getUser();
      if (userError || !user) throw new Error('Verification link is invalid or expired.');
      window.location.replace(destination);
    }
    void finish().catch((reason) => {
      if (!active) return;
      const message = reason instanceof Error ? reason.message : 'Verification failed';
      setError(/PKCE code verifier not found/i.test(message)
        ? 'This link was opened in a different browser. Your email may already be verified; return to sign in with your password or request a new link.'
        : message);
    });
    return () => { active = false; };
  }, []);

  return <main className="mx-auto max-w-md px-4 py-16">
    <h1 className="text-2xl font-bold">Confirming your account</h1>
    {error ? <><p role="alert" className="mt-4 text-red-700">{error}</p>
      <Link href="/contribute" className="mt-5 inline-block underline">Back to sign in</Link></>
      : <p className="mt-4 text-slate-600">Please wait a moment…</p>}
  </main>;
}

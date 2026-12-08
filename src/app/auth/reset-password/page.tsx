'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { createBrowserSupabase } from '@/lib/supabase/browser';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const auth = createBrowserSupabase().auth;
      const { data: { user }, error: sessionError } = await auth.getUser();
      if (sessionError || !user) throw new Error('This link expired. Request a new password link.');
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
      setMessage('Password saved. You can open the admin dashboard or contributor space.');
      setPassword('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save password');
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-md px-4 py-16">
    <h1 className="text-2xl font-bold">Set your password</h1>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block">New password<input type="password" minLength={8} required value={password}
        onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded border p-3" /></label>
      <button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">Save password</button>
    </form>
    {message && <p role="status" className="mt-4">{message}</p>}
    <div className="mt-6 flex gap-4"><Link href="/admin" className="underline">Admin</Link>
      <Link href="/contribute" className="underline">Contribute</Link></div>
  </main>;
}

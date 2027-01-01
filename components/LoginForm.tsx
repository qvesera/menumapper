'use client';

import { useState } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/auth-messages';
import { sanitizeNextPath } from '@/lib/next-path';
import { Mail, Lock, LogIn, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';

type Mode = 'magic' | 'password';

export function LoginForm({ next = '/venues' }: { next?: string }) {
  const [mode, setMode] = useState<Mode>('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const redirectTo = () => `${window.location.origin}/auth/callback`;

  // The email link opens /auth/confirm on any device; remember where to land.
  const rememberNext = () => {
    try {
      document.cookie = `dishlog_next=${encodeURIComponent(next)}; path=/; max-age=3600; samesite=lax`;
    } catch {
      // cookies unavailable: the callback falls back to /venues
    }
  };

  const sendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setStatus('error');
      setMessage('Supabase is not configured on this deployment.');
      return;
    }
    rememberNext();
    setStatus('sending');
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo() },
    });
    if (error) {
      setStatus('error');
      setMessage(friendlyAuthError(error.message));
      return;
    }
    setStatus('sent');
    setMessage(`Magic link sent to ${email.trim()}. Open it on any device: it expires in 1 hour.`);
  };

  const signInWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setStatus('error');
      setMessage('Supabase is not configured on this deployment.');
      return;
    }
    if (!email.trim() || !password) {
      setStatus('error');
      setMessage('Enter your email and password.');
      return;
    }
    setStatus('sending');
    const { error } = await createClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setStatus('error');
      setMessage(friendlyAuthError(error.message));
      return;
    }
    // Session cookies are set by the browser client: full reload picks them up.
    window.location.assign(sanitizeNextPath(next));
  };

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured) {
      setStatus('error');
      setMessage('Supabase is not configured on this deployment.');
      return;
    }
    rememberNext();
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo() },
    });
    if (error) {
      setStatus('error');
      setMessage(error.message);
    }
  };

  const busy = status === 'sending';
  const inputClass =
    'w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm text-ink focus:border-accent focus:outline-none';

  return (
    <div className="space-y-4">
      <SegmentedControl
        value={mode}
        segments={[
          { id: 'magic', label: 'Email link' },
          { id: 'password', label: 'Password sign-in' },
        ]}
        onChange={(id) => {
          setMode(id);
          setStatus('idle');
          setMessage('');
        }}
        label="Sign-in method"
      />

      <form onSubmit={mode === 'magic' ? sendMagicLink : signInWithPassword} className="space-y-3">
        <label htmlFor="loginEmail" className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
          Email
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            id="loginEmail"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass}
          />
        </div>

        {mode === 'password' && (
          <>
            <label htmlFor="loginPassword" className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                id="loginPassword"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>
          </>
        )}

        <Button type="submit" className="w-full" disabled={busy || (mode === 'magic' && status === 'sent')}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : mode === 'magic' ? (
            <Mail className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Lock className="h-4 w-4" aria-hidden="true" />
          )}
          {mode === 'magic' ? 'Email me a magic link' : 'Sign in with password'}
        </Button>
      </form>

      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">or</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <Button type="button" variant="secondary" className="w-full" onClick={() => void signInWithGoogle()}>
        <LogIn className="h-4 w-4" aria-hidden="true" /> Continue with Google
      </Button>

      {message && (
        <p role="status" className={status === 'error' ? 'text-center text-[11px] text-danger' : 'text-center text-[11px] text-ink-muted'}>
          {message}
        </p>
      )}
    </div>
  );
}

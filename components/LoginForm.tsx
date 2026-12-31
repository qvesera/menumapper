'use client';

import { useState } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/auth-messages';
import { sanitizeNextPath } from '@/lib/next-path';
import { Mail, Lock, LogIn, Loader2 } from 'lucide-react';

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
      // cookies unavailable — the callback falls back to /venues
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
    setMessage(`Magic link sent to ${email.trim()}. Open it on any device — it expires in 1 hour.`);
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
    // Session cookies are set by the browser client — full reload picks them up.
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

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Sign-in method"
        className="flex gap-1 rounded-xl bg-[#F5EFE6] p-1"
      >
        {(
          [
            ['magic', 'Email link'],
            ['password', 'Password'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setStatus('idle');
              setMessage('');
            }}
            className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-bold transition ${
              mode === id ? 'bg-white text-[#231B16] shadow-sm' : 'text-[#6E6259]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={mode === 'magic' ? sendMagicLink : signInWithPassword} className="space-y-3">
        <label
          htmlFor="loginEmail"
          className="block text-xs font-extrabold uppercase tracking-wider text-[#6E6259]"
        >
          Email
        </label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6259]" />
          <input
            id="loginEmail"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#EBE4DA] bg-white text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
        </div>

        {mode === 'password' && (
          <>
            <label
              htmlFor="loginPassword"
              className="block text-xs font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6259]" />
              <input
                id="loginPassword"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#EBE4DA] bg-white text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={busy || (mode === 'magic' && status === 'sent')}
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === 'magic' ? (
            <Mail className="w-4 h-4" />
          ) : (
            <Lock className="w-4 h-4" />
          )}
          {mode === 'magic' ? 'Email me a magic link' : 'Sign in with password'}
        </button>
      </form>

      <div className="flex items-center gap-2">
        <div className="flex-1 h-px bg-[#EBE4DA]" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6E6259]">or</span>
        <div className="flex-1 h-px bg-[#EBE4DA]" />
      </div>

      <button
        type="button"
        onClick={signInWithGoogle}
        className="w-full rounded-xl border border-[#EBE4DA] bg-white py-3 text-xs font-bold text-[#231B16] active:scale-95 flex items-center justify-center gap-2 hover:bg-[#FAF7F2]"
      >
        <LogIn className="w-4 h-4" /> Continue with Google
      </button>

      {message && (
        <p
          role="status"
          className={`text-[11px] text-center ${status === 'error' ? 'text-[#B83227]' : 'text-[#6E6259]'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

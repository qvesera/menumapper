'use client';

import { useState } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { friendlyAuthError } from '@/lib/auth-messages';
import { Mail, LogIn, Loader2 } from 'lucide-react';

export function LoginForm({ next = '/venues' }: { next?: string }) {
  const [email, setEmail] = useState('');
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

  return (
    <div className="space-y-4">
      <form onSubmit={sendMagicLink} className="space-y-3">
        <label htmlFor="loginEmail" className="block text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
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
        <button
          type="submit"
          disabled={status === 'sending' || status === 'sent'}
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {status === 'sending' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
          Email me a magic link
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

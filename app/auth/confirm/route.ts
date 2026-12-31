import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { sanitizeNextPath } from '@/lib/next-path';

export const dynamic = 'force-dynamic';

// Magic-link verification without PKCE: works when the email is opened on a
// different browser/device than the one that requested it.
const OTP_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

function fail(origin: string, reason: string) {
  return NextResponse.redirect(`${origin}/login?error=auth&reason=${encodeURIComponent(reason)}`);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  const providerError = searchParams.get('error_description') ?? searchParams.get('error');
  if (providerError) return fail(origin, providerError);

  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') ?? 'magiclink';
  if (!tokenHash || !OTP_TYPES.includes(type)) return fail(origin, 'missing_token');

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type: type as EmailOtpType,
    token_hash: tokenHash,
  });
  if (error) return fail(origin, error.code ?? error.message);

  const next = sanitizeNextPath(
    searchParams.get('next') ?? (await cookies()).get('dishlog_next')?.value
  );
  const response = NextResponse.redirect(`${origin}${next}`);
  response.cookies.set('dishlog_next', '', { path: '/', maxAge: 0 });
  return response;
}

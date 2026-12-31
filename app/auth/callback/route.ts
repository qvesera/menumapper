import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeNextPath } from '@/lib/next-path';

export const dynamic = 'force-dynamic';

function fail(origin: string, reason: string) {
  return NextResponse.redirect(`${origin}/login?error=auth&reason=${encodeURIComponent(reason)}`);
}

/** OAuth (Google) and PKCE magic-link callback: swaps the code for a session cookie. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  const providerError = searchParams.get('error_description') ?? searchParams.get('error');
  if (providerError) return fail(origin, providerError);

  const code = searchParams.get('code');
  if (!code) return fail(origin, 'missing_code');

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail(origin, error.code ?? error.message);

  const next = sanitizeNextPath(
    searchParams.get('next') ?? (await cookies()).get('dishlog_next')?.value
  );
  const response = NextResponse.redirect(`${origin}${next}`);
  response.cookies.set('dishlog_next', '', { path: '/', maxAge: 0 });
  return response;
}


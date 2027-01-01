import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NotebookPen } from 'lucide-react';
import { LoginForm } from '@/components/LoginForm';
import { getServerData } from '@/lib/data';
import { AppShell } from '@/components/ui/app-shell';
import { Card } from '@/components/ui/surface';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Sign in · DishLog' };

const REASONS: Record<string, string> = {
  code_verifier:
    'That link was opened in a different browser or device. Request a new link and open it in this same browser.',
  flow_state:
    'That link was opened in a different browser, or already used. Request a new link and open it in this same browser.',
  otp_expired: 'That sign-in link expired. Request a new one.',
  invalid_grant: 'That link expired or was already used. Request a new one.',
  missing_token: 'That link was incomplete. Request a new one.',
  missing_code: 'That sign-in link did not work. Request a new one.',
  access_denied: 'Sign-in was cancelled.',
  email_exists: 'That email already has an account: request a sign-in link instead.',
  email_not_confirmed: 'Confirm your email first, then sign in again.',
};

function failureMessage(reason?: string): string {
  if (!reason) return 'That sign-in link did not work. Request a new one.';
  const key = Object.keys(REASONS).find((k) => reason.toLowerCase().includes(k));
  if (key) return REASONS[key];
  return `Sign-in failed: ${reason.slice(0, 140)}`;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reason?: string }>;
}) {
  const { next: rawNext, error, reason } = await searchParams;
  const data = await getServerData();
  const next = rawNext?.startsWith('/') ? rawNext : '/venues';
  if (data?.user) redirect(next);

  return (
    <AppShell nav={false}>
      <div className="flex min-h-[80vh] flex-col justify-center px-5 py-10">
        <div className="mb-6 flex items-center gap-1.5">
          <NotebookPen className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="text-[13px] font-extrabold tracking-tight text-ink">DishLog</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Sign in</h1>
        <p className="mb-6 mt-1 text-xs text-ink-muted">
          Keep your dish log, ratings and notes across devices.
        </p>

        {error === 'auth' && (
          <p role="alert" className="mb-4 rounded-xl bg-accent-soft px-3 py-2 text-[11px] font-semibold text-danger">
            {failureMessage(reason)}
          </p>
        )}

        {data === null ? (
          <Card className="text-xs text-ink-muted">
            Backend not configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable sign-in.
          </Card>
        ) : (
          <>
            <LoginForm next={next} />
            <p className="mt-3 text-[10px] text-ink-muted">
              Open the email link in this same browser. Password and Google sign-in work on any device.
            </p>
          </>
        )}

        <Link href="/venues" className="mt-8 text-center text-[11px] font-semibold text-accent hover:underline">
          Browse menus without signing in
        </Link>
      </div>
    </AppShell>
  );
}

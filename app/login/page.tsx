import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { LoginForm } from '@/components/LoginForm';
import { getServerData } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Sign in — DishLog' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string };
}) {
  const data = await getServerData();
  const next = searchParams.next?.startsWith('/') ? searchParams.next : '/venues';
  if (data?.user) redirect(next);

  return (
    <main className="app-shell min-h-screen flex flex-col justify-center px-5 py-10">
      <div className="flex items-center gap-1.5 mb-6">
        <MapPin className="w-4 h-4 text-[#C85A32]" />
        <span className="text-[13px] font-extrabold tracking-tight text-[#231B16]">DishLog</span>
      </div>
      <h1 className="text-2xl font-extrabold tracking-tight text-[#231B16]">Sign in</h1>
      <p className="text-xs text-[#6E6259] mt-1 mb-6">
        Keep your dish log, ratings and notes across devices.
      </p>

      {searchParams.error === 'auth' && (
        <p role="alert" className="mb-4 rounded-xl bg-[#F9EBE4] px-3 py-2 text-[11px] font-semibold text-[#B83227]">
          That sign-in link did not work. Request a new one.
        </p>
      )}

      {data === null ? (
        <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-4 py-3 text-xs text-[#6E6259]">
          Backend not configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable sign-in.
        </p>
      ) : (
        <LoginForm next={next} />
      )}

      <Link href="/venues" className="mt-8 text-center text-[11px] font-semibold text-[#8C4A32] hover:underline">
        Browse menus without signing in
      </Link>
    </main>
  );
}

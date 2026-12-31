export function BackendNotice() {
  return (
    <main className="app-shell min-h-screen flex flex-col items-center justify-center px-6 text-center gap-2">
      <h1 className="text-lg font-extrabold tracking-tight text-[#231B16]">Backend not configured</h1>
      <p className="text-xs text-[#6E6259] max-w-sm">
        Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in
        <code> .env.local</code>, then run the migrations in <code>supabase/migrations</code>.
      </p>
    </main>
  );
}

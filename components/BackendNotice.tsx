import { Database } from 'lucide-react';
import { Card } from '@/components/ui/surface';

export function BackendNotice() {
  return (
    <main className="app-shell flex min-h-screen flex-col items-center justify-center px-6">
      <Card className="w-full max-w-sm space-y-2 p-5 text-center">
        <Database className="mx-auto h-5 w-5 text-accent" aria-hidden="true" />
        <h1 className="text-base font-extrabold tracking-tight text-ink">Backend not configured</h1>
        <p className="text-xs text-ink-muted">
          Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{' '}
          <code>.env.local</code>, then run the migrations in <code>supabase/migrations</code>.
        </p>
      </Card>
    </main>
  );
}

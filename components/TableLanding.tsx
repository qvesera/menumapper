'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useOnline } from '@/lib/use-online';
import { TableTab } from '@/components/TableTab';
import { TableSessionProvider } from '@/components/table/TableSessionProvider';
import { Toast } from '@/components/toast';
import { Banner } from '@/components/ui/surface';

/** Entry point of the Table nav slot: join with a code, or start one at ?venue=slug. */
export function TableLanding({
  venueSlug,
  viewer,
}: {
  venueSlug?: string;
  viewer: { id: string; email: string; displayName: string } | null;
}) {
  const online = useOnline();
  const [toast, setToast] = useState<string | null>(null);

  return (
    <main>
      {!online && (
        <Banner tone="offline" role="status">
          Offline: table changes disabled
        </Banner>
      )}
      <TableSessionProvider
        venueSlug={venueSlug}
        viewer={viewer}
        online={online}
        onToast={setToast}
      >
        <TableTab />
      </TableSessionProvider>
      <p className="px-4 pb-6 text-center text-[11px] text-ink-muted">
        {venueSlug
          ? 'Or join a table with a code above.'
          : 'Start a table from a venue page, or join one with a code above.'}{' '}
        <Link href="/venues" className="font-semibold text-accent hover:underline">
          Discover venues
        </Link>
      </p>
      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </main>
  );
}

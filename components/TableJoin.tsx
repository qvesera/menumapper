'use client';

import { useState } from 'react';
import { useOnline } from '@/lib/use-online';
import { Toast } from '@/components/toast';
import { TableTab } from '@/components/TableTab';
import { TableSessionProvider } from '@/components/table/TableSessionProvider';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Banner } from '@/components/ui/surface';

/** Standalone join page for a shared table link or QR (/table/CODE). */
export function TableJoin({
  code,
  viewer,
}: {
  code: string;
  viewer: { id: string; email: string; displayName: string } | null;
}) {
  const online = useOnline();
  const [toast, setToast] = useState<string | null>(null);

  return (
    <TableSessionProvider
      initialCode={code}
      viewer={viewer}
      online={online}
      onToast={setToast}
    >
      <AppShell header={<AppBar brand title="Shared table" />}>
        {!online && (
          <Banner tone="offline" role="status">
            Offline: table changes disabled
          </Banner>
        )}
        <TableTab />
        <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
      </AppShell>
    </TableSessionProvider>
  );
}

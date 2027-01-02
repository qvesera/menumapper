import { AppBar, AppShell } from '@/components/ui/app-shell';
import { ScreenSkeleton } from '@/components/ui/skeleton';

/** Join screen placeholders while the table code resolves. */
export default function TableCodeLoading() {
  return (
    <AppShell header={<AppBar brand title="Shared table" />}>
      <ScreenSkeleton cards={2} announce="Loading table" />
    </AppShell>
  );
}


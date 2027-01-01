import { AppBar, AppShell } from '@/components/ui/app-shell';
import { ScreenSkeleton } from '@/components/ui/skeleton';

/** Shared table entry loading. */
export default function TableLoading() {
  return (
    <AppShell header={<AppBar brand title="Shared table" />}>
      <ScreenSkeleton cards={2} announce="Loading table" />
    </AppShell>
  );
}

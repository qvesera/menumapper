import { AppBar, AppShell } from '@/components/ui/app-shell';
import { ScreenSkeleton } from '@/components/ui/skeleton';

/** Discover list placeholders while the venues load. */
export default function VenuesLoading() {
  return (
    <AppShell header={<AppBar brand title="Discover" />}>
      <ScreenSkeleton cards={4} announce="Loading venues" />
    </AppShell>
  );
}

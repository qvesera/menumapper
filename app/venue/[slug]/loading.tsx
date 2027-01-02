import { AppShell } from '@/components/ui/app-shell';
import { VenueSkeleton } from '@/components/ui/skeleton';

/** Cover, freshness strip and dish card placeholders while a venue loads. */
export default function VenueLoading() {
  return (
    <AppShell>
      <VenueSkeleton />
    </AppShell>
  );
}

import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { OwnerConsole } from '@/components/owner/OwnerConsole';
import type { DraftCategory, DraftDish, OwnerReport, OwnerStats } from '@/lib/owner';
import type { ScanJob } from '@/lib/scan/client';

export const dynamic = 'force-dynamic';

export default async function OwnerVenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect(`/login?next=/owner/${slug}`);

  const venue = await data.repo.getVenue(slug);
  if (!venue) notFound();

  const { data: membership } = await data.db
    .from('venue_members')
    .select('role')
    .eq('venue_id', venue.id)
    .eq('user_id', data.user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (!membership) {
    return (
      <main className="app-shell min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="text-lg font-extrabold tracking-tight text-ink">Not your venue</h1>
        <p className="text-xs text-ink-muted">
          This account is not an owner or manager of {venue.name}.
        </p>
        <Link href="/owner" className="text-[11px] font-bold text-accent underline">
          Back to owner console
        </Link>
      </main>
    );
  }

  const { data: statsData } = await data.db.rpc('owner_venue_stats', { p_venue_id: venue.id });
  const stats = (statsData ?? null) as OwnerStats | null;

  let draft: { versionId: string; categories: DraftCategory[]; dishes: DraftDish[] } | null = null;
  if (stats?.draft_version_id) {
    const [cats, dishes] = await Promise.all([
      data.db
        .from('categories')
        .select('id, name, position, category_slug')
        .eq('menu_version_id', stats.draft_version_id)
        .order('position'),
      data.db
        .from('dishes')
        .select('id, name, description, price_minor, dietary, available, category_id, category_slug, position')
        .eq('menu_version_id', stats.draft_version_id)
        .order('position'),
    ]);
    draft = {
      versionId: stats.draft_version_id,
      categories: (cats.data ?? []) as DraftCategory[],
      dishes: (dishes.data ?? []) as DraftDish[],
    };
  }

  const { data: reportsData } = await data.db
    .from('reports')
    .select('id, dish_id, type, note, status, created_at, resolved_at, resolution_note')
    .eq('venue_id', venue.id)
    .order('created_at', { ascending: false })
    .limit(50);
  const reports = (reportsData ?? []) as OwnerReport[];

  const dishIds = Array.from(new Set(reports.map((r) => r.dish_id).filter(Boolean))) as string[];
  const dishNames: Record<string, string> = {};
  if (dishIds.length > 0) {
    const { data: dishRows } = await data.db.from('dishes').select('id, name').in('id', dishIds);
    (dishRows ?? []).forEach((d) => {
      dishNames[d.id] = d.name;
    });
  }

  const { data: scanJobsData } = await data.db
    .from('scan_jobs')
    .select('id, venue_id, requested_by, kind, image_paths, status, extracted, confidence, reviewer_id, review_note, created_at')
    .eq('venue_id', venue.id)
    .order('created_at', { ascending: false })
    .limit(30);
  const scanJobs = (scanJobsData ?? []) as unknown as ScanJob[];

  const published = await data.repo.getPublishedMenu(venue.id);

  return (
    <OwnerConsole
      venue={{ id: venue.id, name: venue.name, slug: venue.slug, area: venue.area }}
      role={membership.role}
      stats={stats}
      draft={draft}
      reports={reports}
      dishNames={dishNames}
      scanJobs={scanJobs}
      viewerId={data.user.id}
      publishedVersion={
        published
          ? { version: published.version, dishes: published.dishes.length, publishedAt: published.publishedAt }
          : null
      }
    />
  );
}

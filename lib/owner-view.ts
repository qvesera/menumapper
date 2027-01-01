import type { OwnerReport } from './owner';
import type { ScanJob } from './scan/client';

export type OwnerTab = 'overview' | 'menu' | 'reports' | 'scans';

export interface OwnerAttentionInput {
  openReports: number;
  pendingScans: number;
  hasDraft: boolean;
  draftDishes: number;
  hasPublished: boolean;
  publishedDishes: number;
  stale: boolean;
}

export interface OwnerAttentionItem {
  id: string;
  tone: 'warn' | 'info';
  title: string;
  detail: string;
  tab: OwnerTab;
  action: string;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The overview answers "what needs me next": one row per pending thing, each
 * pointing at the tab that resolves it. Empty list means nothing is waiting.
 */
export function attentionItems(input: OwnerAttentionInput): OwnerAttentionItem[] {
  const items: OwnerAttentionItem[] = [];
  if (input.openReports > 0) {
    items.push({
      id: 'reports',
      tone: 'warn',
      title: `${plural(input.openReports, 'diner report', 'diner reports')} waiting`,
      detail: 'Someone flagged a price or a dish that is no longer served.',
      tab: 'reports',
      action: 'Review reports',
    });
  }
  if (input.pendingScans > 0) {
    items.push({
      id: 'scans',
      tone: 'warn',
      title: `${plural(input.pendingScans, 'scan', 'scans')} ${input.pendingScans === 1 ? 'needs' : 'need'} review`,
      detail: 'Approve a scan to add its dishes to your draft. Nothing goes live until you publish.',
      tab: 'scans',
      action: 'Open scans',
    });
  }
  if (input.stale) {
    items.push({
      id: 'stale',
      tone: 'warn',
      title: 'Diners marked this menu out of date',
      detail: 'Publish a fresh version to clear the stale flag.',
      tab: 'menu',
      action: 'Open menu',
    });
  }
  if (input.hasDraft) {
    items.push({
      id: 'draft',
      tone: 'info',
      title: 'Draft changes are not live yet',
      detail: `${plural(input.draftDishes, 'dish', 'dishes')} in the draft. Publish when you are ready.`,
      tab: 'menu',
      action: 'Review draft',
    });
  }
  if (!input.hasPublished && !input.hasDraft) {
    items.push({
      id: 'start',
      tone: 'info',
      title: 'No menu published yet',
      detail: 'Start a draft, add your dishes, then publish when they look right.',
      tab: 'menu',
      action: 'Set up menu',
    });
  }
  return items;
}

export type ReportFilter = 'all' | 'open' | 'closed';

export function reportCounts(reports: OwnerReport[]): { all: number; open: number; closed: number } {
  const open = reports.filter((report) => report.status === 'open').length;
  return { all: reports.length, open, closed: reports.length - open };
}

export function filterReports(reports: OwnerReport[], filter: ReportFilter): OwnerReport[] {
  if (filter === 'open') return reports.filter((report) => report.status === 'open');
  if (filter === 'closed') return reports.filter((report) => report.status !== 'open');
  return reports;
}

export interface ScanGroups {
  pending: ScanJob[];
  history: ScanJob[];
}

const PENDING_SCAN = ['queued', 'processing', 'needs_review', 'failed'];

export function groupScans(jobs: ScanJob[]): ScanGroups {
  return {
    pending: jobs.filter((job) => PENDING_SCAN.includes(job.status)),
    history: jobs.filter((job) => !PENDING_SCAN.includes(job.status)),
  };
}

export interface DraftSummary {
  categories: number;
  dishes: number;
  available: number;
  uncategorised: number;
}

export function draftSummary(
  draft: { categories: { id: string }[]; dishes: { category_id: string | null; available: boolean }[] } | null
): DraftSummary | null {
  if (!draft) return null;
  const categoryIds = new Set(draft.categories.map((category) => category.id));
  return {
    categories: draft.categories.length,
    dishes: draft.dishes.length,
    available: draft.dishes.filter((dish) => dish.available).length,
    uncategorised: draft.dishes.filter((dish) => !dish.category_id || !categoryIds.has(dish.category_id)).length,
  };
}

export interface Orderable {
  id: string;
  position: number;
}

/**
 * Finds the neighbour an up/down tap should swap with. Returns the two rows and
 * the positions they should take, or null at the ends of the list.
 */
export function swapWithNeighbour<T extends Orderable>(
  items: T[],
  index: number,
  direction: -1 | 1
): { first: { id: string; position: number }; second: { id: string; position: number } } | null {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return null;
  const first = items[index];
  const second = items[target];
  if (first.position === second.position) {
    return {
      first: { id: first.id, position: second.position + direction },
      second: { id: second.id, position: second.position },
    };
  }
  return {
    first: { id: first.id, position: second.position },
    second: { id: second.id, position: first.position },
  };
}

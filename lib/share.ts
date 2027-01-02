/**
 * Share payloads for a menu, a review and a shared table.
 *
 * Pure so the title, the text and the URL are testable; the component only
 * decides which browser API to call (see lib/__tests__/share.test.ts).
 */

export type ShareTarget =
  | { kind: 'venue'; slug: string; name: string; detail?: string | null }
  | {
      kind: 'review';
      handle: string;
      logId: string;
      dishName?: string | null;
      venueName?: string | null;
    }
  | { kind: 'table'; code: string; venueName?: string | null };

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/** The in-app path a shared link opens: the menu, the passport log, the table. */
export function sharePath(target: ShareTarget): string {
  switch (target.kind) {
    case 'venue':
      return `/venue/${encodeURIComponent(target.slug)}`;
    case 'review':
      return `/u/${encodeURIComponent(target.handle)}#log-${target.logId}`;
    case 'table':
      return `/table/${encodeURIComponent(target.code.toUpperCase())}`;
  }
}

export function shareTitle(target: ShareTarget): string {
  switch (target.kind) {
    case 'venue':
      return `${target.name} on DishLog`;
    case 'review':
      return target.dishName ? `${target.dishName} on DishLog` : 'A review on DishLog';
    case 'table':
      return `Join table ${target.code.toUpperCase()} on DishLog`;
  }
}

export function shareText(target: ShareTarget): string {
  switch (target.kind) {
    case 'venue':
      return target.detail
        ? `${target.name}, ${target.detail}. Menu, check-offs and picks on DishLog.`
        : `${target.name} on DishLog: menu, check-offs and picks.`;
    case 'review': {
      const who = target.handle ? `@${target.handle}` : 'A diner';
      const where = target.venueName ? ` at ${target.venueName}` : '';
      const dish = target.dishName ? ` on ${target.dishName}` : '';
      return `${who}${where}${dish} on DishLog.`;
    }
    case 'table':
      return target.venueName
        ? `Split the bill at ${target.venueName}. Join table ${target.code.toUpperCase()} on DishLog.`
        : `Join table ${target.code.toUpperCase()} on DishLog to split the bill.`;
  }
}

/** Ready-to-share payload: absolute URL built from the current origin. */
export function sharePayload(target: ShareTarget, origin: string): SharePayload {
  const base = origin.replace(/\/+$/, '');
  return {
    title: shareTitle(target),
    text: shareText(target),
    url: `${base}${sharePath(target)}`,
  };
}

export interface ShareEnv {
  share?: (data: SharePayload) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'unavailable';

/** navigator.share rejects with AbortError when the user backs out of the sheet. */
export function isShareCancel(err: unknown): boolean {
  return (
    typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError'
  );
}

/**
 * Native share sheet first, clipboard second, neither when the browser offers
 * neither. A browser that has navigator.share but refuses this payload still
 * has a clipboard, so a failed share falls through instead of dying.
 */
export async function shareOrCopy(payload: SharePayload, env: ShareEnv): Promise<ShareOutcome> {
  if (env.share) {
    try {
      await env.share(payload);
      return 'shared';
    } catch (err) {
      if (isShareCancel(err)) return 'cancelled';
    }
  }
  if (env.clipboard) {
    try {
      await env.clipboard.writeText(payload.url);
      return 'copied';
    } catch {
      return 'unavailable';
    }
  }
  return 'unavailable';
}

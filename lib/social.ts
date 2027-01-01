import type { SupabaseClient } from '@supabase/supabase-js';

export interface PublicProfile {
  id: string;
  handle: string;
  display_name: string;
  bio: string;
  city: string;
  avatar_url: string | null;
  is_public: boolean;
  require_follow_approval: boolean;
  created_at: string;
}

export interface ProfileStats {
  dishes: number;
  venues: number;
  reviews: number;
  avg_rating: number | null;
  followers: number;
  following: number;
}

export interface ProfileViewer {
  is_self: boolean;
  follow: 'accepted' | 'pending' | null;
  blocked: boolean;
  pending_requests: number;
}

export interface ProfileResponse {
  hidden?: boolean;
  handle?: string;
  follow_pending?: boolean;
  profile?: PublicProfile;
  stats?: ProfileStats;
  viewer?: ProfileViewer;
}

export interface ConnectionUser {
  handle: string;
  display_name: string;
  is_public?: boolean;
}

const MESSAGES: Record<string, string> = {
  auth_required: 'Sign in first.',
  profile_not_found: 'That profile does not exist.',
  cannot_follow_self: 'You cannot follow yourself.',
  cannot_block_self: 'You cannot block yourself.',
  blocked: 'You cannot interact with this account.',
  rate_limited: 'Too many actions in the last hour — try again later.',
  request_not_found: 'That follow request is gone.',
  log_not_found: 'That review no longer exists.',
  not_allowed: 'You cannot do that.',
  target_required: 'Nothing to report.',
  invalid_reason: 'Pick a reason.',
  profiles_handle_key: 'That handle is taken.',
  profiles_handle_format: 'Handles are 3–20 characters: a–z, 0–9, underscore.',
};

export function socialErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  return raw || 'Something went wrong.';
}

async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const socialApi = {
  follow: (db: SupabaseClient, handle: string) =>
    rpc<'accepted' | 'pending'>(db, 'follow_user', { p_handle: handle }),
  unfollow: (db: SupabaseClient, handle: string) =>
    rpc<boolean>(db, 'unfollow_user', { p_handle: handle }),
  respondRequest: (db: SupabaseClient, followerId: string, accept: boolean) =>
    rpc<boolean>(db, 'respond_follow_request', { p_follower: followerId, p_accept: accept }),
  block: (db: SupabaseClient, handle: string) =>
    rpc<boolean>(db, 'block_user', { p_handle: handle }),
  unblock: (db: SupabaseClient, handle: string) =>
    rpc<boolean>(db, 'unblock_user', { p_handle: handle }),
  likeLog: (db: SupabaseClient, logId: string) => rpc<boolean>(db, 'like_log', { p_log_id: logId }),
  unlikeLog: (db: SupabaseClient, logId: string) =>
    rpc<boolean>(db, 'unlike_log', { p_log_id: logId }),
  report: (
    db: SupabaseClient,
    input: { logId?: string | null; userId?: string | null; reason?: string; note?: string }
  ) =>
    rpc<boolean>(db, 'report_content', {
      p_log_id: input.logId ?? null,
      p_user_id: input.userId ?? null,
      p_reason: input.reason ?? 'other',
      p_note: input.note ?? '',
    }),
  setFavourites: (db: SupabaseClient, venueDishIds: string[]) =>
    rpc<number>(db, 'set_favourites', { p_venue_dish_ids: venueDishIds }),
  listConnections: (db: SupabaseClient, handle: string) =>
    rpc<{
      followers: ConnectionUser[];
      following: ConnectionUser[];
      requests: { id: string; handle: string; display_name: string }[];
    } | null>(db, 'list_connections', { p_handle: handle }),
  listBlocks: (db: SupabaseClient) =>
    rpc<ConnectionUser[]>(db, 'list_blocks', {}),
};

import type { SupabaseClient } from '@supabase/supabase-js';
import { PEOPLE_MIN_QUERY, PEOPLE_SEARCH_LIMIT, isHandleTerm, mergePeople, normalizePeopleQuery, peopleFilter, type PersonResult } from './people';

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
  rate_limited: 'Too many actions in the last hour, try again later.',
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

/** `get_profile` and `list_blocks`, named so the search below can call them. */
const getProfile = (db: SupabaseClient, handle: string) =>
  rpc<ProfileResponse | null>(db, 'get_profile', { p_handle: handle });
const listBlocks = (db: SupabaseClient) => rpc<ConnectionUser[]>(db, 'list_blocks', {});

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
  getProfile,
  /**
   * Discover's people search: an RLS-filtered fuzzy match over public profiles
   * plus an exact handle lookup that also resolves private accounts, with
   * blocked handles dropped in both directions. Nothing here widens what RLS
   * and `get_profile` already allow.
   */
  searchPeople: async (
    db: SupabaseClient,
    rawQuery: string,
    limit = PEOPLE_SEARCH_LIMIT
  ): Promise<PersonResult[]> => {
    const term = normalizePeopleQuery(rawQuery);
    if (term.length < PEOPLE_MIN_QUERY) return [];
    const filter = peopleFilter(term);

    const [fuzzyRows, exactPerson, blocked] = await Promise.all([
      filter
        ? db
            .from('profiles')
            .select('handle, display_name, city')
            .or(filter)
            .order('handle')
            .limit(limit)
            .then(({ data, error }) => {
              if (error) throw new Error(error.message);
              return (data ?? []) as { handle: string; display_name: string | null; city: string | null }[];
            })
        : Promise.resolve([]),
      isHandleTerm(term) ? getProfile(db, term) : Promise.resolve(null),
      listBlocks(db),
    ]);

    const blockedHandles = new Set(blocked.map((row) => row.handle));
    const fuzzy: PersonResult[] = fuzzyRows
      .filter((row) => !blockedHandles.has(row.handle))
      .map((row) => ({
        handle: row.handle,
        display_name: row.display_name,
        city: row.city,
        is_private: false,
      }));

    let exact: PersonResult | null = null;
    if (exactPerson && !blockedHandles.has(term)) {
      exact = exactPerson.hidden
        ? { handle: exactPerson.handle ?? term, display_name: null, city: null, is_private: true }
        : {
            handle: exactPerson.profile?.handle ?? term,
            display_name: exactPerson.profile?.display_name ?? null,
            city: exactPerson.profile?.city ?? null,
            is_private: false,
          };
    }

    return mergePeople(fuzzy, exact).slice(0, limit);
  },
};

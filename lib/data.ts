import { createClient, isSupabaseConfigured } from './supabase/server';
import { SupabaseRepo } from './supabase-repo';
import type { SupabaseClient, User } from '@supabase/supabase-js';

export interface ServerData {
  repo: SupabaseRepo;
  db: SupabaseClient;
  user: User | null;
}

/**
 * Request-scoped repo + viewer. Returns null when Supabase env is missing,
 * in which case pages render a setup notice instead of fake demo data.
 */
export async function getServerData(): Promise<ServerData | null> {
  if (!isSupabaseConfigured) return null;
  const db = await createClient();
  const { data } = await db.auth.getUser();
  return { repo: new SupabaseRepo(db), db, user: data.user ?? null };
}


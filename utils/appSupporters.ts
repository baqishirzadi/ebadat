import { getSupabaseClient, isSupabaseConfigured } from '@/utils/supabase';

export interface AppSupporter {
  id: string;
  displayName: string;
  sortOrder: number;
}

/** The database RLS policy returns only published entries with recorded consent. */
export async function loadAppSupporters(): Promise<AppSupporter[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await getSupabaseClient()
    .from('app_supporters')
    .select('id, display_name, sort_order')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;

  return (data ?? [])
    .map((row) => ({
      id: String(row.id),
      displayName: String(row.display_name ?? '').trim(),
      sortOrder: Number(row.sort_order ?? 0),
    }))
    .filter((supporter) => supporter.displayName.length > 0);
}

import { SUPPORT_ADMIN_PIN } from '@/constants/support';
import { getSupabaseClient, isSupabaseConfigured } from '@/utils/supabase';
import type { AppSupporter } from '@/utils/appSupporters';

export class SupportAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupportAdminError';
  }
}

function assertConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new SupportAdminError('supabase_not_configured');
  }
}

export async function addAppSupporter(displayName: string, sortOrder = 0): Promise<AppSupporter> {
  assertConfigured();
  const cleaned = displayName.trim();
  if (!cleaned) throw new SupportAdminError('invalid_display_name');

  const { data, error } = await getSupabaseClient().rpc('admin_add_app_supporter', {
    p_pin: SUPPORT_ADMIN_PIN,
    p_display_name: cleaned,
    p_sort_order: sortOrder,
  });

  if (error) {
    if (/invalid_pin/i.test(error.message)) throw new SupportAdminError('invalid_pin');
    if (/invalid_display_name/i.test(error.message)) throw new SupportAdminError('invalid_display_name');
    throw error;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new SupportAdminError('add_failed');

  return {
    id: String(row.id),
    displayName: String(row.display_name ?? '').trim(),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export async function removeAppSupporter(id: string): Promise<void> {
  assertConfigured();
  if (!id.trim()) throw new SupportAdminError('invalid_id');

  const { error } = await getSupabaseClient().rpc('admin_remove_app_supporter', {
    p_pin: SUPPORT_ADMIN_PIN,
    p_id: Number(id),
  });

  if (error) {
    if (/invalid_pin/i.test(error.message)) throw new SupportAdminError('invalid_pin');
    if (/invalid_id/i.test(error.message)) throw new SupportAdminError('invalid_id');
    throw error;
  }
}

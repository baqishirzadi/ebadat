import type { AppSupporter } from '@/utils/appSupporters';
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from '@/utils/supabase';

export class SupportAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupportAdminError';
  }
}

function getSupportAdminUrl(): string {
  const base = getSupabaseUrl();
  return base ? `${base}/functions/v1/support-admin` : '';
}

function assertConfigured(): void {
  if (!isSupabaseConfigured() || !getSupportAdminUrl()) {
    throw new SupportAdminError('supabase_not_configured');
  }
}

function assertPin(pin: string): string {
  const cleaned = pin.trim();
  if (!cleaned) throw new SupportAdminError('invalid_pin');
  return cleaned;
}

async function callSupportAdmin<T>(pin: string, body: Record<string, unknown>): Promise<T> {
  assertConfigured();
  const url = getSupportAdminUrl();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: getSupabaseAnonKey(),
      Authorization: `Bearer ${getSupabaseAnonKey()}`,
      'x-admin-pin': assertPin(pin),
    },
    body: JSON.stringify(body),
  });

  const text = await response.text().catch(() => '');
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    payload = { error: text };
  }

  if (response.status === 401) throw new SupportAdminError('invalid_pin');
  if (!response.ok) {
    const message = String(payload.error || `support_admin_http_${response.status}`);
    if (/invalid_display_name/i.test(message)) throw new SupportAdminError('invalid_display_name');
    if (/invalid_id/i.test(message)) throw new SupportAdminError('invalid_id');
    throw new SupportAdminError(message);
  }

  return payload as T;
}

/** Confirms the entered PIN against the support-admin edge function (no client-side secret). */
export async function verifySupportAdminPin(pin: string): Promise<void> {
  await callSupportAdmin(pin, { action: 'verify' });
}

export async function addAppSupporter(
  displayName: string,
  sortOrder = 0,
  pin = '',
): Promise<AppSupporter> {
  const cleaned = displayName.trim();
  if (!cleaned) throw new SupportAdminError('invalid_display_name');

  const result = await callSupportAdmin<{
    supporter?: { id?: unknown; display_name?: unknown; sort_order?: unknown };
  }>(pin, {
    action: 'add',
    display_name: cleaned,
    sort_order: sortOrder,
  });

  const row = result.supporter;
  if (!row?.id) throw new SupportAdminError('add_failed');

  return {
    id: String(row.id),
    displayName: String(row.display_name ?? cleaned).trim(),
    sortOrder: Number(row.sort_order ?? sortOrder),
  };
}

export async function removeAppSupporter(id: string, pin = ''): Promise<void> {
  if (!id.trim()) throw new SupportAdminError('invalid_id');
  await callSupportAdmin(pin, { action: 'remove', id: Number(id) });
}

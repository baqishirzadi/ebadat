import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from '@/utils/supabase';

export class BroadcastAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BroadcastAdminError';
  }
}

export async function sendBroadcastNotificationAdmin(
  title: string,
  body: string,
  pin = '',
): Promise<{ sent: number; failed: number; tokenCount: number }> {
  if (!isSupabaseConfigured()) throw new BroadcastAdminError('supabase_not_configured');

  const cleanedTitle = title.trim();
  const cleanedBody = body.trim();
  const cleanedPin = pin.trim();
  if (!cleanedTitle || !cleanedBody) throw new BroadcastAdminError('title_and_body_required');
  if (!cleanedPin) throw new BroadcastAdminError('invalid_pin');

  const url = `${getSupabaseUrl()}/functions/v1/broadcast-admin`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: getSupabaseAnonKey(),
      Authorization: `Bearer ${getSupabaseAnonKey()}`,
      'x-admin-pin': cleanedPin,
    },
    body: JSON.stringify({ title: cleanedTitle, body: cleanedBody }),
  });

  const text = await response.text().catch(() => '');
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    payload = { error: text };
  }

  if (response.status === 401) throw new BroadcastAdminError('invalid_pin');
  if (!response.ok) {
    throw new BroadcastAdminError(String(payload.error || `broadcast_http_${response.status}`));
  }

  return {
    sent: Number(payload.sent ?? 0),
    failed: Number(payload.failed ?? 0),
    tokenCount: Number(payload.tokenCount ?? 0),
  };
}

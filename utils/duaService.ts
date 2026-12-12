/** Dua requests API client with an offline submission queue. */

import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import type { DuaCategory, DuaRequest, RequestStatus, UserGender } from '@/types/dua';
import { getResponder, type ResponderId } from '@/constants/responders';
import { getSupabaseRequestHeaders, getSupabaseUrl, isSupabaseConfigured } from './supabase';
import * as duaStorage from './duaStorage';

const extra = (Constants.expoConfig?.extra || (Constants as any).manifest?.extra || {}) as {
  duaRequestsUrl?: string;
};
const DUA_REQUESTS_URL =
  process.env.EXPO_PUBLIC_DUA_REQUESTS_URL ||
  extra.duaRequestsUrl ||
  (getSupabaseUrl() ? `${getSupabaseUrl()}/functions/v1/dua-requests` : '');

type DuaApiRequest = {
  id: string;
  name?: string | null;
  category?: string | null;
  gender?: string | null;
  responder?: string | null;
  responder_id?: string | null;
  responder_name?: string | null;
  message?: string | null;
  reply?: string | null;
  response?: string | null;
  replied_at?: string | null;
  answered_at?: string | null;
  status?: string | null;
  created_at?: string | null;
};

function isAvailable(): boolean {
  return Boolean(DUA_REQUESTS_URL && isSupabaseConfigured());
}

async function hasNetwork(): Promise<boolean> {
  // On Android, isInternetReachable is often a false negative (Google probe).
  // Only skip the remote attempt when the device reports no link at all.
  const netInfo = await NetInfo.fetch();
  return netInfo.isConnected !== false;
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError && /network request failed|failed to fetch|networkerror/i.test(error.message);
}

async function callDuaRequests<T>(body: Record<string, unknown>): Promise<T> {
  if (!isAvailable()) throw new Error('DUA_REQUESTS_URL_MISSING');

  const response = await fetch(DUA_REQUESTS_URL, {
    method: 'POST',
    headers: getSupabaseRequestHeaders(DUA_REQUESTS_URL),
    body: JSON.stringify(body),
  });

  const text = await response.text().catch(() => '');
  if (response.status === 429) throw new Error('DUA_RATE_LIMITED');
  if (!response.ok) {
    if (response.status === 401) throw new Error('DUA_REQUESTS_UNAUTHORIZED');
    let message = text;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      message = parsed.message || parsed.error || text;
    } catch {
      // Keep the response text when the function did not return JSON.
    }
    // Production historically returned {"error":"fields"} for name:null.
    if (String(message).trim().toLowerCase() === 'fields') {
      throw new Error('DUA_REQUESTS_INVALID_FIELDS');
    }
    throw new Error(message || `DUA_REQUESTS_HTTP_${response.status}`);
  }

  if (!text.trim()) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('DUA_REQUESTS_INVALID_RESPONSE');
  }
}

function normalizeCategory(value: unknown): DuaCategory {
  return value === 'dua' || value === 'advice' || value === 'personal' || value === 'other'
    ? value
    : 'other';
}

function normalizeGender(value: unknown): UserGender {
  return value === 'male' || value === 'female' ? value : 'unspecified';
}

function normalizeStatus(value: unknown): RequestStatus {
  if (value === 'replied' || value === 'answered') return 'answered';
  if (value === 'archived' || value === 'closed') return 'closed';
  return 'pending';
}

function rowToRequest(row: DuaApiRequest, clientToken: string): DuaRequest {
  const responderIdValue =
    (typeof row.responder === 'string' && row.responder) ||
    (typeof row.responder_id === 'string' && row.responder_id) ||
    '';
  const responder = getResponder(responderIdValue);
  const createdAt = row.created_at ? new Date(row.created_at) : new Date();
  const replyText =
    (typeof row.reply === 'string' && row.reply) ||
    (typeof row.response === 'string' && row.response) ||
    undefined;
  const answeredRaw = row.replied_at || row.answered_at || undefined;
  return {
    id: row.id,
    userId: clientToken,
    category: normalizeCategory(row.category),
    message: typeof row.message === 'string' ? row.message : '',
    gender: normalizeGender(row.gender),
    isAnonymous: !row.name,
    responderId: responder?.id,
    responderName: row.responder_name || responder?.nameDari || undefined,
    status: normalizeStatus(row.status),
    createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
    answeredAt: answeredRaw ? new Date(answeredRaw) : undefined,
    response: replyText,
  };
}

function asRequestRow(result: unknown): DuaApiRequest | null {
  if (!result || typeof result !== 'object') return null;
  const data = result as { request?: unknown; id?: unknown };
  const row = data.request && typeof data.request === 'object'
    ? data.request as DuaApiRequest
    : result as DuaApiRequest;
  return typeof row.id === 'string' ? row : null;
}

async function fetchRemoteRequests(clientToken: string): Promise<DuaRequest[]> {
  const data = await callDuaRequests<{ requests?: DuaApiRequest[] }>({
    action: 'list',
    client_token: clientToken,
  });
  if (!Array.isArray(data.requests)) throw new Error('DUA_REQUESTS_INVALID_LIST');
  return data.requests
    .filter((row) => typeof row?.id === 'string')
    .map((row) => rowToRequest(row, clientToken));
}

async function createRemoteRequest(
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'>,
  clientToken: string,
): Promise<DuaRequest> {
  const cachedBefore = await duaStorage.getCachedRequests();
  const previousIds = new Set(cachedBefore.map((item) => item.id));
  const createdAt = new Date();
  // Never send name:null — the currently deployed dua-requests rejects it with
  // {"error":"fields"} (HTTP 400). Anonymous submits must omit the field.
  const result = await callDuaRequests<unknown>({
    action: 'create',
    client_token: clientToken,
    category: request.category,
    gender: request.gender === 'unspecified' ? 'male' : request.gender,
    responder: request.responderId ?? null,
    message: request.message.trim(),
  });

  const directRow = asRequestRow(result);
  if (directRow) {
    return rowToRequest({
      ...directRow,
      category: directRow.category ?? request.category,
      gender: directRow.gender ?? request.gender,
      responder: directRow.responder ?? request.responderId ?? null,
      message: directRow.message ?? request.message.trim(),
      created_at: directRow.created_at ?? createdAt.toISOString(),
    }, clientToken);
  }

  // Some deployments return only { ok: true }; list again to resolve the new ID.
  let remoteRequests: DuaRequest[] = [];
  try {
    remoteRequests = await fetchRemoteRequests(clientToken);
  } catch (error) {
    if (!isNetworkError(error)) throw error;
  }
  const candidates = remoteRequests
    .filter((item) => !previousIds.has(item.id) && item.message === request.message.trim())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const matched = candidates[0] || remoteRequests
    .filter((item) => item.message === request.message.trim())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

  if (matched) return matched;

  // Server acknowledged create but did not return a resolvable row — keep a
  // pending offline copy so sync can retry instead of a fake accepted_* id.
  throw new Error('DUA_CREATE_UNRESOLVED');
}

async function saveOfflineRequest(
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'>,
  clientToken: string,
): Promise<DuaRequest> {
  const offlineRequest: DuaRequest = {
    ...request,
    userId: clientToken,
    id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
    status: 'pending',
    createdAt: new Date(),
  };
  await duaStorage.savePendingRequest(offlineRequest);
  await duaStorage.addToSyncQueue(offlineRequest.id);
  await duaStorage.cacheRequest(offlineRequest);
  return offlineRequest;
}

export async function submitRequest(
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'> & { responderId: ResponderId },
): Promise<DuaRequest> {
  const clientToken = await duaStorage.getOrCreateUserId();
  const normalizedRequest = {
    ...request,
    userId: clientToken,
    responderName: request.responderName || getResponder(request.responderId)?.nameDari,
    message: request.message.trim(),
  };

  if (!isAvailable() || !(await hasNetwork())) {
    return saveOfflineRequest(normalizedRequest, clientToken);
  }

  try {
    const submitted = await createRemoteRequest(normalizedRequest, clientToken);
    await duaStorage.cacheRequest(submitted);
    return submitted;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (
      isNetworkError(error) ||
      !(await hasNetwork()) ||
      message === 'DUA_CREATE_UNRESOLVED'
    ) {
      return saveOfflineRequest(normalizedRequest, clientToken);
    }
    throw error;
  }
}

export async function getUserRequests(clientToken: string): Promise<DuaRequest[]> {
  const [cached, pending] = await Promise.all([
    duaStorage.getCachedRequests(),
    duaStorage.getPendingRequests(),
  ]);
  const local = [...cached, ...pending]
    .filter((request) => request.userId === clientToken)
    .reduce<DuaRequest[]>((items, request) => {
      if (!items.some((item) => item.id === request.id)) items.push(request);
      return items;
    }, []);

  if (!isAvailable() || !(await hasNetwork())) return local;

  try {
    const remote = await fetchRemoteRequests(clientToken);
    for (const request of remote) await duaStorage.cacheRequest(request);
    const remoteIds = new Set(remote.map((request) => request.id));
    return [
      ...remote,
      ...local.filter((request) => {
        const isLocalSubmission = request.id.startsWith('offline_') || request.id.startsWith('accepted_');
        const alreadyOnServer = remote.some((item) =>
          item.message === request.message && item.category === request.category,
        );
        return isLocalSubmission && !remoteIds.has(request.id) && !alreadyOnServer;
      }),
    ];
  } catch (error) {
    if (!isNetworkError(error)) console.error('Failed to get user requests:', error);
    return local;
  }
}

export async function getRequestById(requestId: string): Promise<DuaRequest | null> {
  const cached = await duaStorage.getCachedRequestById(requestId);
  const clientToken = await duaStorage.getOrCreateUserId();
  if (!isAvailable() || !(await hasNetwork())) return cached;

  try {
    const requests = await fetchRemoteRequests(clientToken);
    const request = requests.find((item) => item.id === requestId) || null;
    if (request) await duaStorage.cacheRequest(request);
    return request || cached;
  } catch (error) {
    if (!isNetworkError(error)) console.error('Failed to get request:', error);
    return cached;
  }
}

export async function registerPushToken(
  clientToken: string,
  pushToken: string,
  platform: 'ios' | 'android',
  appLanguage?: string,
): Promise<void> {
  if (!isAvailable() || !(await hasNetwork())) throw new Error('DUA_PUSH_REGISTRATION_OFFLINE');
  await callDuaRequests({
    action: 'register_push',
    client_token: clientToken,
    push_token: pushToken,
    platform,
    app_language: appLanguage || null,
  });
}

/**
 * Writes the Expo push token into user_metadata so article/hadith/broadcast
 * admin senders can find opted-in devices.
 */
export async function syncUserPushMetadata(
  userId: string,
  deviceToken: string,
  notificationEnabled = true,
  appLanguage?: string,
): Promise<void> {
  if (!isSupabaseConfigured() || !(await hasNetwork())) {
    throw new Error('DUA_PUSH_METADATA_OFFLINE');
  }

  const baseUrl = getSupabaseUrl();
  if (!baseUrl) throw new Error('DUA_CLIENT_URL_MISSING');

  const url = `${baseUrl}/functions/v1/dua-client`;
  const response = await fetch(url, {
    method: 'POST',
    headers: getSupabaseRequestHeaders(url),
    body: JSON.stringify({
      action: 'metadata',
      user_id: userId,
      device_token: deviceToken,
      notification_enabled: notificationEnabled,
      app_language: appLanguage || null,
    }),
  });

  const text = await response.text().catch(() => '');
  if (!response.ok) {
    let message = text;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      message = parsed.message || parsed.error || text;
    } catch {
      // Keep the response text when the function did not return JSON.
    }
    throw new Error(message || `DUA_CLIENT_HTTP_${response.status}`);
  }
}

/** Sync queued offline submissions without discarding rate limited requests. */
export async function syncPendingRequests(): Promise<void> {
  if (!isAvailable() || !(await hasNetwork())) return;

  const pending = await duaStorage.getPendingRequests();
  const queue = await duaStorage.getSyncQueue();
  for (const request of pending) {
    if (!queue.includes(request.id)) continue;
    try {
      const synced = await createRemoteRequest(request, request.userId);
      await duaStorage.cacheRequest(synced);
      await duaStorage.removePendingRequest(request.id);
      await duaStorage.removeFromSyncQueue(request.id);
    } catch (error) {
      if (!isNetworkError(error)) console.error(`Failed to sync request ${request.id}:`, error);
    }
  }
}

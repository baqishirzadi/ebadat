/** Dua requests API client with an offline submission queue. */

import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import type { DuaCategory, DuaRequest, DuaThreadTurn, RequestStatus, UserGender } from '@/types/dua';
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

const REQUEST_TIMEOUT_MS = 20_000;
const ALLOWED_RESPONDERS = new Set([
  'qari_syed_safiullah_shirzadi',
  'syed_abdul_baqi_shirzadi',
]);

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
  client_request_id?: string | null;
  parent_request_id?: string | null;
  thread?: unknown;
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

async function createClientRequestId(): Promise<string> {
  try {
    return Crypto.randomUUID();
  } catch {
    const bytes = await Crypto.getRandomBytesAsync(16);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
}

function parseThread(value: unknown): DuaThreadTurn[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const turns: DuaThreadTurn[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { role?: unknown; text?: unknown; at?: unknown };
    if ((row.role !== 'user' && row.role !== 'assistant') || typeof row.text !== 'string') continue;
    turns.push({
      role: row.role,
      text: row.text,
      at: typeof row.at === 'string' ? row.at : new Date().toISOString(),
    });
  }
  return turns.length ? turns : undefined;
}

async function callDuaRequests<T>(
  body: Record<string, unknown>,
  options?: { timeoutMs?: number },
): Promise<T> {
  if (!isAvailable()) throw new Error('DUA_REQUESTS_URL_MISSING');

  const timeoutMs = options?.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {
      // ignore
    }
  }, timeoutMs);

  try {
    const response = await fetch(DUA_REQUESTS_URL, {
      method: 'POST',
      headers: getSupabaseRequestHeaders(DUA_REQUESTS_URL),
      body: JSON.stringify(body),
      signal: controller?.signal,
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
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'AbortError' || /aborted/i.test(error.message))
    ) {
      throw new Error('DUA_REQUESTS_TIMEOUT');
    }
    throw error;
  } finally {
    clearTimeout(timer);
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
    clientRequestId: typeof row.client_request_id === 'string' ? row.client_request_id : undefined,
    parentRequestId: typeof row.parent_request_id === 'string' ? row.parent_request_id : undefined,
    thread: parseThread(row.thread),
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
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'> & { clientRequestId: string },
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
    client_request_id: request.clientRequestId,
    category: request.category,
    gender: request.gender === 'unspecified' ? 'male' : request.gender,
    responder: request.responderId ?? null,
    message: request.message.trim(),
    parent_request_id: request.parentRequestId ?? null,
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
      client_request_id: directRow.client_request_id ?? request.clientRequestId,
      parent_request_id: directRow.parent_request_id ?? request.parentRequestId ?? null,
    }, clientToken);
  }

  // Some deployments return only { ok: true }; list again to resolve the new ID.
  let remoteRequests: DuaRequest[] = [];
  try {
    remoteRequests = await fetchRemoteRequests(clientToken);
  } catch (error) {
    if (!isNetworkError(error)) throw error;
  }
  const byClientId = remoteRequests.find(
    (item) => item.clientRequestId && item.clientRequestId === request.clientRequestId,
  );
  if (byClientId) return byClientId;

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
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'> & { clientRequestId: string },
  clientToken: string,
): Promise<DuaRequest> {
  const offlineRequest: DuaRequest = {
    ...request,
    userId: clientToken,
    id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
    status: 'pending',
    createdAt: new Date(),
    clientRequestId: request.clientRequestId,
  };
  await duaStorage.savePendingRequest(offlineRequest);
  await duaStorage.addToSyncQueue(offlineRequest.id);
  await duaStorage.cacheRequest(offlineRequest);
  return offlineRequest;
}

function assertValidCreatePayload(
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'> & { responderId: ResponderId },
): void {
  const message = request.message.trim();
  if (message.length < 10 || message.length > 2000) {
    throw new Error('DUA_REQUESTS_INVALID_FIELDS');
  }
  if (!ALLOWED_RESPONDERS.has(request.responderId)) {
    throw new Error('DUA_REQUESTS_INVALID_FIELDS');
  }
}

export async function submitRequest(
  request: Omit<DuaRequest, 'id' | 'createdAt' | 'status'> & { responderId: ResponderId },
): Promise<DuaRequest> {
  assertValidCreatePayload(request);
  const clientToken = await duaStorage.getOrCreateUserId();
  const clientRequestId = request.clientRequestId || (await createClientRequestId());
  const normalizedRequest = {
    ...request,
    userId: clientToken,
    responderName: request.responderName || getResponder(request.responderId)?.nameDari,
    message: request.message.trim(),
    clientRequestId,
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
      message === 'DUA_REQUESTS_TIMEOUT' ||
      !(await hasNetwork()) ||
      message === 'DUA_CREATE_UNRESOLVED'
    ) {
      return saveOfflineRequest(normalizedRequest, clientToken);
    }
    throw error;
  }
}

/** Retry a single queued offline request (same client_request_id). */
export async function retryQueuedRequest(localId: string): Promise<DuaRequest | null> {
  const pending = await duaStorage.getPendingRequests();
  const request = pending.find((item) => item.id === localId);
  if (!request) return null;
  if (!request.responderId || !ALLOWED_RESPONDERS.has(request.responderId)) {
    throw new Error('DUA_REQUESTS_INVALID_FIELDS');
  }

  const clientRequestId = request.clientRequestId || (await createClientRequestId());
  if (!request.clientRequestId) {
    const updated = { ...request, clientRequestId };
    await duaStorage.savePendingRequest(updated);
  }

  if (!isAvailable() || !(await hasNetwork())) {
    throw new Error('DUA_RETRY_OFFLINE');
  }

  const synced = await createRemoteRequest(
    {
      userId: request.userId,
      category: request.category,
      message: request.message,
      gender: request.gender,
      isAnonymous: request.isAnonymous,
      responderId: request.responderId,
      responderName: request.responderName,
      clientRequestId,
      parentRequestId: request.parentRequestId,
    },
    request.userId,
  );
  await duaStorage.cacheRequest(synced);
  await duaStorage.removePendingRequest(request.id);
  await duaStorage.removeFromSyncQueue(request.id);
  return synced;
}

/** Follow-up question on an answered request (same thread / new pending row). */
export async function submitFollowUp(
  parentRequestId: string,
  message: string,
): Promise<DuaRequest> {
  const trimmed = message.trim();
  if (trimmed.length < 10 || trimmed.length > 2000) {
    throw new Error('DUA_REQUESTS_INVALID_FIELDS');
  }

  const clientToken = await duaStorage.getOrCreateUserId();
  const parent =
    (await duaStorage.getCachedRequestById(parentRequestId)) ||
    (await getRequestById(parentRequestId));
  if (!parent) throw new Error('DUA_PARENT_NOT_FOUND');
  if (parent.status !== 'answered') throw new Error('DUA_FOLLOWUP_NOT_ALLOWED');
  if (!parent.responderId) throw new Error('DUA_REQUESTS_INVALID_FIELDS');

  if (!isAvailable() || !(await hasNetwork())) {
    throw new Error('DUA_FOLLOWUP_OFFLINE');
  }

  const clientRequestId = await createClientRequestId();
  const result = await callDuaRequests<unknown>({
    action: 'follow_up',
    client_token: clientToken,
    client_request_id: clientRequestId,
    parent_request_id: parentRequestId,
    message: trimmed,
  });

  const row = asRequestRow(result);
  if (!row) throw new Error('DUA_CREATE_UNRESOLVED');
  const followUp = rowToRequest(row, clientToken);
  await duaStorage.cacheRequest(followUp);
  return followUp;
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
          (request.clientRequestId && item.clientRequestId === request.clientRequestId) ||
          (item.message === request.message && item.category === request.category),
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
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);
  try {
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
      signal: controller?.signal,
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
  } finally {
    clearTimeout(timer);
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
      const clientRequestId = request.clientRequestId || (await createClientRequestId());
      if (!request.responderId) continue;
      const synced = await createRemoteRequest(
        {
          userId: request.userId,
          category: request.category,
          message: request.message,
          gender: request.gender,
          isAnonymous: request.isAnonymous,
          responderId: request.responderId,
          responderName: request.responderName,
          clientRequestId,
          parentRequestId: request.parentRequestId,
        },
        request.userId,
      );
      await duaStorage.cacheRequest(synced);
      await duaStorage.removePendingRequest(request.id);
      await duaStorage.removeFromSyncQueue(request.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message === 'DUA_RATE_LIMITED') continue;
      if (!isNetworkError(error) && message !== 'DUA_REQUESTS_TIMEOUT') {
        console.error(`Failed to sync request ${request.id}:`, error);
      }
    }
  }
}

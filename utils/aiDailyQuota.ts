/**
 * Per-device daily question caps for Mufti and Dream Interpreter.
 * Local midnight resets the counter. Clearing app data resets usage.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type AiQuotaFeature = 'mufti' | 'dream';

export const AI_DAILY_LIMITS: Record<AiQuotaFeature, number> = {
  mufti: 8,
  dream: 5,
};

const STORAGE_KEYS: Record<AiQuotaFeature, string> = {
  mufti: '@ebadat/ai_quota_mufti_v1',
  dream: '@ebadat/ai_quota_dream_v1',
};

export interface AiQuotaSnapshot {
  feature: AiQuotaFeature;
  dateKey: string;
  used: number;
  limit: number;
  remaining: number;
}

interface StoredQuota {
  dateKey: string;
  used: number;
}

type QuotaListener = (snapshot: AiQuotaSnapshot) => void;

const listeners = new Map<AiQuotaFeature, Set<QuotaListener>>();
const memoryCache = new Map<AiQuotaFeature, AiQuotaSnapshot>();

/** Local calendar day as YYYY-MM-DD. Exported for verify scripts. */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Pure resolver used by consume/refund and unit checks. */
export function resolveQuotaState(
  stored: Partial<StoredQuota> | null | undefined,
  limit: number,
  todayKey: string,
): { dateKey: string; used: number; remaining: number } {
  const sameDay =
    stored &&
    typeof stored.dateKey === 'string' &&
    stored.dateKey === todayKey &&
    typeof stored.used === 'number' &&
    Number.isFinite(stored.used);

  const used = sameDay ? Math.max(0, Math.min(limit, Math.floor(stored!.used as number))) : 0;
  return {
    dateKey: todayKey,
    used,
    remaining: Math.max(0, limit - used),
  };
}

function snapshotFor(feature: AiQuotaFeature, dateKey: string, used: number): AiQuotaSnapshot {
  const limit = AI_DAILY_LIMITS[feature];
  const clamped = Math.max(0, Math.min(limit, used));
  return {
    feature,
    dateKey,
    used: clamped,
    limit,
    remaining: Math.max(0, limit - clamped),
  };
}

function emit(feature: AiQuotaFeature, snapshot: AiQuotaSnapshot): void {
  memoryCache.set(feature, snapshot);
  const set = listeners.get(feature);
  if (!set) return;
  set.forEach((listener) => listener(snapshot));
}

export function subscribeAiDailyQuota(feature: AiQuotaFeature, listener: QuotaListener): () => void {
  let set = listeners.get(feature);
  if (!set) {
    set = new Set();
    listeners.set(feature, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
  };
}

export function getCachedAiDailyQuota(feature: AiQuotaFeature): AiQuotaSnapshot {
  const cached = memoryCache.get(feature);
  if (cached && cached.dateKey === localDateKey()) return cached;
  return snapshotFor(feature, localDateKey(), 0);
}

async function readStored(feature: AiQuotaFeature): Promise<StoredQuota | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS[feature]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredQuota>;
    if (typeof parsed?.dateKey !== 'string' || typeof parsed?.used !== 'number') return null;
    return { dateKey: parsed.dateKey, used: parsed.used };
  } catch {
    return null;
  }
}

async function writeStored(feature: AiQuotaFeature, state: StoredQuota): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS[feature], JSON.stringify(state));
}

export async function getAiDailyQuota(feature: AiQuotaFeature): Promise<AiQuotaSnapshot> {
  const today = localDateKey();
  const resolved = resolveQuotaState(await readStored(feature), AI_DAILY_LIMITS[feature], today);
  const snapshot = snapshotFor(feature, resolved.dateKey, resolved.used);
  memoryCache.set(feature, snapshot);
  return snapshot;
}

/**
 * Atomically spends one question if remaining > 0.
 * Returns ok:false when the daily cap is already used.
 */
export async function tryConsumeAiDailyQuota(feature: AiQuotaFeature): Promise<{
  ok: boolean;
  snapshot: AiQuotaSnapshot;
}> {
  const today = localDateKey();
  const resolved = resolveQuotaState(await readStored(feature), AI_DAILY_LIMITS[feature], today);
  if (resolved.remaining <= 0) {
    const snapshot = snapshotFor(feature, resolved.dateKey, resolved.used);
    emit(feature, snapshot);
    return { ok: false, snapshot };
  }

  const nextUsed = resolved.used + 1;
  await writeStored(feature, { dateKey: today, used: nextUsed });
  const snapshot = snapshotFor(feature, today, nextUsed);
  emit(feature, snapshot);
  return { ok: true, snapshot };
}

/** Returns one spent question (e.g. connection died before any reply chunk). */
export async function refundAiDailyQuota(feature: AiQuotaFeature): Promise<AiQuotaSnapshot> {
  const today = localDateKey();
  const resolved = resolveQuotaState(await readStored(feature), AI_DAILY_LIMITS[feature], today);
  const nextUsed = Math.max(0, resolved.used - 1);
  await writeStored(feature, { dateKey: today, used: nextUsed });
  const snapshot = snapshotFor(feature, today, nextUsed);
  emit(feature, snapshot);
  return snapshot;
}

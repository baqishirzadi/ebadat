import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_DHIKR_SESSION_ID,
  DEFAULT_FREE_PHRASE_ID,
  DEFAULT_FREE_TARGET,
  isDhikrSessionId,
  isFreePhraseId,
  isFreeTarget,
  stepsForSession,
  type DhikrSessionId,
  type FreeTarget,
} from '@/data/dhikrSessions';

const STORAGE_KEY = '@ebadat/dhikr_prefs_v3';
const LEGACY_KEYS = ['@ebadat/tasbih_prefs_v2', '@ebadat/tasbih_prefs_v1'] as const;

export interface DhikrPrefs {
  sessionId: DhikrSessionId;
  stepIndex: number;
  count: number;
  sessionTotal: number;
  freePhraseId: string;
  freeTarget: FreeTarget;
  completed: boolean;
}

const DEFAULT_PREFS: DhikrPrefs = {
  sessionId: DEFAULT_DHIKR_SESSION_ID,
  stepIndex: 0,
  count: 0,
  sessionTotal: 0,
  freePhraseId: DEFAULT_FREE_PHRASE_ID,
  freeTarget: DEFAULT_FREE_TARGET,
  completed: false,
};

function clampInt(value: unknown, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, Math.floor(value));
}

function sanitize(raw: unknown): DhikrPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  const record = raw as Record<string, unknown>;

  const sessionId = isDhikrSessionId(record.sessionId)
    ? record.sessionId
    : DEFAULT_DHIKR_SESSION_ID;
  const freePhraseId = isFreePhraseId(record.freePhraseId)
    ? record.freePhraseId
    : DEFAULT_FREE_PHRASE_ID;
  const freeTarget = isFreeTarget(record.freeTarget)
    ? record.freeTarget
    : DEFAULT_FREE_TARGET;

  const steps = stepsForSession(sessionId, freePhraseId, freeTarget);
  const stepIndex = Math.min(
    Math.max(0, steps.length - 1),
    clampInt(record.stepIndex, steps.length),
  );
  const target = steps[stepIndex]?.target ?? 1;
  const count = Math.min(clampInt(record.count, target), target);
  const completed = record.completed === true && count >= target;
  const sessionTotal = clampInt(record.sessionTotal, 100_000);

  return {
    sessionId,
    stepIndex: completed ? Math.max(0, steps.length - 1) : stepIndex,
    count: completed ? target : count,
    sessionTotal,
    freePhraseId,
    freeTarget,
    completed,
  };
}

export async function loadTasbihPrefs(): Promise<DhikrPrefs> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return sanitize(JSON.parse(raw));
    return { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveTasbihPrefs(prefs: DhikrPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sanitize(prefs)));
  } catch {
    // Non-fatal — counting still works for the session.
  }
}

/** Drop unused bead-era keys once, best-effort. */
export async function clearLegacyTasbihPrefs(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([...LEGACY_KEYS]);
  } catch {
    // ignore
  }
}

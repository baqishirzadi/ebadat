import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_TASBIH_LENGTH,
  DEFAULT_TASBIH_SET_ID,
  isTasbihLength,
  isTasbihSetId,
  isTasbihStoneId,
  type TasbihLength,
  type TasbihSetId,
} from '@/data/tasbih';

const STORAGE_KEY = '@ebadat/tasbih_prefs_v2';
const LEGACY_KEY = '@ebadat/tasbih_prefs_v1';

export interface TasbihPrefs {
  setId: TasbihSetId;
  length: TasbihLength;
  count: number;
}

const DEFAULT_PREFS: TasbihPrefs = {
  setId: DEFAULT_TASBIH_SET_ID,
  length: DEFAULT_TASBIH_LENGTH,
  count: 0,
};

function sanitize(raw: unknown): TasbihPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  const record = raw as Record<string, unknown>;

  let setId: TasbihSetId = DEFAULT_TASBIH_SET_ID;
  if (isTasbihSetId(record.setId)) {
    setId = record.setId;
  } else if (isTasbihStoneId(record.stoneId)) {
    setId = record.stoneId;
  }

  const length = isTasbihLength(record.length) ? record.length : DEFAULT_TASBIH_LENGTH;
  const count =
    typeof record.count === 'number' && Number.isFinite(record.count) && record.count >= 0
      ? Math.floor(record.count)
      : 0;
  return { setId, length, count: count % (length * 1000 + 1) };
}

export async function loadTasbihPrefs(): Promise<TasbihPrefs> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return sanitize(JSON.parse(raw));

    const legacy = await AsyncStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = sanitize(JSON.parse(legacy));
      await saveTasbihPrefs(migrated);
      return migrated;
    }
    return { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveTasbihPrefs(prefs: TasbihPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sanitize(prefs)));
  } catch {
    // Non-fatal — counting still works for the session.
  }
}

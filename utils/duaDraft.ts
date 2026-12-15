/**
 * Local draft for the new dua request form.
 * Survives accidental back navigation and process death.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DuaCategory, UserGender } from '@/types/dua';
import type { ResponderId } from '@/constants/responders';

const DRAFT_KEY = '@ebadat/dua_new_draft_v1';

export type DuaFormDraft = {
  message: string;
  category: DuaCategory | null;
  gender: UserGender | null;
  responderId: ResponderId | null;
  updatedAtMs: number;
};

export function isDraftEmpty(draft: Partial<DuaFormDraft> | null | undefined): boolean {
  if (!draft) return true;
  const message = typeof draft.message === 'string' ? draft.message.trim() : '';
  return !message && !draft.category && !draft.gender;
}

export async function loadDuaDraft(): Promise<DuaFormDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DuaFormDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      message: typeof parsed.message === 'string' ? parsed.message : '',
      category:
        parsed.category === 'dua' ||
        parsed.category === 'advice' ||
        parsed.category === 'personal' ||
        parsed.category === 'other'
          ? parsed.category
          : null,
      gender:
        parsed.gender === 'male' || parsed.gender === 'female' || parsed.gender === 'unspecified'
          ? parsed.gender
          : null,
      responderId:
        parsed.responderId === 'qari_syed_safiullah_shirzadi' ||
        parsed.responderId === 'syed_abdul_baqi_shirzadi'
          ? parsed.responderId
          : null,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function saveDuaDraft(draft: Omit<DuaFormDraft, 'updatedAtMs'>): Promise<void> {
  try {
    if (isDraftEmpty(draft)) {
      await clearDuaDraft();
      return;
    }
    const payload: DuaFormDraft = {
      ...draft,
      updatedAtMs: Date.now(),
    };
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn('[DuaDraft] save failed:', error);
  }
}

export async function clearDuaDraft(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DRAFT_KEY);
  } catch (error) {
    console.warn('[DuaDraft] clear failed:', error);
  }
}

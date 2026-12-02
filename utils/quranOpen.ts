/**
 * Shared resume navigation for Quran home doors, tab chips, and continue cards.
 * Always opens the reader at the last (or default) ayah in the chosen mode —
 * never dumps the user on the surah list.
 */

import type { Router } from 'expo-router';

import type { QuranReadingMode, ReadingPosition } from '@/types/quran';
import { findHifzPageForAyah, getHifzSurahStartPage } from '@/utils/hifz16';

type PositionLike = Pick<ReadingPosition, 'surahNumber' | 'ayahNumber'> | {
  surahNumber?: number;
  ayahNumber?: number;
};

export type QuranLastReadParams = { surah: string } & Record<string, string>;

/** Normalize a saved/default reading place (Al-Fatiha 1:1 when missing). */
export function resolveResumeAyah(position?: PositionLike | null): { surah: number; ayah: number } {
  const surah = Number(position?.surahNumber);
  const ayah = Number(position?.ayahNumber);
  return {
    surah: Number.isFinite(surah) && surah > 0 ? surah : 1,
    ayah: Number.isFinite(ayah) && ayah > 0 ? ayah : 1,
  };
}

/** Route params that land the reader on the shared last-read ayah in `mode`. */
export function buildLastReadParams(
  mode: QuranReadingMode,
  position?: PositionLike | null,
): QuranLastReadParams {
  const { surah, ayah } = resolveResumeAyah(position);
  const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const params: QuranLastReadParams = {
    surah: String(surah),
    ayah: String(ayah),
    jump: 'continue',
    jumpToken,
    mode,
  };

  if (mode === 'hifz15') {
    const page = findHifzPageForAyah(surah, ayah) ?? getHifzSurahStartPage(surah);
    params.hifzPage = String(page);
  }

  return params;
}

type OpenQuranInModeArgs = {
  router: Pick<Router, 'push'>;
  setQuranReadingMode: (mode: QuranReadingMode) => void;
  mode: QuranReadingMode;
  position?: PositionLike | null;
};

/** Set the reading mode preference and push the reader at the resume ayah. */
export function openQuranInMode({
  router,
  setQuranReadingMode,
  mode,
  position,
}: OpenQuranInModeArgs): void {
  setQuranReadingMode(mode);
  const params = buildLastReadParams(mode, position);
  router.push({
    pathname: '/quran/[surah]',
    params,
  });
}

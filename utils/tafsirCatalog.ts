/**
 * Multi-source tafsir catalog: fully bundled JSON (no remote download).
 */

import catalog from '@/data/tafsir/catalog.json';
import type { TafsirMeta, TafsirPassage, TafsirSurahData } from '@/types/quran';
import { bundledTafsirLoaders } from '@/utils/tafsirBundledLoaders.generated';

export type TafsirSourceId = 'anwar' | 'mokhtasar-pashto';

export type TafsirSourceInfo = {
  id: TafsirSourceId;
  title: string;
  author: string;
  language: 'dari' | 'pashto';
  attribution: string;
  bundledSurahs: number[];
};

type CatalogFile = {
  version: number;
  defaultSourceId: TafsirSourceId;
  sources: TafsirSourceInfo[];
};

const CATALOG = catalog as CatalogFile;

const memoryCache = new Map<string, TafsirSurahData>();

function cacheKey(sourceId: TafsirSourceId, surahNumber: number): string {
  return `${sourceId}:${surahNumber}`;
}

export function getTafsirCatalog(): CatalogFile {
  return CATALOG;
}

export function getTafsirSources(): TafsirSourceInfo[] {
  return CATALOG.sources;
}

export function getTafsirSource(sourceId: TafsirSourceId): TafsirSourceInfo | undefined {
  return CATALOG.sources.find((source) => source.id === sourceId);
}

export function getDefaultTafsirSourceId(): TafsirSourceId {
  return CATALOG.defaultSourceId;
}

/** Language-aware default: Pashto UI → Mokhtasar, everything else → Anwar (Dari). */
export function defaultTafsirSourceForLanguage(language: string | undefined): TafsirSourceId {
  return language === 'pashto' ? 'mokhtasar-pashto' : 'anwar';
}

export function isTafsirSourceId(value: unknown): value is TafsirSourceId {
  return typeof value === 'string' && CATALOG.sources.some((source) => source.id === value);
}

export function isBundledTafsirSurah(sourceId: TafsirSourceId, surahNumber: number): boolean {
  return Boolean(bundledTafsirLoaders[sourceId]?.[surahNumber]);
}

export async function isTafsirSurahAvailableLocally(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<boolean> {
  return isBundledTafsirSurah(sourceId, surahNumber);
}

export async function getTafsirSurah(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<TafsirSurahData | null> {
  return getTafsirSurahSync(sourceId, surahNumber);
}

export function getTafsirSurahSync(
  sourceId: TafsirSourceId,
  surahNumber: number,
): TafsirSurahData | null {
  const key = cacheKey(sourceId, surahNumber);
  const cached = memoryCache.get(key);
  if (cached) return cached;
  const bundled = bundledTafsirLoaders[sourceId]?.[surahNumber];
  if (!bundled) return null;
  const data = bundled();
  const source = getTafsirSource(sourceId);
  const withAuthor = source?.author ? { ...data, author: source.author } : data;
  memoryCache.set(key, withAuthor);
  return withAuthor;
}

export function findTafsirPassageForAyah(
  data: TafsirSurahData | null | undefined,
  ayahNumber: number,
): TafsirPassage | null {
  if (!data || !Number.isFinite(ayahNumber) || ayahNumber < 1) return null;
  return (
    data.passages.find(
      (passage) => ayahNumber >= passage.ayahStart && ayahNumber <= passage.ayahEnd,
    ) ?? null
  );
}

export function findTafsirPassageIndexForAyah(
  data: TafsirSurahData | null | undefined,
  ayahNumber: number,
): number {
  const ayah = typeof ayahNumber === 'number' ? ayahNumber : Number(ayahNumber);
  if (!data || !Number.isFinite(ayah) || ayah < 1) return 0;
  const index = data.passages.findIndex(
    (passage) => ayah >= passage.ayahStart && ayah <= passage.ayahEnd,
  );
  return index >= 0 ? index : 0;
}

export function toTafsirMeta(source: TafsirSourceInfo, availableSurahs: number[]): TafsirMeta {
  return {
    id: source.id,
    title: source.title,
    author: source.author,
    language: source.language,
    attribution: source.attribution,
    availableSurahs,
  };
}

/** @deprecated Prefer getTafsirSurah / catalog helpers. */
export function getAnwarTafsirMeta(): TafsirMeta {
  const source = getTafsirSource('anwar');
  return toTafsirMeta(source!, source!.bundledSurahs);
}

/** @deprecated Prefer getTafsirSurah. */
export function getAnwarTafsirSurah(surahNumber: number): TafsirSurahData | null {
  return getTafsirSurahSync('anwar', surahNumber);
}

/** @deprecated Prefer isTafsirSurahAvailableLocally. */
export function isAnwarTafsirAvailable(surahNumber: number): boolean {
  return isBundledTafsirSurah('anwar', surahNumber);
}

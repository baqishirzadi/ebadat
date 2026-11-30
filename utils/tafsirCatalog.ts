/**
 * Multi-source tafsir catalog: bundled JSON first, then on-device downloads.
 */

import * as FileSystem from 'expo-file-system/legacy';

import catalog from '@/data/tafsir/catalog.json';
import type { TafsirMeta, TafsirPassage, TafsirSurahData } from '@/types/quran';
import { getSupabaseUrl } from '@/utils/supabase';

export type TafsirSourceId = 'anwar' | 'maarif-pashto';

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

const bundledLoaders: Record<TafsirSourceId, Record<number, () => TafsirSurahData>> = {
  anwar: {
    1: () => require('@/data/tafsir/anwar/001.json') as TafsirSurahData,
    2: () => require('@/data/tafsir/anwar/002.json') as TafsirSurahData,
  },
  'maarif-pashto': {},
};

const memoryCache = new Map<string, TafsirSurahData>();

function cacheKey(sourceId: TafsirSourceId, surahNumber: number): string {
  return `${sourceId}:${surahNumber}`;
}

export function getTafsirPacksBaseUrl(): string {
  const cloud = getSupabaseUrl().replace(/\/+$/, '');
  if (!cloud) throw new Error('tafsir_cloud_url_missing');
  return `${cloud}/functions/v1/tafsir-packs`;
}

export function getTafsirManifestUrl(): string {
  return `${getTafsirPacksBaseUrl()}/manifest.json`;
}

export function getTafsirSurahRemoteUrl(sourceId: TafsirSourceId, surahNumber: number): string {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    throw new Error('tafsir_invalid_surah');
  }
  return `${getTafsirPacksBaseUrl()}/${sourceId}/${String(surahNumber).padStart(3, '0')}.json`;
}

export function getTafsirCatalog(): CatalogFile & { manifestUrl: string; baseUrl: string } {
  return {
    ...CATALOG,
    manifestUrl: getTafsirManifestUrl(),
    baseUrl: getTafsirPacksBaseUrl(),
  };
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

/** Language-aware default: Pashto UI → Maarif, everything else → Anwar (Dari). */
export function defaultTafsirSourceForLanguage(language: string | undefined): TafsirSourceId {
  return language === 'pashto' ? 'maarif-pashto' : 'anwar';
}

export function isTafsirSourceId(value: unknown): value is TafsirSourceId {
  return typeof value === 'string' && CATALOG.sources.some((source) => source.id === value);
}

export function getTafsirDocumentDirectory(): string {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('tafsir_storage_unavailable');
  return `${root}tafsir/`;
}

export function getDownloadedTafsirPath(sourceId: TafsirSourceId, surahNumber: number): string {
  return `${getTafsirDocumentDirectory()}${sourceId}/${String(surahNumber).padStart(3, '0')}.json`;
}

export function isBundledTafsirSurah(sourceId: TafsirSourceId, surahNumber: number): boolean {
  return Boolean(bundledLoaders[sourceId]?.[surahNumber]);
}

export async function isDownloadedTafsirSurah(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(getDownloadedTafsirPath(sourceId, surahNumber));
    return Boolean(info.exists);
  } catch {
    return false;
  }
}

export async function isTafsirSurahAvailableLocally(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<boolean> {
  if (isBundledTafsirSurah(sourceId, surahNumber)) return true;
  return isDownloadedTafsirSurah(sourceId, surahNumber);
}

async function readDownloadedSurah(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<TafsirSurahData | null> {
  try {
    const path = getDownloadedTafsirPath(sourceId, surahNumber);
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(path);
    return JSON.parse(raw) as TafsirSurahData;
  } catch {
    return null;
  }
}

export async function getTafsirSurah(
  sourceId: TafsirSourceId,
  surahNumber: number,
): Promise<TafsirSurahData | null> {
  const key = cacheKey(sourceId, surahNumber);
  const cached = memoryCache.get(key);
  if (cached) return cached;

  const bundled = bundledLoaders[sourceId]?.[surahNumber];
  if (bundled) {
    const data = bundled();
    // Display author from catalog (full name), not stale JSON author field.
    const source = getTafsirSource(sourceId);
    const withAuthor = source?.author ? { ...data, author: source.author } : data;
    memoryCache.set(key, withAuthor);
    return withAuthor;
  }

  const downloaded = await readDownloadedSurah(sourceId, surahNumber);
  if (downloaded) {
    const source = getTafsirSource(sourceId);
    const withAuthor = source?.author ? { ...downloaded, author: source.author } : downloaded;
    memoryCache.set(key, withAuthor);
    return withAuthor;
  }
  return null;
}

export function getTafsirSurahSync(
  sourceId: TafsirSourceId,
  surahNumber: number,
): TafsirSurahData | null {
  const key = cacheKey(sourceId, surahNumber);
  const cached = memoryCache.get(key);
  if (cached) return cached;
  const bundled = bundledLoaders[sourceId]?.[surahNumber];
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
  if (!data || !Number.isFinite(ayahNumber) || ayahNumber < 1) return 0;
  const index = data.passages.findIndex(
    (passage) => ayahNumber >= passage.ayahStart && ayahNumber <= passage.ayahEnd,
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

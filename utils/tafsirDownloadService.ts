/**
 * Download optional tafsir surah JSON packs via the active Cloud tafsir-packs function.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import localManifest from '@/data/tafsir/manifest.json';
import {
  getDownloadedTafsirPath,
  getTafsirDocumentDirectory,
  getTafsirManifestUrl,
  getTafsirSurahRemoteUrl,
  isBundledTafsirSurah,
  isTafsirSurahAvailableLocally,
  type TafsirSourceId,
} from '@/utils/tafsirCatalog';
import { getSupabaseRequestHeaders } from '@/utils/supabase';

export type TafsirRemoteManifest = {
  version: number;
  updatedAt?: string;
  sources: Record<string, { surahs: number[] }>;
};

export type TafsirDownloadProgress = {
  sourceId: TafsirSourceId;
  surahNumber: number;
  completed: number;
  total: number;
};

const MANIFEST_CACHE_KEY = '@ebadat/tafsir_remote_manifest_v2';
const DOWNLOAD_ATTEMPTS = 3;

let cachedManifest: TafsirRemoteManifest | null = null;

function fallbackManifest(): TafsirRemoteManifest {
  return localManifest as TafsirRemoteManifest;
}

/** Cloud may still list removed Kabuli keys; only expose sources the app knows. */
function sanitizeManifest(raw: TafsirRemoteManifest): TafsirRemoteManifest {
  const sources: TafsirRemoteManifest['sources'] = {};
  for (const [id, entry] of Object.entries(raw.sources || {})) {
    if (id === 'anwar' || id === 'maarif-pashto') {
      sources[id] = {
        surahs: Array.isArray(entry?.surahs) ? entry.surahs.filter((n) => Number.isInteger(n)) : [],
      };
    }
  }
  if (!sources.anwar) {
    sources.anwar = fallbackManifest().sources.anwar;
  }
  if (!sources['maarif-pashto']) {
    sources['maarif-pashto'] = { surahs: [] };
  }
  return {
    version: raw.version ?? 2,
    updatedAt: raw.updatedAt,
    sources,
  };
}

export async function getTafsirRemoteManifest(forceRefresh = false): Promise<TafsirRemoteManifest> {
  if (!forceRefresh && cachedManifest) return cachedManifest;

  try {
    const cached = await AsyncStorage.getItem(MANIFEST_CACHE_KEY);
    if (!forceRefresh && cached) {
      cachedManifest = sanitizeManifest(JSON.parse(cached) as TafsirRemoteManifest);
      return cachedManifest;
    }
  } catch {
    // ignore cache read errors
  }

  const manifestUrl = getTafsirManifestUrl();
  try {
    const response = await fetch(manifestUrl, {
      method: 'GET',
      headers: getSupabaseRequestHeaders(manifestUrl, false),
    });
    if (response.ok) {
      const remote = sanitizeManifest((await response.json()) as TafsirRemoteManifest);
      cachedManifest = remote;
      await AsyncStorage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(remote));
      return remote;
    }
  } catch {
    // fall through to bundled manifest
  }

  cachedManifest = sanitizeManifest(fallbackManifest());
  return cachedManifest;
}

export function listPublishedTafsirSurahs(
  manifest: TafsirRemoteManifest,
  sourceId: TafsirSourceId,
): number[] {
  const list = manifest.sources?.[sourceId]?.surahs;
  return Array.isArray(list) ? [...list].sort((a, b) => a - b) : [];
}

export function isTafsirSurahPublished(
  manifest: TafsirRemoteManifest,
  sourceId: TafsirSourceId,
  surahNumber: number,
): boolean {
  return listPublishedTafsirSurahs(manifest, sourceId).includes(surahNumber);
}

async function ensureDir(path: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(path, { intermediates: true });
  }
}

export async function downloadTafsirSurah(
  sourceId: TafsirSourceId,
  surahNumber: number,
  onProgress?: (progress: TafsirDownloadProgress) => void,
): Promise<string> {
  if (isBundledTafsirSurah(sourceId, surahNumber)) {
    return 'bundled';
  }

  await ensureDir(getTafsirDocumentDirectory());
  await ensureDir(`${getTafsirDocumentDirectory()}${sourceId}/`);

  const target = getDownloadedTafsirPath(sourceId, surahNumber);
  const temporary = `${target}.download`;
  const url = getTafsirSurahRemoteUrl(sourceId, surahNumber);
  const headers = getSupabaseRequestHeaders(url, false);

  onProgress?.({ sourceId, surahNumber, completed: 0, total: 1 });

  let lastError: unknown;
  for (let attempt = 0; attempt < DOWNLOAD_ATTEMPTS; attempt += 1) {
    try {
      await FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => undefined);
      const result = await FileSystem.downloadAsync(url, temporary, { headers });
      if (result.status < 200 || result.status >= 300) {
        throw new Error(`tafsir_download_http_${result.status}`);
      }
      const raw = await FileSystem.readAsStringAsync(temporary);
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.surah !== surahNumber || !Array.isArray(parsed.passages) || parsed.passages.length === 0) {
        throw new Error('tafsir_download_invalid_json');
      }
      await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined);
      await FileSystem.moveAsync({ from: temporary, to: target });
      onProgress?.({ sourceId, surahNumber, completed: 1, total: 1 });
      return target;
    } catch (error) {
      lastError = error;
      await FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => undefined);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('tafsir_download_failed');
}

export async function downloadMissingPublishedTafsirSurahs(
  sourceId: TafsirSourceId,
  options?: {
    onProgress?: (progress: TafsirDownloadProgress & { index: number; queue: number }) => void;
    isLocal?: (surahNumber: number) => Promise<boolean>;
  },
): Promise<{ downloaded: number[]; skipped: number[]; failed: number[] }> {
  const manifest = await getTafsirRemoteManifest(true);
  const published = listPublishedTafsirSurahs(manifest, sourceId);
  const downloaded: number[] = [];
  const skipped: number[] = [];
  const failed: number[] = [];
  const checkLocal = options?.isLocal ?? ((value: number) => isTafsirSurahAvailableLocally(sourceId, value));

  for (let index = 0; index < published.length; index += 1) {
    const surahNumber = published[index];
    const report = () => {
      options?.onProgress?.({
        sourceId,
        surahNumber,
        completed: index + 1,
        total: published.length,
        index: index + 1,
        queue: published.length,
      });
    };

    try {
      if (await checkLocal(surahNumber)) {
        skipped.push(surahNumber);
        report();
        continue;
      }
      await downloadTafsirSurah(sourceId, surahNumber);
      downloaded.push(surahNumber);
    } catch {
      failed.push(surahNumber);
    }
    report();
  }

  return { downloaded, skipped, failed };
}

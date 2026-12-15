/**
 * Disk-backed Quran search engine (expo-sqlite + FTS5).
 * Does not load the full surah JSON corpus into JS memory.
 */

import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { SearchResult } from '@/types/quran';
import {
  cleanPashtoDisplay,
  compactArabicForSearch,
  findHighlightRanges,
  normalizeArabicForSearch,
  normalizeDariForSearch,
  normalizeEnglishForSearch,
  normalizePashtoForSearch,
  scoreMatch,
  type SearchLanguage,
} from '@/utils/quranSearchNormalize';

export type QuranSearchMode = 'arabic' | 'dari' | 'pashto' | 'english' | 'turkish' | 'arabicMeaning' | 'all';

export type QuranSearchOptions = {
  mode?: QuranSearchMode;
  limit?: number;
  offset?: number;
};

export type QuranSearchPage = {
  results: SearchResult[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  /** True when the candidate pool hit the engine ceiling before pagination. */
  capped?: boolean;
};

type DbAyahRow = {
  id: number;
  surah_number: number;
  ayah_number: number;
  surah_name: string;
  arabic_text: string;
  dari_text: string;
  pashto_text: string;
  english_text: string;
  turkish_text: string;
  arabic_meaning_text: string;
  arabic_norm: string;
  arabic_compact: string;
  dari_norm: string;
  pashto_norm: string;
  english_norm: string;
  turkish_norm: string;
  arabic_meaning_norm: string;
};

const DB_ASSET_NAME = 'quran-search.db';
const DB_RUNTIME_NAME = 'quran-search-v3.db';
const DEFAULT_LIMIT = 25;
const MAX_CANDIDATES_SHORT = 800;
const MAX_CANDIDATES_DEFAULT = 500;

function candidateCeiling(normalizedQueryLength: number): number {
  return normalizedQueryLength <= 3 ? MAX_CANDIDATES_SHORT : MAX_CANDIDATES_DEFAULT;
}

/** Quote each FTS token so multi-word Arabic phrases cannot break MATCH. */
function buildArabicFtsMatch(arabic: string, arabicCompact: string): string | null {
  const tokens = arabic
    .replace(/"/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  if (tokens.length === 0) return null;

  const arabicClause = tokens.map((token) => `arabic_norm:"${token}"`).join(' AND ');
  const compactTokens = arabicCompact
    .replace(/"/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  if (compactTokens.length === 0) return arabicClause;

  const compactClause = compactTokens.map((token) => `arabic_compact:"${token}"`).join(' AND ');
  return `(${arabicClause}) OR (${compactClause})`;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let ftsAvailable: boolean | null = null;

function escapeLike(value: string): string {
  return value.replace(/([%_\\])/g, '\\$1');
}

async function ensureDatabaseCopied(): Promise<string> {
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) {
    throw new Error('FileSystem.documentDirectory is unavailable');
  }

  const sqliteDir = `${documentDirectory}SQLite`;
  const targetPath = `${sqliteDir}/${DB_RUNTIME_NAME}`;

  const targetInfo = await FileSystem.getInfoAsync(targetPath);
  if (!targetInfo.exists) {
    const dirInfo = await FileSystem.getInfoAsync(sqliteDir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(sqliteDir, { intermediates: true });
    }

    const asset = Asset.fromModule(require('../assets/quran-search.db'));
    await asset.downloadAsync();
    const sourceUri = asset.localUri || asset.uri;
    if (!sourceUri) {
      throw new Error('Quran search database asset is unavailable');
    }
    await FileSystem.copyAsync({ from: sourceUri, to: targetPath });
  }

  return DB_RUNTIME_NAME;
}

async function openSearchDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (Platform.OS === 'web') {
    throw new Error('Quran search is unavailable on web');
  }

  if (!dbPromise) {
    dbPromise = (async () => {
      const dbName = await ensureDatabaseCopied();
      const db = await SQLite.openDatabaseAsync(dbName);
      try {
        await db.execAsync('SELECT 1 FROM ayahs_fts LIMIT 1');
        ftsAvailable = true;
      } catch {
        ftsAvailable = false;
      }
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

function displayTextForLanguage(row: DbAyahRow, language: SearchLanguage): string {
  switch (language) {
    case 'dari':
      return row.dari_text;
    case 'pashto':
      return row.pashto_text;
    case 'english':
      return row.english_text;
    case 'turkish':
      return row.turkish_text;
    case 'arabicMeaning':
      return row.arabic_meaning_text;
    case 'arabic':
    default:
      return row.arabic_text;
  }
}

function buildResult(
  row: DbAyahRow,
  matchedLanguage: SearchLanguage,
  score: number,
  matchedText: string,
): SearchResult {
  const snippet = displayTextForLanguage(row, matchedLanguage);
  const ranges = findHighlightRanges(snippet, matchedText, matchedLanguage);
  return {
    surahNumber: row.surah_number,
    surahName: row.surah_name,
    ayahNumber: row.ayah_number,
    text: row.arabic_text,
    matchedText,
    matchedLanguage,
    score,
    snippet,
    translation: {
      dari: row.dari_text,
      pashto: row.pashto_text,
      english: row.english_text,
      turkish: row.turkish_text,
      arabic: row.arabic_meaning_text,
    },
    highlightRanges: ranges.length > 0
      ? ranges
      : [{ start: 0, end: Math.min(snippet.length, 1) }],
  };
}

function scoreRow(
  row: DbAyahRow,
  mode: QuranSearchMode,
  norms: {
    arabic: string;
    arabicCompact: string;
    dari: string;
    pashto: string;
    english: string;
    turkish: string;
    arabicMeaning: string;
  },
): { language: SearchLanguage; score: number; matchedText: string } | null {
  const candidates: Array<{ language: SearchLanguage; score: number; matchedText: string }> = [];

  if (mode === 'arabic' || mode === 'all') {
    let score = scoreMatch(row.arabic_norm, norms.arabic);
    let matchedText = norms.arabic;
    if (score <= 0 && norms.arabicCompact) {
      const compactScore = scoreMatch(row.arabic_compact, norms.arabicCompact, {
        compactFallback: true,
      });
      if (compactScore > 0) {
        score = compactScore;
        matchedText = norms.arabicCompact;
      }
    }
    if (score > 0) {
      candidates.push({ language: 'arabic', score, matchedText });
    }
  }

  if (mode === 'dari' || mode === 'all') {
    const score = scoreMatch(row.dari_norm, norms.dari);
    if (score > 0) {
      candidates.push({ language: 'dari', score, matchedText: norms.dari });
    }
  }

  if (mode === 'pashto' || mode === 'all') {
    const score = scoreMatch(row.pashto_norm, norms.pashto);
    if (score > 0) {
      candidates.push({ language: 'pashto', score, matchedText: norms.pashto });
    }
  }

  if (mode === 'english' || mode === 'all') {
    const score = scoreMatch(row.english_norm, norms.english);
    if (score > 0) {
      candidates.push({ language: 'english', score, matchedText: norms.english });
    }
  }

  if (mode === 'turkish' || mode === 'all') {
    const score = scoreMatch(row.turkish_norm, norms.turkish);
    if (score > 0) {
      candidates.push({ language: 'turkish', score, matchedText: norms.turkish });
    }
  }

  if (mode === 'arabicMeaning') {
    const score = scoreMatch(row.arabic_norm, norms.arabic);
    if (score > 0) {
      candidates.push({ language: 'arabic', score, matchedText: norms.arabic });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

async function queryLike(
  db: SQLite.SQLiteDatabase,
  clauses: string[],
  params: string[],
  limit: number,
): Promise<DbAyahRow[]> {
  if (clauses.length === 0) return [];
  const sql = `
    SELECT *
    FROM ayahs
    WHERE ${clauses.join(' OR ')}
    ORDER BY surah_number ASC, ayah_number ASC
    LIMIT ?
  `;
  return db.getAllAsync<DbAyahRow>(sql, [...params, limit]);
}

async function queryCandidates(
  db: SQLite.SQLiteDatabase,
  mode: QuranSearchMode,
  norms: {
    arabic: string;
    arabicCompact: string;
    dari: string;
    pashto: string;
    english: string;
    turkish: string;
    arabicMeaning: string;
  },
  maxCandidates: number,
): Promise<DbAyahRow[]> {
  const primaryClauses: string[] = [];
  const primaryParams: string[] = [];

  if ((mode === 'arabic' || mode === 'all') && norms.arabic.length >= 2) {
    primaryClauses.push('arabic_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.arabic)}%`);
  }

  if ((mode === 'dari' || mode === 'all') && norms.dari.length >= 2) {
    primaryClauses.push('dari_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.dari)}%`);
  }

  if ((mode === 'pashto' || mode === 'all') && norms.pashto.length >= 2) {
    primaryClauses.push('pashto_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.pashto)}%`);
  }

  if ((mode === 'english' || mode === 'all') && norms.english.length >= 2) {
    primaryClauses.push('english_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.english)}%`);
  }

  if ((mode === 'turkish' || mode === 'all') && norms.turkish.length >= 2) {
    primaryClauses.push('turkish_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.turkish)}%`);
  }

  if (mode === 'arabicMeaning' && norms.arabic.length >= 2) {
    primaryClauses.push('arabic_norm LIKE ? ESCAPE \'\\\'');
    primaryParams.push(`%${escapeLike(norms.arabic)}%`);
  }

  // Normalized LIKE first. Compact / FTS only fill in when that returns nothing,
  // so alif-stripped mid-word hits cannot bury exact word matches.
  const primary = await queryLike(db, primaryClauses, primaryParams, maxCandidates);
  if (primary.length > 0) return primary;

  const fallbackClauses: string[] = [];
  const fallbackParams: string[] = [];
  if ((mode === 'arabic' || mode === 'all' || mode === 'arabicMeaning') && norms.arabicCompact.length >= 2) {
    fallbackClauses.push('arabic_compact LIKE ? ESCAPE \'\\\'');
    fallbackParams.push(`%${escapeLike(norms.arabicCompact)}%`);
  }
  if (fallbackClauses.length > 0) {
    const compactRows = await queryLike(db, fallbackClauses, fallbackParams, maxCandidates);
    if (compactRows.length > 0) return compactRows;
  }

  if (ftsAvailable && norms.arabic.length >= 2 && (mode === 'arabic' || mode === 'all')) {
    try {
      const matchExpr = buildArabicFtsMatch(norms.arabic, norms.arabicCompact);
      if (!matchExpr) return [];
      const ftsRows = await db.getAllAsync<DbAyahRow>(
        `
          SELECT a.*
          FROM ayahs_fts f
          JOIN ayahs a ON a.id = f.rowid
          WHERE ayahs_fts MATCH ?
          LIMIT ?
        `,
        [matchExpr, maxCandidates],
      );
      if (ftsRows.length > 0) return ftsRows;
    } catch {
      // No FTS rows / FTS unavailable for this query.
    }
  }

  return [];
}

export async function searchQuranPaged(
  query: string,
  options: QuranSearchOptions = {},
): Promise<QuranSearchPage> {
  const mode = options.mode || 'all';
  const limit = Math.max(1, Math.min(options.limit ?? DEFAULT_LIMIT, 100));
  const offset = Math.max(0, options.offset ?? 0);

  const arabic = normalizeArabicForSearch(query);
  const arabicCompact = compactArabicForSearch(query);
  const dari = normalizeDariForSearch(query);
  const pashto = normalizePashtoForSearch(query);
  const english = normalizeEnglishForSearch(query);
  const turkish = normalizeEnglishForSearch(query);
  const arabicMeaning = normalizeDariForSearch(query);

  const activeNorm =
    mode === 'arabic'
      ? arabic
      : mode === 'dari'
        ? dari
        : mode === 'pashto'
          ? pashto
          : mode === 'english'
            ? english
            : mode === 'turkish'
              ? turkish
              : mode === 'arabicMeaning'
                ? arabicMeaning
                : arabic || dari || pashto || english || turkish || arabicMeaning;

  if (!activeNorm || activeNorm.length < 2) {
    return { results: [], total: 0, offset, limit, hasMore: false, capped: false };
  }

  const db = await openSearchDatabase();
  const norms = { arabic, arabicCompact, dari, pashto, english, turkish, arabicMeaning };
  const maxCandidates = candidateCeiling(activeNorm.length);
  const candidates = await queryCandidates(db, mode, norms, maxCandidates);
  const capped = candidates.length >= maxCandidates;

  const scored: SearchResult[] = [];
  for (const row of candidates) {
    const match = scoreRow(row, mode, norms);
    if (!match) continue;
    scored.push(buildResult(row, match.language, match.score, match.matchedText));
  }

  scored.sort((a, b) => {
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    if (a.surahNumber !== b.surahNumber) return a.surahNumber - b.surahNumber;
    return a.ayahNumber - b.ayahNumber;
  });

  const total = scored.length;
  const results = scored.slice(offset, offset + limit);
  return {
    results,
    total,
    offset,
    limit,
    hasMore: offset + results.length < total,
    capped,
  };
}

/** Backward-compatible Arabic search API. */
export async function searchArabicIndex(query: string, limit: number = 50): Promise<SearchResult[]> {
  const page = await searchQuranPaged(query, { mode: 'arabic', limit, offset: 0 });
  return page.results;
}

/** Backward-compatible translation search API. */
export async function searchTranslationIndex(
  query: string,
  language: 'dari' | 'pashto' | 'both' = 'both',
  limit: number = 50,
): Promise<SearchResult[]> {
  const mode: QuranSearchMode =
    language === 'both' ? 'all' : language === 'dari' ? 'dari' : 'pashto';
  // "both" historically meant both translations; exclude Arabic for that path.
  if (language === 'both') {
    const dariPage = await searchQuranPaged(query, { mode: 'dari', limit, offset: 0 });
    const pashtoPage = await searchQuranPaged(query, { mode: 'pashto', limit, offset: 0 });
    const merged = new Map<string, SearchResult>();
    for (const item of [...dariPage.results, ...pashtoPage.results]) {
      const key = `${item.surahNumber}:${item.ayahNumber}:${item.matchedLanguage}`;
      const existing = merged.get(key);
      if (!existing || (item.score || 0) > (existing.score || 0)) {
        merged.set(key, item);
      }
    }
    return Array.from(merged.values())
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, limit);
  }

  const page = await searchQuranPaged(query, { mode, limit, offset: 0 });
  return page.results;
}

export async function ensureAyahIndexReady(): Promise<void> {
  await openSearchDatabase();
}

export function clearQuranSearchIndexCache(): void {
  dbPromise = null;
  ftsAvailable = null;
}

export {
  cleanPashtoDisplay,
  compactArabicForSearch,
  normalizeArabicForSearch,
  normalizeDariForSearch,
  normalizeEnglishForSearch,
  normalizePashtoForSearch,
};

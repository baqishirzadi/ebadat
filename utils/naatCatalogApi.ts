import Constants from 'expo-constants';
import type { AppLanguage } from '@/types/quran';
import type { Naat, NaatLanguage } from '@/types/naat';
import { getSupabaseRequestHeaders, getSupabaseUrl, isSupabaseConfigured } from '@/utils/supabase';

const extra = (Constants.expoConfig?.extra || (Constants as any).manifest?.extra || {}) as {
  naatCatalogUrl?: string;
};

const CATALOG_URL =
  process.env.EXPO_PUBLIC_NAAT_CATALOG_URL ||
  extra.naatCatalogUrl ||
  (getSupabaseUrl() ? `${getSupabaseUrl()}/functions/v1/naat-catalog` : '');

const LANGUAGE_BY_APP_LANGUAGE: Record<AppLanguage, NaatLanguage> = {
  dari: 'fa',
  pashto: 'ps',
  english: 'en',
  arabic: 'ar',
  turkish: 'tr',
};

type RemoteNaat = {
  id?: unknown;
  title?: unknown;
  reciter?: unknown;
  language?: unknown;
  file_size_bytes?: unknown;
  mime_type?: unknown;
  created_at?: unknown;
  audio_url?: unknown;
};

function normalizeNaat(row: RemoteNaat): Naat | null {
  if (typeof row.id !== 'string' || typeof row.audio_url !== 'string') return null;
  const title = typeof row.title === 'string' ? row.title : '';
  const fileSize = typeof row.file_size_bytes === 'number' ? row.file_size_bytes : null;

  return {
    id: row.id,
    title_fa: title,
    title_ps: title,
    reciter_name: typeof row.reciter === 'string' ? row.reciter : '',
    audio_url: row.audio_url,
    language: typeof row.language === 'string' ? row.language : undefined,
    mime_type: typeof row.mime_type === 'string' ? row.mime_type : null,
    file_size_bytes: fileSize,
    file_size_mb: fileSize === null ? null : Number((fileSize / (1024 * 1024)).toFixed(2)),
    duration_seconds: null,
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    isDownloaded: false,
  };
}

export function getNaatCatalogLanguage(language: AppLanguage): NaatLanguage {
  return LANGUAGE_BY_APP_LANGUAGE[language];
}

/** Fetch the full catalog, or a single language slice when `language` is provided. */
export async function fetchNaatCatalog(language?: NaatLanguage): Promise<Naat[]> {
  if (!CATALOG_URL || !isSupabaseConfigured()) {
    throw new Error('NAAT_CATALOG_NOT_CONFIGURED');
  }

  const url = new URL(CATALOG_URL);
  if (language) {
    url.searchParams.set('language', language);
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = setTimeout(() => controller?.abort(), 8000);

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: getSupabaseRequestHeaders(url.toString()),
      signal: controller?.signal,
    });
    if (!response.ok) throw new Error(`NAAT_CATALOG_HTTP_${response.status}`);

    const payload = await response.json() as { naats?: RemoteNaat[] };
    if (!Array.isArray(payload.naats)) throw new Error('NAAT_CATALOG_INVALID_RESPONSE');
    return payload.naats.map(normalizeNaat).filter((naat): naat is Naat => naat !== null);
  } finally {
    clearTimeout(timeout);
  }
}

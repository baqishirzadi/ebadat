import {
  HADITH_AUTHENTICITY_GRADES,
  HADITH_SOURCE_BOOKS,
  Hadith,
  HadithAuthenticityGrade,
  HadithSourceBook,
} from '@/types/hadith';

let localHadithsCache: readonly Hadith[] | null = null;

const SOURCE_BOOK_SET = new Set<string>(HADITH_SOURCE_BOOKS);
const GRADE_SET = new Set<string>(HADITH_AUTHENTICITY_GRADES);

function getLocalHadiths(): readonly Hadith[] {
  if (!localHadithsCache) {
    // Lazy-load to avoid parsing/sorting hadith JSON during app startup.
    const dataset = require('@/data/ahadith/hadiths.curated.v1.json') as Hadith[];
    localHadithsCache = Object.freeze(
      dataset.slice().sort((a, b) => a.daily_index - b.daily_index || a.id - b.id),
    );
  }
  return localHadithsCache;
}

/**
 * The daily feed is deliberately sourced only from the bundled, reviewed
 * collection. Remote records remain useful for browsing and administration,
 * but must never cause the Home/notification/widget Hadith to disagree while
 * the app is offline or while a remote edit is still propagating.
 */
export function getCanonicalDailyHadiths(): Hadith[] {
  return getLocalHadiths().slice();
}

let remoteHadiths: Hadith[] = [];
let mergedCache: Hadith[] | null = null;
let topicCache: Map<string, Hadith[]> | null = null;
let muttafaqCache: Hadith[] | null = null;
let idCache: Map<number, Hadith> | null = null;

function sortDeterministic(items: Hadith[]): Hadith[] {
  return items.slice().sort((a, b) => a.daily_index - b.daily_index || a.id - b.id);
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const cleaned = value
    .map((item) => normalizeString(item).toLowerCase())
    .filter((item) => item.length > 0);
  return Array.from(new Set(cleaned));
}

function isValidSourceBook(value: unknown): value is HadithSourceBook {
  return typeof value === 'string' && SOURCE_BOOK_SET.has(value);
}

function normalizeAuthenticityGrade(
  value: unknown,
  sourceBook: HadithSourceBook,
  isMuttafaq: boolean,
): HadithAuthenticityGrade {
  if (typeof value === 'string' && GRADE_SET.has(value)) {
    return value as HadithAuthenticityGrade;
  }
  if (isMuttafaq || sourceBook === 'Bukhari' || sourceBook === 'Muslim') {
    return 'sahih';
  }
  return 'hasan';
}

function normalizeHadithEntry(input: Hadith): Hadith | null {
  if (!Number.isInteger(input.id) || input.id <= 0) return null;
  if (!isValidSourceBook(input.source_book)) return null;

  const arabicText = normalizeString(input.arabic_text);
  const dariTranslation = normalizeString(input.dari_translation);
  const pashtoTranslation = normalizeString(input.pashto_translation);
  const englishTranslation = normalizeString(input.english_translation);
  const sourceNumber = normalizeString(input.source_number);
  const topics = normalizeTopics(input.topics);
  const isMuttafaq = !!input.is_muttafaq;

  if (!arabicText || !dariTranslation || !pashtoTranslation || !sourceNumber) {
    return null;
  }

  const dailyIndex =
    Number.isInteger(input.daily_index) && input.daily_index > 0
      ? input.daily_index
      : input.id;

  const authenticityGrade = normalizeAuthenticityGrade(
    input.authenticity_grade,
    input.source_book,
    isMuttafaq,
  );

  const normalized: Hadith = {
    id: input.id,
    arabic_text: arabicText,
    dari_translation: dariTranslation,
    pashto_translation: pashtoTranslation,
    english_translation: englishTranslation,
    source_book: input.source_book,
    source_number: sourceNumber,
    is_muttafaq: isMuttafaq,
    authenticity_grade: isMuttafaq ? 'sahih' : authenticityGrade,
    topics,
    daily_index: dailyIndex,
  };

  if (Array.isArray(input.special_days) && input.special_days.length > 0) {
    normalized.special_days = input.special_days.filter(
      (item): item is NonNullable<Hadith['special_days']>[number] =>
        item === 'ramadan_start' ||
        item === 'ramadan' ||
        item === 'laylat_al_qadr' ||
        item === 'eid_al_fitr' ||
        item === 'eid_al_adha' ||
        item === 'first_10_dhul_hijjah' ||
        item === 'arafah' ||
        item === 'tashreeq' ||
        item === 'hijri_new_year' ||
        item === 'ashura'
    );
  }

  if (
    input.hijri_range &&
    Number.isInteger(input.hijri_range.month) &&
    Number.isInteger(input.hijri_range.day_start) &&
    Number.isInteger(input.hijri_range.day_end)
  ) {
    normalized.hijri_range = {
      month: input.hijri_range.month,
      day_start: input.hijri_range.day_start,
      day_end: input.hijri_range.day_end,
    };
  }

  if (input.weekday_only === 'friday') {
    normalized.weekday_only = 'friday';
  }

  return normalized;
}

function clearCaches(): void {
  mergedCache = null;
  topicCache = null;
  muttafaqCache = null;
  idCache = null;
}

function getMergedHadiths(): Hadith[] {
  if (mergedCache) return mergedCache;

  const byId = new Map<number, Hadith>();
  for (const hadith of getLocalHadiths()) {
    byId.set(hadith.id, hadith);
  }
  for (const hadith of remoteHadiths) {
    byId.set(hadith.id, hadith);
  }

  mergedCache = sortDeterministic(Array.from(byId.values()));
  return mergedCache;
}

function ensureTopicCache(): Map<string, Hadith[]> {
  if (topicCache) return topicCache;
  const hadiths = getMergedHadiths();

  const map = new Map<string, Hadith[]>();
  for (const hadith of hadiths) {
    for (const topic of hadith.topics) {
      const key = topic.toLowerCase().trim();
      const list = map.get(key);
      if (list) {
        list.push(hadith);
      } else {
        map.set(key, [hadith]);
      }
    }
  }

  for (const [topic, list] of map.entries()) {
    map.set(topic, sortDeterministic(list));
  }

  topicCache = map;
  return map;
}

function ensureIdCache(): Map<number, Hadith> {
  if (idCache) return idCache;
  const hadiths = getMergedHadiths();

  const map = new Map<number, Hadith>();
  for (const hadith of hadiths) {
    map.set(hadith.id, hadith);
  }

  idCache = map;
  return map;
}

export function getAllHadiths(): Hadith[] {
  return getMergedHadiths();
}

export function getRemoteHadiths(): Hadith[] {
  return remoteHadiths;
}

export function setRemoteHadiths(items: Hadith[]): void {
  const normalized = items
    .map((item) => normalizeHadithEntry(item))
    .filter((item): item is Hadith => !!item);
  remoteHadiths = sortDeterministic(normalized);
  clearCaches();
}

export function getHadithById(id: number): Hadith | undefined {
  return ensureIdCache().get(id);
}

export function getMuttafaqHadiths(): Hadith[] {
  if (!muttafaqCache) {
    muttafaqCache = getMergedHadiths().filter((hadith) => hadith.is_muttafaq);
  }
  return muttafaqCache;
}

export function getHadithTopics(): string[] {
  return Array.from(ensureTopicCache().keys()).sort((a, b) => a.localeCompare(b));
}

export function getHadithsByTopic(topic: string): Hadith[] {
  return ensureTopicCache().get(topic.toLowerCase().trim()) ?? [];
}

export function getHadithsSortedByDailyIndex(items: Hadith[]): Hadith[] {
  return sortDeterministic(items);
}

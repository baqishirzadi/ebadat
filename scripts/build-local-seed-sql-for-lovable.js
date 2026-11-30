#!/usr/bin/env node
/**
 * Builds SQL import files from local repo seed data when the legacy
 * Supabase project is unavailable. Paste into Lovable Cloud SQL editor.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const outDir = path.join(root, 'supabase', 'imports');
fs.mkdirSync(outDir, { recursive: true });

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (Array.isArray(value)) {
    if (value.length === 0) return `'{}'::text[]`;
    return `ARRAY[${value.map((item) => `'${String(item).replace(/'/g, "''")}'`).join(', ')}]::text[]`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function write(name, lines) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, `${lines.join('\n')}\n`, 'utf8');
  console.log(`[local-seed-sql] ${name} (${lines.length} lines)`);
  return file;
}

const articlesSeedPath = path.join(root, 'data', 'articles-seed.json');
const hadithPath = path.join(root, 'data', 'ahadith', 'hadiths.curated.v1.json');

const articlesSeed = JSON.parse(fs.readFileSync(articlesSeedPath, 'utf8'));
const scholars = Array.isArray(articlesSeed.scholars) ? articlesSeed.scholars : articlesSeed.Scholars || [];
const articles = Array.isArray(articlesSeed.articles) ? articlesSeed.articles : [];

const scholarSql = ['-- Built from data/articles-seed.json', 'BEGIN;'];
const scholarIds = new Set();
for (const row of scholars) {
  const id = row.id || row.scholar_id;
  if (!id || scholarIds.has(id)) continue;
  scholarIds.add(id);
  const fullName = row.full_name || row.fullName || row.name || id;
  scholarSql.push(
    `INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES (${sqlString(id)}, ${sqlString(row.email || `${id}@example.com`)}, ${sqlString(fullName)}, ${sqlString(row.bio || '')}, ${sqlString(row.photo_url || row.photoUrl || null)}, ${sqlString(row.verified !== false)}, ${sqlString(row.role || 'scholar')})
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();`,
  );
}
const crypto = require('node:crypto');
const articleSql = ['-- Built from data/articles-seed.json', 'BEGIN;'];
for (const row of articles) {
  const authorId = row.author_id || row.authorId;
  if (!authorId || !row.title) continue;
  if (!scholarIds.has(authorId)) {
    scholarSql.push(
      `INSERT INTO public.scholars (id, email, full_name, bio, verified, role)
VALUES (${sqlString(authorId)}, ${sqlString(`${authorId}@example.com`)}, ${sqlString(row.author_name || row.authorName || authorId)}, ${sqlString('')}, TRUE, 'scholar')
ON CONFLICT (id) DO NOTHING;`,
    );
    scholarIds.add(authorId);
  }
  const articleId = row.id || crypto.randomUUID();
  articleSql.push(
    `INSERT INTO public.articles (
  id, title, language, author_id, author_name, category, body, audio_url,
  published, published_at, reading_time_estimate, draft, notification_sent
) VALUES (
  ${sqlString(articleId)},
  ${sqlString(row.title)},
  ${sqlString(row.language || 'dari')},
  ${sqlString(authorId)},
  ${sqlString(row.author_name || row.authorName || authorId)},
  ${sqlString(row.category || 'iman')},
  ${sqlString(row.body || '')},
  ${sqlString(row.audio_url || null)},
  ${sqlString(row.published !== false)},
  ${sqlString(row.published_at || new Date().toISOString())},
  ${sqlString(row.reading_time_estimate || 2)},
  ${sqlString(Boolean(row.draft))},
  FALSE
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  body = EXCLUDED.body,
  published = EXCLUDED.published,
  draft = EXCLUDED.draft,
  updated_at = NOW();`,
  );
}
scholarSql.push('COMMIT;');
write('001_import_scholars.sql', scholarSql);
articleSql.push('COMMIT;');
write('002_import_articles.sql', articleSql);

const hadiths = JSON.parse(fs.readFileSync(hadithPath, 'utf8'));
const hadithSql = [
  '-- Built from data/ahadith/hadiths.curated.v1.json',
  '-- Safe to re-run: clears curated rows by daily_index range first.',
  'BEGIN;',
  'DELETE FROM public.hadith_entries WHERE daily_index BETWEEN 1 AND 120;',
];
for (const item of hadiths) {
  hadithSql.push(
    `INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  ${sqlString(item.arabic_text)},
  ${sqlString(item.dari_translation)},
  ${sqlString(item.pashto_translation)},
  ${sqlString(item.english_translation || item.dari_translation || '')},
  ${sqlString(item.source_book)},
  ${sqlString(item.source_number)},
  ${sqlString(!!item.is_muttafaq)},
  ${sqlString(item.authenticity_grade || 'sahih')},
  ${sqlString(Array.isArray(item.topics) ? item.topics : [])},
  ${sqlString(Array.isArray(item.special_days) && item.special_days.length ? item.special_days : null)},
  ${sqlString(item.hijri_range?.month ?? null)},
  ${sqlString(item.hijri_range?.day_start ?? null)},
  ${sqlString(item.hijri_range?.day_end ?? null)},
  ${sqlString(item.weekday_only === 'friday' ? 'friday' : null)},
  ${sqlString(item.daily_index)},
  TRUE,
  NOW()
);`,
  );
}
hadithSql.push('COMMIT;');
write('003_import_hadith_entries.sql', hadithSql);

console.log('[local-seed-sql] Done. Import order: scholars -> articles -> hadith.');

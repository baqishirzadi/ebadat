#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function fail(message) {
  console.error(`[verify:ai-quota-madhhab] ${message}`);
  process.exit(1);
}

// --- Pure quota date / remaining math (mirror of resolveQuotaState) ---
function resolveQuotaState(stored, limit, todayKey) {
  const sameDay =
    stored &&
    typeof stored.dateKey === 'string' &&
    stored.dateKey === todayKey &&
    typeof stored.used === 'number' &&
    Number.isFinite(stored.used);
  const used = sameDay ? Math.max(0, Math.min(limit, Math.floor(stored.used))) : 0;
  return { dateKey: todayKey, used, remaining: Math.max(0, limit - used) };
}

function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

assert.strictEqual(localDateKey(new Date(2026, 10, 29)), '2026-11-29');
assert.deepStrictEqual(resolveQuotaState(null, 8, '2026-11-29'), {
  dateKey: '2026-11-29',
  used: 0,
  remaining: 8,
});
assert.deepStrictEqual(resolveQuotaState({ dateKey: '2026-11-28', used: 7 }, 8, '2026-11-29'), {
  dateKey: '2026-11-29',
  used: 0,
  remaining: 8,
});
assert.deepStrictEqual(resolveQuotaState({ dateKey: '2026-11-29', used: 5 }, 8, '2026-11-29'), {
  dateKey: '2026-11-29',
  used: 5,
  remaining: 3,
});
assert.deepStrictEqual(resolveQuotaState({ dateKey: '2026-11-29', used: 99 }, 5, '2026-11-29'), {
  dateKey: '2026-11-29',
  used: 5,
  remaining: 0,
});

const quota = read('utils/aiDailyQuota.ts');
for (const marker of [
  "mufti: 8",
  "dream: 5",
  'tryConsumeAiDailyQuota',
  'refundAiDailyQuota',
  'localDateKey',
  'resolveQuotaState',
]) {
  if (!quota.includes(marker)) fail(`aiDailyQuota missing ${marker}`);
}

const muftiHook = read('hooks/useHanafiMufti.ts');
if (!muftiHook.includes("tryConsumeAiDailyQuota('mufti')")) fail('Mufti hook must consume daily quota');
if (!muftiHook.includes("refundAiDailyQuota('mufti')")) fail('Mufti hook must refund on early failure');
if (!muftiHook.includes('quotaRemaining')) fail('Mufti hook must expose remaining');

const dreamHook = read('hooks/useDreamInterpreter.ts');
if (!dreamHook.includes("tryConsumeAiDailyQuota('dream')")) fail('Dream hook must consume daily quota');
if (!dreamHook.includes("refundAiDailyQuota('dream')")) fail('Dream hook must refund on early failure');

const muftiClient = read('utils/hanafiMufti.ts');
if (!muftiClient.includes('MAX_MESSAGES = 12')) fail('Mufti API window must be 12');
if (!muftiClient.includes("line.startsWith(':')")) fail('Mufti SSE must ignore heartbeat lines');
if (!muftiClient.includes('apikey: MUFTI_ANON_KEY')) fail('Mufti must send apikey header');
if (!muftiClient.includes('sifmemjhejnopduwoajr.supabase.co/functions/v1/hanafi-mufti')) {
  fail('Mufti default URL must target Lovable cloud project');
}

const dreamClient = read('utils/dreamInterpreter.ts');
if (!dreamClient.includes('MAX_MESSAGES = 24')) fail('Dream API window must be 24');
if (!dreamClient.includes('sifmemjhejnopduwoajr.supabase.co/functions/v1/dream-interpreter')) {
  fail('Dream default URL must target Lovable cloud project');
}

const madhhab = read('utils/madhhab.ts');
if (madhhab.includes("'ahl_hadith'") && !madhhab.includes('RETIRED_AHL_HADITH')) {
  fail('Active MADHHAB_KEYS must not include ahl_hadith');
}
if (!madhhab.includes("['hanafi', 'shafii', 'maliki', 'hanbali']")) {
  fail('MADHHAB_KEYS must be the four schools only');
}
if (!madhhab.includes("value === RETIRED_AHL_HADITH")) {
  fail('parseMadhhab must map retired ahl_hadith to Hanafi');
}

const storage = read('utils/madhhabStorage.ts');
if (!storage.includes('RETIRED_AHL_HADITH')) fail('Storage must migrate retired ahl_hadith');
if (!storage.includes('mufti_messages_')) fail('Storage must clear orphaned ahl_hadith chat');

for (const file of [
  'components/madhhab/MadhhabPicker.tsx',
  'utils/i18n/messages/madhhab.ts',
  'app/settings.tsx',
]) {
  const src = read(file);
  if (src.includes('ahl_hadith') || src.includes('اهل حدیث')) {
    fail(`${file} still mentions ahl_hadith`);
  }
}

const settings = read('app/settings.tsx');
if (!settings.includes('MADHHAB_KEYS.map')) fail('Settings must iterate MADHHAB_KEYS');

const choiceCard = read('components/onboarding/OnboardingChoiceCard.tsx');
if (!choiceCard.includes('BorderRadius.xl')) fail('Choice card must use xl radius');
if (!choiceCard.includes('width: 24')) fail('Choice card must use 24px check');

const statusBlock = read('components/onboarding/OnboardingStatusBlock.tsx');
if (!statusBlock.includes('width: 72')) fail('Status block icon must be 72');

const language = read('app/onboarding/language.tsx');
if (!language.includes('OnboardingChoiceCard')) fail('Language onboarding must use choice card');

const picker = read('components/madhhab/MadhhabPicker.tsx');
if (!picker.includes('OnboardingChoiceCard')) fail('Madhhab picker must use choice card');

console.log('[verify:ai-quota-madhhab] ok');

#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

function fail(message) {
  console.error(`[verify:prayer-learning-qunoot] ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

const dataPath = path.join(__dirname, '..', 'data', 'prayerLearning.json');
const prayerLearning = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const witr = prayerLearning.categories
  .flatMap((category) => category.sections || [])
  .find((section) => section.id === 'witr');

assert(witr, 'Witr lesson is missing');

const expectedArabic = 'اللهم إنا نستعينك ونستغفرك ونؤمن بك ونتوكل عليك ونثني عليك الخير ونشكرك ولا نكفرك ونخلع ونترك من يفجرك، اللهم إياك نعبد ولك نصلي ونسجد وإليك نسعى ونحفد ونرجو رحمتك ونخشى عذابك إن عذابك بالكفار ملحق.';
assert(witr.qunoot_arabic === expectedArabic, 'Arabic Qunoot does not match the Afghan Hanafi Witr text');

for (const language of ['dari', 'pashto', 'english', 'turkish']) {
  assert(typeof witr[`qunoot_${language}`] === 'string' && witr[`qunoot_${language}`].trim(),
    `Qunoot ${language} translation is missing`);
}

assert(!Object.hasOwn(witr, 'qunoot_meaningArabic'), 'Stale duplicate Arabic Qunoot field remains');

console.log('[verify:prayer-learning-qunoot] OK');

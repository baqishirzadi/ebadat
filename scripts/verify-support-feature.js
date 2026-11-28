#!/usr/bin/env node

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const root = process.cwd();
const read = (file) => fs.readFileSync(`${root}/${file}`, 'utf8');

function loadTypeScriptExports(file) {
  const source = read(file);
  const javascript = ts.transpile(source, { module: ts.ModuleKind.CommonJS });
  const exports = {};
  vm.runInNewContext(javascript, { exports });
  return exports;
}

const whatsapp = loadTypeScriptExports('constants/support.ts');
assert.equal(whatsapp.SUPPORT_WHATSAPP_NUMBER, '93787506666');
assert.equal(whatsapp.SUPPORT_WHATSAPP_DISPLAY_NUMBER, '+93 787 50 66 66');
const message = '  سلام؛ حمایت از برنامه  ';
const link = new URL(whatsapp.buildSupportWhatsAppUrl(message));
assert.equal(link.hostname, 'wa.me');
assert.equal(link.pathname, '/93787506666');
assert.equal(link.searchParams.get('text'), message.trim());

const catalog = loadTypeScriptExports('utils/i18n/messages/misc.ts').miscMessages;
const supportKeys = [
  'home.quick.support',
  'support.title',
  'support.intro',
  'support.app.title',
  'support.app.body',
  'support.app.cta',
  'support.sadaqah.title',
  'support.sadaqah.body',
  'support.sadaqah.cta',
  'support.contact',
  'support.supporters.title',
  'support.whatsapp.errorTitle',
  'support.whatsapp.errorBody',
  'support.message.app',
  'support.message.sadaqah',
];
const languages = ['dari', 'pashto', 'english', 'turkish', 'arabic'];
for (const key of supportKeys) {
  assert.ok(catalog[key], `Missing translation key ${key}`);
  for (const language of languages) {
    assert.ok(catalog[key][language]?.trim(), `Missing ${language} copy for ${key}`);
  }
}

for (const language of languages) {
  for (const key of ['support.message.app', 'support.message.sadaqah']) {
    const localizedLink = new URL(whatsapp.buildSupportWhatsAppUrl(catalog[key][language]));
    assert.equal(localizedLink.pathname, '/93787506666');
    assert.equal(localizedLink.searchParams.get('text'), catalog[key][language]);
  }
}

const quickActions = read('components/home/QuickActions.tsx');
assert.match(quickActions, /labelKey: 'home\.quick\.support'[\s\S]*?route: '\/support'/);
assert.match(quickActions, /testID: 'home-quick-support'/);

const route = read('app/support.tsx');
assert.match(route, /Linking\.openURL\(buildSupportWhatsAppUrl\(t\(messageKey\)\)\)/);
assert.match(route, /catch\s*\{[\s\S]*?Alert\.alert\(t\('support\.whatsapp\.errorTitle'\)/);
assert.match(route, /support-app-whatsapp-button/);
assert.match(route, /support-sadaqah-whatsapp-button/);
assert.match(route, /onPress=\{\(\) => void openWhatsApp\('support\.message\.app'\)\}/);
assert.match(route, /onPress=\{\(\) => void openWhatsApp\('support\.message\.sadaqah'\)\}/);
assert.match(route, /t\('support\.contact', \{ phone: SUPPORT_WHATSAPP_DISPLAY_NUMBER \}\)/);
assert.match(route, /supporters\.length > 0/);
assert.match(route, /#25D366/);
assert.match(route, /FontAwesome5[\s\S]*?name="whatsapp"/);
assert.doesNotMatch(route, /support\.app\.consentNote/);
assert.equal(catalog['support.title'].dari, 'صدقه جاریه');
assert.equal(catalog['home.quick.support'].dari, 'صدقه جاریه');
assert.ok(!catalog['support.app.consentNote'], 'consent note copy should be removed');

for (const language of languages) {
  assert.notEqual(
    catalog['support.message.app'][language],
    catalog['support.message.sadaqah'][language],
    `${language} WhatsApp messages should distinguish app support from Sadaqah`,
  );
}

const supporterService = read('utils/appSupporters.ts');
assert.match(supporterService, /\.from\('app_supporters'\)/);
assert.match(supporterService, /\.select\('id, display_name, sort_order'\)/);
assert.doesNotMatch(supporterService, /\.insert\(|\.update\(|\.delete\(/);

const migration = read('supabase/migrations/032_create_app_supporters.sql');
assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
assert.match(migration, /USING \(consent_confirmed = true AND is_published = true\)/);
assert.match(migration, /REVOKE ALL ON TABLE public\.app_supporters FROM PUBLIC, anon, authenticated/);
assert.match(migration, /GRANT SELECT \(id, display_name, sort_order\)/);
assert.doesNotMatch(migration, /CREATE POLICY[\s\S]*?FOR (INSERT|UPDATE|DELETE|ALL)/);

const marquee = read('components/support/SupporterMarquee.tsx');
assert.match(marquee, /useReducedMotion\(\)/);
assert.match(marquee, /withRepeat\(/);
assert.match(marquee, /if \(!shouldAnimate\) return/);

const maestro = read('.maestro/ios-smoke.yaml');
assert.match(maestro, /id: "home-quick-support"/);
assert.match(maestro, /id: "support-screen-ready"/);
assert.match(maestro, /id: "support-app-whatsapp-button"/);
assert.match(maestro, /id: "support-sadaqah-whatsapp-button"/);

console.log('[verify:support] OK');

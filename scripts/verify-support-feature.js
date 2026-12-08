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
assert.equal(whatsapp.SUPPORT_WHATSAPP_LOCAL_DISPLAY, '0787 50 66 66');
assert.equal(whatsapp.SADAQAH_WHATSAPP_NUMBER, '93786865350');
assert.equal(whatsapp.SADAQAH_WHATSAPP_DISPLAY_NUMBER, '0786 86 5350');
assert.equal(whatsapp.SUPPORT_ADMIN_PIN, undefined);
assert.equal(whatsapp.isolateLtrPhone('0787 50 66 66'), '\u20660787 50 66 66\u2069');
const message = '  سلام؛ حمایت از برنامه  ';
const link = new URL(whatsapp.buildSupportWhatsAppUrl(message));
assert.equal(link.hostname, 'wa.me');
assert.equal(link.pathname, '/93787506666');
assert.equal(link.searchParams.get('text'), message.trim());
const sadaqahLink = new URL(
  whatsapp.buildSupportWhatsAppUrl(message, whatsapp.SADAQAH_WHATSAPP_NUMBER),
);
assert.equal(sadaqahLink.pathname, '/93786865350');

const catalog = loadTypeScriptExports('utils/i18n/messages/misc.ts').miscMessages;
const supportKeys = [
  'home.quick.support',
  'support.title',
  'support.intro',
  'support.app.title',
  'support.app.body',
  'support.app.consentNote',
  'support.app.cta',
  'support.sadaqah.title',
  'support.sadaqah.body',
  'support.sadaqah.cta',
  'support.contact',
  'support.contact.app',
  'support.contact.sadaqah',
  'support.supporters.title',
  'support.whatsapp.errorTitle',
  'support.whatsapp.errorBody',
  'support.message.app',
  'support.message.sadaqah',
  'support.admin.pinTitle',
  'support.admin.pinPlaceholder',
  'support.admin.pinRequired',
  'support.admin.pinWrong',
  'support.admin.confirm',
  'support.admin.manageTitle',
  'support.admin.namePlaceholder',
  'support.admin.nameRequired',
  'support.admin.saveFailed',
  'support.admin.empty',
  'support.admin.remove',
  'support.admin.broadcastTitle',
  'support.admin.broadcastTitlePlaceholder',
  'support.admin.broadcastBodyPlaceholder',
  'support.admin.broadcastSend',
  'support.admin.broadcastRequired',
  'support.admin.broadcastFailed',
  'support.admin.broadcastResult',
];
const languages = ['dari', 'pashto', 'english', 'turkish', 'arabic'];
for (const key of supportKeys) {
  assert.ok(catalog[key], `Missing translation key ${key}`);
  for (const language of languages) {
    assert.ok(catalog[key][language]?.trim(), `Missing ${language} copy for ${key}`);
  }
}

for (const language of languages) {
  const appLink = new URL(
    whatsapp.buildSupportWhatsAppUrl(catalog['support.message.app'][language]),
  );
  assert.equal(appLink.pathname, '/93787506666');
  assert.equal(appLink.searchParams.get('text'), catalog['support.message.app'][language]);

  const needyLink = new URL(
    whatsapp.buildSupportWhatsAppUrl(
      catalog['support.message.sadaqah'][language],
      whatsapp.SADAQAH_WHATSAPP_NUMBER,
    ),
  );
  assert.equal(needyLink.pathname, '/93786865350');
  assert.equal(needyLink.searchParams.get('text'), catalog['support.message.sadaqah'][language]);
}

const quickActions = read('components/home/QuickActions.tsx');
assert.match(quickActions, /labelKey: 'home\.quick\.support'[\s\S]*?route: '\/support'/);
assert.match(quickActions, /testID: 'home-quick-support'/);

const route = read('app/support.tsx');
assert.match(route, /Linking\.openURL\(buildSupportWhatsAppUrl\(t\(messageKey\), number\)\)/);
assert.match(route, /catch\s*\{[\s\S]*?Alert\.alert\(t\('support\.whatsapp\.errorTitle'\)/);
assert.match(route, /support-app-whatsapp-button/);
assert.match(route, /support-sadaqah-whatsapp-button/);
assert.match(route, /openWhatsApp\('support\.message\.app', SUPPORT_WHATSAPP_NUMBER\)/);
assert.match(route, /openWhatsApp\('support\.message\.sadaqah', SADAQAH_WHATSAPP_NUMBER\)/);
assert.match(route, /contactName=\{t\('support\.contact\.app'\)\}/);
assert.match(route, /contactName=\{t\('support\.contact\.sadaqah'\)\}/);
assert.match(route, /phoneDisplay=\{SUPPORT_WHATSAPP_LOCAL_DISPLAY\}/);
assert.match(route, /phoneDisplay=\{SADAQAH_WHATSAPP_DISPLAY_NUMBER\}/);
assert.match(route, /isolateLtrPhone\(/);
assert.match(route, /directionStyle\(language\)/);
assert.match(route, /align="center"/);
assert.doesNotMatch(route, /support-contact-app/);
assert.doesNotMatch(route, /ContactRow/);
assert.match(route, /supporters\.length > 0/);
assert.match(route, /#25D366/);
assert.match(route, /FontAwesome5[\s\S]*?name="whatsapp"/);
assert.doesNotMatch(route, /note=\{t\('support\.app\.consentNote'\)\}/);
assert.match(route, /onLongPress=\{openAdminPin\}/);
assert.match(route, /delayLongPress=\{650\}/);
assert.match(route, /SupportersAdminModal/);
assert.equal(catalog['support.title'].dari, 'صدقه جاریه');
assert.equal(catalog['home.quick.support'].dari, 'صدقه جاریه');
assert.equal(catalog['support.supporters.title'].dari, 'حامیان صدقه جاریه');
assert.doesNotMatch(catalog['support.sadaqah.body'].dari, /هماهنگ‌کننده|سید آصف چشتی/);
assert.equal(catalog['support.contact.app'].dari, 'من');
assert.equal(catalog['support.contact.sadaqah'].dari, 'مولوی سید آصف چشتی');
assert.match(route, /ctaIconBadge/);
assert.match(route, /scale: pressed \? 0\.98 : 1/);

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
assert.match(marquee, /LinearGradient/);
assert.match(marquee, /styles\.chip/);

const seed = read('supabase/seed_app_supporters.sql');
assert.match(seed, /INSERT INTO public\.app_supporters/);
assert.match(seed, /consent_confirmed/);
assert.match(seed, /is_published/);

const adminMigration = read('supabase/migrations/033_manage_app_supporters_admin.sql');
assert.match(adminMigration, /admin_add_app_supporter/);
assert.match(adminMigration, /admin_remove_app_supporter/);
assert.match(adminMigration, /SECURITY DEFINER/);
assert.match(adminMigration, /IS DISTINCT FROM '0852'/);
assert.match(adminMigration, /GRANT EXECUTE ON FUNCTION public\.admin_add_app_supporter/);
assert.match(adminMigration, /GRANT EXECUTE ON FUNCTION public\.admin_remove_app_supporter/);

const supportAdmin = read('utils/supportAdmin.ts');
assert.match(supportAdmin, /functions\/v1\/support-admin/);
assert.match(supportAdmin, /x-admin-pin/);
assert.match(supportAdmin, /verifySupportAdminPin/);
assert.doesNotMatch(supportAdmin, /SUPPORT_ADMIN_PIN/);
assert.doesNotMatch(supportAdmin, /['"]0852['"]/);
assert.doesNotMatch(supportAdmin, /\.rpc\(/);
assert.doesNotMatch(supportAdmin, /\.from\('app_supporters'\)\.(insert|update|delete)/);

const supportAdminFn = read('supabase/functions/support-admin/index.ts');
assert.match(supportAdminFn, /action === "verify"/);
assert.match(supportAdminFn, /action === "add"/);
assert.match(supportAdminFn, /action === "remove"/);
assert.match(supportAdminFn, /x-admin-pin/);
assert.doesNotMatch(supportAdminFn, /\?\? "0852"/);

const broadcastAdminFn = read('supabase/functions/broadcast-admin/index.ts');
assert.match(broadcastAdminFn, /exp\.host\/--\/api\/v2\/push\/send/);
assert.match(broadcastAdminFn, /user_metadata/);
assert.match(broadcastAdminFn, /type: "broadcast"/);
assert.doesNotMatch(broadcastAdminFn, /\?\? "0852"/);

const broadcastAdmin = read('utils/broadcastAdmin.ts');
assert.match(broadcastAdmin, /functions\/v1\/broadcast-admin/);

const adminModal = read('components/support/SupportersAdminModal.tsx');
assert.match(adminModal, /support-admin-pin-input/);
assert.match(adminModal, /support-admin-name-input/);
assert.match(adminModal, /support-admin-add-button/);
assert.match(adminModal, /support-admin-broadcast-send/);

const layout = read('app/_layout.tsx');
assert.match(layout, /dua_reply/);
assert.match(layout, /\/dua-request\/\$\{String\(duaId\)\}/);

const maestro = read('.maestro/ios-smoke.yaml');
assert.match(maestro, /id: "home-quick-support"/);
assert.match(maestro, /id: "support-screen-ready"/);
assert.match(maestro, /id: "support-app-whatsapp-button"/);
assert.match(maestro, /id: "support-sadaqah-whatsapp-button"/);

console.log('[verify:support] OK');

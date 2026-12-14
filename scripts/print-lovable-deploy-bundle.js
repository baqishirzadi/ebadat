#!/usr/bin/env node
/**
 * Prints a Lovable Cloud deploy prompt listing required edge function sources.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const functions = [
  'article-admin',
  'hadith-admin',
  'hadith-client',
  'support-admin',
  'broadcast-admin',
  'dua-client',
  'dua-admin',
  'dua-requests',
  'notification-coverage',
  'notification-dispatch',
];

const lines = [];
lines.push('Deploy these EbadatApp Edge Functions to Lovable Cloud (Build mode).');
lines.push('Do NOT deploy dua-autonomous.');
lines.push('Set secrets: ADMIN_PIN=0852, ARTICLE_ADMIN_PIN=0852, HADITH_ADMIN_PIN=0852, SUPPORT_ADMIN_PIN=0852, BROADCAST_ADMIN_PIN=0852');
lines.push('Also ensure SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are available to functions.');
lines.push('Apply supabase/migrations/035_notification_coverage.sql before enabling notification-dispatch.');
lines.push('Schedule notification-dispatch every minute so Adhan/Hadith continue after the local iOS window.');
lines.push('Optional secret: NOTIFICATION_DISPATCH_SECRET, then send Authorization: Bearer <secret> from cron.');
lines.push('');

for (const name of functions) {
  const file = path.join(root, 'supabase', 'functions', name, 'index.ts');
  if (!fs.existsSync(file)) {
    lines.push(`MISSING SOURCE: ${name}`);
    continue;
  }
  const source = fs.readFileSync(file, 'utf8');
  lines.push('='.repeat(72));
  lines.push(`FUNCTION: ${name}`);
  lines.push(`PATH: supabase/functions/${name}/index.ts`);
  lines.push(`BYTES: ${Buffer.byteLength(source, 'utf8')}`);
  lines.push('Paste the file contents from the repo path above into Lovable Build.');
  lines.push('');
}

const out = path.join(root, 'supabase', 'imports', 'LOVABLE_DEPLOY_FUNCTIONS.txt');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${lines.join('\n')}\n`, 'utf8');
console.log(`[lovable-deploy-bundle] wrote ${out}`);
for (const name of functions) {
  const exists = fs.existsSync(path.join(root, 'supabase', 'functions', name, 'index.ts'));
  console.log(` - ${name}: ${exists ? 'ready' : 'MISSING'}`);
}

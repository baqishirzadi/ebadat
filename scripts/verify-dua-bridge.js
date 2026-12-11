#!/usr/bin/env node
/**
 * Static contract checks for the dua send → admin reply → push bridge.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function assert(condition, message) {
  if (!condition) {
    console.error(`[verify:dua-bridge] ${message}`);
    process.exit(1);
  }
}

const requestsFn = read('supabase/functions/dua-requests/index.ts');
assert(requestsFn.includes('action === "create"'), 'dua-requests missing create');
assert(requestsFn.includes('action === "list"'), 'dua-requests missing list');
assert(requestsFn.includes('action === "register_push"'), 'dua-requests missing register_push');
assert(requestsFn.includes('reply: row.response'), 'dua-requests must map response → reply');
assert(requestsFn.includes('replied_at: row.answered_at'), 'dua-requests must map answered_at → replied_at');
assert(requestsFn.includes('app_language'), 'dua-requests register_push must store app_language');

const adminFn = read('supabase/functions/dua-admin/index.ts');
assert(adminFn.includes('type: "dua_reply"'), 'dua-admin push must use dua_reply');
assert(adminFn.includes('channelId: "dua-replies"'), 'dua-admin push must set Android channel');
assert(adminFn.includes('body.response ?? body.reply'), 'dua-admin must accept reply alias');
assert(adminFn.includes('NOTIFY_COPY'), 'dua-admin must localize notify copy');
assert(adminFn.includes('app_language'), 'dua-admin must read app_language');

const client = read('utils/duaService.ts');
assert(client.includes('row.reply') && client.includes('row.response'), 'duaService must accept reply/response');
assert(client.includes('row.replied_at') && client.includes('row.answered_at'), 'duaService must accept replied_at/answered_at');
assert(client.includes('app_language'), 'duaService push registration must send app_language');
assert(client.includes('DUA_CREATE_UNRESOLVED'), 'duaService must avoid silent accepted_* fakes');
assert(
  client.includes('netInfo.isConnected !== false') && !client.includes('isInternetReachable !== false'),
  'duaService must not treat Android isInternetReachable false-negatives as offline',
);

const duaContext = read('context/DuaContext.tsx');
assert(
  duaContext.includes('void import(\'@/utils/duaNotifications\')') ||
    duaContext.includes('void import("@/utils/duaNotifications")'),
  'submit must not await push registration before create',
);
assert(
  !/await\s+registerDeviceToken\s*\(/.test(duaContext),
  'submit must not await registerDeviceToken (Android FCM hang)',
);

const newScreen = read('app/dua-request/new.tsx');
assert(
  newScreen.includes("request.id.startsWith('offline_')") &&
    !newScreen.includes('NetInfo.fetch'),
  'success message must follow request id, not NetInfo',
);
assert(
  newScreen.includes('styles.submitBar') || newScreen.includes('submitBar'),
  'submit button must stay pinned in a bottom bar',
);
assert(
  newScreen.includes("behavior={Platform.OS === 'ios' ? 'padding' : undefined}"),
  'Android must not use KeyboardAvoidingView height with adjustResize',
);

const notify = read('utils/duaNotifications.ts');
assert(notify.includes("type === 'dua_reply'"), 'app listener must handle dua_reply');
assert(notify.includes('dua-replies'), 'app must create dua-replies Android channel');

const migration = read('supabase/migrations/033_user_metadata_app_language.sql');
assert(migration.includes('app_language'), 'migration must add app_language');

const deploy = read('scripts/print-lovable-deploy-bundle.js');
assert(deploy.includes("'dua-requests'"), 'lovable deploy bundle must include dua-requests');

console.log('[verify:dua-bridge] OK');

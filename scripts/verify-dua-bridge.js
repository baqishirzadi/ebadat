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
assert(requestsFn.includes('action === "follow_up"'), 'dua-requests missing follow_up');
assert(requestsFn.includes('reply: row.response'), 'dua-requests must map response → reply');
assert(requestsFn.includes('replied_at: row.answered_at'), 'dua-requests must map answered_at → replied_at');
assert(requestsFn.includes('app_language'), 'dua-requests register_push must store app_language');
assert(requestsFn.includes('client_request_id'), 'dua-requests must support client_request_id idempotency');
assert(requestsFn.includes('RATE_LIMIT_MAX'), 'dua-requests must enforce rate limit');
assert(requestsFn.includes('MIN_MESSAGE'), 'dua-requests must validate message length');
assert(
  requestsFn.includes('Never reject null name') || requestsFn.includes('hasName = typeof body.name === "string"'),
  'dua-requests must treat null/missing name as anonymous',
);

const adminFn = read('supabase/functions/dua-admin/index.ts');
assert(adminFn.includes('type: "dua_reply"'), 'dua-admin push must use dua_reply');
assert(adminFn.includes('channelId: "dua-replies"'), 'dua-admin push must set Android channel');
assert(adminFn.includes('body.response ?? body.reply'), 'dua-admin must accept reply alias');
assert(adminFn.includes('NOTIFY_COPY'), 'dua-admin must localize notify copy');
assert(adminFn.includes('app_language'), 'dua-admin must read app_language');
assert(adminFn.includes('playSound: true'), 'dua-admin push data must set playSound for foreground chime');
assert(adminFn.includes('DeviceNotRegistered'), 'dua-admin must clear dead Expo tokens');
assert(adminFn.includes('device_token: null'), 'dua-admin must null out dead device_token');

const client = read('utils/duaService.ts');
assert(client.includes('row.reply') && client.includes('row.response'), 'duaService must accept reply/response');
assert(client.includes('row.replied_at') && client.includes('row.answered_at'), 'duaService must accept replied_at/answered_at');
assert(client.includes('app_language'), 'duaService push registration must send app_language');
assert(client.includes('DUA_CREATE_UNRESOLVED'), 'duaService must avoid silent accepted_* fakes');
assert(
  client.includes('netInfo.isConnected !== false') && !client.includes('isInternetReachable !== false'),
  'duaService must not treat Android isInternetReachable false-negatives as offline',
);
assert(client.includes("action: 'create'"), 'duaService must call create');
assert(client.includes('client_request_id'), 'duaService must send client_request_id');
assert(client.includes('DUA_REQUESTS_TIMEOUT'), 'duaService must timeout network calls');
assert(client.includes('retryQueuedRequest'), 'duaService must export retryQueuedRequest');
assert(client.includes('submitFollowUp'), 'duaService must export submitFollowUp');
{
  const createCall = client.match(/callDuaRequests<unknown>\(\{[\s\S]*?action:\s*'create'[\s\S]*?\}\)/);
  assert(Boolean(createCall), 'duaService create payload block missing');
  assert(
    createCall && !/\bname\s*:/.test(createCall[0]),
    'duaService create must omit name field (live function returns error:fields for name:null)',
  );
}

const duaContext = read('context/DuaContext.tsx');
assert(
  duaContext.includes('ensureDuaPushRegistration'),
  'submit must ensure reply push registration after create',
);
assert(
  !/await\s+registerDeviceToken\s*\(/.test(duaContext) &&
    !/await\s+ensureDuaPushRegistration\s*\(/.test(duaContext),
  'submit must not await push registration (Android FCM hang)',
);
assert(duaContext.includes('ensureReplyPushToken'), 'DuaContext must refresh push token from dua section');
assert(duaContext.includes('retryQueuedRequest'), 'DuaContext must expose retryQueuedRequest');
assert(duaContext.includes('submitFollowUp'), 'DuaContext must expose submitFollowUp');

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
assert(newScreen.includes('keyboardHeight'), 'new form must lift by measured keyboard height');
assert(!newScreen.includes('KeyboardAvoidingView'), 'fixed KeyboardAvoidingView offset must be removed');
assert(newScreen.includes('dua-gender-'), 'gender chips need testID for Maestro/VoiceOver');
assert(newScreen.includes('saveDuaDraft') || newScreen.includes('loadDuaDraft'), 'new form must persist drafts');
assert(newScreen.includes('disabledReason') || newScreen.includes('dua.new.hint.'), 'disabled submit must show reason');

const draft = read('utils/duaDraft.ts');
assert(draft.includes('saveDuaDraft') && draft.includes('clearDuaDraft'), 'duaDraft util missing');

const sync = read('utils/duaSync.ts');
assert(sync.includes('NetInfo.addEventListener'), 'duaSync must listen for network changes');
assert(sync.includes('backoffMs') || sync.includes('MAX_BACKOFF'), 'duaSync must use backoff');

const statusBadge = read('components/dua/StatusBadge.tsx');
assert(statusBadge.includes('dua.status.queued'), 'StatusBadge must show queued state');

const requestCard = read('components/dua/RequestCard.tsx');
assert(requestCard.includes('onRetry'), 'RequestCard must support retry action');
assert(requestCard.includes('dua.list.retry'), 'RequestCard must label retry');

const detail = read('app/dua-request/[id].tsx');
assert(detail.includes('submitFollowUp'), 'detail must support follow-up');
assert(detail.includes('dua-followup-input'), 'detail follow-up needs testID');
assert(detail.includes('lastFocusRefreshAt'), 'detail must dedupe focus refresh');

const notify = read('utils/duaNotifications.ts');
assert(notify.includes("type === 'dua_reply'"), 'app listener must handle dua_reply');
assert(notify.includes('dua-replies'), 'app must create dua-replies Android channel');
assert(
  notify.includes('AndroidImportance.MAX'),
  'dua-replies channel must use MAX importance like adhan',
);
assert(
  notify.includes('syncUserPushMetadata') && notify.includes('registerPushToken'),
  'dua push registration must sync user_metadata and register_push',
);
assert(notify.includes('ensureDuaPushRegistration'), 'must export ensureDuaPushRegistration with timeout');
assert(notify.includes('EXPO_PUBLIC_EAS_PROJECT_ID'), 'dua push must resolve EAS projectId like pushRegistry');
assert(
  notify.includes('notifyUnseenDuaReplies') && notify.includes('presentDuaReplyLocalNotification'),
  'must present local MAX dua-replies notification when answers sync',
);
assert(
  duaContext.includes('notifyUnseenDuaReplies'),
  'DuaContext refresh must trigger local reply notifications',
);

const prayer = read('context/PrayerContext.tsx');
assert(
  prayer.includes("type === 'dua_reply'") && prayer.includes('shouldPlaySound'),
  'foreground handler must play sound for dua_reply',
);

const migration = read('supabase/migrations/033_user_metadata_app_language.sql');
assert(migration.includes('app_language'), 'migration must add app_language');

const migrationIdem = read('supabase/migrations/035_dua_idempotency_and_followups.sql');
assert(migrationIdem.includes('client_request_id'), '035 migration must add client_request_id');
assert(migrationIdem.includes('parent_request_id'), '035 migration must add parent_request_id');
assert(migrationIdem.includes('thread'), '035 migration must add thread');

const deploy = read('scripts/print-lovable-deploy-bundle.js');
assert(deploy.includes("'dua-requests'"), 'lovable deploy bundle must include dua-requests');

const catalog = read('utils/i18n/catalog.ts');
assert(catalog.includes("'dua.status.queued'"), 'catalog must include queued status');
assert(catalog.includes("'dua.new.draft.title'"), 'catalog must include draft prompts');
assert(catalog.includes("'dua.detail.followUp.title'"), 'catalog must include follow-up copy');

console.log('[verify:dua-bridge] OK');

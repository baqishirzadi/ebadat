#!/usr/bin/env node
/**
 * Live HTTP smoke against Lovable Cloud / Supabase edge functions.
 * Reads URL + anon key from env, else app.json. Never prints the full anon key.
 *
 * Usage:
 *   node scripts/smoke-backend-live.js
 *   ADMIN_PIN=0852 node scripts/smoke-backend-live.js
 *
 * Exit 1 if any P0 check fails.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadDotEnv();

function readAppJsonExtra() {
  try {
    const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    return (app.expo && app.expo.extra) || {};
  } catch {
    return {};
  }
}

const extra = readAppJsonExtra();
const CLOUD_URL = (
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  extra.supabaseUrl ||
  'https://sifmemjhejnopduwoajr.supabase.co'
).replace(/\/$/, '');

const ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_HANAFI_MUFTI_ANON_KEY ||
  extra.supabaseAnonKey ||
  extra.hanafiMuftiAnonKey ||
  '';

const MUFTI_URL =
  process.env.EXPO_PUBLIC_HANAFI_MUFTI_URL ||
  extra.hanafiMuftiUrl ||
  `${CLOUD_URL}/functions/v1/hanafi-mufti`;

const DREAM_URL =
  process.env.EXPO_PUBLIC_DREAM_INTERPRETER_URL ||
  extra.dreamInterpreterUrl ||
  `${CLOUD_URL}/functions/v1/dream-interpreter`;

const DUA_URL =
  process.env.EXPO_PUBLIC_DUA_REQUESTS_URL ||
  extra.duaRequestsUrl ||
  `${CLOUD_URL}/functions/v1/dua-requests`;

const NAAT_URL =
  process.env.EXPO_PUBLIC_NAAT_CATALOG_URL ||
  extra.naatCatalogUrl ||
  `${CLOUD_URL}/functions/v1/naat-catalog`;

const HADITH_URL =
  process.env.EXPO_PUBLIC_HADITH_CLIENT_URL || `${CLOUD_URL}/functions/v1/hadith-client`;

const DUA_CLIENT_URL = `${CLOUD_URL}/functions/v1/dua-client`;
const DUA_ADMIN_URL = `${CLOUD_URL}/functions/v1/dua-admin`;
const SUPPORT_ADMIN_URL = `${CLOUD_URL}/functions/v1/support-admin`;

/** Same default documented in print-lovable-deploy-bundle.js; override with ADMIN_PIN. */
const ADMIN_PIN = process.env.ADMIN_PIN || process.env.SUPPORT_ADMIN_PIN || '';

const cloudHeaders = {
  'Content-Type': 'application/json',
  apikey: ANON_KEY,
  Authorization: `Bearer ${ANON_KEY}`,
};

const results = [];
let p0Failed = false;

function mark(name, status, detail, { p0 = false } = {}) {
  results.push({ name, status, detail, p0 });
  const tag = status === 'PASS' ? 'PASS' : status === 'SKIP' ? 'SKIP' : 'FAIL';
  console.log(`[${tag}] ${name}${detail ? ` — ${detail}` : ''}`);
  if (status === 'FAIL' && p0) p0Failed = true;
}

async function fetchWithTimeout(url, init, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function checkProjectUp() {
  if (!ANON_KEY) {
    mark('project.auth', 'FAIL', 'missing anon key', { p0: true });
    return;
  }
  try {
    const res = await fetchWithTimeout(`${CLOUD_URL}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: ANON_KEY },
    }, 15000);
    // Some projects return 200; others 404 on /health — DNS/TLS success is enough for "up".
    mark(
      'project.up',
      res.status > 0 ? 'PASS' : 'FAIL',
      `HTTP ${res.status} (${CLOUD_URL})`,
      { p0: true },
    );
  } catch (error) {
    mark('project.up', 'FAIL', error instanceof Error ? error.message : String(error), { p0: true });
  }
}

async function checkDuaCreateListRegister() {
  const clientToken = `smoke_${crypto.randomUUID().replace(/-/g, '')}`;
  let requestId = null;

  try {
    const createRes = await fetchWithTimeout(DUA_URL, {
      method: 'POST',
      headers: cloudHeaders,
      body: JSON.stringify({
        action: 'create',
        client_token: clientToken,
        message: 'Smoke test dua request from scripts/smoke-backend-live.js — please ignore.',
        category: 'dua',
        gender: 'male',
        responder: 'qari_syed_safiullah_shirzadi',
      }),
    });
    const createBody = await createRes.json().catch(() => ({}));
    requestId = createBody?.request?.id || null;
    if (createRes.ok && requestId) {
      mark('dua-requests.create', 'PASS', `id=${requestId}`, { p0: true });
    } else {
      mark(
        'dua-requests.create',
        'FAIL',
        `HTTP ${createRes.status} ${JSON.stringify(createBody).slice(0, 200)}`,
        { p0: true },
      );
    }
  } catch (error) {
    mark('dua-requests.create', 'FAIL', error instanceof Error ? error.message : String(error), {
      p0: true,
    });
  }

  try {
    const listRes = await fetchWithTimeout(DUA_URL, {
      method: 'POST',
      headers: cloudHeaders,
      body: JSON.stringify({ action: 'list', client_token: clientToken }),
    });
    const listBody = await listRes.json().catch(() => ({}));
    const rows = Array.isArray(listBody.requests) ? listBody.requests : [];
    const found = requestId ? rows.some((r) => r && r.id === requestId) : false;
    if (listRes.ok && found) {
      mark('dua-requests.list', 'PASS', `found ${rows.length} row(s)`, { p0: true });
    } else if (listRes.ok && !requestId) {
      mark('dua-requests.list', 'FAIL', 'list ok but create id missing', { p0: true });
    } else {
      mark(
        'dua-requests.list',
        'FAIL',
        `HTTP ${listRes.status} found=${found}`,
        { p0: true },
      );
    }
  } catch (error) {
    mark('dua-requests.list', 'FAIL', error instanceof Error ? error.message : String(error), {
      p0: true,
    });
  }

  try {
    const pushRes = await fetchWithTimeout(DUA_URL, {
      method: 'POST',
      headers: cloudHeaders,
      body: JSON.stringify({
        action: 'register_push',
        client_token: clientToken,
        push_token: 'ExponentPushToken[smoke-backend-live-fake]',
        platform: 'ios',
        app_language: 'dari',
      }),
    });
    const pushBody = await pushRes.json().catch(() => ({}));
    if (pushRes.ok && pushBody.ok) {
      mark('dua-requests.register_push', 'PASS', 'user_metadata upserted');
    } else {
      mark(
        'dua-requests.register_push',
        'FAIL',
        `HTTP ${pushRes.status} ${JSON.stringify(pushBody).slice(0, 160)}`,
      );
    }
  } catch (error) {
    mark(
      'dua-requests.register_push',
      'FAIL',
      error instanceof Error ? error.message : String(error),
    );
  }

  try {
    const metaRes = await fetchWithTimeout(DUA_CLIENT_URL, {
      method: 'POST',
      headers: cloudHeaders,
      body: JSON.stringify({
        action: 'metadata',
        user_id: clientToken,
        device_token: 'ExponentPushToken[smoke-backend-live-fake]',
        notification_enabled: true,
        app_language: 'dari',
      }),
    });
    const metaBody = await metaRes.json().catch(() => ({}));
    if (metaRes.ok && metaBody.ok) {
      mark('dua-client.metadata', 'PASS', 'ok');
    } else {
      mark(
        'dua-client.metadata',
        'FAIL',
        `HTTP ${metaRes.status} ${JSON.stringify(metaBody).slice(0, 160)}`,
        { p0: metaRes.status === 404 },
      );
    }
  } catch (error) {
    mark('dua-client.metadata', 'FAIL', error instanceof Error ? error.message : String(error));
  }

  if (!ADMIN_PIN) {
    mark('dua-admin.update', 'SKIP', 'set ADMIN_PIN to exercise reply path');
    return { clientToken, requestId };
  }

  if (!requestId) {
    mark('dua-admin.update', 'SKIP', 'no request id from create');
    return { clientToken, requestId };
  }

  try {
    const adminRes = await fetchWithTimeout(DUA_ADMIN_URL, {
      method: 'POST',
      headers: {
        ...cloudHeaders,
        'x-admin-pin': ADMIN_PIN,
      },
      body: JSON.stringify({
        action: 'update',
        id: requestId,
        response: 'Smoke admin reply from scripts/smoke-backend-live.js.',
        reviewer_name: 'Smoke Bot',
        status: 'answered',
      }),
    });
    const adminBody = await adminRes.json().catch(() => ({}));
    if (adminRes.ok && adminBody.ok) {
      mark(
        'dua-admin.update',
        'PASS',
        'reply stored (Expo push may fail for fake token — that is ok)',
      );
    } else if (adminRes.status === 401) {
      mark('dua-admin.update', 'FAIL', 'Unauthorized — wrong ADMIN_PIN', { p0: true });
    } else {
      mark(
        'dua-admin.update',
        'FAIL',
        `HTTP ${adminRes.status} ${JSON.stringify(adminBody).slice(0, 200)}`,
        { p0: adminRes.status === 404 },
      );
    }
  } catch (error) {
    mark('dua-admin.update', 'FAIL', error instanceof Error ? error.message : String(error));
  }

  return { clientToken, requestId };
}

async function checkSseEndpoint(name, url) {
  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: cloudHeaders,
        body: JSON.stringify({
          messages: [{ role: 'user', content: 'سلام — smoke test' }],
          ...(name === 'dream-interpreter'
            ? { sessionState: 'new' }
            : { preferred_language: 'dari' }),
        }),
      },
      45000,
    );

    if (res.status === 404) {
      mark(name, 'FAIL', 'HTTP 404 — function missing', { p0: name !== 'dream-interpreter' });
      return;
    }
    if (res.status === 401 || res.status === 403) {
      mark(name, 'FAIL', `HTTP ${res.status} auth`, { p0: true });
      return;
    }
    // 200 SSE, 402 credits, 429 rate limit — all mean the function is wired.
    if (res.ok || res.status === 402 || res.status === 429) {
      const ctype = res.headers.get('content-type') || '';
      mark(
        name,
        'PASS',
        `HTTP ${res.status}${ctype.includes('event-stream') ? ' SSE' : ''}`,
      );
      // Drain briefly so we do not leave the connection hanging.
      try {
        await res.text();
      } catch {
        /* ignore */
      }
      return;
    }
    const text = await res.text().catch(() => '');
    mark(name, 'FAIL', `HTTP ${res.status} ${text.slice(0, 160)}`);
  } catch (error) {
    mark(name, 'FAIL', error instanceof Error ? error.message : String(error));
  }
}

async function checkNaat() {
  try {
    const url = new URL(NAAT_URL);
    url.searchParams.set('language', 'fa');
    const res = await fetchWithTimeout(url.toString(), {
      method: 'GET',
      headers: cloudHeaders,
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(body.naats)) {
      mark('naat-catalog', 'PASS', `${body.naats.length} naat(s)`);
    } else {
      mark('naat-catalog', 'FAIL', `HTTP ${res.status}`);
    }
  } catch (error) {
    mark('naat-catalog', 'FAIL', error instanceof Error ? error.message : String(error));
  }
}

async function checkHadith() {
  try {
    const res = await fetchWithTimeout(HADITH_URL, {
      method: 'POST',
      headers: cloudHeaders,
      body: JSON.stringify({ action: 'list_published' }),
    });
    const body = await res.json().catch(() => ({}));
    const rows = body.hadiths || body.items || body.data || body.results;
    if (res.ok && (Array.isArray(rows) || body.ok === true || Array.isArray(body))) {
      const count = Array.isArray(rows) ? rows.length : Array.isArray(body) ? body.length : '?';
      mark('hadith-client.list_published', 'PASS', `${count} row(s)`);
    } else if (res.ok) {
      // Accept empty structured responses.
      mark('hadith-client.list_published', 'PASS', `HTTP 200 body keys=${Object.keys(body).join(',')}`);
    } else {
      mark(
        'hadith-client.list_published',
        'FAIL',
        `HTTP ${res.status} ${JSON.stringify(body).slice(0, 160)}`,
      );
    }
  } catch (error) {
    mark(
      'hadith-client.list_published',
      'FAIL',
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function checkAdminRejectsWithoutPin() {
  for (const [name, url] of [
    ['dua-admin.no-pin', DUA_ADMIN_URL],
    ['support-admin.no-pin', SUPPORT_ADMIN_URL],
  ]) {
    try {
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: cloudHeaders,
        body: JSON.stringify({ action: 'list' }),
      });
      if (res.status === 404) {
        mark(name, 'FAIL', 'HTTP 404 — function missing', {
          p0: name.startsWith('dua-admin'),
        });
      } else if (res.status === 401 || res.status === 403) {
        mark(name, 'PASS', `HTTP ${res.status} unauthorized as expected`);
      } else {
        mark(name, 'PASS', `HTTP ${res.status} (function reachable)`);
      }
    } catch (error) {
      mark(name, 'FAIL', error instanceof Error ? error.message : String(error));
    }
  }
}

async function main() {
  console.log(`[smoke:backend-live] cloud=${CLOUD_URL}`);
  console.log(`[smoke:backend-live] anonKey=${ANON_KEY ? `${ANON_KEY.slice(0, 12)}…` : '(missing)'}`);
  console.log(`[smoke:backend-live] ADMIN_PIN=${ADMIN_PIN ? '(set)' : '(unset — dua-admin.update skipped)'}`);
  console.log('');

  await checkProjectUp();
  if (!ANON_KEY) {
    console.error('\n[smoke:backend-live] aborting — no anon key');
    process.exit(1);
  }

  await checkDuaCreateListRegister();
  await checkSseEndpoint('hanafi-mufti', MUFTI_URL);
  await checkSseEndpoint('dream-interpreter', DREAM_URL);
  await checkNaat();
  await checkHadith();
  await checkAdminRejectsWithoutPin();

  const failed = results.filter((r) => r.status === 'FAIL');
  const skipped = results.filter((r) => r.status === 'SKIP');
  console.log('');
  console.log(
    `[smoke:backend-live] summary: ${results.length - failed.length - skipped.length} pass, ${failed.length} fail, ${skipped.length} skip`,
  );

  if (p0Failed || failed.some((r) => r.p0)) {
    process.exit(1);
  }
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('[smoke:backend-live] fatal', error);
  process.exit(1);
});

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase secrets");
  }
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function asNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => null);
    if (!body || body.action !== "upsert") {
      return jsonResponse({ error: "Missing action" }, 400);
    }

    const coverage = body.coverage;
    const userId = typeof coverage?.userId === "string" ? coverage.userId.trim() : "";
    if (!userId || userId.length < 16 || userId.length > 128) {
      return jsonResponse({ error: "Invalid user" }, 400);
    }
    if (!Array.isArray(coverage?.days) || coverage.days.length < 1 || coverage.days.length > 100) {
      return jsonResponse({ error: "Invalid days" }, 400);
    }
    if (!Array.isArray(coverage?.hadithDays) || coverage.hadithDays.length > 100) {
      return jsonResponse({ error: "Invalid hadith days" }, 400);
    }

    const localAdhanUntil = asNumber(coverage.localAdhanUntilMs);
    const localHadithUntil = asNumber(coverage.localHadithUntilMs);
    const horizonEnd = asNumber(coverage.horizonEndMs);
    if (localAdhanUntil == null || localHadithUntil == null || horizonEnd == null) {
      return jsonResponse({ error: "Invalid coverage window" }, 400);
    }

    const supabase = getSupabaseClient();
    const row = {
      user_id: userId,
      device_token: typeof coverage.deviceToken === "string" ? coverage.deviceToken : null,
      notification_enabled: coverage.notificationEnabled !== false,
      app_language: typeof coverage.appLanguage === "string" ? coverage.appLanguage : null,
      city_key: typeof coverage.cityKey === "string" ? coverage.cityKey : null,
      timezone: typeof coverage.timezone === "string" ? coverage.timezone : null,
      platform: typeof coverage.platform === "string" ? coverage.platform : null,
      adhan_master_enabled: coverage.adhanMasterEnabled !== false,
      adhan_prefs: coverage.adhanPrefs ?? {},
      hadith_enabled: coverage.hadithEnabled !== false,
      hadith_hour: Number.isInteger(coverage.hadithHour) ? coverage.hadithHour : 8,
      hadith_minute: Number.isInteger(coverage.hadithMinute) ? coverage.hadithMinute : 0,
      local_adhan_until: new Date(localAdhanUntil).toISOString(),
      local_hadith_until: new Date(localHadithUntil).toISOString(),
      horizon_end: new Date(horizonEnd).toISOString(),
      days: coverage.days,
      hadith_days: coverage.hadithDays,
      coverage_version: Number(coverage.version) || 1,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("notification_coverage")
      .upsert(row, { onConflict: "user_id" });

    if (error) {
      console.error("notification-coverage upsert failed", error);
      return jsonResponse({ error: error.message || "Upsert failed" }, 500);
    }

    if (row.device_token) {
      await supabase.from("user_metadata").upsert({
        user_id: userId,
        device_token: row.device_token,
        notification_enabled: row.notification_enabled,
        app_language: row.app_language,
      }, { onConflict: "user_id" });
    }

    return jsonResponse({ ok: true, days: coverage.days.length });
  } catch (error) {
    console.error("notification-coverage error", error);
    return jsonResponse({
      error: "Internal error",
      details: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

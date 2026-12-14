import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY");
const CRON_SECRET = Deno.env.get("NOTIFICATION_DISPATCH_SECRET") ?? "";

const ADHAN_SOUND = "barakatullah_salim_18sec.caf";
const GRACE_MS = 3 * 60 * 1000;
const LOOKAHEAD_MS = 60 * 1000;
const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;

type PrayerKey = typeof PRAYERS[number];

interface CoverageDay {
  dateKey: string;
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  isFriday?: boolean;
  titles?: Record<string, string>;
  bodies?: Record<string, string>;
  jummahTitle?: string;
  jummahBody?: string;
}

interface HadithDay {
  dateKey: string;
  fireAtMs: number;
  title: string;
  body: string;
  hadithId: number;
}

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

function authorized(req: Request): boolean {
  if (!CRON_SECRET) return true;
  const header = req.headers.get("authorization") || "";
  return header === `Bearer ${CRON_SECRET}`;
}

function due(fireAtMs: number, localUntilMs: number, horizonEndMs: number, nowMs: number): boolean {
  if (!Number.isFinite(fireAtMs)) return false;
  if (fireAtMs <= localUntilMs) return false;
  if (fireAtMs > horizonEndMs) return false;
  if (fireAtMs > nowMs + LOOKAHEAD_MS) return false;
  if (fireAtMs < nowMs - GRACE_MS) return false;
  return true;
}

async function sendExpo(messages: Record<string, unknown>[]): Promise<number> {
  if (messages.length === 0) return 0;
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(batch),
    });
    if (!response.ok) continue;
    const result = await response.json().catch(() => null) as
      | { data?: Array<{ status?: string }> }
      | null;
    sent += (result?.data || []).filter((item) => item.status === "ok").length;
  }
  return sent;
}

serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }
    if (!authorized(req)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabase = getSupabaseClient();
    const nowMs = Date.now();
    const { data, error } = await supabase
      .from("notification_coverage")
      .select("*")
      .eq("notification_enabled", true)
      .not("device_token", "is", null)
      .gt("horizon_end", new Date(nowMs - GRACE_MS).toISOString())
      .limit(500);

    if (error) {
      return jsonResponse({ error: error.message }, 500);
    }

    const messages: Record<string, unknown>[] = [];
    const claimed: Array<{ user_id: string; event_key: string }> = [];

    for (const row of data || []) {
      const token = String(row.device_token || "").trim();
      if (!token) continue;
      const horizonEndMs = Date.parse(String(row.horizon_end || ""));
      const localAdhanUntilMs = Date.parse(String(row.local_adhan_until || "")) || 0;
      const localHadithUntilMs = Date.parse(String(row.local_hadith_until || "")) || 0;
      const prefs = (row.adhan_prefs || {}) as Record<string, { enabled?: boolean; playSound?: boolean }>;
      const days = Array.isArray(row.days) ? row.days as CoverageDay[] : [];
      const hadithDays = Array.isArray(row.hadith_days) ? row.hadith_days as HadithDay[] : [];

      if (row.adhan_master_enabled !== false) {
        for (const day of days) {
          for (const prayer of PRAYERS) {
            if (prefs[prayer]?.enabled === false) continue;
            const fireAtMs = Number(day[prayer]);
            if (!due(fireAtMs, localAdhanUntilMs, horizonEndMs, nowMs)) continue;
            const eventKey = `adhan:${prayer}:${day.dateKey}`;
            const isJummah = prayer === "dhuhr" && Boolean(day.isFriday);
            const playSound = prefs[prayer]?.playSound !== false;
            messages.push({
              to: token,
              title: isJummah ? (day.jummahTitle || "Jumu'ah") : (day.titles?.[prayer] || "Prayer time"),
              body: isJummah ? (day.jummahBody || "") : (day.bodies?.[prayer] || ""),
              sound: playSound ? ADHAN_SOUND : null,
              priority: "high",
              interruptionLevel: playSound ? "timeSensitive" : "active",
              data: {
                type: "adhan",
                prayer,
                dayKey: day.dateKey,
                playSound,
                isJummah,
                expectedFireAtMs: fireAtMs,
                source: "coverage_push",
              },
            });
            claimed.push({ user_id: row.user_id, event_key: eventKey });
          }
        }
      }

      if (row.hadith_enabled !== false) {
        for (const day of hadithDays) {
          const fireAtMs = Number(day.fireAtMs);
          if (!due(fireAtMs, localHadithUntilMs, horizonEndMs, nowMs)) continue;
          messages.push({
            to: token,
            title: day.title || "Hadith",
            body: day.body || "",
            sound: "default",
            data: {
              type: "ahadith_daily",
              dateKey: day.dateKey,
              hadithId: day.hadithId,
              playSound: true,
              source: "coverage_push",
            },
          });
          claimed.push({ user_id: row.user_id, event_key: `hadith:${day.dateKey}` });
        }
      }
    }

    const fresh: Array<{ user_id: string; event_key: string }> = [];
    const freshMessages: Record<string, unknown>[] = [];
    for (let i = 0; i < claimed.length; i += 1) {
      const item = claimed[i];
      const { error: insertError } = await supabase
        .from("notification_push_log")
        .insert(item);
      if (insertError) continue;
      fresh.push(item);
      freshMessages.push(messages[i]);
    }

    const sent = await sendExpo(freshMessages);

    const cutoff = new Date(nowMs - 100 * 24 * 60 * 60 * 1000).toISOString();
    await supabase.from("notification_push_log").delete().lt("sent_at", cutoff);

    return jsonResponse({
      ok: true,
      scanned: (data || []).length,
      due: claimed.length,
      claimed: fresh.length,
      sent,
    });
  } catch (error) {
    console.error("notification-dispatch error", error);
    return jsonResponse({
      error: "Internal error",
      details: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

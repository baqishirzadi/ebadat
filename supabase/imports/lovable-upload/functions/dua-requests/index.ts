import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL =
  Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SERVICE_ROLE_KEY");

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const RESPONDER_NAMES: Record<string, string> = {
  qari_syed_safiullah_shirzadi: "قاری سید صفی‌الله شیرزادی",
  syed_abdul_baqi_shirzadi: "سیدعبدالباقی شیرزادی",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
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

function normalizeCategory(value: unknown): string {
  return value === "dua" || value === "advice" || value === "personal" || value === "other"
    ? value
    : "other";
}

function normalizeGender(value: unknown): string | null {
  if (value === "male" || value === "female") return value;
  return null;
}

function normalizeLanguage(value: unknown): string | null {
  if (
    value === "dari" ||
    value === "pashto" ||
    value === "english" ||
    value === "turkish" ||
    value === "arabic"
  ) {
    return value;
  }
  return null;
}

/** Shape expected by the mobile duaService client. */
function toClientRow(row: Record<string, unknown>) {
  const status = row.status === "answered"
    ? "replied"
    : row.status === "closed"
    ? "archived"
    : "pending";
  return {
    id: row.id,
    name: null,
    category: row.category ?? null,
    gender: row.gender ?? null,
    responder: row.responder_id ?? null,
    responder_name: row.responder_name ?? null,
    message: row.message ?? null,
    reply: row.response ?? null,
    replied_at: row.answered_at ?? null,
    status,
    created_at: row.created_at ?? null,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || !body.action) {
      return jsonResponse({ error: "Missing action" }, 400);
    }

    const action = String(body.action);
    const supabase = getSupabaseClient();

    if (action === "create") {
      const clientToken = typeof body.client_token === "string"
        ? body.client_token.trim()
        : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!clientToken || !message) {
        return jsonResponse({ error: "Invalid create payload" }, 400);
      }

      const responderId = typeof body.responder === "string" && body.responder
        ? body.responder
        : (typeof body.responder_id === "string" && body.responder_id
          ? body.responder_id
          : null);
      const responderName = responderId
        ? (RESPONDER_NAMES[responderId] ?? responderId)
        : null;
      // Treat missing / null / blank name as anonymous. Never reject null name.
      const hasName = typeof body.name === "string" && body.name.trim().length > 0;

      const insertPayload: Record<string, unknown> = {
        user_id: clientToken,
        category: normalizeCategory(body.category),
        message,
        gender: normalizeGender(body.gender),
        is_anonymous: !hasName,
        status: "pending",
        responder_id: responderId,
        responder_name: responderName,
      };

      const { data, error } = await supabase
        .from("dua_requests")
        .insert(insertPayload)
        .select("*")
        .single();

      if (error) {
        console.error("dua-requests create error:", error);
        return jsonResponse({ error: error.message || "Insert failed" }, 500);
      }

      return jsonResponse({ request: toClientRow(data as Record<string, unknown>) });
    }

    if (action === "list") {
      const clientToken = typeof body.client_token === "string"
        ? body.client_token.trim()
        : "";
      if (!clientToken) {
        return jsonResponse({ error: "Missing client_token" }, 400);
      }

      const { data, error } = await supabase
        .from("dua_requests")
        .select("*")
        .eq("user_id", clientToken)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error("dua-requests list error:", error);
        return jsonResponse({ error: error.message || "Fetch failed" }, 500);
      }

      const requests = (data || []).map((row) =>
        toClientRow(row as Record<string, unknown>)
      );
      return jsonResponse({ requests });
    }

    if (action === "register_push") {
      const clientToken = typeof body.client_token === "string"
        ? body.client_token.trim()
        : "";
      const pushToken = typeof body.push_token === "string"
        ? body.push_token.trim()
        : "";
      if (!clientToken || !pushToken) {
        return jsonResponse({ error: "Missing client_token or push_token" }, 400);
      }

      const payload: Record<string, unknown> = {
        user_id: clientToken,
        device_token: pushToken,
        notification_enabled: true,
      };
      const language = normalizeLanguage(body.app_language ?? body.language);
      if (language) payload.app_language = language;

      const { error } = await supabase
        .from("user_metadata")
        .upsert(payload, { onConflict: "user_id" });

      if (error) {
        console.error("dua-requests register_push error:", error);
        return jsonResponse({ error: error.message || "Metadata update failed" }, 500);
      }

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("dua-requests error:", error);
    return jsonResponse({
      error: "Internal error",
      details: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

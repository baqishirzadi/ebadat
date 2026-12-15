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

const ALLOWED_CATEGORIES = new Set(["dua", "advice", "personal", "other"]);
const ALLOWED_GENDERS = new Set(["male", "female"]);
const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;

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

function normalizeCategory(value: unknown): string | null {
  return typeof value === "string" && ALLOWED_CATEGORIES.has(value) ? value : null;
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

function normalizeResponder(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return RESPONDER_NAMES[value] ? value : null;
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
    client_request_id: row.client_request_id ?? null,
    parent_request_id: row.parent_request_id ?? null,
    thread: Array.isArray(row.thread) ? row.thread : [],
  };
}

function buildThreadTurn(role: "user" | "assistant", text: string) {
  return { role, text, at: new Date().toISOString() };
}

async function findByClientRequestId(
  supabase: ReturnType<typeof getSupabaseClient>,
  clientToken: string,
  clientRequestId: string,
) {
  const { data, error } = await supabase
    .from("dua_requests")
    .select("*")
    .eq("user_id", clientToken)
    .eq("client_request_id", clientRequestId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function enforceRateLimit(
  supabase: ReturnType<typeof getSupabaseClient>,
  clientToken: string,
) {
  const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
  const { count, error } = await supabase
    .from("dua_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", clientToken)
    .gte("created_at", since);
  if (error) throw error;
  if ((count ?? 0) >= RATE_LIMIT_MAX) {
    return false;
  }
  return true;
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
      const clientRequestId = typeof body.client_request_id === "string"
        ? body.client_request_id.trim()
        : "";
      if (!clientToken || !message) {
        return jsonResponse({ error: "Invalid create payload" }, 400);
      }
      if (message.length < MIN_MESSAGE || message.length > MAX_MESSAGE) {
        return jsonResponse({ error: "Invalid message length" }, 400);
      }

      const category = normalizeCategory(body.category);
      const gender = normalizeGender(body.gender);
      const responderId = normalizeResponder(
        body.responder ?? body.responder_id,
      );
      if (!category || !gender || !responderId) {
        return jsonResponse({ error: "Invalid category, gender, or responder" }, 400);
      }

      if (clientRequestId) {
        const existing = await findByClientRequestId(
          supabase,
          clientToken,
          clientRequestId,
        );
        if (existing) {
          return jsonResponse({
            request: toClientRow(existing as Record<string, unknown>),
            idempotent: true,
          });
        }
      }

      const allowed = await enforceRateLimit(supabase, clientToken);
      if (!allowed) {
        return jsonResponse({ error: "rate_limited", message: "DUA_RATE_LIMITED" }, 429);
      }

      const responderName = RESPONDER_NAMES[responderId] ?? responderId;
      // Treat missing / null / blank name as anonymous. Never reject null name.
      const hasName = typeof body.name === "string" && body.name.trim().length > 0;
      const parentRequestId = typeof body.parent_request_id === "string" &&
          body.parent_request_id.trim()
        ? body.parent_request_id.trim()
        : null;

      const insertPayload: Record<string, unknown> = {
        user_id: clientToken,
        category,
        message,
        gender,
        is_anonymous: !hasName,
        status: "pending",
        responder_id: responderId,
        responder_name: responderName,
        thread: [buildThreadTurn("user", message)],
      };
      if (clientRequestId) insertPayload.client_request_id = clientRequestId;
      if (parentRequestId) insertPayload.parent_request_id = parentRequestId;

      const { data, error } = await supabase
        .from("dua_requests")
        .insert(insertPayload)
        .select("*")
        .single();

      if (error) {
        // Unique violation on client_request_id → return the original row.
        if (String(error.code) === "23505" && clientRequestId) {
          const existing = await findByClientRequestId(
            supabase,
            clientToken,
            clientRequestId,
          );
          if (existing) {
            return jsonResponse({
              request: toClientRow(existing as Record<string, unknown>),
              idempotent: true,
            });
          }
        }
        console.error("dua-requests create error:", error);
        return jsonResponse({ error: error.message || "Insert failed" }, 500);
      }

      return jsonResponse({ request: toClientRow(data as Record<string, unknown>) });
    }

    if (action === "follow_up") {
      const clientToken = typeof body.client_token === "string"
        ? body.client_token.trim()
        : "";
      const parentId = typeof body.parent_request_id === "string"
        ? body.parent_request_id.trim()
        : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const clientRequestId = typeof body.client_request_id === "string"
        ? body.client_request_id.trim()
        : "";

      if (!clientToken || !parentId || !message) {
        return jsonResponse({ error: "Invalid follow_up payload" }, 400);
      }
      if (message.length < MIN_MESSAGE || message.length > MAX_MESSAGE) {
        return jsonResponse({ error: "Invalid message length" }, 400);
      }

      if (clientRequestId) {
        const existing = await findByClientRequestId(
          supabase,
          clientToken,
          clientRequestId,
        );
        if (existing) {
          return jsonResponse({
            request: toClientRow(existing as Record<string, unknown>),
            idempotent: true,
          });
        }
      }

      const { data: parent, error: parentError } = await supabase
        .from("dua_requests")
        .select("*")
        .eq("id", parentId)
        .eq("user_id", clientToken)
        .maybeSingle();

      if (parentError) {
        console.error("dua-requests follow_up parent error:", parentError);
        return jsonResponse({ error: parentError.message || "Parent lookup failed" }, 500);
      }
      if (!parent) {
        return jsonResponse({ error: "Parent not found" }, 404);
      }
      if (parent.status !== "answered") {
        return jsonResponse({ error: "Follow-up only allowed on answered requests" }, 400);
      }

      const allowed = await enforceRateLimit(supabase, clientToken);
      if (!allowed) {
        return jsonResponse({ error: "rate_limited", message: "DUA_RATE_LIMITED" }, 429);
      }

      const parentRow = parent as Record<string, unknown>;
      const priorThread = Array.isArray(parentRow.thread) ? parentRow.thread : [];
      const priorUser = typeof parentRow.message === "string" ? parentRow.message : "";
      const priorReply = typeof parentRow.response === "string" ? parentRow.response : "";
      const baseThread = priorThread.length
        ? priorThread
        : [
          ...(priorUser ? [buildThreadTurn("user", priorUser)] : []),
          ...(priorReply ? [buildThreadTurn("assistant", priorReply)] : []),
        ];

      const insertPayload: Record<string, unknown> = {
        user_id: clientToken,
        category: parentRow.category ?? "other",
        message,
        gender: ALLOWED_GENDERS.has(String(parentRow.gender)) ? parentRow.gender : "male",
        is_anonymous: parentRow.is_anonymous !== false,
        status: "pending",
        responder_id: parentRow.responder_id ?? null,
        responder_name: parentRow.responder_name ?? null,
        parent_request_id: parentId,
        thread: [...baseThread, buildThreadTurn("user", message)],
      };
      if (clientRequestId) insertPayload.client_request_id = clientRequestId;

      const { data, error } = await supabase
        .from("dua_requests")
        .insert(insertPayload)
        .select("*")
        .single();

      if (error) {
        if (String(error.code) === "23505" && clientRequestId) {
          const existing = await findByClientRequestId(
            supabase,
            clientToken,
            clientRequestId,
          );
          if (existing) {
            return jsonResponse({
              request: toClientRow(existing as Record<string, unknown>),
              idempotent: true,
            });
          }
        }
        console.error("dua-requests follow_up error:", error);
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

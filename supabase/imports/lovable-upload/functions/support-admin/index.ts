import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY");
const SUPPORT_ADMIN_PIN =
  Deno.env.get("SUPPORT_ADMIN_PIN") ?? Deno.env.get("ADMIN_PIN") ?? "";

function corsHeaders(extra: HeadersInit = {}): Headers {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set(
    "Access-Control-Allow-Headers",
    "authorization, x-client-info, apikey, content-type, x-admin-pin",
  );
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  return headers;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders(),
  });
}

function isAuthorized(pin: string): boolean {
  return !!SUPPORT_ADMIN_PIN && pin === SUPPORT_ADMIN_PIN;
}

function getSupabaseClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase admin secrets");
  }
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405);
  }

  try {
    const pin = req.headers.get("x-admin-pin") || "";
    if (!isAuthorized(pin)) {
      return jsonResponse({ error: "unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({})) as {
      action?: string;
      display_name?: string;
      sort_order?: number;
      id?: number | string;
    };

    const action = typeof body.action === "string" ? body.action.trim() : "";

    if (action === "verify") {
      return jsonResponse({ ok: true });
    }

    const supabase = getSupabaseClient();

    if (action === "add") {
      const cleaned = typeof body.display_name === "string" ? body.display_name.trim() : "";
      if (cleaned.length < 1 || cleaned.length > 80) {
        return jsonResponse({ error: "invalid_display_name" }, 400);
      }
      const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;
      const { data, error } = await supabase
        .from("app_supporters")
        .insert({
          display_name: cleaned,
          sort_order: sortOrder,
          consent_confirmed: true,
          is_published: true,
        })
        .select("id, display_name, sort_order")
        .single();

      if (error || !data) {
        return jsonResponse({ error: error?.message || "add_failed" }, 500);
      }

      return jsonResponse({
        supporter: {
          id: String(data.id),
          display_name: data.display_name,
          sort_order: data.sort_order,
        },
      });
    }

    if (action === "remove") {
      const id = Number(body.id);
      if (!Number.isFinite(id)) {
        return jsonResponse({ error: "invalid_id" }, 400);
      }
      const { error, count } = await supabase
        .from("app_supporters")
        .delete({ count: "exact" })
        .eq("id", id);

      if (error) {
        return jsonResponse({ error: error.message }, 500);
      }

      return jsonResponse({ ok: true, removed: (count ?? 0) > 0 });
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("support-admin error", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : "Internal error",
    }, 500);
  }
});

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY");
const BROADCAST_ADMIN_PIN =
  Deno.env.get("BROADCAST_ADMIN_PIN") ?? Deno.env.get("ADMIN_PIN") ?? "0852";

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
  return !!BROADCAST_ADMIN_PIN && pin === BROADCAST_ADMIN_PIN;
}

function getSupabaseClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase admin secrets");
  }
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function chunk<T>(input: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < input.length; i += size) {
    result.push(input.slice(i, i + size));
  }
  return result;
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
      title?: string;
      body?: string;
    };
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const message = typeof body.body === "string" ? body.body.trim() : "";
    if (!title || !message) {
      return jsonResponse({ error: "title_and_body_required" }, 400);
    }
    if (title.length > 120 || message.length > 500) {
      return jsonResponse({ error: "payload_too_long" }, 400);
    }

    const supabase = getSupabaseClient();
    const { data: tokensData, error: tokensError } = await supabase
      .from("user_metadata")
      .select("device_token")
      .eq("notification_enabled", true)
      .not("device_token", "is", null);

    if (tokensError) {
      return jsonResponse({ error: tokensError.message }, 500);
    }

    const tokens = Array.from(
      new Set(
        (tokensData || [])
          .map((row) => (typeof row?.device_token === "string" ? row.device_token.trim() : ""))
          .filter((token) => token.length > 0),
      ),
    );

    if (tokens.length === 0) {
      return jsonResponse({ ok: true, sent: 0, failed: 0, tokenCount: 0, emptyAudience: true });
    }

    let sent = 0;
    let failed = 0;
    for (const batch of chunk(tokens, 100)) {
      const messages = batch.map((token) => ({
        to: token,
        title,
        body: message,
        sound: "default",
        data: { type: "broadcast" },
      }));

      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(messages),
      });

      if (!response.ok) {
        failed += batch.length;
        continue;
      }

      const result = await response.json().catch(() => null) as
        | { data?: Array<{ status?: string }> }
        | null;
      const tickets = Array.isArray(result?.data) ? result.data : [];
      if (tickets.length === 0) {
        failed += batch.length;
        continue;
      }
      for (const ticket of tickets) {
        if (ticket?.status === "ok") sent += 1;
        else failed += 1;
      }
    }

    return jsonResponse({ ok: true, sent, failed, tokenCount: tokens.length });
  } catch (error) {
    console.error("broadcast-admin error", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : "Internal error",
    }, 500);
  }
});

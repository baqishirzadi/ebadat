import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY");
const ARTICLE_ADMIN_PIN = Deno.env.get("ARTICLE_ADMIN_PIN") ?? "";

function corsHeaders(extra: HeadersInit = {}): Headers {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type, x-admin-pin");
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
  return !!ARTICLE_ADMIN_PIN && pin === ARTICLE_ADMIN_PIN;
}

function getSupabaseClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase admin secrets");
  }

  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function chunk<T>(input: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < input.length; i += size) {
    result.push(input.slice(i, i + size));
  }
  return result;
}

function normalizeBody(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function normalizeBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  return fallback;
}

function getKabulDateKey(value: Date | string = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kabul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function findTodaysArticleNotification(
  supabase: ReturnType<typeof createClient>,
  excludeId?: string,
): Promise<{ id: string; title: string } | null> {
  const todayKey = getKabulDateKey();
  const { data, error } = await supabase
    .from("articles")
    .select("id, title, notification_sent, notification_sent_at")
    .eq("notification_sent", true)
    .not("notification_sent_at", "is", null)
    .order("notification_sent_at", { ascending: false })
    .limit(40);

  if (error) {
    throw new Error(error.message);
  }

  const match = (data || []).find((row) => {
    if (excludeId && row.id === excludeId) return false;
    return getKabulDateKey(row.notification_sent_at) === todayKey;
  });

  return match ? { id: String(match.id), title: String(match.title || "") } : null;
}

async function getNotificationTokens(
  supabase: ReturnType<typeof createClient>,
): Promise<string[]> {
  const pageSize = 1000;
  const tokens: string[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from("user_metadata")
      .select("device_token")
      .eq("notification_enabled", true)
      .not("device_token", "is", null)
      .range(from, to);

    if (error) {
      throw new Error(error.message);
    }

    const rows = data || [];
    for (const entry of rows) {
      const token = typeof entry?.device_token === "string" ? entry.device_token.trim() : "";
      if (token.length > 0) {
        tokens.push(token);
      }
    }

    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return Array.from(new Set(tokens));
}

async function sendExpoBroadcast(params: {
  tokens: string[];
  title: string;
  body: string;
  articleId: string;
  writerName: string;
}): Promise<{ sent: number; failed: number; requestFailed: boolean; emptyAudience: boolean }> {
  const uniqueTokens = Array.from(
    new Set(params.tokens.map((token) => token.trim()).filter((token) => token.length > 0)),
  );

  if (uniqueTokens.length === 0) {
    // Do not burn notification_sent when nobody can receive the push yet.
    return { sent: 0, failed: 0, requestFailed: true, emptyAudience: true };
  }

  let sent = 0;
  let failed = 0;
  let requestFailed = false;

  const batches = chunk(uniqueTokens, 100);
  for (const batch of batches) {
    const messages = batch.map((token) => ({
      to: token,
      title: params.title,
      body: params.body,
      sound: "default",
      priority: "high",
      ttl: 604800,
      data: {
        type: "article_published",
        articleId: params.articleId,
        writerName: params.writerName,
      },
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
      requestFailed = true;
      failed += batch.length;
      continue;
    }

    const result = await response.json().catch(() => null) as
      | { data?: Array<{ status?: string }> }
      | null;

    const tickets = Array.isArray(result?.data) ? result?.data : [];
    if (tickets.length === 0) {
      // Treat as uncertain failure for the full batch.
      failed += batch.length;
      continue;
    }

    for (const ticket of tickets) {
      if (ticket?.status === "ok") {
        sent += 1;
      } else {
        failed += 1;
      }
    }

    if (tickets.length < batch.length) {
      failed += batch.length - tickets.length;
    }
  }

  return { sent, failed, requestFailed, emptyAudience: false };
}

async function markArticleNotificationSent(
  supabase: ReturnType<typeof createClient>,
  id: string,
): Promise<void> {
  await supabase
    .from("articles")
    .update({
      notification_sent: true,
      notification_sent_at: new Date().toISOString(),
    })
    .eq("id", id);
}

async function sendArticlePush(
  supabase: ReturnType<typeof createClient>,
  article: {
    id: string;
    title: string;
    author_name: string;
    notification_sent?: boolean;
  },
): Promise<{
  sent: number;
  failed: number;
  emptyAudience: boolean;
  dailyLimitReached: boolean;
  skipped: boolean;
  requestFailed: boolean;
}> {
  if (article.notification_sent) {
    return {
      sent: 0,
      failed: 0,
      requestFailed: false,
      emptyAudience: false,
      dailyLimitReached: false,
      skipped: true,
    };
  }

  const alreadyToday = await findTodaysArticleNotification(supabase, article.id);
  if (alreadyToday) {
    return {
      sent: 0,
      failed: 0,
      requestFailed: false,
      emptyAudience: false,
      dailyLimitReached: true,
      skipped: false,
    };
  }

  const tokens = await getNotificationTokens(supabase);
  const pushResult = await sendExpoBroadcast({
    tokens,
    title: "مقاله روز رسید",
    body: article.title,
    articleId: article.id,
    writerName: article.author_name,
  });

  if (!pushResult.requestFailed && pushResult.sent > 0) {
    await markArticleNotificationSent(supabase, article.id);
  }

  return {
    sent: pushResult.sent,
    failed: pushResult.failed,
    requestFailed: pushResult.requestFailed,
    emptyAudience: pushResult.emptyAudience,
    dailyLimitReached: false,
    skipped: false,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders() });
  }

  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const action = typeof body?.action === "string" ? body.action : "";

    if (!action) {
      return jsonResponse({ error: "Missing action" }, 400);
    }

    const pinFromHeader = req.headers.get("x-admin-pin") || "";
    const pinFromBody = typeof body?.pin === "string" ? body.pin : "";
    const pin = pinFromHeader || pinFromBody;

    if (action === "verify_pin") {
      return jsonResponse({ ok: isAuthorized(pin) }, isAuthorized(pin) ? 200 : 401);
    }

    if (!isAuthorized(pin)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabase = getSupabaseClient();

    if (action === "list_articles") {
      const { data, error } = await supabase
        .from("articles")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(300);

      if (error) {
        return jsonResponse({ error: error.message }, 500);
      }

      return jsonResponse({ articles: data ?? [] });
    }

    if (action === "create_article") {
      const title = normalizeBody(body?.title);
      const bodyHtml = normalizeBody(body?.body);
      const language = normalizeBody(body?.language);
      const category = normalizeBody(body?.category);
      const authorId = normalizeBody(body?.author_id);
      const authorName = normalizeBody(body?.author_name);

      if (!title || !bodyHtml || !language || !category || !authorId || !authorName) {
        return jsonResponse({ error: "Missing required fields" }, 400);
      }

      const published = normalizeBoolean(body?.published, false);
      const readingTimeEstimate = Number(body?.reading_time_estimate || 1);

      const insertPayload = {
        title,
        body: bodyHtml,
        language,
        category,
        author_id: authorId,
        author_name: authorName,
        published,
        draft: !published,
        published_at: published ? new Date().toISOString() : null,
        reading_time_estimate: Number.isFinite(readingTimeEstimate)
          ? Math.max(1, Math.round(readingTimeEstimate))
          : 1,
        notification_sent: false,
        notification_sent_at: null,
      };

      const { data, error } = await supabase
        .from("articles")
        .insert(insertPayload)
        .select("*")
        .single();

      if (error) {
        return jsonResponse({ error: error.message }, 500);
      }

      return jsonResponse({ article: data });
    }

    if (action === "update_article") {
      const id = normalizeBody(body?.id);
      if (!id) {
        return jsonResponse({ error: "Missing article id" }, 400);
      }

      const updates: Record<string, unknown> = {};
      if (typeof body?.title === "string") updates.title = normalizeBody(body.title);
      if (typeof body?.body === "string") updates.body = normalizeBody(body.body);
      if (typeof body?.language === "string") updates.language = normalizeBody(body.language);
      if (typeof body?.category === "string") updates.category = normalizeBody(body.category);
      if (typeof body?.author_id === "string") updates.author_id = normalizeBody(body.author_id);
      if (typeof body?.author_name === "string") updates.author_name = normalizeBody(body.author_name);
      if (body?.reading_time_estimate != null) {
        const readingTimeEstimate = Number(body.reading_time_estimate);
        if (Number.isFinite(readingTimeEstimate)) {
          updates.reading_time_estimate = Math.max(1, Math.round(readingTimeEstimate));
        }
      }

      const { data, error } = await supabase
        .from("articles")
        .update(updates)
        .eq("id", id)
        .select("*")
        .single();

      if (error) {
        return jsonResponse({ error: error.message }, 500);
      }

      return jsonResponse({ article: data });
    }

    if (action === "delete_article") {
      const id = normalizeBody(body?.id);
      if (!id) {
        return jsonResponse({ error: "Missing article id" }, 400);
      }

      const { error } = await supabase.from("articles").delete().eq("id", id);
      if (error) {
        return jsonResponse({ error: error.message }, 500);
      }

      return jsonResponse({ ok: true });
    }

    if (action === "daily_notification_status") {
      const today = await findTodaysArticleNotification(supabase);
      return jsonResponse({
        dateKey: getKabulDateKey(),
        sentToday: !!today,
        articleId: today?.id ?? null,
        articleTitle: today?.title ?? null,
      });
    }

    if (action === "publish_article") {
      const id = normalizeBody(body?.id);
      if (!id) {
        return jsonResponse({ error: "Missing article id" }, 400);
      }

      const { data: existingArticle, error: existingError } = await supabase
        .from("articles")
        .select("*")
        .eq("id", id)
        .single();

      if (existingError || !existingArticle) {
        return jsonResponse({ error: existingError?.message || "Article not found" }, 404);
      }

      const publishPayload = {
        published: true,
        draft: false,
        published_at: existingArticle.published_at || new Date().toISOString(),
      };

      const { data: publishedArticle, error: publishError } = await supabase
        .from("articles")
        .update(publishPayload)
        .eq("id", id)
        .select("*")
        .single();

      if (publishError || !publishedArticle) {
        return jsonResponse({ error: publishError?.message || "Publish failed" }, 500);
      }

      let pushResult;
      try {
        pushResult = await sendArticlePush(supabase, publishedArticle);
      } catch (error) {
        return jsonResponse({
          published: true,
          sent: 0,
          failed: 0,
          retryRequired: true,
          error: error instanceof Error ? error.message : "Push failed",
        });
      }

      return jsonResponse({
        published: true,
        sent: pushResult.sent,
        failed: pushResult.failed,
        skipped: pushResult.skipped,
        dailyLimitReached: pushResult.dailyLimitReached,
        emptyAudience: pushResult.emptyAudience,
        retryRequired: pushResult.requestFailed || pushResult.emptyAudience ||
          (!pushResult.skipped && !pushResult.dailyLimitReached && pushResult.sent === 0),
      });
    }

    if (action === "retry_article_notification") {
      const id = normalizeBody(body?.id);
      if (!id) {
        return jsonResponse({ error: "Missing article id" }, 400);
      }

      const { data: existingArticle, error: existingError } = await supabase
        .from("articles")
        .select("*")
        .eq("id", id)
        .eq("published", true)
        .maybeSingle();

      if (existingError) {
        return jsonResponse({ error: existingError.message }, 500);
      }
      if (!existingArticle) {
        return jsonResponse({ error: "Article not found" }, 404);
      }

      if (existingArticle.notification_sent) {
        return jsonResponse({
          published: true,
          sent: 0,
          failed: 0,
          skipped: true,
        });
      }

      let pushResult;
      try {
        // Retry still respects the one-article-per-Kabul-day rule.
        pushResult = await sendArticlePush(supabase, existingArticle);
      } catch (error) {
        return jsonResponse({
          published: true,
          sent: 0,
          failed: 0,
          retryRequired: true,
          error: error instanceof Error ? error.message : "Push failed",
        });
      }

      return jsonResponse({
        published: true,
        sent: pushResult.sent,
        failed: pushResult.failed,
        skipped: pushResult.skipped,
        dailyLimitReached: pushResult.dailyLimitReached,
        emptyAudience: pushResult.emptyAudience,
        retryRequired: pushResult.requestFailed || pushResult.emptyAudience ||
          (!pushResult.skipped && !pushResult.dailyLimitReached && pushResult.sent === 0),
      });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("article-admin error", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : "Internal error",
    }, 500);
  }
});

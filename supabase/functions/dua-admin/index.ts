import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const SUPABASE_URL =
  Deno.env.get("SUPABASE_URL") ?? Deno.env.get("SB_URL");
const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SERVICE_ROLE_KEY");
const ADMIN_PIN = Deno.env.get("ADMIN_PIN") ?? "";

const NOTIFY_COPY: Record<string, { title: string; body: string }> = {
  dari: {
    title: "پاسخ به درخواست شما",
    body: "پاسخ به درخواست شما آماده است. برای مشاهده پاسخ، اینجا را بزنید.",
  },
  pashto: {
    title: "ستاسو غوښتنې ته ځواب",
    body: "ستاسو غوښتنې ته ځواب چمتو دی. د لیدو لپاره دلته کېکاږئ.",
  },
  english: {
    title: "Reply to your request",
    body: "A reply to your request is ready. Tap here to read it.",
  },
  turkish: {
    title: "İsteğinize yanıt",
    body: "İsteğinize yanıt hazır. Okumak için buraya dokunun.",
  },
  arabic: {
    title: "رد على طلبك",
    body: "الرد على طلبك جاهز. اضغط هنا لقراءته.",
  },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function requireEnv() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase secrets");
  }
}

function checkPin(req: Request): boolean {
  const pin = req.headers.get("x-admin-pin") || "";
  return Boolean(ADMIN_PIN && pin === ADMIN_PIN);
}

async function supabaseFetch(path: string, init: RequestInit) {
  requireEnv();
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      "apikey": SERVICE_ROLE_KEY!,
      "Authorization": `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}

function notifyCopy(language: unknown): { title: string; body: string } {
  if (typeof language === "string" && language in NOTIFY_COPY) {
    return NOTIFY_COPY[language];
  }
  return NOTIFY_COPY.dari;
}

serve(async (req) => {
  try {
    if (!checkPin(req)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || !body.action) {
      return jsonResponse({ error: "Missing action" }, 400);
    }

    const action = String(body.action);

    if (action === "list") {
      const status = body.status ? String(body.status) : "";
      const statusFilter = status ? `&status=eq.${encodeURIComponent(status)}` : "";
      const res = await supabaseFetch(
        `/rest/v1/dua_requests?order=created_at.desc&limit=200${statusFilter}`,
        { method: "GET" },
      );
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        return jsonResponse({ error: data || "Fetch failed" }, res.status);
      }
      return jsonResponse({ requests: data });
    }

    if (action === "get") {
      const id = body.id;
      if (!id) {
        return jsonResponse({ error: "Missing id" }, 400);
      }
      const res = await supabaseFetch(
        `/rest/v1/dua_requests?id=eq.${encodeURIComponent(id)}&limit=1`,
        { method: "GET" },
      );
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        return jsonResponse({ error: data || "Fetch failed" }, res.status);
      }
      return jsonResponse({ request: data?.[0] ?? null });
    }

    if (action === "update") {
      const id = body.id;
      const responseText = body.response ?? body.reply;
      const reviewerName = body.reviewer_name;
      const reviewerId = body.reviewer_id || null;
      if (!id || !responseText || !reviewerName) {
        return jsonResponse({ error: "Missing id or response" }, 400);
      }

      const answeredAt = new Date().toISOString();
      const replyText = String(responseText);

      // Load current thread so the new assistant reply is appended.
      let nextThread: Array<{ role: string; text: string; at: string }> = [];
      try {
        const currentRes = await supabaseFetch(
          `/rest/v1/dua_requests?id=eq.${encodeURIComponent(id)}&select=message,response,thread&limit=1`,
          { method: "GET" },
        );
        const currentData = await currentRes.json().catch(() => []);
        const current = Array.isArray(currentData) ? currentData[0] : null;
        if (current) {
          const prior = Array.isArray(current.thread) ? current.thread : [];
          if (prior.length) {
            nextThread = [...prior];
          } else {
            if (typeof current.message === "string" && current.message) {
              nextThread.push({
                role: "user",
                text: current.message,
                at: answeredAt,
              });
            }
            if (typeof current.response === "string" && current.response) {
              nextThread.push({
                role: "assistant",
                text: current.response,
                at: answeredAt,
              });
            }
          }
          nextThread.push({ role: "assistant", text: replyText, at: answeredAt });
        }
      } catch (threadError) {
        console.warn("dua-admin: thread load failed", threadError);
      }

      const patchBody: Record<string, unknown> = {
        status: "answered",
        response: replyText,
        reviewer_name: reviewerName,
        reviewer_id: reviewerId,
        answered_at: answeredAt,
      };
      if (nextThread.length) patchBody.thread = nextThread;

      const res = await supabaseFetch(
        `/rest/v1/dua_requests?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(patchBody),
        },
      );
      if (!res.ok) {
        const err = await res.text();
        return jsonResponse({ error: err || "Update failed" }, res.status);
      }

      // Best-effort localized Expo push when an admin answers.
      try {
        const reqRes = await supabaseFetch(
          `/rest/v1/dua_requests?id=eq.${encodeURIComponent(id)}&select=user_id&limit=1`,
          { method: "GET" },
        );
        const reqData = await reqRes.json().catch(() => []);
        const requestRow = Array.isArray(reqData) ? reqData[0] : null;
        const userId: string | undefined = requestRow?.user_id;

        if (!reqRes.ok || !userId) {
          console.warn("dua-admin: could not resolve user_id for notification");
          return jsonResponse({ ok: true });
        }

        const metaRes = await supabaseFetch(
          `/rest/v1/user_metadata?user_id=eq.${encodeURIComponent(userId)}&select=device_token,notification_enabled,app_language&limit=1`,
          { method: "GET" },
        );
        const metaData = await metaRes.json().catch(() => []);
        const metaRow = Array.isArray(metaData) ? metaData[0] : null;
        const deviceToken: string | undefined = metaRow?.device_token;
        const notificationEnabled: boolean =
          metaRow?.notification_enabled !== false;

        if (!metaRes.ok || !deviceToken || !notificationEnabled) {
          console.log(
            "dua-admin: no device token or notifications disabled for user",
            userId,
          );
          return jsonResponse({ ok: true });
        }

        const copy = notifyCopy(metaRow?.app_language);
        const pushRes = await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            to: deviceToken,
            title: copy.title,
            body: copy.body,
            sound: "default",
            priority: "high",
            channelId: "dua-replies",
            ttl: 60 * 60 * 24 * 7,
            data: {
              type: "dua_reply",
              id: String(id),
              // Legacy keys kept for older installed builds.
              requestId: String(id),
              userId,
              // App foreground handler plays sound when this is set / for dua_reply.
              playSound: true,
            },
          }),
        });

        if (!pushRes.ok) {
          const pushErr = await pushRes.text().catch(() => "");
          console.error(
            "dua-admin: Expo push error",
            pushRes.status,
            pushErr?.slice(0, 500),
          );
        } else {
          const result = await pushRes.json().catch(() => null);
          console.log("dua-admin: Expo push result", result);

          // Inspect Expo ticket(s); clear DeviceNotRegistered tokens.
          const tickets = Array.isArray(result?.data)
            ? result.data
            : result?.data
            ? [result.data]
            : [];
          for (const ticket of tickets) {
            const status = ticket?.status;
            const errCode = ticket?.details?.error || ticket?.message;
            if (status === "error") {
              console.error("dua-admin: Expo push ticket error", errCode, ticket);
              if (
                errCode === "DeviceNotRegistered" ||
                errCode === "InvalidCredentials" ||
                /DeviceNotRegistered/i.test(String(errCode || ""))
              ) {
                const clearRes = await supabaseFetch(
                  `/rest/v1/user_metadata?user_id=eq.${encodeURIComponent(userId)}`,
                  {
                    method: "PATCH",
                    headers: { Prefer: "return=minimal" },
                    body: JSON.stringify({ device_token: null }),
                  },
                );
                if (!clearRes.ok) {
                  const clearErr = await clearRes.text().catch(() => "");
                  console.error(
                    "dua-admin: failed to clear dead device_token",
                    clearErr?.slice(0, 300),
                  );
                } else {
                  console.log(
                    "dua-admin: cleared dead device_token for user",
                    userId,
                  );
                }
              }
            }
          }
        }
      } catch (notifyError) {
        console.error("dua-admin: failed to send notification", notifyError);
      }

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("dua-admin error:", error);
    return jsonResponse({ error: "Internal error" }, 500);
  }
});

import { handleCoachRequest } from "../lib/coach.js";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Only POST requests are supported." }, 405);
    }

    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return jsonResponse({ error: "Coach requests must use the app's origin." }, 403);
    }

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 16 * 1024) {
      return jsonResponse({ error: "The coach request is too large." }, 413);
    }

    let body;
    try {
      const requestText = await request.text();
      if (new TextEncoder().encode(requestText).length > 16 * 1024) {
        return jsonResponse({ error: "The coach request is too large." }, 413);
      }
      body = JSON.parse(requestText);
    } catch {
      return jsonResponse({ error: "The coach request must contain valid JSON." }, 400);
    }

    const forwardedFor = request.headers.get("x-forwarded-for") || "";
    const clientIp = forwardedFor.split(",")[0].trim()
      || request.headers.get("x-real-ip")
      || "unknown";
    const result = await handleCoachRequest(body, { clientIp });
    return jsonResponse(result.body, result.status);
  },
};

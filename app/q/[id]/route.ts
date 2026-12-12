import {
  transaction,
  accessible,
  authorized,
  countScan,
  checkPassword,
  passToken,
  assetData,
  readBody,
  sameOrigin,
} from "@/lib/qr-store";
import { qrHTML, contentHTML, pageLinks, downloadable } from "@/lib/qr-page";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const gate = (message = "This QR is password protected.") =>
  qrHTML(
    "Protected QR",
    `<h1>Enter the access password</h1><p>${message}</p><form method="post"><input type="hidden" name="action" value="unlock"><label>Password<input name="password" type="password" minlength="6" maxlength="100" required autocomplete="current-password"></label><button>Open content</button></form>`,
  );
const missing = () =>
  qrHTML(
    "QR unavailable",
    "<h1>This QR is unavailable</h1><p>It may have been paused, expired, or removed by its owner.</p>",
    404,
  );
export async function GET(request: Request, context: Context) {
  const { id } = await context.params;
  if (!/^[a-f\d]{24}$/.test(id)) return missing();
  return transaction(async (db) => {
    const r = db.records.find((r) => r.id === id && r.dynamic);
    if (!r || !accessible(r)) return missing();
    if (!authorized(request, r, db.secret)) return gate();
    const url = new URL(request.url),
      asset = url.searchParams.get("asset"),
      link = url.searchParams.get("link"),
      download = url.searchParams.get("download");
    if (asset) {
      const a = r.assets.find((a) => a.id === asset);
      if (!a) return missing();
      const data = await assetData(asset);
      const headers: Record<string, string> = {
        "Content-Type": a.mime,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
        "Content-Security-Policy": "sandbox; default-src 'none'",
      };
      if (a.mime === "application/pdf")
        headers["Content-Disposition"] = `attachment; filename="document.pdf"`;
      const range = request.headers.get("range");
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        if (!match) return new Response(null, { status: 416 });
        const start = Number(match[1]),
          end = match[2]
            ? Math.min(Number(match[2]), data.length - 1)
            : data.length - 1;
        if (start > end || start >= data.length)
          return new Response(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${data.length}` },
          });
        headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
        headers["Content-Length"] = String(end - start + 1);
        return new Response(new Uint8Array(data.subarray(start, end + 1)), {
          status: 206,
          headers,
        });
      }
      headers["Content-Length"] = String(data.length);
      return new Response(new Uint8Array(data), { headers });
    }
    if (download) return downloadable(r, download) || missing();
    if (link !== null) {
      const links = pageLinks(r),
        index = Number(link);
      if (!Number.isInteger(index) || index < 0 || !links[index])
        return missing();
      r.clicks[String(index)] = (r.clicks[String(index)] || 0) + 1;
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL(links[index].url).href,
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    if (
      request.method !== "HEAD" &&
      !(r.type === "feedback" && url.searchParams.get("sent") === "1")
    )
      countScan(r, request);
    if (r.type === "url")
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL(r.fields.url).href,
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    return qrHTML(
      r.name,
      contentHTML(
        r,
        url.searchParams.get("sent") === "1"
          ? "Thank you. Your feedback was saved."
          : "",
      ),
    );
  });
}
export async function HEAD(request: Request, context: Context) {
  const response = await GET(request, context);
  return new Response(null, {
    status: response.status,
    headers: response.headers,
  });
}
const attempts = new Map<string, { count: number; until: number }>();
export async function POST(request: Request, context: Context) {
  if (!sameOrigin(request))
    return new Response("Cross-origin requests are not allowed.", {
      status: 403,
    });
  const { id } = await context.params;
  if (!/^[a-f\d]{24}$/.test(id)) return missing();
  const now = Date.now();
  for (const [key, value] of attempts)
    if (value.until < now) attempts.delete(key);
  if (attempts.size > 1000)
    return new Response("Please try again later.", { status: 429 });
  const rate = attempts.get(id) || { count: 0, until: now + 60000 };
  if (++rate.count > 20)
    return new Response("Please wait a minute and try again.", { status: 429 });
  attempts.set(id, rate);
  try {
    const form = new URLSearchParams(await readBody(request, 6000));
    return await transaction((db) => {
      const r = db.records.find((r) => r.id === id && r.dynamic);
      if (!r || !accessible(r)) return missing();
      if (form.get("action") === "unlock") {
        const password = form.get("password") || "";
        if (
          password.length > 100 ||
          !r.passwordHash ||
          !checkPassword(password, r.passwordHash)
        )
          return gate("Incorrect password. Please try again.");
        return new Response(null, {
          status: 303,
          headers: {
            Location: `/q/${id}`,
            "Set-Cookie": `qr_${id}=${passToken(r, db.secret)}; Path=/q/${id}; HttpOnly; SameSite=Lax; Max-Age=3600${request.headers.get("x-forwarded-proto") === "https" ? "; Secure" : ""}`,
            "Cache-Control": "no-store",
          },
        });
      }
      if (!authorized(request, r, db.secret)) return gate();
      if (form.get("action") === "feedback" && r.type === "feedback") {
        const rating = Number(form.get("rating")),
          message = form.get("message") || "";
        if (
          !Number.isInteger(rating) ||
          rating < 1 ||
          rating > 5 ||
          message.length > 1000
        )
          return new Response("Invalid feedback.", { status: 400 });
        if (r.feedback.length >= 500)
          return new Response("This feedback form is full.", { status: 429 });
        r.feedback.push({ at: new Date().toISOString(), rating, message });
        return new Response(null, {
          status: 303,
          headers: { Location: `/q/${id}?sent=1`, "Cache-Control": "no-store" },
        });
      }
      return new Response("Invalid action.", { status: 400 });
    });
  } catch {
    return new Response("Unable to process this request.", { status: 400 });
  }
}

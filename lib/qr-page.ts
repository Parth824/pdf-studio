import {
  contactCard,
  calendarFile,
  parseLinks,
  qrPayload,
  qrTypes,
  type QRRecord,
} from "./qr";
export const escapeHTML = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function qrHTML(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHTML(title)} · PDF Studio</title><style>*{box-sizing:border-box}body{margin:0;background:#eef5f1;color:#16342b;font:16px/1.6 system-ui,sans-serif}main{max-width:620px;margin:48px auto;padding:32px;background:white;border:1px solid #dbe8e0;border-radius:24px;box-shadow:0 20px 80px #143a2510}h1{font-size:36px;line-height:1.15;overflow-wrap:anywhere}h2{font-size:20px}p{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#536b61}a,button{display:block;padding:13px 18px;margin:12px 0;border-radius:12px;background:#16734e;color:white;text-decoration:none;text-align:center;font:inherit;border:0;cursor:pointer;overflow-wrap:anywhere}input,textarea,select{font:inherit;padding:12px;border:1px solid #adc4b5;border-radius:9px;display:block;width:100%;margin:8px 0 16px}label{font-weight:600}img,video,audio{width:100%;border-radius:12px;margin:12px 0}img{height:auto}li{padding:14px 0;border-bottom:1px solid #dde9e1;list-style:none}ul{padding:0}code{display:block;text-align:center;font-size:24px;padding:20px;border:2px dashed #559a75}footer{text-align:center;margin-top:32px;color:#6b7e73;font-size:14px}footer a{color:#46745e;background:none}hr{border:0;border-top:1px solid #dbe8e0;margin:24px 0}@media(max-width:650px){main{margin:16px;padding:24px}h1{font-size:30px}}</style></head><body><main>${body}<footer>Shared with PDF Studio · User-created content</footer></main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: http: data:; media-src 'self' https: http:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}
export function pageLinks(r: QRRecord) {
  const f = r.fields;
  const links = f.links ? parseLinks(f.links) : [];
  for (const [key, label] of [
    ["url", "Visit website"],
    ["ios", "Download on the App Store"],
    ["android", "Get it on Google Play"],
    ["media", "Open file / video"],
  ])
    if (f[key]) links.push({ label, url: f[key] });
  return links;
}
export function contentHTML(r: QRRecord, notice = "") {
  const f = r.fields,
    e = escapeHTML,
    root = `/q/${r.id}`;
  let body = `<small>${e(qrTypes.find((t) => t.id === r.type)?.name)}</small><h1>${e(f.title || [f.first, f.last].filter(Boolean).join(" ") || r.name)}</h1>${notice ? `<p role="status">${e(notice)}</p>` : ""}<p>${e(f.description)}</p>`;
  if (r.type === "text") body += `<p>${e(f.text)}</p>`;
  if (r.type === "wifi")
    body += `<h2>${e(f.ssid)}</h2><p>Security: ${e(f.security || "WPA")}<br>Password: ${e(f.password || "None")}</p>`;
  if (r.type === "vcard" || r.type === "vcard-plus")
    body += `<p>${e(f.organization)}<br>${e(f.phone)}<br>${e(f.email)}<br>${e(f.address)}</p><a href="${root}?download=contact">Save contact</a>`;
  if (["email", "sms", "phone", "whatsapp", "location", "gs1"].includes(r.type))
    body += `<a href="${e(qrPayload(r.type, f))}">Open ${e(qrTypes.find((t) => t.id === r.type)?.name)}</a>`;
  if (r.type === "business")
    body += `<p>${e(f.address)}</p><p>${e(f.hours)}</p>${f.phone ? `<a href="tel:${e(f.phone)}">Call ${e(f.phone)}</a>` : ""}${f.email ? `<a href="mailto:${e(f.email)}">Email us</a>` : ""}`;
  if (r.type === "menu")
    body += `<ul>${(f.items || "")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [item, price, description] = line.split("|");
        return `<li><strong>${e(item)}</strong> <span>${e(price)}</span><br><small>${e(description)}</small></li>`;
      })
      .join("")}</ul>`;
  if (r.type === "coupon")
    body += `<h2>${e(f.offer)}</h2><code>${e(f.code)}</code><p>${f.expiry ? `Valid until ${e(f.expiry)}` : ""}</p><p>${e(f.terms)}</p>`;
  if (r.type === "product") body += `<h2>${e(f.price)}</h2>`;
  if (r.type === "landing") body += `<p>${e(f.body)}</p>`;
  if (r.type === "event")
    body += `<p>${e(f.start.replace("T", " "))} UTC — ${e(f.end.replace("T", " "))} UTC</p><p>${e(f.address)}</p><a href="${root}?download=calendar">Add to calendar</a>`;
  if (r.type === "feedback")
    body += `<form method="post"><input type="hidden" name="action" value="feedback"><label>${e(f.question)}<select name="rating" required><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label><label>Comment (optional)<textarea name="message" maxlength="1000"></textarea></label><button>Send feedback</button></form><small>Your rating and comment are stored by the QR owner. Please do not include sensitive personal information.</small>`;
  const media = [
    ...r.assets.map((a) => ({
      url: `${root}?asset=${a.id}`,
      mime: a.mime,
      name: a.name,
    })),
    ...(f.images || "")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((url) => ({ url, mime: "image/", name: "Gallery image" })),
  ];
  for (const m of media) {
    if (m.mime.startsWith("image/"))
      body += `<img src="${e(m.url)}" alt="${e(m.name)}" loading="lazy" referrerpolicy="no-referrer">`;
    else if (m.mime.startsWith("audio/"))
      body += `<audio controls preload="metadata" src="${e(m.url)}"></audio>`;
    else if (m.mime.startsWith("video/"))
      body += `<video controls playsinline preload="metadata" src="${e(m.url)}"></video>`;
    else body += `<a href="${e(m.url)}">Download ${e(m.name)}</a>`;
  }
  if (f.media && r.type === "mp3")
    body += `<audio controls preload="none" src="${e(f.media)}"></audio>`;
  if (f.media && r.type === "video" && /\.mp4(?:[?#]|$)/i.test(f.media))
    body += `<video controls playsinline preload="none" src="${e(f.media)}"></video>`;
  body += pageLinks(r)
    .map(
      (link, i) =>
        `<a href="${root}?link=${i}" rel="noopener noreferrer">${e(link.label)}</a>`,
    )
    .join("");
  return body;
}
export function downloadable(r: QRRecord, kind: string) {
  if (kind === "contact" && ["vcard", "vcard-plus"].includes(r.type))
    return new Response(contactCard(r.fields), {
      headers: {
        "Content-Type": "text/vcard; charset=utf-8",
        "Content-Disposition": "attachment; filename=contact.vcf",
        "Cache-Control": "no-store",
      },
    });
  if (kind === "calendar" && r.type === "event")
    return new Response(calendarFile(r.fields), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": "attachment; filename=event.ics",
        "Cache-Control": "no-store",
      },
    });
  return null;
}

export type QRField = {
  key: string;
  label: string;
  kind?: string;
  required?: boolean;
  placeholder?: string;
};
export type QRType = {
  id: string;
  name: string;
  icon: string;
  description: string;
  group: string;
  hosted?: boolean;
  fields: QRField[];
};
const f = (
  key: string,
  label: string,
  kind = "text",
  required = false,
  placeholder = "",
): QRField => ({ key, label, kind, required, placeholder });
const title = f("title", "Title", "text", true);
const description = f("description", "Description", "textarea");
const url = f("url", "Website URL", "url", true, "https://example.com");
const links = f(
  "links",
  "Links — one Label | https://address per line",
  "textarea",
  true,
  "Website | https://example.com\nInstagram | https://instagram.com/yourname",
);
const contact = [
  f("first", "First name", "text", true),
  f("last", "Last name"),
  f("organization", "Company"),
  f("phone", "Phone number", "tel"),
  f("email", "Email address", "email"),
  f("url", "Website URL", "url"),
  f("address", "Address"),
];
export const qrTypes: QRType[] = [
  {
    id: "url",
    name: "Website",
    icon: "Globe",
    description: "Open any website",
    group: "Essentials",
    fields: [url],
  },
  {
    id: "text",
    name: "Text",
    icon: "Type",
    description: "Share a message",
    group: "Essentials",
    fields: [f("text", "Your text", "textarea", true)],
  },
  {
    id: "wifi",
    name: "Wi-Fi",
    icon: "Wifi",
    description: "Connect without typing",
    group: "Essentials",
    fields: [
      f("ssid", "Network name (SSID)", "text", true),
      f("password", "Network password", "password"),
      f("security", "Security", "security"),
      f("hidden", "Hidden network", "checkbox"),
    ],
  },
  {
    id: "vcard",
    name: "vCard",
    icon: "Contact",
    description: "Save contact details",
    group: "Essentials",
    fields: contact,
  },
  {
    id: "email",
    name: "Email",
    icon: "Mail",
    description: "Start an email",
    group: "Essentials",
    fields: [
      f("email", "Email address", "email", true),
      f("subject", "Subject"),
      f("message", "Message", "textarea"),
    ],
  },
  {
    id: "sms",
    name: "SMS",
    icon: "MessageSquare",
    description: "Compose a text message",
    group: "Essentials",
    fields: [
      f("phone", "Phone number", "tel", true),
      f("message", "Message", "textarea"),
    ],
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    icon: "MessageCircle",
    description: "Start a conversation",
    group: "Essentials",
    fields: [
      f("phone", "Phone with country code", "tel", true, "+919876543210"),
      f("message", "Message", "textarea"),
    ],
  },
  {
    id: "phone",
    name: "Phone",
    icon: "Phone",
    description: "Make a call",
    group: "Essentials",
    fields: [f("phone", "Phone number", "tel", true)],
  },
  {
    id: "location",
    name: "Location",
    icon: "MapPin",
    description: "Find a place on the map",
    group: "Essentials",
    fields: [
      f("latitude", "Latitude", "number", true),
      f("longitude", "Longitude", "number", true),
    ],
  },
  {
    id: "pdf",
    name: "PDF",
    icon: "FileText",
    description: "Share a document",
    group: "Media",
    hosted: true,
    fields: [title, description, f("media", "PDF URL or upload below", "url")],
  },
  {
    id: "images",
    name: "Images",
    icon: "Images",
    description: "Create a photo gallery",
    group: "Media",
    hosted: true,
    fields: [
      title,
      description,
      f("images", "Image URLs — one per line", "textarea"),
    ],
  },
  {
    id: "video",
    name: "Video",
    icon: "Video",
    description: "Watch a video",
    group: "Media",
    hosted: true,
    fields: [
      title,
      description,
      f("media", "Video file or video page URL", "url"),
    ],
  },
  {
    id: "mp3",
    name: "MP3",
    icon: "Music",
    description: "Listen to audio",
    group: "Media",
    hosted: true,
    fields: [
      title,
      description,
      f("media", "Audio file URL or upload below", "url"),
    ],
  },
  {
    id: "links",
    name: "List of links",
    icon: "Link",
    description: "One scan, all your links",
    group: "Business",
    hosted: true,
    fields: [title, description, links],
  },
  {
    id: "social",
    name: "Social networks",
    icon: "Share2",
    description: "Bring your profiles together",
    group: "Business",
    hosted: true,
    fields: [title, description, links],
  },
  {
    id: "business",
    name: "Business",
    icon: "Building2",
    description: "Your digital storefront",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("address", "Address"),
      f("hours", "Opening hours", "textarea"),
      f("phone", "Phone number", "tel"),
      f("email", "Email address", "email"),
      f("url", "Website URL", "url"),
      f("links", "Links — Label | URL", "textarea"),
    ],
  },
  {
    id: "menu",
    name: "Menu",
    icon: "UtensilsCrossed",
    description: "A menu for every table",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f(
        "items",
        "Menu — Item | Price | Description, one per line",
        "textarea",
        true,
      ),
      f("media", "Optional PDF menu URL", "url"),
    ],
  },
  {
    id: "coupon",
    name: "Coupon",
    icon: "Ticket",
    description: "Share a special offer",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("code", "Coupon code", "text", true),
      f("offer", "Offer", "text", true),
      f("expiry", "Offer valid until", "date"),
      f("url", "Redeem website", "url"),
      f("terms", "Terms", "textarea"),
    ],
  },
  {
    id: "product",
    name: "Product",
    icon: "Package",
    description: "Tell your product’s story",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("price", "Price"),
      f("url", "Product website", "url"),
      f("images", "Image URLs — one per line", "textarea"),
    ],
  },
  {
    id: "vcard-plus",
    name: "vCard Plus",
    icon: "UserRound",
    description: "A complete contact page",
    group: "Business",
    hosted: true,
    fields: [
      ...contact,
      description,
      f("links", "Links — Label | URL", "textarea"),
    ],
  },
  {
    id: "apps",
    name: "Apps",
    icon: "Smartphone",
    description: "Link both app stores",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("ios", "Apple App Store URL", "url", true),
      f("android", "Google Play URL", "url", true),
    ],
  },
  {
    id: "landing",
    name: "Landing page",
    icon: "PanelsTopLeft",
    description: "Build a simple mobile page",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("body", "Page content", "textarea", true),
      f("links", "Buttons — Label | URL", "textarea"),
    ],
  },
  {
    id: "event",
    name: "Event",
    icon: "CalendarDays",
    description: "Invite and save the date",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("start", "Starts (UTC)", "datetime-local", true),
      f("end", "Ends (UTC)", "datetime-local", true),
      f("address", "Location"),
      f("url", "Tickets / event website", "url"),
    ],
  },
  {
    id: "feedback",
    name: "Feedback",
    icon: "Star",
    description: "Collect ratings and comments",
    group: "Business",
    hosted: true,
    fields: [
      title,
      description,
      f("question", "Feedback question", "text", true),
    ],
  },
  {
    id: "playlist",
    name: "Playlist",
    icon: "ListMusic",
    description: "Share a collection of music",
    group: "Media",
    hosted: true,
    fields: [title, description, links],
  },
  {
    id: "gs1",
    name: "GS1 Digital Link",
    icon: "ScanBarcode",
    description: "Connect a product identifier",
    group: "Business",
    fields: [
      f("gtin", "GTIN (14 digits)", "text", true),
      f("lot", "Batch / lot (optional)"),
      f("serial", "Serial number (optional)"),
    ],
  },
];
export type QRDesign = {
  foreground: string;
  background: string;
  shape: "square" | "rounded" | "dots";
  frame: string;
  caption: string;
  logo: string;
};
export const defaultDesign: QRDesign = {
  foreground: "#142c27",
  background: "#ffffff",
  shape: "square",
  frame: "none",
  caption: "SCAN ME",
  logo: "",
};
export type QRAsset = {
  id?: string;
  name: string;
  mime: string;
  data?: string;
};
export type QRDraft = {
  type: string;
  name: string;
  folder: string;
  dynamic: boolean;
  fields: Record<string, string>;
  design: QRDesign;
  assets: QRAsset[];
  password?: string;
  expires?: string;
};
export type QRRecord = QRDraft & {
  id: string;
  owner: string;
  baseUrl: string;
  created: string;
  updated: string;
  active: boolean;
  passwordHash?: string;
  scans: number;
  days: Record<string, number>;
  devices: Record<string, number>;
  clicks: Record<string, number>;
  feedback: { at: string; rating: number; message: string }[];
};
export function safeURL(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Enter a complete URL beginning with https:// or http://.");
  }
  if (
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    /[\x00-\x20\\]/.test(value)
  )
    throw new Error("Use an HTTP or HTTPS URL without credentials or spaces.");
  return parsed.href;
}
export function parseLinks(value: string) {
  return value
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((line) => {
      const parts = line.split("|");
      const address =
        parts.length > 1 ? parts.slice(1).join("|").trim() : parts[0].trim();
      return {
        label: (parts.length > 1 ? parts[0].trim() : address).slice(0, 100),
        url: safeURL(address),
      };
    });
}
const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r/g, "");
export function contactCard(fields: Record<string, string>) {
  const x = (key: string) => escapeText(fields[key] || "");
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${x("last")};${x("first")};;;`,
    `FN:${x("first")} ${x("last")}`,
    `ORG:${x("organization")}`,
    `TEL:${x("phone")}`,
    `EMAIL:${x("email")}`,
    `URL:${x("url")}`,
    `ADR:;;${x("address")};;;;`,
    "END:VCARD",
  ].join("\r\n");
}
export function calendarFile(fields: Record<string, string>) {
  const stamp = (value: string) =>
    new Date(value + "Z")
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PDF Studio//QR Event//EN",
    "BEGIN:VEVENT",
    `UID:${encodeURIComponent(fields.title)}-${stamp(fields.start)}@pdfstudio`,
    `DTSTAMP:${stamp(fields.start)}`,
    `DTSTART:${stamp(fields.start)}`,
    `DTEND:${stamp(fields.end)}`,
    `SUMMARY:${escapeText(fields.title)}`,
    `DESCRIPTION:${escapeText(fields.description || "")}`,
    `LOCATION:${escapeText(fields.address || "")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
export function qrPayload(type: string, v: Record<string, string>): string {
  const phone = (v.phone || "").replace(/[\s()-]/g, "");
  switch (type) {
    case "url":
      return safeURL(v.url);
    case "text":
      return v.text;
    case "wifi":
      return `WIFI:T:${v.security || "WPA"};S:${escapeText(v.ssid)};P:${escapeText(v.password || "")};H:${v.hidden === "true"};;`;
    case "vcard":
      return contactCard(v);
    case "email":
      return `mailto:${encodeURIComponent(v.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(v.subject || "")}&body=${encodeURIComponent(v.message || "")}`;
    case "sms":
      return `sms:${phone}?body=${encodeURIComponent(v.message || "")}`;
    case "phone":
      return `tel:${phone}`;
    case "whatsapp":
      return `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(v.message || "")}`;
    case "location":
      return `geo:${Number(v.latitude)},${Number(v.longitude)}`;
    case "gs1":
      return `https://id.gs1.org/01/${v.gtin}${v.lot ? `/10/${encodeURIComponent(v.lot)}` : ""}${v.serial ? `/21/${encodeURIComponent(v.serial)}` : ""}`;
    default:
      throw new Error("Save this content page to create its dynamic QR link.");
  }
}
function luminance(hex: string) {
  const c = hex
    .match(/[a-f\d]{2}/gi)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function validateDraft(d: QRDraft) {
  const type = qrTypes.find((t) => t.id === d.type);
  if (
    !type ||
    !d.fields ||
    typeof d.fields !== "object" ||
    Array.isArray(d.fields)
  )
    throw new Error("Choose a QR content type.");
  if (typeof d.name !== "string" || !d.name.trim() || d.name.length > 100)
    throw new Error("Give your QR a name (up to 100 characters).");
  if (
    typeof d.folder !== "string" ||
    d.folder.length > 60 ||
    typeof d.dynamic !== "boolean"
  )
    throw new Error("Invalid QR settings.");
  if (type.hosted && !d.dynamic)
    throw new Error("Content pages require a dynamic QR.");
  for (const field of type.fields) {
    const value = d.fields[field.key] || "";
    if (typeof value !== "string" || value.length > 4000)
      throw new Error(`${field.label} is too long.`);
    if (field.required && !value.trim())
      throw new Error(`Enter ${field.label.toLowerCase()}.`);
    if (value && field.kind === "url") safeURL(value);
    if (
      value &&
      field.kind === "email" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    )
      throw new Error("Enter a valid email address.");
    if (value && field.kind === "tel" && !/^\+?[\d\s()-]{3,30}$/.test(value))
      throw new Error("Enter a valid phone number.");
  }
  if (d.fields.links) {
    if (parseLinks(d.fields.links).length > 30)
      throw new Error("Use up to 30 links.");
  }
  if (d.fields.images) {
    const images = d.fields.images.split(/\r?\n/).filter(Boolean);
    if (images.length > 6) throw new Error("Use up to six images.");
    images.forEach(safeURL);
  }
  if (!Array.isArray(d.assets) || d.assets.length > 6)
    throw new Error("Use up to six uploaded files.");
  if (
    ["pdf", "video", "mp3"].includes(d.type) &&
    !d.fields.media &&
    !d.assets.length
  )
    throw new Error("Upload a file or enter its URL.");
  if (d.type === "images" && !d.fields.images && !d.assets.length)
    throw new Error("Add at least one image.");
  if (
    d.type === "wifi" &&
    !["WPA", "WEP", "nopass", ""].includes(d.fields.security || "")
  )
    throw new Error("Choose a supported Wi-Fi security type.");
  if (
    d.type === "location" &&
    (!Number.isFinite(Number(d.fields.latitude)) ||
      !Number.isFinite(Number(d.fields.longitude)) ||
      Math.abs(Number(d.fields.latitude)) > 90 ||
      Math.abs(Number(d.fields.longitude)) > 180)
  )
    throw new Error("Enter valid latitude and longitude coordinates.");
  if (
    d.type === "event" &&
    (!Number.isFinite(Date.parse(d.fields.start + "Z")) ||
      !Number.isFinite(Date.parse(d.fields.end + "Z")) ||
      d.fields.end <= d.fields.start)
  )
    throw new Error("The event end must be after its start.");
  if (d.type === "gs1") {
    const digits = d.fields.gtin;
    if (
      !/^\d{14}$/.test(digits) ||
      [...digits].reduce(
        (sum, n, i) => sum + Number(n) * (i % 2 === 0 ? 3 : 1),
        0,
      ) %
        10 !==
        0
    )
      throw new Error("Enter a 14-digit GTIN with a valid check digit.");
  }
  const s = d.design;
  if (
    !s ||
    !/^#[a-f\d]{6}$/i.test(s.foreground) ||
    !/^#[a-f\d]{6}$/i.test(s.background)
  )
    throw new Error("Choose valid QR colors.");
  if (
    luminance(s.background) <= luminance(s.foreground) ||
    (luminance(s.background) + 0.05) / (luminance(s.foreground) + 0.05) < 4.5
  )
    throw new Error(
      "Use a darker QR color and a lighter background with stronger contrast.",
    );
  if (
    !["square", "rounded", "dots"].includes(s.shape) ||
    !["none", "simple", "label"].includes(s.frame) ||
    typeof s.caption !== "string" ||
    s.caption.length > 32
  )
    throw new Error("Invalid QR design.");
  if (
    typeof s.logo !== "string" ||
    (s.logo &&
      (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.logo) ||
        s.logo.length > 300000))
  )
    throw new Error("Use a PNG, JPEG or WebP logo under 200 KB.");
  if (
    d.password &&
    (typeof d.password !== "string" ||
      d.password.length < 6 ||
      d.password.length > 100)
  )
    throw new Error("Access passwords must be 6–100 characters.");
  if (
    d.expires &&
    (!Number.isFinite(Date.parse(d.expires)) ||
      Date.parse(d.expires) <= Date.now())
  )
    throw new Error("Choose a future expiration time.");
  if (!d.dynamic) {
    if (d.password || d.expires)
      throw new Error("Passwords and expiration require a dynamic QR.");
    const payload = qrPayload(d.type, d.fields);
    if (new TextEncoder().encode(payload).length > 1200)
      throw new Error(
        "This content is too long for a clear static QR. Switch to dynamic mode.",
      );
  }
}

import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import {
  validateDraft,
  qrTypes,
  type QRDraft,
  type QRRecord,
  type QRAsset,
} from "./qr";
const directory = path.join(process.cwd(), ".runtime", "qr");
const database = path.join(directory, "records.json");
type DB = { records: QRRecord[]; secret: string };
const state = globalThis as typeof globalThis & { qrQueue?: Promise<unknown> };
export function transaction<T>(fn: (db: DB) => Promise<T> | T): Promise<T> {
  const result = (state.qrQueue || Promise.resolve()).then(async () => {
    await mkdir(directory, { recursive: true });
    let db: DB;
    try {
      db = JSON.parse(await readFile(database, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      db = { records: [], secret: randomBytes(32).toString("hex") };
    }
    const result = await fn(db);
    await writeFile(database + ".tmp", JSON.stringify(db));
    await rename(database + ".tmp", database);
    return result;
  });
  state.qrQueue = result.catch(() => {});
  return result;
}
export function ownerKey(request: Request) {
  const key = request.headers.get("x-qr-key") || "";
  if (!/^[a-f\d]{64}$/.test(key))
    throw new Error("Open your QR workspace or restore its access key.");
  return createHash("sha256").update(key).digest("hex");
}
export function publicRecord(r: QRRecord) {
  const { owner: _owner, passwordHash: _password, ...record } = r;
  return { ...record, protected: !!r.passwordHash };
}
export function passwordHash(value: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(value, salt, 32).toString("hex")}`;
}
export function checkPassword(value: string, hash: string) {
  const [salt, digest] = hash.split(":");
  return timingSafeEqual(
    Buffer.from(digest, "hex"),
    scryptSync(value, salt, 32),
  );
}
export function passToken(r: QRRecord, secret: string) {
  return createHmac("sha256", secret)
    .update(r.id + ":" + r.passwordHash)
    .digest("hex");
}
export function accessible(r: QRRecord) {
  return r.active && (!r.expires || Date.parse(r.expires) > Date.now());
}
export function authorized(request: Request, r: QRRecord, secret: string) {
  if (!r.passwordHash) return true;
  const token = (request.headers.get("cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(`qr_${r.id}=`))
    ?.split("=")[1];
  return !!token && token === passToken(r, secret);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      ["https:", "http:"].includes(url.protocol) &&
      url.origin === origin &&
      url.host === request.headers.get("host")
    );
  } catch {
    return false;
  }
}
export async function readBody(request: Request, limit = 15_000_000) {
  if (!sameOrigin(request))
    throw new Error("Cross-origin requests are not allowed.");
  if (Number(request.headers.get("content-length")) > limit)
    throw new Error("Request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body is missing.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Request is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
export function actualMime(buffer: Buffer): string {
  if (buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255)
    return "image/jpeg";
  if (
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP"
  )
    return "image/webp";
  if (
    buffer.subarray(0, 3).toString() === "ID3" ||
    (buffer[0] === 255 && (buffer[1] & 224) === 224)
  )
    return "audio/mpeg";
  if (buffer.subarray(4, 8).toString() === "ftyp") return "video/mp4";
  throw new Error("Upload a real PNG, JPEG, WebP, PDF, MP3, or MP4 file.");
}
export async function saveRecord(
  db: DB,
  owner: string,
  input: QRDraft,
  origin: string,
  id?: string,
) {
  validateDraft(input);
  const old = id
    ? db.records.find((r) => r.id === id && r.owner === owner)
    : undefined;
  if (id && !old) throw new Error("QR code not found in this workspace.");
  if (
    !old &&
    (db.records.length >= 1000 ||
      db.records.filter((r) => r.owner === owner).length >= 100)
  )
    throw new Error("The QR workspace is full. Delete unused codes first.");
  const allowedFields = new Set(
    qrTypes.find((t) => t.id === input.type)!.fields.map((f) => f.key),
  );
  const fields = Object.fromEntries(
    Object.entries(input.fields).filter(([key]) => allowedFields.has(key)),
  );
  const assets: QRAsset[] = [];
  const newPaths: string[] = [];
  try {
    const { readdir, stat } = await import("node:fs/promises");
    let total = 0;
    const allowedMime: Record<string, string> = {
      pdf: "application/pdf",
      menu: "application/pdf",
      mp3: "audio/mpeg",
      video: "video/mp4",
      images: "image/",
      product: "image/",
    };
    const expected = allowedMime[input.type];
    if (input.assets.length && !expected)
      throw new Error("This QR type does not support file uploads.");
    for (const asset of input.assets) {
      if (asset.id) {
        const existing = old?.assets.find((a) => a.id === asset.id);
        if (!existing) throw new Error("Uploaded file not found.");
        if (
          !existing.mime.startsWith(expected) ||
          assets.some((a) => a.id === existing.id)
        )
          throw new Error("Invalid file selection.");
        total += (await stat(path.join(directory, existing.id!))).size;
        if (total > 10 * 1024 * 1024)
          throw new Error("Uploads must total 10 MB or less.");
        assets.push(existing);
        continue;
      }
      if (
        typeof asset.data !== "string" ||
        !/^data:[a-z0-9.+/-]+;base64,[A-Za-z0-9+/=]+$/.test(asset.data)
      )
        throw new Error("Invalid uploaded file.");
      const data = Buffer.from(asset.data.split(",")[1], "base64");
      total += data.length;
      if (total > 10 * 1024 * 1024)
        throw new Error("Uploads must total 10 MB or less.");
      const mime = actualMime(data);
      if (!mime.startsWith(expected))
        throw new Error("This file does not match the selected QR type.");
      const assetId = randomBytes(16).toString("hex"),
        file = path.join(directory, assetId);
      await writeFile(file, data);
      newPaths.push(file);
      assets.push({
        id: assetId,
        name:
          typeof asset.name === "string" ? asset.name.slice(0, 100) : "File",
        mime,
      });
    }
    // The global quota includes all persisted media; inputs remain bounded per job.
    let bytes = 0;
    for (const entry of await readdir(directory)) {
      if (/^[a-f\d]{32}$/.test(entry))
        bytes += (await stat(path.join(directory, entry))).size;
    }
    if (bytes > 256 * 1024 * 1024)
      throw new Error(
        "QR upload storage is full. Remove unused uploaded content.",
      );
    const now = new Date().toISOString();
    const record: QRRecord = {
      name: input.name,
      folder: input.folder,
      type: input.type,
      dynamic: input.dynamic,
      design: {
        foreground: input.design.foreground,
        background: input.design.background,
        shape: input.design.shape,
        frame: input.design.frame,
        caption: input.design.caption,
        logo: input.design.logo,
      },
      expires: input.expires || undefined,
      fields,
      assets,
      password: undefined,
      id: old?.id || randomBytes(12).toString("hex"),
      owner,
      baseUrl: old?.dynamic ? old.baseUrl : origin,
      created: old?.created || now,
      updated: now,
      active: old?.active ?? true,
      passwordHash: input.password
        ? passwordHash(input.password)
        : old?.passwordHash,
      scans: old?.scans || 0,
      days: old?.days || {},
      devices: old?.devices || {},
      clicks: old?.clicks || {},
      feedback: old?.feedback || [],
    };
    if (!record.dynamic) record.passwordHash = undefined;
    if (old) {
      db.records[db.records.indexOf(old)] = record;
      for (const a of old.assets)
        if (!assets.some((b) => a.id === b.id))
          await unlink(path.join(directory, a.id!)).catch(() => {});
    } else db.records.push(record);
    return publicRecord(record);
  } catch (error) {
    for (const file of newPaths) await unlink(file).catch(() => {});
    throw error;
  }
}
export async function assetData(id: string) {
  if (!/^[a-f\d]{32}$/.test(id)) throw new Error("File not found.");
  return readFile(path.join(directory, id));
}
export async function deleteRecord(db: DB, r: QRRecord) {
  db.records = db.records.filter((x) => x.id !== r.id);
  for (const asset of r.assets)
    await unlink(path.join(directory, asset.id!)).catch(() => {});
}
export function countScan(r: QRRecord, request: Request) {
  const day = new Date().toISOString().slice(0, 10),
    ua = request.headers.get("user-agent") || "";
  const device = /android/i.test(ua)
    ? "Android"
    : /iphone|ipad/i.test(ua)
      ? "iOS"
      : /windows/i.test(ua)
        ? "Windows"
        : /macintosh/i.test(ua)
          ? "macOS"
          : /linux/i.test(ua)
            ? "Linux"
            : "Other";
  r.scans++;
  r.days[day] = (r.days[day] || 0) + 1;
  r.devices[device] = (r.devices[device] || 0) + 1;
  const days = Object.keys(r.days).sort();
  for (const day of days.slice(0, Math.max(0, days.length - 366)))
    delete r.days[day];
}

import {
  ownerKey,
  publicRecord,
  transaction,
  saveRecord,
  readBody,
  deleteRecord,
  sameOrigin,
} from "@/lib/qr-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  try {
    const owner = ownerKey(request);
    return await transaction((db) =>
      json({
        records: db.records.filter((r) => r.owner === owner).map(publicRecord),
      }),
    );
  } catch {
    return json({ error: "Your QR workspace key is missing or invalid." }, 401);
  }
}
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  try {
    const owner = ownerKey(request),
      body = JSON.parse(await readBody(request));
    const forwarded = request.headers.get("x-forwarded-proto");
    const scheme = forwarded === "https" ? "https" : "http";
    const origin =
      request.headers.get("origin") ||
      `${scheme}://${request.headers.get("host")}`;
    return await transaction(async (db) => {
      if (body.action === "save")
        return json({
          record: await saveRecord(db, owner, body.draft, origin, body.id),
        });
      const record = db.records.find(
        (r) => r.id === body.id && r.owner === owner,
      );
      if (!record) return json({ error: "QR code not found." }, 404);
      if (body.action === "delete") {
        await deleteRecord(db, record);
        return json({ ok: true });
      }
      if (body.action === "toggle") record.active = !record.active;
      else if (body.action === "reissue" && record.dynamic)
        record.baseUrl = origin;
      else if (body.action === "reset") {
        record.scans = 0;
        record.days = {};
        record.devices = {};
        record.clicks = {};
      } else if (body.action === "remove-password")
        record.passwordHash = undefined;
      else return json({ error: "Unknown QR action." }, 400);
      record.updated = new Date().toISOString();
      return json({ record: publicRecord(record) });
    });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "Unable to save QR code.",
      },
      400,
    );
  }
}

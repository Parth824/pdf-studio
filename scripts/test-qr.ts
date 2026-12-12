import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";
import jsQR from "jsqr";
import {
  qrTypes,
  defaultDesign,
  validateDraft,
  qrPayload,
  calendarFile,
  contactCard,
  type QRDraft,
} from "../lib/qr";
import { qrSVG, parseCSV } from "../lib/qr-render";
const root = process.env.TEST_URL || "http://127.0.0.1:3000",
  key = randomBytes(32).toString("hex"),
  other = randomBytes(32).toString("hex");
const records: string[] = [];
const checks: string[] = [];
const fields = {
  title: "QR test",
  description: "A useful description",
  url: "https://example.com",
  text: "Hello, QR world! नमस्ते",
  ssid: "Office;Guest",
  password: "pa;ss\\word",
  security: "WPA",
  first: "Test",
  last: "Person",
  organization: "Test Co",
  phone: "+919876543210",
  email: "hello@example.com",
  address: "12 Example Street",
  message: "Hello & welcome",
  subject: "QR test",
  latitude: "22.3",
  longitude: "70.8",
  media: "https://example.com/file.mp4",
  images: "https://example.com/photo.png",
  links: "Website | https://example.com\nOther | https://example.org",
  items: "Coffee | ₹100 | Freshly brewed",
  code: "HELLO20",
  offer: "20% off",
  price: "₹499",
  ios: "https://apps.apple.com",
  android: "https://play.google.com",
  body: "Welcome to our page",
  start: "2027-01-02T10:00",
  end: "2027-01-02T12:00",
  question: "How was your visit?",
  gtin: "09506000134352",
  lot: "batch1",
  serial: "123",
};
const draft = (type: string, dynamic?: boolean): QRDraft => ({
  type,
  name: "Test " + type,
  folder: "Verification",
  dynamic: dynamic ?? !!qrTypes.find((t) => t.id === type)?.hosted,
  fields: { ...fields },
  design: { ...defaultDesign },
  assets: [],
});
async function api(body: unknown, k = key) {
  return fetch(root + "/api/qr", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-qr-key": k,
      Origin: root,
    },
    body: JSON.stringify(body),
  });
}
async function create(d: QRDraft) {
  const response = await api({ action: "save", draft: d });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  records.push(body.record.id);
  return body.record;
}
async function main() {
  mkdirSync("test-output", { recursive: true });
  for (const type of qrTypes) {
    const d = draft(type.id);
    validateDraft(d);
    if (!d.dynamic) {
      const payload = qrPayload(d.type, d.fields);
      const { data, info } = await sharp(
        Buffer.from(qrSVG(payload, d.design, 900)),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const decoded = jsQR(
        new Uint8ClampedArray(data),
        info.width,
        info.height,
      );
      assert.equal(decoded?.data, payload, `Decode ${type.id}`);
    }
  }
  for (const shape of ["square", "rounded", "dots"] as const) {
    const logo = (
      await sharp({
        create: { width: 32, height: 32, channels: 3, background: "#13734f" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
    const design = {
      ...defaultDesign,
      shape,
      frame: "label",
      caption: "SCAN ME",
      logo: "data:image/png;base64," + logo,
    };
    const { data, info } = await sharp(
      Buffer.from(qrSVG("https://example.com/design-test", design, 1024)),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(
      jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
      "https://example.com/design-test",
      `Logo/frame ${shape}`,
    );
  }
  checks.push(
    "All static payloads decode; all patterns with logo/frame decode",
  );
  assert.throws(() =>
    validateDraft({ ...draft("url"), fields: { url: "javascript:alert(1)" } }),
  );
  assert.throws(() =>
    validateDraft({
      ...draft("location"),
      fields: { latitude: "95", longitude: "70" },
    }),
  );
  assert.throws(() =>
    validateDraft({ ...draft("gs1"), fields: { gtin: "09506000134351" } }),
  );
  assert.throws(() =>
    validateDraft({
      ...draft("url"),
      design: { ...defaultDesign, foreground: "#ffffff" },
    }),
  );
  assert.deepEqual(parseCSV('name,type,text\r\n"A, B",text,"Hello\nworld"'), [
    ["name", "type", "text"],
    ["A, B", "text", "Hello\nworld"],
  ]);
  assert.throws(() => parseCSV('name,"bad'));
  assert.ok(calendarFile(fields).includes("DTSTART:20270102T100000Z"));
  assert.ok(
    contactCard({ ...fields, first: "Name\nINJECT" }).includes("Name\\nINJECT"),
  );
  checks.push(
    "Unsafe input, GTIN, contrast, calendar/contact and CSV validation",
  );
  for (const type of qrTypes) {
    const r = await create(draft(type.id, true));
    const response = await fetch(`${root}/q/${r.id}`, { redirect: "manual" });
    assert.equal(response.status, type.id === "url" ? 302 : 200, type.id);
    if (type.id !== "url")
      assert.ok((await response.text()).includes("PDF Studio"));
  }
  checks.push("All 26 dynamic content types save and open");
  const r = await create({
    ...draft("url", true),
    fields: { url: "https://example.com/one" },
  });
  assert.equal((await api({ action: "toggle", id: r.id }, other)).status, 404);
  assert.equal((await fetch(root + "/api/qr")).status, 401);
  assert.equal(
    (
      await fetch(root + "/api/qr", { headers: { "x-qr-key": other } }).then(
        (r) => r.json(),
      )
    ).records.length,
    0,
  );
  const edited = await api({
    action: "save",
    id: r.id,
    draft: { ...r, fields: { url: "https://example.com/two" } },
  });
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).record.id, r.id);
  const redir = await fetch(`${root}/q/${r.id}`, { redirect: "manual" });
  assert.equal(redir.headers.get("location"), "https://example.com/two");
  await api({ action: "toggle", id: r.id });
  assert.equal((await fetch(`${root}/q/${r.id}`)).status, 404);
  await api({ action: "toggle", id: r.id });
  assert.equal(
    (await fetch(`${root}/q/${r.id}`, { redirect: "manual" })).status,
    302,
  );
  checks.push(
    "Stable editable links, pause/reactivate and workspace isolation",
  );
  const png = await sharp({
    create: { width: 30, height: 30, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const protectedRecord = await create({
    ...draft("images", true),
    fields: { title: "Secret gallery" },
    password: "testing123",
    assets: [
      {
        name: "test.png",
        mime: "image/png",
        data: "data:image/png;base64," + png.toString("base64"),
      },
    ],
  });
  const assetURL = `${root}/q/${protectedRecord.id}?asset=${protectedRecord.assets[0].id}`;
  assert.ok(
    (await fetch(assetURL).then((r) => r.text())).includes("access password"),
  );
  const unlock = await fetch(`${root}/q/${protectedRecord.id}`, {
    method: "POST",
    headers: {
      Origin: root,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "action=unlock&password=testing123",
    redirect: "manual",
  });
  assert.equal(unlock.status, 303);
  const cookie = unlock.headers.get("set-cookie")!.split(";")[0];
  const asset = await fetch(assetURL, { headers: { Cookie: cookie } });
  assert.equal(asset.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()), png);
  const range = await fetch(assetURL, {
    headers: { Cookie: cookie, Range: "bytes=0-7" },
  });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 8);
  const bad = await api({
    action: "save",
    draft: {
      ...draft("images", true),
      assets: [
        {
          name: "bad.png",
          mime: "image/png",
          data:
            "data:image/png;base64," +
            Buffer.from("<script>alert(1)</script>").toString("base64"),
        },
      ],
    },
  });
  assert.equal(bad.status, 400);
  checks.push(
    "Password-protected pages/files, byte-range downloads and upload type validation",
  );
  const mp4 = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from("ftypisom"),
    Buffer.alloc(12),
  ]);
  const uploaded = await create({
    ...draft("video"),
    fields: { title: "Video upload" },
    assets: [
      {
        name: "sample.mp4",
        mime: "video/mp4",
        data: "data:video/mp4;base64," + mp4.toString("base64"),
      },
    ],
  });
  const videoResponse = await fetch(
    root + "/q/" + uploaded.id + "?asset=" + uploaded.assets[0].id,
  );
  assert.equal(videoResponse.headers.get("content-type"), "video/mp4");
  assert.deepEqual(Buffer.from(await videoResponse.arrayBuffer()), mp4);
  assert.equal(
    (await api({ action: "reissue", id: uploaded.id }, other)).status,
    404,
  );
  assert.equal(
    (await (await api({ action: "reissue", id: uploaded.id })).json()).record
      .baseUrl,
    root,
  );
  checks.push("MP4 upload and workspace-controlled address replacement");
  const feedback = await create(draft("feedback"));
  await fetch(`${root}/q/${feedback.id}`);
  const sent = await fetch(`${root}/q/${feedback.id}`, {
    method: "POST",
    headers: {
      Origin: root,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "action=feedback&rating=5&message=Great",
    redirect: "manual",
  });
  assert.equal(sent.status, 303);
  const linksRecord = await create(draft("links"));
  const click = await fetch(`${root}/q/${linksRecord.id}?link=0`, {
    redirect: "manual",
  });
  assert.equal(click.headers.get("location"), "https://example.com/");
  const list = await fetch(root + "/api/qr", {
    headers: { "x-qr-key": key },
  }).then((r) => r.json());
  assert.equal(
    list.records.find((x: any) => x.id === feedback.id).feedback[0].message,
    "Great",
  );
  assert.equal(
    list.records.find((x: any) => x.id === linksRecord.id).clicks["0"],
    1,
  );
  assert.equal(list.records.find((x: any) => x.id === feedback.id).scans, 1);
  assert.equal(
    (
      await fetch(root + "/api/qr", {
        method: "POST",
        headers: { Origin: "https://unrelated.example", "x-qr-key": key },
        body: "{}",
      })
    ).status,
    403,
  );
  checks.push(
    "Feedback, visit/device/click analytics and cross-origin rejection",
  );
  writeFileSync(
    "test-output/qr-results.json",
    JSON.stringify({ passed: true, checks }, null, 2),
  );
  console.log(JSON.stringify({ passed: true, checks }, null, 2));
}
main()
  .finally(async () => {
    for (const id of records) await api({ action: "delete", id });
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

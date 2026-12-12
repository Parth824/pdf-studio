import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import JSZip from "jszip";
const root = process.env.TEST_URL || "http://127.0.0.1:3000",
  key = randomBytes(32).toString("hex");
mkdirSync("test-output", { recursive: true });
const executablePath = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
const browser = await chromium.launch({ headless: true, executablePath });
const errors = [];
try {
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(
    (key) => localStorage.setItem("pdf-studio-qr-key", key),
    key,
  );
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(root + "/qr-generator", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "All types", exact: true }).click();
  assert.equal(await page.locator(".qr-types button").count(), 26);
  await page.getByRole("button", { name: "Essentials", exact: true }).click();
  await page.getByLabel("QR name", { exact: true }).fill("Browser QR test");
  await page
    .getByLabel("Website URL", { exact: false })
    .fill("https://example.com/browser");
  await page.getByRole("img", { name: "Your generated QR code" }).waitFor();
  await page.getByRole("button", { name: "Save QR code", exact: true }).click();
  await page
    .getByText("QR saved. Your downloads are ready.", { exact: true })
    .waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-output/qr-desktop.png", fullPage: true });
  for (const format of ["png", "svg", "jpg", "webp", "pdf"]) {
    await page.getByLabel("File format", { exact: true }).selectOption(format);
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Download " + format.toUpperCase(),
        exact: true,
      })
      .click();
    const download = await pending;
    await download.saveAs("test-output/qr-browser." + format);
  }
  const png = PNG.sync.read(readFileSync("test-output/qr-browser.png"));
  assert.equal(
    jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
    "https://example.com/browser",
  );
  assert.ok(
    readFileSync("test-output/qr-browser.svg", "utf8").includes("<svg"),
  );
  assert.equal(
    readFileSync("test-output/qr-browser.jpg").subarray(0, 2).toString("hex"),
    "ffd8",
  );
  assert.equal(
    readFileSync("test-output/qr-browser.webp").subarray(8, 12).toString(),
    "WEBP",
  );
  assert.equal(
    readFileSync("test-output/qr-browser.pdf").subarray(0, 5).toString(),
    "%PDF-",
  );
  await page.getByLabel("Dynamic QR", { exact: false }).check();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByText("QR saved. Your downloads are ready.", { exact: true })
    .waitFor();
  const link = await page
    .getByRole("link", { name: "Open content page" })
    .getAttribute("href");
  assert.equal(
    (await fetch(link, { redirect: "manual" })).headers.get("location"),
    "https://example.com/browser",
  );
  await page
    .getByLabel("Website URL", { exact: false })
    .fill("https://example.com/edited");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByText("QR saved. Your downloads are ready.", { exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("link", { name: "Open content page" })
      .getAttribute("href"),
    link,
  );
  assert.equal(
    (await fetch(link, { redirect: "manual" })).headers.get("location"),
    "https://example.com/edited",
  );
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "QR overflow " + width,
    );
    await page.screenshot({
      path: `test-output/qr-mobile-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: /My QR codes/ }).click();
  await page
    .getByRole("heading", { name: "Browser QR test", exact: true })
    .waitFor();
  const libraryZip = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download shown as ZIP", exact: true })
    .click();
  await (await libraryZip).saveAs("test-output/qr-library.zip");
  assert.equal(
    Object.keys(
      (await JSZip.loadAsync(readFileSync("test-output/qr-library.zip"))).files,
    ).length,
    1,
  );
  await page
    .getByRole("button", { name: "Statistics Browser QR test", exact: true })
    .click();
  await page.getByRole("dialog", { name: "QR statistics" }).waitFor();
  await page.waitForFunction(
    () => document.querySelector(".qr-stat-total strong")?.textContent === "2",
  );
  const statsDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  await (await statsDownload).saveAs("test-output/qr-statistics.csv");
  await page.getByRole("button", { name: "Close statistics" }).click();
  await page
    .getByRole("button", { name: "Pause Browser QR test", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Activate Browser QR test", exact: true })
    .waitFor();
  assert.equal((await fetch(link)).status, 404);
  await page
    .getByRole("button", { name: "Activate Browser QR test", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Pause Browser QR test", exact: true })
    .waitFor();
  await page.screenshot({ path: "test-output/qr-library.png", fullPage: true });
  await page.getByRole("button", { name: "Bulk create", exact: true }).click();
  await page
    .getByLabel("Bulk CSV content")
    .fill(
      "name,type,url,text\nFirst,url,https://example.com/bulk\nSecond,text,,Hello bulk",
    );
  const pendingZip = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Create & download ZIP", exact: true })
    .click();
  await (await pendingZip).saveAs("test-output/qr-bulk.zip");
  const zip = await JSZip.loadAsync(readFileSync("test-output/qr-bulk.zip"));
  assert.equal(Object.keys(zip.files).length, 2);
  await page
    .getByRole("button", { name: "Create QR code", exact: true })
    .click();
  await page.getByLabel("QR color", { exact: true }).fill("#ffffff");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.locator(".qr-alert.error").waitFor();
  assert.ok(
    (await page.locator(".qr-alert.error").textContent()).includes("contrast"),
  );
  assert.deepEqual(errors, []);
  const result = {
    passed: true,
    checks: [
      "26 type choices",
      "PNG decoded to correct URL",
      "PNG/SVG/JPG/WebP/PDF exports",
      "Save and stable dynamic edit",
      "Visit stats and CSV export",
      "Pause/reactivate",
      "Bulk CSV to ZIP",
      "320/390/768px layouts",
      "Invalid contrast rejected",
      "No browser errors",
    ],
  };
  writeFileSync(
    "test-output/qr-browser-results.json",
    JSON.stringify(result, null, 2),
  );
  console.log(result);
} finally {
  await browser.close();
  const data = await fetch(root + "/api/qr", { headers: { "x-qr-key": key } })
    .then((r) => r.json())
    .catch(() => ({ records: [] }));
  for (const r of data.records || [])
    await fetch(root + "/api/qr", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-qr-key": key },
      body: JSON.stringify({ action: "delete", id: r.id }),
    });
}

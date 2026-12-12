import QRCode from "qrcode";
import type { QRDesign } from "./qr";
const xml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
export function qrSVG(payload: string, design: QRDesign, width = 1024) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "H" });
  const n = qr.modules.size,
    margin = design.frame === "none" ? 4 : 6,
    size = n + margin * 2;
  const extra = design.frame === "label" ? 8 : 0;
  let body = `<rect width="${size}" height="${size + extra}" fill="${design.background}"/>`;
  if (design.frame !== "none")
    body += `<rect x=".6" y=".6" width="${size - 1.2}" height="${size + extra - 1.2}" rx="2" fill="none" stroke="${design.foreground}" stroke-width=".8"/>`;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.modules.get(r, c)) {
        const x = c + margin,
          y = r + margin;
        const finder =
          (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8);
        body +=
          design.shape === "dots" && !finder
            ? `<circle cx="${x + 0.5}" cy="${y + 0.5}" r=".49" fill="${design.foreground}"/>`
            : `<rect x="${x}" y="${y}" width="1" height="1"${design.shape === "rounded" && !finder ? ' rx=".23"' : ""} fill="${design.foreground}"/>`;
      }
  if (design.logo) {
    const edge = Math.max(3, Math.floor(n * 0.15));
    const start = (size - edge) / 2;
    body += `<rect x="${start - 0.5}" y="${start - 0.5}" width="${edge + 1}" height="${edge + 1}" fill="${design.background}"/><image href="${design.logo}" x="${start}" y="${start}" width="${edge}" height="${edge}"/>`;
  }
  if (extra)
    body += `<text x="${size / 2}" y="${size + 3}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${Math.min(3.5, ((size - 8) / Math.max(1, design.caption.length)) * 1.5)}" font-weight="700" fill="${design.foreground}">${xml(design.caption)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" width="${width}" height="${Math.round((width * (size + extra)) / size)}" viewBox="0 0 ${size} ${size + extra}">${body}</svg>`;
}
export async function qrCanvas(
  payload: string,
  design: QRDesign,
  width = 1024,
) {
  const svg = qrSVG(payload, design, width),
    url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export async function qrDownload(
  payload: string,
  design: QRDesign,
  name: string,
  format: string,
  size: number,
) {
  const filename = name.replace(/[^a-z0-9_-]/gi, "-").slice(0, 80) || "qr-code";
  if (format === "svg")
    return downloadBlob(
      new Blob([qrSVG(payload, design, size)], { type: "image/svg+xml" }),
      filename + ".svg",
    );
  const canvas = await qrCanvas(payload, design, size);
  if (format === "pdf") {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF();
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      30,
      30,
      150,
      (150 * canvas.height) / canvas.width,
    );
    pdf.save(filename + ".pdf");
    return;
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(
      resolve,
      "image/" + (format === "jpg" ? "jpeg" : format),
      0.96,
    ),
  );
  if (!blob) throw new Error("Unable to export this image.");
  downloadBlob(blob, filename + "." + format);
}
export function parseCSV(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (quoted || !value) quoted = !quoted;
      else throw new Error("Invalid CSV quotation.");
    } else if (c === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(value);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else value += c;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  row.push(value);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

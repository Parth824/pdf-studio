"use client";
import { useEffect, useState } from "react";
import {
  QrCode,
  Download,
  Plus,
  Search,
  Check,
  Copy,
  Trash2,
  Pencil,
  Folder,
  BarChart3,
  Pause,
  Play,
  X,
  ShieldCheck,
  Palette,
  Upload,
  Layers,
  Link2,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import Header from "./Header";
import Footer from "./Footer";
import Icon from "./Icon";
import {
  qrTypes,
  defaultDesign,
  validateDraft,
  qrPayload,
  type QRDraft,
  type QRRecord,
  type QRDesign,
} from "@/lib/qr";
import { qrSVG, qrDownload, downloadBlob, parseCSV } from "@/lib/qr-render";
type RecordView = Omit<QRRecord, "owner" | "passwordHash"> & {
  protected: boolean;
};
const blank = (type = "url"): QRDraft => ({
  type,
  name: "My QR code",
  folder: "",
  dynamic: !!qrTypes.find((t) => t.id === type)?.hosted,
  fields: { security: "WPA" },
  design: { ...defaultDesign },
  assets: [],
});
const keyName = "pdf-studio-qr-key";
const csvCell = (value: unknown) =>
  '"' +
  String(value ?? "")
    .replace(/^[=+@-]/, "'$&")
    .replace(/"/g, '""') +
  '"';
const fileData = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Unable to read the selected file."));
    reader.readAsDataURL(file);
  });
export default function QRStudio() {
  const [tab, setTab] = useState("create"),
    [draft, setDraft] = useState<QRDraft>(blank()),
    [id, setId] = useState<string>(),
    [records, setRecords] = useState<RecordView[]>([]),
    [key, setKey] = useState(""),
    [origin, setOrigin] = useState(""),
    [group, setGroup] = useState("Essentials"),
    [query, setQuery] = useState(""),
    [folder, setFolder] = useState("All folders"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [svg, setSVG] = useState(""),
    [payload, setPayload] = useState(""),
    [format, setFormat] = useState("png"),
    [size, setSize] = useState(1024),
    [stats, setStats] = useState<RecordView>(),
    [bulk, setBulk] = useState(
      "name,type,url\nMy website,url,https://example.com",
    ),
    [bulkDynamic, setBulkDynamic] = useState(false),
    [templates, setTemplates] = useState<{ name: string; design: QRDesign }[]>(
      [],
    ),
    [templateName, setTemplateName] = useState(""),
    [manageKey, setManageKey] = useState(false),
    [restoreKey, setRestoreKey] = useState("");
  const type = qrTypes.find((t) => t.id === draft.type)!;
  const saved = records.find((r) => r.id === id);
  useEffect(() => {
    setStats((current) =>
      current ? records.find((record) => record.id === current.id) : undefined,
    );
  }, [records]);
  const changed =
    !!saved &&
    (JSON.stringify(saved.fields) !== JSON.stringify(draft.fields) ||
      JSON.stringify(saved.design) !== JSON.stringify(draft.design) ||
      saved.type !== draft.type ||
      saved.dynamic !== draft.dynamic ||
      JSON.stringify(saved.assets) !== JSON.stringify(draft.assets) ||
      saved.name !== draft.name ||
      saved.folder !== draft.folder ||
      !!draft.password ||
      saved.expires !== draft.expires);
  useEffect(() => {
    try {
      let k = localStorage.getItem(keyName);
      if (!k) {
        k = [...crypto.getRandomValues(new Uint8Array(32))]
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("");
        localStorage.setItem(keyName, k);
      }
      setKey(k);
      setOrigin(location.origin);
      setTemplates(
        JSON.parse(localStorage.getItem("pdf-qr-templates") || "[]"),
      );
    } catch {
      setError(
        "Browser storage is unavailable. Enable it to save and manage QR codes.",
      );
    }
  }, []);
  useEffect(() => {
    if (key) void refresh(key);
  }, [key]);
  useEffect(() => {
    try {
      validateDraft(draft);
      const p = draft.dynamic
        ? id
          ? `${saved?.baseUrl || origin}/q/${id}`
          : ""
        : qrPayload(draft.type, draft.fields);
      setPayload(p);
      setSVG(p ? qrSVG(p, draft.design, 600) : "");
    } catch {
      setPayload("");
      setSVG("");
    }
  }, [draft, id, origin, saved?.baseUrl]);
  async function refresh(access = key) {
    try {
      const response = await fetch("/api/qr", {
        headers: { "x-qr-key": access },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setRecords(data.records);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function api(body: unknown) {
    const response = await fetch("/api/qr", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-qr-key": key },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }
  function patch(values: Partial<QRDraft>) {
    setDraft((d) => ({ ...d, ...values }));
    setNotice("");
  }
  function design(values: Partial<QRDesign>) {
    setDraft((d) => ({ ...d, design: { ...d.design, ...values } }));
    setNotice("");
  }
  function choose(type: string) {
    if (type === draft.type) return;
    setDraft({ ...blank(type), design: draft.design });
    setId(undefined);
    setError("");
    setNotice("");
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    validateDraft(draft);
    const data = await api({ action: "save", id, draft });
    setId(data.record.id);
    setDraft({ ...data.record, password: "" });
    await refresh();
    setNotice("QR saved. Your downloads are ready.");
    return data.record as RecordView;
  }
  function edit(r: RecordView, duplicate = false) {
    setGroup(qrTypes.find((t) => t.id === r.type)?.group || "All types");
    setDraft({ ...r, password: "", assets: duplicate ? [] : r.assets });
    setId(duplicate ? undefined : r.id);
    if (duplicate)
      setDraft((d) => ({ ...d, name: `${d.name.slice(0, 90)} copy` }));
    setTab("create");
    setError("");
    setNotice(
      duplicate && r.assets.length
        ? "Upload files again for the duplicate. The original is unchanged."
        : "",
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function action(r: RecordView, action: string) {
    await api({ action, id: r.id });
    await refresh();
    if (action === "delete" && id === r.id) {
      setId(undefined);
      setDraft(blank());
    }
    if (stats?.id === r.id) setStats(undefined);
  }
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files);
    if (
      selected.length > 6 ||
      selected.reduce((n, f) => n + f.size, 0) > 10 * 1024 * 1024
    )
      throw new Error("Choose up to six files, totaling 10 MB or less.");
    const assets = await Promise.all(
      selected.map(async (file) => ({
        name: file.name,
        mime: file.type,
        data: await fileData(file),
      })),
    );
    patch({ assets });
  }
  async function logo(file: File | undefined) {
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    )
      throw new Error("Choose a PNG, JPEG or WebP logo under 2 MB.");
    const image = new Image();
    image.src = await fileData(file);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    const scale = Math.min(160 / image.width, 160 / image.height);
    ctx.drawImage(
      image,
      (160 - image.width * scale) / 2,
      (160 - image.height * scale) / 2,
      image.width * scale,
      image.height * scale,
    );
    design({ logo: canvas.toDataURL("image/png") });
  }
  function exportStats(r: RecordView) {
    const rows = [
      ["Metric", "Value"],
      ["QR name", r.name],
      ["Total visits", r.scans],
      ...Object.entries(r.days).map(([k, v]) => ["Date " + k, v]),
      ...Object.entries(r.devices).map(([k, v]) => ["Device " + k, v]),
      ...Object.entries(r.clicks).map(([k, v]) => [
        "Link " + (Number(k) + 1),
        v,
      ]),
      ["Feedback date", "Rating", "Comment"],
      ...r.feedback.map((f) => [f.at, f.rating, f.message]),
    ];
    downloadBlob(
      new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
      "qr-statistics.csv",
    );
  }
  async function createBulk() {
    if (bulk.length > 200000) throw new Error("Use a CSV under 200 KB.");
    const [headers, ...rows] = parseCSV(bulk.replace(/^\uFEFF/, ""));
    if (!headers || !rows.length || rows.length > 50)
      throw new Error("Use 1–50 CSV rows with a header row.");
    if (!headers.includes("type") || !headers.includes("name"))
      throw new Error(
        "CSV headers must include name and type, followed by content field names.",
      );
    const drafts = rows.map((row, index) => {
      const values = Object.fromEntries(
        headers.map((h, i) => [h.trim(), row[i] || ""]),
      );
      const item = {
        ...blank(values.type),
        name: values.name,
        folder: values.folder || "Bulk",
        fields: values,
        dynamic:
          bulkDynamic || !!qrTypes.find((t) => t.id === values.type)?.hosted,
        design: draft.design,
      };
      try {
        validateDraft(item);
      } catch (e) {
        throw new Error(`CSV row ${index + 2}: ${(e as Error).message}`);
      }
      return item;
    });
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    let completed = 0;
    try {
      for (const item of drafts) {
        let p: string;
        if (item.dynamic) {
          const data = await api({ action: "save", draft: item });
          p = `${data.record.baseUrl}/q/${data.record.id}`;
        } else p = qrPayload(item.type, item.fields);
        zip.file(
          `${String(completed + 1).padStart(2, "0")}-${item.name.replace(/[^a-z0-9_-]/gi, "-").slice(0, 60)}.svg`,
          qrSVG(p, item.design, size),
        );
        completed++;
        setNotice(`Created ${completed} of ${drafts.length} QR codes…`);
      }
      downloadBlob(await zip.generateAsync({ type: "blob" }), "qr-codes.zip");
      setNotice(`Downloaded ${completed} QR codes as SVG files in a ZIP.`);
    } finally {
      await refresh();
    }
  }
  const shown = records.filter(
    (r) =>
      (folder === "All folders" || r.folder === folder) &&
      `${r.name} ${r.type} ${r.folder}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <Header />
      <main className="qr-studio">
        <div className="qr-topline">
          <span>
            <QrCode size={18} /> QR STUDIO
          </span>
          <span className="qr-local">
            <ShieldCheck size={16} /> Made here. Managed by you.
          </span>
        </div>
        <section className="qr-hero">
          <div>
            <h1>
              Small code.
              <br />
              <span>Endless possibilities.</span>
            </h1>
            <p>
              Turn a link, a menu, or your next big idea into a QR code.
              <br className="desktop-break" /> Create it, make it yours, and
              share it anywhere.
            </p>
          </div>
          <div className="qr-hero-badge">
            <QrCode size={40} />
            <div>
              <strong>Scan. Connect. Discover.</strong>
              <span>26 ways to share something good.</span>
            </div>
          </div>
        </section>
        <nav className="qr-tabs" aria-label="QR workspace">
          <button
            className={tab === "create" ? "active" : ""}
            onClick={() => setTab("create")}
          >
            <Plus size={18} />
            Create QR code
          </button>
          <button
            className={tab === "saved" ? "active" : ""}
            onClick={() => {
              setTab("saved");
              void refresh();
            }}
          >
            <Folder size={18} />
            My QR codes <span>{records.length}</span>
          </button>
          <button
            className={tab === "bulk" ? "active" : ""}
            onClick={() => setTab("bulk")}
          >
            <Layers size={18} />
            Bulk create
          </button>
        </nav>
        {error && (
          <div className="qr-alert error" role="alert">
            {error}
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              <X size={18} />
            </button>
          </div>
        )}
        {notice && (
          <div className="qr-alert" role="status">
            <Check size={18} />
            {notice}
          </div>
        )}
        {tab === "create" && (
          <div className="qr-builder">
            <div className="qr-editor">
              <section className="qr-panel">
                <div className="qr-section-title">
                  <span className="qr-step">1</span>
                  <div>
                    <h2>What would you like to share?</h2>
                    <p>Choose a content type to get started.</p>
                  </div>
                </div>
                <div className="qr-type-filters">
                  {["All types", "Essentials", "Media", "Business"].map((g) => (
                    <button
                      key={g}
                      className={group === g ? "active" : ""}
                      onClick={() => setGroup(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <div className="qr-types">
                  {qrTypes
                    .filter((t) => group === "All types" || t.group === group)
                    .map((t) => (
                      <button
                        key={t.id}
                        aria-pressed={draft.type === t.id}
                        className={draft.type === t.id ? "selected" : ""}
                        onClick={() => choose(t.id)}
                      >
                        <Icon name={t.icon} size={23} />
                        <strong>{t.name}</strong>
                        <small>{t.description}</small>
                        {draft.type === t.id && (
                          <Check className="qr-type-check" size={15} />
                        )}
                      </button>
                    ))}
                </div>
              </section>
              <section className="qr-panel">
                <div className="qr-section-title">
                  <span className="qr-step">2</span>
                  <div>
                    <h2>Add your content</h2>
                    <p>{type.name} · Your information, ready to share.</p>
                  </div>
                </div>
                <div className="qr-fields">
                  <label>
                    QR name
                    <input
                      value={draft.name}
                      maxLength={100}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    Folder
                    <input
                      value={draft.folder}
                      maxLength={60}
                      placeholder="e.g. My business"
                      list="qr-folders"
                      onChange={(e) => patch({ folder: e.target.value })}
                    />
                    <datalist id="qr-folders">
                      {[...new Set(records.map((r) => r.folder))]
                        .filter(Boolean)
                        .map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                    </datalist>
                  </label>
                  {type.fields.map((f) => (
                    <label
                      className={f.kind === "textarea" ? "wide" : ""}
                      key={f.key}
                    >
                      {f.label}
                      {f.required && <span className="qr-required"> *</span>}
                      {f.kind === "textarea" ? (
                        <textarea
                          value={draft.fields[f.key] || ""}
                          placeholder={f.placeholder}
                          maxLength={4000}
                          rows={4}
                          onChange={(e) =>
                            patch({
                              fields: {
                                ...draft.fields,
                                [f.key]: e.target.value,
                              },
                            })
                          }
                        />
                      ) : f.kind === "security" ? (
                        <select
                          value={draft.fields.security || "WPA"}
                          onChange={(e) =>
                            patch({
                              fields: {
                                ...draft.fields,
                                security: e.target.value,
                              },
                            })
                          }
                        >
                          <option value="WPA">
                            WPA / WPA2 / WPA3 personal
                          </option>
                          <option value="WEP">WEP</option>
                          <option value="nopass">No password</option>
                        </select>
                      ) : f.kind === "checkbox" ? (
                        <input
                          type="checkbox"
                          checked={draft.fields[f.key] === "true"}
                          onChange={(e) =>
                            patch({
                              fields: {
                                ...draft.fields,
                                [f.key]: String(e.target.checked),
                              },
                            })
                          }
                        />
                      ) : (
                        <input
                          type={f.kind || "text"}
                          step={f.kind === "number" ? "any" : undefined}
                          value={draft.fields[f.key] || ""}
                          placeholder={f.placeholder}
                          maxLength={4000}
                          onChange={(e) =>
                            patch({
                              fields: {
                                ...draft.fields,
                                [f.key]: e.target.value,
                              },
                            })
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
                {["pdf", "images", "video", "mp3", "menu", "product"].includes(
                  draft.type,
                ) && (
                  <div className="qr-upload">
                    <Upload size={22} />
                    <label>
                      Upload{" "}
                      {draft.type === "pdf" || draft.type === "menu"
                        ? "a PDF"
                        : draft.type === "mp3"
                          ? "an MP3"
                          : draft.type === "video"
                            ? "an MP4"
                            : "images"}
                      <input
                        aria-label="Upload content files"
                        type="file"
                        multiple={["images", "product"].includes(draft.type)}
                        accept={
                          draft.type === "pdf" || draft.type === "menu"
                            ? "application/pdf"
                            : draft.type === "mp3"
                              ? "audio/mpeg"
                              : draft.type === "video"
                                ? "video/mp4"
                                : "image/png,image/jpeg,image/webp"
                        }
                        onChange={(e) => void run(() => upload(e.target.files))}
                      />
                    </label>
                    <small>
                      Up to 10 MB total. Saved files stay on this host until you
                      delete the QR.
                    </small>
                    {draft.assets.map((a, i) => (
                      <div className="qr-file" key={i}>
                        <span>{a.name}</span>
                        <button
                          aria-label={`Remove ${a.name}`}
                          onClick={() =>
                            patch({
                              assets: draft.assets.filter((_, n) => n !== i),
                            })
                          }
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="qr-mode">
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.dynamic}
                      disabled={!!type.hosted}
                      onChange={(e) =>
                        patch({
                          dynamic: e.target.checked,
                          password: "",
                          expires: "",
                        })
                      }
                    />
                    <span>
                      <strong>Dynamic QR</strong>
                      <small>
                        Edit content after printing and track visits.{" "}
                        {type.hosted
                          ? "Required for this content page."
                          : "Leave off for a permanent, direct static code."}
                      </small>
                    </span>
                  </label>
                </div>
                {draft.dynamic && (
                  <>
                    <div className="qr-alert subtle">
                      <Link2 size={18} />
                      <span>
                        {origin.includes(".trycloudflare.com")
                          ? "This temporary address expires with the tunnel. Use the permanent website before printing."
                          : /localhost|127\.0\.0\.1/.test(origin)
                            ? "This local address only works on this computer. Use the public website to create a QR for other devices."
                            : "Your QR keeps this website address when you edit it. The computer hosting the content must be online when someone scans it."}
                      </span>
                    </div>
                    <div className="qr-fields">
                      <label>
                        Access password (optional)
                        <input
                          type="password"
                          value={draft.password || ""}
                          placeholder={
                            saved?.protected
                              ? "Leave blank to keep existing password"
                              : "At least 6 characters"
                          }
                          autoComplete="new-password"
                          onChange={(e) => patch({ password: e.target.value })}
                        />
                      </label>
                      <label>
                        Expires (your local time, optional)
                        <input
                          type="datetime-local"
                          value={
                            draft.expires
                              ? new Date(
                                  Date.parse(draft.expires) -
                                    new Date(
                                      draft.expires,
                                    ).getTimezoneOffset() *
                                      60000,
                                )
                                  .toISOString()
                                  .slice(0, 16)
                              : ""
                          }
                          onChange={(e) =>
                            patch({
                              expires: e.target.value
                                ? new Date(e.target.value).toISOString()
                                : "",
                            })
                          }
                        />
                      </label>
                    </div>
                    {saved?.protected && (
                      <button
                        className="qr-text-button"
                        disabled={busy}
                        onClick={() =>
                          void run(() => action(saved, "remove-password"))
                        }
                      >
                        Remove existing access password
                      </button>
                    )}
                  </>
                )}
              </section>
              <section className="qr-panel">
                <div className="qr-section-title">
                  <span className="qr-step">3</span>
                  <div>
                    <h2>Make it yours</h2>
                    <p>A little personality goes a long way.</p>
                  </div>
                  <Palette size={22} />
                </div>
                <div className="qr-fields">
                  <label>
                    QR color
                    <input
                      type="color"
                      value={draft.design.foreground}
                      onChange={(e) => design({ foreground: e.target.value })}
                    />
                  </label>
                  <label>
                    Background color
                    <input
                      type="color"
                      value={draft.design.background}
                      onChange={(e) => design({ background: e.target.value })}
                    />
                  </label>
                  <label>
                    Pattern
                    <select
                      value={draft.design.shape}
                      onChange={(e) =>
                        design({ shape: e.target.value as QRDesign["shape"] })
                      }
                    >
                      <option value="square">Classic squares</option>
                      <option value="rounded">Soft corners</option>
                      <option value="dots">Dots</option>
                    </select>
                  </label>
                  <label>
                    Frame
                    <select
                      value={draft.design.frame}
                      onChange={(e) => design({ frame: e.target.value })}
                    >
                      <option value="none">Clean / no frame</option>
                      <option value="simple">Outline</option>
                      <option value="label">Outline with caption</option>
                    </select>
                  </label>
                  {draft.design.frame === "label" && (
                    <label className="wide">
                      Frame caption
                      <input
                        value={draft.design.caption}
                        maxLength={32}
                        onChange={(e) => design({ caption: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="wide">
                    Center logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        void run(() => logo(e.target.files?.[0]))
                      }
                    />
                  </label>
                </div>
                {draft.design.logo && (
                  <button
                    className="qr-text-button"
                    onClick={() => design({ logo: "" })}
                  >
                    Remove logo
                  </button>
                )}
                <p className="qr-help">
                  High error correction and a clear border are included. Always
                  test your printed QR with a phone camera.
                </p>
                <details className="qr-details">
                  <summary>Saved design templates</summary>
                  <div className="qr-template-row">
                    <input
                      aria-label="Template name"
                      placeholder="Template name"
                      maxLength={40}
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                    />
                    <button
                      className="qr-secondary"
                      disabled={!templateName.trim()}
                      onClick={() => {
                        try {
                          const next = [
                            ...templates.filter((t) => t.name !== templateName),
                            { name: templateName, design: draft.design },
                          ].slice(-10);
                          localStorage.setItem(
                            "pdf-qr-templates",
                            JSON.stringify(next),
                          );
                          setTemplates(next);
                          setTemplateName("");
                        } catch {
                          setError(
                            "Unable to save this design. Browser storage may be full.",
                          );
                        }
                      }}
                    >
                      Save design
                    </button>
                  </div>
                  {templates.map((t) => (
                    <div className="qr-template-row" key={t.name}>
                      <button
                        className="qr-secondary"
                        onClick={() => patch({ design: t.design })}
                      >
                        {t.name}
                      </button>
                      <button
                        aria-label={`Delete template ${t.name}`}
                        onClick={() => {
                          const next = templates.filter((x) => x !== t);
                          setTemplates(next);
                          localStorage.setItem(
                            "pdf-qr-templates",
                            JSON.stringify(next),
                          );
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </details>
              </section>
            </div>
            <aside className="qr-preview">
              <div className="qr-preview-top">
                <span>LIVE PREVIEW</span>
                <span className="qr-pill">
                  {draft.dynamic ? "Dynamic" : "Static"}
                </span>
              </div>
              <div className="qr-paper">
                {svg ? (
                  <img
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
                    alt="Your generated QR code"
                  />
                ) : (
                  <div className="qr-placeholder">
                    <QrCode size={100} strokeWidth={1} />
                    <p>
                      {draft.dynamic && !id
                        ? "Save your content to generate its QR code."
                        : "Add your content to see your QR here."}
                    </p>
                  </div>
                )}
              </div>
              <div className="qr-preview-caption">
                <strong>{draft.name || "Your QR code"}</strong>
                <span>{type.name} · Ready for your next connection</span>
              </div>
              <button
                className="qr-primary"
                disabled={busy || !key}
                onClick={() =>
                  void run(async () => {
                    await save();
                  })
                }
              >
                {busy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <Check size={18} />
                )}{" "}
                {id ? "Save changes" : "Save QR code"}
              </button>
              {changed && (
                <p className="qr-help">
                  You have unsaved changes. Save before downloading.
                </p>
              )}
              <div className="qr-fields">
                <label>
                  File format
                  <select
                    aria-label="File format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    {["png", "svg", "jpg", "webp", "pdf"].map((f) => (
                      <option key={f} value={f}>
                        {f.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Image size
                  <select
                    aria-label="Image size"
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                  >
                    {[512, 1024, 2048].map((n) => (
                      <option key={n} value={n}>
                        {n} px
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                className="qr-secondary qr-full"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    validateDraft(draft);
                    let p = payload;
                    if (draft.dynamic && (!id || changed)) {
                      const r = await save();
                      p = `${r.baseUrl}/q/${r.id}`;
                    } else if (!draft.dynamic)
                      p = qrPayload(draft.type, draft.fields);
                    await qrDownload(p, draft.design, draft.name, format, size);
                    setNotice("Your QR download is ready.");
                  })
                }
              >
                <Download size={18} />
                Download {format.toUpperCase()}
              </button>
              {id && draft.dynamic && (
                <a
                  className="qr-preview-link"
                  href={`${saved?.baseUrl || origin}/q/${id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open content page
                </a>
              )}
              <p className="qr-privacy">
                <LockKeyhole size={15} /> Static downloads are generated in your
                browser. Saved codes and uploaded content are stored on this
                computer.
              </p>
            </aside>
          </div>
        )}
        {tab === "saved" && (
          <section className="qr-panel qr-library">
            <div className="qr-library-head">
              <div>
                <h2>Your connections, in one place.</h2>
                <p>
                  Update content, organize codes, and see what gets scanned.
                </p>
              </div>
              <button
                className="qr-primary"
                onClick={() => {
                  setDraft(blank());
                  setId(undefined);
                  setTab("create");
                }}
              >
                <Plus size={18} />
                New QR
              </button>
            </div>
            <div className="qr-library-tools">
              <label className="qr-search">
                <Search size={18} />
                <input
                  aria-label="Search saved QR codes"
                  placeholder="Search your QR codes"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select
                aria-label="Filter QR folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
              >
                <option>All folders</option>
                {[...new Set(records.map((r) => r.folder))]
                  .filter(Boolean)
                  .map((f) => (
                    <option key={f}>{f}</option>
                  ))}
              </select>
              <button
                className="qr-secondary"
                onClick={() => setManageKey(!manageKey)}
              >
                <LockKeyhole size={16} />
                Workspace access
              </button>
              <button
                className="qr-secondary"
                disabled={busy || !shown.length}
                onClick={() =>
                  void run(async () => {
                    const { default: JSZip } = await import("jszip");
                    const zip = new JSZip();
                    shown.forEach((record, index) =>
                      zip.file(
                        `${index + 1}-${record.name.replace(/[^a-z0-9_-]/gi, "-").slice(0, 60)}.svg`,
                        qrSVG(
                          record.dynamic
                            ? `${record.baseUrl}/q/${record.id}`
                            : qrPayload(record.type, record.fields),
                          record.design,
                        ),
                      ),
                    );
                    downloadBlob(
                      await zip.generateAsync({ type: "blob" }),
                      "saved-qr-codes.zip",
                    );
                  })
                }
              >
                <Download size={16} />
                Download shown as ZIP
              </button>
            </div>
            {manageKey && (
              <div className="qr-access">
                <h3>Keep access to your QR codes</h3>
                <p>
                  This browser holds a private workspace key. Download it to
                  manage your codes after changing browsers or tunnel addresses.
                  Anyone with this key can edit and delete your codes.
                </p>
                <button
                  className="qr-secondary"
                  onClick={() =>
                    downloadBlob(
                      new Blob([key], { type: "text/plain" }),
                      "qr-workspace-key.txt",
                    )
                  }
                >
                  Download access key
                </button>
                <label>
                  Restore a workspace key
                  <input
                    type="password"
                    value={restoreKey}
                    onChange={(e) => setRestoreKey(e.target.value)}
                    autoComplete="off"
                  />
                </label>
                <button
                  className="qr-secondary"
                  onClick={() => {
                    if (!/^[a-f\d]{64}$/.test(restoreKey)) {
                      setError(
                        "Enter the 64-character key from your saved file.",
                      );
                      return;
                    }
                    localStorage.setItem(keyName, restoreKey);
                    setKey(restoreKey);
                    setRestoreKey("");
                    setId(undefined);
                    setDraft(blank());
                    setNotice("Workspace key restored.");
                  }}
                >
                  Restore workspace
                </button>
              </div>
            )}
            {!shown.length ? (
              <div className="qr-empty">
                <QrCode size={50} />
                <h3>No QR codes here yet.</h3>
                <p>Create your first connection, then find it here.</p>
              </div>
            ) : (
              <div className="qr-records">
                {shown.map((r) => (
                  <article key={r.id}>
                    <div className="qr-mini">
                      <QrCode size={33} />
                    </div>
                    <div className="qr-record-info">
                      <h3>{r.name}</h3>
                      <p>
                        {qrTypes.find((t) => t.id === r.type)?.name} ·{" "}
                        {r.dynamic ? "Dynamic" : "Static"}
                        {r.folder ? ` · ${r.folder}` : ""}
                      </p>
                      <span
                        className={`qr-status ${!r.active ? "paused" : ""}`}
                      >
                        {!r.active
                          ? "Paused"
                          : r.expires && Date.parse(r.expires) < Date.now()
                            ? "Expired"
                            : "Active"}
                        {r.protected ? " · Password protected" : ""}
                      </span>
                      {r.dynamic && (
                        <small>
                          {r.scans} visits ·{" "}
                          {new Date(r.updated).toLocaleDateString()}
                        </small>
                      )}
                      {r.dynamic && r.baseUrl !== origin && (
                        <div>
                          <p>
                            This QR uses an older address. Download a new copy
                            to share it here.
                          </p>
                          <button
                            className="qr-text-button"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await action(r, "reissue");
                                setNotice(
                                  "Address updated. Download a new QR and replace any printed copies.",
                                );
                              })
                            }
                          >
                            Use current address
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="qr-record-actions">
                      <button
                        title="Edit"
                        aria-label={`Edit ${r.name}`}
                        onClick={() => edit(r)}
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        title="Duplicate"
                        aria-label={`Duplicate ${r.name}`}
                        onClick={() => edit(r, true)}
                      >
                        <Copy size={18} />
                      </button>
                      <button
                        title="Download"
                        aria-label={`Download ${r.name}`}
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            qrDownload(
                              r.dynamic
                                ? `${r.baseUrl}/q/${r.id}`
                                : qrPayload(r.type, r.fields),
                              r.design,
                              r.name,
                              "png",
                              1024,
                            ),
                          )
                        }
                      >
                        <Download size={18} />
                      </button>
                      {r.dynamic && (
                        <>
                          <button
                            title="Statistics"
                            aria-label={`Statistics ${r.name}`}
                            onClick={() => setStats(r)}
                          >
                            <BarChart3 size={18} />
                          </button>
                          <button
                            title={r.active ? "Pause" : "Activate"}
                            aria-label={`${r.active ? "Pause" : "Activate"} ${r.name}`}
                            disabled={busy}
                            onClick={() => void run(() => action(r, "toggle"))}
                          >
                            {r.active ? (
                              <Pause size={18} />
                            ) : (
                              <Play size={18} />
                            )}
                          </button>
                        </>
                      )}
                      <button
                        className="danger"
                        title="Delete"
                        aria-label={`Delete ${r.name}`}
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              `Delete “${r.name}” and its uploads? Its dynamic QR will stop working.`,
                            )
                          )
                            void run(() => action(r, "delete"));
                        }}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <p className="qr-help">
              Up to 100 saved codes per workspace. Static codes have no scan
              tracking. Dynamic statistics count visits, including your own
              tests; they do not identify unique people or precise locations.
            </p>
          </section>
        )}
        {tab === "bulk" && (
          <section className="qr-panel qr-bulk">
            <div className="qr-section-title">
              <Layers size={28} />
              <div>
                <h2>More codes. Less repetition.</h2>
                <p>
                  Create up to 50 QR codes from a CSV and download them
                  together.
                </p>
              </div>
            </div>
            <p>
              Use <code>name,type</code> followed by the content field names
              below. The current design is used for all codes. Content-page
              types are always dynamic.
            </p>
            <div className="qr-fields">
              <label>
                CSV file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) =>
                    void run(async () => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (file.size > 200000)
                          throw new Error("Use a CSV under 200 KB.");
                        setBulk(await file.text());
                      }
                    })
                  }
                />
              </label>
              <button
                className="qr-secondary"
                onClick={() =>
                  downloadBlob(
                    new Blob(
                      [
                        "name,type,url,text,ssid,password,email,phone\nWebsite,url,https://example.com\nMessage,text,,Hello world\nOffice Wi-Fi,wifi,,,Office,change-me\nContact,email,,,,,hello@example.com\n",
                      ],
                      { type: "text/csv" },
                    ),
                    "qr-template.csv",
                  )
                }
              >
                Download CSV template
              </button>
            </div>
            <label>
              CSV content
              <textarea
                aria-label="Bulk CSV content"
                rows={9}
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
              />
            </label>
            <label className="qr-check">
              <input
                type="checkbox"
                checked={bulkDynamic}
                onChange={(e) => setBulkDynamic(e.target.checked)}
              />
              Create dynamic codes and save them in this workspace
            </label>
            <p className="qr-help">
              Static bulk codes download directly. Dynamic bulk codes use this
              website address and need the host online. If a batch is interrupted, completed
              dynamic codes remain in My QR codes.
            </p>
            <button
              className="qr-primary"
              disabled={busy}
              onClick={() => void run(createBulk)}
            >
              {busy ? (
                <LoaderCircle size={18} className="spin" />
              ) : (
                <Download size={18} />
              )}
              Create & download ZIP
            </button>
            <details className="qr-details">
              <summary>Content types and CSV field names</summary>
              <div className="qr-csv-reference">
                {qrTypes.map((t) => (
                  <p key={t.id}>
                    <strong>{t.id}</strong>
                    <code>
                      {t.fields
                        .map((f) => f.key + (f.required ? "*" : ""))
                        .join(", ")}
                    </code>
                  </p>
                ))}
              </div>
              <small>
                * Required field. Uploaded files cannot be included in a CSV;
                use public file URLs.
              </small>
            </details>
          </section>
        )}
        <section className="qr-bottom">
          <div>
            <ShieldCheck size={24} />
            <h3>Yours to keep</h3>
            <p>
              Static codes have no subscription or expiration. Download and use
              them wherever you like.
            </p>
          </div>
          <div>
            <Palette size={24} />
            <h3>Designed around you</h3>
            <p>
              Add your colors, a logo, and a frame. Export a crisp image,
              scalable SVG, or print-ready PDF.
            </p>
          </div>
          <div>
            <BarChart3 size={24} />
            <h3>Room to grow</h3>
            <p>
              Update dynamic content and view visits, devices, link clicks, and
              feedback in your workspace.
            </p>
          </div>
        </section>
        {stats && (
          <div
            className="qr-modal-backdrop"
            onClick={() => setStats(undefined)}
          >
            <section
              className="qr-modal"
              role="dialog"
              aria-modal="true"
              aria-label="QR statistics"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="qr-modal-close"
                aria-label="Close statistics"
                onClick={() => setStats(undefined)}
              >
                <X size={22} />
              </button>
              <h2>{stats.name}</h2>
              <p>Visits and engagement</p>
              <div className="qr-stat-total">
                <strong>{stats.scans}</strong>
                <span>Total visits</span>
              </div>
              <h3>Visits by day</h3>
              {Object.entries(stats.days)
                .slice(-14)
                .map(([day, count]) => (
                  <div className="qr-stat-row" key={day}>
                    <span>{day}</span>
                    <div>
                      <i
                        style={{
                          width: `${Math.max(2, (count / Math.max(...Object.values(stats.days))) * 100)}%`,
                        }}
                      />
                    </div>
                    <b>{count}</b>
                  </div>
                ))}
              {!stats.scans && (
                <p>No visits yet. Scan your QR to get started.</p>
              )}
              <h3>Devices</h3>
              {Object.entries(stats.devices).map(([device, count]) => (
                <p key={device}>
                  {device}: {count}
                </p>
              ))}
              <h3>Link clicks</h3>
              {Object.entries(stats.clicks).map(([link, count]) => (
                <p key={link}>
                  Link {Number(link) + 1}: {count}
                </p>
              ))}
              <h3>Feedback ({stats.feedback.length})</h3>
              {stats.feedback
                .slice(-20)
                .reverse()
                .map((f, i) => (
                  <blockquote key={i}>
                    <strong>{f.rating}/5</strong> ·{" "}
                    {new Date(f.at).toLocaleDateString()}
                    <p>{f.message}</p>
                  </blockquote>
                ))}
              <div className="qr-template-row">
                <button
                  className="qr-primary"
                  onClick={() => exportStats(stats)}
                >
                  <Download size={17} />
                  Export CSV
                </button>
                <button
                  className="qr-secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await refresh();
                    })
                  }
                >
                  Refresh statistics
                </button>
                <button
                  className="qr-secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Reset this QR’s visit and click counts? Feedback will remain.",
                      )
                    )
                      void run(() => action(stats, "reset"));
                  }}
                >
                  Reset statistics
                </button>
              </div>
              <p className="qr-help">
                Visits include repeated scans and previews. Device type is
                inferred from the browser. No IP address or location is stored.
              </p>
            </section>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

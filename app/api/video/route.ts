import { NextRequest, NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pythonPath } from "@/lib/engine";
import { videoPlatform, type VideoStatus } from "@/lib/video-platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const root = path.join(process.cwd(), ".runtime", "video-jobs");
const ttl = 30 * 60 * 1000;
const maxSize = 250 * 1024 * 1024;
type Job = VideoStatus & {
  directory: string;
  created: number;
  finished?: number;
  running: boolean;
  file?: string;
  readers: number;
};
const globalJobs = globalThis as typeof globalThis & {
  pdfVideoJobs?: Map<string, Job>;
  pdfVideoCleanup?: ReturnType<typeof setInterval>;
};
const jobs = (globalJobs.pdfVideoJobs ||= new Map());
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const validId = (id: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
function snapshot(job: Job): VideoStatus {
  return {
    id: job.id,
    status: job.status,
    stage: job.stage,
    percent: job.percent,
    message: job.message,
    info: job.info,
    name: job.name,
    size: job.size,
    downloadable: job.status === "ready" && !!job.file,
  };
}
async function cleanup() {
  await mkdir(root, { recursive: true });
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !validId(entry.name)) continue;
    const job = jobs.get(entry.name);
    if (job?.running || job?.readers) continue;
    const directory = path.join(root, entry.name);
    const age =
      Date.now() -
      (job?.finished ||
        (await stat(directory).catch(() => null))?.mtimeMs ||
        Date.now());
    if (age > ttl) {
      jobs.delete(entry.name);
      await rm(directory, { recursive: true, force: true });
    }
  }
}
if (!globalJobs.pdfVideoCleanup) {
  globalJobs.pdfVideoCleanup = setInterval(() => {
    void cleanup().catch(() => {});
  }, 60_000);
  globalJobs.pdfVideoCleanup.unref();
}
function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.host === request.headers.get("host") &&
      url.origin === origin
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request))
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  try {
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "Paste a video link." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) {
        await reader.cancel();
        return json({ error: "This request is too large." }, 413);
      }
      chunks.push(value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (typeof body.url !== "string" || !videoPlatform(body.url))
      return json(
        {
          error:
            "Paste an HTTPS video link from one of the eight supported platforms.",
        },
        400,
      );
    if (!["inspect", "download"].includes(body.action))
      return json({ error: "Invalid download action." }, 400);
    if (
      body.action === "download" &&
      (!["mp4", "mp3", "original"].includes(body.format) ||
        !["best", "2160", "1440", "1080", "720", "480", "360"].includes(
          body.quality,
        ))
    )
      return json({ error: "Choose a valid format and quality." }, 400);
    await cleanup();
    if ([...jobs.values()].filter((job) => job.running).length >= 2)
      return json(
        { error: "Two videos are being processed. Please try again shortly." },
        429,
      );
    if (jobs.size >= 8) {
      const oldest = [...jobs.values()].find(
        (job) => !job.running && !job.readers,
      );
      if (!oldest)
        return json(
          { error: "The downloader is busy. Please try shortly." },
          429,
        );
      jobs.delete(oldest.id);
      void rm(oldest.directory, { recursive: true, force: true }).catch(
        () => {},
      );
    }
    const id = randomUUID();
    const job: Job = {
      id,
      status: "working",
      stage: "Connecting to the video platform",
      percent: null,
      directory: path.join(root, id),
      created: Date.now(),
      running: true,
      readers: 0,
    };
    jobs.set(id, job);
    try {
      await mkdir(job.directory, { recursive: true });
    } catch {
      jobs.delete(id);
      throw new Error("The host could not create a download folder.");
    }
    const child = spawn(
      pythonPath(),
      [path.join(process.cwd(), "engine", "video_worker.py")],
      {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      },
    );
    let pending = "";
    let result: Record<string, any> | undefined;
    const timer = setTimeout(
      () => {
        void writeFile(path.join(job.directory, "cancel"), "timeout").catch(
          () => {},
        );
        job.status = "error";
        job.message =
          "The download exceeded its time limit. Try a shorter video.";
      },
      body.action === "inspect" ? 135_000 : 615_000,
    );
    timer.unref();
    child.stdout.on("data", (chunk) => {
      pending += chunk.toString();
      if (pending.length > 256_000) {
        pending = "";
        return;
      }
      const lines = pending.split("\n");
      pending = lines.pop() || "";
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          if (job.status !== "working") continue;
          if (event.event === "progress") {
            job.stage = String(event.stage).slice(0, 120);
            job.percent =
              typeof event.percent === "number"
                ? Math.max(0, Math.min(99, event.percent))
                : null;
          } else if (event.event === "result") result = event;
          else if (event.event === "error") {
            job.status = "error";
            job.message = String(event.message).slice(0, 500);
          }
        } catch {
          /* Ignore non-JSON dependency output. */
        }
      }
    });
    child.stderr.resume();
    child.stdin.on("error", () => {});
    child.on("error", () => {
      job.status = "error";
      job.message =
        "The local video engine could not start. Install the Python requirements on the host.";
    });
    child.on("close", async (code) => {
      clearTimeout(timer);
      job.running = false;
      job.finished = Date.now();
      if (job.status === "working") {
        try {
          if (code !== 0 || !result?.info)
            throw new Error(
              "The video engine stopped. Check that yt-dlp and FFmpeg are installed, then try another public link.",
            );
          job.info = result.info;
          if (body.action === "download") {
            if (
              !/^media\.(mp4|mp3|webm|mkv|m4a|ogg|opus|mov)$/.test(
                result.file || "",
              )
            )
              throw new Error("No download was produced.");
            const file = path.join(job.directory, result.file);
            const details = await stat(file);
            if (details.size === 0 || details.size > maxSize)
              throw new Error("The video exceeds the 250 MB download limit.");
            job.file = file;
            job.size = details.size;
            job.name = String(result.name).replace(/[\r\n]/g, "");
          }
          job.status = "ready";
          job.stage = "Ready";
          job.percent = 100;
        } catch (error) {
          job.status = "error";
          job.message =
            error instanceof Error ? error.message : "Download failed.";
        }
      }
      if (job.status !== "ready")
        await rm(job.directory, { recursive: true, force: true }).catch(
          () => {},
        );
    });
    child.stdin.end(
      JSON.stringify({
        action: body.action,
        url: body.url,
        format: body.format,
        quality: body.quality,
        directory: job.directory,
      }),
    );
    return json(snapshot(job), 202);
  } catch (error) {
    return json(
      {
        error:
          error instanceof SyntaxError
            ? "Invalid request."
            : error instanceof Error
              ? error.message
              : "Unable to start download.",
      },
      400,
    );
  }
}

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") || "";
  const job = validId(id) ? jobs.get(id) : undefined;
  if (!job)
    return json(
      {
        error:
          "This download has expired or the server restarted. Paste the link again.",
      },
      404,
    );
  const thumbnail = request.nextUrl.searchParams.get("thumbnail") === "1";
  const download = request.nextUrl.searchParams.get("file") === "1";
  if (!thumbnail && !download) return json(snapshot(job));
  if (job.status !== "ready" || (!thumbnail && !job.file))
    return json({ error: "The download is not ready." }, 409);
  const file = thumbnail
    ? path.join(job.directory, "thumbnail.jpg")
    : job.file!;
  const details = await stat(file).catch(() => null);
  if (!details)
    return json({ error: "This file is no longer available." }, 404);
  const stream = createReadStream(file);
  job.readers++;
  stream.on("close", () => {
    job.readers = Math.max(0, job.readers - 1);
  });
  const headers: Record<string, string> = {
    "Content-Type": thumbnail ? "image/jpeg" : "application/octet-stream",
    "Content-Length": String(details.size),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (download)
    headers["Content-Disposition"] =
      `attachment; filename="video${path.extname(file)}"; filename*=UTF-8''${encodeURIComponent(job.name || path.basename(file)).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`;
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers });
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request))
    return json({ error: "Cross-origin requests are not allowed." }, 403);
  const id = request.nextUrl.searchParams.get("id") || "";
  const job = validId(id) ? jobs.get(id) : undefined;
  if (!job) return json({ error: "Download not found." }, 404);
  if (job.running) {
    job.status = "cancelled";
    job.stage = "Cancelled";
    await writeFile(path.join(job.directory, "cancel"), "cancel");
  }
  return json(snapshot(job));
}

"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  ClipboardPaste,
  Download,
  Film,
  Link2,
  LoaderCircle,
  Music2,
  ShieldCheck,
  Video,
  X,
} from "lucide-react";
import Header from "./Header";
import Footer from "./Footer";
import {
  videoPlatforms,
  videoPlatform,
  type VideoInfo,
  type VideoStatus,
} from "@/lib/video-platforms";

const duration = (value?: number) =>
  value == null
    ? "Duration unavailable"
    : `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
export default function VideoDownloader() {
  const [url, setUrl] = useState("");
  const [selected, setSelected] = useState("All platforms");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<VideoStatus | null>(null);
  const [action, setAction] = useState<"inspect" | "download">("inspect");
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [inspectId, setInspectId] = useState("");
  const [source, setSource] = useState("");
  const [format, setFormat] = useState("mp4");
  const [quality, setQuality] = useState("best");
  const input = useRef<HTMLInputElement>(null);
  const busy = submitting || job?.status === "working";
  const detected = videoPlatform(url.trim());

  useEffect(() => {
    if (!job?.id || job.status !== "working") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const poll = async () => {
      try {
        const response = await fetch(`/api/video?id=${job.id}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          setError(data.error || "Could not check this download.");
          setJob(null);
          return;
        }
        failures = 0;
        setJob(data);
        if (data.status === "ready" && action === "inspect") {
          setInfo(data.info);
          setInspectId(data.id);
          setFormat(data.info.ffmpeg ? "mp4" : "original");
        }
        if (data.status === "error")
          setError(
            data.message || "The platform could not provide this video.",
          );
        if (data.status === "working") timer = setTimeout(poll, 1200);
      } catch {
        if (controller.signal.aborted) return;
        if (++failures < 5) timer = setTimeout(poll, 2000);
        else {
          setError(
            "The host connection was lost. Check your connection and try again.",
          );
          setJob(null);
        }
      }
    };
    timer = setTimeout(poll, 500);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [job?.id, job?.status, action]);

  async function start(nextAction: "inspect" | "download") {
    const target = nextAction === "inspect" ? url.trim() : source;
    if (!videoPlatform(target)) {
      setError(
        "Paste a complete HTTPS video link from one of the platforms below.",
      );
      input.current?.focus();
      return;
    }
    setError("");
    setSubmitting(true);
    setAction(nextAction);
    setJob(null);
    if (nextAction === "inspect") {
      setInfo(null);
      setInspectId("");
      setSource(target);
      setQuality("best");
    }
    try {
      const response = await fetch("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: nextAction,
          url: target,
          format,
          quality,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "The downloader could not start.");
      setJob(data);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The downloader is unavailable.",
      );
    } finally {
      setSubmitting(false);
    }
  }
  async function cancel() {
    if (!job) return;
    try {
      const response = await fetch(`/api/video?id=${job.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setJob(data);
    } catch {
      setError(
        "Could not cancel. The host will stop this job at its time limit.",
      );
    }
  }
  async function paste() {
    try {
      setUrl((await navigator.clipboard.readText()).trim());
      setError("");
      input.current?.focus();
    } catch {
      setError(
        "Clipboard access is unavailable. Paste your link into the field with Ctrl+V or your device’s Paste command.",
      );
      input.current?.focus();
    }
  }

  return (
    <>
      <Header />
      <main className="video-page">
        <section className="video-hero">
          <div className="video-eyebrow">
            <span className="video-mini-icon">
              <Download size={15} />
            </span>{" "}
            MEET YOUR NEW VIDEO TOOL
          </div>
          <h1>
            One link. <span>Eight platforms.</span>
            <br />
            Your video, ready to save.
          </h1>
          <p className="video-lead">
            Save public videos, Reels and Shorts from your favorite platforms.
            <br className="desktop-break" /> Choose your quality. Download video
            or just the audio.
          </p>
          <div
            className="video-platform-tabs"
            aria-label="Choose video platform"
          >
            <button
              className={selected === "All platforms" ? "selected" : ""}
              onClick={() => {
                setSelected("All platforms");
                input.current?.focus();
              }}
            >
              All platforms
            </button>
            {videoPlatforms.map((platform) => (
              <button
                key={platform.name}
                className={selected === platform.name ? "selected" : ""}
                onClick={() => {
                  setSelected(platform.name);
                  input.current?.focus();
                }}
              >
                <span style={{ color: platform.color }} aria-hidden="true">
                  {platform.mark}
                </span>
                {platform.name}
              </button>
            ))}
          </div>
          <div className="video-input-panel">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy) void start("inspect");
              }}
            >
              <div className="video-url-field">
                <Link2 size={22} aria-hidden="true" />
                <input
                  ref={input}
                  aria-label="Video link"
                  placeholder={
                    selected === "All platforms"
                      ? "Paste your video link here…"
                      : `Paste a public ${selected} video link…`
                  }
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  disabled={busy}
                  type="url"
                  required
                  maxLength={4096}
                  autoComplete="off"
                />
                {url ? (
                  <button
                    type="button"
                    className="video-clear"
                    aria-label="Clear video link"
                    disabled={busy}
                    onClick={() => {
                      setUrl("");
                      setInfo(null);
                      setJob(null);
                      setError("");
                    }}
                  >
                    <X size={18} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="video-paste"
                    onClick={paste}
                    disabled={busy}
                  >
                    <ClipboardPaste size={16} />
                    Paste
                  </button>
                )}
              </div>
              <button className="video-primary" disabled={busy} type="submit">
                {busy ? (
                  <LoaderCircle size={19} className="video-spin" />
                ) : (
                  <Download size={19} />
                )}
                {busy && action === "inspect" ? "Finding video…" : "Find video"}
              </button>
            </form>
            <div className="video-input-foot">
              <span>
                {detected ? (
                  <>
                    <Check size={15} />
                    {detected.name} link detected
                  </>
                ) : (
                  <>
                    <ShieldCheck size={15} />
                    No account or browser extension needed
                  </>
                )}
              </span>
              <span>Public videos · Up to 30 min · 250 MB</span>
            </div>
          </div>
          <p className="video-permission">
            Download videos you own or have permission to save. Private,
            login-only and protected content is not supported.
          </p>
        </section>

        <section className="video-results" aria-live="polite" aria-busy={busy}>
          {error && (
            <div className="video-error" role="alert">
              <span>
                <strong>We couldn’t complete that request</strong>
                <br />
                {error}
              </span>
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={18} />
              </button>
            </div>
          )}
          {busy && (
            <div className="video-progress-card">
              <div className="video-progress-top">
                <span className="video-process-icon">
                  <LoaderCircle className="video-spin" size={23} />
                </span>
                <div>
                  <strong>{job?.stage || "Starting downloader"}</strong>
                  <p>
                    {action === "inspect"
                      ? "Checking the public link and available video formats."
                      : "Downloading and preparing your file on the host computer."}
                  </p>
                </div>
                {job?.status === "working" && (
                  <button onClick={cancel}>Cancel</button>
                )}
              </div>
              <div
                className="video-progress-track"
                role="progressbar"
                aria-label="Download progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={job?.percent ?? undefined}
              >
                <span
                  className={job?.percent == null ? "indeterminate" : ""}
                  style={{
                    width: job?.percent == null ? "32%" : `${job.percent}%`,
                  }}
                />
              </div>
            </div>
          )}
          {job?.status === "cancelled" && (
            <p className="video-cancelled">
              Download cancelled. You can try another link.
            </p>
          )}
          {info && (
            <div className="video-result-card">
              <div className="video-preview">
                {info.thumbnail ? (
                  <img
                    src={`/api/video?id=${inspectId}&thumbnail=1`}
                    alt="Video thumbnail"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <Video size={52} />
                )}
                <span>{duration(info.duration)}</span>
              </div>
              <div className="video-result-content">
                <span className="video-result-platform">
                  {info.platform} <span>•</span> Public video
                </span>
                <h2>{info.title}</h2>
                {info.creator && (
                  <p className="video-creator">{info.creator}</p>
                )}
                <div className="video-options">
                  <label>
                    Download as
                    <div className="video-select">
                      <select
                        aria-label="Download format"
                        value={format}
                        disabled={busy}
                        onChange={(event) => {
                          setFormat(event.target.value);
                          if (job?.downloadable) setJob(null);
                        }}
                      >
                        <option value="mp4" disabled={!info.ffmpeg}>
                          MP4 video
                        </option>
                        <option
                          value="mp3"
                          disabled={!info.ffmpeg || !info.audio}
                        >
                          MP3 audio
                        </option>
                        <option value="original">Original format</option>
                      </select>
                      <ChevronDown size={16} />
                    </div>
                  </label>
                  <label>
                    {format === "mp3" ? "Audio quality" : "Video quality"}
                    <div className="video-select">
                      <select
                        aria-label="Download quality"
                        value={format === "mp3" ? "best" : quality}
                        disabled={busy || format === "mp3"}
                        onChange={(event) => {
                          setQuality(event.target.value);
                          if (job?.downloadable) setJob(null);
                        }}
                      >
                        <option value="best">
                          {format === "mp3"
                            ? "MP3 · 192 kbps"
                            : "Best available"}
                        </option>
                        {[2160, 1440, 1080, 720, 480, 360]
                          .filter((height) =>
                            info.qualities.some(
                              (available) => available >= height,
                            ) && info.qualities.some((available) => available <= height),
                          )
                          .map((height) => (
                            <option key={height} value={String(height)}>
                              Up to {height}p{height === 2160 ? " · 4K" : ""}
                            </option>
                          ))}
                      </select>
                      <ChevronDown size={16} />
                    </div>
                  </label>
                </div>
                {job?.downloadable ? (
                  <div className="video-ready">
                    <a
                      className="video-primary"
                      href={`/api/video?id=${job.id}&file=1`}
                      download
                    >
                      <ArrowDownToLine size={19} />
                      Save {job.name?.split(".").pop()?.toUpperCase()} ·{" "}
                      {((job.size || 0) / 1024 / 1024).toFixed(1)} MB
                    </a>
                    <span>
                      <Check size={15} />
                      Ready to download. Temporary files expire within 30
                      minutes.
                    </span>
                  </div>
                ) : (
                  <button
                    className="video-primary video-prepare"
                    disabled={busy}
                    onClick={() => start("download")}
                  >
                    {busy && action === "download" ? (
                      <LoaderCircle className="video-spin" size={18} />
                    ) : format === "mp3" ? (
                      <Music2 size={18} />
                    ) : (
                      <Download size={18} />
                    )}
                    Prepare{" "}
                    {format === "original" ? "download" : format.toUpperCase()}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="video-platform-section">
          <div className="video-section-heading">
            <span className="video-eyebrow">ALL YOUR FAVORITES, TOGETHER</span>
            <h2>Eight platforms. One downloader.</h2>
            <p>
              Paste a direct public video link. Available formats depend on what
              the source provides.
            </p>
          </div>
          <div className="video-platform-grid">
            {videoPlatforms.map((platform) => (
              <button
                key={platform.name}
                onClick={() => {
                  setSelected(platform.name);
                  input.current?.focus();
                  input.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                }}
              >
                <span
                  className="video-platform-icon"
                  style={{ background: platform.color }}
                  aria-hidden="true"
                >
                  {platform.mark}
                </span>
                <strong>{platform.name}</strong>
                <span>{platform.hint}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="video-how">
          <div className="video-section-heading">
            <h2>From a link to your downloads.</h2>
            <p>No extra app. Just three simple steps.</p>
          </div>
          <div className="video-how-grid">
            <article>
              <span>
                <Link2 size={25} />
              </span>
              <h3>Copy the video link</h3>
              <p>Open a public video and choose Share, then Copy link.</p>
            </article>
            <article>
              <span>
                <Film size={25} />
              </span>
              <h3>Choose your format</h3>
              <p>
                Paste the link, preview the video, and select video quality or
                MP3 audio.
              </p>
            </article>
            <article>
              <span>
                <ArrowDownToLine size={25} />
              </span>
              <h3>Save it to your device</h3>
              <p>Prepare the file, then use the Save button to download it.</p>
            </article>
          </div>
        </section>
        <section className="video-faq">
          <h2>A few things to know</h2>
          {[
            [
              "Will every video link work?",
              "No. Platforms can require login, restrict regions, remove videos or block automated requests. Support can change. Threads works only when the public post exposes video metadata. The downloader explains failures instead of producing empty files.",
            ],
            [
              "Can I download Reels, Shorts and audio?",
              "Public single-video Reels and Shorts can work through their direct links. MP3 extracts the available audio at 192 kbps; it cannot improve the source quality. Playlists, private stories and photo carousels are not included.",
            ],
            [
              "Where does the download happen?",
              "The computer hosting PDF Studio contacts the video platform and prepares the file. Click Save to transfer it to your device. Files are temporary and removed within 30 minutes, or earlier when the download queue fills.",
            ],
            [
              "What quality can I choose?",
              "Choose the best available quality or a maximum resolution up to 4K when the source offers it. The downloader never upscales a video. Some video and audio tracks need to be joined before saving.",
            ],
          ].map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <ChevronDown size={18} />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
          <p className="video-independence">
            PDF Studio is independent and is not affiliated with the platforms
            listed above.
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}

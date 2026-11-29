export const videoPlatforms = [
  {
    name: "YouTube",
    domains: ["youtube.com", "youtu.be"],
    hint: "Videos & Shorts",
    color: "#e63232",
    mark: "▶",
  },
  {
    name: "Instagram",
    domains: ["instagram.com"],
    hint: "Public videos & Reels",
    color: "#c33385",
    mark: "◎",
  },
  {
    name: "Facebook",
    domains: ["facebook.com", "fb.watch", "fb.com"],
    hint: "Public videos & Reels",
    color: "#1877e8",
    mark: "f",
  },
  {
    name: "TikTok",
    domains: ["tiktok.com"],
    hint: "Public video posts",
    color: "#17232e",
    mark: "♪",
  },
  {
    name: "Pinterest",
    domains: ["pinterest.com", "pin.it"],
    hint: "Public video Pins",
    color: "#d12839",
    mark: "P",
  },
  {
    name: "Reddit",
    domains: ["reddit.com", "redd.it"],
    hint: "Video posts with audio",
    color: "#e44d24",
    mark: "r",
  },
  {
    name: "Threads",
    domains: ["threads.net", "threads.com"],
    hint: "Public video posts",
    color: "#24262c",
    mark: "@",
  },
  {
    name: "Dailymotion",
    domains: ["dailymotion.com", "dai.ly"],
    hint: "Public video links",
    color: "#1476c7",
    mark: "d",
  },
] as const;

export function videoPlatform(value: string) {
  if (value.length > 4096 || /[\x00-\x20\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    )
      return null;
    return (
      videoPlatforms.find((platform) =>
        platform.domains.some(
          (domain) =>
            url.hostname === domain || url.hostname.endsWith("." + domain),
        ),
      ) || null
    );
  } catch {
    return null;
  }
}

export type VideoInfo = {
  title: string;
  platform: string;
  creator?: string;
  duration?: number;
  qualities: number[];
  audio: boolean;
  ffmpeg: boolean;
  thumbnail?: boolean;
};
export type VideoStatus = {
  id: string;
  status: "working" | "ready" | "error" | "cancelled";
  stage: string;
  percent: number | null;
  message?: string;
  info?: VideoInfo;
  name?: string;
  size?: number;
  downloadable?: boolean;
};

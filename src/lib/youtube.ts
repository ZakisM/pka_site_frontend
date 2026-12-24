// A direct binding to YouTube's IFrame API.
//
// We hold the real player rather than going through a wrapper library: those
// return a promise-proxied player whose calls are queued, and a queued
// `cueVideoById` issued while the previous video was playing got silently
// dropped — the episode never changed. Owning the instance means every call is
// synchronous and its effect can be verified on the next line.

export enum PlayerState {
  UNSTARTED = -1,
  ENDED = 0,
  PLAYING = 1,
  PAUSED = 2,
  BUFFERING = 3,
  VIDEO_CUED = 5,
}

export interface YouTubePlayer {
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState: () => PlayerState;
  getVideoData: () => { video_id?: string } | undefined;
  destroy: () => void;
}

interface PlayerEvent {
  target: YouTubePlayer;
  data: number;
}

export interface YouTubeApi {
  Player: new (
    host: HTMLElement,
    options: {
      videoId?: string;
      playerVars?: Record<string, unknown>;
      events?: {
        onReady?: (event: PlayerEvent) => void;
        onStateChange?: (event: PlayerEvent) => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  var YT: YouTubeApi | undefined;
  var onYouTubeIframeAPIReady: (() => void) | undefined;
}

const API_SRC = "https://www.youtube.com/iframe_api";

// YouTube's own 16:9 thumbnail (320×180). Linked rather than proxied, which is
// how the embed terms expect thumbnails to be used.
export const thumbnailUrl = (videoId: string, format: "webp" | "jpg") =>
  format === "webp"
    ? `https://i.ytimg.com/vi_webp/${videoId}/mqdefault.webp`
    : `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/**
 * One of the three stills YouTube takes from a video, a quarter, half and
 * three quarters of the way in: the nearest to how far through it is.
 */
export const stillUrl = (videoId: string, fraction: number) => {
  const still = Math.min(3, Math.max(1, Math.round(fraction * 4)));

  return `https://i.ytimg.com/vi/${videoId}/mq${still}.jpg`;
};

// What YouTube sends, 120×90, in place of a picture it doesn't have; the real
// ones are 320×180.
export const PLACEHOLDER_MAX_WIDTH = 120;

// The script loads a second one. If a blocker stops that, neither ever reports
// back.
const API_TIMEOUT_MS = 20_000;

let apiPromise: Promise<YouTubeApi> | null = null;

// Fetched once per page and shared by every player. A script that fails to
// load (a blocker, a dropped connection) rejects, and is forgotten so the
// next call tries again.
export const loadYouTubeApi = async () => {
  apiPromise ??= new Promise<YouTubeApi>((resolve, reject) => {
    if (globalThis.YT?.Player) {
      resolve(globalThis.YT);

      return;
    }

    // The API calls this global exactly once; chain onto anything already
    // registered rather than clobbering it.
    const previous = globalThis.onYouTubeIframeAPIReady;

    globalThis.onYouTubeIframeAPIReady = () => {
      previous?.();

      if (globalThis.YT) {
        resolve(globalThis.YT);
      }
    };

    setTimeout(() => {
      if (!globalThis.YT?.Player) {
        document.querySelector(`script[src="${API_SRC}"]`)?.remove();
        apiPromise = null;
        reject(new Error("YouTube's player script didn't start"));
      }
    }, API_TIMEOUT_MS);

    if (!document.querySelector(`script[src="${API_SRC}"]`)) {
      const script = document.createElement("script");

      script.src = API_SRC;
      script.async = true;
      script.addEventListener(
        "error",
        () => {
          script.remove();
          apiPromise = null;
          reject(new Error("YouTube's player script didn't load"));
        },
        { once: true },
      );
      document.head.append(script);
    }
  });

  return apiPromise;
};

interface EmbedOptions {
  videoId: string;
  startSeconds: number;
  autoplay: boolean;
  onReady: () => void;
  onStateChange: () => void;
}

/** A player in place of `host`, with the only chrome the embed terms allow. */
export const embedPlayer = (api: YouTubeApi, host: HTMLElement, options: EmbedOptions) =>
  new api.Player(host, {
    videoId: options.videoId,
    playerVars: {
      autoplay: options.autoplay ? 1 : 0,
      // YouTube's own controls are the only in-frame chrome: nothing of ours
      // may sit over the iframe, per the embed terms.
      controls: 1,
      playsinline: 1,
      rel: 0,
      start: Math.floor(options.startSeconds),
    },
    events: { onReady: options.onReady, onStateChange: options.onStateChange },
  });

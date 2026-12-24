import { PLACEHOLDER_MAX_WIDTH, thumbnailUrl } from "@/lib/youtube";
import type { WatchProgress } from "@/lib/progress";
import { formatEpisodeNumber } from "@/lib/time";
import { reconnections } from "@/lib/connection";
import { useState } from "react";
import { useStore } from "@/lib/store";

interface ThumbnailProps {
  episodeNumber: number;
  videoId: string;
  progress?: WatchProgress;
  // Off screen, but wanted soon: the browser's own idea of soon is too late
  // for a list that is scrolled fast.
  early?: boolean;
}

type Source = "webp" | "jpg" | "none";

// WebP first, about an eighth smaller: thumbnails are most of what a page
// downloads. YouTube has no WebP for many of its oldest videos, so those fall
// back to the JPEG, and a removed video shows its episode number instead.
const FALLBACK: Record<Source, Source> = { webp: "jpg", jpg: "none", none: "none" };

// The source each video's picture last loaded from. Cards come and go as the
// list scrolls: one seen before is there at once, without fading in again.
const seen = new Map<string, Source>();

interface Attempt {
  videoId: string;
  source: Source;
  // How many times the connection had come back by then (lib/connection).
  connection: number;
}

/**
 * A flat placeholder that the image fades into once it has loaded — no
 * spinner: dozens of these load at once and a field of spinners reads as slow.
 */
export const Thumbnail = ({ episodeNumber, videoId, progress, early = false }: ThumbnailProps) => {
  const connection = useStore(reconnections);
  const [loaded, setLoaded] = useState(() => seen.has(videoId));
  // Per video: a card reused for another episode starts again from WebP, and
  // fades in again.
  const [attempt, setAttempt] = useState<Attempt>(() => ({
    videoId,
    source: seen.get(videoId) ?? "webp",
    connection,
  }));

  // Or once the connection is back, if that is why it has none.
  if (attempt.videoId !== videoId || (attempt.source === "none" && attempt.connection !== connection)) {
    setAttempt({ videoId, source: "webp", connection });
    setLoaded(false);
  }

  const source = attempt.videoId === videoId ? attempt.source : "webp";

  return (
    <div className="@container relative aspect-video w-full overflow-hidden rounded-lg bg-white/6 group-data-playing/card:bg-[#26272b]">
      {source === "none" ? (
        <span className="absolute inset-0 grid place-items-center text-[26px] font-semibold tracking-[-0.03em] text-muted tabular-nums">
          {formatEpisodeNumber(episodeNumber)}
        </span>
      ) : (
        <img
          key={`${videoId}.${source}`}
          src={thumbnailUrl(videoId, source)}
          alt=""
          loading={early ? "eager" : "lazy"}
          decoding="async"
          className={`absolute inset-0 size-full object-cover transition-opacity duration-150 ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={(event) => {
            // A missing thumbnail isn't an error: YouTube answers with a grey
            // placeholder, which loads like any image.
            if (event.currentTarget.naturalWidth <= PLACEHOLDER_MAX_WIDTH) {
              setAttempt({ videoId, source: FALLBACK[source], connection });
            } else {
              seen.set(videoId, source);
              setLoaded(true);
            }
          }}
          onError={() => setAttempt({ videoId, source: FALLBACK[source], connection })}
        />
      )}
      {/* A plain overlay rather than a filter: filters on dozens of images are
          expensive to repaint while scrolling, notably in Firefox. */}
      <span
        aria-hidden
        className="absolute inset-0 bg-black opacity-0 transition-opacity duration-200 group-data-watched/card:opacity-50 group-hover/card:opacity-0"
      />
      {progress && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/45">
          <span
            className="block h-full bg-primary"
            style={{ width: `${(progress.finished ? 1 : progress.fraction) * 100}%` }}
          />
        </span>
      )}
    </div>
  );
};

import { PLACEHOLDER_MAX_WIDTH, thumbnailUrl } from "@/lib/youtube";
import type { WatchProgress } from "@/lib/progress";
import { formatEpisodeNumber } from "@/lib/time";
import { useState } from "react";

interface ThumbnailProps {
  episodeNumber: number;
  videoId: string;
  progress?: WatchProgress;
}

type Source = "webp" | "jpg" | "none";

// WebP first, about an eighth smaller: thumbnails are most of what a page
// downloads. YouTube has no WebP for many of its oldest videos, so those fall
// back to the JPEG, and a removed video shows its episode number instead.
const FALLBACK: Record<Source, Source> = { webp: "jpg", jpg: "none", none: "none" };

/**
 * A flat placeholder that the image fades into once it has loaded — no
 * spinner: dozens of these load at once and a field of spinners reads as slow.
 */
export const Thumbnail = ({ episodeNumber, videoId, progress }: ThumbnailProps) => {
  const [loaded, setLoaded] = useState(false);
  // Per video: a card reused for another episode starts again from WebP, and
  // fades in again.
  const [attempt, setAttempt] = useState<{ videoId: string; source: Source }>({ videoId, source: "webp" });

  if (attempt.videoId !== videoId) {
    setAttempt({ videoId, source: "webp" });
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
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={(event) => {
            // A missing thumbnail isn't an error: YouTube answers with a grey
            // placeholder, which loads like any image.
            if (event.currentTarget.naturalWidth <= PLACEHOLDER_MAX_WIDTH) {
              setAttempt({ videoId, source: FALLBACK[source] });
            } else {
              setLoaded(true);
            }
          }}
          onError={() => setAttempt({ videoId, source: FALLBACK[source] })}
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

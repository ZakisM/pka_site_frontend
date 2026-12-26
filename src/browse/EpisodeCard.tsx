import { displayTitle, numberBeside } from "@/lib/titles";
import { formatDayMonth, formatDuration, formatEpisodeNumber } from "@/lib/time";
import { memo, useSyncExternalStore } from "react";
import type { EpisodeSummary } from "@/lib/api";
import { Thumbnail } from "@/ui/Thumbnail";
import { opening } from "@/lib/opening";
import { opensElsewhere } from "@/lib/events";
import { useEpisodeProgress } from "@/player/useEpisodeProgress";

const titleStyles = "line-clamp-3 text-[15px]/[19px] font-semibold tracking-[-0.016em]";
const factsStyles =
  "mt-[3px] flex gap-x-2.5 overflow-hidden text-[13.5px]/[16px] whitespace-nowrap tabular-nums mobile:gap-x-2 mobile:text-[13px]/[16px]";

/** The tallest words a card can have, never seen: only measured (useWordsHeight). */
export const WordsSample = ({ sampleRef }: { sampleRef: React.RefObject<HTMLSpanElement | null> }) => (
  <span ref={sampleRef} aria-hidden className="invisible absolute top-0 left-0 block">
    <span className={titleStyles}>
      A<br />A<br />A
    </span>
    <span className={factsStyles}>
      <span>1</span>
    </span>
  </span>
);

interface EpisodeCardProps {
  episode: EpisodeSummary;
  playing: boolean;
  onOpen: (episodeNumber: number, card: HTMLElement) => void;
  // Show how much is left instead of the length.
  resume?: boolean;
}

/**
 * Opening a card resumes the episode where it was left. It is a plain link
 * because each router `Link` subscribes to the address, and hundreds of them
 * rendering on every navigation stalled the panel's animation.
 */
const Card = ({ episode, playing, onOpen, resume = false }: EpisodeCardProps) => {
  const progress = useEpisodeProgress(episode);
  const loading = useSyncExternalStore(opening.subscribe, () => opening.get() === episode.episodeNumber);
  const watched = progress?.finished === true;
  // Shown instead of the length.
  const finished = watched ? "Watched" : undefined;
  const left = resume && progress ? `${formatDuration(episode.lengthSeconds - progress.position)} left` : undefined;
  const status = playing ? "Playing" : (left ?? finished);
  const title = displayTitle(episode.title);
  const number = numberBeside(title, episode.episodeNumber);
  const episodeId = String(formatEpisodeNumber(episode.episodeNumber));

  return (
    <a
      href={`/watch/${episodeId}`}
      aria-busy={loading ? true : undefined}
      data-playing={playing ? true : undefined}
      data-watched={watched && !playing ? true : undefined}
      className="episode-card press group/card min-w-0 flex-col rounded-[14px] p-2 pb-3 hover:bg-white/11 aria-busy:bg-white/11 data-playing:bg-white data-playing:text-on-white"
      onClick={(event) => {
        // Left to the browser: opening it in a tab or window of its own.
        if (opensElsewhere(event)) {
          return;
        }

        event.preventDefault();
        onOpen(episode.episodeNumber, event.currentTarget);
      }}
    >
      <Thumbnail episodeNumber={episode.episodeNumber} videoId={episode.videoId} progress={progress} early />
      <span className="episode-words mt-2.5 block">
        <span className={`${titleStyles} group-data-watched/card:text-secondary`}>{title}</span>
        <span className={`${factsStyles} text-secondary group-data-playing/card:text-on-white/75`}>
          {number !== undefined && <span>{number}</span>}
          <span>{formatDayMonth(episode.uploadDate)}</span>
          {status === undefined ? (
            <span>{formatDuration(episode.lengthSeconds)}</span>
          ) : (
            <span className="text-ink group-data-playing/card:text-on-white/75">{status}</span>
          )}
        </span>
      </span>
    </a>
  );
};

// Memoised because hundreds are listed, and most changes to the list touch only
// a few.
export const EpisodeCard = memo(Card);

export const EpisodeCardSkeleton = () => (
  <div className="flex flex-col gap-3 p-2" aria-hidden>
    <span className="pka-sk aspect-video w-full rounded-lg" />
    <span className="pka-sk h-4 w-4/5 rounded" />
    <span className="pka-sk pka-sk--soft h-3 w-24 rounded" />
  </div>
);

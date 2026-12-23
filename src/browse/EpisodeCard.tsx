import { displayTitle, numberBeside } from "@/lib/titles";
import { formatDayMonth, formatDuration, formatEpisodeNumber } from "@/lib/time";
import type { EpisodeSummary } from "@/lib/api";
import { Thumbnail } from "@/ui/Thumbnail";
import { takeOff } from "@/lib/flight";
import { useEpisodeProgress } from "@/player/useEpisodeProgress";

interface EpisodeCardProps {
  episode: EpisodeSummary;
  playing: boolean;
  onOpen: (episodeNumber: number) => void;
}

/**
 * Opening it resumes where it was left, its picture flying to the player. A
 * plain link: the router's own each watch the address, and hundreds of them
 * rendering on every navigation stalled the panel mid-animation.
 */
export const EpisodeCard = ({ episode, playing, onOpen }: EpisodeCardProps) => {
  const progress = useEpisodeProgress(episode);
  const watched = progress?.finished === true;
  // In place of how long it is.
  const finished = watched ? "Watched" : undefined;
  const status = playing ? "Playing" : finished;
  const title = displayTitle(episode.title);
  const number = numberBeside(title, episode.episodeNumber);
  const episodeId = String(formatEpisodeNumber(episode.episodeNumber));

  return (
    <a
      href={`/watch/${episodeId}`}
      data-playing={playing ? true : undefined}
      data-watched={watched && !playing ? true : undefined}
      className="episode-card press group/card flex min-w-0 flex-col rounded-[14px] p-2 pb-3 hover:bg-white/11 data-playing:bg-white data-playing:text-on-white"
      onClick={(event) => {
        // Left to the browser: opening it in a tab or window of its own.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }

        event.preventDefault();
        takeOff(episode.episodeNumber, event.currentTarget);
        onOpen(episode.episodeNumber);
      }}
    >
      <Thumbnail episodeNumber={episode.episodeNumber} videoId={episode.videoId} progress={progress} />
      <span className="episode-words mt-2.5 block">
        <span className="line-clamp-3 text-[15px]/[19px] font-semibold tracking-[-0.016em] group-data-watched/card:text-secondary">
          {title}
        </span>
        <span className="mt-[3px] flex gap-x-2.5 overflow-hidden text-[13.5px]/[16px] whitespace-nowrap text-secondary tabular-nums group-data-playing/card:text-on-white/75 mobile:gap-x-2 mobile:text-[13px]/[16px]">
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

export const EpisodeCardSkeleton = () => (
  <div className="flex flex-col gap-3 p-2" aria-hidden>
    <span className="pka-sk aspect-video w-full rounded-lg" />
    <span className="pka-sk h-4 w-4/5 rounded" />
    <span className="pka-sk pka-sk--soft h-3 w-24 rounded" />
  </div>
);

import { Check, Link2, ListFilter, SkipBack, SkipForward } from "lucide-react";
import { displayTitle, numberBeside } from "@/lib/titles";
import { formatDuration, formatEpisodeNumber, formatShortDate, formatTimestamp } from "@/lib/time";
import type { MomentFilter } from "./useMomentFilter";
import type { PkaEpisodeWithAll } from "@/lib/api";
import { player } from "@/player/controller";
import { usePosition } from "@/player/watchHistory";
import { useState } from "react";

const COPIED_FEEDBACK_MS = 1600;
// Longer titles are set smaller, to keep to a line or two.
const LONG_TITLE = 34;

const roundButton =
  "press glass flex h-11.5 min-w-11.5 cursor-pointer items-center justify-center gap-2 rounded-full leading-5 font-medium hover:bg-white/20 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-white/7";

const CopyLink = ({ episodeNumber, seconds }: { episodeNumber: number; seconds: number }) => {
  const [copied, setCopied] = useState(false);
  const label = copied ? "Link copied" : `Copy link to ${formatTimestamp(seconds)}`;

  // The URL is the one place a timestamp still belongs: for other people.
  const copy = async () => {
    const url = new URL(`/watch/${formatEpisodeNumber(episodeNumber)}`, globalThis.location.origin);

    url.searchParams.set("timestamp", String(seconds));

    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch {
      // Clipboard permission denied — nothing useful to fall back to.
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        className={`${roundButton} px-4 mobile:px-0`}
        onClick={() => {
          void copy();
        }}
      >
        {copied ? <Check className="size-4.5" /> : <Link2 className="size-4.5" />}
        <span className="mobile:hidden">{copied ? "Copied" : "Copy link"}</span>
      </button>
      {/* Read out when it changes; the button's own new label may not be. */}
      <output className="sr-only">{copied ? "Link copied" : ""}</output>
    </>
  );
};

interface EpisodeBarProps {
  episode: PkaEpisodeWithAll;
  activeIndex: number;
  filter: MomentFilter;
  momentsShown: boolean;
}

/** Title and facts under the player, with the episode's controls. */
export const EpisodeBar = ({ episode, activeIndex, filter, momentsShown }: EpisodeBarProps) => {
  const { videoId, title: rawTitle, lengthSeconds } = episode.youtubeDetails;
  const { events } = episode;
  const position = usePosition(videoId);
  const title = displayTitle(rawTitle);
  const number = numberBeside(title, episode.episode.number);
  const previous = events[activeIndex - 1];
  const next = events[activeIndex + 1];

  return (
    <section className="episode-bar">
      <div className="min-w-0 flex-[1_1_300px] mobile:basis-0">
        <h1 data-long={title.length > LONG_TITLE ? true : undefined} className="episode-title">
          {title}
        </h1>
        <p className="mt-2 flex flex-wrap gap-x-4 text-[16px] text-secondary tabular-nums mobile:mt-1.5 mobile:gap-x-3 mobile:text-[14.5px]">
          {number !== undefined && <span>{number}</span>}
          <span>{formatShortDate(episode.episode.uploadDate)}</span>
          <span>{formatDuration(lengthSeconds)}</span>
        </p>
      </div>
      <div className="episode-controls">
        {momentsShown && events.length > 0 && (
          <button
            type="button"
            aria-label="Find in this episode"
            title="Find in this episode"
            aria-pressed={filter.text !== null}
            className={`${roundButton} aria-pressed:bg-white aria-pressed:text-on-white`}
            onClick={() => filter.set(filter.text === null ? "" : null)}
          >
            <ListFilter className="size-4.5" />
          </button>
        )}
        {events.length > 0 && (
          <>
            <button
              type="button"
              aria-label="Previous moment"
              title="Previous moment"
              disabled={!previous}
              className={`${roundButton} mobile:hidden`}
              onClick={() => previous && player.seek(previous.timestamp)}
            >
              <SkipBack className="size-4 fill-current" />
            </button>
            <button
              type="button"
              aria-label="Next moment"
              title="Next moment"
              disabled={!next}
              className={`${roundButton} mobile:hidden`}
              onClick={() => next && player.seek(next.timestamp)}
            >
              <SkipForward className="size-4 fill-current" />
            </button>
          </>
        )}
        <CopyLink episodeNumber={episode.episode.number} seconds={Math.floor(position)} />
      </div>
    </section>
  );
};

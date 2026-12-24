import { Link, useNavigate } from "@tanstack/react-router";
import { displayTitle, numberBeside } from "@/lib/titles";
import { formatDuration, formatEpisodeNumber, formatShortDate, formatTimestamp, pluralise } from "@/lib/time";
import { lastHeight, markFarAway } from "./farAway";
import { useEffect, useRef, useState } from "react";
import { Highlight } from "@/ui/Highlight";
import type { SearchGroup } from "@/lib/api";
import { Thumbnail } from "@/ui/Thumbnail";
import { playFrom } from "@/lib/intents";
import { useEpisodeProgress } from "@/player/useEpisodeProgress";

// Given the width, an episode stands beside its moments rather than over them.
const groupStyles =
  "py-2.5 not-first:border-t not-first:border-line @min-[620px]/results:grid @min-[620px]/results:grid-cols-[clamp(200px,28cqw,280px)_minmax(0,1fr)] @min-[620px]/results:gap-x-2 @min-[620px]/results:py-4";
const episodeGrid =
  "grid grid-cols-[118px_1fr] items-center gap-3.5 max-[420px]:grid-cols-[104px_1fr] max-[420px]:gap-3 rounded-xl px-3.5 py-1.5 mobile:px-2 @min-[620px]/results:flex @min-[620px]/results:flex-col @min-[620px]/results:items-stretch @min-[620px]/results:gap-2.5 @min-[620px]/results:py-2";

interface ResultGroupProps {
  group: SearchGroup;
  query: string;
  terms: string[];
  // The episode in the player.
  watching: boolean;
  // Where the moment playing starts, if it is one of this episode's.
  playing: number | undefined;
  // The stage's shape when the results were opened.
  openedAs: string;
  onPlay: (episodeNumber: number, seconds: number) => void;
  onMore: (episodeNumber: number) => void;
}

/** An episode, and every moment in it that matched. */
export const ResultGroup = ({ group, query, terms, watching, playing, openedAs, onPlay, onMore }: ResultGroupProps) => {
  const { episode, matchCount, hits } = group;
  const progress = useEpisodeProgress(episode);
  const episodeId = String(formatEpisodeNumber(episode.episodeNumber));
  const title = displayTitle(episode.title);
  const number = numberBeside(title, episode.episodeNumber);
  const more = matchCount - hits.length;
  const navigate = useNavigate();
  const groupRef = useRef<HTMLElement | null>(null);

  const name = `${query}|${episodeId}`;
  // Rendered so from the start: anything measured before an effect could say it
  // has every episode laid out.
  // eslint-disable-next-line react/hook-use-state -- as it was at first, for good: nothing sets it
  const [height] = useState(() => lastHeight(name, openedAs));

  useEffect(() => (groupRef.current ? markFarAway(groupRef.current, name) : undefined), [name]);

  return (
    <section
      ref={groupRef}
      data-far={height === undefined ? undefined : ""}
      style={height === undefined ? undefined : { containIntrinsicHeight: `auto ${height}px` }}
      className={`result-group ${groupStyles}`}
    >
      <header data-at={episodeId} className="mb-1">
        <Link
          to="/watch/$episodeId"
          params={{ episodeId }}
          // The episode by itself, for a tab of its own or to copy. Pressed, it
          // opens beside the results.
          search={{}}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
              return;
            }

            event.preventDefault();
            void navigate({
              to: "/watch/$episodeId",
              params: { episodeId },
              search: { q: query },
              resetScroll: false,
              state: { ...playFrom(episode.episodeNumber), resultPicked: true },
            });
          }}
          // Only its title matched: the arrow keys stop here instead (useHitKeys).
          data-hit={hits.length === 0 ? [number, title].filter(Boolean).join(", ") : undefined}
          className={`press scroll-my-12 hover:bg-white/11 data-selected:bg-white/11 mobile:scroll-mt-[calc(var(--under-video)+8px)] ${episodeGrid}`}
        >
          <Thumbnail episodeNumber={episode.episodeNumber} videoId={episode.videoId} progress={progress} />
          <span className="min-w-0">
            <span className="line-clamp-3 text-[16px]/[1.25] font-semibold tracking-[-0.018em] mobile:text-[15px]/[1.25]">
              <Highlight text={title} terms={terms} />
            </span>
            <span className="mt-1 flex flex-wrap gap-x-3 text-[13.5px] text-secondary tabular-nums">
              {watching && <span className="text-ink">Playing</span>}
              {number !== undefined && <span>{number}</span>}
              <span>{formatShortDate(episode.uploadDate)}</span>
              <span className="mobile:hidden">{formatDuration(episode.lengthSeconds)}</span>
            </span>
          </span>
        </Link>
      </header>
      <div className="min-w-0">
        {hits.map((hit) => (
          <button
            key={hit.timestamp}
            type="button"
            // What the arrow keys announce when they reach it (useHitKeys).
            data-hit={`Episode ${episodeId}, ${formatTimestamp(hit.timestamp)}, ${hit.description}`}
            data-at={`${episodeId}:${hit.timestamp}`}
            data-active={hit.timestamp === playing ? true : undefined}
            aria-current={hit.timestamp === playing ? "true" : undefined}
            className="moment moment-hit"
            onClick={() => onPlay(episode.episodeNumber, hit.timestamp)}
          >
            <span className="min-w-0">
              <Highlight text={hit.description} terms={terms} />
            </span>
            <time>{formatTimestamp(hit.timestamp)}</time>
          </button>
        ))}
        {/* Only from a backend that still sends the first few matches; one
          that sends them all leaves nothing more to open. */}
        {more > 0 && (
          <button
            type="button"
            className="mx-3.5 mt-1 cursor-pointer mobile:mx-2 text-[14px] text-secondary hover:text-ink"
            onClick={() => onMore(episode.episodeNumber)}
          >
            {pluralise(more, "more moment")} in this episode
          </button>
        )}
      </div>
    </section>
  );
};

export const ResultGroupSkeleton = () => (
  <div aria-hidden className={groupStyles}>
    <div className={episodeGrid}>
      <span className="pka-sk aspect-video w-full rounded-lg" />
      <span className="flex flex-col gap-2.5">
        <span className="pka-sk h-4 w-3/4 rounded" />
        <span className="pka-sk pka-sk--soft h-3 w-1/2 rounded" />
      </span>
    </div>
    <div>
      <span className="pka-sk pka-sk--soft mx-3.5 mt-3 mobile:mx-2 h-3.5 w-4/5 rounded" />
      <span className="pka-sk pka-sk--soft mx-3.5 mt-4 mobile:mx-2 mb-2 h-3.5 w-3/5 rounded" />
    </div>
  </div>
);

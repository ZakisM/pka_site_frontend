import { EpisodeCard, EpisodeCardSkeleton } from "./EpisodeCard";
import { createStore, useStore } from "@/lib/store";
import { isStacked, scrollerOf } from "@/lib/layout";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { EpisodeSummary } from "@/lib/api";
import { PillGroup } from "@/ui/PillGroup";
import { allEpisodesQuery } from "@/lib/queries";
import { currentPositions } from "@/player/watchHistory";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useYearSpy } from "./useYearSpy";
import { watchProgress } from "@/lib/progress";
import { yearOf } from "@/lib/time";

type Filter = "all" | "unfinished" | "unwatched";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unfinished", label: "Unfinished" },
  { value: "unwatched", label: "Not watched" },
];

const NOTHING: Record<Filter, [string, string]> = {
  all: ["No episodes yet.", "They appear here once the index has some."],
  unfinished: ["Nothing unfinished.", "Episodes you stop part-way wait for you here."],
  unwatched: ["You’ve started every episode.", "The next one is out soon."],
};

// Kept for the session.
const episodeFilter = createStore<Filter>("all");

const SKELETONS = Array.from({ length: 12 }, (_, index) => index);

const keeps = (filter: Filter, episode: EpisodeSummary, positions: ReadonlyMap<string, number>) => {
  if (filter === "all") {
    return true;
  }

  const progress = watchProgress(positions.get(episode.videoId) ?? 0, episode.lengthSeconds);

  return filter === "unwatched" ? progress === undefined : progress?.finished === false;
};

const byYear = (episodes: EpisodeSummary[]) => [
  ...Map.groupBy(episodes, (episode) => yearOf(episode.uploadDate)).entries(),
];

// Enough to fill the panel as it opens; the rest follow a moment later.
const YEARS_AT_ONCE = 2;

interface EpisodesPanelProps {
  shown: boolean;
  // The episode in the player, once it has been played.
  playing: number | undefined;
}

/** The whole archive, newest first, by year. */
export const EpisodesPanel = ({ shown, playing }: EpisodesPanelProps) => {
  const { data: episodes, isError, refetch } = useQuery(allEpisodesQuery);
  const filter = useStore(episodeFilter);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  // As it was when the list opened, or the filter changed: an episode doesn't
  // leave the list, or join it, while it plays beside it.
  const [positions, setPositions] = useState(currentPositions);
  const [wasShown, setWasShown] = useState(shown);

  if (shown !== wasShown) {
    setWasShown(shown);

    if (shown) {
      setPositions(currentPositions());
    }
  }

  const years = useMemo(
    () => byYear((episodes ?? []).filter((episode) => keeps(filter, episode, positions))),
    [episodes, filter, positions],
  );
  // Rendered in the background, so hundreds of cards never hold up the panel
  // opening or the filter's pill sliding.
  const listed = useDeferredValue(years, years.slice(0, YEARS_AT_ONCE));
  const { year, jump } = useYearSpy({
    panelRef,
    barRef,
    shown,
    listKey: `${filter}:${listed.map(([inYear]) => inYear).join(",")}`,
  });

  // The first time it opens, on the episode playing, if that is out of sight.
  const loaded = episodes !== undefined && listed === years;

  useEffect(() => {
    const panel = panelRef.current;
    const card = panel?.querySelector<HTMLElement>("[data-playing]");

    if (!loaded || !panel || !card || isStacked() || panel.scrollTop > 0) {
      return;
    }

    const at = card.getBoundingClientRect();
    const view = panel.getBoundingClientRect();

    // Not scrollIntoView, which would move the page as well.
    if (at.bottom > view.bottom - 20) {
      panel.scrollTop = at.top - view.top - (view.height - at.height) / 2;
    }
  }, [loaded]);

  const navigate = useNavigate();
  const open = useCallback(
    (episodeNumber: number) => {
      void navigate({ to: "/watch/$episodeId", params: { episodeId: String(episodeNumber) } });
    },
    [navigate],
  );

  const [nothing, hint] = NOTHING[filter];

  return (
    <section
      ref={panelRef}
      aria-label="All episodes"
      data-shown={shown}
      data-scroll-restoration-id="episodes"
      className="panel-scroll panel-browse pb-10"
    >
      <div ref={barRef} className="episodes-bar">
        <div className="year-bar">
          <PillGroup
            label="Jump to a year"
            options={years.map(([value]) => ({ value, label: String(value) }))}
            value={year}
            onChange={jump}
            className="year-strip"
          />
        </div>
        <PillGroup
          label="Show"
          options={FILTERS}
          value={filter}
          onChange={(next) => {
            episodeFilter.set(next);
            setPositions(currentPositions());

            if (panelRef.current) {
              scrollerOf(panelRef.current).scrollTop = 0;
            }
          }}
          boxed
        />
      </div>
      {isError && !episodes && (
        <p className="px-2 pt-6 text-[15px]/[1.5] text-secondary">
          The episode list didn’t load.{" "}
          <button
            type="button"
            className="cursor-pointer font-medium text-ink underline underline-offset-3"
            onClick={() => {
              void refetch();
            }}
          >
            Try again
          </button>
        </p>
      )}
      {!episodes && !isError && (
        <div className="episode-wall pt-4">
          {SKELETONS.map((key) => (
            <EpisodeCardSkeleton key={key} />
          ))}
        </div>
      )}
      {episodes && years.length === 0 && (
        <p className="px-2 pt-6 text-[23px]/[1.15] font-semibold tracking-[-0.03em] text-balance">
          {nothing} <span className="text-muted">{hint}</span>
        </p>
      )}
      {listed.map(([label, inYear]) => (
        <section key={label} aria-label={String(label)}>
          <h2
            data-year={label}
            className="px-2 pt-5.5 pb-2.5 text-[25px] font-semibold tracking-[-0.035em] tabular-nums mobile:pt-4.5 mobile:pb-2"
          >
            {label}
          </h2>
          <div className="episode-wall">
            {inYear.map((episode) => (
              <EpisodeCard
                key={episode.episodeNumber}
                episode={episode}
                playing={episode.episodeNumber === playing}
                onOpen={open}
              />
            ))}
          </div>
        </section>
      ))}
    </section>
  );
};

import { EpisodeCard, EpisodeCardSkeleton, WordsSample } from "./EpisodeCard";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef } from "react";
import { EpisodeFilter } from "./EpisodeFilter";
import type { EpisodeSummary } from "@/lib/api";
import type { Filter } from "@/lib/panels";
import { PillGroup } from "@/ui/PillGroup";
import { Scrollbar } from "@/ui/Scrollbar";
import { YearWall } from "./YearWall";
import { allEpisodesQuery } from "@/lib/queries";
import { isStacked } from "@/lib/layout";
import { measureWall } from "@/lib/wall";
import { openEpisode } from "@/lib/opening";
import { playFrom } from "@/lib/intents";
import { useListScroll } from "./useListScroll";
import { useListing } from "./useListing";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRecentEpisodes } from "@/player/watchHistory";
import { useWordsHeight } from "./useWordsHeight";
import { useYearSpy } from "./useYearSpy";
import { watchProgress } from "@/lib/progress";
import { yearOf } from "@/lib/time";

const NOTHING: Record<Filter, [string, string]> = {
  all: ["No episodes yet.", "They appear here once the index has some."],
  unfinished: ["Nothing unfinished.", "Episodes you stop part-way wait for you here."],
  unwatched: ["You’ve started every episode.", "The next one is out soon."],
};

const SKELETONS = Array.from({ length: 12 }, (_, index) => index);

const keeps = (filter: Filter, episode: EpisodeSummary, positions: ReadonlyMap<string, number>) => {
  if (filter === "all") {
    return true;
  }

  const progress = watchProgress(positions.get(episode.videoId) ?? 0, episode.lengthSeconds);

  return filter === "unwatched" ? progress === undefined : progress?.finished === false;
};

// By hand because Map.groupBy is missing before Safari 17.4, Chrome 117 and
// Firefox 119, where using it crashed the page.
const byYear = (episodes: EpisodeSummary[]) => {
  const years = new Map<number, EpisodeSummary[]>();

  for (const episode of episodes) {
    const year = yearOf(episode.uploadDate);
    const others = years.get(year);

    if (others) {
      others.push(episode);
    } else {
      years.set(year, [episode]);
    }
  }

  return [...years];
};

type Listed = readonly (readonly [number, EpisodeSummary[]])[];

/** Where an episode's card is, or would be if it were near the screen. */
const placeOf = (panel: HTMLElement, listed: Listed, episodeNumber: number | undefined) => {
  for (const [year, episodes] of listed) {
    const index = episodes.findIndex((episode) => episode.episodeNumber === episodeNumber);
    const wall = index === -1 ? null : panel.querySelector<HTMLElement>(`[data-wall="${year}"]`);

    if (wall) {
      const { top, columns, step } = measureWall(wall, episodes.length);

      return { top: top + Math.floor(index / columns) * step, height: step };
    }
  }

  return null;
};

// The most columns there are (.episode-row in styles.css shows one row).
const RESUMABLE = 7;

const headingStyles =
  "px-2 pt-5.5 pb-2.5 text-[25px] font-semibold tracking-[-0.035em] tabular-nums mobile:pt-4.5 mobile:pb-2";

interface EpisodesPanelProps {
  shown: boolean;
  // The episode in the player, once it has been played.
  playing: number | undefined;
}

/** The whole archive, newest first, by year. */
export const EpisodesPanel = ({ shown, playing }: EpisodesPanelProps) => {
  const { data: episodes, isError, refetch } = useQuery(allEpisodesQuery);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const sampleRef = useWordsHeight(panelRef);

  const { filter, positions, picked } = useListing(panelRef, shown);
  const years = useMemo(() => byYear(episodes ?? []), [episodes]);
  const listed = useMemo(
    () =>
      years
        .map(([value, inYear]) => [value, inYear.filter((episode) => keeps(filter, episode, positions))] as const)
        .filter(([, inYear]) => inYear.length > 0),
    [years, filter, positions],
  );

  const { year, jump } = useYearSpy({
    panelRef,
    barRef,
    shown,
    listKey: `${filter}:${listed.map(([value]) => value).join(",")}`,
  });

  // The first time it opens, scroll to the episode that is playing if it is out
  // of sight.
  const loaded = episodes !== undefined;

  useListScroll(panelRef, loaded);

  const openedRef = useRef(false);
  const showPlaying = useEffectEvent(() => {
    const panel = panelRef.current;
    const at = panel && !isStacked() && panel.scrollTop === 0 ? placeOf(panel, listed, playing) : null;

    if (!panel || !at) {
      return;
    }

    const view = panel.getBoundingClientRect();

    // Not scrollIntoView, which would move the page as well.
    if (at.top + at.height > view.bottom - 20) {
      panel.scrollTop = at.top - view.top - (view.height - at.height) / 2;
    }
  });

  useEffect(() => {
    if (loaded && shown && !openedRef.current) {
      openedRef.current = true;
      showPlaying();
    }
  }, [loaded, shown]);

  // Most recently opened first, as far back as is remembered.
  const recent = useRecentEpisodes();
  const resumable = useMemo(() => {
    const byNumber = new Map(episodes?.map((episode) => [episode.episodeNumber, episode]));

    return recent
      .map((episodeNumber) => byNumber.get(episodeNumber))
      .filter((episode) => episode !== undefined)
      .filter((episode) => keeps("unfinished", episode, positions))
      .slice(0, RESUMABLE);
  }, [recent, episodes, positions]);

  const navigate = useNavigate();
  const open = useCallback(
    (episodeNumber: number, card: HTMLElement) => {
      const byKeyboard = card.matches(":focus-visible");

      void openEpisode(episodeNumber, async () => {
        await navigate({
          to: "/watch/$episodeId",
          params: { episodeId: String(episodeNumber) },
          state: playFrom(episodeNumber),
        });

        // The focused card is gone with the list, so move focus to what it
        // opened.
        if (byKeyboard) {
          document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
        }
      });
    },
    [navigate],
  );

  const [nothing, hint] = NOTHING[filter];

  return (
    <>
      <section
        ref={panelRef}
        aria-label="All episodes"
        tabIndex={-1}
        data-shown={shown}
        data-scroll-restoration-id="episodes"
        className="panel-scroll panel-browse pb-10 outline-none"
      >
        <WordsSample sampleRef={sampleRef} />
        <div ref={barRef} className="episodes-bar">
          <div className="year-bar">
            <PillGroup
              label="Jump to a year"
              options={listed.map(([value]) => ({ value, label: String(value) }))}
              value={year}
              onChange={jump}
              className="year-strip"
            />
          </div>
          <EpisodeFilter onPick={picked} />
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
        {episodes && listed.length === 0 && (
          <p className="px-2 pt-6 text-[23px]/[1.15] font-semibold tracking-[-0.03em] text-balance">
            {nothing} <span className="text-muted">{hint}</span>
          </p>
        )}
        {resumable.length > 0 && (
          <section aria-label="Continue watching" hidden={filter !== "all"}>
            <h2 className={headingStyles}>Continue watching</h2>
            <div className="episode-wall episode-row">
              {resumable.map((episode) => (
                <EpisodeCard
                  key={episode.episodeNumber}
                  episode={episode}
                  playing={episode.episodeNumber === playing}
                  onOpen={open}
                  resume
                />
              ))}
            </div>
          </section>
        )}
        {listed.map(([label, inYear]) => (
          <section key={label} aria-label={String(label)}>
            <h2 data-year={label} className={headingStyles}>
              {label}
            </h2>
            <YearWall year={label} episodes={inYear} playing={playing} onOpen={open} />
          </section>
        ))}
      </section>
      <Scrollbar scrollRef={panelRef} shown={shown} className="scrollbar-browse" />
    </>
  );
};

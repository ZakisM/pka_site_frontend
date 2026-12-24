import { ResultGroup, ResultGroupSkeleton } from "./ResultGroup";
import { isStacked, scrollerOf, showVideo } from "@/lib/layout";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { CloseSearch } from "./CloseSearch";
import { PillGroup } from "@/ui/PillGroup";
import type { PlayingMoment } from "./SearchPanel";
import type { SearchSort } from "@/lib/api";
import { SearchStatus } from "./SearchStatus";
import { Spinner } from "@/ui/Loaders";
import { forgetPlace } from "./resultsPlace";
import { playFrom } from "@/lib/intents";
import { pluralise } from "@/lib/time";
import { searchQuery } from "@/lib/queries";
import { searchSort } from "./searchState";
import { searchTerms } from "@/lib/searchTerms";
import { useHitKeys } from "./useHitKeys";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSentinel } from "./useSentinel";
import { useStageShape } from "@/lib/panels";
import { useStore } from "@/lib/store";

const SKELETON_GROUPS = [0, 1, 2, 3];

const SORTS: { value: SearchSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "matches", label: "Most matches" },
];

interface QueryOutcome {
  isError: boolean;
  isFetchNextPageError: boolean;
  hasData: boolean;
  isPlaceholderData: boolean;
}

// The first page failed — including when the rows on screen are the previous
// query's placeholder, which would otherwise sit under the new query with a
// spinner that never stops. A failed later page is shown at the list's end.
const searchFailed = ({ isError, isFetchNextPageError, hasData, isPlaceholderData }: QueryOutcome) =>
  isError && !isFetchNextPageError && (!hasData || isPlaceholderData);

interface SearchResultsProps {
  query: string;
  scrollRoot: React.RefObject<HTMLElement | null>;
  playingEpisode: number | undefined;
  playing: PlayingMoment | undefined;
}

interface ResultsBarProps {
  query: string;
  totals: { totalMoments: number; totalEpisodes: number } | undefined;
  updating: boolean;
}

/** How much matches, and the order it is in. */
const ResultsBar = ({ query, totals, updating }: ResultsBarProps) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-2 pl-3.5 mobile:pl-2">
    <p className="flex items-center gap-3 text-[14px] text-secondary tabular-nums">
      {totals
        ? `${pluralise(totals.totalMoments, "moment")} in ${pluralise(totals.totalEpisodes, "episode")}`
        : "Searching…"}
      {updating && <Spinner label="Updating results" />}
    </p>
    <PillGroup
      label="Sort results"
      options={SORTS}
      value={useStore(searchSort)}
      onChange={(sort) => {
        // Sorted differently, the results start from the top.
        forgetPlace(query);
        searchSort.set(sort);
      }}
      boxed
      className="ml-auto @max-[640px]/results:order-last mobile:ml-0 mobile:w-[calc(100%-8px)] mobile:max-w-[420px]"
    />
    {/* When the results are beside the video, the close button is with the tabs
        instead. */}
    {useStageShape() === "search" && <CloseSearch />}
  </div>
);

interface FailedProps {
  text: string;
  busy: boolean;
  onRetry: () => Promise<unknown>;
}

const Failed = ({ text, busy, onRetry }: FailedProps) => (
  <p className="px-3.5 py-4 text-[15px]/[1.6] text-secondary mobile:px-2">
    {text}{" "}
    <button
      type="button"
      disabled={busy}
      className="cursor-pointer font-medium text-ink underline underline-offset-3 disabled:opacity-50"
      onClick={() => {
        void onRetry();
      }}
    >
      Try again
    </button>
  </p>
);

const Nothing = ({ query }: { query: string }) => (
  <p className="px-3.5 pt-3 text-[23px]/[1.15] font-semibold tracking-[-0.03em] text-balance mobile:px-2">
    Nothing matches “{query}”. <span className="text-muted">Try fewer words, or check the spelling of a name.</span>
  </p>
);

/** Everything that matches, by episode. Playing one leaves the results open. */
export const SearchResults = ({ query, scrollRoot, playingEpisode, playing }: SearchResultsProps) => {
  const navigate = useNavigate();
  const router = useRouter();
  const sort = useStore(searchSort);
  const {
    data,
    isError,
    isFetchNextPageError,
    isPlaceholderData,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery(searchQuery(query, sort));
  const terms = searchTerms(query);
  const groups = data?.pages.flatMap((page) => page.groups);
  const totals = data?.pages[0];
  const sentinelRef = useSentinel({
    onReach: useCallback(() => {
      void fetchNextPage();
    }, [fetchNextPage]),
    // Off while the end-of-list marker is swapped for the error, so it is
    // watched afresh when it comes back, however the error cleared.
    enabled: hasNextPage && !isFetchingNextPage && !isPlaceholderData && !isFetchNextPageError,
    generation: data?.pages.length ?? 0,
    scrollRoot,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pickedRef = useRef<HTMLOutputElement | null>(null);

  useHitKeys({
    containerRef,
    pickedRef,
    resetKey: `${query}|${sort}|${isPlaceholderData}`,
    query,
    current: !isPlaceholderData,
  });

  const open = useCallback(() => {
    // Phones put the keyboard away, to see what plays; elsewhere the box keeps
    // focus, and the arrow keys carry on from here.
    if (
      (isStacked() || globalThis.matchMedia("(pointer: coarse)").matches) &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }

    showVideo();
  }, []);

  // Playing a result moves the results beside the video, which lays them out
  // again. Keep the picked one where it was on screen, unless the viewer has
  // scrolled.
  const shape = useStageShape();
  const [openedAs] = useState(shape);
  const pickedAtRef = useRef<{ element: Element; offset: number } | null>(null);

  useLayoutEffect(() => {
    const picked = pickedAtRef.current;

    pickedAtRef.current = null;

    if (shape !== "results" || !picked || !scrollRoot.current) {
      return;
    }

    if (isStacked()) {
      // The tabs that appear above the results push it down, perhaps behind the
      // bar at the bottom.
      picked.element.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else {
      const scroller = scrollerOf(scrollRoot.current);

      scroller.scrollTop += picked.element.getBoundingClientRect().top + scroller.scrollTop - picked.offset;
    }
  }, [shape, scrollRoot]);

  const play = useCallback(
    (episodeNumber: number, seconds: number) => {
      open();

      const { pathname, search } = router.state.location;
      const samePage = pathname === `/watch/${episodeNumber}` && search.q === query;

      void navigate({
        to: "/watch/$episodeId",
        params: { episodeId: String(episodeNumber) },
        search: { q: query },
        resetScroll: false,
        // Another moment of the episode on screen isn't another page to go back through.
        replace: samePage,
        state: (previous) => ({
          ...(samePage ? previous : {}),
          ...playFrom(episodeNumber, seconds),
          resultPicked: true,
        }),
      });
    },
    [navigate, open, query, router],
  );

  const more = useCallback(
    (episodeNumber: number) => {
      open();
      void navigate({
        to: "/watch/$episodeId",
        params: { episodeId: String(episodeNumber) },
        search: {},
      });
    },
    [navigate, open],
  );

  // Shown in place, never thrown: an error boundary above this would take the
  // stage, and its player, down with it.
  if (searchFailed({ isError, isFetchNextPageError, hasData: data !== undefined, isPlaceholderData })) {
    return <Failed text="Search isn’t responding right now." busy={isFetching} onRetry={refetch} />;
  }

  return (
    <div
      ref={containerRef}
      onClickCapture={({ target }) => {
        const element = target instanceof Element ? target.closest("button, a") : null;

        pickedAtRef.current =
          element && scrollRoot.current
            ? { element, offset: element.getBoundingClientRect().top + scrollerOf(scrollRoot.current).scrollTop }
            : null;
      }}
    >
      <SearchStatus query={query} totals={totals} updating={isPlaceholderData} pickedRef={pickedRef} />
      {groups?.length === 0 && !isPlaceholderData ? (
        <Nothing query={query} />
      ) : (
        <>
          <ResultsBar query={query} totals={totals} updating={isPlaceholderData || !totals} />
          <div className={`transition-opacity duration-150 ${isPlaceholderData ? "opacity-60" : ""}`}>
            {groups
              ? groups.map((group) => (
                  <ResultGroup
                    key={group.episode.episodeNumber}
                    group={group}
                    query={query}
                    terms={terms}
                    watching={group.episode.episodeNumber === playingEpisode}
                    playing={playing?.episodeNumber === group.episode.episodeNumber ? playing.timestamp : undefined}
                    openedAs={openedAs}
                    onPlay={play}
                    onMore={more}
                  />
                ))
              : SKELETON_GROUPS.map((key) => <ResultGroupSkeleton key={key} />)}
            {isFetchingNextPage && <ResultGroupSkeleton />}
          </div>
          {hasNextPage && !isFetchNextPageError && <div ref={sentinelRef} aria-hidden className="h-px" />}
          {/* A retry keeps the error until it succeeds: hide it meanwhile. */}
          {isFetchNextPageError && !isFetchingNextPage && (
            <Failed text="Couldn’t load more results." busy={false} onRetry={fetchNextPage} />
          )}
        </>
      )}
    </div>
  );
};

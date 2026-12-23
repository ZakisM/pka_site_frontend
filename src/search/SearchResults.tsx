import { ResultGroup, ResultGroupSkeleton } from "./ResultGroup";
import { filterMoments, playFrom } from "@/lib/intents";
import { useCallback, useRef } from "react";
import { PillGroup } from "@/ui/PillGroup";
import type { PlayingMoment } from "./SearchPanel";
import type { SearchSort } from "@/lib/api";
import { SearchStatus } from "./SearchStatus";
import { Ticks } from "@/ui/Loaders";
import { isStacked } from "@/lib/layout";
import { pluralise } from "@/lib/time";
import { searchQuery } from "@/lib/queries";
import { searchSort } from "./searchState";
import { searchTerms } from "@/lib/searchTerms";
import { useHitKeys } from "./useHitKeys";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useSentinel } from "@/lib/hooks";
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

const linkStyles = "cursor-pointer font-medium text-ink underline underline-offset-3 disabled:opacity-50";

interface SearchResultsProps {
  query: string;
  scrollRoot: React.RefObject<HTMLElement | null>;
  playing: PlayingMoment | undefined;
}

interface ResultsBarProps {
  totals: { totalMoments: number; totalEpisodes: number } | undefined;
  updating: boolean;
}

/** How much matches, and the order it is in. */
const ResultsBar = ({ totals, updating }: ResultsBarProps) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-2 pl-3.5 mobile:pl-2">
    <p className="flex items-center gap-3 text-[14px] text-secondary tabular-nums">
      {totals
        ? `${pluralise(totals.totalMoments, "moment")} in ${pluralise(totals.totalEpisodes, "episode")}`
        : "Searching…"}
      {updating && <Ticks size="sm" tone="muted" label="Updating results" />}
    </p>
    <PillGroup
      label="Sort results"
      options={SORTS}
      value={useStore(searchSort)}
      onChange={searchSort.set}
      boxed
      className="mobile:mr-2 mobile:w-full mobile:max-w-[420px]"
    />
  </div>
);

/** Everything that matches, by episode. Playing one leaves the results open. */
export const SearchResults = ({ query, scrollRoot, playing }: SearchResultsProps) => {
  const navigate = useNavigate();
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
  const terms = searchTerms(query);

  useHitKeys({ containerRef, pickedRef, resetKey: `${query}|${sort}`, query, current: !isPlaceholderData });

  const open = useCallback(() => {
    // Phones put the keyboard away, to see what plays; elsewhere the box keeps
    // focus, and the arrow keys carry on from here.
    if (isStacked() && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const play = useCallback(
    (episodeNumber: number, seconds: number) => {
      open();
      void navigate({
        to: "/watch/$episodeId",
        params: { episodeId: String(episodeNumber) },
        search: { q: query },
        resetScroll: false,
        state: playFrom(episodeNumber, seconds),
      });
    },
    [navigate, open, query],
  );

  const more = useCallback(
    (episodeNumber: number) => {
      open();
      void navigate({
        to: "/watch/$episodeId",
        params: { episodeId: String(episodeNumber) },
        search: {},
        state: filterMoments(episodeNumber, query),
      });
    },
    [navigate, open, query],
  );

  // Shown in place, never thrown: an error boundary above this would take the
  // stage, and its player, down with it.
  if (searchFailed({ isError, isFetchNextPageError, hasData: data !== undefined, isPlaceholderData })) {
    return (
      <p className="px-3.5 mobile:px-2 pt-3 text-[15px]/[1.6] text-secondary">
        Search isn’t responding right now.{" "}
        <button
          type="button"
          disabled={isFetching}
          className={linkStyles}
          onClick={() => {
            void refetch();
          }}
        >
          Try again
        </button>
      </p>
    );
  }

  return (
    <div ref={containerRef}>
      <SearchStatus query={query} totals={totals} updating={isPlaceholderData} pickedRef={pickedRef} />
      {groups && groups.length === 0 && !isPlaceholderData ? (
        <p className="px-3.5 mobile:px-2 pt-3 text-[23px]/[1.15] font-semibold tracking-[-0.03em] text-balance">
          Nothing matches “{query}”.{" "}
          <span className="text-muted">Try fewer words, or check the spelling of a name.</span>
        </p>
      ) : (
        <>
          <ResultsBar totals={totals} updating={isPlaceholderData || !totals} />
          <div className={`transition-opacity duration-150 ${isPlaceholderData ? "opacity-60" : ""}`}>
            {groups
              ? groups.map((group) => (
                  <ResultGroup
                    key={group.episode.episodeNumber}
                    group={group}
                    query={query}
                    terms={terms}
                    playing={playing?.episodeNumber === group.episode.episodeNumber ? playing.timestamp : undefined}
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
            <p className="px-3.5 mobile:px-2 py-5 text-[14px] text-secondary">
              Couldn’t load more results.{" "}
              <button
                type="button"
                className={linkStyles}
                onClick={() => {
                  void fetchNextPage();
                }}
              >
                Try again
              </button>
            </p>
          )}
        </>
      )}
    </div>
  );
};

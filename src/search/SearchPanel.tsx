import { useLayoutEffect, useRef } from "react";
import { SearchHint } from "./SearchHint";
import { SearchResults } from "./SearchResults";
import { resultsScroll } from "./searchState";
import { scrollerOf } from "@/lib/layout";
import { useSearch } from "@tanstack/react-router";

export interface PlayingMoment {
  episodeNumber: number;
  timestamp: number;
}

/** Search, beside the video: what matches `?q=`, or what could be typed. */
export const SearchPanel = ({ playing }: { playing: PlayingMoment | undefined }) => {
  const query = useSearch({ strict: false, select: (search) => search.q });
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Reopening a query's results puts them back where they were left. (Back
  // and Forward are handled by the router's restoration; this covers opening
  // them again from the search box, which is a new history entry.)
  useLayoutEffect(() => {
    const panel = panelRef.current;

    if (!panel) {
      return;
    }

    // A query not seen before starts at the top, not at the last one's offset.
    scrollerOf(panel).scrollTop = query === undefined ? 0 : (resultsScroll.get(query) ?? 0);

    if (query === undefined) {
      return;
    }

    const record = () => {
      resultsScroll.set(query, scrollerOf(panel).scrollTop);
    };

    // Either can be what scrolls (lib/layout).
    panel.addEventListener("scroll", record, { passive: true });
    globalThis.addEventListener("scroll", record, { passive: true });

    return () => {
      panel.removeEventListener("scroll", record);
      globalThis.removeEventListener("scroll", record);
    };
  }, [query]);

  return (
    <section
      ref={panelRef}
      aria-label="Search"
      data-scroll-restoration-id="search-results"
      className="panel-scroll panel-in panel-fade px-2 pt-6 pb-9 mobile:pt-4"
    >
      {query === undefined ? <SearchHint /> : <SearchResults query={query} scrollRoot={panelRef} playing={playing} />}
    </section>
  );
};

import { goToPlace, recordPlace } from "./resultsPlace";
import { useLayoutEffect, useRef } from "react";
import { Scrollbar } from "@/ui/Scrollbar";
import { SearchResults } from "./SearchResults";
import { searchSort } from "./searchState";
import { useStore } from "@/lib/store";

export interface PlayingMoment {
  episodeNumber: number;
  timestamp: number;
}

interface SearchPanelProps {
  query: string;
  shown: boolean;
  // The episode in the player, once it has played.
  playingEpisode: number | undefined;
  playing: PlayingMoment | undefined;
}

/** Search, beside the video: what matches `?q=`. */
export const SearchPanel = ({ query, shown, playingEpisode, playing }: SearchPanelProps) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  const sort = useStore(searchSort);

  // Reopening a search puts it back where it was left (resultsPlace). Back and
  // Forward are the router's to restore; this is for opening it from the box,
  // which is a new history entry.
  useLayoutEffect(() => {
    const panel = panelRef.current;

    // Hidden behind the episode's own tab: there is no place to keep.
    if (!panel || !shown) {
      return;
    }

    goToPlace(panel, query, sort);

    const record = () => recordPlace(panel, query, sort);

    // Either can be what scrolls (lib/layout).
    panel.addEventListener("scroll", record, { passive: true });
    globalThis.addEventListener("scroll", record, { passive: true });

    return () => {
      panel.removeEventListener("scroll", record);
      globalThis.removeEventListener("scroll", record);
    };
  }, [query, sort, shown]);

  return (
    <>
      <section
        ref={panelRef}
        aria-label="Search"
        data-shown={shown}
        inert={!shown}
        data-scroll-restoration-id="search-results"
        className="@container/results panel-scroll panel-in panel-fade px-3 mobile:px-2 pt-6 pb-9 mobile:pt-4"
      >
        <SearchResults query={query} scrollRoot={panelRef} playingEpisode={playingEpisode} playing={playing} />
      </section>
      <Scrollbar scrollRef={panelRef} shown={shown} />
    </>
  );
};

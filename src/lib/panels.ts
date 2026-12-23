import { createStore, useStore } from "./store";
import { useRouter, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

declare module "@tanstack/react-router" {
  interface HistoryState {
    // Set on history entries that opened a panel over what was beside the
    // video, so closing it is a step back rather than another entry.
    searchOverlay?: boolean;
    browseOverlay?: boolean;
  }
}

/**
 * What the panel beside the video shows. Search and the episode list are root
 * search params (`?q=`, `?browse=true`), not routes: they open over whichever
 * episode is playing, and the video plays on beside them.
 */
export type Panel = "moments" | "search" | "browse";

// The search box was clicked into with nothing typed yet: the panel says what
// can be searched. Not in the URL: there is nothing in it to share or return to.
export const searchIntro = createStore(false);

export const usePanel = (): Panel => {
  const { q, browse } = useSearch({ strict: false });
  const intro = useStore(searchIntro);

  if (q !== undefined || intro) {
    return "search";
  }

  return browse === true ? "browse" : "moments";
};

/**
 * Closes the results. When they were opened over a page in this session, that
 * is a step back in history; a shared results link, or an episode opened from
 * the results, has nothing to go back to, so it just drops the query.
 */
export const useCloseSearch = () => {
  const router = useRouter();

  return useCallback(() => {
    searchIntro.set(false);

    if (router.state.location.search.q === undefined) {
      return;
    }

    if (router.state.location.state.searchOverlay === true) {
      router.history.back();

      return;
    }

    void router.navigate({
      to: ".",
      search: (previous) => ({ ...previous, q: undefined }),
      replace: true,
      resetScroll: false,
    });
  }, [router]);
};

/** Opens the episode list, or closes it if it is what's showing. */
export const useToggleBrowse = () => {
  const router = useRouter();
  const closeSearch = useCloseSearch();

  return useCallback(() => {
    const { search, state } = router.state.location;
    const searching = search.q !== undefined;

    // Under the search already: closing the search uncovers it.
    if (search.browse === true && (searching || searchIntro.get())) {
      closeSearch();

      return;
    }

    searchIntro.set(false);

    if (search.browse === true) {
      if (state.browseOverlay === true) {
        router.history.back();
      } else {
        void router.navigate({
          to: ".",
          search: (previous) => ({ ...previous, browse: undefined }),
          replace: true,
        });
      }

      return;
    }

    // Takes the place of the results, if they are open, so that closing the
    // list returns to the page rather than to them.
    void router.navigate({
      to: ".",
      search: (previous) => ({ ...previous, q: undefined, browse: true }),
      replace: searching,
      state: { browseOverlay: !searching || state.searchOverlay === true },
    });
  }, [router, closeSearch]);
};

import { useRouter, useRouterState, useSearch } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { createStore } from "./store";
import { useCallback } from "react";

declare module "@tanstack/react-router" {
  interface HistoryState {
    // Set on history entries that opened a panel over what was beside the
    // video, so closing it is a step back rather than another entry.
    searchOverlay?: boolean;
    browseOverlay?: boolean;
    // A result was played, so the results moved beside the video.
    resultPicked?: boolean;
  }
}

/**
 * What the panel beside the video shows. Search and the episode list are root
 * search params (`?q=`, `?browse=true`), not routes: they open over whichever
 * episode is playing, and the video plays on beside them. Home always has the
 * list, without saying so in its URL.
 */
export type Panel = "moments" | "search" | "browse";

// Whether there is a stage for a panel to open on: About has none, nor has an
// episode that couldn't be opened. Panels then open on home.
export const stageShown = createStore(false);

export const panelPage = () => (stageShown.get() ? "." : "/");

// What is in the search box, which outlives the results. Null until it is
// typed in: the box then has the URL's query.
export const searchText = createStore<string | null>(null);

export type Filter = "all" | "unfinished" | "unwatched";

// Which episodes the list shows. Kept for the session.
export const episodeFilter = createStore<Filter>("all");

// How far down the list was left (browse/useListScroll).
export const listLeftAt = createStore(0);

/** Home as it opens: no search, and every episode from the top. */
export const resetHome = () => {
  searchText.set("");
  episodeFilter.set("all");
  listLeftAt.set(0);
  document.querySelector(".panel-browse")?.scrollTo({ top: 0, behavior: "instant" });
  globalThis.scrollTo({ top: 0, behavior: "instant" });
};

export const usePanel = (): Panel => {
  const { q, browse } = useSearch({ strict: false });
  // The resolved location, to match the search params, which are resolved too.
  const home = useRouterState({
    select: ({ location, resolvedLocation }) => (resolvedLocation ?? location).pathname === "/",
  });

  if (q !== undefined) {
    return "search";
  }

  return browse === true || home ? "browse" : "moments";
};

/**
 * The stage's shape. While results are being looked through they have most of
 * the width; once one is played the video does, with the results beside it.
 */
export const useStageShape = (): Panel | "results" => {
  const panel = usePanel();
  // The resolved location, so that this and the search params change together.
  const picked = useRouterState({
    select: ({ location, resolvedLocation }) => (resolvedLocation ?? location).state.resultPicked === true,
  });

  return panel === "search" && picked ? "results" : panel;
};

// Going back isn't instant. A second request before it has happened would go
// back twice and leave the page.
let goingBack = false;

const goBack = ({ history }: { history: RouterHistory }) => {
  if (goingBack) {
    return;
  }

  goingBack = true;

  const stop = history.subscribe(() => {
    goingBack = false;
    stop();
  });

  history.back();
};

// Clears how a panel was opened when it closes. The rest of the entry's state
// stays: it may hold a moment that was picked and is still loading.
const CLOSED = { searchOverlay: undefined, resultPicked: undefined, browseOverlay: undefined };

/**
 * Closes the results. When they were opened over a page in this session, that
 * is a step back in history; a shared results link, or an episode opened from
 * the results, has nothing to go back to, so it just drops the query.
 */
export const useCloseSearch = () => {
  const router = useRouter();

  return useCallback(() => {
    if (router.state.location.search.q === undefined) {
      return;
    }

    if (router.state.location.state.searchOverlay === true) {
      goBack(router);

      return;
    }

    void router.navigate({
      to: ".",
      search: (previous) => ({ ...previous, q: undefined }),
      state: (previous) => ({ ...previous, searchOverlay: undefined, resultPicked: undefined }),
      replace: true,
      resetScroll: false,
    });
  }, [router]);
};

const homeEpisodeOf = (data: unknown) =>
  typeof data === "object" && data !== null && "episodeId" in data && typeof data.episodeId === "string"
    ? data.episodeId
    : undefined;

/** Opens the episode list, or closes it if it is what's showing. */
export const useToggleBrowse = () => {
  const router = useRouter();
  const closeSearch = useCloseSearch();

  return useCallback(() => {
    const { search, state, pathname } = router.state.location;
    const searching = search.q !== undefined;
    const home = pathname === "/" && stageShown.get();

    // The list is already open under the search results: closing them reveals
    // it.
    if ((search.browse === true || home) && searching) {
      closeSearch();

      return;
    }

    // Home is its list: without it, that is the episode's own page.
    if (home) {
      const episodeId = router.state.matches.map(({ loaderData }) => homeEpisodeOf(loaderData)).find(Boolean);

      if (episodeId !== undefined) {
        void router.navigate({ to: "/watch/$episodeId", params: { episodeId }, search: {} });
      }

      return;
    }

    if (search.browse === true) {
      if (state.browseOverlay === true) {
        goBack(router);
      } else {
        void router.navigate({
          to: ".",
          search: (previous) => ({ ...previous, browse: undefined }),
          state: (previous) => ({ ...previous, ...CLOSED }),
          replace: true,
        });
      }

      return;
    }

    // Takes the place of the results, if they are open, so that closing the
    // list returns to the page rather than to them.
    void router.navigate({
      to: panelPage(),
      search: (previous) => ({ ...previous, q: undefined, browse: true }),
      replace: searching,
      state: (previous) => ({
        ...previous,
        ...CLOSED,
        browseOverlay: !searching || state.searchOverlay === true,
      }),
    });
  }, [router, closeSearch]);
};

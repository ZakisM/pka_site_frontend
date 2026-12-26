import { Search, X } from "lucide-react";
import { panelPage, searchText, useCloseSearch, usePanel } from "@/lib/panels";
import { useCallback, useEffect, useRef } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { forgetPlace } from "./resultsPlace";
import { useStore } from "@/lib/store";

const TYPING_SETTLE_MS = 150;

/**
 * The header's search box. The query lives in the URL (`?q=`) on whatever
 * page is open, and the results open beside the video, which plays on. Focusing
 * it (or pressing /) changes nothing until something is typed.
 *
 * The text stays in the box after a result is opened, like any search bar;
 * clicking the box (or /) brings those results back where they were left. Enter
 * does nothing by itself: it is for a result the arrow keys are on (useHitKeys).
 * Only clearing empties it.
 */
export const SearchField = () => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const searching = usePanel() === "search";
  const closeSearch = useCloseSearch();
  const query = useSearch({ strict: false, select: (search) => search.q ?? "" });
  const value = useStore(searchText) ?? query;

  // The last query this field wrote. A different query arriving from the URL
  // (Back or Forward between searches) is copied into the box; our own is
  // not, so a slow navigation never overwrites what is still being typed.
  const writtenRef = useRef(query);

  // Typing searches as it settles. Only a change to the text does: the box
  // keeping its text after a result is opened must not reopen the results.
  const settlingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // The page opened on these results: the box has their text from now on.
    if (query !== "" && searchText.get() === null) {
      searchText.set(query);
    }

    if (query !== writtenRef.current) {
      writtenRef.current = query;

      // Closed from elsewhere (Close, Back): a search still settling must not
      // reopen it, as with Esc.
      if (query === "") {
        clearTimeout(settlingRef.current ?? undefined);
      } else {
        searchText.set(query);
      }
    }
  }, [query]);

  const showResults = useCallback(
    (term: string) => {
      // The first query over a page gets its own history entry, so Back (or
      // Esc) returns to that page; refining the query replaces it.
      const opening = writtenRef.current === "";

      writtenRef.current = term;
      void navigate({
        to: panelPage(),
        search: (previous) => ({ ...previous, q: term }),
        replace: !opening,
        // The results are a layer over the page: leave the page where it is.
        resetScroll: false,
        state: (previous) => ({
          ...previous,
          searchOverlay: opening || previous.searchOverlay,
          resultPicked: undefined,
        }),
      });
    },
    [navigate],
  );

  const focusingClickRef = useRef(false);

  useEffect(() => () => clearTimeout(settlingRef.current ?? undefined), []);

  const settle = (term: string) => {
    if (term === writtenRef.current) {
      return;
    }

    if (term) {
      // A new search starts at the top, even if the same query was searched
      // before.
      forgetPlace(term);
      showResults(term);
    } else {
      writtenRef.current = "";
      closeSearch();
    }
  };

  // Closing keeps the text, to come back to; only × clears it. A search still
  // settling must not reopen what was just closed.
  const close = () => {
    clearTimeout(settlingRef.current ?? undefined);
    closeSearch();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { target } = event;
      const typing = target instanceof HTMLElement && target.matches("input, textarea, [contenteditable]");

      if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.click();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="search-field">
      <Search aria-hidden className="pointer-events-none absolute left-4 size-4.5 mobile:left-3.5" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder="Search every moment"
        aria-label="Search every episode and moment"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        data-search-input
        className="h-full min-w-0 flex-1 bg-transparent pr-2 pl-11 mobile:pr-1 text-[16.5px] tracking-[-0.012em] text-ellipsis outline-none placeholder:text-white/72 mobile:pl-10 mobile:text-[16px] mobile:placeholder:text-[clamp(14px,4vw,16px)]"
        onChange={(event) => {
          const text = event.target.value;

          searchText.set(text);
          clearTimeout(settlingRef.current ?? undefined);
          settlingRef.current = setTimeout(() => settle(text.trim()), TYPING_SETTLE_MS);
        }}
        // Focusing selects the kept query so that typing replaces it. The
        // mouseup of the click that focused the box would undo that selection,
        // so that one mouseup is cancelled.
        onFocus={(event) => event.currentTarget.select()}
        // Clicking back into a kept query brings its results back as they
        // were. On click, not focus: returning to the browser window re-fires
        // focus on the box and would cover the video with old results.
        onClick={() => {
          if (!query && value.trim()) {
            clearTimeout(settlingRef.current ?? undefined);
            showResults(value.trim());
          }
        }}
        onMouseDown={(event) => {
          focusingClickRef.current = document.activeElement !== event.currentTarget;
        }}
        onMouseUp={(event) => {
          if (focusingClickRef.current) {
            focusingClickRef.current = false;
            event.preventDefault();
          }
        }}
        onKeyDown={(event) => {
          // Esc closes the results like their Close button does, keeping
          // the query in the box to come back to; the × is what clears it.
          if (event.key === "Escape") {
            event.preventDefault();
            close();
            event.currentTarget.blur();
          }
        }}
      />
      {searching && (
        <button
          type="button"
          aria-label="Close"
          title="Close search (Esc)"
          className="press mr-1.5 h-8.5 shrink-0 cursor-pointer rounded-[9px] bg-white/14 px-3 hover:bg-white/23 mobile:mr-0.5 mobile:grid mobile:size-10 mobile:place-items-center mobile:bg-transparent mobile:px-0"
          onClick={() => {
            close();
            // Or on a phone the empty box would stay open.
            inputRef.current?.blur();
          }}
        >
          <span className="mobile:hidden">Close</span>
          <X aria-hidden className="size-4.5 desktop:hidden" />
        </button>
      )}
      {!searching && value && (
        <button
          type="button"
          aria-label="Clear search"
          className="grid h-full w-11 shrink-0 cursor-pointer place-items-center text-secondary hover:text-ink mobile:mr-0.5 mobile:w-10 mobile:text-ink"
          onClick={() => {
            clearTimeout(settlingRef.current ?? undefined);
            searchText.set("");
            inputRef.current?.focus();
          }}
        >
          <X className="size-4 mobile:size-4.5" />
        </button>
      )}
      {!searching && !value && (
        <button
          type="button"
          aria-label="Close search"
          className="search-cancel mr-0.5 size-10 shrink-0 cursor-pointer place-items-center"
          onClick={(event) => {
            inputRef.current?.blur();
            event.currentTarget.blur();
          }}
        >
          <X aria-hidden className="size-4.5" />
        </button>
      )}
      {!searching && !value && (
        <kbd
          aria-hidden
          className="pointer-events-none mr-2.5 grid size-6.5 shrink-0 place-items-center rounded-[7px] bg-white/12 font-sans text-[13px] font-medium text-secondary mobile:hidden pointer-coarse:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
};

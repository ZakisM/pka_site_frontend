import { Search, X } from "lucide-react";
import { searchIntro, useCloseSearch, usePanel } from "@/lib/panels";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { resultsScroll } from "./searchState";
import { useDebounced } from "@/lib/hooks";
import { useStacked } from "@/lib/layout";

const TYPING_SETTLE_MS = 150;

/**
 * The header's search box. The query lives in the URL (`?q=`) on whatever
 * page is open, and the results open beside the video, which plays on. Clicking
 * into it empty (or pressing /) says what can be found.
 *
 * The text stays in the box after a result is opened, like any search bar;
 * clicking the box (or Enter) brings those results back where they were left.
 * Only clearing empties it.
 */
export const SearchField = () => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const searching = usePanel() === "search";
  const stacked = useStacked();
  const closeSearch = useCloseSearch();
  const query = useSearch({ strict: false, select: (search) => search.q ?? "" });
  const [value, setValue] = useState(query);
  const settled = useDebounced(value.trim(), TYPING_SETTLE_MS);

  // The last query this field wrote. A different query arriving from the URL
  // (Back or Forward between searches) is copied into the box; our own is
  // not, so a slow navigation never overwrites what is still being typed.
  const writtenRef = useRef(query);

  // Typing searches as it settles. Only a change to the text does: the box
  // keeping its text after a result is opened must not reopen the results.
  const typedRef = useRef(false);

  useEffect(() => {
    if (query !== writtenRef.current) {
      writtenRef.current = query;

      // Closed from elsewhere (Close, Back): a search still settling must not
      // reopen it, as with Esc.
      if (query === "") {
        typedRef.current = false;
      } else {
        // Not derived during render: telling our own query from another needs
        // the ref, which render must not read.
        // eslint-disable-next-line react/set-state-in-effect
        setValue(query);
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
        to: ".",
        search: (previous) => ({ ...previous, q: term }),
        replace: !opening,
        // The results are a layer over the page: leave the page where it is.
        resetScroll: false,
        state: (previous) => ({ ...previous, searchOverlay: opening || previous.searchOverlay }),
      });
    },
    [navigate],
  );

  const focusingClickRef = useRef(false);

  useEffect(() => {
    if (!typedRef.current || settled === writtenRef.current) {
      return;
    }

    typedRef.current = false;

    if (settled) {
      // A new search starts at the top, even for a query searched before.
      resultsScroll.delete(settled);
      showResults(settled);
    } else {
      writtenRef.current = "";
      closeSearch();
      // Still in the box, which is empty again.
      searchIntro.set(true);
    }
  }, [settled, showResults, closeSearch]);

  // Closing keeps the text, to come back to; only × clears it. A search still
  // settling must not reopen what was just closed.
  const close = () => {
    typedRef.current = false;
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

  // Phones have room for the short one, and less once Close is beside it.
  const short = searching ? "Search" : "Episodes and moments";
  const placeholder = stacked ? short : "Search episodes and moments";

  return (
    <div className="search-field">
      <Search aria-hidden className="pointer-events-none absolute left-4 size-4.5 mobile:left-2.5" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label="Search every episode and moment"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        data-search-input
        className="h-full min-w-0 flex-1 bg-transparent pr-2 pl-11 mobile:pr-1 text-[16.5px] tracking-[-0.012em] text-ellipsis outline-none placeholder:text-white/72 mobile:pl-8.5 mobile:text-[16px] mobile:placeholder:text-[clamp(13px,3.7vw,15px)] mobile:placeholder:tracking-[-0.03em]"
        onChange={(event) => {
          typedRef.current = true;
          setValue(event.target.value);
        }}
        // Focusing selects the kept query so typing replaces it. The mouseup
        // of the click that focused the box would collapse that selection to
        // A caret, so that one mouseup is cancelled.
        onFocus={(event) => event.currentTarget.select()}
        // Clicking back into a kept query brings its results back as they
        // were. On click, not focus: returning to the browser window re-fires
        // focus on the box and would cover the video with old results.
        onClick={() => {
          if (query) {
            return;
          }

          if (value.trim()) {
            showResults(value.trim());
          } else {
            searchIntro.set(true);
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
          if (event.key === "Enter" && value.trim() && !query) {
            // Handled: the results this opens must not also read this Enter
            // as "play the first hit".
            event.preventDefault();
            showResults(value.trim());

            return;
          }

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
          onClick={close}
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
            typedRef.current = false;
            setValue("");
            inputRef.current?.focus();
          }}
        >
          <X className="size-4 mobile:size-4.5" />
        </button>
      )}
      {!searching && !value && (
        <kbd
          aria-hidden
          className="pointer-events-none mr-2.5 grid size-6.5 shrink-0 place-items-center rounded-[7px] bg-white/12 font-sans text-[13px] font-medium text-secondary mobile:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
};

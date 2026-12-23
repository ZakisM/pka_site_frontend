import { useCallback, useLayoutEffect, useRef } from "react";
import { smoothScroll } from "@/lib/motion";
import { useRouter } from "@tanstack/react-router";

// The list holds still under a mouse, so a row doesn't move as it's pointed
// at. Only where there is a mouse: a phone keeps whatever was last tapped
// :hover, which stopped the list following playback after a single tap.
const pointedAt = (list: HTMLElement) => globalThis.matchMedia("(hover: hover)").matches && list.matches(":hover");

/**
 * Keeps the playing moment a third of the way down the list, gliding one row
 * at a time during playback and snapping for anything further.
 */
const scrollToRow = (list: HTMLElement, index: number, behavior: ScrollBehavior) => {
  // Before the first moment (-1) nothing is playing: the list rests at its top.
  const row = index < 0 ? null : list.querySelector<HTMLElement>(`[data-index="${index}"]`);
  const top = row ? row.offsetTop - list.clientHeight / 3 : 0;

  if ((row || index < 0) && !pointedAt(list) && list.scrollHeight > list.clientHeight + 1) {
    list.scrollTo({ top, behavior });
  }

  return row !== null;
};

/**
 * Keeps the router's scroll restoration off the list. The router restores
 * the scroll of every element that has scrolled, and carries one over to the
 * next page when that page has an element in the same place — which the next
 * episode's list is. Its restore lands after this hook has placed the playing
 * moment, and put the list back at the last episode's offset. It runs before
 * any listener added here, so this puts the list back where it was left.
 */
const useOwnScroll = (listRef: React.RefObject<HTMLDivElement | null>) => {
  const router = useRouter();
  const ownTopRef = useRef(0);

  useLayoutEffect(() => {
    const list = listRef.current;

    if (!list) {
      return;
    }

    ownTopRef.current = list.scrollTop;

    const record = () => {
      ownTopRef.current = list.scrollTop;
    };
    const unsubscribe = router.subscribe("onRendered", () => {
      if (list.scrollTop !== ownTopRef.current) {
        list.scrollTop = ownTopRef.current;
      }
    });

    list.addEventListener("scroll", record, { passive: true });

    return () => {
      unsubscribe();
      list.removeEventListener("scroll", record);
    };
  }, [listRef, router]);

  // Scroll events arrive a frame late; a scroll made here is recorded now, so
  // A restore in between can't win. Stable, so effects using it run only when
  // their own inputs change.
  return useCallback((list: HTMLElement) => {
    ownTopRef.current = list.scrollTop;
  }, []);
};

/** Scrolls the list to keep the playing moment in view. */
export const useFollowActive = (
  listRef: React.RefObject<HTMLDivElement | null>,
  activeIndex: number,
  filter: string,
) => {
  const previousRef = useRef<number | null>(null);
  const activeRef = useRef(activeIndex);
  const recordOwn = useOwnScroll(listRef);

  useLayoutEffect(() => {
    const list = listRef.current;
    const previous = previousRef.current;

    activeRef.current = activeIndex;

    previousRef.current = activeIndex;

    if (list && previous !== activeIndex) {
      const adjacent = previous !== null && Math.abs(activeIndex - previous) === 1;

      scrollToRow(list, activeIndex, adjacent ? smoothScroll() : "instant");
      recordOwn(list);
    }
  }, [listRef, activeIndex, recordOwn]);

  // Changing the filter changes which rows exist: bring the playing moment
  // back into view (clearing the filter should not strand the list wherever
  // the filtered rows left it), or start from the top if it was filtered out.
  const filterRef = useRef(filter);

  useLayoutEffect(() => {
    const list = listRef.current;

    if (!list || filterRef.current === filter) {
      return;
    }

    filterRef.current = filter;

    if (!scrollToRow(list, activeRef.current, "instant")) {
      list.scrollTop = 0;
    }

    recordOwn(list);
  }, [listRef, filter, recordOwn]);

  // A new layout (the panel changing shape, the list moving between beside and
  // below the video, or a rotation) changes its width: put the playing moment
  // back in its place.
  // Not for a change of height alone: phones resize the list as their
  // toolbars slide away while the page scrolls, and following then scrolled
  // the list by itself while the reader was scrolling past it.
  useLayoutEffect(() => {
    const list = listRef.current;

    if (!list) {
      return;
    }

    let width = list.clientWidth;
    const observer = new ResizeObserver(() => {
      if (list.clientWidth === width) {
        return;
      }

      width = list.clientWidth;
      scrollToRow(list, activeRef.current, "instant");
      recordOwn(list);
    });

    observer.observe(list);

    return () => observer.disconnect();
  }, [listRef, recordOwn]);
};

/**
 * The white highlight behind the playing moment, sliding from row to row.
 * Placed from the row itself, and again whenever the rows rewrap.
 */
export const useHighlight = (
  listRef: React.RefObject<HTMLDivElement | null>,
  { activeIndex, layoutKey }: { activeIndex: number; layoutKey: string },
) => {
  const pillRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const pill = pillRef.current;

    if (!list || !pill) {
      return;
    }

    const row = list.querySelector<HTMLElement>("[data-active]");

    pill.hidden = row === null;

    if (!row) {
      return;
    }

    const place = () => {
      if (row.offsetHeight > 0) {
        pill.style.transform = `translateY(${row.offsetTop}px)`;
        pill.style.height = `${row.offsetHeight}px`;
      }
    };
    const observer = new ResizeObserver(place);

    place();

    // Any row above it rewrapping moves it.
    for (const item of list.children) {
      if (item !== pill) {
        observer.observe(item);
      }
    }

    return () => observer.disconnect();
    // Both are triggers: another moment playing, or other rows listed.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [listRef, activeIndex, layoutKey]);

  return pillRef;
};

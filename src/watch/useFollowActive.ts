import { glideDuration, glideScroll } from "./glideScroll";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useRouter } from "@tanstack/react-router";

// The list holds still under a mouse, so a row doesn't move as it is pointed
// at, and while its scrollbar is dragged. Only where there is a mouse: phones
// leave the last thing tapped in `:hover`, which stopped the list following
// after a single tap.
const held = (list: HTMLElement) =>
  list.dataset.grabbed !== undefined || (globalThis.matchMedia("(hover: hover)").matches && list.matches(":hover"));

const listsSince = new WeakMap<HTMLElement, number>();
const NEW_MS = 150;

/**
 * Whether the list has only just appeared, in which case it should be placed
 * without animating. Counted from the first call, so call it as soon as the
 * list exists.
 */
const isNew = (list: HTMLElement) => {
  const now = performance.now();
  const since = listsSince.get(list) ?? now;

  listsSince.set(list, since);

  return now - since < NEW_MS;
};

/**
 * The scroll position that puts a row a third of the way down the list. Null to
 * leave the list where it is.
 */
const restingPlace = (list: HTMLElement, index: number) => {
  // Before the first moment (-1) nothing is playing: the list rests at its top.
  const row = index < 0 ? null : list.querySelector<HTMLElement>(`[data-index="${index}"]`);

  if ((!row && index >= 0) || held(list) || list.scrollHeight <= list.clientHeight + 1) {
    return null;
  }

  return row ? row.offsetTop - list.clientHeight / 3 : 0;
};

/**
 * Undoes the router's scroll restoration on this list. The router restores
 * every element that has scrolled, and matches elements by their position in
 * the page, so it gives the next episode's list the last episode's offset,
 * after this hook has already placed the playing moment. The router's listener
 * runs before any added here, so this one can put the list back.
 */
export const useOwnScroll = (listRef: React.RefObject<HTMLElement | null>) => {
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

  // Scroll events arrive a frame late, so record a scroll made here at once, or
  // a restore in between would win. Stable, so that effects using it only run
  // when their own inputs change.
  return useCallback((list: HTMLElement) => {
    ownTopRef.current = list.scrollTop;
  }, []);
};

/**
 * Keeps the playing moment in view: gliding there as playback moves on, the
 * video is scrubbed or another moment is picked, and already there to begin with.
 */
export const useFollowActive = (listRef: React.RefObject<HTMLDivElement | null>, activeIndex: number) => {
  const previousRef = useRef<number | null>(null);
  const activeRef = useRef(activeIndex);
  const stopRef = useRef<(() => void) | null>(null);
  const recordOwn = useOwnScroll(listRef);

  const place = useCallback(
    (list: HTMLElement, index: number) => {
      const top = restingPlace(list, index);

      stopRef.current?.();

      if (top !== null) {
        list.scrollTop = top;
        recordOwn(list);
      }
    },
    [recordOwn],
  );

  useLayoutEffect(() => {
    const list = listRef.current;
    const previous = previousRef.current;

    activeRef.current = activeIndex;
    previousRef.current = activeIndex;

    if (!list) {
      return;
    }

    const appearing = isNew(list);

    if (previous === activeIndex) {
      return;
    }

    // An episode opened at a moment only learns the moment after it has
    // mounted, so this is still its first placement.
    if (previous === null || appearing) {
      place(list, activeIndex);

      return;
    }

    const top = restingPlace(list, activeIndex);

    stopRef.current?.();

    if (top === null) {
      delete list.dataset.gliding;

      return;
    }

    // To the next row, the highlight goes first and the list follows. Further
    // than that they move together (.playing-pill in styles/moments.css).
    if (Math.abs(activeIndex - previous) === 1) {
      delete list.dataset.gliding;
    } else {
      list.dataset.gliding = "";
      list.style.setProperty("--glide", `${glideDuration(top - list.scrollTop)}ms`);
    }

    stopRef.current = glideScroll(list, top) ?? null;
  }, [listRef, activeIndex, place]);

  useLayoutEffect(() => () => stopRef.current?.(), []);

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
      place(list, activeRef.current);
    });

    observer.observe(list);

    return () => observer.disconnect();
  }, [listRef, place]);
};

/**
 * The white highlight on the playing moment (PlayingPill), sliding from row to row.
 * Placed from the row itself, and again whenever the rows rewrap.
 */
export const useHighlight = (
  listRef: React.RefObject<HTMLDivElement | null>,
  { activeIndex, layoutKey }: { activeIndex: number; layoutKey: string },
) => {
  const pillRef = useRef<HTMLDivElement | null>(null);
  const placedRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const pill = pillRef.current;

    if (!list || !pill) {
      return;
    }

    const appearing = isNew(list);
    const row = list.querySelector<HTMLElement>("[data-active]");

    pill.hidden = row === null;

    if (!row) {
      return;
    }

    // Only animates to another moment. When the rows themselves move, as when
    // the panel changes shape, it stays on its row.
    const place = (glides: boolean) => {
      const rows = pill.firstElementChild;
      const own = rows?.querySelector<HTMLElement>("[data-current]");

      if (row.offsetHeight === 0 || !own || !(rows instanceof HTMLElement)) {
        return;
      }

      const at = `translateY(${row.offsetTop}px)`;
      const height = `${row.offsetHeight}px`;

      if (pill.style.transform === at && pill.style.height === height) {
        return;
      }

      pill.toggleAttribute("data-still", !glides);
      pill.style.transform = at;
      pill.style.height = height;
      // Moves the copy of the rows by the opposite amount, so that it stays
      // exactly over the real ones.
      rows.style.transform = `translateY(${-own.offsetTop}px)`;
    };
    const observer = new ResizeObserver(() => place(false));

    place(placedRef.current !== null && placedRef.current !== activeIndex && !appearing);
    placedRef.current = activeIndex;

    // Any row above it can wrap differently and move it, so watch them all.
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

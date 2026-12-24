import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isStacked } from "@/lib/layout";
import { measureWall } from "@/lib/wall";

// Render this far beyond the view, above and below. The browser scrolls without
// waiting for JavaScript, and shows a gap if it gets past the rendered cards.
const AHEAD_PX = 1600;
// A list that has just opened renders little more than the view, then grows by
// STEP_PX a frame, so that opening it never drops frames.
const FIRST_PX = 100;
const STEP_PX = 250;
// Moving further than this in one frame is a jump, not a scroll.
const JUMP_PX = 3000;
// The height of the bar of years that covers the top of the list.
const BAR_PX = 100;
// Render further ahead in the direction of a scroll, by this many times the
// distance of the last frame.
const AHEAD_PER_PX = 5;
const FURTHEST_PX = 4000;

interface Span {
  // The first card, the one after the last, and the number of rows skipped
  // above them.
  start: number;
  end: number;
  skipped: number;
}

const NONE: Span = { start: 0, end: 0, skipped: 0 };

const spanOf = (
  wall: HTMLElement,
  panel: HTMLElement,
  { count, movedBy, ahead }: { count: number; movedBy: number; ahead: number },
): Span | null => {
  const { top, columns, rows, step } = measureWall(wall, count);

  // Not laid out (hidden): keep the cards there are.
  if (step <= 0 || panel.offsetWidth === 0) {
    return null;
  }

  const seen = isStacked() ? { top: 0, bottom: globalThis.innerHeight } : panel.getBoundingClientRect();
  // The wall moving down means the list was scrolled up.
  const above = ahead + Math.min(FURTHEST_PX, Math.max(0, movedBy * AHEAD_PER_PX));
  const below = ahead + Math.min(FURTHEST_PX, Math.max(0, -movedBy * AHEAD_PER_PX));
  const first = Math.max(0, Math.floor((seen.top - above - top) / step));
  const last = Math.min(rows, Math.ceil((seen.bottom + below - top) / step));

  return last <= first ? NONE : { start: first * columns, end: Math.min(count, last * columns), skipped: first };
};

// When focus has fallen back to the panel, Tab continues from the first card in
// sight rather than from the top.
const tabIntoView = (event: KeyboardEvent) => {
  const panel = event.currentTarget;

  if (event.key !== "Tab" || event.shiftKey || !(panel instanceof HTMLElement) || event.target !== panel) {
    return;
  }

  panel.removeEventListener("keydown", tabIntoView);

  const top = (isStacked() ? 0 : panel.getBoundingClientRect().top) + BAR_PX;
  const card = [...panel.querySelectorAll<HTMLElement>("[data-wall] > a")].find(
    (each) => each.getBoundingClientRect().top >= top,
  );

  if (card) {
    event.preventDefault();
    card.focus();
  }
};

const waiting = new Set<() => (() => void) | null>();
// Walls that still have more to render in the next frame.
const growing = new Set<() => (() => void) | null>();
let frame = 0;

/**
 * Updates every year in one go: all are measured before any is changed, so the
 * page is laid out once. The new cards are in the page before the scrolled
 * frame is painted, because scroll events fire before that frame's animation
 * callbacks.
 */
const flush = () => {
  frame = 0;

  const changes = [...waiting].map((measure) => measure()).filter((change) => change !== null);

  waiting.clear();

  if (growing.size > 0) {
    for (const measure of growing) {
      waiting.add(measure);
    }

    growing.clear();
    frame = requestAnimationFrame(flush);
  }

  if (changes.length === 0) {
    return;
  }

  const focused = document.activeElement;
  const panel = focused?.closest<HTMLElement>(".panel-browse");

  flushSync(() => {
    for (const change of changes) {
      change();
    }
  });

  // The focused card was removed: focus the panel, so the keys go on scrolling
  // it.
  if (panel && focused?.isConnected === false) {
    panel.focus({ preventScroll: true });
    panel.addEventListener("keydown", tabIntoView);
  }
};

/**
 * Picks which of a year's cards to render: those near the screen. Hundreds of
 * cards cost time whenever the panel opens, closes or is filtered, even out of
 * sight.
 */
export const useWindow = (count: number) => {
  const wallRef = useRef<HTMLDivElement | null>(null);
  const [span, setSpan] = useState(NONE);

  useLayoutEffect(() => {
    const wall = wallRef.current;
    // Found from the wall, because the panel's own ref isn't set yet when both
    // mount together.
    const panel = wall?.closest<HTMLElement>(".panel-browse");

    if (!wall || !panel) {
      return;
    }

    let now: Span | null = null;
    let lastTop: number | null = null;
    let ahead = FIRST_PX;
    const measure = () => {
      const { top } = wall.getBoundingClientRect();
      const movedBy = top - (lastTop ?? top);

      lastTop = top;

      if (Math.abs(movedBy) > JUMP_PX) {
        ahead = FIRST_PX;
      }

      const next = spanOf(wall, panel, { count, movedBy: ahead === FIRST_PX ? 0 : movedBy, ahead });

      if (next && ahead < AHEAD_PX) {
        ahead = Math.min(AHEAD_PX, ahead + STEP_PX);
        growing.add(measure);
      }

      if (!next || (now?.start === next.start && now.end === next.end && now.skipped === next.skipped)) {
        return null;
      }

      now = next;

      return () => setSpan(next);
    };
    const update = () => {
      waiting.add(measure);

      if (frame === 0) {
        frame = requestAnimationFrame(flush);
      }
    };
    const observer = new ResizeObserver(update);

    measure()?.();
    observer.observe(wall);
    observer.observe(panel);
    // The panel, or the page when stacked.
    panel.addEventListener("scroll", update, { passive: true });
    globalThis.addEventListener("scroll", update, { passive: true });

    return () => {
      waiting.delete(measure);
      growing.delete(measure);
      observer.disconnect();
      panel.removeEventListener("scroll", update);
      globalThis.removeEventListener("scroll", update);
    };
  }, [count]);

  return { wallRef, span };
};

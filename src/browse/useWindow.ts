import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isStacked } from "@/lib/layout";
import { measureWall } from "@/lib/wall";

// Ready this far beyond what shows, above and below: the browser scrolls
// without waiting for the page, and shows a gap where it gets ahead of it.
const AHEAD_PX = 1600;
// A list just shown has what is seen first, and as much more in each frame after.
const FIRST_PX = 100;
const STEP_PX = 250;
// Moved further than this in a frame, it is somewhere else, not scrolled to.
const JUMP_PX = 3000;
// The years, over the top of the list.
const BAR_PX = 100;
// Further the way it is being scrolled, by how much it moved in the last frame.
const AHEAD_PER_PX = 5;
const FURTHEST_PX = 4000;

interface Span {
  // Cards from one to before the other, and the rows left out above them.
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

  // Not laid out: leave what there is.
  if (step <= 0 || panel.offsetWidth === 0) {
    return null;
  }

  const seen = isStacked() ? { top: 0, bottom: globalThis.innerHeight } : panel.getBoundingClientRect();
  // A wall moving down is a list scrolled up.
  const above = ahead + Math.min(FURTHEST_PX, Math.max(0, movedBy * AHEAD_PER_PX));
  const below = ahead + Math.min(FURTHEST_PX, Math.max(0, -movedBy * AHEAD_PER_PX));
  const first = Math.max(0, Math.floor((seen.top - above - top) / step));
  const last = Math.min(rows, Math.ceil((seen.bottom + below - top) / step));

  return last <= first ? NONE : { start: first * columns, end: Math.min(count, last * columns), skipped: first };
};

// Focus left on the panel: Tab goes on from what is in sight, not from its top.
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
// Those with more to have in the next frame.
const growing = new Set<() => (() => void) | null>();
let frame = 0;

/**
 * Every year's cards are worked out together, all measured before any changes,
 * and are in the page before the frame that scrolled is drawn: a scroll is
 * heard of before that frame's animation callbacks.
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

  // The keys go on scrolling the list once the card they started from has gone.
  if (panel && focused?.isConnected === false) {
    panel.focus({ preventScroll: true });
    panel.addEventListener("keydown", tabIntoView);
  }
};

/**
 * Which of a year's cards there are: those near the screen. Hundreds of them
 * cost time whenever the panel opens, closes or is filtered, seen or not.
 */
export const useWindow = (count: number) => {
  const wallRef = useRef<HTMLDivElement | null>(null);
  const [span, setSpan] = useState(NONE);

  useLayoutEffect(() => {
    const wall = wallRef.current;
    // Not by a ref of the panel's own, which has yet to be set when it is new too.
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

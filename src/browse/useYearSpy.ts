import { isStacked, scrollerOf } from "@/lib/layout";
import { useCallback, useEffect, useRef, useState } from "react";

// A year counts as reached this far below the bar.
const REACH = 48;

interface YearSpyOptions {
  panelRef: React.RefObject<HTMLDivElement | null>;
  barRef: React.RefObject<HTMLDivElement | null>;
  shown: boolean;
  // Changes whenever the years listed do.
  listKey: string;
}

const headingsIn = (panel: HTMLElement) => [
  ...panel.querySelectorAll<HTMLElement>("section:not([hidden]) > [data-year]"),
];

// Stacked, only the years, first in the bar, stay in view.
const bottomOf = (bar: HTMLElement | null) =>
  (isStacked() ? bar?.firstElementChild : bar)?.getBoundingClientRect().bottom ?? 0;

/** Which year is on screen under the bar, and a way to jump to another. */
export const useYearSpy = ({ panelRef, barRef, shown, listKey }: YearSpyOptions) => {
  const [year, setYear] = useState<number | null>(null);
  // The last year is too short to reach the bar, so a jump to it says so itself.
  const jumpedRef = useRef(false);

  useEffect(() => {
    const panel = panelRef.current;

    if (!panel || !shown) {
      return;
    }

    const update = () => {
      if (jumpedRef.current) {
        jumpedRef.current = false;

        return;
      }

      const edge = bottomOf(barRef.current) + REACH;
      const headings = headingsIn(panel);
      const reached = headings.findLast((heading) => heading.getBoundingClientRect().top <= edge) ?? headings[0];

      setYear(reached ? Number(reached.dataset.year) : null);
    };

    // Wider or narrower, other years are in sight, and the list may not have
    // had to scroll to keep its place.
    const sizes = new ResizeObserver(update);

    sizes.observe(panel);
    update();
    // Either can be what scrolls, and turning a tablet changes which.
    panel.addEventListener("scroll", update, { passive: true });
    globalThis.addEventListener("scroll", update, { passive: true });

    return () => {
      sizes.disconnect();
      panel.removeEventListener("scroll", update);
      globalThis.removeEventListener("scroll", update);
    };
    // `listKey` is a trigger: a new list starts from its own first year.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [panelRef, barRef, shown, listKey]);

  const jump = useCallback(
    (to: number) => {
      const panel = panelRef.current;
      const bar = barRef.current;
      const heading = panel && headingsIn(panel).find((candidate) => Number(candidate.dataset.year) === to);

      if (!panel || !bar || !heading) {
        return;
      }

      const scroller = scrollerOf(panel);
      const before = scroller.scrollTop;

      // Twice: stacked, the first may be what sticks the bar under the video.
      for (let pass = 0; pass < 2; pass += 1) {
        scroller.scrollTop += heading.getBoundingClientRect().top - bottomOf(bar);
      }

      jumpedRef.current = scroller.scrollTop !== before;
      setYear(to);
    },
    [panelRef, barRef],
  );

  return { year, jump };
};

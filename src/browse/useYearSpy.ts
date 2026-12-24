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

// When stacked, only the first row of the bar (the years) stays on screen.
const bottomOf = (bar: HTMLElement | null) =>
  (isStacked() ? bar?.firstElementChild : bar)?.getBoundingClientRect().bottom ?? 0;

/** Which year is on screen under the bar, and a way to jump to another. */
export const useYearSpy = ({ panelRef, barRef, shown, listKey }: YearSpyOptions) => {
  const [year, setYear] = useState<number | null>(null);
  // The last year may be too short to scroll up to the bar, so a jump to it
  // sets the year directly.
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

    // At another width, other years may be in sight without any scroll event.
    const sizes = new ResizeObserver(update);

    sizes.observe(panel);
    update();
    // Listen to both: which one scrolls depends on the layout, and turning a
    // tablet changes it.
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

      // Two passes: when stacked, the first can make the bar stick under the
      // video, which moves the target.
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

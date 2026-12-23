import { useEffect, useRef, useState } from "react";
import { isStacked } from "./layout";

// Trails a fast-changing value so effects downstream fire once it settles.
export const useDebounced = <T>(value: T, delayMs: number) => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timerId = setTimeout(() => setDebounced(value), delayMs);

    return () => clearTimeout(timerId);
  }, [value, delayMs]);

  return debounced;
};

/**
 * A ref for an element at the end of a list; `onReach` runs whenever it comes
 * within a screen or so of view. `generation` should change each time the
 * list grows: re-observing makes the observer report again if the end is
 * still in range, so a tall screen keeps filling itself.
 */
interface SentinelOptions {
  onReach: () => void;
  enabled: boolean;
  generation: number;
  // The panel the list scrolls in, unless stacked, when the page does; the
  // look-ahead margin only applies to the observer's root.
  scrollRoot?: React.RefObject<HTMLElement | null>;
}

export const useSentinel = ({ onReach, enabled, generation, scrollRoot }: SentinelOptions) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (!sentinel || !enabled) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting === true) {
          onReach();
        }
      },
      { root: isStacked() ? null : (scrollRoot?.current ?? null), rootMargin: "1200px 0px" },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
    // `generation` is a trigger: re-observing makes the observer report again.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [onReach, enabled, generation, scrollRoot]);

  return sentinelRef;
};

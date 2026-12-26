import { useLayoutEffect, useRef } from "react";

/**
 * Gives every card's words the height that a full title and its facts take.
 * The rows all need the same height (browse/useWindow), but a fixed one cut the
 * words off where the phone is set to larger text, which no unit in CSS follows.
 * Returns a ref for a hidden sample (WordsSample).
 */
export const useWordsHeight = (panelRef: React.RefObject<HTMLElement | null>) => {
  const sampleRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const sample = sampleRef.current;

    if (!sample) {
      return;
    }

    const measure = () => {
      const { height } = sample.getBoundingClientRect();

      if (height > 0) {
        panelRef.current?.style.setProperty("--words", `${Math.ceil(height)}px`);
      }
    };
    const observer = new ResizeObserver(measure);

    measure();
    observer.observe(sample);

    return () => observer.disconnect();
  }, [panelRef]);

  return sampleRef;
};

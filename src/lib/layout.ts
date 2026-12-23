import { useSyncExternalStore } from "react";

// The same test as the `mobile:` variant in styles.css: the page scrolls under
// the video there, where on desktops each panel scrolls by itself.
const STACKED = "(max-width: 767.98px), (max-height: 599.98px), (max-aspect-ratio: 1 / 1)";

export const isStacked = () => globalThis.matchMedia(STACKED).matches;

const subscribe = (listener: () => void) => {
  const query = globalThis.matchMedia(STACKED);

  query.addEventListener("change", listener);

  return () => query.removeEventListener("change", listener);
};

export const useStacked = () => useSyncExternalStore(subscribe, isStacked);

/** What scrolls the panel beside the video: itself, or the page when stacked. */
export const scrollerOf = (panel: HTMLElement) =>
  isStacked() ? (document.scrollingElement ?? document.documentElement) : panel;

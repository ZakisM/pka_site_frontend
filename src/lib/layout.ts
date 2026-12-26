import { smoothScroll } from "./motion";
import { useSyncExternalStore } from "react";

// The same media query as the `desktop:` variant in styles.css. When it doesn't
// match, the layout is stacked: the panel is under the video.
const BESIDE =
  "(min-width: 680px) and (min-height: 560px) and (min-aspect-ratio: 5 / 6), (min-width: 640px) and (min-height: 300px) and (max-height: 559.98px) and (min-aspect-ratio: 4 / 3)";

// And as in `loose:`.
const VERY_SHORT = "(max-height: 479.98px) and (min-aspect-ratio: 4 / 3)";

export const isStacked = () => !globalThis.matchMedia(BESIDE).matches;

/**
 * Whether the page scrolls, taking the video with it, rather than the panel:
 * only on a very short screen.
 */
export const pageScrolls = () => isStacked() && globalThis.matchMedia(VERY_SHORT).matches;

/** The element that scrolls a panel: the panel itself, or the page. */
export const scrollerOf = (panel: HTMLElement) =>
  pageScrolls() ? (document.scrollingElement ?? document.documentElement) : panel;

/**
 * Scrolls back up to the video when something starts playing. Only needed on a
 * very short screen, where the video scrolls away with the page.
 */
export const showVideo = () => {
  const video = document.querySelector(".stage-video");

  if (video && isStacked() && video.getBoundingClientRect().top < 0) {
    globalThis.scrollTo({ top: 0, behavior: smoothScroll() });
  }
};

/** Calls back when the layout changes between beside and stacked, or what scrolls does. */
export const onLayoutFlip = (flipped: () => void) => {
  const queries = [BESIDE, VERY_SHORT].map((query) => globalThis.matchMedia(query));

  for (const query of queries) {
    query.addEventListener("change", flipped);
  }

  return () => {
    for (const query of queries) {
      query.removeEventListener("change", flipped);
    }
  };
};

/** `isStacked`, for what is rendered in a different place in each layout. */
export const useStacked = () => useSyncExternalStore(onLayoutFlip, isStacked);

/** Drops the width a closing panel's contents were held at (stage/panelSwap). */
export const unpin = (layer: HTMLElement) => {
  for (const property of ["width", "left", "top"]) {
    layer.style.removeProperty(property);
  }
};

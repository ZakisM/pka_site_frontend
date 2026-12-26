import { smoothScroll } from "./motion";
import { useSyncExternalStore } from "react";

// The same media query as the `desktop:` variant in styles.css. When it doesn't
// match, the layout is stacked: the panel is under the video, and the page
// scrolls instead of the panel.
const BESIDE =
  "(min-width: 680px) and (min-height: 560px) and (min-aspect-ratio: 5 / 6), (min-width: 640px) and (min-height: 300px) and (max-height: 559.98px) and (min-aspect-ratio: 4 / 3)";

export const isStacked = () => !globalThis.matchMedia(BESIDE).matches;

/** The element that scrolls the panel: the panel itself, or the page when stacked. */
export const scrollerOf = (panel: HTMLElement) =>
  isStacked() ? (document.scrollingElement ?? document.documentElement) : panel;

/**
 * The element that scrolls an episode's moments when stacked: their own card, or
 * the page where they share it with results, or on a very short screen.
 */
export const momentsScrollerOf = (card: HTMLElement) =>
  getComputedStyle(card).overflowY === "auto" ? card : (document.scrollingElement ?? document.documentElement);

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

/** Calls back when the layout changes between beside and stacked. */
export const onLayoutFlip = (flipped: () => void) => {
  const query = globalThis.matchMedia(BESIDE);

  query.addEventListener("change", flipped);

  return () => query.removeEventListener("change", flipped);
};

/** `isStacked`, for what is rendered in a different place in each layout. */
export const useStacked = () => useSyncExternalStore(onLayoutFlip, isStacked);

/** Drops the width a closing panel's contents were held at (stage/panelSwap). */
export const unpin = (layer: HTMLElement) => {
  for (const property of ["width", "left", "top"]) {
    layer.style.removeProperty(property);
  }
};

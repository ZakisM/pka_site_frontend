import { smoothScroll } from "./motion";

// The same media query as the `desktop:` variant in styles.css. When it doesn't
// match, the layout is stacked: the panel is under the video, and the page
// scrolls instead of the panel.
const BESIDE =
  "(min-width: 760px) and (min-height: 560px) and (min-aspect-ratio: 9 / 10), (min-width: 640px) and (min-height: 300px) and (max-height: 559.98px) and (min-aspect-ratio: 4 / 3)";

export const isStacked = () => !globalThis.matchMedia(BESIDE).matches;

/** The element that scrolls the panel: the panel itself, or the page when stacked. */
export const scrollerOf = (panel: HTMLElement) =>
  isStacked() ? (document.scrollingElement ?? document.documentElement) : panel;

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

/** Drops the width a closing panel's contents were held at (stage/panelSwap). */
export const unpin = (layer: HTMLElement) => {
  for (const property of ["width", "left", "top"]) {
    layer.style.removeProperty(property);
  }
};

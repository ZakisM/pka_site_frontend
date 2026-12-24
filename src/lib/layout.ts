import { smoothScroll } from "./motion";

// The same test as the `desktop:` variant in styles.css. Where it fails, the
// panel is under the video and the page scrolls, rather than each panel.
const BESIDE =
  "(min-width: 760px) and (min-height: 560px) and (min-aspect-ratio: 9 / 10), (min-width: 640px) and (min-height: 300px) and (max-height: 559.98px) and (min-aspect-ratio: 4 / 3)";

export const isStacked = () => !globalThis.matchMedia(BESIDE).matches;

/** What scrolls the panel beside the video: itself, or the page when stacked. */
export const scrollerOf = (panel: HTMLElement) =>
  isStacked() ? (document.scrollingElement ?? document.documentElement) : panel;

/** For something that plays: held sideways and very short, the video scrolls away. */
export const showVideo = () => {
  const video = document.querySelector(".stage-video");

  if (video && isStacked() && video.getBoundingClientRect().top < 0) {
    globalThis.scrollTo({ top: 0, behavior: smoothScroll() });
  }
};

/** Calls back as the panel goes from beside the video to under it, or the other way. */
export const onLayoutFlip = (flipped: () => void) => {
  const query = globalThis.matchMedia(BESIDE);

  query.addEventListener("change", flipped);

  return () => query.removeEventListener("change", flipped);
};

/** What a closing panel holds is kept as wide as it was (stage/panelSwap): no longer. */
export const unpin = (layer: HTMLElement) => {
  for (const property of ["width", "left", "top"]) {
    layer.style.removeProperty(property);
  }
};

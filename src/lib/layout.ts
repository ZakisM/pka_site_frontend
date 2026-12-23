// The same test as the `desktop:` variant in styles.css. Where it fails, the
// panel is under the video and the page scrolls, rather than each panel.
const BESIDE =
  "(min-width: 760px) and (min-height: 560px) and (min-aspect-ratio: 9 / 10), (min-width: 640px) and (min-height: 300px) and (max-height: 559.98px) and (min-aspect-ratio: 4 / 3)";

export const isStacked = () => !globalThis.matchMedia(BESIDE).matches;

/** What scrolls the panel beside the video: itself, or the page when stacked. */
export const scrollerOf = (panel: HTMLElement) =>
  isStacked() ? (document.scrollingElement ?? document.documentElement) : panel;

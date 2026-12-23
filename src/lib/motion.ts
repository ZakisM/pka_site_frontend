/** What has gone is kept on the page this long, to be seen to go: longer than the stage takes to change shape. */
export const SEEN_TO_GO_MS = 700;

export const reducedMotion = () => globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth, unless the viewer has asked their system for less motion. */
export const smoothScroll = (): ScrollBehavior => (reducedMotion() ? "instant" : "smooth");

/** A short fade-in for content that swaps in place without remounting. */
export const fadeIn = (element: HTMLElement | null) => {
  if (element && !reducedMotion()) {
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
  }
};

/** A button's icon turning once, as the answer to pressing it. */
export const spinIcon = (button: HTMLElement) => {
  if (!reducedMotion()) {
    button.querySelector("svg")?.animate([{ transform: "rotate(-200deg) scale(0.7)" }, { transform: "none" }], {
      duration: 600,
      easing: "ease-out",
    });
  }
};

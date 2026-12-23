import { isStacked, onLayoutFlip } from "@/lib/layout";

// Once the browser has measured it (.result-group in styles.css).
const MEASURED_MS = 400;

const note = (entries: IntersectionObserverEntry[]) => {
  for (const { target, isIntersecting } of entries) {
    target.toggleAttribute("data-far", !isIntersecting);
  }
};

// One for each thing that scrolls: the page, or a panel. A margin only counts
// from there.
const ofPage: { observer?: IntersectionObserver } = {};
const ofPanels = new WeakMap<Element, IntersectionObserver>();

// A screen either way.
const watch = (root: Element | null) => new IntersectionObserver(note, { root, rootMargin: "100% 0px" });

const observerFor = (section: HTMLElement) => {
  const panel = isStacked() ? null : section.closest(".panel-scroll");

  if (!panel) {
    ofPage.observer ??= watch(null);

    return ofPage.observer;
  }

  const observer = ofPanels.get(panel) ?? watch(panel);

  ofPanels.set(panel, observer);

  return observer;
};

/**
 * Marks an episode's results while they are well out of sight, to be left out
 * of the browser's work. Never the ones in sight: Safari draws those as nothing
 * for as long as the panel is changing width, and loses the list's place.
 */
export const markFarAway = (section: HTMLElement) => {
  let observer: IntersectionObserver | null = null;
  const observe = () => {
    observer?.unobserve(section);
    observer = observerFor(section);
    observer.observe(section);
  };
  const timer = setTimeout(observe, MEASURED_MS);
  const stop = onLayoutFlip(observe);

  return () => {
    clearTimeout(timer);
    stop();
    observer?.unobserve(section);
  };
};

import { isStacked, onLayoutFlip } from "@/lib/layout";

// Once the browser has measured it (.result-group in styles.css).
const MEASURED_MS = 400;

// How tall each episode's results came out, for this session. Thousands opened
// again would all be laid out first, only to find out which are out of sight.
const heights = new Map<string, number>();
const names = new WeakMap<Element, string>();

const keyOf = (name: string, shape: string) => `${globalThis.innerWidth}|${shape}|${name}`;

/** What an episode's results took up when last seen, with the stage in this shape. */
export const lastHeight = (name: string, shape: string) => heights.get(keyOf(name, shape));

const remember = (entries: IntersectionObserverEntry[]) => {
  const [first] = entries;

  if (!first) {
    return;
  }

  const shape = first.target.closest<HTMLElement>(".stage")?.dataset.panel ?? "";
  const { paddingTop, paddingBottom } = getComputedStyle(first.target);
  const padding = Number(paddingTop.replace("px", "")) + Number(paddingBottom.replace("px", ""));

  for (const { target, boundingClientRect } of entries) {
    const name = names.get(target);
    // One left out already stands in at a height, rather than having one.
    const isFar = target instanceof HTMLElement && target.dataset.far !== undefined;

    if (name !== undefined && boundingClientRect.height > 0 && !isFar) {
      heights.set(keyOf(name, shape), boundingClientRect.height - padding - target.clientTop);
    }
  }
};

const note = (entries: IntersectionObserverEntry[]) => {
  remember(entries);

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
 *
 * One seen before (`lastHeight`) is rendered as out of sight (`data-far`) to
 * begin with, until `showNear` or the observer says otherwise.
 */
export const markFarAway = (section: HTMLElement, name: string) => {
  let observer: IntersectionObserver | null = null;

  names.set(section, name);

  const observe = () => {
    observer?.unobserve(section);
    observer = observerFor(section);
    observer.observe(section);
  };
  const timer = setTimeout(observe, section.dataset.far === undefined ? MEASURED_MS : 0);
  const stop = onLayoutFlip(observe);

  return () => {
    clearTimeout(timer);
    stop();
    observer?.unobserve(section);
  };
};

/** The results in sight, and a screen either way, are there from the first frame. */
export const showNear = (panel: HTMLElement) => {
  const screen = globalThis.innerHeight;
  const near = [...panel.querySelectorAll<HTMLElement>(".result-group[data-far]")].filter((group) => {
    const { top, bottom } = group.getBoundingClientRect();

    return bottom > -screen && top < screen * 2;
  });

  for (const group of near) {
    delete group.dataset.far;
  }
};

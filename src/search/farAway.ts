import { onLayoutFlip, pageScrolls } from "@/lib/layout";

// How long until the browser has remembered a group's size (.result-group in
// styles/moments.css).
const MEASURED_MS = 400;

// How tall each episode's results were, kept for the session. Without it,
// reopening a long search lays out thousands of rows only to find which are off
// screen.
const heights = new Map<string, number>();
const names = new WeakMap<Element, string>();

const keyOf = (name: string, shape: string) => `${globalThis.innerWidth}|${shape}|${name}`;

/** The height of an episode's results when last seen, with the stage in this shape. */
export const lastHeight = (name: string, shape: string) => heights.get(keyOf(name, shape));

const remember = (entries: IntersectionObserverEntry[]) => {
  const [first] = entries;

  if (!first) {
    return;
  }

  const shape = first.target.closest<HTMLElement>(".stage")?.dataset.panel ?? "";
  const { paddingTop, paddingBottom } = getComputedStyle(first.target);
  const padding = Number.parseFloat(paddingTop) + Number.parseFloat(paddingBottom);

  for (const { target, boundingClientRect } of entries) {
    const name = names.get(target);
    // While it is skipped its height is only a stand-in: don't record it.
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

const sizes = new WeakMap<Element, ResizeObserverSize>();

/**
 * Keeps the list still while scrolling up. A skipped group stands in at a
 * remembered height, which may be from another panel width, and takes its real
 * height as it comes near; above the view, that would push the list. Other
 * browsers correct for it themselves. Safari claims to and doesn't, so it alone
 * turns `overflow-anchor` off (.panel-scroll in styles/panel.css) and gets this.
 */
const holdStill = new ResizeObserver((entries) => {
  const panel = entries[0]?.target.closest<HTMLElement>(".panel-scroll");
  const held = !panel || pageScrolls() || getComputedStyle(panel).overflowAnchor === "auto";
  const top = panel?.getBoundingClientRect().top ?? 0;
  let grown = 0;

  for (const { target, borderBoxSize } of entries) {
    const [size] = borderBoxSize;
    const before = sizes.get(target);

    if (size) {
      sizes.set(target, size);

      // A new width resizes every group: whatever changed the width keeps the
      // place.
      const by = !held && before?.inlineSize === size.inlineSize ? size.blockSize - before.blockSize : 0;

      // Only if it was wholly above the view, before this change and any above
      // it.
      if (by !== 0 && target.getBoundingClientRect().bottom - grown - by <= top) {
        grown += by;
      }
    }
  }

  if (panel && grown !== 0) {
    panel.scrollTop += grown;
  }
});

// One observer for each scroll container (the page, or a panel), because a root
// margin only works relative to that container.
const ofPage: { observer?: IntersectionObserver } = {};
const ofPanels = new WeakMap<Element, IntersectionObserver>();

// Counts as near within one screen above or below.
const watch = (root: Element | null) => new IntersectionObserver(note, { root, rootMargin: "100% 0px" });

const observerFor = (section: HTMLElement) => {
  const panel = pageScrolls() ? null : section.closest(".panel-scroll");

  if (!panel) {
    ofPage.observer ??= watch(null);

    return ofPage.observer;
  }

  const observer = ofPanels.get(panel) ?? watch(panel);

  ofPanels.set(panel, observer);

  return observer;
};

/**
 * Marks an episode's results while they are far off screen, so the browser can
 * skip them. Never those in sight: with `content-visibility` on visible groups,
 * Safari draws them blank while the panel changes width, and loses the scroll
 * position.
 *
 * A group with a remembered height (`lastHeight`) starts out marked
 * (`data-far`), until `showNear` or the observer unmarks it.
 */
export const markFarAway = (section: HTMLElement, name: string) => {
  let observer: IntersectionObserver | null = null;

  names.set(section, name);
  holdStill.observe(section);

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
    holdStill.unobserve(section);
  };
};

/**
 * Unmarks the results within a screen of the view at once, so they are there in
 * the first frame.
 */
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

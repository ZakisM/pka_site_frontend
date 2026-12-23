import { unpin } from "@/lib/layout";

/**
 * What the panel beside the video holds, as the panel changes size. Its edge
 * takes the list with it: the list opens out of the moments, and shrinks back
 * into them, rather than an empty sheet doing so between the two. The list
 * moves by transform alone, cut off where the panel ends.
 */

// How far into the change what is leaving has gone, and the other starts to come.
const LEFT_BY = 0.18;
const COMES_AT = { opening: 0.126, closing: 0.06, neither: 0.1 };
// A list goes from the moment of the click, and not once the player's picture
// has been taken as the rest does: its pictures were seen to linger.
const LIST_GOES_MS = 100;
// The panel staying as it is: one is gone before the other is much to look at.
const COMES_MS = 260;

/** Marks an animation that doesn't wait for the others. */
export const AT_ONCE = "at-once";

export interface Held {
  layer: HTMLElement | null;
  // How far down the panel it starts.
  top: number;
}

export const shownLayer = (slide: HTMLElement) =>
  slide.querySelector<HTMLElement>(':scope > [data-shown="true"]:is(.panel-scroll, .panel-layer)');

export const heldBy = (slide: HTMLElement): Held => {
  const layer = shownLayer(slide);

  return { layer, top: layer?.offsetTop ?? 0 };
};

const isList = (layer: HTMLElement) => layer.classList.contains("panel-scroll");

/**
 * What was in the panel stays in sight, and a list as wide as it was, so its
 * rows don't wrap anew. Before anything is measured: hidden first and shown
 * again, hundreds of cards would be styled twice.
 */
export const keepLeaving = (slide: HTMLElement, before: Held, width: number) => {
  const now = shownLayer(slide);
  const gone = before.layer;

  if (now) {
    unpin(now);
  }

  if (!gone || gone === now) {
    return;
  }

  gone.dataset.leaving = "";

  if (isList(gone)) {
    gone.style.width = `${width}px`;
    gone.style.left = "auto";
    gone.style.top = `${before.top}px`;
  }
};

/** Puts back what a change needed only while it was going on. */
export const settlePanel = (clip: HTMLElement) => {
  clip.style.removeProperty("overflow");
  clip.style.removeProperty("clip-path");

  for (const element of clip.querySelectorAll<HTMLElement>("[data-leaving]")) {
    delete element.dataset.leaving;

    // The width it left at, which turning a tablet makes wrong. Not the
    // results: they would be laid out again as the movement ends.
    if (element.classList.contains("panel-browse")) {
      unpin(element);
    }
  }
};

/**
 * Held at nothing until it is cancelled: over before the rest of the change,
 * what is leaving would come back into sight until that ended.
 */
export const fadeOut = (leaving: HTMLElement, from: number) =>
  leaving.animate([{ opacity: from }, { opacity: 0 }], { duration: LIST_GOES_MS, id: AT_ONCE, fill: "forwards" });

const cancelFades = (layer: HTMLElement) => {
  for (const animation of layer.getAnimations()) {
    if (animation.id === AT_ONCE) {
      animation.cancel();
    }
  }
};

/** One thing in the panel for another, the panel staying as it is: its tabs. */
export const swapLayers = async (leaving: HTMLElement, entering: HTMLElement) => {
  const from = Number(getComputedStyle(leaving).opacity);

  // Changed back before the last had finished.
  cancelFades(leaving);
  cancelFades(entering);
  delete entering.dataset.leaving;
  leaving.dataset.leaving = "";

  const fade = fadeOut(leaving, from === 0 ? 1 : from);

  entering.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COMES_MS, easing: "ease-out", id: AT_ONCE });
  await Promise.allSettled([fade.finished]);

  if (fade.playState === "finished") {
    delete leaving.dataset.leaving;
    fade.cancel();
  }
};

interface Swap {
  clip: HTMLElement;
  leaving: HTMLElement | null;
  entering: HTMLElement | null;
  // How much each shows as this starts, which is part of it mid-change.
  shown: { leaving: number; entering: number };
  fromWidth: number;
  toWidth: number;
  timing: { duration: number; easing: string };
}

/** The animations for the change. They hold what they end at: cancel them once all are done. */
export const swapPanel = ({ clip, leaving, entering, shown, fromWidth, toWidth, timing }: Swap): Animation[] => {
  const { duration } = timing;
  const opens = toWidth > fromWidth;
  const closes = toWidth < fromWidth;
  const withEdge = (list: HTMLElement) => {
    const at = (width: number) => ({ transform: `translateX(${Math.max(0, list.offsetWidth - width)}px)` });

    return list.animate([at(fromWidth), at(toWidth)], timing);
  };
  const side = closes ? "closing" : "neither";
  const comesAt = COMES_AT[opens ? "opening" : side];
  const animations: Animation[] = [];

  // Only opacity and transform are animated. Anything else, even one that
  // stays the same throughout, takes the whole animation off the graphics card.
  if (leaving && leaving !== entering) {
    const fade = opens
      ? leaving.animate([{ opacity: shown.leaving }, { opacity: 0, offset: LEFT_BY }, { opacity: 0 }], { duration })
      : fadeOut(leaving, shown.leaving);

    animations.push(fade, ...(isList(leaving) && fromWidth !== toWidth ? [withEdge(leaving)] : []));
  }

  if (entering && leaving !== entering) {
    animations.push(
      entering.animate(
        [
          { opacity: shown.entering },
          { opacity: shown.entering, offset: comesAt },
          { opacity: 1, offset: comesAt + 0.32 },
          { opacity: 1 },
        ],
        { duration },
      ),
    );
  }

  if (entering && isList(entering) && opens) {
    animations.push(withEdge(entering));
  }

  // The panel has its new size already: what is leaving reaches past it.
  if (closes) {
    clip.style.overflow = "visible";
    clip.style.clipPath = `inset(0 0 0 ${toWidth - fromWidth}px)`;
  }

  return animations;
};

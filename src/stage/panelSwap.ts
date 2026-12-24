import { unpin } from "@/lib/layout";

/**
 * Swaps what the panel holds while the panel changes size. The list opens out
 * of the moments and shrinks back into them along with the panel's edge, rather
 * than an empty panel growing or shrinking between the two. The list moves by
 * transform alone, clipped where the panel ends.
 */

// The point in the animation, from 0 to 1, where the old contents have gone and
// the new ones start to appear.
const LEFT_BY = 0.18;
const COMES_AT = { opening: 0.126, closing: 0.06, neither: 0.1 };
// A closing list fades from the moment of the click. Everything else waits for
// the browser to capture the player, and thumbnails were visibly left behind if
// they waited too.
const LIST_GOES_MS = 100;
// When the panel keeps its size, how long the new contents take to appear.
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
 * Keeps the old contents visible, and a list at its old width so its rows don't
 * wrap again. Must run before anything is measured: hiding hundreds of cards
 * and showing them again would restyle them twice.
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

/** Removes what was only needed during the animation. */
export const settlePanel = (clip: HTMLElement) => {
  clip.style.removeProperty("overflow");
  clip.style.removeProperty("clip-path");

  for (const element of clip.querySelectorAll<HTMLElement>("[data-leaving]")) {
    delete element.dataset.leaving;

    // Unpin the list, because its old width is wrong after a tablet is turned.
    // Not the results: that would lay them out again just as the animation
    // ends.
    if (element.classList.contains("panel-browse")) {
      unpin(element);
    }
  }
};

/**
 * Fades out and stays out until cancelled. It ends before the rest of the
 * change does, and without that hold what is leaving would reappear.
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

/** Swaps the contents of a panel that keeps its size: its tabs. */
export const swapLayers = async (leaving: HTMLElement, entering: HTMLElement) => {
  const from = Number(getComputedStyle(leaving).opacity);

  // Swapped back before the last swap had finished.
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
  // How opaque each one is as this starts: in between if the last change was
  // interrupted.
  shown: { leaving: number; entering: number };
  fromWidth: number;
  toWidth: number;
  timing: { duration: number; easing: string };
}

/**
 * Returns the animations for the change. Each holds its final state, so cancel
 * them all once every one is done.
 */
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

  // Animate opacity and transform only. Any other property, even one that never
  // changes, stops the whole animation running on the graphics card.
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

  // The panel already has its new, smaller size, so the leaving list must be
  // clipped to where its edge appears to be.
  if (closes) {
    clip.style.overflow = "visible";
    clip.style.clipPath = `inset(0 0 0 ${toWidth - fromWidth}px)`;
  }

  return animations;
};

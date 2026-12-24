import { reducedMotion } from "@/lib/motion";

// Quick for the next row, and longer the further it goes, up to a limit.
const SHORTEST_MS = 620;
const LONGEST_MS = 900;
const MS_PER_PX = 0.2;

export const glideDuration = (distance: number) => Math.min(LONGEST_MS, SHORTEST_MS + Math.abs(distance) * MS_PER_PX);

// Close to the `cubic-bezier` of the highlight in styles/moments.css, so that on
// a long move the highlight and the list travel together.
const ease = (progress: number) => (progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2);

// Any input from the reader stops the animation.
const TAKEN_OVER = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Scrolls a list over a set time, and returns a function that stops it. The
 * browser's own smooth scroll can't be timed, and moves a single row too fast
 * to be seen.
 */
export const glideScroll = (list: HTMLElement, to: number) => {
  const from = list.scrollTop;
  const top = Math.max(0, Math.min(to, list.scrollHeight - list.clientHeight));
  const duration = glideDuration(top - from);

  if (reducedMotion() || Math.abs(top - from) < 1) {
    list.scrollTop = top;

    return;
  }

  const started = performance.now();
  let frame = 0;

  const stop = () => {
    cancelAnimationFrame(frame);

    for (const type of TAKEN_OVER) {
      list.removeEventListener(type, stop);
    }
  };
  const step = (now: number) => {
    // The scrollbar is outside the list, so dragging it doesn't fire these
    // events on it (ui/Scrollbar).
    if (list.dataset.grabbed !== undefined) {
      stop();

      return;
    }

    const progress = Math.max(0, Math.min(1, (now - started) / duration));

    list.scrollTop = from + (top - from) * ease(progress);

    if (progress < 1) {
      frame = requestAnimationFrame(step);
    } else {
      stop();
    }
  };

  frame = requestAnimationFrame(step);

  for (const type of TAKEN_OVER) {
    list.addEventListener(type, stop, { passive: true });
  }

  return stop;
};

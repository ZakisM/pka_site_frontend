import { fadeOut } from "./panelSwap";

/**
 * Fades the title and the timeline when a wide panel closes and the video
 * grows. The title wraps differently at its new width, so a copy of the old one
 * fades out in place, and then the new one fades in. The timeline does the
 * same.
 */

// If the video already had this share of its new width, the title is left
// alone.
const NEARLY = 0.85;

export interface TimelinePlace {
  top: number;
  height: number;
}

const timelineOf = (bar: HTMLElement) => bar.querySelector<HTMLElement>(".timeline");

export const timelinePlace = (bar: HTMLElement): TimelinePlace | null => {
  const timeline = timelineOf(bar);

  return timeline && timeline.dataset.gone === undefined
    ? { top: timeline.offsetTop, height: timeline.offsetHeight }
    : null;
};

export const settleBar = (bar: HTMLElement) => {
  bar.querySelector(".episode-bar[data-was]")?.remove();

  const timeline = timelineOf(bar);

  if (timeline) {
    delete timeline.dataset.leaving;

    for (const property of ["top", "width", "height"]) {
      timeline.style.removeProperty(property);
    }
  }
};

export const swapBar = (
  bar: HTMLElement,
  { from, to, place, duration }: { from: number; to: number; place: TimelinePlace | null; duration: number },
): Animation[] => {
  if (from >= to * NEARLY) {
    return [];
  }

  const title = bar.querySelector<HTMLElement>(".episode-bar");
  const timeline = timelineOf(bar);
  const animations: Animation[] = [];

  if (title) {
    const was = title.cloneNode(true);

    if (was instanceof HTMLElement) {
      was.dataset.was = "";
      was.inert = true;
      was.ariaHidden = "true";
      was.style.width = `${from}px`;
      bar.append(was);
      animations.push(fadeOut(was, 1));
    }

    // The panel still covers this at first, so wait until it has shrunk away.
    animations.push(title.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration }));
  }

  if (timeline && place && timeline.dataset.gone !== undefined) {
    timeline.dataset.leaving = "";
    timeline.style.top = `${place.top}px`;
    timeline.style.width = `${from}px`;
    timeline.style.height = `${place.height}px`;
    animations.push(fadeOut(timeline, 1));
  }

  return animations;
};

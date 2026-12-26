import { pageScrolls, scrollerOf, unpin } from "@/lib/layout";
import type { SearchSort } from "@/lib/api";
import { firstResultFrom } from "@/lib/inView";
import { showNear } from "./farAway";

/**
 * Where each search was left, for this session. Reopening it from the box goes
 * back there; typing it afresh starts at the top. Stored as the result at the
 * top of the view rather than a scroll distance, because a different panel
 * width changes every distance.
 */
interface Place {
  at: string;
  // How far below the top of the view it was.
  offset: number;
}

const places = new Map<string, Place>();

const keyOf = (query: string, sort: SearchSort) => `${sort}|${query}`;

// Scrolled less than this counts as at the top.
const TOP_PX = 8;

const viewTop = (panel: HTMLElement) => {
  if (!pageScrolls()) {
    return panel.getBoundingClientRect().top;
  }

  // On a very short screen the video scrolls away, so the view starts at the
  // top of the screen.
  return Math.max(0, document.querySelector(".stage-video")?.getBoundingClientRect().bottom ?? 0);
};

export const forgetPlace = (query: string) => {
  places.delete(keyOf(query, "newest"));
  places.delete(keyOf(query, "matches"));
};

export const recordPlace = (panel: HTMLElement, query: string, sort: SearchSort) => {
  const key = keyOf(query, sort);
  const top = viewTop(panel);
  const item = scrollerOf(panel).scrollTop > TOP_PX ? firstResultFrom(panel, "[data-at]", top) : undefined;

  if (item?.dataset.at === undefined) {
    places.delete(key);
  } else {
    places.set(key, { at: item.dataset.at, offset: item.getBoundingClientRect().top - top });
  }
};

/** Back to where it was left, or to its top: never to where another search was. */
export const goToPlace = (panel: HTMLElement, query: string, sort: SearchSort) => {
  const scroller = scrollerOf(panel);
  const place = places.get(keyOf(query, sort));
  const item = place && panel.querySelector(`[data-at="${place.at}"]`);

  // Reopened while it was still closing.
  unpin(panel);
  scroller.scrollTop = 0;

  if (item) {
    const away = () => item.getBoundingClientRect().top - viewTop(panel) - place.offset;

    scroller.scrollTop = away();
    // Again, because the first scroll can move a video that scrolls with the
    // page.
    scroller.scrollTop += away();
  } else {
    places.delete(keyOf(query, sort));
  }

  showNear(panel);
};

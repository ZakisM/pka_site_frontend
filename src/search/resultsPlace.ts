import { isStacked, scrollerOf, unpin } from "@/lib/layout";
import type { SearchSort } from "@/lib/api";

/**
 * Where each search was left, for this session: opening it again from the box
 * goes back there, and one typed afresh starts at its top. Kept as the result
 * at the top of the view and not as a distance, which is somewhere else once
 * the results are laid out for another width.
 */
interface Place {
  at: string;
  // How far down the view it was.
  offset: number;
}

const places = new Map<string, Place>();

const keyOf = (query: string, sort: SearchSort) => `${sort}|${query}`;

// As good as at the top.
const TOP_PX = 8;

const viewTop = (panel: HTMLElement) =>
  isStacked()
    ? (document.querySelector(".stage-video")?.getBoundingClientRect().bottom ?? 0)
    : panel.getBoundingClientRect().top;

export const forgetPlace = (query: string) => {
  places.delete(keyOf(query, "newest"));
  places.delete(keyOf(query, "matches"));
};

/** They are in order down the page, so the first in view is found in a few looks. */
const firstInView = (items: HTMLElement[], top: number) => {
  let low = 0;
  let high = items.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if ((items[middle]?.getBoundingClientRect().top ?? 0) < top) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return items[low];
};

export const recordPlace = (panel: HTMLElement, query: string, sort: SearchSort) => {
  const key = keyOf(query, sort);
  const top = viewTop(panel);
  const item =
    scrollerOf(panel).scrollTop > TOP_PX
      ? firstInView([...panel.querySelectorAll<HTMLElement>("[data-at]")], top)
      : undefined;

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

  // Opened again while it was still closing.
  unpin(panel);
  scroller.scrollTop = 0;

  if (item) {
    scroller.scrollTop = item.getBoundingClientRect().top - viewTop(panel) - place.offset;
  } else {
    places.delete(keyOf(query, sort));
  }
};

import { useLayoutEffect, useRef } from "react";
import { glideScroll } from "./glideScroll";
import { isStacked } from "@/lib/layout";

// Kept clear at the edges of what shows.
const EDGE_PX = 8;

/** The part of the screen the page shows in: under the video, above the bar. */
const openPart = () => {
  const video = document.querySelector(".stage-video");
  const tabs = document.querySelector(".app-tabs");

  // On its side and very short, the video goes with the page: following the
  // moments would take it away.
  if (!video || !tabs || getComputedStyle(video).position !== "sticky") {
    return null;
  }

  return { top: video.getBoundingClientRect().bottom + EDGE_PX, bottom: tabs.getBoundingClientRect().top - EDGE_PX };
};

/**
 * Stacked, the page scrolls rather than the list. It goes to the moment playing
 * when the video is scrubbed or skips there, and as it plays on for as long as
 * the reader has stayed with it. Not for one who has left the moments for what
 * is under them, or scrolled off among them while the video plays.
 */
export const useFollowOnPage = (listRef: React.RefObject<HTMLDivElement | null>, activeIndex: number) => {
  const previousRef = useRef<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const previous = previousRef.current;

    previousRef.current = activeIndex;

    if (!list || previous === null || previous === activeIndex || !isStacked()) {
      return;
    }

    const open = openPart();
    const rowAt = (index: number) =>
      list.querySelector<HTMLElement>(`[data-index="${index}"]`)?.getBoundingClientRect();
    const row = rowAt(activeIndex);

    if (!open || !row || row.height === 0) {
      return;
    }

    const shows = ({ top, bottom }: DOMRect) => bottom > open.top && top < open.bottom;
    const last = rowAt(previous);
    // Its row is hidden once the short list has moved on from it.
    const stayed = last && last.height > 0 ? shows(last) : shows(list.getBoundingClientRect());
    const scrubbed = activeIndex !== previous + 1;
    const follows = scrubbed ? shows(list.getBoundingClientRect()) : stayed;

    if (!follows || (row.top >= open.top && row.bottom <= open.bottom)) {
      return;
    }

    const page = document.scrollingElement;

    if (page instanceof HTMLElement) {
      stopRef.current?.();
      stopRef.current = glideScroll(page, page.scrollTop + row.top - open.top - (open.bottom - open.top) / 4) ?? null;
    }
  }, [listRef, activeIndex]);

  useLayoutEffect(() => () => stopRef.current?.(), []);
};

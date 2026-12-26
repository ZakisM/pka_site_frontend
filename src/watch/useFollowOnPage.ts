import { isStacked, momentsScrollerOf } from "@/lib/layout";
import { useLayoutEffect, useRef } from "react";
import { glideScroll } from "./glideScroll";

// Space kept clear at the edges of the visible part.
const EDGE_PX = 8;

/** The part of the screen the moments show in: their card, or the page under the video. */
const openPart = (scroller: Element) => {
  if (scroller !== document.scrollingElement) {
    const { top, bottom } = scroller.getBoundingClientRect();

    return { top: top + EDGE_PX, bottom: bottom - EDGE_PX };
  }

  const video = document.querySelector(".stage-video");

  // On a very short screen the video scrolls with the page, so following the
  // moments would scroll it away.
  if (!video || getComputedStyle(video).position !== "sticky") {
    return null;
  }

  return { top: video.getBoundingClientRect().bottom + EDGE_PX, bottom: globalThis.innerHeight - EDGE_PX };
};

/**
 * When stacked, scrolls to the playing moment: whenever the video is
 * scrubbed or a moment is picked, and as it plays on for as long as the reader
 * is still at the playing moment. A reader who has scrolled away is left alone.
 */
export const useFollowOnPage = (listRef: React.RefObject<HTMLDivElement | null>, activeIndex: number) => {
  const previousRef = useRef<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const previous = previousRef.current;

    previousRef.current = activeIndex;

    const card = list?.parentElement;

    if (!list || !card || previous === null || previous === activeIndex || !isStacked()) {
      return;
    }

    const scroller = momentsScrollerOf(card);
    const open = openPart(scroller);
    const rowAt = (index: number) =>
      list.querySelector<HTMLElement>(`[data-index="${index}"]`)?.getBoundingClientRect();
    const row = rowAt(activeIndex);

    if (!open || !row || row.height === 0) {
      return;
    }

    const shows = ({ top, bottom }: DOMRect) => bottom > open.top && top < open.bottom;
    const last = rowAt(previous);
    // On the short list, the last row is hidden once playback moves on from it.
    const stayed = last && last.height > 0 ? shows(last) : shows(list.getBoundingClientRect());
    const scrubbed = activeIndex !== previous + 1;
    const follows = scrubbed ? shows(list.getBoundingClientRect()) : stayed;

    if (!follows || (row.top >= open.top && row.bottom <= open.bottom)) {
      return;
    }

    if (scroller instanceof HTMLElement) {
      stopRef.current?.();
      stopRef.current =
        glideScroll(scroller, scroller.scrollTop + row.top - open.top - (open.bottom - open.top) / 4) ?? null;
    }
  }, [listRef, activeIndex]);

  useLayoutEffect(() => () => stopRef.current?.(), []);
};

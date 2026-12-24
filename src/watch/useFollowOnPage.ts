import { useLayoutEffect, useRef } from "react";
import { glideScroll } from "./glideScroll";
import { isStacked } from "@/lib/layout";

// Space kept clear at the edges of the visible part.
const EDGE_PX = 8;

/** The part of the screen the page shows in: between the video and the bottom bar. */
const openPart = () => {
  const video = document.querySelector(".stage-video");
  const tabs = document.querySelector(".app-tabs");

  // On a very short screen the video scrolls with the page, so following the
  // moments would scroll it away.
  if (!video || !tabs || getComputedStyle(video).position !== "sticky") {
    return null;
  }

  return { top: video.getBoundingClientRect().bottom + EDGE_PX, bottom: tabs.getBoundingClientRect().top - EDGE_PX };
};

/**
 * When stacked, scrolls the page to the playing moment: whenever the video is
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
    // On the short list, the last row is hidden once playback moves on from it.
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

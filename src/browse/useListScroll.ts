import { readJson, writeJson } from "@/lib/storage";
import { useLayoutEffect, useRef } from "react";
import { listLeftAt } from "@/lib/panels";
import { pageScrolls } from "@/lib/layout";

const KEY = "episodes-scroll";
const session = () => sessionStorage;

// Where the list was left. Survives a reload; a page opened any other way
// starts at the top.
const loadLeft = () => {
  const [entry] = performance.getEntriesByType("navigation");
  const again = entry instanceof PerformanceNavigationTiming && entry.type !== "navigate";
  const stored = again ? readJson(session, KEY) : undefined;

  return typeof stored === "number" ? stored : 0;
};

listLeftAt.set(loadLeft());

globalThis.addEventListener("pagehide", () => writeJson(session, KEY, listLeftAt.get()));

/**
 * Returns the list to where it was left. The router's own restoration runs as
 * the page appears, before most of the list has rendered. When stacked the page
 * scrolls, and the router handles that alone.
 */
export const useListScroll = (panelRef: React.RefObject<HTMLDivElement | null>, loaded: boolean) => {
  // The viewer scrolled before the list had loaded: leave it where they put it.
  const movedRef = useRef(false);

  useLayoutEffect(() => {
    const panel = panelRef.current;

    if (!panel) {
      return;
    }

    if (loaded && !movedRef.current && !pageScrolls() && listLeftAt.get() > panel.scrollTop) {
      panel.scrollTop = listLeftAt.get();
    }

    const record = () => {
      // The rest of the list hasn't loaded, so the router could only scroll
      // part of the way.
      if (loaded || movedRef.current || panel.scrollTop > listLeftAt.get()) {
        listLeftAt.set(panel.scrollTop);
      }
    };
    const move = () => {
      movedRef.current = true;
    };

    panel.addEventListener("scroll", record, { passive: true });
    panel.addEventListener("wheel", move, { passive: true });
    panel.addEventListener("touchmove", move, { passive: true });
    panel.addEventListener("keydown", move);

    return () => {
      panel.removeEventListener("scroll", record);
      panel.removeEventListener("wheel", move);
      panel.removeEventListener("touchmove", move);
      panel.removeEventListener("keydown", move);
    };
  }, [panelRef, loaded]);
};

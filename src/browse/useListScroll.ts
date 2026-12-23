import { readJson, writeJson } from "@/lib/storage";
import { useLayoutEffect, useRef } from "react";
import { isStacked } from "@/lib/layout";
import { listLeftAt } from "@/lib/panels";

const KEY = "episodes-scroll";
const session = () => sessionStorage;

// Where the list was left. After a reload, where it was before it; a page
// opened any other way starts at the top.
const loadLeft = () => {
  const [entry] = performance.getEntriesByType("navigation");
  const again = entry instanceof PerformanceNavigationTiming && entry.type !== "navigate";
  const stored = again ? readJson(session, KEY) : undefined;

  return typeof stored === "number" ? stored : 0;
};

listLeftAt.set(loadLeft());

globalThis.addEventListener("pagehide", () => writeJson(session, KEY, listLeftAt.get()));

/**
 * Returns the list to where it was left. The router does as much, but as the
 * page appears, when most of the list has yet to be rendered. Stacked, the
 * page is what scrolls, and is the router's alone.
 */
export const useListScroll = (panelRef: React.RefObject<HTMLDivElement | null>, loaded: boolean) => {
  // Scrolled by hand before the rest was there: not to be moved from it.
  const movedRef = useRef(false);

  useLayoutEffect(() => {
    const panel = panelRef.current;

    if (!panel) {
      return;
    }

    if (loaded && !movedRef.current && !isStacked() && listLeftAt.get() > panel.scrollTop) {
      panel.scrollTop = listLeftAt.get();
    }

    const record = () => {
      // Short of where it was left, with more to come: only as far as the
      // router could take it.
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

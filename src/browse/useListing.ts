import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { currentPositions } from "@/player/watchHistory";
import { episodeFilter } from "@/lib/panels";
import { scrollerOf } from "@/lib/layout";

const currentListing = () => ({ filter: episodeFilter.get(), positions: currentPositions() });

/**
 * What the episode list is filtered by: the filter, and the watch positions as
 * they were when the list opened or the filter changed. An episode must not
 * leave or join the list because it is playing beside it.
 */
export const useListing = (panelRef: React.RefObject<HTMLDivElement | null>, shown: boolean) => {
  const [listing, setListing] = useState(currentListing);
  const [wasShown, setWasShown] = useState(shown);
  const pickedRef = useRef(false);

  if (shown !== wasShown) {
    setWasShown(shown);

    if (shown) {
      setListing(currentListing());
    }
  }

  // The filter's pill moves first, and the list follows when it has rendered.
  // Picking another filter meanwhile abandons that render.
  useEffect(() => {
    let frame = 0;
    const unsubscribe = episodeFilter.subscribe(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          startTransition(() => setListing(currentListing()));
        });
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, []);

  // A newly filtered list starts from its top.
  useLayoutEffect(() => {
    if (pickedRef.current && panelRef.current) {
      scrollerOf(panelRef.current).scrollTop = 0;
    }

    pickedRef.current = false;
    // `filter` is a trigger.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [panelRef, listing.filter]);

  const picked = useCallback(() => {
    pickedRef.current = true;
  }, []);

  return { ...listing, picked };
};

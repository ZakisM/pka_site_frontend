import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { currentPositions } from "@/player/watchHistory";
import { episodeFilter } from "@/lib/panels";
import { scrollerOf } from "@/lib/layout";

const currentListing = () => ({ filter: episodeFilter.get(), positions: currentPositions() });

/**
 * What the episode list goes by: the filter, and the positions as they were
 * when the list opened or the filter changed. An episode doesn't leave the
 * list, or join it, while it plays beside it.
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

  // The filter's pill sets off first, and the list follows when it is ready.
  // Picking again meanwhile drops what was being done for the last.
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

  // A list just picked starts from its top.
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

import { isStacked, onLayoutFlip, scrollerOf } from "@/lib/layout";
import { firstResultFrom } from "@/lib/inView";
import { placeInWall } from "@/lib/wall";
import { useEffect } from "react";

const SHOWN = ".panel-scroll[data-shown='true']";
// After the last scroll event: often enough, and never in the way of one.
const RESTED_MS = 120;

/** The first item in sight, and how far down the screen it is. */
const firstInSight = (stage: HTMLElement) => {
  const list = stage.querySelector<HTMLElement>(SHOWN);
  const first = list?.querySelector(":is([data-hit], .episode-card)");
  const video = stage.querySelector(".stage-video")?.getBoundingClientRect();
  const panel = stage.querySelector(".stage-panel")?.getBoundingClientRect();
  // Under the video or beside it, whichever the panel is.
  const top = panel && video && panel.left < video.right ? Math.max(0, video.bottom, panel.top) : (panel?.top ?? 0);

  if (!list || !first || first.getBoundingClientRect().top >= top - 1) {
    return;
  }

  // Only the cards near the screen exist (browse/useWindow): few to look through.
  return (
    firstResultFrom(list, "[data-hit]", top) ??
    [...list.querySelectorAll<HTMLElement>(".episode-card")].find((card) => card.getBoundingClientRect().top >= top)
  );
};

interface Place {
  // Where it was on screen again, for a list that goes on being beside the video.
  restore: () => void;
  show: () => void;
}

const placeOf = (item: HTMLElement): Place => {
  const panel = item.closest<HTMLElement>(".panel-scroll");
  const topInWall = placeInWall(item);
  const href = item.getAttribute("href");

  const offset = item.getBoundingClientRect().top;

  return {
    restore: () => {
      if (panel) {
        panel.scrollTop += (topInWall?.() ?? item.getBoundingClientRect().top) - offset;
      }
    },
    show: () => {
      // An episode's card may have gone (browse/useWindow), or be another by now.
      const card = topInWall ? panel?.querySelector(`[data-wall] > [href="${href}"]`) : item;

      if (card) {
        card.scrollIntoView({ block: "start", behavior: "instant" });
      } else if (panel && topInWall) {
        scrollerOf(panel).scrollTop += topInWall() - globalThis.innerHeight / 2;
      }
    },
  };
};

/** The shape of the episode list's rows, while it shows: a card is somewhere else once it changes. */
const rowsOf = (stage: HTMLElement | null) => {
  const wall = stage?.querySelector<HTMLElement>(".panel-browse[data-shown='true'] [data-wall]");

  return wall ? `${getComputedStyle(wall).getPropertyValue("--cols")}:${wall.offsetWidth}` : "";
};

/**
 * Turning a phone or tablet changes what scrolls: the page, or the panel. The
 * list or the results stay at what was being looked at.
 */
export const useKeepPlace = (stageRef: React.RefObject<HTMLElement | null>) => {
  useEffect(() => {
    let place: Place | null = null;
    let rows = "";
    const waiting = { timer: 0 as number };

    const note = () => {
      clearTimeout(waiting.timer);
      waiting.timer = setTimeout(() => {
        const item = stageRef.current && firstInSight(stageRef.current);

        place = item ? placeOf(item) : null;
        rows = rowsOf(stageRef.current);
      }, RESTED_MS);
    };
    const stop = onLayoutFlip(() => {
      const kept = place;

      clearTimeout(waiting.timer);

      // Once it is laid out anew, and again when the cards now near are there.
      requestAnimationFrame(() => {
        kept?.show();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            kept?.show();
          });
        });
      });
    });

    // A window made wider or narrower, the panel still beside the video.
    const sizes = new ResizeObserver(() => {
      const now = rowsOf(stageRef.current);

      if (rows !== "" && now !== "" && now !== rows && !isStacked()) {
        place?.restore();
      }

      rows = now;
    });

    if (stageRef.current) {
      sizes.observe(stageRef.current);
    }

    document.addEventListener("scroll", note, { capture: true, passive: true });

    return () => {
      stop();
      sizes.disconnect();
      clearTimeout(waiting.timer);
      document.removeEventListener("scroll", note, { capture: true });
    };
  }, [stageRef]);
};

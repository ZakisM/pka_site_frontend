import { onLayoutFlip, pageScrolls, scrollerOf } from "@/lib/layout";
import { firstResultFrom } from "@/lib/inView";
import { placeInWall } from "@/lib/wall";
import { useEffect } from "react";

const SHOWN = ".panel-scroll[data-shown='true']";
// Wait this long after the last scroll event before measuring, so it never
// slows a scroll down.
const RESTED_MS = 120;

/** The first item in sight, and how far down the screen it is. */
const firstInSight = (stage: HTMLElement) => {
  const list = stage.querySelector<HTMLElement>(SHOWN);
  const first = list?.querySelector(":is([data-hit], .episode-card)");
  const video = stage.querySelector(".stage-video")?.getBoundingClientRect();
  const panel = stage.querySelector(".stage-panel")?.getBoundingClientRect();
  // Below the video if the panel is under it, or else the panel's own top.
  const top = panel && video && panel.left < video.right ? Math.max(0, video.bottom, panel.top) : (panel?.top ?? 0);

  if (!list || !first || first.getBoundingClientRect().top >= top - 1) {
    return;
  }

  // Only the cards near the screen exist (browse/useWindow), so there are few
  // to look through.
  return (
    firstResultFrom(list, "[data-hit]", top) ??
    [...list.querySelectorAll<HTMLElement>(".episode-card")].find((card) => card.getBoundingClientRect().top >= top)
  );
};

interface Place {
  // Puts it back where it was on screen, for a list that stays beside the
  // video.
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
      // The card may have been removed, or reused for another episode
      // (browse/useWindow).
      const card = topInWall ? panel?.querySelector(`[data-wall] > [href="${href}"]`) : item;

      if (card) {
        card.scrollIntoView({ block: "start", behavior: "instant" });
      } else if (panel && topInWall) {
        scrollerOf(panel).scrollTop += topInWall() - globalThis.innerHeight / 2;
      }
    },
  };
};

/** Identifies the layout of the episode list's rows: when this changes, every card has moved. */
const rowsOf = (stage: HTMLElement | null) => {
  const wall = stage?.querySelector<HTMLElement>(".panel-browse[data-shown='true'] [data-wall]");

  return wall ? `${getComputedStyle(wall).getPropertyValue("--cols")}:${wall.offsetWidth}` : "";
};

/**
 * Keeps the list or the results at what was being looked at when a phone or
 * tablet is turned, which changes whether the page or the panel scrolls.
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

      // Once after the new layout, and again once the cards now near the screen
      // exist.
      requestAnimationFrame(() => {
        kept?.show();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            kept?.show();
          });
        });
      });
    });

    // The window was resized without the layout changing between beside and
    // stacked.
    const sizes = new ResizeObserver(() => {
      const now = rowsOf(stageRef.current);

      if (rows !== "" && now !== "" && now !== rows && !pageScrolls()) {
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

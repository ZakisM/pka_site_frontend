import { useRef, useState } from "react";
import { MomentList } from "./MomentList";
import type { PkaEvent } from "@/lib/api";
import { flushSync } from "react-dom";
import { momentsScrollerOf } from "@/lib/layout";
import { useOwnScroll } from "./useFollowActive";

// When stacked, only the moments around the playing one show until all are
// asked for.
const BEFORE = 1;
const AFTER = 6;

interface MomentsRailProps {
  events: PkaEvent[];
  activeIndex: number;
  terms: string[];
  shown: boolean;
  // After the moments, when stacked.
  children?: React.ReactNode;
}

/** The episode's moments, following the video; every row is a play target. */
export const MomentsRail = ({ events, activeIndex, terms, shown, children }: MomentsRailProps) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);

  useOwnScroll(asideRef);

  // The earlier rows are added above, so scroll to keep the playing one where
  // it was on screen.
  const expand = () => {
    const card = asideRef.current;

    if (!card) {
      return;
    }

    const playing = card.querySelector("[data-active]");
    const before = playing?.getBoundingClientRect().top ?? 0;

    // Synchronously, to measure how far it moved.
    flushSync(() => setExpanded(true));
    momentsScrollerOf(card).scrollTop += (playing?.getBoundingClientRect().top ?? 0) - before;
  };

  const windowed = !expanded;
  const from = Math.max(0, activeIndex - BEFORE);
  const inWindow = (index: number) => !windowed || (index >= from && index <= from + BEFORE + AFTER);

  return (
    // Keyed per episode by its parent, so a new episode's moments fade in.
    <aside ref={asideRef} aria-label="Moments" data-shown={shown} inert={!shown} className="panel-layer">
      <MomentList
        events={events}
        activeIndex={activeIndex}
        terms={terms}
        shown={shown}
        hiddenWhenStacked={(index) => !inWindow(index)}
        layoutKey={String(expanded)}
      />
      {windowed && events.length > BEFORE + AFTER + 1 && (
        <button
          type="button"
          className="press mx-2 mb-2 h-11 cursor-pointer rounded-[10px] bg-white/8 font-medium hover:bg-white/14 desktop:hidden"
          onClick={expand}
        >
          Show every moment
        </button>
      )}
      {children}
    </aside>
  );
};

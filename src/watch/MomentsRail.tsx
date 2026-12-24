import { useRef, useState } from "react";
import { MomentList } from "./MomentList";
import type { PkaEvent } from "@/lib/api";
import { flushSync } from "react-dom";

// Stacked, the list shows the moments around the one playing until asked for
// all of them, so what is under the video is what is going on in it.
const BEFORE = 1;
const AFTER = 6;

interface MomentsRailProps {
  events: PkaEvent[];
  activeIndex: number;
  terms: string[];
  shown: boolean;
}

/** The episode's moments, following the video; every row is a play target. */
export const MomentsRail = ({ events, activeIndex, terms, shown }: MomentsRailProps) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);

  // The rows before go in above: the one playing stays where it is on screen.
  const expand = () => {
    const playing = asideRef.current?.querySelector("[data-active]");
    const before = playing?.getBoundingClientRect().top ?? 0;

    // At once, to measure where it has gone.
    flushSync(() => setExpanded(true));
    globalThis.scrollBy({ top: (playing?.getBoundingClientRect().top ?? 0) - before, behavior: "instant" });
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
    </aside>
  );
};

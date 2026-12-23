import { useFollowActive, useHighlight } from "./useFollowActive";
import { MomentRow } from "./MomentRow";
import type { PkaEvent } from "@/lib/api";
import { PlayingPill } from "./PlayingPill";
import { Scrollbar } from "@/ui/Scrollbar";
import { player } from "@/player/controller";
import { showVideo } from "@/lib/layout";
import { useFollowOnPage } from "./useFollowOnPage";
import { useRef } from "react";

const NO_TERMS: string[] = [];
const none = () => false;

interface MomentListProps {
  events: PkaEvent[];
  activeIndex: number;
  // What is searched for, picked out in the rows.
  terms?: string[];
  shown?: boolean;
  hiddenWhenStacked?: (index: number) => boolean;
  // Changes with which rows are listed.
  layoutKey?: string;
}

const seek = (seconds: number) => {
  player.seek(seconds);
  showVideo();
};

/** An episode's moments, following the video; every row is a play target. */
export const MomentList = ({
  events,
  activeIndex,
  terms = NO_TERMS,
  shown = true,
  hiddenWhenStacked = none,
  layoutKey = "",
}: MomentListProps) => {
  const listRef = useRef<HTMLDivElement | null>(null);

  useFollowActive(listRef, activeIndex);
  useFollowOnPage(listRef, activeIndex);

  const highlightRef = useHighlight(listRef, { activeIndex, layoutKey });

  return (
    <>
      <div ref={listRef} className="moments">
        {events.length === 0 && (
          <p className="px-3.5 py-3 text-[15px]/[1.5] text-secondary">Nobody has timestamped this episode yet.</p>
        )}
        {events.map((event, index) => (
          <MomentRow
            key={event.timestamp}
            event={event}
            index={index}
            active={index === activeIndex}
            terms={terms}
            past={index < activeIndex}
            className={hiddenWhenStacked(index) ? "mobile:hidden" : ""}
            onSeek={seek}
          />
        ))}
        <PlayingPill
          pillRef={highlightRef}
          events={events}
          activeIndex={activeIndex}
          terms={terms}
          hiddenWhenStacked={hiddenWhenStacked}
        />
      </div>
      <Scrollbar scrollRef={listRef} shown={shown} />
    </>
  );
};

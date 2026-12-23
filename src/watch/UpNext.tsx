import { MomentRow } from "./MomentRow";
import type { PkaEvent } from "@/lib/api";
import { player } from "@/player/controller";

const COUNT = 6;

/** The moment playing and the next few, under the video while the panel is busy. */
export const UpNext = ({ events, activeIndex }: { events: PkaEvent[]; activeIndex: number }) => {
  const first = Math.max(0, activeIndex);
  const next = events.slice(first, first + COUNT);

  if (next.length === 0) {
    return null;
  }

  return (
    <section aria-label="Playing now and next" className="up-next glass panel-in mobile:hidden">
      {next.map((event, index) => (
        <MomentRow
          key={event.timestamp}
          event={event}
          index={first + index}
          active={first + index === activeIndex}
          className="data-active:bg-white"
          onSeek={player.seek}
        />
      ))}
    </section>
  );
};

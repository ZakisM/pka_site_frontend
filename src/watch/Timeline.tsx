import { MomentList } from "./MomentList";
import type { PkaEvent } from "@/lib/api";
import { SEEN_TO_GO_MS } from "@/lib/motion";
import { useLinger } from "@/lib/useLinger";

interface TimelineProps {
  episodeNumber: number;
  events: PkaEvent[];
  activeIndex: number;
  terms: string[];
  shown: boolean;
}

/** Every moment again, under the video, while the panel shows something else. */
export const Timeline = ({ episodeNumber, events, activeIndex, terms, shown }: TimelineProps) => {
  const kept = useLinger(shown ? true : undefined, SEEN_TO_GO_MS);

  return (
    kept &&
    events.length > 0 && (
      <section
        aria-label="Timeline"
        // Hidden once its exit animation has run (stage/barSwap).
        data-gone={shown ? undefined : true}
        inert={!shown}
        className="timeline glass panel-in mobile:hidden"
      >
        <MomentList key={episodeNumber} events={events} activeIndex={activeIndex} terms={terms} />
      </section>
    )
  );
};

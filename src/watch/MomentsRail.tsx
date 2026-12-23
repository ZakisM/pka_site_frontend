import { Search, X } from "lucide-react";
import { matchesTerms, searchTerms } from "@/lib/searchTerms";
import { useFollowActive, useHighlight } from "./useFollowActive";
import { useRef, useState } from "react";
import type { MomentFilter } from "./useMomentFilter";
import { MomentRow } from "./MomentRow";
import type { PkaEvent } from "@/lib/api";
import { player } from "@/player/controller";

// Stacked, the list shows the moments around the one playing until asked for
// all of them, so what is under the video is what is going on in it.
const BEFORE = 1;
const AFTER = 6;

const FilterBox = ({ filter }: { filter: MomentFilter }) => {
  const boxRef = useRef<HTMLInputElement | null>(null);
  const text = filter.text ?? "";

  return (
    <div className="relative z-1 mx-2 mt-2 mb-2 flex h-10.5 shrink-0 items-center rounded-[10px] bg-white/11 mobile:mb-0 focus-within:bg-white/16">
      <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-secondary" />
      <input
        ref={boxRef}
        type="text"
        value={text}
        // Opened by a button for this, which leaves nothing else to do.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus={text === ""}
        placeholder="Find in this episode"
        aria-label="Filter moments"
        autoComplete="off"
        spellCheck={false}
        className="h-full min-w-0 flex-1 bg-transparent pr-2 pl-9.5 text-[15px] outline-none placeholder:text-secondary mobile:text-[16px]"
        onChange={(event) => filter.set(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            filter.set(null);
          }
        }}
      />
      {text && (
        <button
          type="button"
          aria-label="Clear filter"
          className="grid h-full w-10 shrink-0 cursor-pointer place-items-center text-secondary hover:text-ink"
          onClick={() => {
            filter.set("");
            // This button goes with the text: keep focus in the box.
            boxRef.current?.focus();
          }}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
};

interface MomentsRailProps {
  events: PkaEvent[];
  activeIndex: number;
  filter: MomentFilter;
  shown: boolean;
}

/** The episode's moments, following the video; every row is a play target. */
export const MomentsRail = ({ events, activeIndex, filter, shown }: MomentsRailProps) => {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const text = filter.text ?? "";

  useFollowActive(listRef, activeIndex, text);

  const terms = searchTerms(text);
  const rows = events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => matchesTerms(event.description, terms));
  const windowed = !expanded && terms.length === 0;
  const from = Math.max(0, activeIndex - BEFORE);
  const inWindow = (index: number) => !windowed || (index >= from && index <= from + BEFORE + AFTER);
  const highlightRef = useHighlight(listRef, { activeIndex, layoutKey: `${text}|${String(expanded)}` });

  return (
    // Keyed per episode by its parent, so a new episode's moments fade in.
    <aside aria-label="Moments" data-shown={shown} inert={!shown} className="panel-layer">
      {filter.text !== null && <FilterBox filter={filter} />}
      <div ref={listRef} className="moments">
        <span ref={highlightRef} aria-hidden className="pill inset-x-2 top-0" />
        {events.length === 0 && (
          <p className="px-3.5 py-3 text-[15px]/[1.5] text-secondary">Nobody has timestamped this episode yet.</p>
        )}
        {events.length > 0 && rows.length === 0 && (
          <p className="px-3.5 py-3 text-[15px]/[1.5] text-secondary">No moments in this episode mention “{text}”.</p>
        )}
        {rows.map(({ event, index }) => (
          <MomentRow
            key={event.timestamp}
            event={event}
            index={index}
            active={index === activeIndex}
            past={index < activeIndex}
            terms={terms}
            className={inWindow(index) ? "" : "mobile:hidden"}
            onSeek={player.seek}
          />
        ))}
      </div>
      {windowed && events.length > BEFORE + AFTER + 1 && (
        <button
          type="button"
          className="press mx-2 mb-2 h-11 cursor-pointer rounded-[10px] bg-white/8 font-medium hover:bg-white/14 desktop:hidden"
          onClick={() => setExpanded(true)}
        >
          Show every moment
        </button>
      )}
    </aside>
  );
};

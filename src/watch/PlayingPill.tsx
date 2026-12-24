import type { PkaEvent } from "@/lib/api";
import { formatTimestamp } from "@/lib/time";
import { termsPattern } from "@/lib/searchTerms";

interface PlayingPillProps {
  pillRef: React.RefObject<HTMLDivElement | null>;
  events: PkaEvent[];
  activeIndex: number;
  terms: string[];
  hiddenWhenStacked: (index: number) => boolean;
}

// Like ui/Highlight, but for text drawn by CSS.
const Words = ({ text, terms }: { text: string; terms: string[] }) => {
  const parts = terms.length === 0 ? [text] : text.split(termsPattern(terms));
  let at = 0;

  return parts.map((part, index) => {
    const key = at;

    at += part.length;

    return index % 2 === 1 ? <mark key={key} data-text={part} /> : <span key={key} data-text={part} />;
  });
};

/**
 * The white highlight on the playing moment. It contains a second copy of the
 * whole list in dark text, which moves the opposite way as the highlight
 * slides, so the copy always lines up with the rows and text turns dark exactly
 * where the white is. The copy's text is drawn by CSS, so it can't be found,
 * read aloud or selected twice.
 */
export const PlayingPill = ({ pillRef, events, activeIndex, terms, hiddenWhenStacked }: PlayingPillProps) => (
  <div ref={pillRef} aria-hidden className="pill playing-pill inset-x-3 top-0 mobile:inset-x-2">
    <div className="playing-rows">
      {events.map((event, index) => (
        <div
          key={event.timestamp}
          data-current={index === activeIndex ? true : undefined}
          className={`moment ${hiddenWhenStacked(index) ? "mobile:hidden" : ""}`}
        >
          <span className="min-w-0">
            <Words text={event.description} terms={terms} />
          </span>
          <time data-text={formatTimestamp(event.timestamp)} />
        </div>
      ))}
    </div>
  </div>
);

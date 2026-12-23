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

// As ui/Highlight, for words that CSS draws.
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
 * The white highlight, carrying the whole list again in dark. That moves the
 * other way inside it, so it stays exactly over the rows, and every letter turns
 * dark where the white is and nowhere else. Its words are drawn by CSS: nothing
 * finds, reads out or selects them twice.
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

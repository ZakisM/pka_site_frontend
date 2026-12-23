import { Highlight } from "@/ui/Highlight";
import type { PkaEvent } from "@/lib/api";
import { formatTimestamp } from "@/lib/time";

const NO_TERMS: string[] = [];

interface MomentRowProps {
  event: PkaEvent;
  index: number;
  active: boolean;
  past?: boolean;
  terms?: string[];
  className?: string;
  onSeek: (seconds: number) => void;
}

export const MomentRow = ({
  event,
  index,
  active,
  past = false,
  terms = NO_TERMS,
  className = "",
  onSeek,
}: MomentRowProps) => (
  <button
    type="button"
    data-index={index}
    data-active={active ? true : undefined}
    data-past={past ? true : undefined}
    aria-current={active ? "true" : undefined}
    className={`moment ${className}`}
    onClick={() => onSeek(event.timestamp)}
  >
    <span className="min-w-0 text-pretty">
      <Highlight text={event.description} terms={terms} />
    </span>
    <time>{formatTimestamp(event.timestamp)}</time>
  </button>
);

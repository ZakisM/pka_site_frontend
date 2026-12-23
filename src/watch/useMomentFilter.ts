import { isSpent, spend } from "@/lib/intents";
import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";

export interface MomentFilter {
  // What is typed in it, or null while the box is put away.
  text: string | null;
  set: (text: string | null) => void;
}

/**
 * The filter over one episode's moments, forgotten with the episode. A
 * search's "more moments in this episode" applies its query here, once (see
 * lib/intents): on the first render when it opens a new episode, so the full
 * list never flashes, and whenever it arrives for the episode on screen.
 */
export const useMomentFilter = (episodeNumber: number): MomentFilter => {
  const intent = useLocation({ select: (location) => location.state.filterMoments });
  const wanted = intent?.episodeNumber === episodeNumber && !isSpent(intent.id) ? intent : undefined;
  const [text, setText] = useState<string | null>(() => wanted?.filter ?? null);
  const [applied, setApplied] = useState({ episodeNumber, id: wanted?.id });

  if (applied.episodeNumber !== episodeNumber || (wanted && wanted.id !== applied.id)) {
    setApplied({ episodeNumber, id: wanted?.id });
    setText(wanted?.filter ?? null);
  }

  useEffect(() => {
    if (wanted) {
      spend(wanted.id);
    }
  }, [wanted]);

  return { text, set: setText };
};

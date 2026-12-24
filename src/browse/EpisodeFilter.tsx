import type { Filter } from "@/lib/panels";
import { PillGroup } from "@/ui/PillGroup";
import { episodeFilter } from "@/lib/panels";
import { useStore } from "@/lib/store";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unfinished", label: "Unfinished" },
  { value: "unwatched", label: "Not watched" },
];

/**
 * Which episodes to list. Separate from the list, so the pill moves without
 * waiting for the list to render.
 */
export const EpisodeFilter = ({ onPick }: { onPick: () => void }) => (
  <PillGroup
    label="Show"
    options={FILTERS}
    value={useStore(episodeFilter)}
    onChange={(next) => {
      onPick();
      episodeFilter.set(next);
    }}
    boxed
  />
);

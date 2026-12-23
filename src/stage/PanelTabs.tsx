import { CloseSearch } from "@/search/CloseSearch";
import { PillGroup } from "@/ui/PillGroup";
import { SEEN_TO_GO_MS } from "@/lib/motion";
import { useLinger } from "@/lib/useLinger";

export type Tab = "results" | "episode";

const TABS: { value: Tab; label: string }[] = [
  { value: "results", label: "Results" },
  { value: "episode", label: "Now playing" },
];

interface PanelTabsProps {
  tab: Tab;
  shown: boolean;
  onChange: (tab: Tab) => void;
}

/** Beside a result that is playing: the results, or the episode it is from. */
export const PanelTabs = ({ tab, shown, onChange }: PanelTabsProps) => {
  const kept = useLinger(shown ? true : undefined, SEEN_TO_GO_MS);

  return (
    kept && (
      <div className="panel-tabs" data-gone={shown ? undefined : true} inert={!shown}>
        <PillGroup label="Beside the video" options={TABS} value={tab} onChange={onChange} boxed className="flex-1" />
        <CloseSearch compact />
      </div>
    )
  );
};

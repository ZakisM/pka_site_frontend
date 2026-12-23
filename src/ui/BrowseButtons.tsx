import { Dices, LayoutGrid, Shuffle } from "lucide-react";
import { usePanel, useToggleBrowse } from "@/lib/panels";
import { Link } from "@tanstack/react-router";
import { spinIcon } from "@/lib/motion";

// The same three in the header and, stacked, in the bar at the bottom.

export const EpisodesButton = ({ className }: { className: string }) => {
  const toggle = useToggleBrowse();

  return (
    <button type="button" aria-pressed={usePanel() === "browse"} className={className} onClick={toggle}>
      <LayoutGrid aria-hidden />
      <span>All episodes</span>
    </button>
  );
};

// These name an alias, which redirects to whichever episode it picked.
export const RandomEpisodeLink = ({ className }: { className: string }) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: "random" }}
    title="Random episode"
    className={className}
    onClick={(event) => spinIcon(event.currentTarget)}
  >
    <Shuffle aria-hidden />
    <span>Random episode</span>
  </Link>
);

export const RandomMomentLink = ({ className }: { className: string }) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: "random-event" }}
    title="Random moment"
    className={className}
    onClick={(event) => spinIcon(event.currentTarget)}
  >
    <Dices aria-hidden />
    <span>Random moment</span>
  </Link>
);

import { Dices, LayoutGrid, Shuffle } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { usePanel, useToggleBrowse } from "@/lib/panels";
import type { Random } from "@/lib/opening";
import { openRandom } from "@/lib/opening";
import { playFrom } from "@/lib/intents";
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

/**
 * They name an alias, which redirects to whichever episode it picked: so they
 * open in a new tab. Pressed here, the pick is made first and then opened, as
 * from the list, and the address is never the alias, for a search to be added to.
 */
const useOpenRandom = (kind: Random) => {
  const navigate = useNavigate();

  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    spinIcon(event.currentTarget);
    void openRandom(kind, async ({ episodeId, timestamp }) =>
      navigate({
        to: "/watch/$episodeId",
        params: { episodeId },
        state: playFrom(Number(episodeId), timestamp),
      }),
    );
  };
};

export const RandomEpisodeLink = ({ className }: { className: string }) => (
  <Link
    to="/watch/$episodeId"
    params={{ episodeId: "random" }}
    title="Random episode"
    className={className}
    onClick={useOpenRandom("random")}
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
    onClick={useOpenRandom("random-event")}
  >
    <Dices aria-hidden />
    <span>Random moment</span>
  </Link>
);
